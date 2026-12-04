// Analiza HTML bez DOM (działa identycznie w Workerze i w Node). Treść strony = dane niezaufane:
// wyciągamy wyłącznie sygnały (liczby, flagi, krótkie fragmenty), nigdy nie wykonujemy ani nie interpretujemy poleceń z treści.
import { VENDORS, CMPS, PLATFORMS, matchHostVendors } from './catalog.mjs';

const MAX_HTML = 700_000;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', oacute: 'ó', ndash: '–', mdash: '—', hellip: '…', laquo: '«', raquo: '»', bdquo: '„', rdquo: '”', ldquo: '“' };
export const decodeEnt = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ' '; }
  return ENT[e.toLowerCase()] ?? m;
});
export function attrs(s) {
  const o = {};
  const re = /([a-zA-Z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;
  let m;
  while ((m = re.exec(s))) { const k = m[1].toLowerCase(); if (!(k in o)) o[k] = m[2] ?? m[3] ?? m[4] ?? ''; }
  return o;
}
export const stripTags = (h) => decodeEnt(h.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const abs = (href, base) => { try { return new URL(href, base).href; } catch { return ''; } };

// Adres w widocznym tekście: kod pocztowy (NN-NNN Miasto) + ulica z numerem tuż obok. Obsługuje „Ul.”/„ul.”/„ulica”, formy bez przedrostka
// („Godebskiego 9 62-800 Kalisz”), numery „5/3”, „12A”, ulice z cyfrą („3 Maja 10”) oraz kolejność „62-800 Kalisz, ul. Długa 5”.
const UP = 'A-ZŁŚŻŹĆĄĘÓŃ', LO = 'a-ząćęłńóśźż';
const PL_POSTAL = new RegExp(`\\b(\\d{2}-\\d{3})\\s+([${UP}][${LO}${UP}.-]+(?:\\s[${UP}][${LO}.-]+)?)`, 'g');
const PL_PFX = '(?:(?:ul|al|pl|os)\\.?\\s*|ulica\\s+|aleja\\s+|aleje\\s+|plac\\s+|osiedle\\s+|rynek\\s+)';
const PL_NUM = '\\d+[A-Za-z]?(?:\\s?\\/\\s?\\d+[A-Za-z]?)?';
const PL_NAME = `(?:\\d{1,2}\\s+)?[${UP}${LO}.]{2,}(?:\\s+[${UP}${LO}.]{2,}){0,3}`;
const PL_BEFORE = new RegExp(`(${PL_PFX}?${PL_NAME}\\s*${PL_NUM})\\s*[,;|–-]*\\s*$`, 'i');
const PL_AFTER = new RegExp(`^\\s*[,;|–-]?\\s*(${PL_PFX}${PL_NAME}\\s*${PL_NUM})`, 'i');
export function findAddress(text) {
  let best = { street: false, postal: false, text: '' };
  for (const m of String(text).matchAll(PL_POSTAL)) {
    const before = text.slice(Math.max(0, m.index - 80), m.index), after = text.slice(m.index + m[0].length, m.index + m[0].length + 70);
    const b = PL_BEFORE.exec(before), a = b ? null : PL_AFTER.exec(after);
    let street = b ? b[1] : a ? a[1] : '';
    { const k = street.search(/(?:^|\s)(?:ul|al|pl|os)\.|(?:^|\s)(?:ulica|aleja|aleje|plac|osiedle)\s/i); if (k > 0) street = street.slice(k).trim(); }
    const cand = { street: !!street, postal: true, text: (b ? street.trim() + ', ' + m[0] : a ? m[0] + ', ' + street.trim() : m[0]).replace(/\s+/g, ' ') };
    if (cand.street) return cand;
    if (!best.postal) best = cand;
  }
  // ulica z numerem bez kodu pocztowego w pobliżu (np. kod w osobnym bloku dalej) – tylko z wyraźnym przedrostkiem
  if (!best.street) { const m = new RegExp(`\\b${PL_PFX}${PL_NAME}\\s*${PL_NUM}`, 'i').exec(text); if (m && /^(ul|al|pl|os|ulica|aleja|aleje|plac|osiedle)/i.test(m[0])) best = { ...best, street: true, text: best.text || m[0].replace(/\s+/g, ' ') }; }
  return best;
}

export function nipValid(nip) {
  const d = String(nip).replace(/\D/g, '');
  if (d.length !== 10) return false;
  const w = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  const s = w.reduce((a, x, i) => a + x * +d[i], 0) % 11;
  return s !== 10 && s === +d[9];
}

const CLAUSE_RE = /(polityk\w*\s+prywatno|administrator\w*\s+(danych|jest)|przetwarzamy|klauzul|\brodo\b|informacj\w+\s+o\s+przetwarzaniu)/i;
const DOC_PATTERNS = {
  privacy: /polityk\w*[\s-]*prywat|\bprivacy|(^|[^a-ząćęłńóśźż])rodo([^a-ząćęłńóśźż]|$)|klauzul\w*[\s-]*informac|ochron\w*[\s-]*dan/i,
  cookies: /cookie|ciasteczk/i,
  terms: /regulamin|\bterms\b|warunki[\s-]*(korzystania|sprzeda|us[łl]ug)/i,
  withdrawal: /odst[aą]pi|\bzwrot|\breturns?\b(?![\s_-]+to\b)|withdraw/i,
  complaints: /reklamac|complaint|r[eę]kojmi/i,
  shipping: /dostaw|wysy[łl]k|p[łl]atno[śs]|shipping|delivery|payment/i,
  contact: /kontakt|contact|impressum/i,
  about: /o-nas|o-mnie|about|kim-jestem/i,
  accessibility: /dost[eę]pno[śs][ćc]|accessib|deklaracj\w*[\s-]*dost/i,
};
export function classifyDocs(urlStr, title, h1, text) {
  const out = new Set();
  let path = '';
  try { path = decodeURIComponent(new URL(urlStr).pathname); } catch { path = urlStr; }
  const head = `${path} ${title || ''} ${h1 || ''}`;
  for (const [k, re] of Object.entries(DOC_PATTERNS)) if (re.test(head)) out.add(k);
  // Wnioski z treści – tylko dla jednoznacznych fraz
  const t = text.slice(0, 120000);
  if (/wz[óo]r\s+formularza\s+odst[aą]pienia|prawo\s+odst[aą]pienia\s+od\s+umowy|odst[aą]pi[ćc]\s+od\s+umowy\s+w\s+terminie\s+14/i.test(t)) out.add('withdrawal_text');
  if (/reklamacj/i.test(t) && /(rozpatrz|termin|zg[łl]osz|adres)/i.test(t)) out.add('complaints_text');
  if (/polityk\w*\s+prywatno[śs]ci|administrator\w*\s+danych/i.test(t) && /(przetwarz|dane\s+osobowe)/i.test(t) && /(prawo\s+do\s+(dost[eę]pu|usuni[eę]cia|sprostowania)|uodo|prezes\w*\s+urz[eę]du\s+ochrony)/i.test(t)) out.add('privacy_text');
  return [...out];
}

export function privacyElements(text) {
  const t = text.toLowerCase();
  return {
    administrator: /administrator/.test(t),
    dane: /dane\s+osobow|danych\s+osobowych/.test(t),
    cel: /(cel|cele)\s+(przetwarzania|przetwarzania\s+danych)|w\s+celu|celach/.test(t),
    podstawa: /podstaw\w+\s+prawn|art\.\s*6|prawnie\s+uzasadnion/.test(t),
    odbiorcy: /odbiorc|powierz|podmiot\w*\s+przetwarzaj/.test(t),
    okres: /okres\w*\s+(przechowywania|przetwarzania)|przez\s+okres|do\s+czasu\s+(cofni|wniesienia|przedawnienia)/.test(t),
    prawa: /(dost[eę]p\w*\s+do\s+(swoich\s+)?danych|sprostowan)/.test(t) && /(usuni[eę]ci|zapomnienia)/.test(t) && /(ograniczeni)/.test(t) && /(sprzeciw)/.test(t) && /(przenoszeni)/.test(t),
    skarga: /uodo|prezes\w*\s+urz[eę]du\s+ochrony\s+danych|organ\w*\s+nadzorcz/.test(t),
    cofniecie: /cofni[eę]ci\w*\s+zgody|wycofani\w*\s+zgody/.test(t),
    dobrowolnosc: /dobrowoln|konsekwencj\w*\s+niepodania|wymog\w*\s+(ustawow|umown)/.test(t),
    kontakt: /(@[a-z0-9.-]+\.[a-z]{2,})|kontakt/.test(t),
    transfer: /poza\s+(eog|europejsk\w+\s+obszar)|pa[ńn]stw\w*\s+trzec|usa|stan\w+\s+zjednoczon|przekazywa\w+\s+dan\w+\s+(do|poza)/.test(t),
    profilowanie: /profilowani|zautomatyzowan/.test(t),
    cookies: /cookie|ciasteczk/.test(t),
  };
}

export function analyzeHtml(htmlIn, pageUrl, hdrs = {}) {
  const truncated = htmlIn.length > MAX_HTML;
  const html = truncated ? htmlIn.slice(0, MAX_HTML) : htmlIn;
  const host = (() => { try { return new URL(pageUrl).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } })();
  const sameHost = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, '') === host; } catch { return false; } };

  const sig = { url: pageUrl, truncated, vendors: [], cmp: [], forms: [], links: [], docs: [], ext: [], mixed: 0, mixedEx: [], noAltEx: [] };
  const oneLine = (x, n = 200) => String(x).replace(/\s+/g, ' ').trim().slice(0, n);
  // fragment kodu wokół trafienia, przycięty do granic słów (bez ucinania w pół wyrazu)
  const around = (txt, idx, len, before, after) => { let a = Math.max(0, idx - before), b = Math.min(txt.length, idx + len + after); if (a > 0) { const k = txt.slice(a, idx).search(/[\s;{}(,]/); if (k >= 0) a += k + 1; } if (b < txt.length) { const k = txt.slice(idx + len, b).search(/[\s;{}),][^\s;{}),]*$/); if (k >= 0) b = idx + len + k; } return oneLine(txt.slice(a, b), 200); };
  sig.lang = (html.match(/<html\b[^>]*\blang\s*=\s*["']?([\w-]+)/i) || [])[1] || '';
  sig.title = stripTags((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').slice(0, 160);
  const metas = [...html.matchAll(/<meta\b([^>]*)>/gi)].map((m) => attrs(m[1]));
  sig.description = (metas.find((m) => (m.name || '').toLowerCase() === 'description') || {}).content || '';
  sig.viewport = metas.some((m) => (m.name || '').toLowerCase() === 'viewport');
  sig.noindex = metas.some((m) => (m.name || '').toLowerCase() === 'robots' && /noindex/i.test(m.content || ''));
  sig.canonical = !!/<link\b[^>]*rel\s*=\s*["']?canonical/i.test(html);
  const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => stripTags(m[1]));
  sig.h1n = h1s.length; const h1 = h1s[0] || '';

  // Skrypty
  const scripts = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) scripts.push({ a: attrs(m[1]), body: m[2].slice(0, 6000), open: '<script' + (m[1].trim() ? ' ' + oneLine(m[1], 190) : '') + '>' });
  const found = new Map(); // key -> {vendor, via, gated, ev:[{via,gated,snip}]}
  const add = (v, via, gated, snip) => {
    const e = found.get(v.key) || { key: v.key, name: v.name, cat: v.cat, consent: v.consent, us: v.us, note: v.note, via: [], gated: true, direct: false, ev: [] };
    if (!e.via.includes(via)) e.via.push(via);
    if (!gated) { e.gated = false; e.direct = true; }
    const sn = snip ? oneLine(snip, 220) : '';
    if (sn && e.ev.length < 3 && !e.ev.some((x) => x.snip === sn)) e.ev.push({ via, gated: !!gated, snip: sn });
    found.set(v.key, e);
  };
  const gatedAttr = (a) => /text\/plain/i.test(a.type || '') || Object.keys(a).some((k) => /^data-(cookieconsent|cookiecategory|category|cmplz|cli|cky|usercentrics|consent|src-cmplz|borlabs|rcb|real-cookie)/.test(k)) || /cmplz|cky|cli-blocker|cookieconsent/.test(a.class || '');
  const jsType = (a) => !a.type || /javascript|ecmascript|module|text\/plain/i.test(a.type); // JSON-LD, importmap itp. nie są kodem
  for (const s of scripts) {
    const gated = gatedAttr(s.a);
    const src = s.a.src || s.a['data-src'] || s.a['data-cmplz-src'] || '';
    if (src) for (const v of matchHostVendors(abs(src, pageUrl))) add(v, 'script', gated, s.open);
    if (s.body && jsType(s.a)) for (const v of VENDORS) for (const re of v.inline) { const mm = re.exec(s.body); if (mm) { add(v, 'inline', gated, '<script> … ' + around(s.body, mm.index, mm[0].length, 25, 55)); break; } }
  }
  // Zasoby: iframe/embed/object/link (tylko ładujące zasób) oraz piksele <img>. preconnect/dns-prefetch i zwykłe obrazy (np. miniatury) NIE są wykryciem narzędzia.
  const resRe = /<(iframe|img|link|embed|source|video|audio|object)\b([^>]*)>/gi;
  let imgTotal = 0, imgNoAlt = 0;
  for (const m of html.matchAll(resRe)) {
    const tag = m[1].toLowerCase(), a = attrs(m[2]);
    if (tag === 'img') { imgTotal++; if (!('alt' in a)) { imgNoAlt++; if (sig.noAltEx.length < 2) sig.noAltEx.push(oneLine(m[0], 160)); } }
    const u = a.src || a['data-src'] || (tag === 'link' ? a.href : '');
    if (!u) continue;
    const full = abs(u, pageUrl);
    if (!full) continue;
    if (full.startsWith('http://') && /^https:/.test(pageUrl)) { sig.mixed++; if (sig.mixedEx.length < 2) sig.mixedEx.push(oneLine(m[0], 160)); }
    const gated = gatedAttr(a) || (tag === 'iframe' && !a.src && !!a['data-src']);
    if (tag === 'link' && !/\b(stylesheet|preload|modulepreload)\b/i.test(a.rel || '')) continue;
    const pixel = ['img', 'source', 'video', 'audio'].includes(tag);
    for (const v of matchHostVendors(full)) { if (pixel && !['marketing', 'analytics'].includes(v.cat)) continue; add(v, tag, gated, '<' + tag + ' ' + oneLine(m[2], 190) + '>'); }
  }
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']?http:\/\//gi)) { sig.mixed++; if (sig.mixedEx.length < 2) sig.mixedEx.push(oneLine(m[0], 160)); }
  sig.img = { total: imgTotal, noAlt: imgNoAlt };
  // Piksele w <noscript> (iframe/img z adresem narzędzia)
  for (const m of html.matchAll(/<noscript>([\s\S]*?)<\/noscript>/gi)) for (const sm of m[1].matchAll(/<(iframe|img)\b([^>]*)>/gi)) { const full = abs(attrs(sm[2]).src || '', pageUrl); if (full) for (const v of matchHostVendors(full)) add(v, 'noscript', false, '<noscript>' + sm[0]); }
  sig.cmp = CMPS.map((c) => { const mm = new RegExp(c.re.source, c.re.flags.replace(/[gy]/g, '')).exec(html); return mm ? { key: c.key, name: c.name, blocks: c.blocks, snip: around(html, mm.index, mm[0].length, 30, 70) } : null; }).filter(Boolean);
  sig.platform = PLATFORMS.filter((p) => p.re.test(html) || (p.name === 'Cloudflare Pages/Workers' && /cf-ray/i.test(JSON.stringify(hdrs)))).map((p) => p.name);

  // Tekst widoczny
  const textHtml = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const text = decodeEnt(textHtml.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, 250000);
  sig.textLen = text.length; sig.wordN = text ? text.split(' ').length : 0; sig.h1 = h1.slice(0, 160);
  const lower = text.toLowerCase();

  // Linki
  const links = [];
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const a = attrs(m[1]); if (!a.href || /^(javascript:|#)/i.test(a.href)) continue;
    const full = /^(mailto:|tel:)/i.test(a.href) ? a.href : abs(a.href, pageUrl);
    if (!full) continue;
    links.push({ href: full.split('#')[0], text: stripTags(m[2]).slice(0, 80) });
    if (links.length >= 400) break;
  }
  sig.links = links.filter((l) => /^https?:/i.test(l.href) && sameHost(l.href)).slice(0, 250);
  sig.ext = [...new Set(links.filter((l) => /^https?:/i.test(l.href) && !sameHost(l.href)).map((l) => { try { return new URL(l.href).hostname; } catch { return ''; } }).filter(Boolean))].slice(0, 60);
  sig.odrLink = links.some((l) => /ec\.europa\.eu\/consumers\/odr|webgate\.ec\.europa\.eu\/odr/i.test(l.href));
  sig.mailto = [...new Set(links.filter((l) => /^mailto:/i.test(l.href)).map((l) => l.href.slice(7).split('?')[0].toLowerCase()))].slice(0, 5);
  sig.tel = [...new Set(links.filter((l) => /^tel:/i.test(l.href)).map((l) => l.href.slice(4)))].slice(0, 5);
  // Linki do dokumentów (także PDF) wg tekstu linku
  sig.docLinks = [];
  for (const l of links) {
    const kinds = []; const head = decodeURIComponent(l.href) + ' ' + l.text;
    for (const [k, re] of Object.entries(DOC_PATTERNS)) if (['privacy', 'cookies', 'terms', 'withdrawal', 'complaints', 'shipping', 'accessibility'].includes(k) && re.test(head)) kinds.push(k);
    if (kinds.length) sig.docLinks.push({ href: l.href, text: l.text, kinds, pdf: /\.pdf(\?|$)/i.test(l.href), same: sameHost(l.href) });
    if (sig.docLinks.length >= 60) break;
  }

  // Tożsamość
  const nips = [...new Set([...text.matchAll(/NIP\s*[:.]?\s*(?:PL)?\s*((?:\d[\s-]?){10})/gi)].map((m) => m[1].replace(/\D/g, '')))].slice(0, 3);
  sig.ident = {
    nip: nips.map((n) => ({ nip: n, valid: nipValid(n) })),
    regon: [...new Set([...text.matchAll(/REGON\s*[:.]?\s*(\d{9}(?:\d{5})?)/gi)].map((m) => m[1]))].slice(0, 2),
    krs: [...new Set([...text.matchAll(/KRS\s*[:.]?\s*(\d{10})/gi)].map((m) => m[1]))].slice(0, 2),
    email: [...new Set([...text.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)].map((m) => m[0].toLowerCase()).filter((e) => !/\.(png|jpe?g|gif|svg|webp)$/.test(e)))].slice(0, 6),
    phone: [...new Set([...text.matchAll(/(?:\+48[\s-]?)?(?:\d{3}[\s-]\d{3}[\s-]\d{3}|\(?\d{2}\)?[\s-]\d{3}[\s-]\d{2}[\s-]\d{2}|\d{9})\b/g)].map((m) => m[0].replace(/\s+/g, ' ').trim()))].slice(0, 4),
    ...(() => { const a = findAddress(text); return { postal: a.postal, street: a.street, addr: a.text }; })(),
  };
  sig.ident.email = [...new Set([...sig.ident.email, ...sig.mailto])].slice(0, 6);

  // Dokumenty
  sig.docs = classifyDocs(pageUrl, sig.title, h1, text);
  const isPrivacy = sig.docs.includes('privacy') || sig.docs.includes('privacy_text');
  sig.privacyEl = isPrivacy ? privacyElements(text) : null;
  sig.words = {
    cookieMention: /cookie|ciasteczk/.test(lower),
    banner: { accept: /(zaakceptuj|akceptuj[eę]|zgadzam\s+si[eę]|accept all|allow all)/i.test(html), reject: /(odrzu[ćc]|odm[óo]w|reject|decline|tylko\s+(niezb[eę]dne|wymagane)|necessary only|nie\s+zgadzam)/i.test(html) },
    cart: /(dodaj do koszyka|add to cart|koszyk|do kasy|checkout|zam[óo]wienie|kup teraz|kup\s+i\s+zap[łl]a[ćc])/i.test(text),
    price: /\d+[\d\s,.]*\s?(z[łl]|pln)(?![a-zA-Z0-9ąćęłńóśźż])/i.test(text),
    orderBtn: /(zamawiam\s+z\s+obowi[aą]zkiem\s+zap[łl]aty|kupuj[eę]\s+i\s+p[łl]ac[eę]|zam[óo]w\s+z\s+obowi[aą]zkiem\s+zap[łl]aty|order\s+with\s+obligation\s+to\s+pay)/i.test(text),
    promo: /(promocj|przecen|wyprzeda[żz]|rabat|-\s?\d{1,2}\s?%|black\s+friday)/i.test(text),
    lowest30: /(najni[żz]sz\w+\s+cen\w+\s+z\s+(okresu\s+)?30|omnibus|30\s+dni\s+przed\s+obni[żz]k)/i.test(text),
    aiChat: /(asystent\s+ai|chatbot|chat\s*gpt|czat\s+ai|ai\s+assistant)/i.test(text),
    minors: /(dzieci|dziecka|nieletni|poniżej\s+16|rodzic\w*\s+zgod)/i.test(text),
    withdrawalBtn: /(odst[aą]p\s+od\s+umowy|withdraw\s+from\s+contract|withdrawal\s+button)/i.test(text),
    health: /(ankiet\w+\s+zdrowot|stan\s+zdrowia|kontuzj|schorzeni|przeciwwskazani|lekarz|dane\s+o\s+zdrowiu)/i.test(text),
    accessStmt: /(deklaracj\w+\s+dost[eę]pno[śs]ci)/i.test(text),
    skip: /(przejd[źz]\s+do\s+(tre[śs]ci|g[łl][óo]wnej)|skip\s+to\s+(main\s+)?content)/i.test(html),
  };

  // Formularze
  const labelMap = {}, labelWrap = [];
  for (const m of html.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/gi)) {
    const a = attrs(m[1]), t = stripTags(m[2]).slice(0, 400);
    if (a.for) labelMap[a.for] = t; if (/<input\b/i.test(m[2])) labelWrap.push({ html: m[2], text: t });
  }
  for (const fm of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    const fa = attrs(fm[1]); const inner = fm[2];
    const fields = [], checks = [];
    for (const im of inner.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)) {
      const tag = im[1].toLowerCase(), a = attrs(im[2]);
      const type = tag === 'input' ? (a.type || 'text').toLowerCase() : tag;
      if (['hidden', 'submit', 'button', 'image', 'reset'].includes(type)) continue;
      const label = (a.id && labelMap[a.id]) || (labelWrap.find((w) => w.html.includes(im[0])) || {}).text || '';
      const f = { type, name: (a.name || a.id || '').slice(0, 60), required: 'required' in a || a['aria-required'] === 'true', ph: (a.placeholder || '').slice(0, 60), label: label.slice(0, 200), ac: a.autocomplete || '' };
      fields.push(f);
      if (type === 'checkbox') {
        const idx = inner.indexOf(im[0]);
        const ctx = label || stripTags(inner.slice(Math.max(0, idx - 120), idx + 420)).slice(0, 400);
        checks.push({ name: f.name, ctx, checked: 'checked' in a, required: f.required });
      }
    }
    const ftxt = stripTags(inner).slice(0, 3000), fl = ftxt.toLowerCase();
    const cm = ftxt.match(CLAUSE_RE);
    const sig2 = `${fa.action || ''} ${fa.id || ''} ${fa.class || ''} ${fields.map((x) => x.name + ' ' + x.ph + ' ' + x.label).join(' ')}`.toLowerCase();
    const hasEmail = fields.some((x) => x.type === 'email' || /mail/.test(x.name));
    const personal = fields.some((x) => ['email', 'tel'].includes(x.type) || /(imi|nazw|name|mail|phone|tel|adres|address|pesel|urodz|birth)/i.test(`${x.name} ${x.ph} ${x.label}`));
    const search = fields.length === 1 && /(search|szukaj|q$|^s$)/i.test(fields[0].name + fields[0].ph + (fa.role || ''));
    if (search || !fields.length) continue;
    const hosted = /list-manage|mailchimp|mailerlite|getresponse|freshmail|sibforms|brevo|sendinblue|convertkit/.test(fa.action || '');
    if (fa.action) for (const v of matchHostVendors(abs(fa.action, pageUrl))) add(v, 'form', false, oneLine(fm[0].slice(0, fm[0].indexOf('>') + 1), 200));
    sig.forms.push({
      action: (fa.action || '').slice(0, 160), method: (fa.method || 'get').toLowerCase(), n: fields.length,
      fields: fields.slice(0, 20).map((x) => ({ type: x.type, name: x.name, required: x.required })),
      personal, newsletter: hasEmail && (/(newsletter|subscribe|zapisz\s+si|sendinblue|mailchimp|mailerlite|getresponse|freshmail|brevo)/.test(sig2 + ' ' + fl) || hosted),
      checks: checks.slice(0, 8), clause: !!cm, clauseText: cm ? oneLine(ftxt.slice(Math.max(0, cm.index - 40), cm.index + cm[0].length + 80), 170) : '', open: oneLine(fm[0].slice(0, fm[0].indexOf('>') + 1), 200),
      health: /(zdrow|chor|kontuzj|lek[óo]w|alergi|dolegliw|przeciwwskaz|health|injur|medical|ci[ąa][żz]a)/i.test(sig2 + ' ' + fl),
      consentLike: checks.some((c) => /(zgod|wyra[żz]am|akceptuj|regulamin|polityk|newsletter|marketing|informacj\w+\s+handlow)/i.test(c.ctx)),
      marketingBundled: checks.some((c) => /(marketing|handlow|newsletter)/i.test(c.ctx) && /(regulamin|polityk|przetwarz)/i.test(c.ctx)),
      captcha: /recaptcha|hcaptcha|turnstile|cf-turnstile/i.test(inner),
      textarea: fields.some((x) => x.type === 'textarea'),
    });
    if (sig.forms.length >= 12) break;
  }
  sig.hasForms = sig.forms.length > 0;
  sig.vendors = [...found.values()].map((e) => ({ key: e.key, name: e.name, cat: e.cat, consent: e.consent, us: e.us, note: e.note, via: e.via, gated: e.gated, ev: e.ev }));
  sig.headers = {};
  for (const k of ['strict-transport-security', 'content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy', 'server', 'x-powered-by']) if (hdrs[k]) sig.headers[k] = String(hdrs[k]).slice(0, 200);
  { // cytat do dowodu: treść po nagłówku H1, bez menu/nagłówka/stopki
    const main = decodeEnt(html.replace(/<(head|script|style|noscript|nav|header|footer|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
    const k = h1 ? main.indexOf(h1) : -1;
    sig.snippet = (k >= 0 ? main.slice(k + h1.length) : main).trim().slice(0, 280);
  }
  return sig;
}

// Cookies z nagłówków Set-Cookie (nazwa + flagi; wartości nigdy nie są zapisywane)
export function parseSetCookies(list) {
  return list.map(({ raw, url }) => {
    const parts = raw.split(';').map((s) => s.trim());
    const name = (parts[0] || '').split('=')[0].slice(0, 80);
    const fl = parts.slice(1).join(';').toLowerCase();
    return { name, secure: /(^|;)\s*secure/.test(fl), httpOnly: /httponly/.test(fl), sameSite: (fl.match(/samesite=(\w+)/) || [])[1] || '', session: !/(max-age|expires)/.test(fl), url };
  }).slice(0, 30);
}
