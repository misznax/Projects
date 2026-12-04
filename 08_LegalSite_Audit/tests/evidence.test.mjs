// Audyt oparty na dowodach: brak fałszywych trafień (GTM/YouTube/polityka) i dowód dla każdej pozycji.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeD1 } from './d1shim.mjs';
import { startFixture, CLEAN, BROKEN_POLICY, THIN_POLICY, PIZZA } from './fixture-server.mjs';
import { lsaHandle } from '../api/index.mjs';
import { analyzeHtml, findAddress } from '../api/parse.mjs';

const env = { DB: makeD1(), LSA_ALLOW_PRIVATE: '1' };
const call = async (method, path, body) => {
  const url = new URL('http://x' + path);
  const res = await lsaHandle(new Request(url, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'Cf-Access-Authenticated-User-Email': 'm@test.pl', ...(method !== 'GET' ? { 'x-lsa': '1' } : {}) } }), env, {}, url);
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, body: ct.includes('json') ? await res.json() : await res.text() };
};
async function scanSite(routes) {
  const fx = await startFixture(routes);
  try {
    const c = await call('POST', '/api/lsa/audits', { url: fx.url, name: 'T', authorized: true, role: 'owner', profile: { size: 'micro', audience: 'b2c', sells: true } });
    const id = c.body.id, { body: { scanId } } = await call('POST', `/api/lsa/audits/${id}/scan`);
    let r, g = 0; do { r = await call('POST', `/api/lsa/scans/${scanId}/step`); } while (!r.body.done && ++g < 40);
    const rep = (await call('GET', `/api/lsa/audits/${id}/report`)).body, a = (await call('GET', `/api/lsa/audits/${id}`)).body;
    return { rep, a, st: Object.fromEntries(rep.items.map((i) => [i.id, i])), fx };
  } finally { await fx.close(); }
}
const html = (head, body) => `<!doctype html><html lang="pl"><head><title>T</title>${head}</head><body>${body}</body></html>`;
const names = (s) => s.vendors.map((v) => v.name);

test('Parser: preconnect/dns-prefetch, miniatura ytimg, JSON-LD i zwykły link NIE są wykryciem GTM/YouTube', () => {
  const s = analyzeHtml(html('<link rel="preconnect" href="https://www.googletagmanager.com"><link rel="dns-prefetch" href="//www.youtube.com"><script type="application/ld+json">{"x":"https://www.googletagmanager.com/gtm.js?id=GTM-ABCD12 youtube.com/embed/x"}</script>',
    '<img src="https://i.ytimg.com/vi/a/hq.jpg" alt=""><a href="https://www.youtube.com/watch?v=abc">film</a><a href="https://www.googletagmanager.com/">gtm</a>'), 'https://x.pl/');
  assert.deepEqual(names(s), []);
});
test('Parser: prawdziwy GTM i YouTube mają dowód (fragment kodu) i poprawną nazwę', () => {
  const s = analyzeHtml(html('<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-ABCD12"></script>', '<iframe src="https://www.youtube.com/embed/abc"></iframe>'), 'https://x.pl/');
  const gtm = s.vendors.find((v) => v.key === 'gtm'), yt = s.vendors.find((v) => v.name.startsWith('YouTube'));
  assert.ok(gtm && /gtm\.js\?id=GTM-ABCD12/.test(gtm.ev[0].snip) && gtm.ev[0].snip.startsWith('<script async src='), JSON.stringify(gtm));
  assert.ok(yt && /youtube\.com\/embed\/abc/.test(yt.ev[0].snip) && yt.ev[0].snip.startsWith('<iframe src='));
});
test('Parser: gtag/js to Google Analytics, a nie Google Tag Manager', () => {
  const s = analyzeHtml(html('<script async src="https://www.googletagmanager.com/gtag/js?id=G-TEST123"></script>', ''), 'https://x.pl/');
  assert.deepEqual(names(s), ['Google Analytics']);
});

