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

const ST = { gap: 'Do naprawy', check: 'Do sprawdzenia', unknown: 'Brak danych', pending: 'W trakcie', ok_detected: 'Wykryte', ok_confirmed: 'Potwierdzone', na: 'Nie dotyczy' };
const STLONG = { gap: 'Brak / niezgodność', check: 'Wykryto – wymaga sprawdzenia', unknown: 'Brak danych – odpowiedz', pending: 'Do sprawdzenia (zadanie)', ok_detected: 'Wykryte na stronie (do weryfikacji merytorycznej)', ok_confirmed: 'Potwierdzone przez użytkownika', na: 'Nie dotyczy' };
const SEV = { wysoki: 'Priorytet wysoki', sredni: 'Priorytet średni', niski: 'Priorytet niski' };
const VER = { verified: 'Podstawa zweryfikowana', partial: 'Podstawa częściowo zweryfikowana', unverified: 'Podstawa niezweryfikowana – sprawdź w źródle' };
const S = { meta: null, id: null, tab: 'braki', a: null, rep: null, filter: 'open', flash: null };
const chip = (cls, t, title) => h('span', { class: 'chip ' + cls, title }, t);

// ── routing ──
async function route() {
  const app = $('#app');
  try {
    if (!S.meta) { S.meta = await api('GET', '/meta'); $('#who').textContent = S.meta.user === 'local' ? '' : S.meta.user; }
    const m = location.hash.match(/^#\/a\/([\w-]+)(?:\/(\w+))?/);
    if (m) { S.id = m[1]; S.tab = m[2] || 'braki'; await load(); renderAudit(); } else { S.id = null; await renderList(); }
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
  $('#app').replaceChildren(h('h1', { text: 'Audyty' }), audits.length ? h('div', { class: 'grid' }, audits.map((a) => h('a', { class: 'card', href: '#/a/' + a.id + '/braki', style: 'text-decoration:none;color:inherit' }, h('h3', { text: a.name }), h('div', { class: 'muted small', text: a.host }), h('div', { class: 'muted small', text: 'Ostatnia zmiana: ' + fmtDate(a.updated) })))) : h('p', { class: 'muted', text: 'Brak audytów – utwórz pierwszy poniżej.' }), form);
}

// ── widok audytu ──
const TABS = [['braki', 'Braki'], ['weryfikacja', 'Weryfikacja'], ['skan', 'Skan'], ['profil', 'Profil'], ['dostawcy', 'Dostawcy'], ['dokumenty', 'Dokumenty'], ['raport', 'Raport'], ['dziennik', 'Dziennik']];
function renderAudit() {
  const { a, rep } = S, app = $('#app');
  const flash = S.flash; S.flash = null;
  const st = rep.stats;
  const body = { braki: tabBraki, weryfikacja: tabWeryf, skan: tabSkan, profil: tabProfil, dostawcy: tabDostawcy, dokumenty: tabDok, raport: tabRaport, dziennik: tabLog }[S.tab] || tabBraki;
  app.replaceChildren(...[
    h('p', { class: 'noprint small' }, h('a', { href: '#/' }, '← Wszystkie audyty')),
    h('div', { class: 'row sp' }, h('div', {}, h('h1', { text: a.audit.name }), h('div', { class: 'muted small' }, h('a', { href: a.audit.url }, a.audit.url), ' · ostatni skan: ' + (a.scan && a.scan.status === 'done' ? fmtDate(a.scan.finished) : 'brak'))),
      h('div', { class: 'row noprint' }, h('label', { class: 'chk', style: 'margin:0' }, h('input', { type: 'checkbox', checked: document.body.classList.contains('client'), onchange: (e) => { document.body.classList.toggle('client', e.target.checked); } }), h('span', { text: 'Tryb klienta (ukryj warstwę wykonawcy)' })), h('button', { class: 'gold', onclick: () => { location.hash = '#/a/' + S.id + '/skan'; setTimeout(() => $('#scanbtn') && $('#scanbtn').click(), 50); } }, 'Skanuj ponownie'))),
    h('div', { class: 'stats' }, ['gap', 'check', 'unknown', 'pending', 'ok_detected', 'ok_confirmed', 'na'].map((k) => h('div', { class: 'stat s-' + k, title: STLONG[k] }, h('b', { text: st[k] }), ST[k]))),
    h('div', { class: 'muted small' }, 'Liczby dotyczą pozycji z oceny reguł (' + rep.rulesVersion + '). Aplikacja nie podaje łącznego wskaźnika zgodności – brak pozycji „Do naprawy” nie oznacza, że strona jest zgodna z prawem.'),
    h('nav', { class: 'tabs noprint' }, TABS.map(([k, l]) => h('a', { href: '#/a/' + S.id + '/' + k, class: S.tab === k ? 'on' : '' }, l, k === 'braki' ? h('span', { class: 'n', text: rep.open.length }) : null))),
    flash ? h('div', { class: 'ok', text: flash }) : null,
    body()].filter(Boolean));
}

// ── pozycja (CO / DLACZEGO / JAK) ──
function builderBox(b, label) {
  if (!b) return null;
  return h('div', { class: 'builder' }, h('span', { class: 'tag', text: label || 'DLA WYKONAWCY – JAK TO ZAPEWNIĆ' }),
    b.where ? h('div', {}, h('b', { text: 'Gdzie: ' }), b.where) : null,
    b.steps && b.steps.length ? h('ol', { class: 'st' }, b.steps.map((s) => h('li', { text: s }))) : null,
    b.verify ? h('div', {}, h('b', { text: 'Jak sprawdzić: ' }), b.verify) : null,
    b.links && b.links.length ? h('div', { class: 'small' }, h('b', { text: 'Linki: ' }), b.links.map((l, i) => [i ? ' · ' : '', h('a', { href: l.u }, l.t)])) : null);
}
function itemCard(i, n, o = {}) {
  const dl = (i.deliver || []).map((id) => (S.rep.deliverables.find((d) => d.id === id) || {}).title).filter(Boolean);
  return h('div', { class: 'card item i-' + i.status, id: 'r-' + i.id },
    h('div', { class: 'head' }, h('span', { class: 'num', text: n + '.' }), h('h3', { text: i.title }), chip('c-' + i.status, ST[i.status], STLONG[i.status]), i.status !== 'na' ? chip('c-sev', SEV[i.sev]) : null, chip('c-v', i.kindLabel), chip('c-v', VER[i.verify] + ' (' + i.verifiedOn + ')')),
    i.status === 'na' ? h('div', { class: 'q muted', text: i.reason }) : [
      i.open ? h('div', { class: 'q' }, h('b', { class: 'k', text: 'Co zrobić' }), i.fix) : null,
      h('div', { class: 'q' }, h('b', { class: 'k', text: 'Dlaczego' }), i.why),
      h('div', { class: 'q' }, h('b', { class: 'k', text: 'Podstawa' }), i.basis.join(' · '), i.src && i.src.length ? [' — ', i.src.map((u, k) => [k ? ', ' : '', h('a', { href: u }, 'źródło ' + (k + 1))])] : null),
      i.ev.length ? h('div', { class: 'q' }, h('b', { class: 'k', text: 'Ustalenia' }), h('ul', { class: 'ev' }, i.ev.map((e) => h('li', { text: e })), i.conf ? h('li', { class: 'muted', text: 'Pewność: ' + i.conf }) : null)) : null,
      i.open && i.consequence ? h('div', { class: 'q' }, h('b', { class: 'k', text: 'Skutek' }), i.consequence) : null,
      i.conflict ? h('div', { class: 'warn', text: 'Uwaga: potwierdzenie użytkownika jest sprzeczne z wynikiem skanu – zachowaj dowód (dokument/zrzut).' }) : null,
      o.deliver && dl.length ? h('div', { class: 'q' }, h('b', { class: 'k', text: 'Klient dostarcza' }), dl.join('; ')) : null,
      o.builder !== false && (i.open || o.always) ? builderBox(i.builder) : null,
      o.answers ? answerUi(i) : (i.answer ? h('div', { class: 'q small muted', text: 'Odpowiedź: ' + i.answerLabel + (i.note ? ' – ' + i.note : '') }) : null)]);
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

// ── Braki: warstwa klienta + wykonawcy ──
function tabBraki() {
  const { rep } = S, out = [];
  const noScan = !(S.a.scan && S.a.scan.status === 'done');
  if (noScan) out.push(h('div', { class: 'warn' }, 'Skan nie został jeszcze wykonany – pozycje zależne od strony pokazują „Brak danych”. ', h('a', { href: '#/a/' + S.id + '/skan' }, 'Przejdź do skanu →')));
  if (!rep.behavior.done) out.push(h('div', { class: 'warn' }, 'Test zachowania cookies w przeglądarce nie został wykonany – reguły o cookies opierają się na skanie statycznym (oznaczone jako „prawdopodobne”). ', h('a', { href: '#/a/' + S.id + '/skan' }, 'Dodaj wynik testu →')));
  out.push(h('h2', { text: '1. Co klient musi dostarczyć' }));
  if (!rep.deliverables.length) out.push(h('p', { class: 'muted', text: 'Brak otwartych pozycji wymagających materiałów od klienta.' }));
  rep.deliverables.forEach((d, k) => out.push(h('div', { class: 'client-box' }, h('span', { class: 'tag', text: 'DLA KLIENTA' }), h('h3', { text: '1.' + (k + 1) + ' ' + d.title }), h('p', { class: 'q', text: d.ask }), h('div', { class: 'small' }, h('b', { text: 'Forma: ' }), d.format), h('div', { class: 'small' }, h('b', { text: 'Potrzebne do: ' }), d.rules.map((r, j) => [j ? '; ' : '', r.title])), builderBox(d.builder))));
  out.push(h('h2', { text: '2. Ustalenia do załatwienia (wg ważności)' }));
  const open = rep.open.map((id) => rep.items.find((i) => i.id === id));
  if (!open.length) out.push(h('p', { class: 'muted', text: 'Brak otwartych ustaleń. To nie oznacza pełnej zgodności – sprawdź zakładkę Weryfikacja i zastrzeżenia w Raporcie.' }));
  open.forEach((i, k) => out.push(itemCard(i, '2.' + (k + 1), { deliver: true })));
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
      await reload('Skan zakończony: ' + r.n + ' stron.');
    } catch (e) { msg.replaceChildren(h('div', { class: 'err', text: e.message })); btn.disabled = false; }
  } }, a.scan && a.scan.status === 'done' ? 'Uruchom skan ponownie' : 'Uruchom skan');
  out.push(h('div', { class: 'card' }, h('h3', { text: 'Skan statyczny strony' }), h('p', { class: 'muted small', text: 'Pobiera do 12 stron tej samej domeny (najpierw polityki, regulamin, kontakt, sklep), analizuje kod HTML i nagłówki. Nie wykonuje JavaScriptu – dlatego narzędzia ładowane przez GTM lub skrypty dynamiczne są widoczne tylko częściowo. Nie wykonuje też testu zachowania cookies w przeglądarce (patrz niżej).' }), h('div', { class: 'row' }, btn), h('div', { class: 'bar', style: 'margin-top:8px' }, bar), info, msg));
  if (!sum) { out.push(h('p', { class: 'muted', text: 'Brak wyników skanu.' })); out.push(behaviorCard()); return h('div', {}, out); }
  const pre = sum.pre || {};
  out.push(h('div', { class: 'card' }, h('h3', { text: 'Wyniki wstępne' }), h('ul', { class: 'ev' },
    h('li', { text: 'robots.txt: ' + (pre.robots || '?') + ' · sitemap: ' + (pre.sitemap ? 'tak' : 'nie wykryto') }), h('li', { text: 'Przekierowanie http→https: ' + (pre.httpRedirect || '?') }),
    h('li', { text: 'Platforma: ' + ((sum.platform || []).join(', ') || 'nie rozpoznano') }), h('li', { text: 'Mechanizm zgód (CMP): ' + ((sum.cmp || []).map((c) => c.name).join(', ') || 'nie wykryto') }),
    h('li', { text: 'Formularze: ' + (sum.forms || []).length + ' (z danymi osobowymi: ' + (sum.formsPersonal || []).length + ')' })), (sum.warnings || []).map((w) => h('div', { class: 'warn', text: w }))));
  out.push(h('div', { class: 'card' }, h('h3', { text: 'Przeskanowane strony (' + sum.pages.length + ')' }), h('table', {}, h('tr', {}, ['Adres', 'HTTP', 'Rozpoznano jako'].map((t) => h('th', { text: t }))), sum.pages.map((p) => h('tr', {}, h('td', { class: 'mono', text: p.url }), h('td', { text: p.err ? p.err : p.status }), h('td', { text: (p.docs || []).join(', ') || '—' }))))));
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

