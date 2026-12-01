/* TERMINAL (v0.26): jedno miejsce, w którym widać każdy krok aplikacji i czy się udał.
   1. Każde zapytanie sieciowe (fetch) jest logowane automatycznie: etykieta (DANE, AI, DRIVE, LICZNIK, NET), adres skrócony, status HTTP, czas.
   2. Ważne kroki (tor rolki, zapis, błędy) dopisują się przez Term.add / Term.begin.
   3. Pasek „co z czym połączone”: przeglądarka › Worker › AI (Llama, Claude, Whisper, FLUX, licznik) · dane (brand, ideas, ig, ref, rolki) · wyjście (Drive, Metricool).
   4. „Sprawdź połączenia” przechodzi po całej drodze i podpisuje, co jest rozłączone i dlaczego. Log służy też do testów (Term.buf). */
const Term = {
  buf: [], seq: 0, out: null, bar: null, timer: 0, onlyBad: false, mark: 0,
  SYM: { run: '…', ok: '✓', bad: '✗', warn: '!', info: '·' },
  add(tag, msg, st) {
    const now = Date.now(), last = this.buf[this.buf.length - 1];
    if (last && last.tag === tag && last.msg === msg && last.st === (st || 'info') && st !== 'run' && now - last.ts < 10000) { last.n = (last.n || 1) + 1; last.ts = now; this.paint(); return last; }
    const e = { id: ++this.seq, ts: now, tag, msg: String(msg), st: st || 'info', ms: null, t0: performance.now(), n: 1 }; this.buf.push(e); if (this.buf.length > 500) this.buf.splice(0, 100); this.paint(); return e;
  },
  begin(tag, msg) { const e = this.add(tag, msg, 'run'); return { e, end: (ok, extra) => { e.ms = Math.round(performance.now() - e.t0); e.st = ok === 'warn' ? 'warn' : ok ? 'ok' : 'bad'; if (extra) e.msg += '  ' + extra; Term.paint(); return e; } }; },
  ok(tag, msg) { return this.add(tag, msg, 'ok'); }, bad(tag, msg) { return this.add(tag, msg, 'bad'); }, warn(tag, msg) { return this.add(tag, msg, 'warn'); }, info(tag, msg) { return this.add(tag, msg, 'info'); },
  kb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B'; },
  short(u) { try { const x = new URL(u, location.href); const p = x.pathname.replace(/^\/06\//, '/').replace(/^\//, ''); return (x.origin === location.origin ? '' : x.host + '/') + (p.length > 38 ? '…' + p.slice(-37) : p); } catch (e) { return String(u).slice(0, 40); } },
  tagOf(u) { const s = String(u); return /api\/s\/usage/.test(s) ? 'LICZNIK' : /api\/(n|s\/img)/.test(s) ? 'AI' : /api\/s\/(drive|gas|gput|link|doc)|script\.google\.com|googleapis\.com/.test(s) ? 'DRIVE' : /version\.json/.test(s) ? 'WERSJA' : /(brand|ideas|ig|ref|rolki|marka-biblioteka)\.json/.test(s) ? 'DANE' : /api\/s\/status/.test(s) ? 'WORKER' : 'NET'; },
  // ── widok ──
  paint() { if (this.timer) return; this.timer = setTimeout(() => { this.timer = 0; this.draw(); }, 90); },
  draw() {
    this.drawBar(); const o = this.out; if (!o || !o.isConnected) return; const stick = o.scrollTop + o.clientHeight >= o.scrollHeight - 24; o.innerHTML = '';
    const rows = this.buf.filter((e) => !this.onlyBad || e.st === 'bad' || e.st === 'warn').slice(-160);
    if (!rows.length) o.append(h('div', { class: 'tl info' }, h('span', { class: 'tm' }, this.onlyBad ? 'Brak błędów.' : 'Pusto. Kliknij „Sprawdź połączenia”.')));
    for (const e of rows) o.append(h('div', { class: 'tl ' + e.st }, h('span', { class: 'tt' }, new Date(e.ts).toLocaleTimeString('pl-PL')), h('span', { class: 'tg tg-' + e.tag }, e.tag), h('span', { class: 'tm' }, e.msg + (e.n > 1 ? '  ×' + e.n : '')), h('span', { class: 'ts' }, this.SYM[e.st] + (e.ms != null ? ' ' + (e.ms >= 1000 ? (e.ms / 1000).toFixed(1) + ' s' : e.ms + ' ms') : ''))));
    if (stick) o.scrollTop = o.scrollHeight;
  },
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
  drawBar() {
    const b = this.bar; if (!b || !b.isConnected) return; b.innerHTML = ''; const ns = this.nodes();
    ns.forEach(([g, list], gi) => { if (gi) b.append(h('span', { class: 'tsep' }, gi === 1 ? '›' : '·')); if (g) b.append(h('span', { class: 'tgrp' }, g)); list.forEach((x, i) => { if (!g && i) b.append(h('span', { class: 'tsep' }, '›')); b.append(h('span', { class: 'tn ' + x.s, title: x.tip }, h('i', {}), x.k)); }); });
  },
  ui() { // panel do wstawienia na stronie głównej
    this.bar = h('div', { class: 'tbar' }); this.out = h('div', { class: 'tout', role: 'log', 'aria-live': 'polite' });
    const only = h('label', { class: 'fine', style: { display: 'flex', gap: '4px', alignItems: 'center', cursor: 'pointer' } }, h('input', { type: 'checkbox', onchange: (e) => { this.onlyBad = e.target.checked; this.draw(); } }), 'tylko ✗ i !');
    const root = h('div', { class: 'term' }, h('div', { class: 'thead' }, h('b', {}, '▸ Terminal'), h('span', { class: 'fine', style: { flex: 1 } }, 'co się łączy, co się pobiera i czy się udało'), only,
      h('button', { class: 'btn sm pri', onclick: (e) => { e.currentTarget.disabled = true; this.check().finally(() => { e.currentTarget.disabled = false; }); } }, 'Sprawdź połączenia'),
      h('button', { class: 'btn sm', title: 'Jedno krótkie zapytanie do AI (ok. 5 neuronów)', onclick: () => this.testAI() }, 'Test AI'),
      h('button', { class: 'btn sm', onclick: () => { navigator.clipboard.writeText(this.text()).then(() => toast('Skopiowano log (' + this.buf.length + ' linii).', 'ok'), () => toast('Nie udało się skopiować.', 'warn')); } }, 'Kopiuj'),
      h('button', { class: 'btn sm', onclick: () => { this.buf = []; this.draw(); } }, 'Wyczyść')), this.bar, this.out);
    setTimeout(() => this.draw(), 0); return root;
  },
  text() { return this.buf.map((e) => new Date(e.ts).toLocaleTimeString('pl-PL') + ' ' + e.tag.padEnd(7) + ' ' + this.SYM[e.st] + ' ' + e.msg + (e.n > 1 ? ' x' + e.n : '') + (e.ms != null ? ' (' + e.ms + ' ms)' : '')).join('\n'); },
  // ── sprawdzenie całej drogi ──
  async check() {
    const from = this.buf.length; this.add('SYS', '── sprawdzam połączenia (' + APP.name + ' ' + APP.ver + ') ──', 'info');
    const step = async (tag, msg, fn) => { const q = this.begin(tag, msg); try { const r = await fn(); q.end(r === 'warn' ? 'warn' : true, typeof r === 'string' && r !== 'warn' ? r : ''); return r; } catch (e) { q.end(false, errText(e)); return null; } };
    await step('ZAPIS', 'baza lokalna (IndexedDB)', async () => { const l = await listProjects(); return l.length + ' ' + plu(l.length, 'projekt', 'projekty', 'projektów') + ', otwarty: ' + (P.cur ? P.cur.name : 'brak'); });
    const st = await step('WORKER', 'status integracji', async () => { const s = await AI.status(true); if (s.error) throw new Error(s.error); return 'Llama ' + (s.ai.llama ? '✓' : '✗') + ' · Claude ' + (s.ai.claude ? '✓' : 'brak klucza') + ' · Whisper ' + (s.ai.stt ? '✓' : '✗') + ' · FLUX ' + (s.img && s.img.flux ? '✓' : '✗'); });
    if (st !== null && AI.st && AI.st.ai && !AI.st.ai.claude) this.warn('AI', 'bez klucza Claude teksty pisze Llama (słabsza w polskim): w razie potrzeby wklej klucz Anthropic w czacie, ustawię go jako sekret');
    await step('LICZNIK', 'dzienny limit AI', async () => { const r = await fetch('api/s/usage', { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); Flow.use = await r.json(); Flow.bar(); return Math.round(Flow.use.pct) + '% (' + Flow.use.used + ' z ' + Flow.use.limit + ' neuronów)'; });
    await step('DANE', 'brand, ideas, ig, ref (Drive i Instagram przez agenta)', async () => { await syncLoad(true); const miss = ['brand', 'ideas', 'ig', 'ref'].filter((k) => !SYNC[k]); if (miss.length) throw new Error('brak: ' + miss.join(', ') + ' (działa kopia wbudowana)'); return (SYNC.ideas.items || []).length + ' pomysłów, marka z ' + (SYNC.brand.updated || '?'); });
    await step('DANE', 'plan rolek (rolki.json)', async () => { await Publish.loadPlan(); const n = (Publish.topics || []).length; if (!n) throw new Error('brak tematów'); return n + ' tematów, ' + (Publish.plan || []).length + ' w planie'; });
    await step('WERSJA', 'czy na serwerze jest nowsza wersja', async () => { const r = await fetch('version.json?v=' + Date.now(), { cache: 'no-store' }); const j = await r.json(); return j.ver === APP.ver ? 'aktualna ' + APP.ver : 'serwer ma ' + j.ver + ', Ty ' + APP.ver + ' (odśwież stronę)'; });
    const c = DriveUp.cfg(); if (c) await step('DRIVE', 'skrypt Google (ping)', async () => { await DriveUp.ready(); return 'połączony'; }); else this.warn('DRIVE', 'rozłączone: nie wklejono skryptu Google (⚙ Drive w Publikacji). Pobieranie z Drive przez link działa, wysyłka rolek nie');
    this.warn('METRICOOL', 'rozłączone z aplikacji: publikacją zajmuje się agent po poleceniu (nic nie idzie bez Twojego zatwierdzenia)');
    const mine = this.buf.slice(from), bad = mine.filter((e) => e.st === 'bad').length, warn = mine.filter((e) => e.st === 'warn').length, ok = mine.filter((e) => e.st === 'ok').length;
    this.add('SYS', 'wynik: ' + ok + ' ✓ · ' + bad + ' ✗ · ' + warn + ' !', bad ? 'bad' : warn ? 'warn' : 'ok'); this.draw();
    return { ok, bad, warn };
  },
  async testAI() { const q = this.begin('AI', 'test: jedno słowo od modelu'); try { const t = await AI.text('Odpowiedz jednym słowem po polsku.', 'Powiedz: gotowe', 12, 'claude-haiku-5-5'); q.end(true, '„' + t.slice(0, 24) + '”'); Flow.pullUsage(1500); } catch (e) { q.end(false, errText(e)); } },
};
(() => { // każde zapytanie sieciowe trafia do terminala (bez blob: i data:)
  const f0 = window.fetch.bind(window); window.fetch = function (input, init) {
    let u = ''; try { u = typeof input === 'string' ? input : input instanceof URL ? input.href : (input && input.url) || ''; } catch (e) { u = ''; }
    if (!u || /^(blob|data):/.test(u)) return f0(input, init);
    const m = String((init && init.method) || (input && input.method) || 'GET').toUpperCase(), tag = Term.tagOf(u), q = Term.begin(tag, m + ' ' + Term.short(u));
    return f0(input, init).then((r) => { const len = +r.headers.get('content-length') || 0; q.end(r.ok, 'HTTP ' + r.status + (len ? ' · ' + Term.kb(len) : '')); return r; }, (e) => { q.end(false, e && e.name === 'AbortError' ? 'przerwane' : 'brak połączenia: ' + ((e && e.message) || e)); throw e; });
  };
})();
