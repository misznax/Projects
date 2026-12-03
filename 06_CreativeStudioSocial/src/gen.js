// ── GENEROWANIE ROLKI (v0.39): osobna zakładka „po akceptacji tekstu jedno kliknięcie → rolka do obejrzenia i zatwierdzenia” ──
// Nie ma tu własnego silnika scen: rolkę buduje ta sama ścieżka co „Zrób rolkę” (Flow.approve → Ideas.cardsToScenes → Video.fromPlan),
// czyli ilustracje wektorowe z v0.38 (pierścień z licznikiem, tłum, siatka ikon, bateria, żarówka, samolocik). Zakładka daje wybór tekstu,
// podgląd w odtwarzaczu bez przeskakiwania do edytora oraz zatwierdzenie (→ Publikacja) albo „Dopracuj w Wideo”.
const Gen = {
  t: 0, playing: false, raf: 0, last: 0, busy: false, cv: null, sel: null,
  el() { return document.getElementById('m-gen'); },
  ready(it) { const d = Flow.drafts[it.id]; return !!((it.cards && it.cards.length) || (it.spoken && it.spoken.length) || (d && (d.spoken || '').trim()) || (P.cur.flow && P.cur.flow.idea === it.id)); },
  list() { try { return Ideas.list().filter((it) => this.ready(it)); } catch (e) { return []; } },
  cur() { const g = P.cur.gen; return g ? (P.cur.reels || []).find((r) => r.id === g.reelId) || null : null; },
  show() { this.render(); },
  hide() { this.stop(); },
  stop() { this.playing = false; cancelAnimationFrame(this.raf); },

  async make(it) {
    if (this.busy) return; this.busy = true; this.stop();
    try {
      const x0 = Flow.parse(Flow.draft(it)); if (!x0.hook && !x0.spoken.length && !x0.cards.length) { toast('Ten pomysł nie ma jeszcze tekstu. Wpisz go w zakładce Pomysły (krok 2).', 'warn', 7000); return; }
      await Flow.approve(it); // projekt, numer, rolka z kart, komplet do Publikacji (te same bramki co zawsze)
      const fl = P.cur.flow; if (!fl || fl.idea !== it.id) { return; } const r = (P.cur.reels || []).find((q) => q.id === fl.reelId); if (!r) return;
      const run = Term.begin('GEN', 'rolka „' + String(it.title).slice(0, 30) + '” z zatwierdzonego tekstu');
      P.cur.gen = { idea: it.id, reelId: r.id, approved: false, ts: Date.now() }; P.cur.curReel = r.id; touch(); await saveNow(); run.end(true, this.scenes(r) + ' scen, ' + r.dur + ' s');
      this.t = 0; S.go('gen', true); toast('Rolka wygenerowana: obejrzyj podgląd, potem „Zatwierdź”. Głos nagrasz w Audio, zakończenie dołoży „Złóż domyślnie” w Wideo.', 'ok', 9000);
    } catch (e) { console.error(e); toast('Nie udało się wygenerować rolki: ' + errText(e), 'bad', 10000); } finally { this.busy = false; }
  },

  scenes(r) { return r.layers.filter((l) => l.track === 'bg' && l.type !== 'video').length; },
  frame() { const r = this.cur(); if (!r || !this.cv) return; const ctx = this.cv.getContext('2d'); ctx.setTransform(1 / 3, 0, 0, 1 / 3, 0, 0); ctx.clearRect(0, 0, r.w, r.h); try { drawScene(ctx, r, this.t, {}); } catch (e) { console.warn(e); } if (this.sl) { this.sl.value = this.t; } if (this.tm) this.tm.textContent = fmtTime(this.t) + ' / ' + fmtTime(r.dur); },
  play() { const r = this.cur(); if (!r) return; if (this.playing) { this.stop(); this.pb.textContent = '▶ Odtwórz'; return; } if (this.t >= r.dur - 0.05) this.t = 0; this.playing = true; this.pb.textContent = '⏸ Pauza'; this.last = performance.now();
    const tick = (ts) => { if (!this.playing) return; this.t += (ts - this.last) / 1000; this.last = ts; if (this.t >= r.dur) { this.t = r.dur; this.stop(); this.pb.textContent = '↻ Jeszcze raz'; this.frame(); return; } this.frame(); this.raf = requestAnimationFrame(tick); }; this.raf = requestAnimationFrame(tick); },

  async approveReel() { const g = P.cur.gen; if (!g) return; g.approved = true; g.ts = Date.now(); touch(); await saveNow(); Term.ok('GEN', 'rolka zatwierdzona do publikacji'); toast('Rolka zatwierdzona. Dalej: głos (Audio), zakończenie (Wideo → Złóż domyślnie), potem Publikacja.', 'ok', 8000); S.go('publish'); },

  async render() {
    const M = this.el(); if (!M) return; this.stop(); M.innerHTML = ''; const r = this.cur(), items = this.list();
    const left = h('div', { class: 'edcol' }), right = h('div', { class: 'edcol' });
    left.append(h('div', { class: 'ph' }, '1. Wybierz zatwierdzony tekst'), h('div', { class: 'hint', style: { marginBottom: '8px' } }, 'Rolka składa się sama z kart tekstu, bez AI: ilustracje wektorowe rysowane w kodzie (pierścień z licznikiem, tłum, siatka ikon, bateria, żarówka, samolocik), dobrane do treści każdej karty.'));
    if (!items.length) left.append(h('div', { class: 'warnrow' }, 'Brak pomysłów z tekstem. Zacznij w zakładce Pomysły: wybierz temat, sprawdź tekst (krok 2).'), h('button', { class: 'btn pri', onclick: () => S.go('ideas') }, 'Przejdź do Pomysłów'));
    const list = h('div', { class: 'zebra', style: { maxHeight: '60vh', overflow: 'auto' } });
    for (const it of items) { const on = this.sel === it.id || (P.cur.gen && P.cur.gen.idea === it.id && !this.sel);
      list.append(h('div', { class: 'take', style: { alignItems: 'center', background: on ? 'var(--p2)' : '' }, onclick: () => { this.sel = it.id; this.render(); } }, h('span', { style: { flex: 1, minWidth: 0 } }, (it.num ? it.num + ' · ' : '') + it.title), h('span', { class: 'hint' }, (it.cards && it.cards.length ? it.cards.length + ' kart' : 'tekst') + (P.cur.gen && P.cur.gen.idea === it.id ? ' · ✓ wygenerowana' : '')))); }
    left.append(list);
    const pick = items.find((it) => it.id === this.sel) || items.find((it) => P.cur.gen && P.cur.gen.idea === it.id) || null;
    if (pick) left.append(h('div', { style: { marginTop: '10px' } }, h('button', { class: 'btn pri', style: { width: '100%' }, onclick: () => this.make(pick) }, (P.cur.gen && P.cur.gen.idea === pick.id ? '↻ Generuj ponownie: ' : '🎬 Generuj rolkę: ') + pick.title.slice(0, 40)), h('div', { class: 'fine', style: { marginTop: '4px' } }, 'Użyje tekstu z kroku 2 (hook, karty z czasami). Zastąpi poprzednią wersję rolki z tego pomysłu.'), h('button', { class: 'btn', style: { width: '100%', marginTop: '8px' }, title: 'Otwiera Pomysły, krok 2: pola tekstu, „Generuj tekst alternatywny”, „Generuj w inny sposób”, „Obowiązkowo w opisie”. Po zmianach wróć tu i kliknij „Generuj ponownie”.', onclick: () => Flow.open(pick) }, '✎ Edytuj tekst lub wygeneruj alternatywę (Pomysły, krok 2)')));
    right.append(h('div', { class: 'ph' }, '2. Podgląd i zatwierdzenie'));
    if (!r) right.append(h('div', { class: 'hint' }, 'Po wygenerowaniu rolka pojawi się tutaj do obejrzenia.'));
    else {
      try { await preloadScene(r); } catch (e) { /* podgląd bez logo też działa */ }
      this.cv = h('canvas', { width: 360, height: 640, style: { width: '270px', height: '480px', background: '#000', borderRadius: '12px', display: 'block' } });
      this.sl = h('input', { type: 'range', min: 0, max: r.dur, step: 0.05, value: this.t, style: { width: '270px' }, oninput: (e) => { this.stop(); this.pb.textContent = '▶ Odtwórz'; this.t = +e.target.value; this.frame(); } }); this.tm = h('span', { class: 'fine' }); this.pb = h('button', { class: 'btn', onclick: () => this.play() }, '▶ Odtwórz');
      const g = P.cur.gen || {};
      right.append(h('div', { class: 'fine', style: { marginBottom: '6px' } }, r.name + ' · ' + r.dur + ' s · ' + this.scenes(r) + ' scen'), this.cv, h('div', { class: 'row', style: { marginTop: '6px', gap: '8px', alignItems: 'center' } }, this.pb, this.tm), this.sl,
        h('div', { class: 'hint', style: { margin: '6px 0' } }, 'Podgląd jest bez dźwięku. Głos dołożysz w Audio, zakończenie i podkład jednym kliknięciem w Wideo.'),
        h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } }, h('button', { class: 'btn pri', onclick: () => this.approveReel() }, g.approved ? '✔ Zatwierdzona (dalej → Publikacja)' : '✔ Zatwierdź i przejdź do Publikacji'), h('button', { class: 'btn', onclick: () => { P.cur.curReel = r.id; S.go('video'); } }, '✎ Dopracuj w Wideo'), h('button', { class: 'btn', title: 'Pomysły, krok 2: edycja tekstu i tekst alternatywny. Potem wróć tu i „Generuj ponownie”.', onclick: () => { const it = (Ideas.list() || []).find((q) => P.cur.gen && q.id === P.cur.gen.idea); if (it) Flow.open(it); else S.go('ideas'); } }, '✎ Zmień tekst')));
      this.frame();
    }
    M.append(h('div', { class: 'edgrid' }, left, right));
  },
};