// ── Raport (druk/PDF) ──
function tabRaport() {
  const { rep } = S, out = [];
  out.push(h('div', { class: 'row noprint' }, h('button', { class: 'pri', onclick: () => window.print() }, 'Drukuj / zapisz jako PDF'), h('a', { class: 'btn', href: BASE + 'api/lsa/audits/' + S.id + '/report.csv' }, 'Pobierz CSV'), h('span', { class: 'muted small', text: 'Tryb klienta (przełącznik u góry) ukrywa warstwę wykonawcy w wydruku.' })));
  out.push(h('div', { class: 'card' }, h('h2', { text: 'Raport z audytu: ' + rep.audit.name }), h('div', { class: 'small' }, 'Strona: ' + rep.audit.url + ' · Data raportu: ' + fmtDate(rep.generatedAt) + ' · Reguły: ' + rep.rulesVersion), h('div', { class: 'small' }, 'Uprawnienie do skanowania: ' + (rep.audit.auth.role === 'owner' ? 'właściciel' : 'wykonawca') + ', potwierdził ' + (rep.audit.auth.by || '?') + ' ' + fmtDate(rep.audit.auth.at) + (rep.audit.auth.note ? ' (' + rep.audit.auth.note + ')' : '')), h('p', { class: 'small', text: rep.disclaimer }),
    h('div', { class: 'small' }, 'Skan: ' + (rep.scan ? rep.scan.status + ', stron: ' + rep.scan.n : 'niewykonany') + ' · Test zachowania cookies: ' + (rep.behavior.done ? 'wykonany (' + rep.behavior.at + ')' : 'niewykonany'))));
  out.push(h('div', { class: 'stats' }, ['gap', 'check', 'unknown', 'pending', 'ok_detected', 'ok_confirmed', 'na'].map((k) => h('div', { class: 'stat s-' + k }, h('b', { text: rep.stats[k] }), ST[k]))));
  out.push(h('h2', { text: '1. Co klient musi dostarczyć' }));
  rep.deliverables.forEach((d, k) => out.push(h('div', { class: 'client-box' }, h('span', { class: 'tag', text: 'DLA KLIENTA' }), h('h3', { text: '1.' + (k + 1) + ' ' + d.title }), h('p', { class: 'q', text: d.ask }), h('div', { class: 'small' }, 'Forma: ' + d.format), builderBox(d.builder))));
  if (!rep.deliverables.length) out.push(h('p', { class: 'muted', text: 'Brak otwartych pozycji.' }));
  out.push(h('h2', { text: '2. Ustalenia' }));
  let n = 0;
  for (const g of rep.groups) { const its = g.items.filter((i) => i.status !== 'na'); if (!its.length) continue; out.push(h('h3', { text: g.label, style: 'margin-top:14px' })); for (const i of its) out.push(itemCard(i, '2.' + ++n, { deliver: true })); }
  const na = rep.items.filter((i) => i.status === 'na');
  if (na.length) out.push(h('h2', { text: '3. Pozycje, które nie dotyczą tego profilu' }), h('ul', { class: 'ev' }, na.map((i) => h('li', {}, h('b', { text: i.title }), ' – ' + i.reason))));
  if (rep.unverifiedBasis.length) out.push(h('h2', { text: '4. Podstawy prawne o ograniczonej weryfikacji' }), h('p', { class: 'small muted', text: 'Dla tych pozycji treść przepisu nie została w pełni zweryfikowana z aktualnym tekstem w dniu rozstrzygania reguł – sprawdź w źródle przed wydaniem opinii.' }), h('ul', { class: 'ev' }, rep.unverifiedBasis.map((i) => h('li', {}, h('b', { text: i.title }), ' – ' + (i.verify === 'partial' ? 'częściowo' : 'niezweryfikowana') + ': ' + i.basis.join('; ')))));
  return h('div', {}, out);
}

// ── Dziennik ──
function tabLog() {
  const box = h('div', { class: 'card' }, h('p', { class: 'muted', text: 'Ładowanie…' }));
  api('GET', '/audits/' + S.id + '/log').then(({ log }) => box.replaceChildren(h('table', {}, h('tr', {}, ['Czas', 'Użytkownik', 'Zdarzenie', 'Szczegóły'].map((t) => h('th', { text: t }))), log.map((l) => h('tr', {}, h('td', { text: fmtDate(l.at) }), h('td', { text: l.by }), h('td', { text: l.action }), h('td', { class: 'small', text: l.detail || '' })))))).catch((e) => box.replaceChildren(h('div', { class: 'err', text: e.message })));
  return h('div', {}, h('p', { class: 'muted', text: 'Dziennik zdarzeń: utworzenie audytu (z potwierdzeniem uprawnienia), skany, odpowiedzi użytkownika (także zmiany), dostawcy.' }), box);
}

route();
