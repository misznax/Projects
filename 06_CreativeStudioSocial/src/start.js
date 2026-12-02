/* START (v0.26): strona główna. Minimalna: trzy karty (Rolka, Karuzela, Post), w każdej 4 kroki i wybór tematu z jednym przyciskiem „Zacznij”.
   Kolory marki są z boku (3 próbki, bez rozbudowanego panelu; pełna Marka to osobna, ostatnia zakładka).
   Pod kartami terminal (term.js): każdy krok i połączenie z potwierdzeniem ✓/✗ oraz podpisem tego, co jest rozłączone. */
const Start = {
  built: false, checked: false, sel: {},
  show() {
    if (!this.built) { this.built = true; } this.render();
    Publish.loadPlan().then(() => { if (S.tab === 'start') this.render(); }).catch(() => {});
  },
  STEPS: {
    rolka: ['Wybierz temat i kliknij „Zacznij”', 'Sprawdź tekst: hook, lektor, karty (AI pisze szkic, Ty poprawiasz)', 'Wideo: dopracuj montaż, nagraj głos w Audio', 'Publikacja: opis, miniatura, wysyłka'],
    karuzela: ['Wybierz temat i kliknij „Zacznij”', 'Slajdy układają się z pomysłu (przycisk „Rozwiń z AI” dopisze więcej)', 'Grafiki: popraw tekst i kolory każdego slajdu', 'Eksport PNG i opis w Publikacji'],
    post: ['Wybierz temat i kliknij „Zacznij”', 'Powstaje jeden slajd z najmocniejszym faktem', 'Grafiki: popraw tekst i kolory', 'Eksport PNG (4:5) i opis w Publikacji'],
  },
  render() {
    const r = $('#m-start'); if (!r || !P.cur) return; r.innerHTML = '';
    let ideas = []; try { ideas = Ideas.list().filter((x) => !x.held); } catch (e) { Term.bad('SYS', 'lista pomysłów: ' + errText(e)); }
    const card = (kind, icon, title, hint, go) => {
      const sel = h('select', { 'aria-label': 'Temat: ' + title, style: { width: '100%' } }), pref = ideas.slice().sort((a, b) => ((a.fmt === kind ? 0 : 1) - (b.fmt === kind ? 0 : 1)) || (kind === 'rolka' ? ((b.cards && b.cards.length ? 1 : 0) - (a.cards && a.cards.length ? 1 : 0)) : 0) || ((a.prio || 3) - (b.prio || 3)));
      for (const it of pref) sel.append(h('option', { value: it.id }, (it.num ? it.num + ' · ' : '') + it.title + (kind === 'rolka' && it.cards && it.cards.length ? '  (tekst gotowy)' : '')));
      if (!pref.length) sel.append(h('option', { value: '' }, 'Ładuję tematy…'));
      if (this.sel[kind] && pref.some((x) => x.id === this.sel[kind])) sel.value = this.sel[kind]; sel.onchange = () => { this.sel[kind] = sel.value; };
      const btn = h('button', { class: 'btn pri', style: { padding: '9px 14px', fontSize: '14px' }, disabled: !pref.length, onclick: () => { const it = pref.find((x) => x.id === sel.value) || pref[0]; if (it) { Term.info('TOR', kind + ': start z tematu „' + it.title.slice(0, 40) + '”'); go(it); } } }, '▶ Zacznij');
      return h('div', { class: 'stcard' }, h('h3', {}, icon + ' ' + title), h('div', { class: 'fine' }, hint),
        h('ol', {}, ...this.STEPS[kind].map((t) => h('li', { html: rich(t) }))), h('div', { style: { flex: 1 } }), h('label', { class: 'fine' }, 'Temat'), sel,
        h('div', { class: 'row' }, btn, h('button', { class: 'btn sm fix', title: 'Opisz własny pomysł: AI napisze szkic do sprawdzenia', onclick: () => Flow.newFromBrief() }, '✨ Własny pomysł')));
    };
    const b = P.cur.brand, detach = () => { if (b.auto) { b.auto = false; try { if (Brand.autoBox) Brand.updCard(); } catch (e) { /* karta marki nie jest jeszcze zbudowana */ } } };
    const col = (role, short, label) => { const pick = h('input', { type: 'color', value: String(b.colors[role] || '#000000').toLowerCase(), 'aria-label': label, title: label + ': ' + b.colors[role], style: { width: '34px', height: '30px', padding: 0 } }); pick.oninput = () => { b.colors[role] = pick.value.toUpperCase(); detach(); try { Brand.syncPal(b); } catch (e) { /* paleta */ } pick.title = label + ': ' + b.colors[role]; touch(); }; return h('label', { class: 'stcol' }, pick, h('span', { class: 'fine' }, short)); };
    const side = h('aside', { class: 'stside' }, h('div', { class: 'stbox' }, h('div', { class: 'ph', style: { padding: '0 0 6px' } }, 'Marka', h('span', { class: 'tag ' + (b.auto ? 'ok' : 'off') }, b.auto ? 'z automatu' : 'ręczna')),
      h('div', { class: 'row', style: { gap: '10px' } }, col('primary', 'tekst', 'Kolor tekstu'), col('background', 'tło', 'Kolor tła'), col('accent', 'akcent', 'Kolor akcentu')),
      h('div', { class: 'fine', style: { margin: '8px 0 6px' } }, (b.handle || '@trenuj.smialo') + ' · ' + (b.headingFont || '') + ' / ' + (b.bodyFont || '')),
      h('button', { class: 'btn sm', onclick: () => S.go('brand') }, 'Czcionki, logo, szablony →')),
      h('div', { class: 'stbox' }, h('div', { class: 'ph', style: { padding: '0 0 6px' } }, 'Projekt'), h('div', { class: 'fine', style: { marginBottom: '6px' } }, P.cur.name + ' · ' + (P.cur.reels || []).length + ' ' + plu((P.cur.reels || []).length, 'rolka', 'rolki', 'rolek')),
        h('button', { class: 'btn sm', onclick: () => reelsDialog() }, '📂 Moje rolki (Ctrl+O)')));
    r.append(h('div', { class: 'stwrap' }, h('div', { class: 'stmain' }, h('h2', {}, 'Co dziś tworzysz?'),
      h('div', { class: 'stgrid' }, card('rolka', '🎬', 'Rolka', 'Pionowe wideo 9:16 z lektorem i napisami', (it) => Flow.open(it)), card('karuzela', '🖼', 'Karuzela', 'Kilka slajdów 4:5 do przesuwania', (it) => { Ideas.selId = it.id; Ideas.makeCarousel(it); }), card('post', '📝', 'Post', 'Jeden obraz 4:5 z jedną myślą', (it) => { Ideas.selId = it.id; Ideas.makePost(it); })),
      ), side), h('div', { class: 'sttools' }, this.diag()));
  },
  diagOpen: false,
  diag() { // v0.36: terminal i usługi zwinięte; budują się dopiero po otwarciu, nic nie sprawdza się samo (przycisk „Sprawdź połączenia” w środku)
    const bad = Term.buf.filter((e) => e.st === 'bad').length, sm = h('summary', {}, '🩺 Diagnostyka i usługi (zwinięte, nic nie sprawdza się samo)' + (bad ? ' · ✗ ' + bad + ' w logu' : '')), box = h('details', { class: 'diag' }, sm);
    const fill = () => { if (!box.querySelector('.tgrid')) box.append(Term.ui()); };
    box.addEventListener('toggle', () => { this.diagOpen = box.open; if (box.open) fill(); }); if (this.diagOpen) { box.open = true; fill(); }
    return box;
  },
};
