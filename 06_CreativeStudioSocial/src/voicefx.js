/* GŁOS: ton i charyzma. Obróbka głosu prosto w zakładce Wideo (bez przechodzenia do Audio):
   gotowe style (Charyzmatyczny, Niski i mocny…), suwaki, odsłuch próbki 8 s przed zmianą,
   zapis jako nowy plik dźwięku. Oryginał zostaje w projekcie i wraca jednym przyciskiem.
   Kolor tej funkcji w całej aplikacji: różowy (--vox), żeby była łatwa do znalezienia. */
const VOX_STYLES = [
  { id: 'charyzma', name: 'Charyzmatyczny', tip: 'Odrobinę niżej, ciepło i wyraźnie: głos z autorytetem', v: { semi: -1.5, warm: 3, pres: 2.5, air: 1.5, comp: 0.6, ds: 0.5, dn: 0 } },
  { id: 'niski', name: 'Niski i mocny', tip: 'Wyraźnie niższy, pełny, spokojny', v: { semi: -3, warm: 4.5, pres: 2, air: 1, comp: 0.7, ds: 0.5, dn: 0 } },
  { id: 'cieply', name: 'Ciepły lektor', tip: 'Lekko niżej, miękki i przyjazny', v: { semi: -1, warm: 3.5, pres: 1, air: 0.5, comp: 0.5, ds: 0.6, dn: 0 } },
  { id: 'energia', name: 'Wyraźny i energiczny', tip: 'Odrobinę wyżej, dużo wyrazistości i powietrza', v: { semi: 0.5, warm: 0, pres: 4, air: 2.5, comp: 0.65, ds: 0.6, dn: 0 } },
  { id: 'czysty', name: 'Tylko czyszczenie', tip: 'Ton bez zmian: lekka poprawa barwy, wyrównanie i redukcja szumu', v: { semi: 0, warm: 0, pres: 1, air: 0, comp: 0.35, ds: 0.4, dn: 0.5 } },
];
const VOX_DEF = (id) => { const s = VOX_STYLES.find((x) => x.id === id) || VOX_STYLES[0]; return Object.assign({ style: s.id }, s.v); };

