/* TERMINAL (v0.26): jedno miejsce, w którym widać każdy krok aplikacji i czy się udał.
   1. Każde zapytanie sieciowe (fetch) jest logowane automatycznie: etykieta (DANE, AI, DRIVE, LICZNIK, NET), adres skrócony, status HTTP, czas.
   2. Ważne kroki (tor rolki, zapis, błędy) dopisują się przez Term.add / Term.begin.
   3. Pasek „co z czym połączone”: przeglądarka › Worker › AI (Llama, Claude, Whisper, FLUX, licznik) · dane (brand, ideas, ig, ref, rolki) · wyjście (Drive, Metricool).
   4. Tabela „Usługi” obok terminala: z czego Studio korzysta na standardzie, co działa zastępczo (↺), czego brak (✗) i co robi się ręcznie.
   5. „Sprawdź połączenia” przechodzi po całej drodze i podpisuje, co jest rozłączone i dlaczego. Log służy też do testów (Term.buf). */
const Term = {
  buf: [], seq: 0, quiet: 0, lastLim: null, cnt: null, out: null, bar: null, timer: 0, onlyBad: false, mark: 0,
  SYM: { run: '…', ok: '✓', bad: '✗', warn: '!', info: '·' },
  add(tag, msg, st, x) { // x: { imp: ważna linia (osobny kolor), detail: szczegóły błędu pod wierszem }
    const now = Date.now(), last = this.buf[this.buf.length - 1];
    if (last && last.tag === tag && last.msg === msg && last.st === (st || 'info') && st !== 'run' && now - last.ts < 120000) { last.n = (last.n || 1) + 1; last.ts = now; this.paint(); return last; }
    const e = { id: ++this.seq, ts: now, tag, msg: String(msg), st: st || 'info', ms: null, t0: performance.now(), n: 1 }; if (x) Object.assign(e, x); this.buf.push(e); if (this.buf.length > 500) this.buf.splice(0, 100); this.paint(); return e;
  },
  begin(tag, msg, x) { const e = this.add(tag, msg, 'run', x); return { e, end: (ok, extra, detail) => { e.ms = Math.round(performance.now() - e.t0); e.st = ok === 'warn' ? 'warn' : ok ? 'ok' : 'bad'; if (extra) e.msg += '  ' + extra; if (detail) e.detail = detail; Term.paint(); return e; }, drop: () => { const i = Term.buf.indexOf(e); if (i >= 0) Term.buf.splice(i, 1); Term.paint(); } }; },
  // szybkie GET-y (dane, status, wersja) scalane w jeden wiersz: „GET brand.json, ideas.json, ig.json (3 zapytania)”
  net(tag, label, ms) { const now = Date.now(), last = this.buf[this.buf.length - 1], fmt = (e) => 'GET ' + e.items.join(', ') + (e.items.length > 1 ? '  (' + e.items.length + ' zapytań)' : '');
    if (last && last.net && last.tag === tag && last.st === 'ok' && now - last.ts < 2500) { if (last.items.indexOf(label) < 0) last.items.push(label); last.ms = Math.max(last.ms || 0, ms); last.ts = now; last.msg = fmt(last); this.paint(); return last; }
    const e = { id: ++this.seq, ts: now, tag, msg: '', st: 'ok', ms, t0: 0, n: 1, net: true, items: [label] }; e.msg = fmt(e); this.buf.push(e); if (this.buf.length > 500) this.buf.splice(0, 100); this.paint(); return e; },
  // limit dzienny AI: ważna linia z paskiem, kolor wg zużycia
  limit(j) { if (!j || typeof j.used !== 'number' || !j.limit) return; if (this.lastLim && this.lastLim.used === j.used && Date.now() - this.lastLim.ts < 60000) return; this.lastLim = { used: j.used, ts: Date.now() };
    const pct = Math.round(j.pct != null ? j.pct : (j.used / j.limit) * 100), n = Math.max(0, Math.min(10, Math.round(pct / 10))), nf = (v) => Number(v).toLocaleString('pl-PL'), rs = j.resetAt ? new Date(j.resetAt) : null;
    return this.add('LIMIT', 'AI ' + '█'.repeat(n) + '░'.repeat(10 - n) + ' ' + pct + '%  ·  ' + nf(j.used) + ' z ' + nf(j.limit) + ' neuronów dziennie' + (rs && !isNaN(rs) ? '  ·  reset ' + rs.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : ''), pct >= 90 ? 'bad' : pct >= 70 ? 'warn' : 'ok', { imp: true }); },
  ok(tag, msg) { return this.add(tag, msg, 'ok'); }, bad(tag, msg) { return this.add(tag, msg, 'bad'); }, warn(tag, msg) { return this.add(tag, msg, 'warn'); }, info(tag, msg) { return this.add(tag, msg, 'info'); },
  kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B'; },
  short(u) { try { const x = new URL(u, location.href); const p = x.pathname.replace(/^\/06\//, '/').replace(/^\//, ''); return (x.origin === location.origin ? '' : x.host + '/') + (p.length > 38 ? '…' + p.slice(-37) : p); } catch (e) { return String(u).slice(0, 40); } },
  tagOf(u) { const s = String(u); return /api\/s\/usage/.test(s) ? 'LIMIT' : /api\/(n|s\/img)/.test(s) ? 'AI' : /api\/s\/(drive|gas|gput|link|doc)|script\.google\.com|googleapis\.com/.test(s) ? 'DRIVE' : /version\.json/.test(s) ? 'WERSJA' : /(brand|ideas|ig|ref|rolki|marka-biblioteka)\.json/.test(s) ? 'DANE' : /api\/s\/status/.test(s) ? 'WORKER' : 'NET'; },
  // ── widok ──
  paint() { if (this.timer) return; this.timer = setTimeout(() => { this.timer = 0; this.draw(); }, 90); },
  draw() {
    this.drawBar(); this.drawCnt(); const o = this.out; if (!o || !o.isConnected) return; const stick = o.scrollTop + o.clientHeight >= o.scrollHeight - 24; o.innerHTML = '';
    const rows = this.buf.filter((e) => !this.onlyBad || e.st === 'bad' || e.st === 'warn').slice(-160);
    if (!rows.length) o.append(h('div', { class: 'tl info' }, h('span', { class: 'tm' }, this.onlyBad ? 'Brak błędów.' : 'Pusto. Kliknij „Sprawdź połączenia”.')));
    for (const e of rows) o.append(h('div', { class: 'tl ' + e.st + (e.imp ? ' imp' : '') }, h('span', { class: 'tt' }, new Date(e.ts).toLocaleTimeString('pl-PL')), h('span', { class: 'tg tg-' + e.tag }, e.tag), h('span', { class: 'tm' }, e.msg + (e.n > 1 ? '  ×' + e.n : '')), h('span', { class: 'ts' }, this.SYM[e.st] + (e.ms != null ? ' ' + (e.ms >= 1000 ? (e.ms / 1000).toFixed(1) + ' s' : e.ms + ' ms') : '')), e.detail && e.st !== 'ok' ? h('div', { class: 'td' }, '↳ ' + e.detail) : null));
    if (stick) o.scrollTop = o.scrollHeight;
  },
  drawCnt() { const c = this.cnt; if (!c || !c.isConnected) return; const b = this.buf.filter((e) => e.st === 'bad').length, w = this.buf.filter((e) => e.st === 'warn').length; c.innerHTML = ''; c.append(b || w ? h('span', {}, b ? h('b', { class: 'cb' }, '✗ ' + b + ' ' + plu(b, 'błąd', 'błędy', 'błędów')) : '', b && w ? '  ' : '', w ? h('b', { class: 'cw' }, '! ' + w + ' ' + plu(w, 'uwaga', 'uwagi', 'uwag')) : '') : h('b', { class: 'co' }, '✓ bez błędów')); },
  nodes() {
    const st = AI.st, ai = (st && st.ai) || {}, img = (st && st.img) || {}, u = Flow.use, c = (() => { try { return DriveUp.cfg(); } catch (e) { return null; } })(), n = (k, s, tip) => ({ k, s, tip });
    const pub = (k, v) => n(k, SYNC.at ? (v ? 'ok' : 'bad') : 'idle', SYNC.at ? (v ? 'wczytane z serwera' : 'brak pliku na serwerze: działa kopia wbudowana') : 'jeszcze nie pobrano');
    const topics = Publish.topics;
    return [
      ['', [n('Przeglądarka', P.cur ? 'ok' : 'bad', P.cur ? 'baza lokalna, projekt: ' + P.cur.name : 'brak otwartego projektu'), n('Worker', !st ? 'idle' : st.error ? 'bad' : 'ok', !st ? 'jeszcze nie sprawdzono' : st.error ? 'błąd: ' + st.error : 'projects.michus.workers.dev')]],
      ['AI', [n('Llama', !st ? 'idle' : ai.llama ? 'ok' : 'bad', 'pisanie tekstów (Workers AI)'), n('Claude', !st ? 'idle' : ai.claude ? 'ok' : 'off', ai.claude ? 'klucz ustawiony' : 'brak klucza: teksty pisze Llama'), n('Whisper', !st ? 'idle' : ai.stt ? 'ok' : 'bad', 'rozpoznawanie mowy (napisy)'), n('FLUX', !st ? 'idle' : img.flux ? 'ok' : 'bad', 'obrazy AI'), n('Licznik', u ? (u.code ? 'bad' : u.pct >= 90 ? 'bad' : 'ok') : 'idle', u ? (u.code ? 'licznik niedostępny' : 'dzienny limit AI: ' + Math.round(u.pct) + '%') : 'jeszcze nie pobrano')]],
      ['Dane', [pub('brand', SYNC.brand), pub('ideas', SYNC.ideas), pub('ig', SYNC.ig), pub('ref', SYNC.ref), n('rolki', Array.isArray(topics) ? (topics.length ? 'ok' : 'bad') : 'idle', Array.isArray(topics) ? topics.length + ' tematów' : 'jeszcze nie pobrano')]],
      ['Wyjście', [n('Drive', c ? (DriveUp._ok ? 'ok' : 'idle') : 'off', c ? (DriveUp._ok ? 'skrypt Google odpowiada' : 'skrypt zapisany, test przy pierwszej wysyłce') : 'skrypt Drive nie połączony (⚙ Drive w Publikacji)'), n('Metricool', 'off', 'publikacja idzie przez agenta po poleceniu, nie z aplikacji')]],
    ];
  },
  last(tag, re) { for (let i = this.buf.length - 1; i >= 0; i--) { const e = this.buf[i]; if (e.tag === tag && e.st !== 'run' && e.st !== 'info' && (!re || re.test(e.msg))) return e; } return null; },
  // tabela usług: standard vs zastępczo (v0.27)
  services() {
    const st = AI.st, known = !!st && !st.error, ai = (st && st.ai) || {}, img = (st && st.img) || {}, u = Flow.use, c = (() => { try { return DriveUp.cfg(); } catch (e) { return null; } })();
    const R = (name, std, mode, now, why) => ({ name, std, mode, now, why: why || '' });
    const gd = this.last('DRIVE', /^GET|api\/s\/(drive|link|doc)/), keys = ['brand', 'ideas', 'ig', 'ref'], miss = keys.filter((k) => !SYNC[k]);
    const claude = known && (ai.claude || st.ckey);
    return [
      R('Pisanie tekstów', 'Claude (Anthropic)', !known ? 'idle' : claude ? 'std' : ai.llama ? 'fb' : 'off', !known ? 'nie sprawdzono' : claude ? 'Claude' : ai.llama ? 'Llama 3.3 70B (Workers AI)' : 'brak modelu', claude || !known ? '' : ai.llama ? 'brak klucza ANTHROPIC_API_KEY w Workerze: słabszy polski, dłuższe poprawki' : 'Workers AI nie odpowiada'),
      R('Analiza obrazów i klatek', 'Claude (wizja)', !known ? 'idle' : claude ? 'std' : ai.vision ? 'fb' : 'off', !known ? 'nie sprawdzono' : claude ? 'Claude' : ai.vision ? 'Mistral Small 3.1 (Workers AI)' : 'wyłączona', claude || !known ? '' : ai.vision ? 'brak klucza Claude; zastępczo opisuje Mistral (słabszy)' : 'brak Workers AI i klucza; opisz klatki ręcznie'),
      R('Obrazy AI', 'FLUX.1 schnell (Workers AI)', !known ? 'idle' : img.flux ? 'std' : 'off', !known ? 'nie sprawdzono' : img.flux ? 'FLUX.1 schnell' : 'wyłączone', img.flux || !known ? '' : 'Worker nie zgłasza modelu obrazów'),
      R('Mowa → napisy', 'Whisper (Workers AI)', !known ? 'idle' : ai.stt ? 'std' : 'off', !known ? 'nie sprawdzono' : ai.stt ? 'Whisper' : 'wyłączone', ai.stt || !known ? '' : 'Worker nie zgłasza rozpoznawania mowy: wpisz napisy ręcznie'),
      R('Limit AI (neurony)', 'licznik w D1 (Cloudflare)', !u ? 'idle' : u.code ? 'off' : 'std', !u ? 'jeszcze nie pobrano' : u.code ? 'niedostępny' : Math.round(u.pct) + '% dziennego limitu', u && u.code ? 'tekst działa, ale nie widać zużycia' : ''),
      R('Marka, pomysły, IG, referencje', 'pliki .json z serwera', !SYNC.at ? 'idle' : miss.length ? 'fb' : 'std', !SYNC.at ? 'jeszcze nie pobrano' : miss.length ? 'kopia wbudowana' : 'pliki z serwera', miss.length && SYNC.at ? 'brak na serwerze: ' + miss.join(', ') : ''),
      R('Plan i tematy rolek', 'rolki.json z serwera', !Array.isArray(Publish.topics) ? 'idle' : Publish.topics.length ? 'std' : 'off', !Array.isArray(Publish.topics) ? 'jeszcze nie pobrano' : Publish.topics.length + ' tematów', ''),
      R('Drive: pobieranie (link)', 'Worker pobiera dokument', !gd ? 'idle' : gd.st === 'bad' ? 'off' : 'std', !gd ? 'jeszcze nie użyto' : gd.st === 'bad' ? 'ostatnio błąd' : 'działa', gd && gd.st === 'bad' ? gd.msg.slice(0, 90) : ''),
      R('Drive: wysyłka rolek', 'skrypt Google (Apps Script)', c ? (DriveUp._ok ? 'std' : 'idle') : 'man', c ? (DriveUp._ok ? 'skrypt odpowiada' : 'zapisany, test przy 1. wysyłce') : 'ręcznie', c ? '' : 'skrypt niepołączony (⚙ Drive w Publikacji): pobierz plik i wgraj sam'),
      R('Publikacja na Instagramie', 'Metricool przez agenta', 'man', 'ręcznie / agent', 'nic nie wychodzi z aplikacji bez Twojego polecenia'),
      R('Zapis projektów', 'IndexedDB w przeglądarce', P.cur ? 'std' : 'off', P.cur ? 'ta przeglądarka' : 'brak projektu', 'bez synchronizacji między urządzeniami'),
      R('Hosting aplikacji', 'Cloudflare Worker „projects”', !st ? 'idle' : st.error ? 'off' : 'std', !st ? 'nie sprawdzono' : st.error ? 'błąd' : 'projects.michus.workers.dev', st && st.error ? String(st.error).slice(0, 90) : ''),
    ];
  },
  drawSvc() {
    const b = this.svc; if (!b || !b.isConnected) return; const rows = this.services(), M = { std: '✓', fb: '↺', off: '✗', man: '✋', idle: '…' }, n = (m) => rows.filter((r) => r.mode === m).length;
    this.svcHead.textContent = 'standard ' + n('std') + ' · zastępczo ' + n('fb') + ' · brak ' + n('off') + ' · ręcznie ' + n('man');
    this.svcHead.className = 'fine svsum' + (n('off') ? ' bad' : n('fb') ? ' warn' : '');
    b.innerHTML = ''; b.append(h('div', { class: 'svr svh' }, h('span', {}, 'Usługa'), h('span', {}, 'Standard'), h('span', {}, 'Teraz używa')));
    for (const r of rows) b.append(h('div', { class: 'svr ' + r.mode }, h('span', { class: 'svn' }, r.name), h('span', { class: 'svs' }, r.std), h('span', { class: 'svt' }, h('b', { class: 'svm ' + r.mode }, M[r.mode] + ' '), r.now, r.why ? h('small', { class: 'svw' }, r.why) : '')));
  },
  drawBar() {
    this.drawSvc();
    const b = this.bar; if (!b || !b.isConnected) return; b.innerHTML = ''; const ns = this.nodes();
    ns.forEach(([g, list], gi) => { if (gi) b.append(h('span', { class: 'tsep' }, gi === 1 ? '›' : '·')); if (g) b.append(h('span', { class: 'tgrp' }, g)); list.forEach((x, i) => { if (!g && i) b.append(h('span', { class: 'tsep' }, '›')); b.append(h('span', { class: 'tn ' + x.s, title: x.tip }, h('i', {}), x.k)); }); });
  },
  ui() { // panel do wstawienia na stronie głównej
    this.bar = h('div', { class: 'tbar' }); this.out = h('div', { class: 'tout', role: 'log', 'aria-live': 'polite' });
    const only = h('label', { class: 'fine', style: { display: 'flex', gap: '4px', alignItems: 'center', cursor: 'pointer' } }, h('input', { type: 'checkbox', onchange: (e) => { this.onlyBad = e.target.checked; this.draw(); } }), 'tylko ✗ i !');
    const term = h('div', { class: 'term' }, h('div', { class: 'thead' }, h('b', {}, '▸ Terminal'), this.cnt = h('span', { class: 'tcnt' }), h('span', { style: { flex: 1 } }), only,
      h('button', { class: 'btn sm pri', onclick: (e) => { const b = e.currentTarget; b.disabled = true; this.check().finally(() => { b.disabled = false; }); } }, 'Sprawdź połączenia'),
      h('button', { class: 'btn sm', title: 'Jedno krótkie zapytanie do AI (ok. 5 neuronów)', onclick: () => this.testAI() }, 'Test AI'),
      h('button', { class: 'btn sm', onclick: () => { navigator.clipboard.writeText(this.text()).then(() => toast('Skopiowano log (' + this.buf.length + ' linii).', 'ok'), () => toast('Nie udało się skopiować.', 'warn')); } }, 'Kopiuj'),
      h('button', { class: 'btn sm', onclick: () => { this.buf = []; this.draw(); } }, 'Wyczyść')), this.bar, this.out);
    this.svcHead = h('span', { class: 'fine svsum' }); this.svc = h('div', { class: 'svb' });
    const svc = h('div', { class: 'svc' }, h('div', { class: 'thead' }, h('b', {}, '▸ Usługi'), this.svcHead), h('div', { class: 'svl' }, h('span', { class: 'svm std' }, '✓'), ' standard (tak jak ma być)  ', h('span', { class: 'svm fb' }, '↺'), ' zastępczo (działa z zapasowego źródła)  ', h('span', { class: 'svm off' }, '✗'), ' brak  ', h('span', { class: 'svm man' }, '✋'), ' ręcznie (Ty lub agent)'), this.svc);
    const root = h('div', { class: 'tgrid' }, term, svc);
    if (!AI.st) AI.status().then(() => this.paint(), () => this.paint());
    setTimeout(() => this.draw(), 0); return root;
  },
  text() { return this.buf.map((e) => new Date(e.ts).toLocaleTimeString('pl-PL') + ' ' + e.tag.padEnd(7) + ' ' + this.SYM[e.st] + ' ' + e.msg + (e.n > 1 ? ' x' + e.n : '') + (e.ms != null ? ' (' + e.ms + ' ms)' : '')).join('\n'); },
  // ── sprawdzenie całej drogi ──
  async check() {
    const from = this.buf.length; this.quiet++; this.add('SYS', '── sprawdzam połączenia (' + APP.name + ' ' + APP.ver + ') ──', 'info');
    try {
      const step = async (tag, msg, fn) => { const q = this.begin(tag, msg); try { const r = await fn(q); if (r !== q) q.end(r === 'warn' ? 'warn' : true, typeof r === 'string' && r !== 'warn' ? r : ''); return r; } catch (e) { q.end(false, errText(e)); return null; } };
      await step('ZAPIS', 'baza lokalna (IndexedDB)', async () => { const l = await listProjects(); return l.length + ' ' + plu(l.length, 'projekt', 'projekty', 'projektów') + ', otwarty: ' + (P.cur ? P.cur.name : 'brak'); });
      const st = await step('WORKER', 'status integracji', async () => { const s = await AI.status(true); if (s.error) throw new Error(s.error); return 'Llama ' + (s.ai.llama ? '✓' : '✗') + ' · Claude ' + (s.ai.claude ? '✓' : 'brak klucza') + ' · Whisper ' + (s.ai.stt ? '✓' : '✗') + ' · FLUX ' + (s.img && s.img.flux ? '✓' : '✗'); });
      await step('LIMIT', 'dzienny limit AI', async (q) => { const r = await fetch('api/s/usage', { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); Flow.use = await r.json(); Flow.bar(); this.lastLim = null; this.limit(Flow.use); q.drop(); return q; });
      await step('DANE', 'brand, ideas, ig, ref (Drive i Instagram przez agenta)', async () => { await syncLoad(true); const miss = ['brand', 'ideas', 'ig', 'ref'].filter((k) => !SYNC[k]); if (miss.length) throw new Error('brak: ' + miss.join(', ') + ' (działa kopia wbudowana)'); return (SYNC.ideas.items || []).length + ' pomysłów, marka z ' + (SYNC.brand.updated || '?'); });
      await step('DANE', 'plan rolek (rolki.json)', async () => { await Publish.loadPlan(); const n = (Publish.topics || []).length; if (!n) throw new Error('brak tematów'); return n + ' tematów, ' + (Publish.plan || []).length + ' w planie'; });
      await step('WERSJA', 'czy na serwerze jest nowsza wersja', async () => { const r = await fetch('version.json?v=' + Date.now(), { cache: 'no-store' }); const j = await r.json(); return j.ver === APP.ver ? 'aktualna ' + APP.ver : 'serwer ma ' + j.ver + ', Ty ' + APP.ver + ' (odśwież stronę)'; });
      const c = DriveUp.cfg(); if (c) await step('DRIVE', 'skrypt Google (ping)', async () => { await DriveUp.ready(); return 'połączony'; });
      const note = []; if (st !== null && AI.st && AI.st.ai && !AI.st.ai.claude) note.push('AI na Llamie (brak klucza Claude: słabszy polski)'); if (!c) note.push('Drive niepołączony (⚙ Drive w Publikacji; wysyłka ręcznie)');
      if (note.length) this.warn('UWAGI', note.join('  ·  ') + '  →  szczegóły w tabeli Usługi');
      this.info('INFO', 'Metricool: publikacja idzie przez agenta po Twoim poleceniu, nic nie wychodzi z aplikacji samo');
    } finally { this.quiet--; }
    const mine = this.buf.slice(from), bad = mine.filter((e) => e.st === 'bad').length, warn = mine.filter((e) => e.st === 'warn').length, ok = mine.filter((e) => e.st === 'ok').length;
    this.add('SYS', 'wynik: ' + ok + ' ✓ · ' + bad + ' ✗ · ' + warn + ' !', bad ? 'bad' : warn ? 'warn' : 'ok', { imp: true }); this.draw();
    return { ok, bad, warn };
  },
  async testAI() { const q = this.begin('AI', 'test: jedno słowo od modelu'); try { const t = await AI.text('Odpowiedz jednym słowem po polsku.', 'Powiedz: gotowe', 12, 'claude-haiku-5-5'); q.end(true, '„' + t.slice(0, 24) + '”'); Flow.pullUsage(1500); } catch (e) { q.end(false, errText(e)); } },
};
(() => { // każde zapytanie sieciowe trafia do terminala (bez blob: i data:). Szybkie GET-y są scalane, długie (AI, Drive, zapisy) mają wiersz „w toku”.
  const f0 = window.fetch.bind(window); window.fetch = function (input, init) {
    let u = ''; try { u = typeof input === 'string' ? input : input instanceof URL ? input.href : (input && input.url) || ''; } catch (e) { u = ''; }
    if (!u || /^(blob|data):/.test(u)) return f0(input, init);
    const m = String((init && init.method) || (input && input.method) || 'GET').toUpperCase(), tag = Term.tagOf(u), label = Term.short(u), t0 = performance.now(), full = (() => { try { return new URL(u, location.href).href.replace(/[?#].*$/, ''); } catch (e) { return u; } })();
    const slow = m !== 'GET' || tag === 'AI' || tag === 'DRIVE', q = slow ? Term.begin(tag, m + ' ' + label) : null;
    return f0(input, init).then(async (r) => {
      const ms = Math.round(performance.now() - t0);
      if (r.ok) {
        if (q) { const len = +r.headers.get('content-length') || 0; q.end(true, 'HTTP ' + r.status + (len ? ' · ' + Term.kb(len) : '')); } else if (tag === 'LIMIT') { r.clone().json().then((j) => Term.limit(j), () => {}); } else if (!Term.quiet) Term.net(tag, label, ms);
        return r;
      }
      let body = ''; try { body = (await r.clone().text()).replace(/\s+/g, ' ').slice(0, 240); } catch (e) { body = ''; }
      const detail = m + ' ' + full + ' → HTTP ' + r.status + (body ? ': ' + body : '');
      if (q) q.end(false, 'HTTP ' + r.status, detail); else Term.add(tag, m + ' ' + label + '  HTTP ' + r.status, 'bad', { detail });
      return r;
    }, (e) => { const why = e && e.name === 'AbortError' ? 'przerwane' : 'brak połączenia: ' + ((e && e.message) || e), detail = m + ' ' + full + ' → ' + why; if (q) q.end(false, why, detail); else Term.add(tag, m + ' ' + label + '  ' + why, e && e.name === 'AbortError' ? 'warn' : 'bad', { detail }); throw e; });
  };
})();
