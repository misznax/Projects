// Pełne testy e2e Anatomii. Uruchomienie:
//   PW=/ścieżka/do/playwright-core node tools/e2e/e2e.mjs http://localhost:8766/05/index.html [raport.txt]
// Testuje DOKŁADNIE ten HTML, który trafia na serwer (build jak w CI: 00_Worker/build.py).
// Wynik: raport (każda kontrola w osobnej linii) + JEDNA linia podsumowania na końcu stdout.
import fs from 'node:fs';
const pwm = await import(process.env.PW || 'playwright-core'); const chromium = pwm.chromium || pwm.default.chromium;
const URL = process.argv[2] || 'http://localhost:8766/05/index.html';
const REPORT = process.argv[3] || '/tmp/e2e_report.txt';
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const VER = process.env.VER || '0.18';
fs.writeFileSync(REPORT, '');
const R = []; const pageErrors = [];
const log = (ok, name, info = '') => { R.push({ ok, name, info }); fs.appendFileSync(REPORT, `${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' :: ' + info : ''}\n`); };
async function T(name, fn) { try { const r = await fn(); if (r === undefined || r === true) log(true, name); else log(false, name, String(r)); } catch (e) { log(false, name, String((e && e.message) || e).split('\n')[0].slice(0, 240)); } }
const want = (sec) => !ONLY || ONLY.includes(sec);

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function openPage(opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: opts.w || 1366, height: opts.h || 768 }, hasTouch: !!opts.touch, isMobile: !!opts.touch });
  const page = await ctx.newPage(); page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => pageErrors.push('pageerror: ' + String(e).slice(0, 160)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) pageErrors.push('console: ' + m.text().slice(0, 160)); });
  await page.goto(URL); await page.waitForFunction(() => window.__anat && window.__anat.S, null, { timeout: 120000 }); await page.waitForTimeout(3500);
  return page;
}

function kit(page) {
  const sleep = (ms) => page.waitForTimeout(ms);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const camSig = () => ev(() => { const A = window.__anat, c = A.camera; return [...c.position.toArray(), ...A.controls.target.toArray(), c.zoom, c.view ? c.view.offsetX : 0, c.view ? c.view.offsetY : 0].map((x) => +x.toFixed(4)); });
  const ang = () => ev(() => { const A = window.__anat; const o = A.camera.position.clone().sub(A.controls.target); const r = o.length(); return { az: Math.atan2(o.x, o.z) * 180 / Math.PI, el: Math.asin(o.y / r) * 180 / Math.PI, r }; });
  const same = (a, b, e = 1e-3) => a.every((x, i) => Math.abs(x - b[i]) <= e);
  const dAz = (a, b) => { let d = b - a; while (d > 180) d -= 360; while (d < -180) d += 360; return d; };
  async function until(fn, arg, ms = 20000, step = 300) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn, arg)) return true; await sleep(step); } return false; }
  async function where(sel) { // środek elementu + kto naprawdę jest w tym punkcie (wykrywa zasłonięte przyciski)
    const loc = page.locator(sel).first(); await loc.scrollIntoViewIfNeeded({ timeout: 6000 }); const bx = await loc.boundingBox(); if (!bx) throw new Error('brak boxa: ' + sel);
    const x = bx.x + bx.width / 2, y = bx.y + bx.height / 2;
    const bad = await (await loc.elementHandle()).evaluate((el, [x, y]) => { const t = document.elementFromPoint(x, y); return t && (t === el || el.contains(t)) ? '' : (t ? `${t.tagName}#${t.id}.${String(t.className).slice(0, 30)}` : 'null'); }, [x, y]);
    return { x, y, bad };
  }
  async function click(sel, o = {}) { const w = await where(sel); if (w.bad && !o.force) throw new Error(`zasłonięty: ${sel} przez ${w.bad}`); await page.mouse.click(w.x, w.y, { button: o.button || 'left', delay: o.delay ?? 40 }); }
  async function press(sel, ms) { const w = await where(sel); if (w.bad) throw new Error(`zasłonięty: ${sel} przez ${w.bad}`); await page.mouse.move(w.x, w.y); await page.mouse.down(); await sleep(ms); await page.mouse.up(); }
  async function tap(sel) { const w = await where(sel); if (w.bad) throw new Error(`zasłonięty: ${sel} przez ${w.bad}`); await page.touchscreen.tap(w.x, w.y); }
  const panelOn = (d) => ev((d) => { const p = document.querySelector(`.pnl[data-p="${d}"]`); return !!p && !p.hidden; }, d);
  async function panel(d, on) { if ((await panelOn(d)) !== on) { await click(`[data-dk=${d}]`); await sleep(500); } return (await panelOn(d)) === on; }
  async function noMove(name, action, settle = 1800) {
    await T(`kamera stoi: ${name}`, async () => { const c0 = await camSig(); await action(); await sleep(settle); const c1 = await camSig(); if (!same(c0, c1)) return `ruszyła ${JSON.stringify(c0)} → ${JSON.stringify(c1)}`; await sleep(1500); const c2 = await camSig(); if (!same(c0, c2)) return 'ruszyła z opóźnieniem (po doczytaniu danych)'; });
  }
  const sel = () => ev(() => { const s = window.__anat.S.sel; return s ? `${s.t}:${s.id}` : null; });
  const modalOn = () => ev(() => document.querySelector('#modal').classList.contains('show'));
  const closeModal = async () => { if (await modalOn()) { await click('#mclose'); await sleep(300); } };
  const musVis = (k, side = 'r') => ev(([k, side]) => { const A = window.__anat; return [...A.SIDE[side].mus].filter(([id]) => A.MUS.get(id).grp === k).map(([, o]) => o.visible); }, [k, side]);
  const anyVisible = (kind, side = 'r') => ev(([kind, side]) => [...window.__anat.SIDE[side][kind].values()].some((o) => o.visible), [kind, side]);
  const grpOf = (region, n = 0) => ev(([r, n]) => Object.keys(window.__anat.G).filter((k) => window.__anat.G[k].region === r)[n], [region, n]);
  const visRegion = (reg, side = 'r') => ev(([reg, side]) => { const A = window.__anat; return [...A.SIDE[side].mus].filter(([id, o]) => o.visible && A.G[A.MUS.get(id).grp].region === reg).length; }, [reg, side]);
  const modelPoint = () => ev(() => { const A = window.__anat; const V = A.camera.position.constructor; const r = document.querySelector('#c').getBoundingClientRect(); for (const o of A.SIDE.r.mus.values()) { if (!o.visible) continue; o.geometry.computeBoundingBox(); const c = o.geometry.boundingBox.getCenter(new V()).applyMatrix4(o.matrixWorld).project(A.camera); const x = r.left + (c.x * 0.5 + 0.5) * r.width, y = r.top + (-c.y * 0.5 + 0.5) * r.height; if (x > 430 && x < 940 && y > 90 && y < 700) return { x, y }; } return null; });
  return { sleep, ev, camSig, ang, same, dAz, until, where, click, press, tap, panelOn, panel, noMove, sel, modalOn, closeModal, musVis, anyVisible, grpOf, visRegion, modelPoint };
}

/* =================== PULPIT =================== */
const page = await openPage();
const K = kit(page); const { sleep, ev, camSig, ang, same, dAz, until, click, press, noMove, sel, panel, panelOn, musVis, anyVisible, grpOf, visRegion, modelPoint, closeModal, modalOn } = K;
const resetView = async () => { await click('#views [data-v=reset]'); await sleep(2300); };
/* odcisk widoczności: zaznaczenie, tryb wielu mięśni, ukrycia, tło, wyróżnienia, warstwy, regiony i zbiór widocznych siatek mięśni */
const visFp = () => ev(() => { const A = window.__anat, S = A.S, ids = []; for (const [id, o] of A.SIDE.r.mus) if (o.visible) ids.push(id); return JSON.stringify({ sel: S.sel ? `${S.sel.t}:${S.sel.id}:${S.sel.part ?? ''}` : null, mm: !!S.multiMode, multi: [...S.multi].map(([k, v]) => `${k}:${v}`).sort(), hid: [...S.hidden].sort(), hidB: [...S.hiddenB].sort(), gh: [...S.ghosted].sort(), fo: [...S.focused].sort(), layers: S.layers, regs: [...S.regs].sort(), vis: ids.sort() }); });
const poseVals = () => ev(() => ({ ...window.__anat.POSE.st.vals }));
const settlePose = async (ms = 25000) => { await sleep(500); await until(() => !window.__anat.POSE.active, null, ms); await sleep(300); };

if (want('start')) {
  await T('start: wersja w nagłówku', async () => { const v = await ev(() => document.body.innerText); return new RegExp('v' + VER.replace('.', '\\.')).test(v) || 'brak wersji ' + VER; });
  await T('start: nowy kod JS żyje (S.undo/S.redo, S.autoCam=false, joystick, orbitBy)', async () => ev(() => { const S = window.__anat.S; return Array.isArray(S.undo) && Array.isArray(S.redo) && S.autoCam === false && typeof window.__anat.orbitBy === 'function' && document.querySelectorAll('#joy [data-j]').length === 5; }));
  await T('start: kości i mięśnie widoczne po załadowaniu', async () => (await anyVisible('mus')) && (await anyVisible('bone')) || 'nic nie widać');
  await T('start: domyślnie obie strony ciała', async () => ev(() => window.__anat.S.side === 'b' && document.querySelector('#sides [data-s=b]').classList.contains('on')));
  await T('start: lewa i prawa strona widoczne', async () => (await anyVisible('mus', 'l')) && (await anyVisible('mus', 'r')) || 'brak strony');
  await T('start: lista mięśni wypełniona', async () => (await ev(() => document.querySelectorAll('#list .row[data-t="grp"]').length)) > 20 || 'pusta lista');
}

if (want('hit')) {
  const sels = ['#bodyBtn', '#joy [data-j=up]', '#joy [data-j=down]', '#joy [data-j=left]', '#joy [data-j=right]', '#joy [data-j=front]', '#views [data-v=fit]', '#views [data-v=rot]', '#views [data-v=reset]', '#anaBtn', '#multiBtn', '#panelBtn', '#qUndo', '#qRedo', '#qAllMus', '#sides [data-s=r]', '#sides [data-s=l]', '#sides [data-s=b]', '#menuBtn', '#q', '#regions [data-r=ramie]', '#tabs [data-tab=bone]']
    .concat(['muscles', 'bones', 'joints', 'lig', 'nerv', 'vess', 'ctx', 'skull'].map((q) => `#qsys [data-q=${q}]`)).concat(['karta', 'pow', 'ruchy', 'poza', 'testy', 'wid', 'ana', '_help'].map((d) => `[data-dk=${d}]`));
  for (const s of sels) await T(`klikalne (niezasłonięte): ${s}`, async () => { const w = await K.where(s); return w.bad ? 'zasłania: ' + w.bad : true; });
}

