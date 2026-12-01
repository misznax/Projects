/* TOR ROLKI (v0.25): jedna droga Pomysł → Tekst (weryfikacja) → Wideo → Publikacja.
   Pasek kroków nad zakładkami pokazuje, gdzie jesteś; ze wszystkich miejsc „Nowa rolka” prowadzi tu, nie do pustego projektu.
   Po zatwierdzeniu tekstu rolka buduje się sama (sceny z kart, lektor w Audio), a Publikacja dostaje komplet: tytuł, opis ze źródłem, hashtagi, miniaturę z hooka.
   Pasek pokazuje też zużycie dziennego limitu AI (neurony Workers AI) i ostrzega przy 90%. */
const Flow = {
  drafts: {}, rev: null, busy: false, use: null,
  t(sec) { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); },
  wc(s) { return (String(s || '').match(/\S+/g) || []).length; },

  // ── Lista pomysłów: tematy z rolki.json (z numerami R00x) + pomysły z ideas.json (z gotowym tekstem) w jednej liście ──
  fmt(t) { const n = String(t.num || ''), f = String(t.format || ''); return /^K/.test(n) || (/karuzel/i.test(f) && !/reel|rolk/i.test(f)) ? 'karuzela' : /^P/.test(n) ? 'post' : 'rolka'; },
  norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, ' ').trim(); },
  merge(sy) {
    const topics = (Publish.topics || []).filter((t) => !/^opublikowan/i.test(t.status || '')), used = new Set(), key = (t, i) => { const m = NUM_RE.exec(t.num || ''); return m ? 'RKP'.indexOf(m[1]) * 1e6 + (+m[2]) : 3e6 + i; };
    const find = (it) => topics.find((t) => t.id.toLowerCase() === String(it.id).toLowerCase()) || topics.find((t) => { const a = this.norm(it.title), b = this.norm(t.title); return a && b && (b.startsWith(a) || a.startsWith(b)); });
    const ideas = sy.map((it) => { const t = find(it); if (t) used.add(t.id); const has = it.cards && it.cards.length; return Object.assign({}, it, t ? { num: t.num || '', topicId: t.id, prio: t.prio || 3, fmt: this.fmt(t), held: t.status === 'wstrzymane' } : { fmt: has ? 'rolka' : 'karuzela', prio: 3 }); });
    const bank = topics.filter((t) => !used.has(t.id)).map((t, i) => ({ id: t.id, type: 'temat', bank: true, topicId: t.id, num: t.num || '', title: t.title, hook: t.hook || '', status: t.status || 'pomysł', prio: t.prio || 3, fmt: this.fmt(t), note: t.note || '', held: t.status === 'wstrzymane', _k: key(t, i) }));
    const rest = [...ideas.filter((x) => !(x.cards && x.cards.length)), ...bank].sort((a, b) => (a.prio - b.prio) || ((a._k || 9e6) - (b._k || 9e6)));
    return [...ideas.filter((x) => x.cards && x.cards.length), ...rest];
  },

  // ── Szkic tekstu rolki (edytowalny; przeżywa zmianę zakładki) ──
  draft(it) {
    if (this.drafts[it.id]) return this.drafts[it.id];
    const fl = P.cur && P.cur.flow && P.cur.flow.idea === it.id ? P.cur.flow.text : null; if (fl) return (this.drafts[it.id] = Object.assign({ ai: false, todo: [] }, jclone(fl)));
    const sp = it.spoken || [], cards = it.cards || [], last = cards.length ? cards[cards.length - 1].t : 0, has = cards.length || sp.length;
    return (this.drafts[it.id] = { hook: it.hook || '', spoken: sp.join('\n'), cards: cards.map((c) => this.t(c.t) + '  ' + c.text).join('\n'), dur: it.dur || (last ? last + 4 : 30), caption: it.caption || (has ? Ideas.caption(it) : ''), hashtags: (it.hashtags || []).map((x) => '#' + String(x).replace(/^#/, '')).join(' '), src: it.src || '', note: it.note || '', ai: false, todo: [] });
  },
  parse(d) {
    const x = { hook: String(d.hook || '').trim(), spoken: String(d.spoken || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean), cards: [], dur: clamp(+d.dur || 30, 8, 90), caption: String(d.caption || '').trim(), hashtags: String(d.hashtags || '').split(/[\s,]+/).map((s) => s.replace(/^#/, '')).filter(Boolean), src: String(d.src || '').trim(), note: String(d.note || '').trim(), problems: [] }, bad = [], add = (lv, text) => x.problems.push({ lv, text });
    for (const ln of String(d.cards || '').split(/\r?\n/)) { const s = ln.trim(); if (!s) continue; const m = s.match(/^(\d{1,2}):(\d{2})(?:[.,]\d+)?\s+(.+)$/); if (m) x.cards.push({ t: +m[1] * 60 + +m[2], text: m[3].trim() }); else bad.push(s); }
    x.cards.sort((a, b) => a.t - b.t); const hw = this.wc(x.hook), sw = this.wc(x.spoken.join(' ')), all = [x.hook, ...x.spoken, ...x.cards.map((c) => c.text)].join(' ');
    x.stats = { hw, sw, cards: x.cards.length, sec: Math.round(sw / 2.6) };
    if (!x.hook) add('bad', 'Brak hooka (pierwsze zdanie rolki). Wpisz go albo użyj „✨ Napisz tekst z AI”.'); else if (hw > 10) add('warn', 'Hook ma ' + hw + ' słów. Zalecane do 9, bo pierwsze 2 sekundy decydują o oglądaniu.');
    if (!x.spoken.length && !x.cards.length) add('bad', 'Brak tekstu: wpisz mówione zdania i karty na ekran albo użyj „✨ Napisz tekst z AI”.');
    else { if (!x.spoken.length) add('warn', 'Brak tekstu dla lektora: rolka będzie bez głosu (same karty).'); if (!x.cards.length) add('warn', 'Brak kart tekstu na ekranie: ułożę je z mówionych zdań (przycisk „↻ Ułóż karty z mówionego” pokaże je wcześniej).'); }
    if (bad.length) add('warn', 'Linia bez czasu w „Tekst na ekranie” (format 0:03  TEKST), pomijam: „' + bad[0].slice(0, 40) + '”' + (bad.length > 1 ? ' i ' + (bad.length - 1) + ' kolejne.' : '.'));
    if (x.cards.length && x.cards[0].t > 2) add('warn', 'Pierwsza karta zaczyna się od ' + this.t(x.cards[0].t) + ', a powinna od 0:00.');
    if (x.cards.length && x.cards[x.cards.length - 1].t >= x.dur - 1) add('warn', 'Ostatnia karta zaczyna się na końcu rolki: zwiększ czas rolki albo przesuń kartę.');
    if (x.dur > 0 && sw / x.dur > 2.9) add('warn', 'Lektor nie zdąży: ' + sw + ' słów na ' + x.dur + ' s (maks. ok. ' + Math.round(x.dur * 2.8) + '). Skróć tekst albo wydłuż rolkę.');
    if (/\d/.test(all) && !x.src) add('warn', 'W tekście są liczby, a pole „Źródło” jest puste. Dodaj źródło albo usuń liczby (wiarygodność E-E-A-T).');
    if (!x.caption) add('warn', 'Brak opisu posta: trafi do Publikacji pusty.');
    for (const s of d.todo || []) add('warn', 'AI prosi o sprawdzenie: ' + s);
    for (const p of Writer.check(x)) add(p.lv, p.text);
    return x;
  },
  autoCards(x) { // karty z mówionych zdań: hook, kilka skrótów, CTA
    const L = x.spoken.filter((l) => l !== x.hook), n = clamp(L.length + 1, 3, 6), step = x.dur / (n + 1), cards = [{ t: 0, text: x.hook || L[0] || 'Rolka' }];
    for (let i = 1; i < n; i++) cards.push({ t: Math.round(i * step), text: String(L[i - 1] || '').split(/\s+/).slice(0, 7).join(' ').replace(/[.,;:]+$/, '') });
    cards.push({ t: Math.round(n * step), text: 'Obserwuj po więcej' }); return cards.filter((c) => c.text);
  },
  caption(x) { let c = x.caption; if (x.src && !/[zź]r[oó]d[łl]/i.test(c)) c = (c ? c + '\n\n' : '') + 'Źródło: ' + x.src; return c; },

  // ── Wejścia do toru ──
  async start() { await saveNow(); this.rev = null; S.go('ideas', true); toast('Wybierz pomysł i kliknij „▶ Zrób rolkę”: sprawdzisz tekst, a rolka zbuduje się sama.', 'info', 7000); },
  open(it) { this.rev = it.id; Ideas.selId = it.id; this.draft(it); S.go('ideas', true); },
  back() { this.rev = null; Ideas.render(); this.bar(); },
  openText() { // z paska / Wideo: wróć do tekstu rolki tego projektu
    const fl = P.cur && P.cur.flow; if (!fl) { this.start(); return; }
    let it = Ideas.list().find((x) => x.id === fl.idea);
    if (!it) { it = { id: fl.idea, type: 'temat', title: stripNum(P.cur.name), topicId: fl.topic || '', status: 'z toru', local: true, fmt: 'rolka' }; (P.cur.ideasLocal = P.cur.ideasLocal || []).push({ id: it.id, type: 'temat', title: it.title, topicId: it.topicId, status: 'z toru' }); }
    this.open(it);
  },
  async blank() { await startReel('Rolka bez tematu ' + new Date().toLocaleDateString('pl-PL'), null, 'R'); S.go('video', true); },
  newFromBrief() { // przycisk „✨ Asystent”: pomysł własnymi słowami → szkic tekstu od AI → weryfikacja
    const brief = h('textarea', { rows: 4, placeholder: 'np. „3 błędy w przysiadzie, które niszczą kolana. Pokazuję poprawną technikę.”' }), dur = h('select', {}, [20, 30, 45, 60].map((v) => h('option', { value: v, selected: v === 30 }, v + ' s'))), kind = h('select', {}, h('option', { value: 'rolka' }, 'Rolka'), h('option', { value: 'karuzela' }, 'Karuzela'));
    modal('✨ Własny pomysł → tekst od AI', h('div', {}, h('div', { class: 'fld' }, h('label', {}, 'Pomysł / temat (1 do 3 zdań)'), brief), h('div', { class: 'row' }, h('div', { class: 'fld' }, h('label', {}, 'Format'), kind), h('div', { class: 'fld' }, h('label', {}, 'Długość rolki'), dur)), h('div', { class: 'hint', html: rich('AI napisze szkic (hook, lektor, karty, opis), a Ty go sprawdzisz i poprawisz, zanim powstanie rolka. (AI nie zna źródeł: liczby i badania dopisz sam.)') })),
      [{ t: 'Napisz szkic', cls: 'pri', fn: () => { const b = brief.value.trim(); if (!b) { toast('Wpisz pomysł.', 'warn'); return false; } const it = { id: uid('i'), type: 'temat', title: b.split(/[.!?\n]/)[0].slice(0, 70) || b.slice(0, 70), summary: b, status: 'szkic', dur: +dur.value, fmt: kind.value }; (P.cur.ideasLocal = P.cur.ideasLocal || []).push(it); touch(); const it2 = Object.assign({ local: true }, it); if (kind.value === 'karuzela') { Ideas.selId = it.id; S.go('ideas', true); Ideas.aiExpand(it2); } else { delete this.drafts[it.id]; this.draft(it2).dur = +dur.value; this.open(it2); setTimeout(() => this.aiDraft(it2), 60); } } }, { t: 'Anuluj' }]);
  },

  // ── AI: szkic tekstu rolki ──
  async aiDraft(it) {
    if (this.busy) return; const d = this.draft(it), dur = clamp(+d.dur || 30, 15, 60); this.busy = true; const pr = progressModal('Piszę rolkę (AI): plan, skrypt, kontrola'), run = Term.begin('TEKST', 'rolka „' + it.title.slice(0, 32) + '” na ' + dur + ' s'); pr.set(0.06, 'zbieram dane tematu i źródła');
    try {
      const r = await Writer.write(it, d, { dur, hint: d.hint, step: (p, txt) => { pr.set(p, txt); Term.info('TEKST', txt); } });
      if (r.spoken.length < 2) throw new Error('Model zwrócił za mało tekstu. Spróbuj jeszcze raz albo włącz Claude (klucz w Workerze).');
      d.hook = r.hook; d.hooks = r.hooks; d.kat = r.kat; d.spoken = r.spoken.join('\n'); d.cards = r.cards.map((c) => this.t(c.t) + '  ' + c.text).join('\n'); d.caption = r.caption; d.hashtags = r.hashtags.map((s) => '#' + s).join(' ');
      d.todo = r.todo; d.fixes = r.fixes; d.err = ''; d.dur = dur; d.ai = true; if (!d.src && r.src) d.src = r.src; if (!d.note && r.note) d.note = r.note;
      const w = Writer.wc(d.spoken), warn = r.short.length ? 'uwaga: ' + r.short.join('; ') : '';
      run.end(warn ? 'warn' : true, w + ' słów · ' + r.spoken.length + ' zdań · ' + r.cards.length + ' kart' + (r.fixes.length ? ' · poprawki: ' + r.fixes.join(', ') : '') + (warn ? ' · ' + warn : ''));
      pr.close(); toast(r.short.length ? 'Szkic gotowy, ale krótszy niż zakładałem (' + r.short[0] + '). Dopisz brakujące beaty albo kliknij ponownie z wskazówkami.' : 'Szkic gotowy. Przeczytaj go uważnie, wybierz hook i popraw, zanim zatwierdzisz.', r.short.length ? 'warn' : 'ok', 7000);
    } catch (e) { d.err = errText(e); run.end(false, d.err); pr.close(); toast('AI nie napisało tekstu: ' + d.err, 'bad', 9000); } finally { this.busy = false; this.pullUsage(2500); if (this.rev === it.id) Ideas.render(); }
  },
  pickHook(it, k) { // podmiana hooka: pierwsze zdanie lektora i pierwsza karta
    const d = this.draft(it), old = d.hook, sp = String(d.spoken || '').split(/\r?\n/); if (sp.length && (!sp[0].trim() || sp[0].trim() === old.trim())) sp[0] = k.t; else sp.unshift(k.t);
    d.spoken = sp.join('\n'); d.hook = k.t; const cs = String(d.cards || '').split(/\r?\n/); if (cs.length && /^\d{1,2}:\d{2}/.test(cs[0])) cs[0] = cs[0].replace(/^(\d{1,2}:\d{2}(?:[.,]\d+)?)\s+.*$/, '$1  ' + (k.s || k.t)); d.cards = cs.join('\n');
    Term.ok('TEKST', 'hook: ' + k.t.slice(0, 40) + (k.f ? ' (' + k.f + ')' : '')); Ideas.render();
  },
  async fromDoc(it) { // tekst z dokumentu „Rolki” (Agent John)
    const d = this.draft(it), ta = h('textarea', { rows: 9, placeholder: 'Wklej treść dokumentu „Rolki” (Google Docs: Ctrl+A, Ctrl+C)…', style: { width: '100%' } }), link = h('input', { type: 'text', placeholder: 'albo link do dokumentu udostępnionego linkiem', style: { flex: 1, minWidth: 0 } }), sel = h('select', { style: { marginTop: '6px' } });
    const fill = () => { sel.innerHTML = ''; const f = Rolka.parse(ta.value); f.forEach((rk, i) => sel.append(h('option', { value: i }, 'ROLKA #' + rk.n + ' · ' + rk.title + ' (' + rk.cards.length + ' kart, ' + rk.spoken.length + ' linii lektora)'))); sel._f = f; sel.style.display = f.length > 1 ? '' : 'none'; };
    ta.addEventListener('input', debounce(fill, 250));
    modal('📥 Tekst z dokumentu Agent John', h('div', {}, ta, h('div', { class: 'row', style: { marginTop: '6px' } }, link, h('button', { class: 'btn', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { ta.value = await Rolka.fetchDoc(link.value); fill(); } catch (x) { toast(errText(x), 'bad', 9000); } b.disabled = false; } }, 'Pobierz z linku')), sel),
      [{ t: 'Wczytaj do weryfikacji', cls: 'pri', fn: () => { const f = sel._f || Rolka.parse(ta.value), rk = f[+sel.value || 0]; if (!rk) { toast('Nie znalazłem w tekście rolki (szukam „ROLKA #1”, „MÓWIONE” albo linii z czasem).', 'warn', 7000); return false; } d.hook = rk.hook || d.hook; d.spoken = rk.spoken.join('\n'); d.cards = rk.cards.map((c) => this.t(c.t) + '  ' + c.text).join('\n'); d.dur = rk.total || (rk.cards.length ? rk.cards[rk.cards.length - 1].t + 4 : d.dur); if (rk.caption) d.caption = rk.caption; if (rk.caution) d.note = rk.caution; d.todo = []; Ideas.render(); } }, { t: 'Anuluj' }]);
  },

  // ── Zatwierdzenie tekstu → projekt, rolka, komplet do publikacji ──
  async approve(it) {
    if (this.busy) return; const d = this.draft(it); let x = this.parse(d); if (x.problems.some((p) => p.lv === 'bad')) { toast('Najpierw popraw czerwone uwagi.', 'warn'); return; }
    this.busy = true; let pr;
    try {
      await saveNow(); await Publish.loadPlan(); const topic = it.topicId ? (Publish.topics || []).find((t) => t.id === it.topicId) || null : null; let opened = false;
      if (topic && !(P.cur.flow && P.cur.flow.idea === it.id)) { const list = await listProjects(), inf = await projInfos(list), ex = list.find((p) => inf[p.id].planId === topic.id && p.id !== P.cur.id && !inf[p.id].empty); if (ex) { await openProject(ex.id); opened = true; } }
      const old = P.cur.flow && P.cur.flow.idea === it.id ? (P.cur.reels || []).find((r) => r.id === P.cur.flow.reelId) : null;
      if (old && !await askYes('Rolka „' + old.name + '” z tego pomysłu już jest w projekcie. Zastąpić ją nową z zatwierdzonego tekstu? Ręczne zmiany w Wideo przepadną.', 'Zastąp', 'bad')) return;
      pr = progressModal('Buduję rolkę z zatwierdzonego tekstu'); pr.set(0.2, 'projekt i numer');
      if (old) { P.cur.reels = P.cur.reels.filter((r) => r !== old); if (P.cur.curReel === old.id) P.cur.curReel = (P.cur.reels[0] || {}).id || null; } else if (!opened) await startReel(it.title, topic, 'R', true);
      pr.set(0.5, 'sceny z kart tekstu'); if (!x.cards.length) { d.cards = this.autoCards(x).map((c) => this.t(c.t) + '  ' + c.text).join('\n'); x = this.parse(d); }
      const dur = Math.max(x.dur, x.cards[x.cards.length - 1].t + 3), scenes = Ideas.cardsToScenes({ title: it.title, cards: x.cards, spoken: x.spoken, dur, tag: it.tag }, dur);
      const r = await Video.fromPlan({ concept: it.title, hook: x.hook, caption: this.caption(x), hashtags: x.hashtags.length ? x.hashtags : undefined, scenes }, { style: 'dynamic' });
      pr.set(0.85, 'komplet do Publikacji'); const pb = P.cur.publish; pb.title = it.title; pb.coverSpec = Cover.fromHook(x.hook, it.title); pb.cover = null; r.meta = Object.assign(r.meta || {}, { source: 'Tor rolki', hook: x.hook });
      d.dur = dur; P.cur.flow = { idea: it.id, topic: topic ? topic.id : '', num: pb.num || '', reelId: r.id, text: jclone(d), ts: Date.now() };
      touch(); await saveNow(); pr.close(); pr = null; this.rev = null; S.go('video', true);
      toast((pb.num ? pb.num + ' · ' : '') + 'rolka zbudowana: ' + scenes.length + ' ' + plu(scenes.length, 'scena', 'sceny', 'scen') + ', lektor w Audio, opis ze źródłem i miniatura w Publikacji. Dopracuj w Wideo, potem „Dalej → Publikacja”.', 'ok', 11000);
    } catch (e) { console.error(e); if (pr) pr.close(); toast('Nie udało się zbudować rolki: ' + errText(e), 'bad', 10000); } finally { this.busy = false; this.bar(); }
  },

  // ── Widok „2/4 Weryfikacja tekstu” (w prawym panelu zakładki Pomysły) ──
  reviewView(M, it) {
    const self = this, d = this.draft(it), fl = P.cur.flow && P.cur.flow.idea === it.id, empty = !d.spoken.trim() && !d.cards.trim();
    const field = (label, el, hint) => h('div', { class: 'fld' }, h('label', {}, label), el, hint ? h('div', { class: 'fine' }, hint) : null);
    const inp = (k, o) => { const e = h('input', Object.assign({ type: 'text' }, o || {})); e.value = d[k] || ''; e.addEventListener('input', () => { d[k] = e.value; upd(); }); return e; };
    const area = (k, rows, ph) => { const e = h('textarea', { rows, placeholder: ph || '', style: { width: '100%' } }); e.value = d[k] || ''; e.addEventListener('input', () => { d[k] = e.value; upd(); }); return e; };
    const stat = h('div', { class: 'hint', style: { margin: '6px 0' } }), probs = h('div', {}), strip = h('div', { class: 'strip' });
    const ok = h('button', { class: 'btn pri', style: { padding: '12px 20px', fontSize: '15px' }, onclick: () => self.approve(it) }, fl ? '↻ Zatwierdzam tekst: zbuduj rolkę od nowa' : '✓ Zatwierdzam tekst: zbuduj rolkę');
    const paint = () => {
      let x; try { x = self.parse(d); } catch (e) { stat.textContent = 'Błąd: ' + errText(e); return; }
      stat.textContent = 'Mówione: ' + x.stats.sw + ' słów (ok. ' + x.stats.sec + ' s lektora) · kart na ekranie: ' + x.stats.cards + ' · hook: ' + x.stats.hw + ' słów · czas rolki: ' + x.dur + ' s';
      probs.innerHTML = ''; for (const p of x.problems) probs.append(h('div', { class: 'warnrow ' + p.lv }, (p.lv === 'bad' ? '✕ ' : '⚠ ') + p.text));
      ok.disabled = x.problems.some((p) => p.lv === 'bad'); strip.innerHTML = '';
      try { const cards = x.cards.length ? x.cards : x.hook || x.spoken.length ? self.autoCards(x) : []; if (cards.length) Ideas.cardsToScenes({ title: it.title, cards, spoken: x.spoken, dur: x.dur, tag: it.tag }, x.dur).forEach((c, i) => { const sc = makeScene(c.kind, Object.assign({}, c, { total: 0, idx: null, num: c.num != null ? c.num : i }), 'story', i + (hash32(it.id) % 3)); strip.append(h('div', { class: 'card sm' }, thumb(sc, 0, 120), h('div', { class: 'cap' }, h('span', {}, (i + 1) + '. ' + self.t(cards[i].t))))); }); } catch (e) { console.warn(e); }
    }, upd = debounce(paint, 250);
    M.append(h('div', { class: 'row', style: { alignItems: 'center' } }, h('div', { style: { flex: 1 } }, h('div', { class: 'fine' }, '2 z 4 · Weryfikacja tekstu'), h('h3', { style: { margin: '2px 0 0' } }, (it.num ? it.num + ' · ' : '') + it.title)), h('button', { class: 'btn fix', onclick: () => self.back() }, '← Lista pomysłów')));
    for (const c of Ideas.checks(it)) M.append(h('div', { class: 'warnrow ' + c.lv }, '⚠ ' + c.text + ' ', c.url ? h('a', { href: c.url, target: '_blank', rel: 'noopener' }, 'zobacz') : null));
    if (!(it.src || d.src)) M.append(h('div', { class: 'hint', style: { margin: '6px 0' }, html: rich('Ten pomysł nie ma źródła. AI napisze strukturę i mechanizm, a (liczby i badania) wpisz sam z dokumentu źródłowego.') }));
    M.append(h('div', { class: 'row', style: { margin: '10px 0 4px', flexWrap: 'wrap' } }, h('button', { class: 'btn' + (empty ? ' pri' : ''), onclick: () => self.aiDraft(it) }, empty ? '✨ Napisz tekst z AI' : '✨ Przepisz tekst z AI'), h('button', { class: 'btn', onclick: () => self.fromDoc(it) }, '📥 Z dokumentu Agent John'), h('button', { class: 'btn', title: 'Układa karty tekstu na ekranie z mówionych zdań (bez AI)', onclick: () => { const x = self.parse(d); d.cards = self.autoCards(x).map((c) => self.t(c.t) + '  ' + c.text).join('\n'); Ideas.render(); } }, '↻ Ułóż karty z mówionego')),
      h('div', { class: 'fine' }, 'Szkic od AI to 2 do 3 zapytań: ok. 500 do 900 neuronów (5 do 9% dziennego limitu 10 000). Bez klucza Claude pisze Llama: słabsza po polsku, sprawdź każde zdanie. AI zna tylko fakty z tego pomysłu, nie szuka źródeł.'));
    if (d.err) M.append(h('div', { class: 'warnrow bad' }, 'Ostatnia próba AI nie wyszła: ' + d.err + '. Kliknij „Napisz tekst z AI” jeszcze raz. Jeśli się powtarza: Start → Terminal → „Kopiuj” i wklej mi log.'));
    M.append(field('Wskazówki dla AI (opcjonalnie)', inp('hint', { placeholder: 'np. zacznij od mitu o rozciąganiu; ton: żartobliwy; dodaj scenę z siłowni' }), 'Mają pierwszeństwo przed pomysłami AI, ale nie zwalniają z zasad marki.'));
    if (d.hooks && d.hooks.length > 1) M.append(h('div', { class: 'fld' }, h('label', {}, 'Warianty hooka (kliknij, żeby podmienić)'), h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '6px' } }, ...d.hooks.map((k) => h('button', { class: 'btn' + (k.t === d.hook ? ' pri' : ''), title: (k.f ? 'Formuła: ' + k.f + '. ' : '') + 'Karta na ekran: ' + k.s, onclick: () => self.pickHook(it, k) }, k.t + (k.f ? '  ·  ' + k.f : ''))))));
    if (d.fixes && d.fixes.length) M.append(h('div', { class: 'fine' }, 'Poprawione automatycznie wg zasad marki: ' + d.fixes.join(', ')));
    if (d.todo && d.todo.length) for (const s of d.todo) M.append(h('div', { class: 'warnrow' }, '⚠ AI prosi o sprawdzenie: ' + s));
    M.append(field('Hook (pierwsze zdanie rolki)', inp('hook', { placeholder: 'max 9 słów' })), field('Mówione (lektor): jedno zdanie w linii', area('spoken', 7, 'Minuta decyduje, czy rozciąganie kradnie ci siłę.\nDo sześćdziesięciu sekund…'), 'Trafia do Audio (prompter) i do scen jako tekst lektora.'),
      field('Tekst na ekranie: czas i tekst, jedna karta w linii', area('cards', 7, '0:00  MINUTA DECYDUJE\n0:04  DO 60 s: SPADEK 1-2%\n0:26  Obserwuj po więcej'), 'Format 0:03  TEKST. Pierwsza karta = okładka rolki, ostatnia = wezwanie do obserwacji; liczby z % dostają dużą kartę.'),
      h('div', { class: 'row' }, field('Czas rolki (s)', inp('dur', { type: 'number', min: 8, max: 90 })), field('Źródło (trafi do opisu)', inp('src', { placeholder: 'Autor Rok, PMID / DOI' }))),
      field('Opis posta', area('caption', 5, 'Pierwsza linia = hook. Źródło dopisze się samo, jeśli je podasz.')), h('div', { class: 'row' }, field('Hashtagi', inp('hashtags', { placeholder: '#trening #regeneracja' })), field('Zastrzeżenie (tylko dla Ciebie)', inp('note'))),
      h('div', { class: 'ph', style: { marginTop: '10px' } }, 'Podgląd kart i uwagi'), stat, probs, strip, h('div', { style: { position: 'sticky', bottom: 0, background: 'var(--bg)', padding: '10px 0', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, ok, h('span', { class: 'fine' }, 'Po zatwierdzeniu powstaje projekt z numerem, rolka w Wideo, lektor w Audio i komplet w Publikacji.')));
    paint();
  },

  // ── Pasek kroków + komplet do publikacji + licznik AI ──
  kit() { const pb = P.cur.publish || {}; return [['Wideo', !!pb.video], ['Miniatura', !!pb.cover], ['Opis', !!String(pb.caption || '').trim()], ['Hashtagi', !!String(pb.hashtags || '').trim()], ['Źródło', /[zź]r[oó]d[łl]/i.test(pb.caption || '')]]; },
  bar() {
    const el = $('#flowbar'); if (!el || !P.cur) return; el.innerHTML = ''; const fl = P.cur.flow, pb = P.cur.publish || {}, tab = S.tab, cur = tab === 'publish' ? 4 : ['video', 'audio', 'creative'].includes(tab) ? 3 : tab === 'ideas' ? (this.rev ? 2 : 1) : 0, done = [!!fl, !!fl, !!pb.video, reelDone(P.cur)];
    [['Pomysł', () => this.start()], ['Tekst', () => this.openText()], ['Wideo', () => S.go('video')], ['Publikacja', () => S.go('publish')]].forEach(([n, fn], i) => { if (i) el.append(h('span', { class: 'fsep' }, '›')); el.append(h('button', { class: 'fstep' + (cur === i + 1 ? ' on' : done[i] ? ' done' : ''), onclick: fn, title: ['Wybierz pomysł z listy', 'Sprawdź i popraw tekst rolki', 'Montaż rolki', 'Opis, miniatura, wysyłka'][i] }, h('b', {}, done[i] && cur !== i + 1 ? '✓' : String(i + 1)), h('span', {}, ' ' + n))); });
    if (fl && (cur === 3 || cur === 4)) { el.append(h('span', { class: 'fsep' }, '|')); const k = this.kit(); k.forEach(([n, ok]) => el.append(h('span', { class: 'fchip' + (ok ? ' ok' : ''), title: ok ? n + ': gotowe' : n + ': jeszcze nie' }, (ok ? '✓ ' : '○ ') + n))); }
    el.append(h('span', { style: { flex: 1 } }));
    if (cur === 3) el.append(h('button', { class: 'btn pri', style: { padding: '3px 12px' }, onclick: () => S.go('publish') }, 'Dalej → Publikacja'));
    const u = this.use; if (u && !u.code) el.append(h('button', { class: 'fai ' + (u.pct >= 90 ? 'bad' : u.pct >= 70 ? 'warn' : ''), title: 'Dzienny limit AI (neurony Workers AI): kliknij po szczegóły', onclick: () => this.usageDialog() }, 'AI ' + Math.round(u.pct) + '%'));
  },
  pullUsage(delay) {
    clearTimeout(this._ut); this._ut = setTimeout(async () => { try { const r = await fetch('api/s/usage', { cache: 'no-store' }); if (r.ok) { this.use = await r.json(); this.bar(); this.warn(); } } catch (e) { /* licznik jest dodatkiem */ } }, delay || 0);
  },
  warn() { // jedno ostrzeżenie dziennie przy 90% i jedno przy 100%
    const u = this.use; if (!u || u.code || u.pct < 90) return; const k = u.day + (u.pct >= 100 ? ':100' : ':90'); let seen = ''; try { seen = localStorage.getItem('css-aiwarn') || ''; } catch (e) { /* brak pamięci */ } if (seen.includes(k)) return;
    try { localStorage.setItem('css-aiwarn', (seen + ' ' + k).trim().slice(-120)); } catch (e) { /* brak pamięci */ } this.usageDialog(true);
  },
  usageDialog(auto) {
    const u = this.use || { used: 0, limit: 10000, pct: 0 }, left = Math.max(0, u.limit - u.used), reset = u.resetAt ? new Date(u.resetAt).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : '01:00';
    modal(auto ? (u.pct >= 100 ? '⛔ Dzienny limit AI wyczerpany' : '⚠ Dzienny limit AI prawie wyczerpany') : 'Zużycie AI (neurony Workers AI)',
      h('div', {}, h('div', { style: { height: '10px', borderRadius: '6px', background: 'var(--p3)', overflow: 'hidden', margin: '4px 0 10px' } }, h('div', { style: { height: '100%', width: Math.min(100, u.pct) + '%', background: u.pct >= 90 ? 'var(--bad)' : u.pct >= 70 ? 'var(--warn)' : 'var(--ok)' } })),
        h('div', {}, 'Dziś zużyto ok. ' + u.used + ' z ' + u.limit + ' neuronów (' + u.pct + '%), zostało ok. ' + left + '. Reset dziś o ' + reset + ' (00:00 UTC).'),
        h('div', { class: 'hint', style: { margin: '6px 0 10px' } }, 'To szacunek z naszego Workera (obrazy FLUX, Whisper, Llama). Dokładna liczba jest w panelu Cloudflare.'),
        h('ol', { style: { paddingLeft: '20px', lineHeight: '1.7' } }, h('li', {}, 'Poczekaj do resetu: nic nie płacisz, limit wraca do 10 000.'), h('li', {}, 'Oszczędzaj: teksty pisz ręcznie (szkic AI to ok. 220 neuronów), obrazy FLUX (ok. 58 za obraz) generuj po resecie.'), h('li', {}, 'Wykup plan Workers Paid (od 5 USD/mies.): darmowe 10 000 dziennie zostaje, a nadwyżka kosztuje 0,011 USD za 1000 neuronów.')),
        h('div', { class: 'row', style: { marginTop: '8px', flexWrap: 'wrap' } }, h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: 'https://dash.cloudflare.com/?to=/:account/ai/workers-ai' }, 'Zużycie w Cloudflare'), h('a', { class: 'btn', target: '_blank', rel: 'noopener', href: 'https://dash.cloudflare.com/?to=/:account/billing' }, 'Plan i płatności'))), [{ t: 'Zamknij' }]);
  },
};
