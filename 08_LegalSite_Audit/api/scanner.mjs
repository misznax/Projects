// Skaner statyczny, krokowy (stan kolejki w D1). Jedno wywołanie /step = max STEP_URLS stron (limity CPU/subrequestów Workera).
// Uczciwość: skaner NIE wykonuje JavaScriptu i NIE testuje zachowania cookies po stronie przeglądarki – to jest oznaczone w wyniku (behavior: not_run).
import { safeFetch, guardUrl, parseRobots, ScanError, dohResolve } from './ssrf.mjs';
import { analyzeHtml, parseSetCookies } from './parse.mjs';
import { COOKIE_NONESSENTIAL } from './catalog.mjs';
import { jparse, uid } from './db.mjs';

export const MAX_PAGES = 12;
export const STEP_URLS = 2;
const PRIO = [
  [/polityk\w*[-_ ]*prywat|\bprivacy|(^|[^a-ząćęłńóśźż])rodo([^a-ząćęłńóśźż]|$)|klauzul/i, 100], [/cookie|ciasteczk/i, 95], [/regulamin|terms|warunki/i, 90],
  [/odst[aą]pi|\bzwrot|\breturns?\b(?![\s_-]+to\b)|withdraw/i, 85], [/reklamac|complaint|r[eę]kojmi/i, 80], [/kontakt|contact|impressum/i, 75],
  [/dost[eę]pno[śs]|accessib/i, 60], [/dostaw|wysy[łl]k|p[łl]atno|shipping|payment/i, 70],
  [/sklep|shop|oferta|cennik|price|produkt|kurs|trening|us[łl]ug|zapis|rezerwac|booking/i, 50], [/o-nas|o-mnie|about/i, 40], [/blog|aktualno/i, 20],
];
// Linki, które wykonują akcję (dodanie do koszyka, wylogowanie, usunięcie…) – skaner nigdy ich nie otwiera
const SKIP_ACTION = /[?&](add-to-cart|add_to_cart|remove_item|removed_item|undo_item|action=|logout|wc-ajax|download_file|replytocom|add_to_wishlist|wishlist|empty-cart|apply_coupon)/i;
const SKIP_EXT = /\.(jpe?g|png|gif|webp|svg|ico|css|js|mjs|map|woff2?|ttf|eot|mp4|webm|mp3|zip|rar|xml|json|txt|docx?|xlsx?|pptx?)(\?|$)/i;

export function normUrl(u) {
  try {
    const x = new URL(u); x.hash = '';
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|mc_)/i.test(k)) x.searchParams.delete(k);
    x.hostname = x.hostname.toLowerCase();
    if (x.pathname.length > 1) x.pathname = x.pathname.replace(/\/+$/, '');
    return x.href;
  } catch { return ''; }
}
const bareHost = (h) => h.toLowerCase().replace(/^www\./, '');
export const scoreLink = (href, text) => { let s = 1; let p = ''; try { p = decodeURIComponent(new URL(href).pathname); } catch { p = href; } for (const [re, w] of PRIO) if (re.test(p) || re.test(text || '')) s = Math.max(s, w); return s; };

export async function startScan(env, audit) {
  const id = uid();
  const root = normUrl(audit.url);
  const state = { phase: 'pre', queue: [root], seen: [root], robotsTxt: '', pre: {}, rootHost: bareHost(new URL(root).hostname), cookies: [], done: 0, warnings: [] };
  await env.DB.prepare('INSERT INTO lsa_scans (id, audit_id, status, started, state, n) VALUES (?1, ?2, ?3, ?4, ?5, 0)').bind(id, audit.id, 'running', Date.now(), JSON.stringify(state)).run();
  return id;
}

async function preflight(env, st, root, deps) {
  const u = new URL(root);
  const out = { robots: 'brak', sitemap: false, httpRedirect: 'nieznany' };
  try {
    const r = await safeFetch(`${u.origin}/robots.txt`, { ...deps, maxBytes: 100_000 });
    if (r.status === 200 && /text|plain/i.test(r.ctype || 'text/plain')) { out.robots = 'jest'; st.robotsTxt = r.text.slice(0, 20000); out.sitemap = /^\s*sitemap\s*:/im.test(r.text); }
    else if (r.status === 404 || r.status === 410) out.robots = 'brak';
    else out.robots = `HTTP ${r.status}`;
  } catch (e) { out.robots = 'błąd: ' + (e.code || 'net'); }
  if (!out.sitemap) {
    try { const r = await safeFetch(`${u.origin}/sitemap.xml`, { ...deps, method: 'GET', maxBytes: 20_000 }); out.sitemap = r.status === 200; } catch { /* brak */ }
  }
  if (u.protocol === 'https:') {
    try {
      const r = await safeFetch(`http://${u.host}/`, { ...deps, method: 'GET', maxBytes: 2000, maxRedirects: 5 });
      out.httpRedirect = r.url.startsWith('https://') ? (r.chain.length && [301, 308].includes(r.chain[0].status) ? 'tak (trwałe)' : 'tak (tymczasowe)') : 'nie';
    } catch (e) { out.httpRedirect = e.code === 'bad_port' || e.code === 'network' ? 'nie (brak odpowiedzi na http)' : 'błąd: ' + (e.code || 'net'); }
  } else out.httpRedirect = 'strona działa bez HTTPS';
  st.pre = out; st.phase = 'crawl';
}