if (want('joystick')) {
  await click('#joy [data-j=front]'); await sleep(2300);
  await T('joystick: środek = widok z przodu', async () => { const a = await ang(); return Math.abs(a.az) < 12 && a.el > -8 && a.el < 15 ? true : JSON.stringify(a); });
  for (const [d, dazE, delE] of [['left', 45, 0], ['right', -45, 0], ['up', 0, -30], ['down', 0, 30]]) {
    for (const ms of [40, 160, 320]) {
      await T(`joystick: ${d} (klik ${ms} ms) = jeden krok`, async () => {
        await click('#joy [data-j=front]'); await sleep(2300); const a0 = await ang(); await press(`#joy [data-j=${d}]`, ms); await sleep(ms > 300 ? 2300 : 1800); const a1 = await ang();
        const ok = Math.abs(dAz(a0.az, a1.az) - dazE) < 6 && Math.abs((a1.el - a0.el) - delE) < 6; return ok ? true : `az ${a0.az.toFixed(0)}→${a1.az.toFixed(0)} el ${a0.el.toFixed(0)}→${a1.el.toFixed(0)} (oczekiwano Δaz=${dazE}, Δel=${delE})`;
      });
    }
  }
  await T('joystick: przytrzymanie 1,3 s = kilka kroków', async () => { await click('#joy [data-j=front]'); await sleep(2300); const a0 = await ang(); await press('#joy [data-j=left]', 1300); await sleep(2600); const a1 = await ang(); return Math.abs(dAz(a0.az, a1.az)) > 85 ? true : `tylko ${dAz(a0.az, a1.az).toFixed(0)}°`; });
  await T('joystick: puszczenie zatrzymuje obrót', async () => { const a = await ang(); await sleep(1500); const b = await ang(); return Math.abs(dAz(a.az, b.az)) < 1 ? true : 'kręci się dalej'; });
  await T('joystick: klawiatura (Enter na strzałce)', async () => { await click('#joy [data-j=front]'); await sleep(2300); const a0 = await ang(); await page.locator('#joy [data-j=right]').focus(); await page.keyboard.press('Enter'); await sleep(1800); const a1 = await ang(); return Math.abs(dAz(a0.az, a1.az) + 45) < 6 ? true : `Δ=${dAz(a0.az, a1.az).toFixed(0)}`; });
  await T('joystick: 4 szybkie stuknięcia w prawo = 180°', async () => { await click('#joy [data-j=front]'); await sleep(2300); const a0 = await ang(); for (let i = 0; i < 4; i++) await click('#joy [data-j=right]', { delay: 10 }); await sleep(3000); const a1 = await ang(); return Math.abs(Math.abs(dAz(a0.az, a1.az)) - 180) < 8 ? true : `Δ=${dAz(a0.az, a1.az).toFixed(0)}`; });
  await T('joystick: odległość kamery się nie zmienia przy obrotach', async () => { await click('#joy [data-j=front]'); await sleep(2300); const a0 = await ang(); await click('#joy [data-j=left]'); await click('#joy [data-j=up]'); await sleep(2300); const a1 = await ang(); return Math.abs(a0.r - a1.r) < 0.02 ? true : `${a0.r}→${a1.r}`; });
  await T('joystick: pochylenie ma granice (nie przewraca widoku)', async () => { for (let i = 0; i < 6; i++) await click('#joy [data-j=up]', { delay: 10 }); await sleep(3000); const a = await ang(); return a.el > -89.9 && a.el < 89.9 ? true : JSON.stringify(a); });
  await T('widok: ⟳ włącza i wyłącza auto-obrót', async () => { await click('#views [data-v=rot]'); const a = await ev(() => window.__anat.controls.autoRotate); await click('#views [data-v=rot]'); const b = await ev(() => window.__anat.controls.autoRotate); return a === true && b === false ? true : `${a}/${b}`; });
  await T('widok: 🎯 dopasowuje do zaznaczenia i zachowuje kąt', async () => {
    await click('#joy [data-j=front]'); await sleep(2000); await click('#joy [data-j=left]'); await sleep(1800); const k = await grpOf('ramie'); await ev((k) => window.__anat.select({ t: 'grp', id: k }), k); await sleep(600);
    const a0 = await ang(), c0 = await camSig(); await click('#views [data-v=fit]'); await sleep(2300); const a1 = await ang(), c1 = await camSig();
    return !same(c0, c1, 0.01) && Math.abs(dAz(a0.az, a1.az)) < 4 ? true : `ruch=${!same(c0, c1, 0.01)} Δaz=${dAz(a0.az, a1.az).toFixed(1)}`;
  });
  await T('widok: ↺ reset przywraca przód, warstwy i zaznaczenie', async () => { await click('#views [data-v=reset]'); await sleep(2300); const a = await ang(); const s = await ev(() => { const S = window.__anat.S; return S.sel === null && S.layers.muscles && S.layers.bones && !S.layers.nerv && S.regs.has('all'); }); return Math.abs(a.az) < 12 && s ? true : JSON.stringify(a) + ' stan=' + s; });
  await T('widok: dwuklik na modelu przybliża (jawne polecenie)', async () => { const c0 = await camSig(); const p = await modelPoint(); if (!p) return 'brak punktu na modelu'; await page.mouse.dblclick(p.x, p.y); await sleep(1600); const c1 = await camSig(); return !same(c0, c1, 0.01) || 'nic się nie zmieniło'; });
  await resetView();
}

if (want('kamera')) {
  await resetView();
  for (const r of ['bark', 'ramie', 'przedramie', 'dlon']) await noMove(`region ${r} (z lewego menu)`, async () => { await click(`#regions [data-r=${r}]`); });
  for (const r of ['bark', 'ramie', 'przedramie', 'dlon']) await noMove(`region ${r} (ponownie)`, async () => { await click(`#regions [data-r=${r}]`); });
  await noMove('region głowa i szyja (doczytywanie danych)', async () => { await click('#regions [data-r=glowa]'); await until(() => !!window.__anat.S.axial, null, 40000); }, 2500);
  await noMove('region tułów i biodro (doczytywanie danych)', async () => { await click('#regions [data-r=tulow]'); await until(() => !!window.__anat.S.trunk, null, 60000); }, 2500);
  await noMove('region podudzie i stopa (doczytywanie danych)', async () => { await click('#regions [data-r=podudzie]'); await until(() => !!window.__anat.S.leg, null, 60000); }, 2500);
  await noMove('wyłączenie regionów głowa/tułów/podudzie', async () => { for (const r of ['glowa', 'tulow', 'podudzie']) await click(`#regions [data-r=${r}]`); });
  await noMove('wybór mięśnia z listy', async () => { await page.locator('#list .row[data-t="grp"]').first().click(); });
  await noMove('wybór kolejnego mięśnia z listy', async () => { await page.locator('#list .row[data-t="grp"]').nth(4).click(); });
  await noMove('wybór części mięśnia (▾ i część)', async () => { await page.locator('#list .car').first().click(); await page.locator('#list .parts.open .row.sub').first().click(); });
  for (const tab of ['bone', 'jnt', 'lig', 'nerv', 'vess']) await noMove(`zakładka ${tab}: wybór pierwszego wiersza`, async () => { await click(`#tabs [data-tab=${tab}]`); await sleep(tab === 'bone' || tab === 'jnt' ? 600 : 3500); await page.locator('#list .grp > .row').first().click(); await sleep(1200); });
  await click('#tabs [data-tab=mus]'); await sleep(500);
  await noMove('wyszukiwarka: „biceps” i wybór wyniku', async () => { await page.fill('#q', 'biceps'); await sleep(900); await page.locator('#results .row.res').first().click(); });
  await noMove('wyszukiwarka: wyczyszczenie', async () => { await page.fill('#q', ''); await sleep(500); });
  await noMove('klik w model (wybór z płótna)', async () => { const p = await modelPoint(); await page.mouse.click(p.x, p.y); });
  await noMove('tryb wielu mięśni: włączenie i trzy kliknięcia z listy', async () => { await click('#multiBtn'); for (const i of [1, 3, 5]) await page.locator('#list .row[data-t="grp"]').nth(i).click(); });
  await noMove('tryb wielu mięśni: Ctrl+klik (dodanie i odjęcie)', async () => { await page.locator('#list .row[data-t="grp"]').nth(7).click({ modifiers: ['Control'] }); await page.locator('#list .row[data-t="grp"]').nth(7).click({ modifiers: ['Control'] }); });
  await noMove('tryb wielu mięśni: wyłączenie', async () => { await click('#multiBtn'); });
  for (const s of ['r', 'l', 'b']) await noMove(`strona ciała: ${s}`, async () => { await click(`#sides [data-s=${s}]`); });
  for (const d of ['karta', 'pow', 'ruchy', 'poza', 'testy', 'wid', 'ana']) await noMove(`panel ${d}: pokaż i schowaj`, async () => { await click(`[data-dk=${d}]`); await sleep(700); await click(`[data-dk=${d}]`); });
  await noMove('modal Cały człowiek: strefy i układy', async () => { await click('#bodyBtn'); await sleep(500); for (const z of ['glowa', 'tulow', 'bark']) await page.locator(`#bmsvg g[data-r="${z}"]`).first().click(); await sleep(2500); for (const s of ['nerv', 'lig']) await click(`#bmsys [data-sys=${s}]`); await sleep(2500); await click('[data-bm=done]'); await sleep(400); await closeModal(); });
  await noMove('menu: O autorze, Sugestie, Obsługa', async () => { for (const m of ['about', 'sug', 'help']) { await click('#menuBtn'); await click(`#menu [data-m=${m}]`); await sleep(400); await closeModal(); } });
  await noMove('zakładki listy: przełączanie', async () => { for (const t of ['mus', 'bone', 'jnt', 'mus']) { await click(`#tabs [data-tab=${t}]`); await sleep(300); } });
  await noMove('mięsień z menu kontekstowego (PPM → Zaznacz)', async () => { const p = await modelPoint(); await page.mouse.click(p.x, p.y, { button: 'right' }); await sleep(300); await page.locator('#ctx [data-a=sel]').click(); });
  await T('kamera: brak błędów JS po całej serii', async () => pageErrors.length === 0 ? true : [...new Set(pageErrors)].slice(0, 3).join(' | '));
}

