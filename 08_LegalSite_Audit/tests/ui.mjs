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
  await shot('3-skan');
  await pg.click('nav.tabs >> text=Braki'); await pg.waitForSelector('text=Co klient musi dostarczyć');
  const nBuilder = await pg.locator('.builder').count(); assert.ok(nBuilder > 5, 'warstwa wykonawcy widoczna: ' + nBuilder);
  assert.ok(await pg.locator('.client-box').count() > 3);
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