export async function stepScan(env, scanId, deps = {}) {
  const row = await env.DB.prepare('SELECT * FROM lsa_scans WHERE id = ?1').bind(scanId).first();
  if (!row) throw new ScanError('not_found', 'Nie ma takiego skanu');
  if (row.status !== 'running') return { done: true, status: row.status, n: row.n };
  const st = jparse(row.state, {});
  const memo = new Map();
  const resolve = deps.resolve || (async (h) => { if (!memo.has(h)) memo.set(h, await dohResolve(h, deps.fetchFn || fetch)); return memo.get(h); });
  const d = { fetchFn: deps.fetchFn || fetch, opts: { resolve, allowPrivate: !!deps.allowPrivate } };
  try {
    if (st.phase === 'pre') {
      await preflight(env, st, st.seen[0], d);
      await env.DB.prepare('UPDATE lsa_scans SET state = ?2 WHERE id = ?1').bind(scanId, JSON.stringify(st)).run();
      return { done: false, phase: 'crawl', n: row.n, queued: st.queue.length, pre: st.pre };
    }
    const allowed = st.robotsTxt ? parseRobots(st.robotsTxt) : () => true;
    let processed = 0;
    while (processed < STEP_URLS && st.queue.length && row.n + processed < MAX_PAGES) {
      const url = st.queue.shift();
      processed++;
      const path = new URL(url).pathname + new URL(url).search;
      if (url !== st.seen[0] && !allowed(path)) { await savePage(env, scanId, { url, status: 0, ctype: '', title: '', sig: { blocked: 'robots.txt', url } }); st.warnings.push('Pominięto (robots.txt): ' + path); continue; }
      if (url === st.seen[0] && !allowed('/')) { st.warnings.push('robots.txt blokuje stronę główną dla skanera – skan ograniczony'); }
      let res;
      try { res = await safeFetch(url, d); } catch (e) { await savePage(env, scanId, { url, status: 0, ctype: '', title: '', sig: { error: e.code || 'net', msg: String(e.message).slice(0, 140), url } }); if (url === st.seen[0]) { st.warnings.push('Nie udało się pobrać strony głównej: ' + (e.message || e.code)); } continue; }
      const hobj = {}; res.headers.forEach((v, k) => { hobj[k.toLowerCase()] = v; });
      if (!/html|xml/i.test(res.ctype)) { await savePage(env, scanId, { url: res.url, status: res.status, ctype: res.ctype, title: '', sig: { nonHtml: true, url: res.url } }); continue; }
      const sig = analyzeHtml(res.text, res.url, hobj);
      sig.status = res.status; sig.ms = res.ms; sig.redirects = res.chain.length; sig.finalUrl = res.url; sig.isRoot = url === st.seen[0];
      if (st.seen[0] && url === st.seen[0]) { const fu = new URL(res.url); if (bareHost(fu.hostname) !== st.rootHost) st.warnings.push('Strona główna przekierowuje na inną domenę: ' + fu.hostname); }
      const ck = parseSetCookies(res.cookies || []); st.cookies.push(...ck.map((c) => ({ ...c, nonEssential: COOKIE_NONESSENTIAL.test(c.name) })));
      await savePage(env, scanId, { url: res.url, status: res.status, ctype: res.ctype, title: sig.title, sig });
      // nowe linki (ta sama domena, wg priorytetu); linki do dokumentów z docLinks mają pierwszeństwo
      const cands = new Map(), keepSlash = new Map();
      for (const l of sig.links) { const n = normUrl(l.href); if (!n || SKIP_EXT.test(new URL(n).pathname) || SKIP_ACTION.test(new URL(n).search)) continue; if (bareHost(new URL(n).hostname) !== st.rootHost) continue; cands.set(n, Math.max(cands.get(n) || 0, scoreLink(n, l.text))); try { const o = new URL(l.href, res.url); if (o.pathname.length > 1 && o.pathname.endsWith('/') && !keepSlash.has(n)) keepSlash.set(n, true); } catch { /* pomijamy */ } }
      for (const [n, s] of [...cands.entries()].sort((a, b) => b[1] - a[1])) {
        if (st.seen.includes(n) || st.seen.length >= 60) continue;
        if (s < 40 && st.queue.length >= 8) continue;
        // pobieramy adres dokładnie tak, jak jest linkowany (WordPress zwykle wymaga końcowego „/”)
        let q = n; if (keepSlash.get(n)) { const u = new URL(n); if (!u.pathname.endsWith('/')) { u.pathname += '/'; q = u.href; } }
        st.seen.push(n); st.queue.push(q);
      }
      st.queue.sort((a, b) => scoreLink(b, '') - scoreLink(a, ''));
    }
    const n = (await env.DB.prepare('SELECT COUNT(*) AS c FROM lsa_pages WHERE scan_id = ?1').bind(scanId).first()).c;
    const finished = !st.queue.length || n >= MAX_PAGES;
    if (finished) {
      const summary = await aggregate(env, scanId, st);
      await env.DB.prepare('UPDATE lsa_scans SET status = ?2, finished = ?3, state = ?4, n = ?5, summary = ?6 WHERE id = ?1').bind(scanId, 'done', Date.now(), JSON.stringify({ ...st, queue: [] }), n, JSON.stringify(summary)).run();
      return { done: true, status: 'done', n, summary };
    }
    await env.DB.prepare('UPDATE lsa_scans SET state = ?2, n = ?3 WHERE id = ?1').bind(scanId, JSON.stringify(st), n).run();
    return { done: false, n, queued: st.queue.length };
  } catch (e) {
    await env.DB.prepare('UPDATE lsa_scans SET status = ?2, finished = ?3, err = ?4 WHERE id = ?1').bind(scanId, 'error', Date.now(), String(e.message || e).slice(0, 300)).run();
    return { done: true, status: 'error', err: String(e.message || e).slice(0, 300) };
  }
}