if (want('zaznaczanie')) {
  await resetView(); await click('#tabs [data-tab=mus]');
  const ks = await ev(() => Object.keys(window.__anat.G).filter((k) => ['ramie', 'bark'].includes(window.__anat.G[k].region)).slice(0, 6));
  await T('zaznaczanie: klik w mięsień z listy ustawia S.sel', async () => { await page.locator(`#list .row[data-t="grp"][data-id="${ks[0]}"]`).click(); await sleep(500); return (await sel()) === `grp:${ks[0]}` || await sel(); });
  await T('zaznaczanie: karta pokazuje nazwę zaznaczonego mięśnia', async () => { await panel('karta', true); const pl = await ev((k) => window.__anat.G[k].pl, ks[0]); const t = await ev(() => document.querySelector('.pnl[data-p=karta]').textContent); return t.includes(pl) || `brak „${pl}” w karcie`; });
  await T('zaznaczanie: zaznaczony mięsień jest widoczny', async () => (await musVis(ks[0])).every(Boolean) || 'niewidoczny');
  await T('zaznaczanie: kolejne zaznaczenie zastępuje poprzednie', async () => { await page.locator(`#list .row[data-t="grp"][data-id="${ks[1]}"]`).click(); await sleep(400); return (await sel()) === `grp:${ks[1]}` || await sel(); });
  await T('zaznaczanie: reszta kończyny schodzi do tła (przezroczysta/ukryta)', async () => ev((k) => { const A = window.__anat; const reg = A.G[k].region; const o = [...A.SIDE.r.mus].find(([id]) => { const g = A.MUS.get(id).grp; return g !== k && A.G[g].region === reg; }); if (!o) return true; const mat = Array.isArray(o[1].material) ? o[1].material[0] : o[1].material; return !o[1].visible || mat.opacity < 0.999 || 'reszta nadal pełna'; }, ks[1]));
  await T('zaznaczanie: wybór części mięśnia ustawia sel=part', async () => { await page.locator('#list .car').first().click(); await page.locator('#list .parts.open .row.sub').first().click(); await sleep(400); return /^part:/.test(await sel()) || await sel(); });
  await T('zaznaczanie: panel Powiązania pokazuje antagonistów/synergistów', async () => { await page.locator(`#list .row[data-t="grp"][data-id="${ks[1]}"]`).click(); await panel('pow', true); await sleep(500); const t = await ev(() => document.querySelector('.pnl[data-p=pow]').textContent.length); await panel('pow', false); return t > 80 || 'pusty panel'; });
  await T('zaznaczanie: wybór kości', async () => { await click('#tabs [data-tab=bone]'); await sleep(500); await page.locator('#list .grp > .row').first().click(); await sleep(500); const s = await sel(); await click('#tabs [data-tab=mus]'); return /^bone:/.test(s) || s; });
  await T('zaznaczanie: wybór stawu', async () => { await click('#tabs [data-tab=jnt]'); await sleep(500); await page.locator('#list .grp > .row').first().click(); await sleep(600); const s = await sel(); await click('#tabs [data-tab=mus]'); return /^(joint|jnt):/.test(s) || s; });
  await T('zaznaczanie: select(null) czyści S.sel', async () => { await ev(() => window.__anat.select(null)); return (await sel()) === null || 'zostało zaznaczenie'; });
  await T('wiele mięśni: ☑ włącza tryb', async () => { await click('#multiBtn'); return await ev(() => window.__anat.S.multiMode === true) || 'tryb nie włączony'; });
  await T('wiele mięśni: trzy kliknięcia → trzy wybrane', async () => { for (const i of [8, 9, 10]) await page.locator('#list .row[data-t="grp"]').nth(i).click(); await sleep(500); const n = await ev(() => window.__anat.S.multi.size); return n === 3 || `multi=${n}`; });
  await T('wiele mięśni: wszystkie wybrane widoczne naraz', async () => ev(() => { const A = window.__anat; return [...A.S.multi.keys()].every((k) => [...A.SIDE.r.mus].filter(([id]) => A.MUS.get(id).grp === k).every(([, o]) => o.visible)); }));
  await T('wiele mięśni: ponowny klik odznacza jeden', async () => { await page.locator('#list .row[data-t="grp"]').nth(8).click(); await sleep(400); const n = await ev(() => window.__anat.S.multi.size); return n === 2 || `multi=${n}`; });
  await T('wiele mięśni: Ctrl+klik dodaje', async () => { await page.locator('#list .row[data-t="grp"]').nth(12).click({ modifiers: ['Control'] }); await sleep(400); const n = await ev(() => window.__anat.S.multi.size); return n === 3 || `multi=${n}`; });
  await T('wiele mięśni: karta pokazuje listę wybranych (3)', async () => { const t = await ev(() => document.querySelector('.pnl[data-p=karta]').textContent); return /Wybrane mięśnie/.test(t) && /3/.test(t) || t.slice(0, 80); });
  await T('wiele mięśni: wyjście z trybu czyści wybór', async () => { await click('#multiBtn'); return await ev(() => !window.__anat.S.multiMode && window.__anat.S.multi.size === 0) || 'multi nie wyczyszczone'; });
  await T('wiele mięśni: zaznaczanie nikogo nie ukrywa', async () => (await ev(() => window.__anat.S.hidden.size)) === 0 || 'coś ukryte');
  await T('hover: najechanie na wiersz listy nie zmienia zaznaczenia ani kamery', async () => { const c0 = await camSig(); const s0 = await sel(); await page.locator('#list .row[data-t="grp"]').nth(5).hover(); await sleep(700); return same(c0, await camSig()) && (await sel()) === s0 || 'hover zmienił stan'; });
  await panel('karta', false);
}

