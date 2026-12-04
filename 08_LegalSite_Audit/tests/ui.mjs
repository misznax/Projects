// Test UI w przeglądarce (Playwright + Chrome): przepływ użytkownika + zrzuty ekranu w /tmp/lsa-ui-*.png
import { chromium } from '/opt/npm-tools/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import { startUi } from './ui-server.mjs';
const s = await startUi();
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const pg = await (await b.newContext({ viewport: { width: 1180, height: 900 } })).newPage();
const errs = []; pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
const shot = (n, full = true) => pg.screenshot({ path: `/tmp/lsa-ui-${n}.png`, fullPage: full });
try {
  await pg.goto(s.url); await pg.waitForSelector('h1');
  assert.equal(await pg.textContent('h1'), 'Audyty'); await shot('1-lista');
  await pg.fill('input[type=url]', s.fixture); await pg.fill('input[placeholder^="np. Strona"]', 'Fixture Trener');
  await pg.click('label.chk:has-text("Potwierdzam, że jestem") input'); await pg.click('button:has-text("Utwórz audyt")'); await pg.waitForSelector('text=Profil określa');
  await shot('2-profil');
  await pg.click('label:has-text("Zbierasz dane o zdrowiu") input'); await pg.click('label:has-text("promocje") input'); await pg.click('button:has-text("Zapisz profil")'); await pg.waitForSelector('text=Profil zapisany');
  await pg.click('nav.tabs >> text=Skan'); await pg.click('#scanbtn'); await pg.waitForSelector('text=Skan zakończony', { timeout: 60000 });
  // po skanie: Podsumowanie z wyraźnymi nieprawidłowościami (główne vs poboczne)
  await pg.waitForSelector('text=Najważniejsze nieprawidłowości');
  assert.match(pg.url(), /\/podsumowanie$/, 'po skanie otwiera się Podsumowanie');
  assert.equal(await pg.locator('.tile').count(), 4);
  assert.ok(Number(await pg.locator('.tile.t-gap b').textContent()) >= 10, 'kafel nieprawidłowości pokazuje liczbę');
  assert.ok(await pg.locator('.f-card.i-gap').count() >= 8, 'karty głównych nieprawidłowości');
  assert.ok(await pg.locator('.kp.k-gap').count() >= 3, 'szybki przegląd: czerwone punkty zgód/zabezpieczeń');
  assert.ok(await pg.locator('.kp.k-gap:has-text("Baner zgód")').count() === 1, 'brak banera zgód widoczny w przeglądzie');
  assert.ok(await pg.locator('.f-card .fix').count() >= 8, 'każda nieprawidłowość ma „Co zrobić”');
  const nCards = await pg.locator('.f-card').count();
  const labels = await pg.locator('.f-card').first().locator('.rl').allTextContents();
  assert.deepEqual(labels.map((x) => x.toLowerCase()), ['co jest źle', 'wymaganie prawne', 'źródło', 'opis', 'dowód'], 'kolejność: ' + labels.join(' | '));
  assert.equal(await pg.locator('.f-card .rw').count(), nCards * 5, 'każda karta ma 5 wierszy');
  assert.ok(await pg.locator('.f-card .rw.src a.lnk').count() >= nCards, 'każda karta ma link do źródła');
  assert.ok(await pg.locator('.f-card .proof .purl').count() >= 8, 'dowody wskazują adres strony');
  assert.ok(await pg.locator('.f-card pre.code').count() >= 5, 'dowody zawierają fragment kodu');
  assert.ok(!/Tag Manager|gtm\.js/.test((await pg.locator('.f-card .sec').allTextContents()).join(' ')), 'fixture używa gtag.js – ustalenia i dowody nie mogą wskazywać GTM');
  assert.equal(await pg.locator('.f-card .builder').count(), 0, 'Podsumowanie jest widokiem dla klienta – bez warstwy wykonawcy');
  assert.ok(await pg.locator('.srow').count() >= 3, 'rekomendacje poboczne osobno');
  assert.ok(await pg.locator('.crow').count() >= 3, 'punkty do potwierdzenia osobno');
  const nAll = await pg.locator('.f-card').count();
  await pg.click('button.pill:has-text("Cookies i zgody")'); const nCk = await pg.locator('.f-card').count(); assert.ok(nCk >= 3 && nCk < nAll, 'filtr obszaru zawęża listę: ' + nCk + '/' + nAll);
  await pg.click('button.pill:has-text("Wszystkie")'); assert.equal(await pg.locator('.f-card').count(), nAll);
  await shot('3-podsumowanie');
  await pg.click('nav.tabs >> text=Skan'); await pg.waitForSelector('text=Wyniki wstępne'); await shot('3b-skan');
  await pg.click('nav.tabs >> text=Braki'); await pg.waitForSelector('text=Co klient musi dostarczyć');
  const nBuilder = await pg.locator('.builder').count(); assert.ok(nBuilder > 5, 'warstwa wykonawcy widoczna: ' + nBuilder);
  assert.ok(await pg.locator('.client-box').count() > 3);
  const order = await pg.evaluate(() => [...document.querySelectorAll('.builder')].filter((b) => b.querySelector('.blinks')).map((b) => [...b.querySelectorAll('.bk')].map((x) => x.textContent)));
  assert.ok(order.length >= 3, 'są instrukcje z linkami: ' + order.length);
  assert.ok(order.every((o) => /^Linki/.test(o[0])), 'najpierw linki, potem instrukcja: ' + JSON.stringify(order[0]));
  await shot('4-braki');
  await pg.click('input[type=checkbox] >> nth=0'); // tryb klienta (pierwszy checkbox na stronie to przełącznik)
  const hidden = await pg.locator('.builder').first().evaluate((e) => getComputedStyle(e).display); assert.equal(hidden, 'none', 'tryb klienta ukrywa warstwę wykonawcy');
  await shot('5-braki-klient'); await pg.click('input[type=checkbox] >> nth=0');
  await pg.click('nav.tabs >> text=Weryfikacja'); await pg.waitForSelector('text=Potwierdzam');
  await pg.locator('button:has-text("Potwierdzam")').first().click(); await pg.waitForSelector('text=Zapisano odpowiedź');
  await shot('6-weryfikacja');
  await pg.click('nav.tabs >> text=Dostawcy'); await pg.waitForSelector('text=Google Analytics'); await shot('7-dostawcy');
  await pg.click('nav.tabs >> text=Dokumenty'); await pg.click('button:has-text("Generuj szkic") >> nth=1'); await pg.waitForSelector('pre.doc:visible'); assert.match(await pg.textContent('pre.doc:visible'), /PROJEKT DOKUMENTU/); await shot('8-dokumenty');
  await pg.click('nav.tabs >> text=Raport'); await pg.waitForSelector('text=Raport z audytu'); await shot('9-raport');
  await pg.click('nav.tabs >> text=Dziennik'); await pg.waitForSelector('text=audit_created'); 
  await pg.emulateMedia({ media: 'print' }); await pg.click('nav.tabs >> text=Raport', { force: true }).catch(() => {}); await pg.pdf({ path: '/tmp/lsa-ui-raport.pdf', format: 'A4' });
  assert.deepEqual(errs, [], 'brak błędów JS/konsoli: ' + errs.join(' | '));
  console.log('UI OK');
} catch (e) { await shot('ERR').catch(() => {}); console.error('UI FAIL', e.message, '\n', errs.join('\n')); process.exitCode = 1; }
finally { await b.close(); await s.close(); }
