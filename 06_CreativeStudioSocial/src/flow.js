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
  draft(it) { const d = this.draft0(it); if (!d.alt && !d.altN && !d.altGone) { const ev = Writer.EVID[it.topicId || it.id] || {}; if (ev.alt) d.alt = jclone(ev.alt); } return d; }, // gotowa alternatywa tematu (EVID.alt) jest od razu w polu obok tekstu głównego
  draft0(it) {
    if (this.drafts[it.id]) return this.drafts[it.id];
    const fl = P.cur && P.cur.flow && P.cur.flow.idea === it.id ? P.cur.flow.text : null; if (fl) return (this.drafts[it.id] = Object.assign({ ai: false, todo: [] }, jclone(fl)));
    const sp = it.spoken || [], cards = it.cards || [], last = cards.length ? cards[cards.length - 1].t : 0, has = cards.length || sp.length;
    return (this.drafts[it.id] = { hook: it.hook || '', spoken: sp.join('\n'), cards: cards.map((c) => this.t(c.t) + '  ' + c.text).join('\n'), dur: it.dur || (last ? last + 4 : 30), caption: it.caption || (has ? Ideas.caption(it) : ''), hashtags: (it.hashtags || []).map((x) => '#' + String(x).replace(/^#/, '')).join(' '), src: it.src || '', note: it.note || '', must: it.must || '', ai: false, todo: [] });
  },
  parse(d) {
    const x = { hook: String(d.hook || '').trim(), spoken: String(d.spoken || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean), cards: [], dur: clamp(+d.dur || 30, 8, 90), caption: String(d.caption || '').trim(), hashtags: String(d.hashtags || '').split(/[\s,]+/).map((s) => s.replace(/^#/, '')).filter(Boolean), src: String(d.src || '').trim(), note: String(d.note || '').trim(), must: String(d.must || '').trim(), problems: [] }, bad = [], add = (lv, text) => x.problems.push({ lv, text });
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
    if (/\d/.test(all) && !x.src) add('warn', 'W tekście są liczby, a pole „Źródła” jest puste. Dodaj źródła albo usuń liczby (wiarygodność E-E-A-T).');
    else if (/\d/.test(all) && Writer.srcN(x.src) < 3) add('warn', 'Tekst powołuje się na badania, a w źródłach jest ich tylko ' + Writer.srcN(x.src) + '. Zaznacz co najmniej 3 prace w ramce „Badania do tekstu”: wpiszą się do opisu skrótami po przecinku.');
    if (!x.caption) add('warn', 'Brak opisu posta: trafi do Publikacji pusty.');
    { const low = (all + ' ' + x.caption).toLowerCase(); for (const w of d.warn || []) if (!w.s || low.includes(String(w.s).toLowerCase())) add(w.lv || 'warn', w.text); } // ostrzeżenia z kontroli prawdy znikają, gdy zdanie zostało zmienione lub usunięte
    for (const p of Writer.check(x)) add(p.lv, p.text);
    return x;
  },
  autoCards(x) { // karty z mówionych zdań (v0.36): hook, do 4 linii z liczbą (albo równo rozłożone), wezwanie; każda do 6 słów, WIELKIMI LITERAMI, czas z miejsca linii w lektorze
    const sp = x.spoken.filter(Boolean), tot = Math.max(1, sp.reduce((a, l) => a + this.wc(l), 0)), span = Math.max(4, x.dur - 3); let cum = 0;
    const L = sp.map((l) => { const o = { l, t: Math.round(cum / tot * span) }; cum += this.wc(l); return o; });
    const cta = L.length > 2 && /^(wyślij|zapisz|obserwuj|skomentuj|napisz|udostępnij|oznacz)/i.test(L[L.length - 1].l) ? L[L.length - 1] : null, mid = L.filter((o, i) => i > 0 && o !== cta && o.l !== x.hook), want = Math.min(4, mid.length);
    const sc = (o) => (/%/.test(o.l) ? 2 : 0) + (/\d[,.]\d/.test(o.l) ? 1 : 0), pick = new Set(mid.filter((o) => /\d/.test(o.l)).map((o, i) => ({ o, i })).sort((a, b) => sc(b.o) - sc(a.o) || a.i - b.i).slice(0, want).map((z) => z.o)); for (let k = 0; pick.size < want && k < mid.length; k++) { const o = mid[Math.floor((k + 0.5) * mid.length / want) % mid.length]; if (o) pick.add(o); } for (const o of mid) { if (pick.size >= want) break; pick.add(o); }
    const cards = [{ t: 0, text: Writer.cardCut(x.hook || (L[0] && L[0].l) || 'Rolka') }]; let prev = 0;
    for (const o of mid.filter((o) => pick.has(o))) { const t = clamp(Math.max(o.t, prev + 3), 3, x.dur - 4), text = Writer.cardCut(o.l); if (text && t > prev) { cards.push({ t, text }); prev = t; } }
    const tc = clamp(Math.max(cta ? cta.t : span, prev + 3), prev + 1, x.dur - 3); cards.push({ t: tc, text: cta ? Writer.cardCut(cta.l) : 'OBSERWUJ PO WIĘCEJ' }); return cards.filter((c) => c.text);
  },
  shortCards(d) { // karty dłuższe niż 6 słów skracane automatycznie (nie blokują niczego); zwraca liczbę skróconych
    const x = this.parse(d), n = x.cards.filter((c) => this.wc(c.text) > 6).length; if (!n) return 0;
    d.cards = x.cards.map((c) => this.t(c.t) + '  ' + (this.wc(c.text) > 6 ? Writer.cardCut(c.text) : c.text)).join('\n'); return n;
  },
  layCards(it) { // duży przycisk „Ułóż karty z mówionego”
    const d = this.draft(it), x = this.parse(d); if (!x.spoken.length && !x.hook) { toast('Najpierw wpisz tekst mówiony.', 'warn'); return; }
    const c = this.autoCards(x); d.cards = c.map((k) => this.t(k.t) + '  ' + k.text).join('\n'); Term.ok('TEKST', 'ułożono ' + c.length + ' kart z mówionego (do 6 słów)');
    toast('Ułożone ' + c.length + ' ' + plu(c.length, 'karta', 'karty', 'kart') + ' (do 6 słów, wielkie litery, czasy z lektora). Popraw w polu „Tekst na ekranie” albo zatwierdź tekst.', 'ok', 6500); Ideas.render();
  },
  ALT_HINT: 'WERSJA ALTERNATYWNA, 60 s, ok. 150 słów mówionych, 9 do 11 zdań: rolka z wartością, nie samą ciekawostką. Mów do osoby 20 do 25 lat: potoczny, ale poprawny polski, obrazy zamiast żargonu (żargon środowiska wolno, ale wyjaśnij go przy pierwszym użyciu). STRUKTURA RÓL: HOOK (do 7 słów, o widzu, z liczbą z DANE). STAWKA = JEDEN PROBLEM: konkretna scena z treningu lub życia, którą widz zna z własnego doświadczenia. TRESC 1 = BADANIE 1 (z pola badania w DANE): rodzaj pracy, ilu osób lub ile prac, kto, co mierzono, wynik z liczbą z DANE i jedno zdanie, co to znaczy po ludzku. TRESC 2 = BADANIE 2: INNE badanie niż pierwsze (inny autor, inna grupa lub inny wynik), najlepiej dopełnia albo zaskakuje względem pierwszego. Jedno zdanie o ograniczeniu (np. ankiety, związek to nie przyczyna, mała grupa). TRESC 3 = CO Z TEGO DLA SPORTU i dla ŻYCIA: po jednym konkretnym kroku, który widz zrobi dziś; oznacz je jako własną radę, nie jako wynik badania. PUENTA: wraca do słowa z hooka (pętla), jedno wezwanie. ZASADY DOWODÓW: liczby i nazwy tylko z DANE, siłę związku przelicz na procenty tylko wtedy, gdy DANE podają taki procent. Jeśli w DANE jest tylko jedno badanie, opisz je i nie dopisuj drugiego (nie zmyślaj autorów, liczb ani wyników). Spór w literaturze pokaż jako spór. Liczby w mowie słowami.',
  async aiStudy(it) { // „Badanie w skrócie”: opis dla autora
    if (this.busy) return; const d = this.draft(it); this.busy = true; const pr = progressModal('Opisuję badanie'), run = Term.begin('BADANIE', 'opis badania „' + it.title.slice(0, 30) + '”');
    try { pr.set(0.2, 'czytam fakty i abstrakty'); d.study = await Writer.study(it, d, d.res); const nb = d.study.bad || []; run.end(nb.length ? 'warn' : true, nb.length ? 'liczby spoza danych: ' + nb.join(', ') : ''); pr.close(); toast('Opis badania gotowy' + (nb.length ? ', ale ' + nb.length + ' liczb nie ma w danych: sprawdź je' : '') + '.', nb.length ? 'warn' : 'ok', 7000); }
    catch (e) { const m = errText(e); run.end(false, m); pr.close(); toast('Opis badania nie wyszedł: ' + m, 'bad', 9000); } finally { this.busy = false; this.pullUsage(2500); if (this.rev === it.id) Ideas.render(); }
  },
  composeCap(it) { // „↻ Złóż opis z pól”: zaczepka (zostaje Twoja, jeśli nie powtarza hooka) + obowiązkowe linie z ikonkami + szczegóły spoza rolki + wezwanie + źródła
    const d = this.draft(it), x = this.parse(d), head = Writer.stripSrc(d.caption || '').split('\n')[0].trim(); d.caption = Writer.capFix(Writer.compose(it, x, { alt: d.variant === 'alt', head }), d.src);
    Term.ok('OPIS', 'złożono opis: zaczepka, „Dla zainteresowanych” (' + Writer.mustList(d.must).length + ' obowiązkowych linii), wezwanie, źródła'); toast('Opis złożony: zaczepka, szczegóły spoza rolki z ikonkami i wezwanie. Popraw w polu „Opis posta”.', 'ok', 6500); Ideas.render();
  },
  caption(x) { return x.src ? Writer.capFix(x.caption || '', x.src) || 'Źródła: ' + x.src : x.caption; },
  syncSrc(it, d) { // źródła w polu i w opisie wynikają z zaznaczonych prac; ręcznie wpisane źródło zostaje
    if (Writer.srcManual(it, d)) return false; const used = ((d.res && d.res.items) || []).filter((p) => p.use), ev = Writer.EVID[it.topicId || it.id] || {}, auto = Writer.srcOf(it.src || ev.src || '', used);
    d.src = auto; d.srcAuto = auto; if (d.caption) d.caption = Writer.capFix(d.caption, d.src); return true;
  },

  // ── Wejścia do toru ──
  async start() { await saveNow(); this.rev = null; Ideas.selId = null; Ideas.classic = null; S.go('ideas', true); toast('Wybierz pomysł z listy: otworzy się weryfikacja tekstu, a po zatwierdzeniu rolka zbuduje się sama.', 'info', 7000); },
  open(it) { this.rev = it.id; Ideas.selId = it.id; Ideas.classic = null; this.draft(it); S.go('ideas', true); },
  back() { this.rev = null; Ideas.selId = null; Ideas.classic = null; Ideas.render(); this.bar(); },
  openText() { // z paska / Wideo: wróć do tekstu rolki tego projektu
    const fl = P.cur && P.cur.flow; if (!fl) { this.start(); return; }
    let it = Ideas.list().find((x) => x.id === fl.idea);
    if (!it) { it = { id: fl.idea, type: 'temat', title: stripNum(P.cur.name), topicId: fl.topic || '', status: 'z toru', local: true, fmt: 'rolka' }; (P.cur.ideasLocal = P.cur.ideasLocal || []).push({ id: it.id, type: 'temat', title: it.title, topicId: it.topicId, status: 'z toru' }); }
    this.open(it);
  },
  async blank() { await startReel('Rolka bez tematu ' + new Date().toLocaleDateString('pl-PL'), null, 'R'); S.go('video', true); },
  newFromBrief() { // przycisk „✨ Asystent”: pomysł własnymi słowami → szkic tekstu od AI → weryfikacja
    const brief = h('textarea', { rows: 4, placeholder: 'np. „3 błędy w przysiadzie, które niszczą kolana. Pokazuję poprawną technikę.”' }), dur = h('select', {}, [20, 30, 45, 60].map((v) => h('option', { value: v, selected: v === 30 }, v + ' s'))), kind = h('select', {}, h('option', { value: 'rolka' }, 'Rolka'), h('option', { value: 'karuzela' }, 'Karuzela'));
    modal('✨ Własny pomysł → tekst od AI', h('div', {}, h('div', { class: 'fld' }, h('label', {}, 'Pomysł / temat (1 do 3 zdań)'), brief), h('div', { class: 'row' }, h('div', { class: 'fld' }, h('label', {}, 'Format'), kind), h('div', { class: 'fld' }, h('label', {}, 'Długość rolki'), dur)), h('div', { class: 'hint', html: rich('AI napisze szkic (hook, lektor, karty, opis), a Ty go sprawdzisz i poprawisz, zanim powstanie rolka. (AI sam poszuka badań w Europe PMC; sprawdzisz je w kroku 2.)') })),
      [{ t: 'Napisz szkic', cls: 'pri', fn: () => { const b = brief.value.trim(); if (!b) { toast('Wpisz pomysł.', 'warn'); return false; } const it = { id: uid('i'), type: 'temat', title: b.split(/[.!?\n]/)[0].slice(0, 70) || b.slice(0, 70), summary: b, status: 'szkic', dur: +dur.value, fmt: kind.value }; (P.cur.ideasLocal = P.cur.ideasLocal || []).push(it); touch(); const it2 = Object.assign({ local: true }, it); if (kind.value === 'karuzela') { Ideas.selId = it.id; S.go('ideas', true); Ideas.aiExpand(it2); } else { delete this.drafts[it.id]; this.draft(it2).dur = +dur.value; this.open(it2); setTimeout(() => this.aiDraft(it2), 60); } } }, { t: 'Anuluj' }]);
  },

  // ── AI: szkic tekstu rolki ──
  async aiDraft(it) {
    if (this.busy) return; const d = this.draft(it), dur = clamp(+d.dur || 30, 15, 60); this.busy = true; const pr = progressModal('Piszę rolkę (AI): plan, skrypt, kontrola'), run = Term.begin('TEKST', 'rolka „' + it.title.slice(0, 32) + '” na ' + dur + ' s'); pr.set(0.06, 'zbieram dane tematu i źródła');
    try {
      const r = await Writer.write(it, d, { dur, hint: d.hint, must: d.must, res: d.res, step: (p, txt) => { pr.set(p, txt); Term.info('TEKST', txt); } });
      if (r.spoken.length < 2) throw new Error('Model zwrócił za mało tekstu. Spróbuj jeszcze raz albo włącz Claude (klucz w Workerze).');
      d.hook = r.hook; d.hooks = r.hooks; d.kat = r.kat; d.spoken = r.spoken.join('\n'); d.cards = r.cards.map((c) => this.t(c.t) + '  ' + c.text).join('\n'); d.caption = r.caption; d.hashtags = r.hashtags.map((s) => '#' + s).join(' ');
      d.warn = r.warn; d.shots = r.shots; d.proofs = r.proofs; d.chk = r.checked; delete d.todo; d.fixes = r.fixes; d.err = ''; d.dur = dur; d.ai = true; d.res = r.res; d.q = (r.res && r.res.q) || d.q; if (r.src) { const man = Writer.srcManual(it, d); d.src = r.src; if (!man) d.srcAuto = r.src; } if (!d.note && r.note) d.note = r.note;
      const w = Writer.wc(d.spoken), warn = r.short.length ? 'uwaga: ' + r.short.join('; ') : '';
      run.end(warn ? 'warn' : true, w + ' słów · ' + r.spoken.length + ' zdań · ' + r.cards.length + ' kart · hook ' + r.hookScore + '/100 · dowody: ' + r.checked.ok + '/' + r.checked.n + ' · badań: ' + (r.res && r.res.status === 'ok' ? r.res.items.filter((x) => x.use).length : 0) + (r.fixes.length ? ' · poprawki: ' + r.fixes.join(', ') : '') + (warn ? ' · ' + warn : ''));
      pr.close(); toast(r.short.length ? 'Szkic gotowy, ale krótszy niż zakładałem (' + r.short[0] + '). Dopisz brakujące beaty albo kliknij ponownie z wskazówkami.' : 'Szkic gotowy. Przeczytaj go uważnie, wybierz hook i popraw, zanim zatwierdzisz.', r.short.length ? 'warn' : 'ok', 7000);
    } catch (e) { d.err = errText(e); run.end(false, d.err); pr.close(); toast('AI nie napisało tekstu: ' + d.err, 'bad', 9000); } finally { this.busy = false; this.pullUsage(2500); if (this.rev === it.id) Ideas.render(); }
  },
  pickHook(it, k) { // podmiana hooka: pierwsze zdanie lektora i pierwsza karta
    const d = this.draft(it), old = d.hook, sp = String(d.spoken || '').split(/\r?\n/); if (sp.length && (!sp[0].trim() || sp[0].trim() === old.trim())) sp[0] = k.t; else sp.unshift(k.t);
    d.spoken = sp.join('\n'); d.hook = k.t; const cs = String(d.cards || '').split(/\r?\n/); if (cs.length && /^\d{1,2}:\d{2}/.test(cs[0])) cs[0] = cs[0].replace(/^(\d{1,2}:\d{2}(?:[.,]\d+)?)\s+.*$/, '$1  ' + (k.s || k.t)); d.cards = cs.join('\n');
    Term.ok('TEKST', 'hook: ' + k.t.slice(0, 40) + (k.f ? ' (' + k.f + ')' : '')); Ideas.render();
  },
  // ── Badania (Europe PMC), tekst alternatywny, przepisanie do głównego pola ──
  async aiResearch(it) {
    if (this.busy) return; const d = this.draft(it); this.busy = true; const pr = progressModal('Szukam badań (Europe PMC)'), run = Term.begin('BADANIA', d.q ? 'zapytanie: ' + d.q : 'zapytanie z tematu');
    try {
      const res = await Writer.research(it, d, { q: d.q, step: (p, txt) => { pr.set(p, txt); Term.info('BADANIA', txt); } }); d.res = res; if (res.q) d.q = res.q; this.syncSrc(it, d);
      run.end(res.status === 'ok' ? true : 'warn', res.status === 'ok' ? res.items.length + ' ' + plu(res.items.length, 'praca', 'prace', 'prac') + ', zaznaczone ' + res.items.filter((x) => x.use).length : res.status + (res.err ? ': ' + res.err : '')); pr.close();
      toast(res.status === 'ok' ? 'Znalazłem ' + res.items.length + ' ' + plu(res.items.length, 'pracę', 'prace', 'prac') + '. Zaznacz, na których ma się oprzeć tekst.' : res.status === 'empty' ? 'Brak wyników dla „' + res.q + '”. Zmień zapytanie (po angielsku).' : 'Baza badań: ' + (res.err || res.status), res.status === 'ok' ? 'ok' : 'warn', 8000);
    } catch (e) { const m = errText(e); run.end(false, m); pr.close(); toast('Szukanie badań nie wyszło: ' + m, 'bad', 9000); } finally { this.busy = false; this.pullUsage(2500); if (this.rev === it.id) Ideas.render(); }
  },
  altDraft(a) { return { hook: a.hook, spoken: a.spoken.join('\n'), cards: a.cards.map((c) => this.t(c.t) + '  ' + c.text).join('\n'), dur: a.dur, caption: a.caption, hashtags: a.hashtags.map((x) => '#' + x).join(' '), src: a.src, note: a.note, must: a.must || '', warn: a.warn || [] }; },
  async aiAlt(it, again) { // tekst alternatywny (v0.36): luźniejszy, merytoryczny, z liczbami i opisem badania, do 60 s; „w inny sposób” = kolejny kąt, bez powtórek
    if (this.busy) return; const d = this.draft(it), dur = 60; d.altGone = false; this.busy = true; const n = (d.altN || 0) + 1, pr = progressModal(again ? 'Piszę w inny sposób (wersja ' + n + ')' : 'Piszę tekst alternatywny'), run = Term.begin('TEKST', 'alternatywa #' + n + ' „' + it.title.slice(0, 28) + '”');
    try {
      const hist = d.altHist || [], avoid = { hooks: [d.hook, ...hist.map((x) => x.hook)].filter(Boolean).slice(-8), kat: [d.kat, ...hist.map((x) => x.kat)].filter(Boolean).slice(-6) }; pr.set(0.04, 'dane tematu i badania'); const x0 = this.parse(d), base = x0.spoken.length ? { hook: x0.hook, spoken: x0.spoken, cards: x0.cards.map((c) => c.text), caption: Writer.stripSrc(x0.caption) } : null;
      const r = await Writer.write(it, d, { dur, hint: this.ALT_HINT + (d.hint ? ' ' + d.hint : ''), must: d.must, res: d.res, variant: n, avoid, base, step: (p, txt) => { pr.set(p, txt); Term.info('TEKST', txt); } });
      if (r.spoken.length < 2) throw new Error('Model zwrócił za mało tekstu. Kliknij „Generuj w inny sposób” jeszcze raz.');
      d.res = r.res; if (r.res && r.res.q) d.q = r.res.q; d.altN = n; d.altHist = [...hist, { hook: r.hook, kat: r.kat }].slice(-8);
      d.alt = { n, hook: r.hook, hs: r.hookScore, parts: r.hookParts, f: r.hookF, kat: r.kat, angle: r.angle, spoken: r.spoken, cards: r.cards, caption: r.caption, hashtags: r.hashtags, src: r.src, level: r.level, note: r.note, warn: r.warn, shots: r.shots, proofs: r.proofs, chk: r.checked, fixes: r.fixes, hooks: r.hooks, dur, short: r.short };
      run.end(r.short.length ? 'warn' : true, Writer.wc(r.spoken.join(' ')) + ' słów · hook ' + r.hookScore + '/100 · dowody: ' + r.checked.ok + '/' + r.checked.n + (r.hookF ? ' (' + r.hookF + ')' : '')); pr.close();
      toast('Alternatywa gotowa (hook ' + r.hookScore + '/100). Podoba się? „↧ Przepisz do głównego pola”. Nie? „↻ Generuj w inny sposób”.', 'ok', 8000);
    } catch (e) { const m = errText(e); run.end(false, m); pr.close(); toast('AI nie napisało alternatywy: ' + m, 'bad', 9000); } finally { this.busy = false; this.pullUsage(2500); if (this.rev === it.id) Ideas.render(); }
  },
  async aiCheck(it, fix) { // zdania głównego tekstu sprawdzane w badaniach; fix: zdania bez dowodu są przepisywane z faktów, a gdy się nie da, usuwane
    if (this.busy) return; const d = this.draft(it), x = this.parse(d); if (!x.spoken.length && !x.cards.length) { toast('Najpierw wpisz albo wygeneruj tekst.', 'warn'); return; }
    this.busy = true; const pr = progressModal(fix ? 'Poprawiam zdania bez dowodu' : 'Sprawdzam zdania w badaniach'), run = Term.begin('PRAWDA', (fix ? 'poprawa' : 'kontrola') + ' tekstu „' + it.title.slice(0, 30) + '”'), step = (p, txt) => { pr.set(p, txt); Term.info('PRAWDA', txt); };
    try {
      const data = Writer.data(it, d, d.res); let spoken = x.spoken, cards = x.cards; const fixes = new Set(); pr.set(0.1, 'sprawdzam hook w badaniach');
      let hv = null; if (x.hook) { try { hv = (await Writer.verify([x.hook], data))[0]; } catch (e) { console.warn('kontrola hooka nie wyszła', e); } }
      if (fix) { step(0.3, 'upraszczam język statystyki'); ({ spoken, cards } = await Writer.statFix(spoken, cards, fixes)); }
      step(0.4, 'sprawdzam każde zdanie w badaniach'); const r = await Writer.audit({ spoken, cards, caption: Writer.stripSrc(x.caption) }, data, { step, hook: x.hook, dry: !fix, keep0: true });
      d.proofs = [...(x.hook ? [{ k: 'h', t: x.hook, st: hv ? hv.st : 'weak', why: hv ? hv.why : 'kontrola AI nie odpowiedziała', q: (hv && hv.q && hv.q[0]) || '', from: (hv && hv.from) || '', fixed: false }] : []), ...r.lines]; d.chk = { n: r.n + (x.hook ? 1 : 0), ok: r.ok + (hv && hv.st === 'ok' ? 1 : 0), unchecked: r.unchecked };
      d.warn = (r.mass ? [] : r.weak).map((t) => ({ lv: 'warn', s: t, text: 'Zdanie bez pewnego dowodu: „' + t + '”. Zmień je albo usuń (przycisk „🛠 Popraw zdania bez dowodu” zrobi to za Ciebie).' }));
      if (hv && hv.st !== 'ok') d.warn.unshift({ lv: 'warn', s: x.hook, text: 'Hook nie ma dowodu w badaniach („' + x.hook + '”): ' + (hv.why || 'brak oceny') + '. Wybierz inny z listy wariantów albo przepisz.' });
      if (r.unchecked) d.warn.push({ lv: 'warn', text: 'Kontrola AI nie odpowiedziała: sprawdziłem tylko liczby. Spróbuj za chwilę.' });
      if (r.mass) d.warn.push({ lv: 'warn', text: 'Kontrola AI nie potwierdziła ' + (r.n - r.ok) + ' z ' + r.n + ' zdań, więc niczego nie usunąłem (to zwykle pomyłka kontroli albo brak pracy o tym temacie). Co zrobić: 1) w ramce „Badania do tekstu” kliknij „🔎 Szukaj badań” i zaznacz prace, 2) kliknij „✓ Sprawdź zdania w badaniach” ponownie, 3) zdania ze znakiem ✗ lub ⚠ w panelu „Dowody” oceń sam: obok widać fragment badania.' });
      if (fix) { d.spoken = r.spoken.join('\n'); d.cards = r.cards.map((c) => this.t(c.t) + '  ' + c.text).join('\n'); d.caption = x.src ? Writer.capFix(r.caption, x.src) : r.caption; if (r.removed.length || r.fixed || fixes.size) d.fixes = [...new Set([...(d.fixes || []), ...fixes, ...(r.fixed ? ['przepisane zdania bez dowodu: ' + r.fixed] : []), ...r.removed.map((t) => 'usunięte zdanie bez dowodu: „' + t.slice(0, 60) + (t.length > 60 ? '…' : '') + '”')])]; }
      const bad = d.proofs.filter((l) => l.st !== 'ok').length;
      run.end(bad ? 'warn' : true, d.chk.ok + '/' + d.chk.n + ' zdań z dowodem' + (r.removed.length ? ' · usunięto ' + r.removed.length : '') + (r.fixed ? ' · przepisano ' + r.fixed : '')); pr.close();
      toast(d.chk.ok + ' z ' + d.chk.n + ' zdań ma dowód w badaniach' + (r.removed.length ? ', usunięto ' + r.removed.length + ' bez dowodu' : '') + (r.fixed ? ', przepisano ' + r.fixed : '') + (!fix && bad ? '. Rozwiń „Dowody” albo kliknij „🛠 Popraw zdania bez dowodu”.' : '.'), bad && !r.fixed && !r.removed.length ? 'warn' : 'ok', 8000);
    } catch (e) { const m = errText(e); run.end(false, m); pr.close(); toast('Kontrola nie wyszła: ' + m, 'bad', 9000); } finally { this.busy = false; this.pullUsage(2500); if (this.rev === it.id) Ideas.render(); }
  },
  adopt(it) { // alternatywa → główne pola (poprzednia wersja do cofnięcia)
    const d = this.draft(it), a = d.alt; if (!a) return;
    d.prev = { hook: d.hook, spoken: d.spoken, cards: d.cards, caption: d.caption, hashtags: d.hashtags, src: d.src, note: d.note, dur: d.dur, hooks: d.hooks, kat: d.kat, warn: d.warn, shots: d.shots, proofs: d.proofs, chk: d.chk, srcAuto: d.srcAuto, fixes: d.fixes, adopted: d.adopted || 0, must: d.must, variant: d.variant };
    d.hook = a.hook; d.spoken = a.spoken.join('\n'); d.cards = a.cards.map((c) => this.t(c.t) + '  ' + c.text).join('\n'); d.caption = a.caption; d.hashtags = a.hashtags.map((x) => '#' + x).join(' '); if (a.src) { d.src = a.src; d.srcAuto = a.src; } if (a.note) d.note = a.note; d.dur = a.dur || d.dur; d.hooks = a.hooks; d.kat = a.kat; d.warn = a.warn || []; d.shots = a.shots || []; d.proofs = a.proofs || []; d.chk = a.chk || null; delete d.todo; d.fixes = a.fixes || []; d.ai = true; d.adopted = a.n; d.variant = 'alt'; if (a.must != null) d.must = a.must;
    Term.ok('TEKST', 'alternatywa #' + a.n + ' przepisana do głównego pola'); toast('Przepisane do głównego pola. Poprzednia wersja wraca przyciskiem „↶ Przywróć poprzednią wersję”.', 'ok', 7000); Ideas.render();
  },
  undoAdopt(it) { const d = this.draft(it); if (!d.prev) return; Object.assign(d, d.prev); d.prev = null; Term.info('TEKST', 'cofnięto przepisanie alternatywy'); Ideas.render(); },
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
    if (this.shortCards(d)) x = this.parse(d); // karty >6 słów skracam same, żeby nic nie blokowało grafik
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
    const field = (label, el, hint) => h('div', { class: 'fld' }, h('label', {}, label), el, hint ? h('div', { class: 'fine' }, hint) : null), ctl = {};
    const inp = (k, o) => { const e = h('input', Object.assign({ type: 'text' }, o || {})); e.value = d[k] || ''; ctl[k] = e; e.addEventListener('input', () => { d[k] = e.value; upd(); }); return e; };
    const area = (k, rows, ph) => { const e = h('textarea', { rows, placeholder: ph || '', style: { width: '100%' } }); e.value = d[k] || ''; ctl[k] = e; e.addEventListener('input', () => { d[k] = e.value; upd(); }); return e; };
    const proofBox = (L, chk) => { // „Dowody”: przy każdym zdaniu, na czym oparło się sprawdzenie
      if (!L || !L.length) return null; const cnt = { ok: 0, weak: 0, no: 0 }, kn = { h: 'hook', s: 'lektor', c: 'ekran', p: 'opis' }; L.forEach((l) => { cnt[l.st] = (cnt[l.st] || 0) + 1; });
      return h('details', { class: 'proofs' }, h('summary', {}, '🔎 Dowody: ' + cnt.ok + ' z ' + L.length + ' zdań potwierdzonych w badaniach' + (cnt.weak ? ', ' + cnt.weak + ' niepewnych' : '') + (cnt.no ? ', ' + cnt.no + ' bez dowodu' : '') + (chk && chk.unchecked ? ' (kontrola AI nie odpowiedziała)' : '')),
        ...L.map((l) => h('div', { class: 'proof ' + l.st }, h('b', {}, l.st === 'ok' ? '✓ ' : l.st === 'weak' ? '⚠ ' : '✕ '), '[' + (kn[l.k] || '') + '] ' + l.t, l.q ? h('div', { class: 'fine' }, 'Dowód (' + (l.from || 'dane') + '): „' + String(l.q).slice(0, 240) + '”') : l.why ? h('div', { class: 'fine' }, l.why) : null)));
    }, shotsBox = (L) => (L && L.length ? h('div', { class: 'fine' }, '🎬 Do nagrania (pomysły AI, to nie błędy): ' + L.join(' · ')) : null);
    const stat = h('div', { class: 'hint', style: { margin: '6px 0' } }), probs = h('div', {}), strip = h('div', { class: 'strip' }), hk = h('div', { class: 'fine', style: { margin: '2px 0 8px' } });
    const ok = h('button', { class: 'btn pri', style: { padding: '12px 20px', fontSize: '15px' }, onclick: () => self.approve(it) }, fl ? '↻ Zatwierdzam tekst: zbuduj rolkę od nowa' : '✓ Zatwierdzam tekst: zbuduj rolkę');
    const lvTxt = { M: 'mocny', U: 'umiarkowany', O: 'ograniczony' };
    const resBox = () => { // badania znalezione w Europe PMC: autor zaznacza, na których ma się oprzeć tekst
      const r = d.res, box = h('div', { class: 'resbox' }), src0 = it.src || (Writer.EVID[it.topicId || it.id] || {}).src || '';
      box.append(h('div', { class: 'row', style: { alignItems: 'center' } }, h('b', { style: { flex: 1 } }, 'Badania do tekstu (Europe PMC)'), h('button', { class: 'btn', onclick: () => self.aiResearch(it) }, r ? '🔎 Szukaj ponownie' : '🔎 Szukaj badań')));
      if (src0) box.append(h('div', { class: 'fine' }, 'Źródło z pomysłu (zostaje w tekście): ' + src0));
      box.append(field('Zapytanie po angielsku (puste = AI przetłumaczy temat)', inp('q', { placeholder: 'np. perfectionism burnout' })));
      if (!r) box.append(h('div', { class: 'fine' }, 'Szukam recenzowanych prac z PubMed: najpierw metaanalizy i przeglądy systematyczne, bez wycofanych. Szukanie robi też „✨ Napisz tekst z AI”. Źródło i poziom dowodów wylicza kod z danych pracy, nie model.'));
      else if (r.status !== 'ok') box.append(h('div', { class: 'warnrow' }, '⚠ ' + (r.status === 'empty' ? 'Brak wyników dla „' + r.q + '”: zmień zapytanie.' : r.status === 'noquery' ? r.err : 'Baza badań niedostępna: ' + r.err + '. Tekst będzie oparty tylko na faktach pomysłu.')));
      else { box.append(h('div', { class: 'fine' }, 'Zaznacz prace, na których ma się oprzeć tekst (AI dostaje ich abstrakty, źródło trafia do opisu). Sprawdzono abstrakty, nie pełne teksty.')); r.items.forEach((q) => { const cb = h('input', { type: 'checkbox' }); cb.checked = !!q.use; cb.addEventListener('change', () => { q.use = cb.checked; if (self.syncSrc(it, d)) { if (ctl.src) ctl.src.value = d.src; if (ctl.caption) ctl.caption.value = d.caption; } upd(); }); box.append(h('label', { class: 'resitem' }, cb, h('div', { class: 'ttl' }, h('b', {}, q.who + ' ' + q.year), ' · ' + q.kindPl + ' · poziom ' + q.level + (lvTxt[q.level] ? ' (' + lvTxt[q.level] + ')' : '') + (q.k ? ' · ' + q.k + ' ' + plu(q.k, 'praca', 'prace', 'prac') : '') + (q.n ? ' · ' + q.n.toLocaleString('pl-PL') + ' osób' : ''), h('div', { class: 'fine' }, q.title.slice(0, 140) + ' ', q.url ? h('a', { href: q.url, target: '_blank', rel: 'noopener' }, 'otwórz ↗') : null)))); }); }
      return box;
    };
    const altBox = () => { // tekst alternatywny (v0.36): luźniejszy, z liczbami i opisem badania, do 60 s; edytowalny; w kolumnie obok tekstu głównego
      const a = d.alt, box = h('div', { class: 'altbox' });
      if (!a) { box.append(h('h4', {}, 'Tekst alternatywny'), h('div', { class: 'fine' }, 'Luźniejsza, bardziej merytoryczna wersja z liczbami i opisem badania, do 60 s. Podoba się? „Przepisz do głównego pola”. Nie? „Generuj w inny sposób”.'), h('div', { class: 'row', style: { gap: '6px', marginTop: '8px' } }, h('button', { class: 'btn pri', onclick: () => self.aiAlt(it, false) }, '✨ Generuj tekst alternatywny'), d.prev ? h('button', { class: 'btn', onclick: () => self.undoAdopt(it) }, '↶ Przywróć poprzednią wersję') : null)); return box; }
      const ap = a.parts || Writer.scoreHookParts(a.hook), px = (() => { try { return self.parse(self.altDraft(a)).problems; } catch (e) { return []; } })(), sp = h('textarea', { rows: 12, style: { width: '100%' } }), st = h('div', { class: 'fine' }), hs = h('span', { class: 'sc ' + (ap.total === 100 ? 'ok' : 'warn'), title: 'długość ' + ap.L + ' · konkret ' + ap.K + ' · stawka ' + ap.S + ' · front ' + ap.F + ' · adres ' + ap.A }, ap.total + '/100');
      sp.value = a.spoken.join('\n'); const info = () => { const w = Writer.wc(a.spoken.join(' ')); st.textContent = w + ' słów, ok. ' + Math.round(w / 2.5) + ' s' + (w / 2.5 > 61 ? ' (ponad 60 s: skróć)' : '') + ' · pierwsza linia to hook'; };
      sp.addEventListener('input', () => { a.spoken = sp.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean); a.hook = a.spoken[0] || a.hook; info(); }); info();
      box.append(h('div', { class: 'row', style: { alignItems: 'center' } }, h('h4', { style: { margin: 0, flex: 1 } }, 'Tekst alternatywny' + (a.n ? ' · wersja ' + a.n : '') + (d.adopted === a.n ? ' (przepisana do głównego pola)' : '')), hs),
        h('div', { class: 'fine' }, (a.kat ? 'Kąt: ' + a.kat + ' · ' : '') + (a.f ? 'formuła hooka: ' + a.f : '')), sp, st);
      if (ap.total < 100) box.append(h('div', { class: 'warnrow' }, '⚠ Hook ' + ap.total + '/100, brakuje: ' + Writer.hookFails(a.hook).join('; ') + '.'));
      box.append(h('div', { class: 'altcards' }, 'Na ekranie: ' + a.cards.map((c) => self.t(c.t) + ' ' + c.text).join('  ·  ')), h('div', { class: 'fine' }, 'Opis: ' + a.caption.replace(/\s+/g, ' ').slice(0, 160) + (a.caption.length > 160 ? '…' : '')), h('div', { class: 'fine' }, 'Źródła: ' + (a.src || 'brak') + (a.level ? ' · poziom dowodów ' + a.level + ' (' + (lvTxt[a.level] || '') + ')' : '')));
      for (const q of px.slice(0, 4)) box.append(h('div', { class: 'warnrow ' + q.lv }, (q.lv === 'bad' ? '✕ ' : '⚠ ') + q.text));
      { const sb = shotsBox(a.shots), pb = proofBox(a.proofs, a.chk); if (sb) box.append(sb); if (pb) box.append(pb); }
      box.append(h('div', { class: 'row', style: { gap: '6px', flexWrap: 'wrap', margin: '8px 0 0' } }, h('button', { class: 'btn pri', onclick: () => self.adopt(it) }, '↧ Przepisz do głównego pola'), h('button', { class: 'btn', onclick: () => self.aiAlt(it, true) }, '↻ Generuj w inny sposób'), d.prev ? h('button', { class: 'btn', onclick: () => self.undoAdopt(it) }, '↶ Przywróć poprzednią wersję') : null, h('button', { class: 'btn fix', title: 'Usuń alternatywę', onclick: () => { d.alt = null; d.altGone = true; Ideas.render(); } }, '✕')));
      return box;
    };
    const studyBox = () => { // „Badanie w skrócie” (v0.36): dla autora, nie do publikacji
      const ev = Writer.EVID[it.topicId || it.id] || {}, sd = d.study || ev.study || null, box = h('div', { class: 'studybox' });
      box.append(h('div', { class: 'row', style: { alignItems: 'center' } }, h('h4', { style: { flex: 1 } }, '🔬 Badanie w skrócie (dla Ciebie, nie do publikacji)'), h('button', { class: 'btn', style: { flex: '0 0 auto' }, onclick: () => self.aiStudy(it) }, sd ? '↻ Opisz ponownie (AI)' : '✨ Opisz badanie (AI)')));
      if (!sd) { box.append(h('div', { class: 'fine' }, 'Co badano, kto był w grupach, jakie liczby i wyniki, czy mają sens, co wolno wywnioskować. AI opiera się na pracach zaznaczonych w ramce „Badania do tekstu” (najpierw kliknij „🔎 Szukaj badań”); czego nie ma w abstrakcie, napisze „brak w abstrakcie”.')); return box; }
      for (const [k, l] of Writer.STUDY_KEYS) box.append(h('div', { class: 'strow' }, h('b', {}, l), h('span', {}, sd[k] || 'brak')));
      if (sd.ai) box.append(h('div', { class: 'warnrow' }, '⚠ Opis napisało AI (Llama): sprawdź go z abstraktem.' + (sd.bad && sd.bad.length ? ' Liczby spoza danych: ' + sd.bad.join(', ') + '.' : '')));
      else if (sd.liczby_zrodlo) box.append(h('div', { class: 'fine' }, 'Skąd liczby: ' + sd.liczby_zrodlo));
      return box;
    };
    const capBox = () => { // opis i źródła (v0.38): zaczepka ≠ hook, „Dla zainteresowanych” ze szczegółami spoza rolki, pole „Obowiązkowo w opisie”, min. 3 źródła
      const srcEl = h('textarea', { rows: 3, placeholder: 'Autor Rok (DOI / PMID), Autor Rok (DOI / PMID), …', style: { width: '100%' } }), cap = area('caption', 12, 'Linia 1: zaczepka (nie hook, do 125 znaków)\n\n👇 Dla zainteresowanych (tego nie ma w rolce):\n📏 szczegół z ikonką\n\n💬 wezwanie\n\nLinia „Źródła:” dopisze się sama z pola obok.'), must = area('must', 5, 'Jedna rzecz w linii, np.\nPerfekcjonizm mierzono m.in. FMPS i HMPS, wypalenie MBI i ABQ.\nHill i Curran 2016, 43 badania'), sm = h('summary', {});
      srcEl.value = d.src || ''; ctl.src = srcEl; const sum = () => { const n = Writer.srcN(d.src || ''), ms = Writer.mustList(d.must).filter((m) => !Writer.covers(m, d.caption || '')).length; sm.textContent = '📝 Opis posta i źródła · ' + (n >= 3 ? '✓ ' + n + ' ' + plu(n, 'źródło', 'źródła', 'źródeł') : n ? '⚠ tylko ' + n + ' ' + plu(n, 'źródło', 'źródła', 'źródeł') + ' (potrzeba min. 3)' : '⚠ brak źródeł (potrzeba min. 3)') + (ms ? ' · ⚠ brakuje ' + ms + ' z „Obowiązkowo”' : '') + ' · opis ' + Writer.wc(d.caption || '') + ' słów'; };
      srcEl.addEventListener('input', () => { d.src = srcEl.value; sum(); upd(); }); srcEl.addEventListener('change', () => { d.caption = Writer.capFix(d.caption || '', d.src); if (ctl.caption) ctl.caption.value = d.caption; sum(); upd(); }); cap.addEventListener('input', sum); must.addEventListener('input', sum); sum();
      const comp = h('button', { class: 'btn pri', title: 'Układa opis: zaczepka (Twoja zostaje, jeśli nie powtarza hooka), pod nią „Dla zainteresowanych” z Twoimi obowiązkowymi liniami i ikonkami oraz szczegóły spoza rolki, potem wezwanie i źródła. Bez AI, nic nie kosztuje.', onclick: () => self.composeCap(it) }, '↻ Złóż opis z pól'), dt = h('details', { class: 'capd' }, sm, h('div', { class: 'row' }, h('div', { style: { flex: 1, minWidth: '240px' } }, field('Obowiązkowo w opisie (jedna rzecz w linii)', must, 'Nazwiska, rok, narzędzia, liczby: wpiszesz tu, a opis je zgrabnie wplecie z ikonką (własną emoji na początku linii albo dobraną po słowach).'), comp), field('Opis posta', cap, 'Opis ma NIE powtarzać rolki: zaczepka budzi ciekawość, a pod „Dla zainteresowanych” są szczegóły, których w wideo nie ma.')), h('div', { class: 'row' }, field('Źródła (trafią do opisu, min. 3)', srcEl, 'Zaznaczone prace wpisują się tu same; ręczna zmiana zostaje i poprawia linię „Źródła:” w opisie.'), h('div', { style: { flex: 1 } }, field('Hashtagi (3)', inp('hashtags', { placeholder: '#trening #regeneracja' })), field('Zastrzeżenie (tylko dla Ciebie)', inp('note')))));
      if (self.capOpen !== false) dt.open = true; dt.addEventListener('toggle', () => { self.capOpen = dt.open; }); return dt;
    };
    const cardsBar = h('div', { class: 'cardsbar' }, h('button', { class: 'btn pri big', title: 'Układa karty tekstu na ekranie z mówionych zdań: do 6 słów, wielkie litery, czasy z lektora (bez AI, nic nie kosztuje)', onclick: () => self.layCards(it) }, '🎞 Ułóż karty z mówionego'), h('div', { class: 'fine', style: { flex: 1, minWidth: '180px' } }, 'Z tych kart powstają grafiki rolki. Działa zawsze; uwagi o tekście niczego nie blokują.'));
    const paint = () => {
      let x; try { x = self.parse(d); } catch (e) { stat.textContent = 'Błąd: ' + errText(e); return; }
      stat.textContent = 'Mówione: ' + x.stats.sw + ' słów (ok. ' + x.stats.sec + ' s lektora) · kart na ekranie: ' + x.stats.cards + ' · hook: ' + x.stats.hw + ' słów · czas rolki: ' + x.dur + ' s';
      hk.innerHTML = ''; if (x.hook) { const hp = Writer.scoreHookParts(x.hook); hk.append(h('span', { class: 'sc ' + (hp.total === 100 ? 'ok' : 'warn'), style: { marginLeft: 0 } }, 'Hook ' + hp.total + '/100'), ' długość ' + hp.L + ' · konkret ' + hp.K + ' · stawka ' + hp.S + ' · front ' + hp.F + ' · adres ' + hp.A + (hp.total < 100 ? ' — brakuje: ' + Writer.hookFails(x.hook).join('; ') : '')); }
      probs.innerHTML = ''; for (const p of x.problems) probs.append(h('div', { class: 'warnrow ' + p.lv }, (p.lv === 'bad' ? '✕ ' : '⚠ ') + p.text)); { const lg = x.cards.filter((c) => Writer.wc(c.text) > 6).length; if (lg) probs.append(h('div', { style: { margin: '4px 0' } }, h('button', { class: 'btn', onclick: () => { self.shortCards(d); Ideas.render(); } }, '✂ Skróć ' + lg + ' ' + plu(lg, 'kartę', 'karty', 'kart') + ' do 6 słów'))); }
      ok.disabled = x.problems.some((p) => p.lv === 'bad'); strip.innerHTML = '';
      try { const cards = x.cards.length ? x.cards : x.hook || x.spoken.length ? self.autoCards(x) : []; if (cards.length) Ideas.cardsToScenes({ title: it.title, cards, spoken: x.spoken, dur: x.dur, tag: it.tag }, x.dur).forEach((c, i) => { const sc = makeScene(c.kind, Object.assign({}, c, { total: 0, idx: null, num: c.num != null ? c.num : i }), 'story', i + (hash32(it.id) % 3)); strip.append(h('div', { class: 'card sm' }, thumb(sc, 0, 120), h('div', { class: 'cap' }, h('span', {}, (i + 1) + '. ' + self.t(cards[i].t))))); }); } catch (e) { console.warn(e); }
    }, upd = debounce(paint, 250);
    M.append(h('div', { class: 'row', style: { alignItems: 'center' } }, h('div', { style: { flex: 1 } }, h('div', { class: 'fine' }, '2 z 4 · Weryfikacja tekstu'), h('h3', { style: { margin: '2px 0 0' } }, (it.num ? it.num + ' · ' : '') + it.title)), h('button', { class: 'btn fix', onclick: () => self.back() }, '← Lista pomysłów'), h('button', { class: 'btn', title: 'Dawny podgląd pomysłu z przełącznikiem Rolka / Karuzela i przyciskiem „Zrób karuzelę”', onclick: () => { Ideas.classic = it.id; self.rev = null; Ideas.render(); self.bar(); } }, '🖼 Zamiast rolki: karuzela')));
    for (const c of Ideas.checks(it)) M.append(h('div', { class: 'warnrow ' + c.lv }, '⚠ ' + c.text + ' ', c.url ? h('a', { href: c.url, target: '_blank', rel: 'noopener' }, 'zobacz') : null));
    if (!(it.src || d.src)) M.append(h('div', { class: 'hint', style: { margin: '6px 0' }, html: rich('Ten pomysł nie ma własnego źródła: tekst oprze się na badaniach znalezionych w ramce „Badania do tekstu” (Europe PMC). Sprawdź je, zanim zatwierdzisz.') }));
    M.append(h('div', { class: 'row', style: { margin: '10px 0 4px', flexWrap: 'wrap' } }, h('button', { class: 'btn' + (empty ? ' pri' : ''), onclick: () => self.aiDraft(it) }, empty ? '✨ Napisz tekst z AI' : '✨ Przepisz tekst z AI'), h('button', { class: 'btn', onclick: () => self.fromDoc(it) }, '📥 Z dokumentu Agent John'), empty ? null : h('button', { class: 'btn', title: 'Szuka w badaniach dowodu dla hooka, każdego zdania lektora, karty i zdania opisu. Niczego nie zmienia.', onclick: () => self.aiCheck(it, false) }, '✓ Sprawdź zdania w badaniach'), empty ? null : h('button', { class: 'btn', title: 'Zdania bez dowodu przepisuje z faktów, a gdy się nie da, usuwa. Zamienia też język statystyki na zwykły.', onclick: () => self.aiCheck(it, true) }, '🛠 Popraw zdania bez dowodu')),
      h('div', { class: 'fine' }, 'Szkic od AI to 9 do 12 zapytań (plan, hooki, skrypt, potem kontrola każdego zdania w badaniach): ok. 1500 do 2500 neuronów (15 do 25% dziennego limitu 10 000). „✓ Sprawdź zdania” to ok. 300 do 500 neuronów, szukanie badań w Europe PMC nic nie kosztuje. Bez klucza Claude pisze Llama: słabsza po polsku, więc liczby, zasady i dowody sprawdza też kod, a Ty czytasz całość.'));
    if (d.err) M.append(h('div', { class: 'warnrow bad' }, 'Ostatnia próba AI nie wyszła: ' + d.err + '. Kliknij „Napisz tekst z AI” jeszcze raz. Jeśli się powtarza: Start → Terminal → „Kopiuj” i wklej mi log.'));
    M.append(resBox(), field('Wskazówki dla AI (opcjonalnie)', inp('hint', { placeholder: 'np. zacznij od mitu o rozciąganiu; ton: żartobliwy; dodaj scenę z siłowni' }), 'Mają pierwszeństwo przed pomysłami AI, ale nie zwalniają z zasad marki.'));
    if (d.hooks && d.hooks.length > 1) M.append(h('div', { class: 'fld' }, h('label', {}, 'Warianty hooka (kliknij, żeby podmienić)'), h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '6px' } }, ...d.hooks.map((k) => h('button', { class: 'btn' + (k.t === d.hook ? ' pri' : ''), title: (k.f ? 'Formuła: ' + k.f + '. ' : '') + (k.v ? (k.v.st === 'ok' ? 'Dowód: ' + (k.v.from || 'w badaniach') + '. ' : 'Bez pewnego dowodu: ' + (k.v.why || '') + '. ') : '') + 'Karta na ekran: ' + k.s, onclick: () => self.pickHook(it, k) }, (k.v && k.v.st === 'ok' ? '✓ ' : k.v ? '⚠ ' : '') + k.t + (k.score != null ? '  ·  ' + k.score + '/100' : '') + (k.f ? '  ·  ' + k.f : ''))))));
    if (d.fixes && d.fixes.length) M.append(h('div', { class: 'fine' }, 'Poprawione automatycznie wg zasad marki: ' + d.fixes.join(', ')));
    { const sb = shotsBox(d.shots), pb = proofBox(d.proofs, d.chk); if (sb) M.append(sb); if (pb) M.append(pb); }
    const mainCol = h('div', { class: 'edcol' }, h('h4', {}, 'Tekst główny'), field('Hook (pierwsze zdanie rolki)', inp('hook', { placeholder: 'max 9 słów' })), hk, field('Mówione (lektor): jedno zdanie w linii', area('spoken', 7, 'Minuta decyduje, czy rozciąganie kradnie ci siłę.\nDo sześćdziesięciu sekund…'), 'Trafia do Audio (prompter) i do scen jako tekst lektora.'),
      field('Tekst na ekranie: czas i tekst, jedna karta w linii', area('cards', 6, '0:00  MINUTA DECYDUJE\n0:04  DO 60 s: SPADEK 1-2%\n0:26  Obserwuj po więcej'), 'Format 0:03  TEKST, do 6 słów na kartę. Pierwsza karta = okładka rolki, ostatnia = wezwanie.'), cardsBar, field('Czas rolki (s)', inp('dur', { type: 'number', min: 8, max: 90 })));
    M.append(h('div', { class: 'edgrid' }, mainCol, h('div', { class: 'edcol' }, altBox())), studyBox(), capBox(), h('div', { class: 'ph', style: { marginTop: '10px' } }, 'Podgląd kart i uwagi'), stat, probs, strip, h('div', { style: { position: 'sticky', bottom: 0, background: 'var(--bg)', padding: '10px 0', display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' } }, ok, h('span', { class: 'fine' }, 'Po zatwierdzeniu powstaje projekt z numerem, rolka w Wideo, lektor w Audio i komplet w Publikacji.')));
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