if (want('widocznosc')) {
  await resetView(); await ev(() => window.__anat.select(null)); await sleep(300);
  const k = await grpOf('ramie'); const hid = () => ev((k) => window.__anat.S.hidden.has(k), k);
  await T('widoczność: klawisz H ukrywa zaznaczony mięsień', async () => { await page.locator(`#list .row[data-t="grp"][data-id="${k}"]`).click(); await sleep(400); await page.keyboard.press('h'); await sleep(500); return ((await hid()) && (await musVis(k)).every((v) => !v)) || 'nie ukryty'; });
  await T('widoczność: Cofnij (przycisk) przywraca mięsień i zaznaczenie', async () => { await click('#qUndo'); await sleep(500); return (!(await hid()) && (await musVis(k)).every(Boolean) && (await sel()) === `grp:${k}`) || `hid=${await hid()} sel=${await sel()}`; });
  await T('widoczność: Ponów (przycisk) ukrywa ponownie', async () => { await click('#qRedo'); await sleep(500); return ((await hid()) && (await musVis(k)).every((v) => !v)) || 'nie ukryty'; });
  await T('widoczność: Cofnij blokuje się gdy stos pusty', async () => { await click('#qUndo'); await sleep(300); const d = await ev(() => document.querySelector('#qUndo').disabled || document.querySelector('#qUndo').classList.contains('off') || document.querySelector('#qUndo').getAttribute('aria-disabled') === 'true'); const n = await ev(() => window.__anat.S.undo.length); return n === 0 ? (d || 'przycisk nie wygląda na nieaktywny') : `stos=${n}`; });
  await T('widoczność: Ctrl+Y ponawia, Ctrl+Z cofa', async () => { await page.keyboard.press('Control+y'); await sleep(400); const a = await hid(); await page.keyboard.press('Control+z'); await sleep(400); const b = await hid(); return a && !b || `${a}/${b}`; });
  await T('widoczność: Shift+H pokazuje wszystkie ukryte', async () => { await ev((k) => window.__anat.setVis(k, 'h'), k); await sleep(300); await page.keyboard.press('Shift+H'); await sleep(400); return !(await hid()) || 'nadal ukryty'; });
  await T('widoczność: lista — rozwijana „Tło” ustawia ghosted', async () => { await page.locator(`.vsel[data-vsel="${k}"]`).selectOption({ label: 'Tło' }); await sleep(400); return await ev((k) => window.__anat.S.ghosted.has(k), k) || 'brak tła'; });
  await T('widoczność: lista — „Wyróżnij” ustawia focused', async () => { await page.locator(`.vsel[data-vsel="${k}"]`).selectOption({ label: 'Wyróżnij' }); await sleep(400); return await ev((k) => window.__anat.S.focused.has(k), k) || 'brak'; });
  await T('widoczność: lista — „Ukryj” ukrywa, „Pokaż” przywraca', async () => { await page.locator(`.vsel[data-vsel="${k}"]`).selectOption({ label: 'Ukryj' }); await sleep(400); const a = await hid(); await page.locator(`.vsel[data-vsel="${k}"]`).selectOption({ label: 'Pokaż' }); await sleep(400); const b = await hid(); return a && !b || `${a}/${b}`; });
  await T('widoczność: zmiany z listy są cofalne', async () => { await page.locator(`.vsel[data-vsel="${k}"]`).selectOption({ label: 'Tło' }); await sleep(300); await click('#qUndo'); await sleep(400); return await ev((k) => !window.__anat.S.ghosted.has(k), k) || 'nie cofnięto'; });
  await T('widoczność: „👁 Pokaż wszystkie mięśnie” czyści tło/wyróżnienia/ukrycia/wybór, kamera stoi', async () => { await ev((k) => { const A = window.__anat; A.setVis(k, 'h'); A.select({ t: 'grp', id: Object.keys(A.G).find((x) => x !== k) }); }, k); await sleep(500); const c0 = await camSig(); await click('#qAllMus'); await sleep(700); const st = await ev(() => { const S = window.__anat.S; return S.hidden.size + S.ghosted.size + S.focused.size + S.hiddenB.size + (S.sel ? 1 : 0) + S.multi.size; }); const c1 = await camSig(); return st === 0 && same(c0, c1) || `stan=${st} kamera=${same(c0, c1)}`; });
  await T('widoczność: „Pokaż wszystkie mięśnie” włącza też warstwę mięśni', async () => { await click('#qsys [data-q=muscles]'); await sleep(400); const off = await ev(() => !window.__anat.S.layers.muscles); await click('#qAllMus'); await sleep(500); const on = await ev(() => window.__anat.S.layers.muscles && document.querySelector('#lMus').checked); return off && on || `${off}/${on}`; });
  await T('widoczność: Cofnij po „Pokaż wszystkie” odtwarza poprzedni stan', async () => { await click('#qUndo'); await sleep(500); return await ev(() => !window.__anat.S.layers.muscles) || 'warstwa nie wróciła'; });
  await click('#qUndo').catch(() => {}); await sleep(300); await click('#qAllMus').catch(() => {}); await sleep(400);
  for (const [key, id] of [['muscles', 'lMus'], ['bones', 'lBones'], ['joints', 'lJoints'], ['lig', 'lLig'], ['nerv', 'lNerv'], ['vess', 'lVess'], ['ctx', 'lCtx'], ['skull', 'lSkull']]) {
    await T(`układy: chip „${key}” przełącza warstwę, checkbox i podświetlenie, cofa się`, async () => {
      const a = await ev((key) => window.__anat.S.layers[key], key); await click(`#qsys [data-q=${key}]`); await sleep(['skull', 'lig', 'nerv', 'vess'].includes(key) ? 3500 : 700);
      const b = await ev(([key, id]) => ({ l: window.__anat.S.layers[key], c: document.querySelector('#' + id).checked, on: document.querySelector(`#qsys [data-q=${key}]`).classList.contains('on') }), [key, id]);
      const ok = b.l === !a && b.c === !a && b.on === !a; await click('#qUndo'); await sleep(900); const back = await ev((key) => window.__anat.S.layers[key], key);
      return ok && back === a || `po kliku ${JSON.stringify(b)}, po cofnięciu ${back} (było ${a})`;
    });
  }
  await T('układy: kości znikają fizycznie po wyłączeniu i wracają po cofnięciu', async () => { await click('#qsys [data-q=bones]'); await sleep(500); const v = await anyVisible('bone'); await click('#qUndo'); await sleep(500); const v2 = await anyVisible('bone'); return !v && v2 || `${v}/${v2}`; });
  await T('układy: mięśnie znikają fizycznie po wyłączeniu i wracają po cofnięciu', async () => { await click('#qsys [data-q=muscles]'); await sleep(500); const v = await anyVisible('mus'); await click('#qUndo'); await sleep(500); const v2 = await anyVisible('mus'); return !v && v2 || `${v}/${v2}`; });
  await T('układy: panel ☰ — checkbox włącza warstwę i chip się podświetla', async () => { await click('#panelBtn'); await sleep(300); await page.locator('#lJoints').check(); await sleep(600); const on = await ev(() => document.querySelector('#qsys [data-q=joints]').classList.contains('on') && window.__anat.S.layers.joints); await page.locator('#lJoints').uncheck(); await sleep(400); await click('#panelBtn'); return on || 'chip nie zsynchronizowany'; });
  await T('układy: suwak przezroczystości mięśni działa', async () => { await click('#panelBtn'); await ev(() => { const o = document.querySelector('#opa'); o.value = 0.5; o.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(300); const v = await ev(() => window.__anat.S.muscleOpacity); await ev(() => { const o = document.querySelector('#opa'); o.value = 1; o.dispatchEvent(new Event('input', { bubbles: true })); }); await click('#panelBtn'); return Math.abs(v - 0.5) < 0.01 || v; });
  await T('układy: „Reszta kończyny jako tło” działa', async () => { await click('#panelBtn'); const a = await ev(() => window.__anat.S.ghostBg); await page.locator('#ghostBg').click(); await sleep(400); const b = await ev(() => window.__anat.S.ghostBg); await page.locator('#ghostBg').click(); await click('#panelBtn'); return a !== b || `${a}/${b}`; });
  await T('widoczność: PPM na modelu → „Ukryj”, Cofnij przywraca', async () => {
    const p = await modelPoint(); await page.mouse.click(p.x, p.y, { button: 'right' }); await sleep(400); if (!(await ev(() => document.querySelector('#ctx').classList.contains('show')))) return 'menu kontekstowe się nie otworzyło';
    const n0 = await ev(() => window.__anat.S.hidden.size); await page.locator('#ctx [data-a=hide]').click(); await sleep(500); const n1 = await ev(() => window.__anat.S.hidden.size); await click('#qUndo'); await sleep(400); const n2 = await ev(() => window.__anat.S.hidden.size); return n1 === n0 + 1 && n2 === n0 || `hidden ${n0}→${n1}→${n2}`;
  });
  await T('widoczność: PPM → „Tło”, „Wyróżnij”, „Pokaż tylko ten”, „Dodaj do wyboru wielu”', async () => {
    const out = []; for (const [a, chk] of [['ghost', (S) => S.ghosted.size > 0], ['focus', (S) => S.focused.size > 0], ['only', (S) => S.hidden.size > 3], ['multi', (S) => S.multi.size > 0]]) {
      await click('#qAllMus'); await sleep(300); const p = await modelPoint(); await page.mouse.click(p.x, p.y, { button: 'right' }); await sleep(350); await page.locator(`#ctx [data-a=${a}]`).click(); await sleep(600);
      const ok = await ev(`(${chk.toString()})(window.__anat.S)`); if (!ok) out.push(a); if (a === 'multi' && (await ev(() => window.__anat.S.multiMode))) await click('#multiBtn');
    } await click('#qAllMus'); return out.length === 0 || 'nie zadziałało: ' + out.join();
  });
  await T('widoczność: Shift+klik na modelu ukrywa mięsień pod kursorem', async () => {
    await click('#qAllMus'); await sleep(300); const p = await modelPoint(); const n0 = await ev(() => window.__anat.S.hidden.size); await page.keyboard.down('Shift'); await page.mouse.click(p.x, p.y); await page.keyboard.up('Shift'); await sleep(500); const n1 = await ev(() => window.__anat.S.hidden.size); await click('#qAllMus'); await sleep(300); return n1 > n0 || `hidden ${n0}→${n1}`;
  });
  await T('widoczność: panel Widoczność — lista ukrytych i przyciski', async () => {
    await ev(() => { const A = window.__anat; A.setVis(Object.keys(A.G)[3], 'h'); }); await panel('wid', true); await sleep(600); const t = await ev(() => document.querySelector('.pnl[data-p=wid]').textContent); const a = /Ukryte mięśnie \(1\)/.test(t);
    await click('#vUndo'); await sleep(400); const n1 = await ev(() => window.__anat.S.hidden.size); await click('#vRedo'); await sleep(400); const n2 = await ev(() => window.__anat.S.hidden.size); await click('#vAll'); await sleep(400); const n3 = await ev(() => window.__anat.S.hidden.size); await click('#vReset'); await sleep(500); await panel('wid', false); await click('#qAllMus');
    return a && n1 === 0 && n2 === 1 && n3 === 0 || `lista=${a} ${n1}/${n2}/${n3}`;
  });
}

if (want('strony')) {
  await resetView();
  const cnt = () => ev(() => { const A = window.__anat; const c = (s, k) => [...A.SIDE[s][k].values()].filter((o) => o.visible).length; return { r: c('r', 'mus'), l: c('l', 'mus'), rb: c('r', 'bone'), lb: c('l', 'bone') }; });
  await T('strona: Prawa — widoczna tylko prawa kończyna', async () => { await click('#sides [data-s=r]'); await sleep(800); const s = await cnt(); return s.r > 0 && s.l === 0 && s.rb > 0 && s.lb === 0 || JSON.stringify(s); });
  await T('strona: Lewa — widoczna tylko lewa kończyna', async () => { await click('#sides [data-s=l]'); await sleep(800); const s = await cnt(); return s.l > 0 && s.r === 0 && s.lb > 0 && s.rb === 0 || JSON.stringify(s); });
  await T('strona: Obie — widoczne obie', async () => { await click('#sides [data-s=b]'); await sleep(800); const s = await cnt(); return s.l > 0 && s.r > 0 && s.lb > 0 && s.rb > 0 || JSON.stringify(s); });
  await T('strona: zaznaczenie przeżywa zmianę strony', async () => { const k = await grpOf('ramie'); await ev((k) => window.__anat.select({ t: 'grp', id: k }), k); await click('#sides [data-s=l]'); await sleep(600); const s = await sel(); await click('#sides [data-s=b]'); return s === `grp:${k}` || s; });
  await T('strona: wybór zapamiętany w localStorage', async () => { await click('#sides [data-s=l]'); await sleep(300); const v = await ev(() => localStorage.getItem('anatomia.side2')); await click('#sides [data-s=b]'); return v === 'l' || v; });
}

if (want('regiony')) {
  await resetView();
  const regs = () => ev(() => [...window.__anat.S.regs].sort().join(','));
  await T('regiony: start = Cała kończyna', async () => (await regs()) === 'all' || await regs());
  await T('regiony: klik w Ramię zawęża z całej kończyny', async () => { await click('#regions [data-r=ramie]'); await sleep(900); return (await regs()) === 'ramie' || await regs(); });
  await T('regiony: dodanie Przedramienia (wiele naraz)', async () => { await click('#regions [data-r=przedramie]'); await sleep(700); return (await regs()) === 'przedramie,ramie' || await regs(); });
  await T('regiony: Ramię+Przedramię pokazują swoje mięśnie, bez dłoni', async () => { const full = (reg) => ev((reg) => { const A = window.__anat; return [...A.SIDE.r.mus].filter(([id, o]) => { if (!o.visible || A.G[A.MUS.get(id).grp].region !== reg) return false; const m = Array.isArray(o.material) ? o.material[0] : o.material; return m.opacity >= 0.99; }).length; }, reg); const d = await full('dlon'); const r = await full('ramie'); return r > 0 && d === 0 || `pełne: ramie=${r} dlon=${d}`; });
  await T('regiony: komplet 4 części zwija się do „Cała kończyna”', async () => { await click('#regions [data-r=bark]'); await click('#regions [data-r=dlon]'); await sleep(700); return (await regs()) === 'all' || await regs(); });
  await T('regiony: Głowa i szyja doczytuje dane i pokazuje mięśnie', async () => { await click('#regions [data-r=glowa]'); await until(() => !!window.__anat.S.axial, null, 40000); await sleep(1500); const n = await visRegion('glowa'); return n > 0 || `widocznych=${n}`; });
  await T('regiony: Tułów i biodro doczytuje dane i pokazuje mięśnie', async () => { await click('#regions [data-r=tulow]'); await until(() => !!window.__anat.S.trunk, null, 60000); await sleep(1500); const n = await visRegion('tulow'); return n > 0 || `widocznych=${n}`; });
  await T('regiony: Podudzie i stopa doczytuje dane i pokazuje mięśnie', async () => { await click('#regions [data-r=podudzie]'); await until(() => !!window.__anat.S.leg, null, 60000); await sleep(1500); const n = await visRegion('podudzie'); return n > 0 || `widocznych=${n}`; });
  await T('regiony: wiele regionów naraz', async () => (await regs()).split(',').length >= 4 || await regs());
  await T('regiony: odznaczenie głowy chowa jej mięśnie', async () => { await click('#regions [data-r=glowa]'); await sleep(900); const n = await visRegion('glowa'); return n === 0 || `widocznych=${n}`; });
  await T('regiony: zmiana regionu NIE czyści zaznaczenia ani ukryć', async () => { const k = await grpOf('ramie'); const h = await grpOf('bark', 1); await ev(([k, h]) => { const A = window.__anat; A.select({ t: 'grp', id: k }); A.setVis(h, 'h'); }, [k, h]); await sleep(400); await click('#regions [data-r=glowa]'); await sleep(1500); await click('#regions [data-r=glowa]'); await sleep(900); const st = await ev(() => ({ sel: window.__anat.S.sel && window.__anat.S.sel.id, h: window.__anat.S.hidden.size })); await click('#qAllMus'); return st.sel === k && st.h === 1 || JSON.stringify(st); });
  await resetView();
}

if (want('poza')) {
  await panel('poza', true);
  const vals = () => ev(() => ({ ...window.__anat.POSE.st.vals }));
  const presets = await ev(() => window.__anat.PRESETS.map(([n, t]) => [n, t]));
  for (let i = 0; i < presets.length; i++) {
    const [name, tg] = presets[i];
    await T(`poza: gotowa poza „${name}”`, async () => { await click('#pReset'); await settlePose(); const b = page.locator(`[data-preset="${i}"]`); await b.scrollIntoViewIfNeeded(); await b.click(); await settlePose(30000); const v = await vals(); const R0 = await ev(() => window.__anat.REST); const exp = { ...R0, ...tg }; for (const [k, x] of Object.entries(tg)) if (Math.abs(v[k] - x) > 4) return `${k}: ${v[k].toFixed(1)} ≠ ${x}`; return true; });
  }
  await T('poza: kamera stoi przy kolejnych pozach', async () => { await resetView(); const c0 = await camSig(); for (const i of [1, 5, 10, 11]) { await page.locator(`[data-preset="${i}"]`).click(); await settlePose(30000); } return same(c0, await camSig()) || 'kamera ruszyła'; });
  await T('poza: ↺ Reset pozy przywraca pozycję anatomiczną', async () => { await click('#pReset'); await settlePose(); const v = await vals(); const R = await ev(() => window.__anat.REST); return Object.keys(R).every((k) => Math.abs(v[k] - R[k]) < 1.5) || JSON.stringify(v); });
  const dof = await ev(() => window.__anat.DOF.map((d) => ({ k: d.k, min: d.min, max: d.max, n: d.n })));
  for (const d of dof) {
    await T(`poza: suwak „${d.n}” (${d.k}) zmienia pozę`, async () => { await click('#pReset'); await settlePose(); const tgt = Math.round(d.max * 0.5); await ev(([k, v]) => { const sl = document.querySelector(`input.psl[data-k="${k}"]`); sl.value = v; sl.dispatchEvent(new Event('input', { bubbles: true })); }, [d.k, tgt]); await sleep(1300); const v = (await vals())[d.k]; const lab = await ev((k) => document.querySelector(`#pv-${k}`).textContent, d.k); return Math.abs(v - tgt) < 3 && lab.includes(String(tgt)) || `${v} ≠ ${tgt} (etykieta ${lab})`; });
  }
  await T('poza: poza się sumuje (ramię zostaje po dołożeniu nogi)', async () => { await click('#pReset'); await settlePose(); await page.locator('[data-preset="1"]').click(); await settlePose(30000); await page.locator('[data-preset="10"]').click(); await settlePose(30000); const v = await vals(); return v.F > 150 && v.hF > 80 || JSON.stringify({ F: v.F, hF: v.hF }); });
  await T('poza: zaznaczenie zostaje po zmianie pozy', async () => { const k = await grpOf('ramie'); await ev((k) => window.__anat.select({ t: 'grp', id: k }), k); await page.locator('[data-preset="4"]').click(); await settlePose(30000); return (await sel()) === `grp:${k}` || await sel(); });
  await T('poza: przełączniki „Rytm łopatkowo-ramienny” i „Owijanie mięśni” działają', async () => { const a = await ev(() => document.querySelector('#pRhythm').checked); await page.locator('#pRhythm').click(); const b = await ev(() => document.querySelector('#pRhythm').checked); const c = await ev(() => document.querySelector('#pWrap').checked); await page.locator('#pWrap').click(); const d = await ev(() => document.querySelector('#pWrap').checked); const sr = await ev(() => window.__anat.POSE.st.rhythm), sw = await ev(() => window.__anat.POSE.st.wrap); await page.locator('#pRhythm').click(); await page.locator('#pWrap').click(); return a !== b && c !== d && sr === b && sw === d || `${a}/${b} ${c}/${d} st=${sr}/${sw}`; });
  await T('poza: „Widok z boku” i „Widok z przodu” to jawne polecenia kamery', async () => { await resetView(); const c0 = await camSig(); await click('#pLat'); await sleep(2300); const a1 = await ang(); await click('#pFront'); await sleep(2300); const a2 = await ang(); return Math.abs(Math.abs(a1.az) - 90) < 15 && Math.abs(a2.az) < 15 || `${a1.az.toFixed(0)}/${a2.az.toFixed(0)}`; });
  await click('#pReset'); await settlePose(); await panel('poza', false);
}

if (want('ruchy')) {
  await panel('ruchy', true); await ev(() => window.__anat.select(null)); await sleep(500);
  const jids = await ev(() => [...document.querySelectorAll('.pnl[data-p=ruchy] .mvh[data-mjt]')].map((b) => ({ id: b.dataset.mjt, pl: b.textContent.replace('▸', '').trim() })));
  await T(`ruchy: katalog ma stawy z ruchami (${jids.length})`, async () => jids.length >= 18 || `tylko ${jids.length}`);
  await resetView(); await ev(() => window.__anat.setRegions(['all', 'tulow', 'podudzie'], false)); await until(() => !!window.__anat.S.leg && !!window.__anat.S.trunk, null, 90000).catch(() => {}); await sleep(2500); const camBase = await camSig(); // regiony ustawione z góry: ruch nie ma ich zmieniać
  let moveCount = 0, animCount = 0; const animMoves = [];
  const onlyJ = process.env.JOINTS ? new Set(process.env.JOINTS.split(',')) : null;
  for (const j of jids) {
    if (onlyJ && !onlyJ.has(j.id)) continue;
    const head = page.locator(`.pnl[data-p=ruchy] .mvh[data-mjt="${j.id}"]`);
    let rows = [];
    await T(`ruchy: staw „${j.pl}” — rozwinięcie pokazuje ruchy z ikonami i zakresami`, async () => {
      await head.scrollIntoViewIfNeeded(); await head.click(); await sleep(300);
      rows = await ev((id) => { const out = []; const h = document.querySelector(`.pnl[data-p=ruchy] .mvh[data-mjt="${id}"]`); let e = h.nextElementSibling; while (e && !e.classList.contains('mvh') && !e.classList.contains('mvj') && !e.classList.contains('mvreg')) { if (e.classList.contains('mvr')) { const b = e.querySelector('[data-mvj]'); out.push({ ruch: b.dataset.mvj.split('|')[1], act: b.textContent.trim()[0], icon: !!e.querySelector('.mvi svg'), rom: !!e.querySelector('.rom') && !!e.querySelector('.rt'), loop: !!e.querySelector('[data-mvl]') }); } e = e.nextElementSibling; } return out; }, j.id);
      if (!rows.length) { rows = await ev((id) => { const box = document.querySelector(`.pnl[data-p=ruchy] .mvh[data-mjt="${id}"]`).parentElement; return [...box.querySelectorAll('.mvr')].map((e) => { const b = e.querySelector('[data-mvj]'); return { ruch: b.dataset.mvj.split('|')[1], act: b.textContent.trim()[0], icon: !!e.querySelector('.mvi svg'), rom: !!e.querySelector('.rom') && !!e.querySelector('.rt'), loop: !!e.querySelector('[data-mvl]') }; }); }, j.id); }
      const bad = rows.filter((r) => !r.icon || !r.rom); return rows.length >= 2 && bad.length === 0 || `ruchów=${rows.length}, bez ikony/zakresu: ${bad.map((b) => b.ruch).join()}`;
    });
    for (const r of rows) {
      moveCount++; const target = await ev(([id, n]) => { const t = window.__anat.poseMoveFor(id, n); return t ? { ...t } : null; }, [j.id, r.ruch]);
      const row = page.locator(`.pnl[data-p=ruchy] [data-mvj="${j.id}|${r.ruch}|"]`).first();
      if (!target) {
        await T(`ruchy: „${j.pl} → ${r.ruch}” (bez animacji) — przycisk pokazuje mięśnie`, async () => { await ev(() => { window.__anat.POSE.reset(); window.__anat.select(null); }); await sleep(300); await row.scrollIntoViewIfNeeded(); await row.click(); await sleep(1500); const st = await ev(() => { const S = window.__anat.S; return S.multi.size + (S.sel ? 1 : 0); }); return st > 0 || 'mięśnie nie zostały pokazane'; });
        continue;
      }
      animCount++; animMoves.push([j.id, r.ruch]);
      await T(`ruchy: „${j.pl} → ${r.ruch}” ▶ Włącz wykonuje ruch do celu, kamera stoi`, async () => {
        await ev(() => { const A = window.__anat; A.POSE.reset(); A.select(null); }); await sleep(500); await settlePose(15000);
        await ev(() => { window.__md = 0; window.__miv = setInterval(() => { const v = window.__anat.POSE.st.vals, R = window.__anat.REST; for (const k of Object.keys(R)) window.__md = Math.max(window.__md, Math.abs(v[k] - R[k])); }, 40); });
        await row.scrollIntoViewIfNeeded(); const fp0 = await visFp(); await row.click(); await sleep(800); await settlePose(30000);
        const md = await ev(() => { clearInterval(window.__miv); return window.__md; });
        const v = await ev(() => ({ ...window.__anat.POSE.st.vals })); const R = await ev(() => window.__anat.REST); const c1 = await camSig();
        const keys = Object.keys(target); const moved = md > 2; const reach = keys.filter((k) => Math.abs(v[k] - target[k]) > 6); const fp1 = await visFp();
        if (!moved) return `poza się nie zmieniła (cel ${JSON.stringify(target)})`; if (reach.length) return `nie dotarł: ${reach.map((k) => `${k}=${v[k].toFixed(0)}≠${target[k]}`).join(' ')}`; if (!same(camBase, c1)) return 'kamera ruszyła'; if (fp1 !== fp0) { const a = JSON.parse(fp0), b2 = JSON.parse(fp1); return 'ruch zmienił widoczność/zaznaczenie: ' + Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b2[k])).map((k) => `${k}: ${JSON.stringify(a[k]).slice(0, 120)} → ${JSON.stringify(b2[k]).slice(0, 120)}`).join(' | '); } return true;
      });
    }
    await head.click(); await sleep(150);
  }
  await T(`ruchy: przetestowano ${moveCount} ruchów, w tym ${animCount} z animacją`, async () => animCount >= 25 || `animowanych tylko ${animCount}`);
  const loopSet = animMoves.filter(([id, r]) => (id === 'J_ghj' && /Zgięcie/.test(r)) || (id === 'J_lok' && /Zgięcie/.test(r)) || (id === 'J_hip' && /Odwodz/.test(r)) || (id === 'J_knee' && /Zgięcie/.test(r)) || (id === 'J_ghj' && /Odwodz/.test(r)));
  await T('ruchy: znaleziono ruchy do testu pętli', async () => loopSet.length >= 4 || `tylko ${loopSet.length}`);
  for (const [jid, ruch] of loopSet) {
    await T(`ruchy: 🔁 Pętla „${jid} → ${ruch}” powtarza tam i z powrotem, Stop zatrzymuje`, async () => {
      await ev(() => { window.__anat.POSE.reset(); }); await settlePose(15000);
      const main = await ev(([id, r]) => { const t = window.__anat.poseMoveFor(id, r); return t ? Object.keys(t)[0] : null; }, [jid, ruch]);
      const head = page.locator(`.pnl[data-p=ruchy] .mvh[data-mjt="${jid}"]`); await head.scrollIntoViewIfNeeded(); await head.click(); await sleep(300);
      const btn = page.locator(`[data-mvl="${jid}|${ruch}"]`); await btn.scrollIntoViewIfNeeded(); await btn.click();
      const seen = []; for (let i = 0; i < 26; i++) { await sleep(500); seen.push(await ev((k) => window.__anat.POSE.st.vals[k], main)); }
      const mx = Math.max(...seen), mn = Math.min(...seen); const label = await btn.textContent(); const on = await btn.evaluate((b) => b.classList.contains('on'));
      await btn.click(); await sleep(500); const f1 = await ev((k) => window.__anat.POSE.st.vals[k], main); await sleep(3500); const f2 = await ev((k) => window.__anat.POSE.st.vals[k], main);
      const label2 = await btn.textContent(); await head.click();
      if (!(mx - mn > 20)) return `brak ruchu tam i z powrotem (min ${mn.toFixed(0)}, max ${mx.toFixed(0)})`; if (!(on && /Stop/.test(label))) return `przycisk nie pokazuje Stop (${label})`; if (Math.abs(f1 - f2) > 1) return `nie zatrzymał się (${f1.toFixed(0)}→${f2.toFixed(0)})`; if (!/Pętla/.test(label2)) return 'przycisk nie wrócił do „Pętla”'; return true;
    });
  }
  const ensureJ = async (head, want) => { const open = (await head.getAttribute('class')).includes('open'); if (open !== want) { await head.click(); await sleep(300); } };
  await T('ruchy: suwak Pozy zatrzymuje pętlę', async () => {
    await ev(() => window.__anat.POSE.reset()); await settlePose(15000); await panel('poza', true); const head = page.locator('.pnl[data-p=ruchy] .mvh[data-mjt="J_ghj"]'); await ensureJ(head, true); await page.locator('[data-mvl="J_ghj|Zgięcie"]').click(); await sleep(1500);
    let res; try {
      await ev(() => { const sl = document.querySelector('input.psl[data-k="E"]'); sl.value = 40; sl.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(700); const on = await ev(() => !!document.querySelector('[data-mvl].on')); const f1 = await ev(() => window.__anat.POSE.st.vals.F); await sleep(3500); const f2 = await ev(() => window.__anat.POSE.st.vals.F);
      res = !on && Math.abs(f1 - f2) < 1 || `pętla=${on} F ${f1}→${f2}`;
    } catch (e) { res = String(e).slice(0, 160); }
    await ensureJ(head, false); await panel('poza', false); return res;
  });
  await T('ruchy: uruchomienie innego ruchu zatrzymuje pętlę', async () => { await ev(() => window.__anat.POSE.reset()); await settlePose(15000); const head = page.locator('.pnl[data-p=ruchy] .mvh[data-mjt="J_ghj"]'); await ensureJ(head, true); await page.locator('[data-mvl="J_ghj|Zgięcie"]').click(); await sleep(1500); await page.locator('[data-mvj="J_ghj|Odwodzenie|"]').first().click(); await sleep(1500); const on = await ev(() => document.querySelectorAll('[data-mvl].on').length); await ensureJ(head, false); return on === 0 || `pętle aktywne: ${on}`; });
  await T('ruchy: zaznaczony mięsień pokazuje sekcję „Ten mięsień wykonuje ruchy”', async () => { await ev(() => window.__anat.POSE.reset()); if (await ev(() => window.__anat.S.multiMode)) await click('#multiBtn'); await click('#qAllMus'); await sleep(400); await page.locator('#list .row[data-t="grp"][data-id="biceps"]').click(); await sleep(900); const t = await ev(() => document.querySelector('.pnl[data-p=ruchy]').textContent); return /Ten mięsień wykonuje ruchy/.test(t) && (await ev(() => document.querySelectorAll('.pnl[data-p=ruchy] .mvp').length)) > 0 || 'brak sekcji'; });
  await T('ruchy: ruch z karty mięśnia ▶ działa i kamera stoi', async () => { const c0 = await camSig(); const b = page.locator('.pnl[data-p=ruchy] .mvp').filter({ hasText: '▶' }).first(); await b.click(); await sleep(800); await settlePose(30000); const moved = await ev(() => { const v = window.__anat.POSE.st.vals, R = window.__anat.REST; return Object.keys(R).some((k) => Math.abs(v[k] - R[k]) > 2); }); return moved && same(c0, await camSig()) || `moved=${moved}`; });
  await ev(() => { window.__anat.POSE.reset(); window.__anat.select(null); }); await panel('ruchy', false);
}

if (want('testy')) {
  await panel('testy', true);
  const n = await ev(() => window.__anat.TESTS.length);
  await T(`testy: panel pokazuje wszystkie testy (${n})`, async () => { const c = await ev(() => document.querySelectorAll('.pnl[data-p=testy] details.tcard').length); return c === n || `${c} ≠ ${n}`; });
  const zones = await ev(() => [...document.querySelectorAll('.pnl[data-p=testy] [data-tz]')].map((b) => b.dataset.tz));
  await T(`testy: ${zones.length} filtrów stref`, async () => zones.length >= 10 || zones.length);
  for (const z of zones) await T(`testy: filtr „${z}” zawęża listę`, async () => { await page.locator(`.pnl[data-p=testy] [data-tz="${z}"]`).click(); await sleep(300); const c = await ev(() => document.querySelectorAll('.pnl[data-p=testy] details.tcard').length); return (z === 'all' ? c === n : c > 0 && c <= n) || `${c}`; });
  await page.locator('.pnl[data-p=testy] [data-tz="all"]').click(); await sleep(300);
  await T('testy: każda karta się otwiera, ma opis, mięśnie i przyciski', async () => { const bad = await ev(() => { const out = []; for (const d of document.querySelectorAll('.pnl[data-p=testy] details.tcard')) { d.open = true; if (d.textContent.length < 120 || !d.querySelector('[data-tpose]') || !d.querySelector('[data-tmus]') || !d.querySelector('.chip[data-id]')) out.push(d.dataset.test); } return out; }); return bad.length === 0 || bad.join(); });
  await resetView(); const c0 = await camSig();
  const ids = await ev(() => window.__anat.TESTS.filter((t) => t.pose && Object.keys(t.pose).length).map((t) => t.id));
  for (const id of ids) await T(`testy: „Pokaż w pozie” (${id}) ustawia pozę i mięśnie, kamera stoi`, async () => { await ev(() => { window.__anat.POSE.reset(); window.__anat.select(null); }); await settlePose(15000); const b = page.locator(`.pnl[data-p=testy] [data-tpose="${id}"]`); await b.scrollIntoViewIfNeeded(); await b.click(); await sleep(800); await settlePose(30000); const st = await ev(() => { const v = window.__anat.POSE.st.vals, R = window.__anat.REST; return { moved: Object.keys(R).some((k) => Math.abs(v[k] - R[k]) > 2), mus: window.__anat.S.multi.size + (window.__anat.S.sel ? 1 : 0) }; }); return st.moved && st.mus > 0 && same(c0, await camSig()) || JSON.stringify(st) + ' kamera=' + same(c0, await camSig()); });
  await T('testy: „Same mięśnie” zaznacza mięśnie testu bez ruchu kamery', async () => { await ev(() => { window.__anat.POSE.reset(); window.__anat.select(null); }); await sleep(400); const id = ids[0]; await page.locator(`.pnl[data-p=testy] [data-tmus="${id}"]`).click(); await sleep(1200); const mus = await ev(() => window.__anat.S.multi.size + (window.__anat.S.sel ? 1 : 0)); return mus > 0 && same(c0, await camSig()) || `mus=${mus}`; });
  await T('testy: klik w „podejrzany mięsień” zaznacza go', async () => { await click('#qAllMus'); await sleep(500); const id = ids[0]; await page.locator(`.pnl[data-p=testy] details[data-test="${id}"] .chip[data-id]`).first().click(); await sleep(700); const m = await ev(() => window.__anat.S.multi.size); const s0 = await sel(); return /^grp:/.test(s0) || m > 0 || 'nic nie zaznaczono'; });
  await ev(() => { window.__anat.POSE.reset(); window.__anat.select(null); }); await panel('testy', false);
}

if (want('analiza')) {
  await resetView();
  await T('analiza: 🔎 otwiera okno z formularzem', async () => { await click('#anaBtn'); await sleep(700); return (await modalOn()) && !!(await ev(() => document.querySelector('#anaForm'))) || 'brak okna'; });
  const areas = await ev(() => [...document.querySelectorAll('[data-aarea]')].map((b) => b.dataset.aarea));
  await T(`analiza: dostępnych okolic: ${areas.length} (oczekiwano 12)`, async () => areas.length === 12 || areas.length);
  await closeModal(); const c0 = await camSig();
  for (const a of areas) await T(`analiza: okolica „${a}” → przyczyny, mięśnie, wzmacnianie, rozciąganie; kamera stoi`, async () => {
    if (!(await modalOn())) { await click('#anaBtn'); await sleep(600); }
    await page.locator(`[data-aarea="${a}"]`).click(); await sleep(400); const trig = await ev(() => document.querySelectorAll('#anaTrig .achip').length); await click('#anaGo'); await until(() => !!window.__anat.S.ana, null, 60000); await sleep(1800);
    const r = await ev(() => { const S = window.__anat.S; const x = S.ana && S.ana.res; return { area: x && x.area, p: x ? x.przyczyny.length : 0, m: x ? x.miesnie.length : 0, w: x ? x.oslabione.length : 0, r: x ? x.rozciagac.length : 0, panel: !document.querySelector('.pnl[data-p=ana]').hidden, rows: document.querySelectorAll('.pnl[data-p=ana] .arow.cause').length }; });
    return r.area === a && r.p > 0 && r.m > 0 && r.panel && r.rows > 0 && trig > 0 && same(c0, await camSig()) || JSON.stringify(r) + ` czynniki=${trig} kamera=${same(c0, await camSig())}`;
  });
  await T('analiza: zakładki wyniku (Przyczyny/Mięśnie/Wzmocnić/Rozciągać) mają zawartość', async () => { const out = []; for (const t of ['m', 'w', 'r', 'p']) { await page.locator(`.pnl[data-p=ana] [data-at=${t}]`).click(); await sleep(700); const n = await ev(() => document.querySelector('.pnl[data-p=ana] .pb').textContent.length); if (n < 150) out.push(t); } return out.length === 0 || 'puste: ' + out.join(); });
  await T('analiza: klik w przyczynę wybiera ją i podświetla mięśnie; kamera stoi', async () => { const c = await camSig(); await page.locator('.pnl[data-p=ana] .arow.cause').nth(1).click(); await sleep(1500); const ac = await ev(() => window.__anat.S.ana.cause); return ac === 1 && same(c, await camSig()) || `cause=${ac}`; });
  await T('analiza: „Przybliż” to jawne polecenie kamery (rusza)', async () => { const c = await camSig(); await click('#anaFocus'); await sleep(2300); return !same(c, await camSig(), 0.01) || 'nic się nie ruszyło'; });
  await T('analiza: opis własnymi słowami rozpoznaje okolicę kolana', async () => { await click('#anaNew'); await sleep(700); const act = page.locator('.achip.on[data-aarea]'); if (await act.count()) await act.first().click(); await page.fill('#anaQ', 'Boli mnie kolano przy schodzeniu po schodach'); await sleep(700); await click('#anaGo'); await until(() => !!window.__anat.S.ana, null, 60000); await sleep(1500); return (await ev(() => window.__anat.S.ana.res.area)) === 'kolano' || (await ev(() => window.__anat.S.ana.res.area)); });
  await T('analiza: strona Prawa/Lewa jest zapisana w wyniku', async () => { await click('#anaNew'); await sleep(700); await page.locator('[data-aarea=bark]').click(); await page.locator('[data-aside=r]').click(); await click('#anaGo'); await until(() => window.__anat.S.ana && window.__anat.S.ana.res.area === 'bark', null, 60000); await sleep(1200); const t = await ev(() => window.__anat.S.ana.res.okolica); return /praw/i.test(t) || t; });
  await T('analiza: „Zamknij analizę” czyści stan analizy', async () => { await click('#anaClose2'); await sleep(700); await closeModal(); return !(await ev(() => window.__anat.S.ana)) || 'analiza nadal aktywna'; });
  await click('#qAllMus').catch(() => {}); await panel('ana', false);
}

if (want('modal')) {
  await resetView(); const c0 = await camSig();
  await click('#bodyBtn'); await sleep(600);
  await T('modal Cały człowiek: sylwetka (strefy) i 8 układów', async () => ev(() => document.querySelector('#modal').classList.contains('show') && document.querySelectorAll('#bmsvg g[data-r]').length >= 8 && document.querySelectorAll('#bmsys button').length === 8));
  await T('modal: klik w strefę dodaje region (wiele naraz)', async () => { await page.locator('#bmsvg g[data-r="glowa"]').first().click(); await sleep(800); await page.locator('#bmsvg g[data-r="tulow"]').first().click(); await sleep(800); const r = await ev(() => [...window.__anat.S.regs]); return r.includes('glowa') && r.includes('tulow') || r.join(); });
  for (const s of ['muscles', 'bones', 'joints', 'lig', 'nerv', 'vess', 'ctx', 'skull']) await T(`modal: układ ${s} przełącza warstwę i wraca`, async () => { const a = await ev((s) => window.__anat.S.layers[s], s); await page.locator(`#bmsys [data-sys="${s}"]`).click(); await sleep(['lig', 'nerv', 'vess', 'skull'].includes(s) ? 3500 : 600); const b = await ev((s) => window.__anat.S.layers[s], s); const onb = await ev((s) => document.querySelector(`#bmsys [data-sys="${s}"]`).classList.contains('on'), s); await page.locator(`#bmsys [data-sys="${s}"]`).click(); await sleep(500); return a !== b && onb === b || `${a}/${b} chip=${onb}`; });
  await T('modal: „Tylko kończyna górna” → Cała kończyna', async () => { await page.locator('[data-bm=all]').click(); await sleep(1200); return (await ev(() => [...window.__anat.S.regs].join())) === 'all' || 'regiony: ' + (await ev(() => [...window.__anat.S.regs].join())); });
  await T('modal: „Cały człowiek” włącza wszystkie regiony', async () => { await page.locator('[data-bm=whole]').click(); await until(() => window.__anat.S.regs.size >= 4 && !!window.__anat.S.axial && !!window.__anat.S.trunk && !!window.__anat.S.leg, null, 90000); await sleep(1500); const n = await ev(() => [...window.__anat.S.regs].join()); return /glowa/.test(n) && /tulow/.test(n) && /podudzie/.test(n) || n; });
  await T('modal: „Gotowe” zamyka okno', async () => { await page.locator('[data-bm=done]').click(); await sleep(400); return !(await modalOn()) || 'okno otwarte'; });
  await T('modal: kamera nie ruszyła od wyboru stref i układów', async () => same(c0, await camSig()) || 'ruszyła');
  await T('modal: Esc zamyka okno', async () => { await click('#bodyBtn'); await sleep(400); await page.keyboard.press('Escape'); await sleep(300); return !(await modalOn()) || 'Esc nie zamyka'; });
  await T('modal: klik w tło zamyka okno', async () => { await click('#bodyBtn'); await sleep(400); await page.mouse.click(6, 380); await sleep(300); return !(await modalOn()) || 'tło nie zamyka'; });
  await resetView();
}

if (want('menu')) {
  await T('menu: Menu ▾ otwiera i zamyka listę', async () => { await click('#menuBtn'); const a = await ev(() => document.querySelector('#menu').classList.contains('show')); await click('#menuBtn'); const b = await ev(() => document.querySelector('#menu').classList.contains('show')); return a && !b || `${a}/${b}`; });
  await T(`menu: O autorze — wersja v${VER}, autor, kontakt`, async () => { await click('#menuBtn'); await click('#menu [data-m=about]'); await sleep(400); const t = await ev(() => document.querySelector('#mbody').textContent); await closeModal(); return t.includes('v' + VER) && /Autor: Michał Rzekiecki/.test(t) && /michus@gmail\.com/.test(t) || t.slice(0, 120); });
  await T('menu: Sugestie — pole tekstowe, Wyślij e-mailem, Kopiuj', async () => { await click('#menuBtn'); await click('#menu [data-m=sug]'); await sleep(400); const r = await ev(() => ({ ta: !!document.querySelector('#sugTxt'), send: !!document.querySelector('#sugSend'), copy: !!document.querySelector('#sugCopy') })); await closeModal(); return r.ta && r.send && r.copy || JSON.stringify(r); });
  await T('menu: Obsługa — opis sterowania', async () => { await click('#menuBtn'); await click('#menu [data-m=help]'); await sleep(400); const t = await ev(() => document.querySelector('#mbody').textContent); await closeModal(); return t.length > 400 && /Obrót/.test(t) || 'pusta pomoc'; });
  await T('menu: 🩺 Testy otwiera panel Testy', async () => { await panel('testy', false); await click('#menuBtn'); await click('#menu [data-m=testy]'); await sleep(500); const on = await panelOn('testy'); await panel('testy', false); return on || 'panel nie otwarty'; });
  for (const d of ['karta', 'pow', 'ruchy', 'poza', 'testy', 'wid', 'ana']) await T(`menu: Panele → ${d} przełącza panel`, async () => { await panel(d, false); await click('#menuBtn'); await page.locator(`#menu [data-mp="${d}"]`).click(); await sleep(500); const a = await panelOn(d); await click('#menuBtn'); await page.locator(`#menu [data-mp="${d}"]`).click(); await sleep(400); const b = await panelOn(d); return a && !b || `${a}/${b}`; });
  await T('dok: 8 przycisków (7 paneli + Pomoc)', async () => { const n = await ev(() => document.querySelectorAll('button.dk').length); return n === 8 || n; });
  await T('dok: Pomoc otwiera Obsługę', async () => { await click('[data-dk=_help]'); await sleep(500); const t = await ev(() => document.querySelector('#modal').classList.contains('show') ? document.querySelector('#mbody').textContent : ''); await closeModal(); return /Obrót/.test(t) || 'brak okna pomocy'; });
  for (const d of ['karta', 'pow', 'ruchy', 'poza', 'testy', 'wid', 'ana']) await T(`dok: ${d} otwiera panel z treścią i zamyka`, async () => { await click(`[data-dk=${d}]`); await sleep(700); const r = await ev((d) => { const p = document.querySelector(`.pnl[data-p="${d}"]`); return p && !p.hidden ? p.textContent.length : 0; }, d); const ck = await ev((d) => document.querySelector(`[data-dk=${d}] .ck`).textContent, d); await click(`[data-dk=${d}]`); await sleep(300); return r > 20 && ck === '☑' && !(await panelOn(d)) || `długość=${r} ck=${ck}`; });
  await T('panele: zwijanie (–) i przenoszenie (⇆) i zamykanie (×)', async () => {
    await click('[data-dk=poza]'); await sleep(500); const p = page.locator('.pnl[data-p=poza]'); const h0 = await ev(() => document.querySelector('.pnl[data-p=poza]').getBoundingClientRect().height);
    await p.locator('[data-pa=min]').click(); await sleep(300); const h1 = await ev(() => document.querySelector('.pnl[data-p=poza]').getBoundingClientRect().height); await p.locator('[data-pa=min]').click(); await sleep(300);
    const z0 = await ev(() => document.querySelector('.pnl[data-p=poza]').parentElement.id); await p.locator('[data-pa=zone]').click(); await sleep(300); const z1 = await ev(() => document.querySelector('.pnl[data-p=poza]').parentElement.id); await p.locator('[data-pa=zone]').click(); await sleep(300);
    await p.locator('[data-pa=off]').click(); await sleep(300); const h = await ev(() => document.querySelector('.pnl[data-p=poza]').hidden);
    return h1 < h0 - 30 && z0 !== z1 && h || `wys ${h0}→${h1}, strefa ${z0}/${z1}, ukryty=${h}`;
  });
  await T('wyszukiwarka: „biceps” → wyniki, nonsens → brak, czyszczenie → lista', async () => { await page.fill('#q', 'biceps'); await sleep(800); const a = await ev(() => document.querySelectorAll('#results .row.res').length); await page.fill('#q', 'zzzzqqq'); await sleep(800); const b = await ev(() => document.querySelectorAll('#results .row.res').length); await page.fill('#q', ''); await sleep(800); const c = await ev(() => document.querySelectorAll('#list .row[data-t="grp"]').length); return a > 0 && b === 0 && c > 5 || `${a}/${b}/${c}`; });
  await T('wyszukiwarka: Esc czyści pole', async () => { await page.fill('#q', 'delt'); await page.locator('#q').focus(); await page.keyboard.press('Escape'); await sleep(500); return (await ev(() => document.querySelector('#q').value)) === '' || 'pole nie wyczyszczone'; });
  await T('zakładki listy: Mięśnie/Kości/Stawy/Więzadła/Nerwy/Naczynia mają zawartość', async () => { for (const t of ['mus', 'bone', 'jnt', 'lig', 'nerv', 'vess']) { await click(`#tabs [data-tab=${t}]`); await sleep(['lig', 'nerv', 'vess'].includes(t) ? 3500 : 500); const n = await ev(() => document.querySelectorAll('#list .grp').length); if (n < 3) { await click('#tabs [data-tab=mus]'); return `zakładka ${t}: ${n} pozycji`; } } await click('#tabs [data-tab=mus]'); return true; });
  await T('lewy panel: ✕ zamyka, ☰/burger otwiera (desktop: panel stały)', async () => ev(() => !!document.querySelector('#side') && getComputedStyle(document.querySelector('#side')).display !== 'none'));
}

if (want('panele')) {
  await resetView(); const c0 = await camSig();
  for (const d of ['pow', 'ruchy', 'wid']) await panel(d, true);
  await ev(() => window.__anat.select({ t: 'grp', id: 'biceps' })); await sleep(600);
  const R = (d) => ev((d) => { const e = document.querySelector(`.pnl[data-p="${d}"]`), z = e.parentElement; const r = e.getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), zh: Math.round(z.getBoundingClientRect().height), zw: Math.round(z.getBoundingClientRect().width), mx: e.classList.contains('mx'), sq: e.classList.contains('sq') }; }, d);
  await T('panele: Ruchy obok Powiązań i Widoczności ma użyteczny rozmiar (≥ 300 px wysokości, ≥ 360 px szerokości)', async () => { const r = await R('ruchy'); return r.h >= 300 && r.w >= 360 || JSON.stringify(r); });
  await T('panele: ⤢ powiększa Ruchy na całą strefę (wysokość ≥ 70% strefy, szerzej), reszta zwija się', async () => { await page.locator('.pnl[data-p=ruchy] [data-pa=max]').click(); await sleep(500); const r = await R('ruchy'), w = await R('wid'); return r.mx && r.h >= r.zh * 0.7 && r.w >= 500 && w.sq || JSON.stringify({ r, wsq: w.sq }); });
  await T('panele: po rozwinięciu stawu w powiększonym panelu widać co najmniej 2 ruchy (staw ląduje u góry)', async () => { await page.locator('.pnl[data-p=ruchy] .mvh[data-mjt="J_ghj"]').click(); await sleep(500); const n = await ev(() => { const b = document.querySelector('.pnl[data-p=ruchy] .pb'), br = b.getBoundingClientRect(); return [...b.querySelectorAll('.mvr')].filter((e) => { const r = e.getBoundingClientRect(); return r.top >= br.top - 2 && r.bottom <= br.bottom + 2; }).length; }); await page.locator('.pnl[data-p=ruchy] .mvh[data-mjt="J_ghj"]').click(); await sleep(300); return n >= 2 || `widocznych wierszy: ${n}`; });
  await T('panele: ponowne ⤢ przywraca zwykły układ', async () => { await page.locator('.pnl[data-p=ruchy] [data-pa=max]').click(); await sleep(500); const r = await R('ruchy'), w = await R('wid'); return !r.mx && !w.sq || JSON.stringify({ r, w }); });
  await T('panele: przeciągnięcie dolnej krawędzi zmienia wysokość i zapamiętuje ją', async () => { await page.locator('.pnl[data-p=wid] [data-pa=off]').click().catch(() => {}); const h0 = (await R('ruchy')).h; const g = await page.locator('.pnl[data-p=ruchy] .pgrip').boundingBox(); await page.mouse.move(g.x + g.width / 2, g.y + 4); await page.mouse.down(); await page.mouse.move(g.x + g.width / 2, g.y + 4 + 70, { steps: 6 }); await page.mouse.up(); await sleep(400); const h1 = (await R('ruchy')).h; const saved = await ev(() => JSON.parse(localStorage.getItem('anatomia.panels2')).ruchy.h); return Math.abs((h1 - h0) - 70) < 25 && saved > 0 || `${h0}→${h1} zapis=${saved}`; });
  await T('panele: przeciągnięcie bocznej krawędzi zmienia szerokość strefy', async () => { const w0 = (await R('ruchy')).zw; const g = await page.locator('.pnl[data-p=ruchy] .pw').boundingBox(); await page.mouse.move(g.x + 4, g.y + g.height / 2); await page.mouse.down(); await page.mouse.move(g.x + 4 + 110, g.y + g.height / 2, { steps: 6 }); await page.mouse.up(); await sleep(400); const w1 = (await R('ruchy')).zw; const saved = await ev(() => JSON.parse(localStorage.getItem('anatomia.zw')).l); return Math.abs((w1 - w0) - 110) < 25 && saved > 0 || `${w0}→${w1} zapis=${saved}`; });
  await T('panele: dwuklik w uchwyty przywraca rozmiary domyślne', async () => { await page.locator('.pnl[data-p=ruchy] .pgrip').dblclick(); await sleep(300); await page.locator('.pnl[data-p=ruchy] .pw').dblclick(); await sleep(400); const r = await R('ruchy'); const sv = await ev(() => ({ h: JSON.parse(localStorage.getItem('anatomia.panels2')).ruchy.h, w: JSON.parse(localStorage.getItem('anatomia.zw')).l })); return sv.h === 0 && sv.w === 0 && r.w < 460 || JSON.stringify({ r, sv }); });
  await T('panele: strefy mieszczą się w oknie i nie nakładają się na siebie', async () => ev(() => { const zs = [...document.querySelectorAll('.zone')].filter((z) => [...z.children].some((c) => !c.hidden)).map((z) => z.getBoundingClientRect()); const inside = zs.every((r) => r.left >= -1 && r.right <= window.innerWidth + 1); const free = zs.length < 2 || zs[0].right <= zs[1].left + 1 || zs[1].right <= zs[0].left + 1; return inside && free || JSON.stringify(zs.map((r) => [Math.round(r.left), Math.round(r.right)])); }));
  await T('panele: ⤢ przy otwartej Karcie nie zasłania sąsiedniej strefy (przycisk ⤢ prawego panelu klikalny)', async () => { await panel('karta', true); await sleep(500); await page.locator('.pnl[data-p=ruchy] [data-pa=max]').click(); await sleep(500); const w = await K.where('.pnl[data-p=karta] [data-pa=min]').catch(() => ({ bad: 'brak Karty' })); await page.locator('.pnl[data-p=ruchy] [data-pa=max]').click(); await sleep(400); return !w.bad || w.bad; });
  await T('panele: poza ⤢ (Poza) wszystkie suwaki dają się obsłużyć, kamera stoi', async () => { await panel('poza', true); await page.locator('.pnl[data-p=poza] [data-pa=max]').click(); await sleep(500); const r = await R('poza'); await page.locator('.pnl[data-p=poza] [data-pa=max]').click(); await panel('poza', false); return r.mx && r.h >= r.zh * 0.7 && same(c0, await camSig()) || JSON.stringify(r); });
  for (const d of ['karta', 'pow', 'ruchy', 'wid']) await panel(d, false);
}