async function savePage(env, scanId, p) {
  await env.DB.prepare('INSERT INTO lsa_pages (scan_id, url, status, ctype, title, sig) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(scanId, p.url, p.status, (p.ctype || '').slice(0, 80), (p.title || '').slice(0, 160), JSON.stringify(p.sig).slice(0, 60000)).run();
}

// Agregacja sygnałów ze wszystkich stron w jeden obiekt „scan” używany przez silnik reguł.
export async function aggregate(env, scanId, st) {
  const { results } = await env.DB.prepare('SELECT url, status, title, sig FROM lsa_pages WHERE scan_id = ?1 ORDER BY id').bind(scanId).all();
  const pages = results.map((r) => ({ url: r.url, status: r.status, title: r.title, sig: jparse(r.sig, {}) }));
  return aggregatePages(pages, st);
}

export function aggregatePages(pages, st = {}) {
  const html = pages.filter((p) => p.sig && !p.sig.error && !p.sig.blocked && !p.sig.nonHtml);
  const is2xx = (p) => p.status >= 200 && p.status < 300;
  const ok = html.filter(is2xx); // treść wnioskujemy WYŁĄCZNIE ze stron, które odpowiedziały HTTP 2xx (404/500 nie są „znalezioną polityką”)
  const root = ok.find((p) => p.sig.isRoot) || ok[0] || null;
  const badStatus = new Map(); // znormalizowany adres -> status/błąd (strony pobrane z błędem, zablokowane, niepobrane)
  for (const p of pages) { if (!(p.sig && p.sig.nonHtml) && !is2xx(p)) badStatus.set(normUrl(p.url), p.status || (p.sig && (p.sig.error || p.sig.blocked)) || 0); }
  const pageByUrl = new Map(ok.map((p) => [normUrl(p.url), p]));
  const S = {
    host: st.rootHost || '', pagesN: pages.length, okN: ok.length, badPages: [...badStatus.entries()].map(([url, status]) => ({ url, status })).slice(0, 10), pre: st.pre || {}, warnings: st.warnings || [],
    pages: pages.map((p) => ({ url: p.url, status: p.status, title: p.title || '', docs: is2xx(p) ? (p.sig && p.sig.docs) || [] : [], err: (p.sig && (p.sig.error || p.sig.blocked)) || '', words: (p.sig && p.sig.wordN) || 0 })),
    behavior: { done: false, note: 'Test zachowania cookies w przeglądarce (przed/po zgodzie) nie został wykonany – to wymaga przeglądarki (Playwright). Skan statyczny wykrywa tylko to, co jest w kodzie HTML.' },
  };
  S.platform = [...new Set(ok.flatMap((p) => p.sig.platform || []))];
  S.docs = {}; S.docPages = {};
  for (const p of ok) for (const k of p.sig.docs || []) { (S.docs[k] = S.docs[k] || []).push(p.url); }
  S.docLinks = {}; S.brokenLinks = [];
  for (const p of ok) for (const l of p.sig.docLinks || []) for (const k of l.kinds) {
    const bad = badStatus.get(normUrl(l.href));
    if (bad !== undefined && l.same) { if (!S.brokenLinks.some((x) => x.href === l.href && x.kind === k)) S.brokenLinks.push({ kind: k, href: l.href, text: l.text, status: bad, from: p.url }); continue; }
    const a = (S.docLinks[k] = S.docLinks[k] || []); const ex = a.find((x) => x.href === l.href);
    if (!ex) a.push({ href: l.href, text: l.text, pdf: l.pdf, same: l.same, from: [p.url], fetched: pageByUrl.has(normUrl(l.href)) }); else if (ex.from.length < 3 && !ex.from.includes(p.url)) ex.from.push(p.url);
  }
  // privacy content = suma elementów ze stron-polityk
  const priv = ok.filter((p) => p.sig.privacyEl);
  S.privacyEl = null;
  if (priv.length) { S.privacyEl = {}; for (const p of priv) for (const [k, v] of Object.entries(p.sig.privacyEl)) S.privacyEl[k] = S.privacyEl[k] || v; S.privacyUrl = priv[0].url; }
  S.privacy = judgePrivacy(S, priv, pageByUrl, badStatus);
  // dostawcy (z dowodami: tag/fragment kodu + adres strony)
  const vend = new Map();
  for (const p of ok) for (const v of p.sig.vendors || []) { const e = vend.get(v.key) || { ...v, pages: [], gated: true, ev: [] }; e.pages.push(p.url); if (!v.gated) e.gated = false; for (const x of v.ev || []) if (e.ev.length < 4) e.ev.push({ ...x, page: p.url }); vend.set(v.key, e); }
  S.vendors = [...vend.values()].map((v) => ({ ...v, pages: v.pages.slice(0, 5) }));
  S.cmp = [...new Map(ok.flatMap((p) => (p.sig.cmp || []).map((c) => ({ ...c, page: p.url }))).map((c) => [c.key, c])).values()];
  S.forms = ok.flatMap((p) => (p.sig.forms || []).map((f) => ({ ...f, page: p.url })));
  S.formsPersonal = S.forms.filter((f) => f.personal);
  S.ident = { nip: [], regon: [], krs: [], email: [], phone: [], postal: false, street: false };
  for (const p of ok) { const i = p.sig.ident || {}; for (const k of ['nip', 'regon', 'krs', 'email', 'phone']) for (const x of i[k] || []) if (!S.ident[k].some((y) => JSON.stringify(y) === JSON.stringify(x))) S.ident[k].push(x); S.ident.postal = S.ident.postal || !!i.postal; S.ident.street = S.ident.street || !!i.street; S.ident.at = S.ident.at || {}; for (const k of ['email', 'phone', 'nip', 'regon', 'krs']) if ((i[k] || []).length && !S.ident.at[k]) S.ident.at[k] = p.url; if (i.addr && (!S.ident.addr || (i.street && i.postal && !S.ident.addrFull))) { S.ident.addr = i.addr; S.ident.addrPage = p.url; S.ident.addrFull = !!(i.street && i.postal); } }
  const W = (k) => ok.some((p) => p.sig.words && p.sig.words[k]);
  S.words = { cart: W('cart'), price: W('price'), orderBtn: W('orderBtn'), promo: W('promo'), lowest30: W('lowest30'), aiChat: W('aiChat'), minors: W('minors'), withdrawalBtn: W('withdrawalBtn'), health: W('health'), accessStmt: W('accessStmt'), skip: W('skip'), cookieMention: W('cookieMention'), bannerAccept: ok.some((p) => p.sig.words.banner.accept), bannerReject: ok.some((p) => p.sig.words.banner.reject) };
  S.odrLink = ok.some((p) => p.sig.odrLink);
  S.mixed = ok.reduce((a, p) => a + (p.sig.mixed || 0), 0);
  S.img = ok.reduce((a, p) => ({ total: a.total + (p.sig.img?.total || 0), noAlt: a.noAlt + (p.sig.img?.noAlt || 0) }), { total: 0, noAlt: 0 });
  S.seoPages = { noTitle: ok.filter((p) => !p.sig.title).map((p) => p.url).slice(0, 4), noDesc: ok.filter((p) => !p.sig.description).map((p) => p.url).slice(0, 4), noViewport: ok.filter((p) => !p.sig.viewport).map((p) => p.url).slice(0, 4), noLang: ok.filter((p) => !p.sig.lang).map((p) => p.url).slice(0, 4), noH1: ok.filter((p) => p.sig.h1n === 0).map((p) => p.url).slice(0, 4), noAlt: ok.filter((p) => (p.sig.img || {}).noAlt).slice(0, 3).map((p) => ({ url: p.url, n: p.sig.img.noAlt, ex: (p.sig.noAltEx || [])[0] || '' })), mixed: ok.filter((p) => p.sig.mixed).slice(0, 3).map((p) => ({ url: p.url, n: p.sig.mixed, ex: (p.sig.mixedEx || [])[0] || '' })) };
  S.seo = { noTitle: ok.filter((p) => !p.sig.title).length, noDesc: ok.filter((p) => !p.sig.description).length, noH1: ok.filter((p) => p.sig.h1n === 0).length, multiH1: ok.filter((p) => p.sig.h1n > 1).length, noLang: ok.filter((p) => !p.sig.lang).length, noViewport: ok.filter((p) => !p.sig.viewport).length, noindex: ok.filter((p) => p.sig.noindex).map((p) => p.url), pagesChecked: ok.length };
  S.headers = root ? root.sig.headers || {} : {}; S.headersUrl = root ? root.url : '';
  S.https = root ? /^https:/i.test(root.url) : false;
  S.cookies = dedupeCookies(st.cookies || []);
  S.rootUrl = root ? root.url : '';
  S.rootSnippet = root ? root.sig.snippet || '' : '';
  return S;
}

const PRIV_LABEL = { administrator: 'administrator danych', dane: 'dane osobowe', cel: 'cele przetwarzania', podstawa: 'podstawa prawna', odbiorcy: 'odbiorcy', okres: 'okres przechowywania', prawa: 'prawa osoby', skarga: 'skarga do UODO', dobrowolnosc: 'dobrowolność podania', kontakt: 'kontakt' };
// Ocena „czy to naprawdę polityka prywatności” – po treści pobranej strony (HTTP 2xx), nie po samym linku czy nazwie adresu.
function judgePrivacy(S, priv, pageByUrl, badStatus) {
  const core = ['administrator', 'dane', 'cel', 'prawa', 'kontakt'];
  const cands = priv.map((p) => ({ url: p.url, status: p.status, title: p.sig.title || '', h1: p.sig.h1 || '', words: p.sig.wordN || 0, el: p.sig.privacyEl || {}, snippet: p.sig.snippet || '' })).sort((a, b) => b.words - a.words);
  const links = (S.docLinks.privacy || []).concat((S.docLinks.privacy_text || []));
  const broken = (S.brokenLinks || []).filter((l) => l.kind === 'privacy');
  if (cands.length) {
    const c = cands[0], hits = core.filter((k) => c.el[k]).length, found = Object.keys(PRIV_LABEL).filter((k) => c.el[k]).map((k) => PRIV_LABEL[k]), missing = Object.keys(PRIV_LABEL).filter((k) => !c.el[k]).map((k) => PRIV_LABEL[k]);
    const substantive = c.words >= 150 && hits >= 3;
    return { verdict: substantive ? 'ok' : 'thin', ...c, hits, found, missing, links: links.slice(0, 3), reason: substantive ? '' : `strona ma ${c.words} słów i zawiera ${hits} z ${core.length} podstawowych elementów (administrator, dane osobowe, cele, prawa, kontakt)` };
  }
  if (broken.length) return { verdict: 'broken', broken: broken.slice(0, 3), links: [], reason: 'link do polityki prowadzi do strony, która nie odpowiada poprawnie' };
  if (links.length) return { verdict: 'unfetched', links: links.slice(0, 3), reason: 'link do polityki znaleziony, ale treść nie została pobrana (np. PDF, limit stron lub blokada robots.txt)' };
  return { verdict: 'none', links: [], reason: '' };
}

function dedupeCookies(list) { const m = new Map(); for (const c of list) if (!m.has(c.name)) m.set(c.name, c); return [...m.values()].slice(0, 30); }
export const hasDoc = (S, k) => !!(S && ((S.docs && (S.docs[k] || []).length) || (S.docLinks && (S.docLinks[k] || []).length)));
export { guardUrl };