const VoiceFx = {
  ac: null, src: null,
  // pasma korektora wynikające z suwaków: filtr górnoprzepustowy, ciepło (niskie tony), wyrazistość (środek), powietrze (góra)
  bands(v) {
    const b = [{ t: 'hp', f: 75, q: 0.7 }];
    if (v.warm > 0.05) { b.push({ t: 'ls', f: 150, q: 0.7, g: v.warm }); b.push({ t: 'peak', f: 320, q: 1, g: -Math.min(2.5, v.warm * 0.45) }); }
    if (v.pres > 0.05) b.push({ t: 'peak', f: 3200, q: 0.9, g: v.pres });
    if (v.air > 0.05) b.push({ t: 'hs', f: 9500, q: 0.7, g: v.air });
    return b;
  },
  // szum → ton → barwa → de-esser → wyrównanie głośności → zabezpieczenie przed przesterowaniem
  async process(chs, fs, v, pr) {
    const steps = [];
    if (v.dn > 0.05) steps.push(['redukcja szumu', (c) => DSP.denoise(c, fs, { amount: v.dn })]);
    if (Math.abs(v.semi) >= 0.05) steps.push(['zmiana tonu', (c) => DSP.pitchShift(c, v.semi, fs)]);
    steps.push(['barwa głosu', (c) => DSP.eq(c, fs, this.bands(v))]);
    if (v.ds > 0.02) steps.push(['de-esser', (c) => DSP.deess(c, fs, { amount: v.ds })]);
    if (v.comp > 0.02) steps.push(['wyrównanie głośności', (c) => DSP.compress(c, fs, { thresh: -16 - 8 * v.comp, ratio: 1.5 + 3.5 * v.comp, makeup: 1 + 4 * v.comp })]);
    let x = chs;
    for (const [i, [nm, fn]] of steps.entries()) { if (pr) { if (pr.cancel) return null; pr.set(0.05 + 0.85 * i / steps.length, nm); await tick(); } x = fn(x); }
    let pk = 0; for (const c of x) for (let i = 0; i < c.length; i++) { const a = Math.abs(c[i]); if (a > pk) pk = a; }
    if (pk > 0.97) { const g = 0.97 / pk; for (const c of x) for (let i = 0; i < c.length; i++) c[i] *= g; }
    return x;
  },
  play(chs, fs) {
    this.stopPlay(); if (typeof Video !== 'undefined' && Video.pause) Video.pause();
    try { const AC = window.AudioContext || window.webkitAudioContext; if (!this.ac) this.ac = new AC(); this.ac.resume(); const b = this.ac.createBuffer(chs.length, chs[0].length, fs); chs.forEach((x, i) => b.copyToChannel(x, i)); const s = this.ac.createBufferSource(); s.buffer = b; s.connect(this.ac.destination); s.start(); this.src = s; } catch (e) { toast('Nie udało się odtworzyć próbki: ' + errText(e), 'bad'); }
  },
  stopPlay() { if (this.src) { try { this.src.stop(); } catch (e) { /* ok */ } this.src = null; } },
  // klip do obróbki: zaznaczony klip dźwięku → dźwięk zaznaczonego wideo / głowy → główny głos na osi (najdłuższy klip na ścieżce Głos)
  target() {
    const V = Video, r = V.reel; if (!r) return null; let a = V.selAudio; if (a && (a.loop || a.track === 'music' || a.track === 'sfx') && !a.link) a = null;
    if (!a) { const l = V.selLayer; if (l && l.type === 'video') a = r.audio.filter((x) => x.link === l.id).sort((p, q) => q.dur - p.dur)[0] || null; }
    if (!a) { a = r.audio.filter((x) => x.track === 'voice' && !x.loop).sort((p, q) => q.dur - p.dur)[0] || null; if (a) { V.select('audio', a.id); toast('Wybrano głos „' + a.name + '”.', 'info', 3500); } }
    return a;
  },
  // blok w panelu klipu dźwięku (tablica, bo dla muzyki i efektów jest pusta)
  box(a) {
    if (!(a.track === 'voice' || a.link)) return [];
    return [h('div', { class: 'sec vox' }, h('div', { class: 'voxh' }, '🎙 Ton i charyzma głosu'),
      a.vfx ? h('div', { class: 'hint', style: { marginBottom: '6px' } }, 'Zmodyfikowany: ' + a.vfx.name) : null,
      h('button', { class: 'btn vox', style: { width: '100%' }, title: 'Obniż ton, dodaj ciepło i wyrazistość głosu. Przed zmianą odsłuchasz próbkę; oryginał zostaje.', onclick: () => this.open() }, a.vfx ? '🎙 Zmień ustawienia głosu…' : '🎙 Zmień ton i dodaj charyzmę…'),
      h('div', { class: 'row', style: { marginTop: '6px', flexWrap: 'wrap' } }, ...VOX_STYLES.slice(0, 3).map((s) => h('button', { class: 'btn sm vox', title: s.tip, onclick: () => this.open(s.id) }, s.name))))].filter(Boolean);
  },
  async open(styleId) {
    const a = this.target(); if (!a) { toast('Nie ma na osi głosu do obróbki. Dodaj nagranie na ścieżkę „Głos” albo wideo z dźwiękiem (np. gadającą głowę).', 'warn', 6000); return; }
    const r = Video.reel, src = a.vfx ? a.vfx.orig : a.assetId, peers = r.audio.filter((x) => !x.loop && (x.vfx ? x.vfx.orig : x.assetId) === src);
    const o = styleId ? VOX_DEF(styleId) : Object.assign(VOX_DEF(), jclone((a.vfx && a.vfx.v) || P.cur.voxLast || {}));
    const box = h('div', {}), cb = () => { const s = VOX_STYLES.find((x) => x.id === o.style); if (s && Object.keys(s.v).some((k) => s.v[k] !== o[k])) { o.style = 'wlasny'; paint(); } };
    const stBtns = h('div', { class: 'chips', style: { margin: '6px 0 8px' } });
    const paint = () => { stBtns.innerHTML = ''; for (const s of VOX_STYLES) stBtns.append(h('button', { class: 'chip vox' + (o.style === s.id ? ' on' : ''), title: s.tip, onclick: () => { Object.assign(o, VOX_DEF(s.id)); paint(); sliders(); } }, s.name)); if (o.style === 'wlasny') stBtns.append(h('span', { class: 'chip vox on' }, 'Własne ustawienia')); };
    const sliders = () => { box.innerHTML = ''; box.append(
      fld({ k: 'semi', t: 'range', label: 'Ton głosu (minus = niżej, głębiej)', min: -6, max: 3, step: 0.5, unit: ' półt.' }, o, cb),
      fld({ k: 'warm', t: 'range', label: 'Ciepło i pełnia (niskie tony)', min: 0, max: 6, step: 0.5, unit: ' dB' }, o, cb),
      fld({ k: 'pres', t: 'range', label: 'Wyrazistość (zrozumiałość mowy)', min: 0, max: 6, step: 0.5, unit: ' dB' }, o, cb),
      fld({ k: 'air', t: 'range', label: 'Blask i powietrze (wysokie tony)', min: 0, max: 4, step: 0.5, unit: ' dB' }, o, cb),
      fld({ k: 'comp', t: 'range', label: 'Wyrównanie głośności (0 = wyłączone)', min: 0, max: 1, step: 0.05 }, o, cb),
      fld({ k: 'ds', t: 'range', label: 'Łagodzenie „s”, „sz”, „cz” (de-esser)', min: 0, max: 1, step: 0.05 }, o, cb),
      fld({ k: 'dn', t: 'range', label: 'Redukcja szumu tła (0 = wyłączona)', min: 0, max: 1, step: 0.05 }, o, cb)); };
    paint(); sliders();
    const sample = async (proc) => {
      const t = toast(proc ? 'Przygotowuję próbkę z obróbką…' : 'Przygotowuję próbkę oryginału…', 'info', 30000);
      try { const A = await Assets.audio(src); if (!A) throw new Error('nie można odczytać dźwięku klipu'); const fs = A.fs, len = A.chs[0].length, i0 = Math.min(Math.floor((a.in || 0) * fs), Math.max(0, len - Math.floor(fs))), n = Math.min(Math.floor(8 * fs), len - i0);
        let chs = A.chs.map((x) => Float32Array.from(x.subarray(i0, i0 + n))); await tick(); if (proc) chs = await this.process(chs, fs, o); t.remove(); this.play(chs, fs);
      } catch (e) { t.remove(); toast('Próbka nieudana: ' + errText(e), 'bad', 7000); }
    };
    const stName = () => (VOX_STYLES.find((x) => x.id === o.style) || { name: 'Własne ustawienia' }).name;
    const body = h('div', {}, h('div', { class: 'hint', html: rich('Klip „' + a.name + '”. Zmiana obejmie cały plik dźwięku (klipów na osi: ' + peers.length + '). Oryginał zostaje w projekcie i wraca przyciskiem „Przywróć oryginał”. Cofnij: Ctrl+Z.') }),
      stBtns, box, h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn vox', onclick: () => sample(true) }, '▶ Z obróbką (8 s)'), h('button', { class: 'btn', onclick: () => sample(false) }, '▶ Oryginał (8 s)'), h('button', { class: 'btn', onclick: () => this.stopPlay() }, '⏹')),
      h('div', { class: 'hint', style: { marginTop: '6px' }, html: rich('Ton obniżony o więcej niż (3 półtony) może brzmieć sztucznie. Najlepiej zacznij od stylu „Charyzmatyczny”.') }));
    const btns = [{ t: 'Zastosuj do klipu' + (peers.length > 1 ? 'ów (' + peers.length + ')' : ''), cls: 'pri', fn: async () => { this.stopPlay(); return this.apply(a, src, peers, o, stName()); } }];
    if (a.vfx) btns.push({ t: '↩ Przywróć oryginał', fn: async () => { this.stopPlay(); return this.revert(a, peers); } });
    btns.push({ t: 'Anuluj', fn: () => { this.stopPlay(); return true; } });
    modal('🎙 Ton i charyzma głosu', body, btns, () => this.stopPlay());
  },
  async apply(a, src, peers, o, styleName) {
    const pr = progressModal('Głos: ton i charyzma');
    try {
      pr.set(0.02, 'wczytuję dźwięk'); await tick(); const A = await Assets.audio(src); if (!A) throw new Error('nie można odczytać dźwięku klipu');
      const out = await this.process(A.chs, A.fs, o, pr); if (!out) { pr.close(); toast('Anulowano. Nic nie zmieniono.', 'warn'); return false; }
      pr.set(0.93, 'zapisuję nowy plik'); await tick(); const id = await Assets.putAudio(out, A.fs, (a.name || 'Głos').replace(/ · .*$/, '') + ' · ' + styleName + '.wav', 'voice');
      for (const x of peers) { x.vfx = { orig: src, name: styleName, v: jclone(o) }; x.assetId = id; }
      P.cur.voxLast = jclone(o); pr.close(); Video.commit(true); Video.select('audio', a.id);
      toast('Głos zmieniony: ' + styleName + ' (klipów: ' + peers.length + '). Oryginał zostaje, wraca w tym samym oknie.', 'ok', 7000);
    } catch (e) { pr.close(); console.error(e); toast('Obróbka głosu nieudana: ' + errText(e), 'bad', 9000); return false; }
  },
  async revert(a, peers) {
    const orig = a.vfx && a.vfx.orig; if (!orig || !(await Assets.audio(orig))) { toast('Nie znaleziono oryginalnego dźwięku (został usunięty z projektu).', 'bad', 7000); return false; }
    for (const x of peers) if (x.vfx) { x.assetId = x.vfx.orig; delete x.vfx; }
    Video.commit(true); Video.select('audio', a.id); toast('Przywrócono oryginalny głos.', 'ok', 4000);
  },
};