if (want('auto')) {
  await resetView();
  await T('auto-kadrowanie: domyślnie wyłączone', async () => (await ev(() => window.__anat.S.autoCam)) === false);
  await T('auto-kadrowanie: włączenie w ☰ powoduje dopasowanie kamery do wyboru', async () => { await click('#panelBtn'); await page.locator('#lAutoCam').check(); await click('#panelBtn'); await sleep(300); const c0 = await camSig(); await page.locator('#list .row[data-t="grp"]').nth(10).click(); await sleep(2300); return !same(c0, await camSig(), 0.01) || 'kamera nie dopasowała się'; });
  await T('auto-kadrowanie: ustawienie zapamiętane (localStorage)', async () => (await ev(() => localStorage.getItem('anatomia.autocam'))) === '1');
  await T('auto-kadrowanie: wyłączenie → brak ruchu kamery', async () => { await click('#panelBtn'); await page.locator('#lAutoCam').uncheck(); await click('#panelBtn'); await sleep(300); const c0 = await camSig(); await page.locator('#list .row[data-t="grp"]').nth(14).click(); await sleep(2300); return same(c0, await camSig()) || 'kamera ruszyła'; });
}

if (want('trwalosc')) {
  await T('trwałość: po przeładowaniu strona wstaje z nowym kodem, stroną „obie”, bez auto-kadrowania', async () => { await page.reload(); await page.waitForFunction(() => window.__anat && window.__anat.S, null, { timeout: 120000 }); await sleep(2500); return await ev(() => Array.isArray(window.__anat.S.redo) && window.__anat.S.side === 'b' && window.__anat.S.autoCam === false); });
}