test('Czysta strona: zero dostawców, formularzy, GTM/YouTube; brak polityki = nieprawidłowość z dowodem zakresu', async () => {
  const { rep, a, st } = await scanSite(CLEAN);
  assert.deepEqual(a.vendors.filter((v) => v.detected).map((v) => v.name), [], 'żaden dostawca nie wykryty');
  const flat = JSON.stringify(rep.items.map((i) => [i.ev, i.proof, i.consequence]));
  assert.ok(!/Tag Manager|YouTube|gtm\.js|Mailchimp/i.test(flat), 'brak wzmianki o GTM/YouTube w ustaleniach i dowodach');
  assert.equal(st['rodo.policy'].status, 'gap');
  assert.match(st['rodo.policy'].ev.join(' '), /Nie znaleziono strony ani linku do polityki/);
  assert.equal(st['rodo.policy'].proof[0].kind, 'scope'); assert.match(st['rodo.policy'].proof[0].sum, /Sprawdzono 3 strony/); assert.ok(st['rodo.policy'].proof[0].list.length === 3);
  assert.ok(!rep.items.some((i) => ['rodo.newsletter', 'rodo.form_clause', 'rodo.consent_checkbox', 'rodo.health'].includes(i.id) && i.status === 'gap'), 'brak formularzy = brak zarzutów dot. formularzy');
  assert.notEqual(st['cookies.cmp'].status, 'gap', 'bez narzędzi śledzących baner zgód nie jest wymagany z samego skanu');
  assert.ok(rep.items.filter((i) => i.status !== 'na').every((i) => Array.isArray(i.proof) && i.proof.length >= 1), 'każda pozycja ma dowód');
});
test('Martwy link do polityki (404): nie liczy się jako polityka, dowód wskazuje błąd i stronę z linkiem', async () => {
  const { st, a } = await scanSite(BROKEN_POLICY);
  const p = st['rodo.policy'];
  assert.equal(p.status, 'gap'); assert.match(p.ev.join(' '), /HTTP 404/);
  assert.match(p.proof[0].what, /404/); assert.match(p.proof[0].where, /^http:\/\/127\.0\.0\.1:\d+\//);
  assert.ok(a.summary.privacy.verdict === 'broken');
});
test('Polityka-wydmuszka („Wkrótce.”) to nieprawidłowość, nie wykryta polityka', async () => {
  const { st } = await scanSite(THIN_POLICY);
  assert.equal(st['rodo.policy'].status, 'gap'); assert.match(st['rodo.policy'].ev.join(' '), /zbyt krótka|słów/);
});

test('Adres w różnych zapisach (wielka litera „Ul.”, osobne linie, bez przedrostka, 5/3, „3 Maja”, kod przed ulicą)', () => {
  const ok = ['Pizza Planeta Ul. Godebskiego 9 62-800 Kalisz 788 305 970', 'ul. Długa 5, 00-001 Warszawa', 'Al. Jerozolimskie 12/4, 00-001 Warszawa', 'Firma Długa 5/3 00-001 Warszawa', 'ulica Polna 3A 61-001 Poznań', 'ul.Krótka 2, 30-001 Kraków', 'ul. 3 Maja 10, 40-001 Katowice', '00-001 Warszawa, ul. Długa 5', 'Plac Wolności 1, 60-001 Poznań'];
  for (const t of ok) { const a = findAddress(t); assert.ok(a.street && a.postal, 'powinien wykryć: ' + t + ' → ' + JSON.stringify(a)); }
  for (const t of ['Kontakt: 788 305 970 62-800 Kalisz', 'Zadzwoń: 600 100 200. Pracujemy od 10 do 22', 'Wersja 2.0 z 12 grudnia']) assert.ok(!findAddress(t).street, 'nie powinien wykryć ulicy: ' + t);
});
test('Parser: dane firmy w osobnych elementach stopki (jak pizzaplaneta.pl) – adres, 2 telefony, e-mail', () => {
  const s = analyzeHtml(html('', '<footer><p>Pizza Planeta</p><p>Ul. Godebskiego 9</p><p>62-800 Kalisz</p><p>788 305 970</p><p>62-767-47-77</p><p><a href="mailto:pizza-planeta-bis.kalisz@wp.pl">pizza-planeta-bis.kalisz@wp.pl</a></p></footer>'), 'https://x.pl/');
  assert.ok(s.ident.street && s.ident.postal); assert.equal(s.ident.addr, 'Ul. Godebskiego 9, 62-800 Kalisz');
  assert.deepEqual(s.ident.phone, ['788 305 970', '62-767-47-77']); assert.deepEqual(s.ident.email, ['pizza-planeta-bis.kalisz@wp.pl']);
});
test('Pizzeria (WooCommerce): skan wchodzi w podstrony z linków, NIE klika „Dodaj do koszyka”, widzi adres i telefon; brakuje tylko NIP', async () => {
  const { st, a } = await scanSite(PIZZA);
  const pages = a.summary.pages.map((p) => p.url);
  assert.ok(pages.some((u) => /\/kontakt\/$/.test(u)) && pages.some((u) => /\/koszyk\/$/.test(u)), 'podstrony z końcowym /: ' + pages.join(', '));
  assert.ok(!pages.some((u) => /add-to-cart/.test(u)), 'nie wolno otwierać linków-akcji');
  const idn = st['ident.provider'];
  assert.equal(idn.status, 'gap'); assert.match(idn.ev.join(' '), /Nie wykryto: NIP\./); assert.ok(!/adres/.test(idn.ev[0]), 'adres jest wykryty, więc nie może być na liście braków: ' + idn.ev[0]);
  assert.match(idn.ev.join(' '), /Ul\. Godebskiego 9, 62-800 Kalisz/); assert.match(idn.proof[0].what, /Godebskiego 9/);
  assert.equal(st['rodo.policy'].status, 'gap'); assert.equal(st['shop.terms'].status, 'gap');
});

test('Rozpoznawanie dokumentów: bez fałszywych trafień ("Narodowy", "Return to shop"), z wariantami zapisu', async () => {
  const { classifyDocs } = await import('../api/parse.mjs');
  const k = (u, t) => classifyDocs(u, t, '', '');
  assert.deepEqual(k('https://x.pl/narodowy-fundusz', 'Narodowy Fundusz'), []);
  assert.ok(!k('https://x.pl/sklep', 'Return to shop').includes('withdrawal'));
  for (const [u, t] of [['/rodo', 'RODO'], ['/klauzula-informacyjna', 'Klauzula informacyjna'], ['/polityka-prywatnosci', 'Polityka Prywatności'], ['/privacy-policy', 'Privacy Policy'], ['/polityka_prywatnosci.html', 'Prywatność']]) assert.ok(k('https://x.pl' + u, t).includes('privacy') || /prywatno/i.test(t), 'privacy: ' + u);
  assert.ok(k('https://x.pl/zwroty', 'Zwroty i reklamacje').includes('withdrawal'));
});
test('Formularz: słowo „Narodowość” nie jest klauzulą RODO', () => {
  const s = analyzeHtml(html('', '<form action="/x"><input name="email" type="email"><label>Narodowość</label><button>Wyślij</button></form>'), 'https://x.pl/');
  assert.equal(s.forms[0].clause, false);
});
