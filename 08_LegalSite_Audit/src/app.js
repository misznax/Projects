'use strict';
// LegalSite Audit – frontend bez zależności. Zasada bezpieczeństwa: dane ze skanowanych stron są wstawiane WYŁĄCZNIE przez textContent (nigdy innerHTML).
const BASE = location.pathname.replace(/\/?(?:index\.html)?$/, '/');
const safeUrl = (u) => (/^(https?:\/\/|#|\/(?!\/))/i.test(u || '') ? u : '#'); // dozwolone: http(s), kotwice i ścieżki tej samej domeny – nigdy javascript:/data:
function h(tag, p, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(p || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'href') { e.setAttribute('href', safeUrl(v)); if (/^https?:/i.test(v)) { e.target = '_blank'; e.rel = 'noopener noreferrer'; } }
    else if (v === true) e.setAttribute(k, ''); else e.setAttribute(k, v);
  }
  for (const c of kids.flat(9)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return e;
}
const $ = (s, r = document) => r.querySelector(s);
const fmtDate = (t) => (t ? new Date(t).toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' }) : '—');

async function api(method, path, body) {
  const r = await fetch(BASE + 'api/lsa' + path, { method, credentials: 'same-origin', headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(method !== 'GET' ? { 'x-lsa': '1' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const ct = r.headers.get('content-type') || '';
  const d = ct.includes('json') ? await r.json() : await r.text();
  if (!r.ok) throw Object.assign(new Error((d && (d.msg || d.code)) || 'HTTP ' + r.status), { code: d && d.code, status: r.status });
  return d;
}

const ST = { gap: 'Nieprawidłowość', check: 'Do sprawdzenia', unknown: 'Brak danych', pending: 'W trakcie', ok_detected: 'Wykryte', ok_confirmed: 'Potwierdzone', na: 'Nie dotyczy' };
const STLONG = { gap: 'Brak / niezgodność wykryta na stronie lub potwierdzona odpowiedzią', check: 'Wykryto – wymaga sprawdzenia', unknown: 'Brak danych – odpowiedz', pending: 'Do sprawdzenia (zadanie)', ok_detected: 'Wykryte na stronie (do weryfikacji merytorycznej)', ok_confirmed: 'Potwierdzone przez użytkownika', na: 'Nie dotyczy' };
const SEV = { wysoki: 'Priorytet wysoki', sredni: 'Priorytet średni', niski: 'Priorytet niski' };
const SEVN = { wysoki: 3, sredni: 2, niski: 1 };
const AREA = { ident: 'Dane firmy i kontakt', rodo: 'Dane osobowe (RODO)', cookies: 'Cookies i zgody', shop: 'Sprzedaż online', a11y: 'Dostępność', tech: 'Zabezpieczenia strony', special: 'Przypadki szczególne' };
const VER = { verified: 'Podstawa zweryfikowana', partial: 'Podstawa częściowo zweryfikowana', unverified: 'Podstawa niezweryfikowana – sprawdź w źródle' };
const S = { meta: null, id: null, tab: 'podsumowanie', a: null, rep: null, filter: 'open', flash: null, area: '' };
const chip = (cls, t, title) => h('span', { class: 'chip ' + cls, title }, t);

// ── routing ──
async function route() {
  const app = $('#app');
  try {
    if (!S.meta) { S.meta = await api('GET', '/meta'); $('#who').textContent = S.meta.user === 'local' ? '' : S.meta.user; }
    const m = location.hash.match(/^#\/a\/([\w-]+)(?:\/(\w+))?/);
    if (m) { S.id = m[1]; S.tab = m[2] || 'podsumowanie'; await load(); renderAudit(); } else { S.id = null; await renderList(); }
  } catch (e) {
    app.replaceChildren(h('div', { class: 'err' }, e.status === 404 ? 'Nie znaleziono audytu.' : e.status === 403 ? 'Brak dostępu (Cloudflare Access).' : e.status === 501 ? 'Baza D1 nie jest podłączona do Workera.' : 'Błąd: ' + e.message), h('p', {}, h('a', { href: '#/' }, '← Lista audytów')));
  }
}
async function load() { const [a, rep] = await Promise.all([api('GET', '/audits/' + S.id), api('GET', '/audits/' + S.id + '/report')]); S.a = a; S.rep = rep; }
async function reload(msg) { const y = scrollY; await load(); if (msg) S.flash = msg; renderAudit(); scrollTo(0, y); }
window.addEventListener('hashchange', route);

// ── lista audytów ──
async function renderList() {
  const { audits } = await api('GET', '/audits');
  const f = { name: h('input', { type: 'text', placeholder: 'np. Strona klienta – Studio Fit' }), url: h('input', { type: 'url', placeholder: 'https://klient.pl', required: true }), role: h('select', {}, h('option', { value: 'contractor' }, 'Jestem wykonawcą (mam zlecenie klienta)'), h('option', { value: 'owner' }, 'Jestem właścicielem strony')), note: h('input', { type: 'text', placeholder: 'Podstawa uprawnienia, np. umowa z 01.12.2026 / zgoda e-mail' }), ok: h('input', { type: 'checkbox' }) };
  const msg = h('div');
  const form = h('div', { class: 'card' }, h('h2', { text: 'Nowy audyt' }),
    h('label', { text: '1. Nazwa audytu' }), f.name, h('label', { text: '2. Adres strony (https://…)' }), f.url, h('label', { text: '3. Twoja rola' }), f.role, h('label', { text: '4. Podstawa uprawnienia do skanowania (zapisywana w dzienniku)' }), f.note,
    h('label', { class: 'chk' }, f.ok, h('span', { text: 'Potwierdzam, że jestem właścicielem tej strony lub mam zgodę właściciela na jej skanowanie. Skaner pobiera tylko publiczne strony (identyfikuje się jako LegalSiteAuditBot, respektuje robots.txt).' })),
    msg, h('button', { class: 'pri', onclick: async (ev) => { ev.target.disabled = true; msg.replaceChildren(); try { const r = await api('POST', '/audits', { name: f.name.value, url: f.url.value, role: f.role.value, authNote: f.note.value, authorized: f.ok.checked }); location.hash = '#/a/' + r.id + '/profil'; } catch (e) { msg.replaceChildren(h('div', { class: 'err', text: e.message })); ev.target.disabled = false; } } }, 'Utwórz audyt'));
  $('#app').replaceChildren(h('h1', { text: 'Audyty' }), audits.length ? h('div', { class: 'grid' }, audits.map((a) => h('a', { class: 'card', href: '#/a/' + a.id + '/podsumowanie', style: 'text-decoration:none;color:inherit' }, h('h3', { text: a.name }), h('div', { class: 'muted small', text: a.host }), h('div', { class: 'muted small', text: 'Ostatnia zmiana: ' + fmtDate(a.updated) })))) : h('p', { class: 'muted', text: 'Brak audytów – utwórz pierwszy poniżej.' }), form);
}

// ── widok audytu ──
const TABS = [['podsumowanie', 'Podsumowanie'], ['braki', 'Braki'], ['weryfikacja', 'Weryfikacja'], ['skan', 'Skan'], ['profil', 'Profil'], ['dostawcy', 'Dostawcy'], ['dokumenty', 'Dokumenty'], ['raport', 'Raport'], ['dziennik', 'Dziennik']];
function renderAudit() {
  const { a, rep } = S, app = $('#app');
  const flash = S.flash; S.flash = null;
  const body = { podsumowanie: tabPodsumowanie, braki: tabBraki, weryfikacja: tabWeryf, skan: tabSkan, profil: tabProfil, dostawcy: tabDostawcy, dokumenty: tabDok, raport: tabRaport, dziennik: tabLog }[S.tab] || tabPodsumowanie;
  const sp = split(rep), nGap = sp.main.length + sp.side.length;
  app.replaceChildren(...[
    h('p', { class: 'noprint small' }, h('a', { href: '#/' }, '← Wszystkie audyty')),
    h('div', { class: 'ahead' }, h('div', {}, h('h1', { text: a.audit.name }), h('div', { class: 'muted small' }, h('a', { href: a.audit.url }, a.audit.url), ' · ostatni skan: ' + (a.scan && a.scan.status === 'done' ? fmtDate(a.scan.finished) : 'brak'))),
      h('div', { class: 'row noprint' }, h('label', { class: 'chk', style: 'margin:0' }, h('input', { type: 'checkbox', checked: document.body.classList.contains('client'), onchange: (e) => { document.body.classList.toggle('client', e.target.checked); if (S.tab === 'raport') renderAudit(); } }), h('span', { text: 'Tryb klienta (ukryj warstwę wykonawcy)' })), h('button', { class: 'gold', onclick: goScan }, 'Skanuj ponownie'))),
    h('nav', { class: 'tabs noprint' }, TABS.map(([k, l]) => h('a', { href: '#/a/' + S.id + '/' + k, class: S.tab === k ? 'on' : '' }, l, k === 'podsumowanie' && nGap ? h('span', { class: 'n red', title: 'Nieprawidłowości', text: nGap }) : null, k === 'braki' ? h('span', { class: 'n', title: 'Otwarte pozycje', text: rep.open.length }) : null))),
    flash ? h('div', { class: 'ok', text: flash }) : null,
    body()].filter(Boolean));
}

// ── podział ustaleń: główne / poboczne / do potwierdzenia ──
function split(rep) {
  const act = rep.items.filter((i) => i.status !== 'na');
  const rank = (a, b) => SEVN[b.sev] - SEVN[a.sev] || (a.kind === 'obowiazek' ? 0 : 1) - (b.kind === 'obowiazek' ? 0 : 1);
  const isMain = (i) => i.kind === 'obowiazek' || i.sev === 'wysoki' || (i.kind === 'zalezny' && i.sev !== 'niski');
  return {
    main: act.filter((i) => i.status === 'gap' && isMain(i)).sort(rank),
    side: act.filter((i) => i.status === 'gap' && !isMain(i)).sort(rank),
    confirm: act.filter((i) => ['check', 'unknown', 'pending'].includes(i.status)).sort(rank),
    ok: act.filter((i) => i.status === 'ok_detected' || i.status === 'ok_confirmed'),
    na: rep.items.filter((i) => i.status === 'na'),
  };
}
const delivTitles = (i) => (i.deliver || []).map((id) => (S.rep.deliverables.find((d) => d.id === id) || {}).title).filter(Boolean);
function kv(rows) {
  const r = rows.filter(([, v]) => v && (v.nodeType || String(v).trim()));
  return r.length ? h('dl', { class: 'kv' }, r.map(([k, v]) => [h('dt', { text: k }), h('dd', {}, v)])) : null;
}
// Wyróżnia w tekście to, co ważne: negatywne ustalenia (czerwone), liczby „2 z 3”, kody HTTP i adresy stron. Budowane węzłami DOM – bez innerHTML.
const RICH = /(https?:\/\/[^\s,;)]*[^\s,;).])|(Nie wykryto|Nie znaleziono|nie wykryto|nie znaleziono|Brak|brak|BEZ szyfrowania|nie działa|HTTP [45]\d\d|domyślnie zaznaczon\w+|bez klauzuli|bez linku)|(\b\d+ z \d+\b)/g;
function rich(t) {
  t = String(t == null ? '' : t); const out = []; let last = 0;
  for (const m of t.matchAll(RICH)) {
    if (m.index > last) out.push(t.slice(last, m.index));
    out.push(m[1] ? h('a', { class: 'purl', href: m[1], text: m[1] }) : m[2] ? h('b', { class: 'neg', text: m[0] }) : h('b', { class: 'hl', text: m[0] }));
    last = m.index + m[0].length;
  }
  if (last < t.length) out.push(t.slice(last));
  return out;
}
const evList = (i) => (i.ev && i.ev.length ? h('ul', { class: 'ev' }, i.ev.map((e) => h('li', {}, rich(e)))) : null);
const srcLinks = (i) => (i.src && i.src.length ? [' — ', i.src.map((u, k) => [k ? ', ' : '', h('a', { href: u }, 'źródło ' + (k + 1))])] : null);

// ── warstwa wykonawcy (zwijana; w trybie klienta ukryta) ──
function builderBox(b, label, open) {
  if (!b) return null;
  // Kolejność: 1. LINKI (gdzie kliknąć) → 2. gdzie w systemie → 3. kroki → 4. jak sprawdzić
  return h('details', { class: 'builder', open: !!open }, h('summary', {}, h('span', { class: 'tag', text: 'DLA WYKONAWCY' }), ' ' + (label || 'jak to zapewnić – linki, gdzie, kroki')),
    b.links && b.links.length ? h('div', { class: 'bsec' }, h('span', { class: 'bk', text: 'Linki – otwórz najpierw' }), h('div', { class: 'blinks' }, b.links.map((l) => h('a', { class: 'lnk', href: l.u }, l.t, h('span', { class: 'ext', text: ' ↗' }))))) : null,
    b.where ? h('div', { class: 'bsec' }, h('span', { class: 'bk', text: 'Gdzie' }), h('div', { class: 'bw', text: b.where })) : null,
    b.steps && b.steps.length ? h('div', { class: 'bsec' }, h('span', { class: 'bk', text: 'Kroki' }), h('ol', { class: 'st' }, b.steps.map((s) => h('li', { text: s })))) : null,
    b.verify ? h('div', { class: 'bsec' }, h('span', { class: 'bk', text: 'Jak sprawdzić' }), h('div', { text: b.verify })) : null);
}
const itemHead = (i, n) => h('div', { class: 'head' }, h('span', { class: 'num', text: n }), h('div', { class: 'ttl' }, h('h3', { text: i.title }),
  h('div', { class: 'chips' }, chip('c-' + i.status, i.status === 'gap' ? gapKind(i) : ST[i.status], STLONG[i.status]), i.status !== 'na' ? chip('c-sev s-' + i.sev, SEV[i.sev]) : null, chip('c-v', AREA[i.group] || i.groupLabel), chip('c-v', i.kindLabel))));

// ── Karta nieprawidłowości – prosto i po kolei: CO JEST ŹLE → WYMAGANIE PRAWNE → ŹRÓDŁO → OPIS → DOWÓD → CO ZROBIĆ ──
const SRC_LABELS = [[/isap\.sejm|dziennikustaw|prawo\.sejm/, 'Tekst ustawy (ISAP)'], [/eur-lex/, 'Tekst aktu UE (EUR-Lex)'], [/bip\.uodo|uodo\.gov/, 'UODO'], [/uokik/, 'UOKiK'], [/edpb/, 'EDPB'], [/gov\.pl/, 'gov.pl']];
const srcLabel = (u, k) => { for (const [re, t] of SRC_LABELS) if (re.test(u)) return t; try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return 'Źródło ' + (k + 1); } };
const shortBasis = (t) => String(t).replace(/\s*\(.*$/, '').trim();
const srcBtns = (i) => (i.src && i.src.length ? h('div', { class: 'blinks' }, i.src.map((u, k) => { const same = i.basis.length === i.src.length; const t = same ? shortBasis(i.basis[k]) : shortBasis(i.basis[0]) + ' – ' + srcLabel(u, k); return h('a', { class: 'lnk', href: u, title: srcLabel(u, k) }, t, h('span', { class: 'ext', text: ' ↗' })); })) : h('span', { class: 'small muted', text: 'Brak linku do źródła – sprawdź brzmienie przepisu ręcznie.' }));
const rw = (label, cls, ...kids) => h('div', { class: 'rw ' + cls }, h('div', { class: 'rl', text: label }), h('div', { class: 'rv' }, ...kids));
const NEG = /(nie wykryto|nie znaleziono|\bbrak|błęd|bez klauzuli|nie działa|HTTP [45]\d\d|zbyt krótk|niezgodn|sprzeczn)/i;
const isNeg = (t) => NEG.test(t) && !/^znaleziono na stronie/i.test(t);
const gapKind = (i) => (i.ev.some((e) => /nie wykryto|nie znaleziono|\bbrak/i.test(e)) ? 'BRAK' : 'BŁĄD');
function problemRow(i) {
  const neg = i.ev.filter(isNeg), pos = i.ev.filter((e) => !isNeg(e));
  const main = neg.length ? neg : (i.ev.length ? i.ev : [i.reason || '']).filter(Boolean);
  const label = i.status === 'gap' ? 'Co jest źle' : i.status === 'na' ? 'Dlaczego nie dotyczy' : ['check', 'unknown', 'pending'].includes(i.status) ? 'Do sprawdzenia' : 'Wynik skanu';
  return rw(label, i.status === 'gap' ? 'bad' : 'neu', h('ul', { class: 'pl' }, main.map((e) => h('li', {}, rich(e)))), neg.length && pos.length ? h('div', { class: 'small muted fnd' }, pos.map((e) => h('div', {}, rich(e)))) : null);
}
const lawRow = (i) => rw('Wymaganie prawne', 'law', h('ul', { class: 'bl' }, i.basis.map((b) => h('li', { text: b }))), i.verify !== 'verified' ? h('div', { class: 'small muted', text: VER[i.verify] + ' – sprawdź brzmienie w źródle.' }) : null);
const srcRow = (i) => rw('Źródło', 'src', srcBtns(i));
const descRow = (i) => rw('Opis', 'desc', h('div', { text: i.why }), i.consequence && i.open ? h('div', { class: 'cons' }, h('b', { class: 'ck', text: 'Skutek' }), rich(i.consequence)) : null);
const proofItem = (p) => (p.kind === 'scope'
  ? h('details', { class: 'scope' }, h('summary', {}, h('b', { text: p.sum }), ' – kliknij, aby zobaczyć które'), p.what ? h('div', { class: 'small', text: p.what }) : null, h('ul', { class: 'small' }, (p.list || []).map((u) => h('li', {}, h('a', { class: 'purl', href: u, text: u })))), p.skipped && p.skipped.length ? h('div', { class: 'small muted', text: 'Pominięto (brak poprawnej odpowiedzi): ' + p.skipped.join(', ') }) : null)
  : h('div', { class: 'proof' }, p.where ? h('a', { class: 'purl', href: p.where, text: p.where }) : null, p.what ? h('div', { class: 'pwhat', text: p.what }) : null, p.code ? h('pre', { class: 'code', text: p.code }) : null));
function proofRow(i, max = 3) {
  const pr = i.proof || [];
  return rw('Dowód', 'prf', pr.length ? h('div', { class: 'proofs' }, pr.slice(0, max).map(proofItem), pr.length > max ? h('details', { class: 'morep' }, h('summary', { text: '+ ' + (pr.length - max) + ' więcej' }), pr.slice(max).map(proofItem)) : null) : h('div', { class: 'small muted', text: 'Ten skan nie zapisał dowodu dla tej pozycji – uruchom skan ponownie.' }));
}
const actionBlock = (i, dl) => h('div', { class: 'act' }, h('div', {}, h('span', { class: 'k', text: 'Co zrobić: ' }), h('b', { class: 'fix', text: i.fix })), dl && dl.length ? h('div', { class: 'small' }, h('span', { class: 'k', text: 'Klient dostarcza: ' }), dl.join('; ')) : null);
const coreRows = (i) => h('div', { class: 'rows' }, problemRow(i), lawRow(i), srcRow(i), descRow(i), proofRow(i));

// ── karta skrócona (dla klienta) ──
function findingCard(i, n) {
  return h('div', { class: 'card item f-card i-' + i.status, id: 'f-' + i.id }, itemHead(i, n), coreRows(i), actionBlock(i, delivTitles(i)));
}
// ── karta pełna (dla wykonawcy): + uzasadnienie, jak zapewnić, odpowiedzi ──
function itemCard(i, n, o = {}) {
  if (i.status === 'na') return h('div', { class: 'card item i-na', id: 'r-' + i.id }, itemHead(i, n), h('div', { class: 'muted small', text: i.reason }));
  const more = h('details', { class: 'more', open: !!o.open }, h('summary', { text: 'Pewność ustaleń i data weryfikacji podstawy' }),
    kv([['Weryfikacja podstawy', VER[i.verify] + ' (' + i.verifiedOn + ')'], ['Pewność ustaleń', i.conf || '']]));
  return h('div', { class: 'card item i-' + i.status, id: 'r-' + i.id }, itemHead(i, n), coreRows(i),
    i.open ? actionBlock(i, o.deliver ? delivTitles(i) : null) : null,
    i.conflict ? h('div', { class: 'warn', text: 'Uwaga: potwierdzenie użytkownika jest sprzeczne z wynikiem skanu – zachowaj dowód (dokument/zrzut).' }) : null,
    more,
    o.builder !== false && (i.open || o.always) ? builderBox(i.builder, null, o.open) : null,
    o.answers ? answerUi(i) : (i.answer ? h('div', { class: 'small muted', text: 'Odpowiedź: ' + i.answerLabel + (i.note ? ' – ' + i.note : '') }) : null));
}

function answerUi(i) {
  const note = h('input', { type: 'text', placeholder: 'Notatka (opcjonalnie)', value: i.note || '' });
  const ev = h('input', { type: 'url', placeholder: 'Link do dowodu (np. plik na Dysku Google) – wymagany dla „Potwierdzam i załączam dokument”', value: i.evidence || '' });
  const msg = h('div');
  const save = async (ans) => { msg.replaceChildren(); try { await api('PUT', '/audits/' + S.id + '/confirm', { rule: i.id, answer: ans, note: note.value, evidence: ev.value }); await reload('Zapisano odpowiedź: ' + (ans ? S.meta.answers[ans] : 'wyczyszczono')); } catch (e) { msg.replaceChildren(h('div', { class: 'err', text: e.message })); } };
  return h('div', { class: 'nocl' }, h('div', { class: 'q' }, h('b', { class: 'k', text: 'Pytanie' }), i.ask),
    h('div', { class: 'ans' }, Object.entries(S.meta.answers).map(([k, l]) => h('button', { class: i.answer === k ? 'on' : '', onclick: () => save(k) }, l)), i.answer ? h('button', { onclick: () => save(''), title: 'Usuń odpowiedź (zmiana zostanie zapisana w dzienniku)' }, 'Wyczyść') : null),
    h('div', { class: 'row' }, h('div', { style: 'flex:1;min-width:220px' }, note), h('div', { style: 'flex:2;min-width:260px' }, ev)), msg,
    i.answer ? h('div', { class: 'small muted', text: 'Ostatnia odpowiedź: ' + i.answerLabel + ' · ' + (i.answerBy || '') + ' · ' + fmtDate(i.answerAt) }) : null);
}

// ── Podsumowanie: widok dla klienta (główne → poboczne) ──
const cut = (t, n) => (t && t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t || '');
const goScan = () => { location.hash = '#/a/' + S.id + '/skan'; setTimeout(() => $('#scanbtn') && $('#scanbtn').click(), 50); };
const KEY = [['cookies.cmp', 'Baner zgód na cookies'], ['cookies.prior', 'Skrypty śledzące blokowane do czasu zgody'], ['cookies.info', 'Polityka cookies'], ['rodo.policy', 'Polityka prywatności'], ['rodo.form_clause', 'Klauzula informacyjna przy formularzach'], ['rodo.consent_checkbox', 'Poprawne pola zgody w formularzach'], ['rodo.newsletter', 'Newsletter: zgoda i potwierdzenie zapisu'], ['rodo.health', 'Dane o zdrowiu: odrębna zgoda'], ['tech.https', 'HTTPS i HSTS'], ['tech.headers', 'Nagłówki bezpieczeństwa'], ['tech.cookie_flags', 'Zabezpieczenia ciasteczek'], ['shop.withdrawal', 'Pouczenie o odstąpieniu od umowy']];
function tiles(sp) {
  const T = (cls, n, label, sub) => h('div', { class: 'tile t-' + cls }, h('b', { text: n }), h('span', { class: 'tl', text: label }), h('span', { class: 'ts', text: sub }));
  return h('div', { class: 'tiles' }, T('gap', sp.main.length + sp.side.length, 'Nieprawidłowości', sp.main.length + ' istotnych · ' + sp.side.length + ' rekomendacji'), T('check', sp.confirm.length, 'Do potwierdzenia', 'skan nie rozstrzyga – potrzebne dane od klienta'), T('ok', sp.ok.length, 'Wykryte jako w porządku', 'obecność wykryta – treść do weryfikacji'), T('na', sp.na.length, 'Nie dotyczy', 'wg profilu strony'));
}
function keyPoints(rep) {
  const by = new Map(rep.items.map((i) => [i.id, i])), kind = (s) => (s === 'gap' ? 'gap' : s.startsWith('ok') ? 'ok' : 'check'), ICO = { gap: '✖', check: '?', ok: '✔' };
  const rows = KEY.map(([id, label]) => [by.get(id), label]).filter(([i]) => i && i.status !== 'na');
  if (!rows.length) return null;
  return h('div', { class: 'kps' }, rows.map(([i, label]) => h('div', { class: 'kp k-' + kind(i.status) }, h('span', { class: 'ico', 'aria-hidden': 'true', text: ICO[kind(i.status)] }), h('div', {}, h('b', { text: label }), h('span', { class: 'kst', text: ' – ' + ST[i.status].toLowerCase() }), h('div', { class: 'small muted', text: cut(i.ev[0] || '', 120) })))));
}
function areaBar(main) {
  const by = {}; main.forEach((i) => { by[i.group] = (by[i.group] || 0) + 1; });
  const mk = (k, label, n) => h('button', { class: 'pill' + (S.area === k ? ' on' : ''), onclick: () => { S.area = S.area === k ? '' : k; const y = scrollY; renderAudit(); scrollTo(0, y); } }, label + ' ', h('b', { text: n }));
  return h('div', { class: 'row noprint pills' }, h('span', { class: 'small muted', text: 'Obszar:' }), mk('', 'Wszystkie', main.length), Object.entries(by).sort((x, y) => y[1] - x[1]).map(([k, n]) => mk(k, AREA[k] || k, n)));
}
const ICO = { gap: '✖', check: '?', unknown: '?', pending: '…' };
const jumpTo = (id) => () => { const e = document.getElementById('f-' + id) || document.getElementById('r-' + id); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
const confirmRow = (i, n) => h('div', { class: 'crow i-' + i.status }, h('span', { class: 'num', text: n }), h('div', { class: 'cbody' },
  h('div', { class: 'ctitle' }, h('b', { class: 'ct', text: i.title }), chip('c-' + i.status, ST[i.status], STLONG[i.status]), chip('c-sev s-' + i.sev, SEV[i.sev])),
  i.ask ? h('div', { class: 'cask' }, h('span', { class: 'k', text: 'Do ustalenia' }), h('div', { class: 'qtxt' }, rich(i.ask))) : null,
  i.ev[0] ? h('div', { class: 'small muted cev' }, rich(i.ev[0])) : null));
const sideRow = (i, n) => h('div', { class: 'srow' }, h('span', { class: 'num', text: n }), h('div', { class: 'cbody' },
  h('div', { class: 'ctitle' }, h('b', { class: 'ct', text: i.title }), chip('c-sev s-' + i.sev, SEV[i.sev])),
  h('div', { class: 'sfix' }, h('span', { class: 'k', text: 'Co zrobić' }), h('b', { text: i.fix })),
  i.ev[0] ? h('div', { class: 'small muted cev' }, rich(cut(i.ev[0], 170))) : null));
const sevName = (n) => (n >= 3 ? 'wysoki' : n === 2 ? 'sredni' : 'niski');
function deliverCards(open, pre) {
  return S.rep.deliverables.map((d, k) => h('div', { class: 'client-box' },
    h('div', { class: 'cb-head' }, h('span', { class: 'tag', text: 'DLA KLIENTA' }), h('span', { class: 'cb-n', text: pre + (k + 1) }), h('div', { class: 'cb-chips' }, chip('c-sev s-' + sevName(d.sev), SEV[sevName(d.sev)]), chip('c-v', d.rules.length + ' ' + (d.rules.length === 1 ? 'punkt' : d.rules.length < 5 ? 'punkty' : 'punktów')))),
    h('h3', { class: 'cb-title', text: d.title }),
    h('div', { class: 'cb-ask' }, h('span', { class: 'k', text: 'Do dostarczenia' }), h('div', { class: 'qtxt', text: d.ask })),
    h('div', { class: 'cb-row' }, h('span', { class: 'k', text: 'Forma' }), h('span', { class: 'fmt', text: d.format })),
    h('div', { class: 'cb-row' }, h('span', { class: 'k', text: 'Potrzebne do' }), h('div', { class: 'rchips' }, d.rules.map((r) => h('button', { class: 'rchip r-' + r.status, title: 'Pokaż punkt: ' + r.title + ' (' + ST[r.status] + ')', onclick: jumpTo(r.id) }, h('span', { class: 'ri', text: ICO[r.status] || '•' }), r.title)))),
    builderBox(d.builder, null, open)));
}
function summaryBlocks(o = {}) {
  const { rep } = S, sp = split(rep), out = [], rp = !!o.report;
  let sn = 0; const sec = (t, n, id) => h('h2', { id }, ++sn + '. ' + t, n != null ? h('span', { class: 'cnt', text: n }) : null);
  out.push(tiles(sp), h('p', { class: 'muted small', text: 'Liczby dotyczą ' + (rep.stats.applicable) + ' punktów z oceny reguł (wersja ' + rep.rulesVersion + '). Aplikacja nie podaje łącznego wskaźnika zgodności – brak nieprawidłowości nie oznacza, że strona jest zgodna z prawem.' }));
  const kp = keyPoints(rep); if (kp) out.push(sec('Zgody i zabezpieczenia – szybki przegląd'), kp);
  out.push(sec('Najważniejsze nieprawidłowości', sp.main.length, 'sec-main')); const mn = sn;
  out.push(h('p', { class: 'muted small', text: 'Obowiązki prawne i punkty o wysokim priorytecie, wykryte na stronie – od najważniejszych. Każdy punkt: co wykryto → skutek → co zrobić.' }));
  if (!sp.main.length) out.push(h('div', { class: 'ok', text: 'Skan nie wykrył istotnych nieprawidłowości. To nie oznacza zgodności z prawem – zob. „Do potwierdzenia” i ograniczenia audytu poniżej.' }));
  else { if (!rp && sp.main.length > 1) out.push(areaBar(sp.main)); sp.main.filter((i) => rp || !S.area || i.group === S.area).forEach((i) => out.push(findingCard(i, mn + '.' + (sp.main.indexOf(i) + 1)))); }
  if (sp.confirm.length) { out.push(sec('Do potwierdzenia z klientem', sp.confirm.length, 'sec-confirm'), h('p', { class: 'muted small', text: 'Skan statyczny nie rozstrzyga tych punktów (dokumenty wewnętrzne, konfiguracja, zachowanie w przeglądarce). Potrzebna informacja lub dowód od klienta.' })); const cn = sn; sp.confirm.forEach((i, k) => out.push(confirmRow(i, cn + '.' + (k + 1)))); }
  if (rep.deliverables.length) {
    out.push(sec('Co klient musi dostarczyć', rep.deliverables.length, 'sec-deliver'));
    if (rp) out.push(...deliverCards(true, sn + '.'));
    else out.push(h('table', { class: 'dtab' }, h('tr', {}, ['Nr', 'Co dostarcza klient', 'Forma', 'Priorytet', 'Punktów'].map((t) => h('th', { text: t }))), rep.deliverables.map((d, k) => h('tr', {}, h('td', { text: sn + '.' + (k + 1) }), h('td', {}, h('b', { class: 'dt', text: d.title }), h('div', { class: 'dask', text: d.ask })), h('td', {}, h('span', { class: 'fmt', text: d.format })), h('td', {}, chip('c-sev s-' + sevName(d.sev), SEV[sevName(d.sev)])), h('td', {}, h('span', { class: 'cnt', text: String(d.rules.length) }))))), h('p', { class: 'noprint small' }, h('a', { href: '#/a/' + S.id + '/braki' }, 'Instrukcje dla wykonawcy (gdzie, jak, linki) → zakładka Braki')));
  }
  if (sp.side.length) { out.push(sec('Rekomendacje dodatkowe (poboczne)', sp.side.length, 'sec-side'), h('p', { class: 'muted small', text: 'Dobre praktyki i rekomendacje techniczne o niższym priorytecie – warto wdrożyć przy okazji.' })); const sd = sn; sp.side.forEach((i, k) => out.push(sideRow(i, sd + '.' + (k + 1)))); }
  if (sp.ok.length) out.push(sec('Co jest w porządku', sp.ok.length), h('details', { class: 'more', open: rp }, h('summary', { text: 'Pokaż listę' }), h('ul', { class: 'ev' }, sp.ok.map((i) => h('li', {}, h('b', { text: i.title }), ' – ' + ST[i.status].toLowerCase() + ' · ' + (AREA[i.group] || ''))))), h('p', { class: 'small muted', text: '„Wykryte” oznacza, że element jest na stronie; jego treść i kompletność wymagają weryfikacji merytorycznej.' }));
  out.push(sec('Ograniczenia tego audytu'), h('div', { class: 'limits' }, h('ul', { class: 'ev' },
    h('li', { text: 'Skan statyczny: do 12 stron, kod HTML i nagłówki – bez wykonywania JavaScriptu (narzędzia ładowane przez GTM mogą być niewidoczne).' }),
    h('li', {}, rep.behavior.done ? 'Test zachowania cookies przed i po zgodzie: wykonany (' + rep.behavior.at + ').' : [h('b', { text: 'Test zachowania cookies przed i po zgodzie: niewykonany' }), ' – punkty o cookies to ocena prawdopodobna ze skanu statycznego. ', rp ? null : h('a', { href: '#/a/' + S.id + '/skan' }, 'Dodaj wynik testu →')]),
    h('li', { text: 'Dokumentów wewnętrznych (umowy powierzenia, rejestr czynności, procedury) nie widać ze strony – wymagają informacji od klienta.' }),
    h('li', { text: 'Raport nie jest poradą prawną i nie stwierdza zgodności. Przed wdrożeniem zmian zalecany przegląd prawnika.' }))));
  if (sp.na.length) out.push(h('details', { class: 'more', open: rp }, h('summary', { text: 'Punkty, które nie dotyczą tej strony (' + sp.na.length + ')' }), h('ul', { class: 'ev' }, sp.na.map((i) => h('li', {}, h('b', { text: i.title }), ' – ' + i.reason)))));
  return out;
}
function tabPodsumowanie() {
  const done = S.a.scan && S.a.scan.status === 'done', out = [];
  if (!done) out.push(h('div', { class: 'cta' }, h('div', {}, h('b', { text: 'Skan nie został jeszcze wykonany.' }), h('div', { class: 'small', text: 'Poniższe liczby wynikają tylko z profilu strony – po skanie zobaczysz wykryte nieprawidłowości.' })), h('button', { class: 'gold', onclick: goScan }, 'Uruchom skan')));
  out.push(...summaryBlocks());
  return h('div', {}, out);
}

// ── Braki: warstwa wykonawcy (pełne karty, instrukcje) ──
function tabBraki() {
  const { rep } = S, sp = split(rep), out = [];
  const noScan = !(S.a.scan && S.a.scan.status === 'done');
  if (noScan) out.push(h('div', { class: 'warn' }, 'Skan nie został jeszcze wykonany – pozycje zależne od strony pokazują „Brak danych”. ', h('a', { href: '#/a/' + S.id + '/skan' }, 'Przejdź do skanu →')));
  if (!rep.behavior.done) out.push(h('div', { class: 'warn' }, 'Test zachowania cookies w przeglądarce nie został wykonany – reguły o cookies opierają się na skanie statycznym (oznaczone jako „prawdopodobne”). ', h('a', { href: '#/a/' + S.id + '/skan' }, 'Dodaj wynik testu →')));
  const jump = (id, label, n) => h('button', { class: 'pill', onclick: () => { const e = document.getElementById(id); if (e) e.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, label + ' ', h('b', { text: n }));
  out.push(h('div', { class: 'row noprint pills' }, h('span', { class: 'small muted', text: 'Przejdź do:' }), jump('b-gap', 'Nieprawidłowości', sp.main.length + sp.side.length), jump('b-confirm', 'Do potwierdzenia', sp.confirm.length), jump('b-deliver', 'Co klient dostarcza', rep.deliverables.length)));
  out.push(h('h2', { id: 'b-gap' }, '1. Nieprawidłowości', h('span', { class: 'cnt', text: sp.main.length + sp.side.length })));
  if (!sp.main.length && !sp.side.length) out.push(h('p', { class: 'muted', text: 'Brak wykrytych nieprawidłowości. To nie oznacza pełnej zgodności – sprawdź „Do potwierdzenia” i zakładkę Weryfikacja.' }));
  let k = 0;
  if (sp.main.length) { out.push(h('h3', { class: 'sub', text: 'Istotne (obowiązki prawne, priorytet wysoki)' })); sp.main.forEach((i) => out.push(itemCard(i, '1.' + ++k, { deliver: true }))); }
  if (sp.side.length) { out.push(h('h3', { class: 'sub', text: 'Rekomendacje dodatkowe (poboczne)' })); sp.side.forEach((i) => out.push(itemCard(i, '1.' + ++k, { deliver: true }))); }
  out.push(h('h2', { id: 'b-confirm' }, '2. Do potwierdzenia z klientem', h('span', { class: 'cnt', text: sp.confirm.length })));
  if (!sp.confirm.length) out.push(h('p', { class: 'muted', text: 'Brak punktów do potwierdzenia.' }));
  sp.confirm.forEach((i, j) => out.push(itemCard(i, '2.' + (j + 1), { deliver: true })));
  out.push(h('h2', { id: 'b-deliver' }, '3. Co klient musi dostarczyć', h('span', { class: 'cnt', text: rep.deliverables.length })));
  if (!rep.deliverables.length) out.push(h('p', { class: 'muted', text: 'Brak otwartych pozycji wymagających materiałów od klienta.' }));
  out.push(...deliverCards(false, '3.'));
  return h('div', {}, out);
}

// ── Weryfikacja (5 odpowiedzi) ──
function tabWeryf() {
  const { rep } = S;
  const flt = { open: (i) => i.open, all: (i) => i.status !== 'na', ok: (i) => ['ok_detected', 'ok_confirmed'].includes(i.status), na: (i) => i.status === 'na' };
  const sel = h('select', { onchange: (e) => { S.filter = e.target.value; renderAudit(); } }, [['open', 'Do rozstrzygnięcia'], ['ok', 'Wykryte / potwierdzone'], ['all', 'Wszystkie dotyczące'], ['na', 'Nie dotyczy']].map(([v, l]) => h('option', { value: v, selected: S.filter === v }, l)));
  const out = [h('p', { class: 'muted', text: 'Dla każdej pozycji wybierz odpowiedź: Potwierdzam · Nie · Nie wiem · Muszę to sprawdzić · Potwierdzam i załączam dokument. Zapisujemy datę, użytkownika i dowód; odpowiedź można zmienić (historia zostaje w dzienniku).' }), h('div', { class: 'row' }, h('label', { text: 'Pokaż:' }), h('div', { style: 'min-width:240px' }, sel))];
  let n = 0;
  for (const g of rep.groups) { const its = g.items.filter(flt[S.filter]); if (!its.length) continue; out.push(h('h2', { text: g.label })); for (const i of its) out.push(itemCard(i, ++n, { answers: i.status !== 'na', builder: true, always: true })); }
  if (!n) out.push(h('p', { class: 'muted', text: 'Brak pozycji w tym filtrze.' }));
  return h('div', {}, out);
}

// ── Skan ──
function tabSkan() {
  const { a, rep } = S, sum = a.summary, out = [];
  const bar = h('i'), info = h('div', { class: 'small muted' }), msg = h('div');
  const btn = h('button', { id: 'scanbtn', class: 'pri', onclick: async () => {
    btn.disabled = true; msg.replaceChildren(); info.textContent = 'Start skanu…';
    try {
      const { scanId } = await api('POST', '/audits/' + S.id + '/scan'); let r, n = 0;
      do { r = await api('POST', '/scans/' + scanId + '/step'); bar.style.width = Math.min(100, Math.round(((r.n || 0) / 12) * 100)) + '%'; info.textContent = r.pre && !r.n ? 'Sprawdzono robots.txt, sitemapę i przekierowanie HTTPS…' : `Przeskanowano stron: ${r.n || 0}, w kolejce: ${r.queued || 0}`; } while (!r.done && ++n < 80);
      if (r.status === 'error') throw new Error(r.err || 'Skan zakończył się błędem');
      S.flash = 'Skan zakończony: ' + r.n + ' stron. Poniżej wykryte nieprawidłowości.'; location.hash = '#/a/' + S.id + '/podsumowanie';
    } catch (e) { msg.replaceChildren(h('div', { class: 'err', text: e.message })); btn.disabled = false; }
  } }, a.scan && a.scan.status === 'done' ? 'Uruchom skan ponownie' : 'Uruchom skan');
  out.push(h('div', { class: 'card' }, h('h3', { text: 'Skan statyczny strony' }), h('p', { class: 'muted small', text: 'Pobiera do 12 stron tej samej domeny (najpierw polityki, regulamin, kontakt, sklep), analizuje kod HTML i nagłówki. Nie wykonuje JavaScriptu – dlatego narzędzia ładowane przez GTM lub skrypty dynamiczne są widoczne tylko częściowo. Nie wykonuje też testu zachowania cookies w przeglądarce (patrz niżej).' }), h('div', { class: 'row' }, btn), h('div', { class: 'bar', style: 'margin-top:8px' }, bar), info, msg));
  if (!sum) { out.push(h('p', { class: 'muted', text: 'Brak wyników skanu.' })); out.push(behaviorCard()); return h('div', {}, out); }
  const pre = sum.pre || {};
  out.push(h('div', { class: 'card' }, h('h3', { text: 'Wyniki wstępne' }), h('ul', { class: 'ev' },
    h('li', { text: 'robots.txt: ' + (pre.robots || '?') + ' · sitemap: ' + (pre.sitemap ? 'tak' : 'nie wykryto') }), h('li', { text: 'Przekierowanie http→https: ' + (pre.httpRedirect || '?') }),
    h('li', { text: 'Platforma: ' + ((sum.platform || []).join(', ') || 'nie rozpoznano') }), h('li', { text: 'Mechanizm zgód (CMP): ' + ((sum.cmp || []).map((c) => c.name).join(', ') || 'nie wykryto') }),
    h('li', { text: 'Formularze: ' + (sum.forms || []).length + ' (z danymi osobowymi: ' + (sum.formsPersonal || []).length + ')' })), (sum.warnings || []).map((w) => h('div', { class: 'warn', text: w }))));
  out.push(h('div', { class: 'card' }, h('h3', { text: 'Przeskanowane strony (' + sum.pages.length + ')' }), h('table', {}, h('tr', {}, ['Adres', 'HTTP', 'Słów', 'Rozpoznano jako'].map((t) => h('th', { text: t }))), sum.pages.map((p) => { const bad = p.err || !(p.status >= 200 && p.status < 300); return h('tr', { class: bad ? 'badrow' : '' }, h('td', { class: 'mono', text: p.url }), h('td', { text: p.err ? p.err : p.status + (bad ? ' – nie liczona do ustaleń' : '') }), h('td', { text: p.words || '—' }), h('td', { text: (p.docs || []).join(', ') || '—' })); }))));
  const ven = (a.vendors || []).filter((v) => v.detected);
  out.push(h('div', { class: 'card' }, h('h3', { text: 'Wykryci dostawcy zewnętrzni (' + ven.length + ')' }), ven.length ? h('table', {}, h('tr', {}, ['Dostawca', 'Rodzaj', 'USA', 'Zgoda', 'Uwagi'].map((t) => h('th', { text: t }))), ven.map((v) => { const sv = (sum.vendors || []).find((x) => x.key === v.key) || {}; return h('tr', {}, h('td', { text: v.name }), h('td', { text: v.cat }), h('td', { text: v.us ? 'tak' : '—' }), h('td', { text: { yes: 'zwykle wymagana', maybe: 'zależy od konfiguracji', info: 'informacja/ocena', no: 'zwykle niezbędne' }[sv.consent] || '—' }), h('td', { class: 'small', text: (sv.gated ? 'oznaczony jako blokowany do czasu zgody; ' : sv.via ? 'ładowany bezpośrednio (' + sv.via.join(', ') + '); ' : '') + (sv.note || '') })); })) : h('p', { class: 'muted', text: 'Nie wykryto zewnętrznych dostawców w kodzie HTML.' })));
  if ((sum.cookies || []).length) out.push(h('div', { class: 'card' }, h('h3', { text: 'Ciasteczka ustawione przez serwer (nazwy i flagi, bez wartości)' }), h('table', {}, h('tr', {}, ['Nazwa', 'Secure', 'HttpOnly', 'SameSite', 'Wygląda na nieniezbędne'].map((t) => h('th', { text: t }))), sum.cookies.map((c) => h('tr', {}, h('td', { class: 'mono', text: c.name }), h('td', { text: c.secure ? 'tak' : 'nie' }), h('td', { text: c.httpOnly ? 'tak' : 'nie' }), h('td', { text: c.sameSite || '—' }), h('td', { text: c.nonEssential ? 'tak (po nazwie)' : '—' }))))));
  out.push(behaviorCard());
  return h('div', {}, out);
}
function behaviorCard() {
  const b = S.a.behavior, req = h('textarea', { placeholder: 'Żądania sieciowe niezwiązane z niezbędnymi, widoczne PRZED zgodą (po jednym w linii), np. https://www.google-analytics.com/g/collect' }), cks = h('textarea', { placeholder: 'Ciasteczka ustawione PRZED zgodą, niezbędne-niewymagane (po jednym w linii), np. _ga' }), js = h('textarea', { placeholder: 'ALBO wklej JSON z narzędzia tools/consent-test.mjs' }), msg = h('div');
  const save = async (body) => { msg.replaceChildren(); try { await api('PUT', '/audits/' + S.id + '/behavior', body); await reload('Zapisano wynik testu zachowania cookies.'); } catch (e) { msg.replaceChildren(h('div', { class: 'err', text: e.message })); } };
  const lines = (t) => t.value.split('\n').map((x) => x.trim()).filter(Boolean);
  return h('div', { class: 'card' }, h('h3', { text: 'Test zachowania cookies przed i po zgodzie' }),
    b && b.done ? h('div', { class: 'ok' }, 'Wynik testu z ' + b.at + ' (' + b.tool + ', ' + b.by + '): przed zgodą ' + b.preConsent.nonEssentialRequests.length + ' żądań i ' + b.preConsent.nonEssentialCookies.length + ' ciasteczek nieniezbędnych. ', h('button', { onclick: () => save({ clear: true }) }, 'Usuń wynik')) : h('div', { class: 'warn', text: 'Status: niewykonany. Skan statyczny nie potrafi stwierdzić, czy narzędzia ładują się przed zgodą.' }),
    h('p', { class: 'small muted' }, 'Jak wykonać test: (a) w chmurze – GitHub → Actions → „Test zgód (LegalSite)” → Run workflow z adresem strony, wynik JSON jest w podsumowaniu zadania; (b) ręcznie – okno incognito → F12 → Network → odśwież bez klikania w baner → wpisz poniżej to, co wykryto.'),
    h('div', { class: 'grid' }, h('div', {}, h('label', { text: '1. Żądania przed zgodą' }), req), h('div', {}, h('label', { text: '2. Ciasteczka przed zgodą' }), cks)),
    h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { class: 'pri', onclick: () => save({ tool: 'wpis ręczny', preConsent: { nonEssentialRequests: lines(req), nonEssentialCookies: lines(cks) } }) }, 'Zapisz wpis ręczny (puste pola = nic nie wykryto)')),
    h('label', { text: '3. Albo JSON z narzędzia' }), js, h('div', { class: 'row', style: 'margin-top:8px' }, h('button', { onclick: () => { try { const j = JSON.parse(js.value); save({ tool: 'consent-test', at: j.at, preConsent: j.preConsent, postConsent: j.postConsent }); } catch { msg.replaceChildren(h('div', { class: 'err', text: 'Nieprawidłowy JSON' })); } } }, 'Zapisz JSON')), msg);
}

// ── Profil ──
function tabProfil() {
  const p = S.a.audit.profile, inputs = {}, msg = h('div');
  const sel = (k, opts) => (inputs[k] = h('select', {}, opts.map(([v, l]) => h('option', { value: v, selected: p[k] === v }, l))));
  const name = h('input', { type: 'text', value: S.a.audit.name }), company = h('input', { type: 'text', value: p.company || '', placeholder: 'Nazwa firmy klienta (opcjonalnie)' });
  return h('div', {}, h('p', { class: 'muted', text: 'Profil określa, które reguły dotyczą tej strony. Skan uzupełnia go o to, co wykryje (formularze, narzędzia), ale odpowiedzi tutaj mają pierwszeństwo przy ocenie „nie dotyczy”.' }),
    h('div', { class: 'card' }, h('label', { text: '1. Nazwa audytu' }), name, h('label', { text: '2. Firma klienta' }), company,
      h('div', { class: 'grid' }, h('div', {}, h('label', { text: '3. Forma prawna' }), sel('legalForm', [['jdg', 'Jednoosobowa działalność'], ['spolka', 'Spółka'], ['inna', 'Inna (fundacja, stowarzyszenie…)']])), h('div', {}, h('label', { text: '4. Wielkość firmy' }), sel('size', [['micro', 'Mikro (<10 osób i ≤2 mln EUR)'], ['small', 'Mała'], ['medium', 'Średnia lub większa']])), h('div', {}, h('label', { text: '5. Odbiorcy' }), sel('audience', [['b2c', 'Konsumenci (B2C)'], ['b2b', 'Firmy (B2B)'], ['both', 'Oba']]))),
      h('label', { text: '6. Co dzieje się na stronie' }), S.meta.profileFields.map((f) => h('label', { class: 'chk' }, (inputs[f.k] = h('input', { type: 'checkbox', checked: !!p[f.k] })), h('span', {}, f.label, h('span', { class: 'muted small', text: ' – ' + f.hint })))), msg,
      h('button', { class: 'pri', onclick: async () => { const prof = { company: company.value }; for (const [k, el] of Object.entries(inputs)) prof[k] = el.type === 'checkbox' ? el.checked : el.value; try { await api('PUT', '/audits/' + S.id, { name: name.value, profile: prof }); await reload('Profil zapisany. Jeśli zmieniły się dane o stronie, uruchom skan ponownie.'); } catch (e) { msg.replaceChildren(h('div', { class: 'err', text: e.message })); } } }, 'Zapisz profil')));
}

// ── Dostawcy ──
function tabDostawcy() {
  const rows = S.a.vendors, DPA = [['unknown', 'nieustalone'], ['yes', 'tak'], ['no', 'nie']];
  const save = async (v, patch) => { try { await api('PUT', '/audits/' + S.id + '/vendors', { key: v.key, ...patch }); await reload('Zapisano dostawcę: ' + v.name); } catch (e) { alert(e.message); } };
  const sel = (v, k) => h('select', { onchange: (e) => save(v, { [k]: e.target.value }) }, DPA.map(([x, l]) => h('option', { value: x, selected: v[k] === x }, l)));
  const nm = h('input', { type: 'text', placeholder: 'np. Hosting (nazwa dostawcy)' }), cat = h('select', {}, ['other', 'email', 'booking', 'chat', 'payment', 'analytics', 'marketing'].map((c) => h('option', { value: c, text: c }))), us = h('input', { type: 'checkbox' });
  return h('div', {}, h('p', { class: 'muted', text: 'Dostawcy wykryci przez skan + dodani ręcznie. Skan nie widzi hostingu, poczty ani narzędzi za logowaniem – dodaj je. Status DPA (umowa powierzenia, RODO art. 28) i DPF (certyfikat dla dostawców z USA) wpływa na reguły rodo.dpa i rodo.transfer.' }),
    h('div', { class: 'card' }, h('table', {}, h('tr', {}, ['Dostawca', 'Rodzaj', 'Skąd', 'USA', 'Umowa powierzenia (DPA)', 'Certyfikat DPF', 'Szukaj'].map((t) => h('th', { text: t }))),
      rows.length ? rows.map((v) => h('tr', {}, h('td', { text: v.name }), h('td', { text: v.cat || '' }), h('td', { text: v.manual ? 'ręcznie' : v.detected ? 'skan' : 'skan (nie wykryty ponownie)' }), h('td', { text: v.us ? 'tak' : '—' }), h('td', {}, sel(v, 'dpa')), h('td', {}, v.us ? sel(v, 'dpf') : '—'), h('td', { class: 'small' }, h('a', { href: v.links.dpa }, 'DPA'), v.us ? [' · ', h('a', { href: 'https://www.dataprivacyframework.gov/list' }, 'lista DPF')] : null, v.manual ? [' · ', h('a', { href: '#', onclick: async (e) => { e.preventDefault(); await api('DELETE', '/audits/' + S.id + '/vendors/' + v.key); await reload('Usunięto dostawcę.'); } }, 'usuń')] : null))) : h('tr', {}, h('td', { colspan: 7, class: 'muted', text: 'Brak dostawców – uruchom skan lub dodaj ręcznie.' })))),
    h('div', { class: 'card' }, h('h3', { text: 'Dodaj dostawcę ręcznie' }), h('div', { class: 'row' }, h('div', { style: 'flex:2;min-width:220px' }, nm), h('div', { style: 'flex:1;min-width:140px' }, cat), h('label', { class: 'chk', style: 'margin:0' }, us, h('span', { text: 'Siedziba w USA' })), h('button', { class: 'pri', onclick: async () => { try { await api('PUT', '/audits/' + S.id + '/vendors', { name: nm.value, cat: cat.value, us: us.checked }); await reload('Dodano dostawcę.'); } catch (e) { alert(e.message); } } }, 'Dodaj'))));
}

// ── Dokumenty ──
function tabDok() {
  const mk = (type, title, desc, file) => { const pre = h('pre', { class: 'doc', style: 'display:none' }); const cp = h('button', { style: 'display:none', onclick: () => navigator.clipboard.writeText(pre.textContent) }, 'Kopiuj'); return h('div', { class: 'card' }, h('h3', { text: title }), h('p', { class: 'muted small', text: desc }), h('div', { class: 'row' }, file ? h('a', { class: 'btn', href: BASE + 'api/lsa/audits/' + S.id + '/draft/' + type }, 'Pobierz CSV') : h('button', { class: 'pri', onclick: async () => { const r = await api('GET', '/audits/' + S.id + '/draft/' + type); pre.textContent = r.text; pre.style.display = ''; cp.style.display = ''; } }, 'Generuj szkic'), cp), pre); };
  return h('div', {}, h('div', { class: 'warn', text: 'Wszystkie dokumenty są PROJEKTAMI wygenerowanymi z profilu i skanu. Pola [UZUPEŁNIJ: …] wymagają danych od klienta. Przed publikacją wymagany przegląd osoby uprawnionej do porad prawnych.' }),
    mk('clause', 'Klauzula informacyjna pod formularzem', 'Krótka klauzula (RODO art. 13) do wstawienia pod przyciskiem wysyłki.'), mk('policy', 'Szkielet polityki prywatności', 'Sekcje zgodne z art. 13, uzupełnione o wykryte procesy i dostawców.'), mk('rcp', 'Rejestr czynności przetwarzania (CSV)', 'Szkielet rejestru (RODO art. 30) wypełniony wykrytymi czynnościami – do uzupełnienia z klientem.', true));
}

// ── Raport (druk/PDF): okładka + Podsumowanie + załączniki ──
function tabRaport() {
  const { rep } = S, out = [];
  out.push(h('div', { class: 'row noprint' }, h('button', { class: 'pri', onclick: () => window.print() }, 'Drukuj / zapisz jako PDF'), h('a', { class: 'btn', href: BASE + 'api/lsa/audits/' + S.id + '/report.csv' }, 'Pobierz CSV'), h('span', { class: 'muted small', text: 'Dla klienta: włącz „Tryb klienta” u góry – wydruk bez warstwy wykonawcy.' })));
  out.push(h('div', { class: 'card cover' }, h('h2', { text: 'Raport z audytu: ' + rep.audit.name }), h('div', { class: 'small' }, 'Strona: ' + rep.audit.url + ' · Data raportu: ' + fmtDate(rep.generatedAt) + ' · Reguły: ' + rep.rulesVersion), h('div', { class: 'small' }, 'Uprawnienie do skanowania: ' + (rep.audit.auth.role === 'owner' ? 'właściciel' : 'wykonawca') + ', potwierdził ' + (rep.audit.auth.by || '?') + ' ' + fmtDate(rep.audit.auth.at) + (rep.audit.auth.note ? ' (' + rep.audit.auth.note + ')' : '')),
    h('div', { class: 'small' }, 'Skan: ' + (rep.scan ? rep.scan.status + ', stron: ' + rep.scan.n : 'niewykonany') + ' · Test zachowania cookies: ' + (rep.behavior.done ? 'wykonany (' + rep.behavior.at + ')' : 'niewykonany')), h('p', { class: 'small muted', text: rep.disclaimer })));
  out.push(...summaryBlocks({ report: true }));
  const open = rep.items.filter((i) => i.open), client = document.body.classList.contains('client');
  if (open.length && !client) { // w trybie klienta karty skrócone w sekcji 2 zawierają już podstawę prawną – bez duplikatu
    out.push(h('h2', { class: 'pbreak', text: 'Załącznik A. Szczegóły: podstawa prawna, uzasadnienie, instrukcje wykonawcy' }));
    let n = 0; for (const g of rep.groups) { const its = g.items.filter((i) => i.open); if (!its.length) continue; out.push(h('h3', { class: 'sub', text: g.label })); for (const i of its) out.push(itemCard(i, 'A.' + ++n, { deliver: true, open: true })); }
  }
  if (rep.unverifiedBasis.length) out.push(h('h2', { text: 'Załącznik B. Podstawy prawne o ograniczonej weryfikacji' }), h('p', { class: 'small muted', text: 'Dla tych pozycji treść przepisu nie została w pełni zweryfikowana z aktualnym tekstem w dniu rozstrzygania reguł – sprawdź w źródle przed wydaniem opinii.' }), h('ul', { class: 'ev' }, rep.unverifiedBasis.map((i) => h('li', {}, h('b', { text: i.title }), ' – ' + (i.verify === 'partial' ? 'częściowo' : 'niezweryfikowana') + ': ' + i.basis.join('; ')))));
  return h('div', {}, out);
}

// ── Dziennik ──
function tabLog() {
  const box = h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Ładowanie…' }));
  api('GET', '/audits/' + S.id + '/log').then(({ log }) => box.replaceChildren(h('table', {}, h('tr', {}, ['Czas', 'Użytkownik', 'Zdarzenie', 'Szczegóły'].map((t) => h('th', { text: t }))), log.map((l) => h('tr', {}, h('td', { text: fmtDate(l.at) }), h('td', { text: l.by }), h('td', { text: l.action }), h('td', { class: 'small', text: l.detail || '' })))))).catch((e) => box.replaceChildren(h('div', { class: 'err', text: e.message })));
  return h('div', {}, h('p', { class: 'muted', text: 'Dziennik zdarzeń: utworzenie audytu (z potwierdzeniem uprawnienia), skany, odpowiedzi użytkownika (także zmiany), dostawcy.' }), box);
}

route();