await T('JS: brak błędów w konsoli/stronie podczas testów pulpitu', async () => pageErrors.length === 0 ? true : [...new Set(pageErrors)].slice(0, 4).join(' | '));
await page.context().close();

/* =================== TELEFON (dotyk) =================== */
if (want('telefon')) {
  pageErrors.length = 0;
  const mp = await openPage({ w: 390, h: 780, touch: true }); const M = kit(mp);
  await T('telefon: brak poziomego przewijania strony', async () => M.ev(() => document.documentElement.scrollWidth <= window.innerWidth + 1 || `${document.documentElement.scrollWidth} > ${window.innerWidth}`));
  for (const s of ['#bodyBtn', '#joy [data-j=up]', '#joy [data-j=down]', '#joy [data-j=left]', '#joy [data-j=right]', '#joy [data-j=front]', '#views [data-v=fit]', '#views [data-v=reset]', '#qUndo', '#qRedo', '#qAllMus', '#qsys [data-q=bones]', '#qsys [data-q=nerv]', '#qsys [data-q=skull]', '#burger', '#menuBtn', '#sides [data-s=l]']) await T(`telefon: klikalne (niezasłonięte): ${s}`, async () => { const w = await M.where(s); return w.bad ? 'zasłania: ' + w.bad : true; });
  await T('telefon: joystick — dotknięcie każdej strzałki rusza kamerą', async () => {
    const res = []; await M.tap('#joy [data-j=front]'); await M.sleep(2500);
    for (const [d, dazE, delE] of [['left', 45, 0], ['right', -45, 0], ['up', 0, -30], ['down', 0, 30]]) { await M.tap('#joy [data-j=front]'); await M.sleep(2300); const a0 = await M.ang(); await M.tap(`#joy [data-j=${d}]`); await M.sleep(2000); const a1 = await M.ang(); const ok = Math.abs(M.dAz(a0.az, a1.az) - dazE) < 6 && Math.abs((a1.el - a0.el) - delE) < 6; if (!ok) res.push(`${d}: Δaz=${M.dAz(a0.az, a1.az).toFixed(0)} Δel=${(a1.el - a0.el).toFixed(0)}`); }
    return res.length === 0 || res.join('; ');
  });
  await T('telefon: region i mięsień z szuflady nie ruszają kamery', async () => { await M.tap('#joy [data-j=front]'); await M.sleep(2300); await M.tap('#joy [data-j=left]'); await M.sleep(1800); const c0 = await M.camSig(); await M.tap('#burger'); await M.sleep(600); await mp.locator('#regions [data-r=ramie]').tap(); await M.sleep(1200); await mp.locator('#list .row[data-t="grp"]').first().tap(); await M.sleep(2500); return M.same(c0, await M.camSig()) || 'kamera ruszyła'; });
  await T('telefon: chipy układów działają dotykiem i Cofnij też', async () => { await M.tap('#qsys [data-q=bones]'); await M.sleep(600); const a = await M.ev(() => window.__anat.S.layers.bones); await M.tap('#qUndo'); await M.sleep(500); const b = await M.ev(() => window.__anat.S.layers.bones); return a === false && b === true || `${a}/${b}`; });
  await T('telefon: Pokaż wszystkie mięśnie działa dotykiem', async () => { await M.ev(() => { const A = window.__anat; A.setVis(Object.keys(A.G)[2], 'h'); }); await M.sleep(300); await M.tap('#qAllMus'); await M.sleep(500); return (await M.ev(() => window.__anat.S.hidden.size)) === 0 || 'nadal ukryte'; });
  await T('telefon: dolny dok → Ruchy i ▶ Włącz dotykiem', async () => { await mp.locator('[data-dk=ruchy]').tap(); await M.sleep(800); await mp.locator('.pnl[data-p=ruchy] .mvh[data-mjt="J_ghj"]').tap(); await M.sleep(400); await mp.locator('[data-mvj="J_ghj|Odwodzenie|"]').first().tap(); await M.sleep(800); await M.until(() => !window.__anat.POSE.active, null, 30000); const A = await M.ev(() => window.__anat.POSE.st.vals.A); return A > 90 || `A=${A}`; });
  await T('telefon: 🔁 Pętla dotykiem (start i stop)', async () => { if (!(await M.ev(() => { const e = document.querySelector('.pnl[data-p=ruchy]'); return !!e && !e.hidden && e.offsetParent !== null; }))) { await mp.locator('[data-dk=ruchy]').tap(); await M.sleep(700); } if (!(await mp.locator('[data-mvl="J_ghj|Zgięcie"]').count())) await mp.locator('.pnl[data-p=ruchy] .mvh[data-mjt="J_ghj"]').tap(); await M.sleep(500); await mp.locator('[data-mvl="J_ghj|Zgięcie"]').tap(); await M.sleep(3500); const on = await M.ev(() => !!document.querySelector('[data-mvl].on')); await mp.locator('[data-mvl="J_ghj|Zgięcie"]').tap(); await M.sleep(400); const off = await M.ev(() => !document.querySelector('[data-mvl].on')); return on && off || `${on}/${off}`; });
  await T('telefon: obszar modelu jest widoczny', async () => M.ev(() => { const r = document.querySelector('#c').getBoundingClientRect(); return r.width > 300 && r.height > 300; }));
  await T('telefon: brak błędów JS', async () => pageErrors.length === 0 ? true : [...new Set(pageErrors)].slice(0, 3).join(' | '));
  await mp.context().close();
}

await browser.close();
const fails = R.filter((r) => !r.ok); const okN = R.length - fails.length;
const line = fails.length === 0 ? `WYNIK: WSZYSTKO DZIAŁA — ${okN}/${R.length} kontroli OK (${URL})` : `WYNIK: ${okN}/${R.length} OK, BŁĘDY (${fails.length}): ` + fails.map((f) => f.name + ' [' + f.info.slice(0, 90) + ']').join(' ; ');
fs.appendFileSync(REPORT, line + '\n'); console.log(line);
process.exit(fails.length ? 1 : 0);
