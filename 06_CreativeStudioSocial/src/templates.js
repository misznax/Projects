/* Szablony w stylu marki (Śmiało): ciemne tło z poświatą, gradient pomarańcz → żółć, szkło, pasek postępu, pigułki, diagramy.
   Wygląd steruje DNA (brand.dna, uczone z karuzel w zakładce „Pomysły”) + paleta (palOf). Tekst: *gradient*, ~fiolet~, **pogrubienie**. */
const TPL_KINDS = [['cover', 'Okładka / hook'], ['point', 'Punkt (tekst + wniosek)'], ['list', 'Lista numerowana'], ['quote', 'Cytat'], ['stat', 'Liczba / statystyka'], ['photo', 'Zdjęcie + tytuł'], ['steps', 'Stopnie (słupki)'], ['flow', 'Schemat / pętla'], ['chips', 'Lista rośnie (chipy)'], ['meter', 'Przed / po (paski)'], ['recap', 'Podsumowanie'], ['cta', 'Zakończenie (CTA)'], ['bignum', 'Wielka liczba (kropki / chipy)'], ['word', 'Hasło + ikona']];
const DNA_DEFAULT = { glows: [{ x: 1.02, y: -0.02, r: 0.95, c: 'v', a: 0.5 }, { x: -0.05, y: 1.05, r: 0.85, c: 'a', a: 0.34 }], grid: 0.035, grain: 0.05, progress: true, caps: true, italic: true, titleW: 800, glass: true, handle: true };
const _mctx = document.createElement('canvas').getContext('2d');
const ICONS = [[/wypal|burnout|zależ|energi/i, '🔥', 'battery'], [/strach|lęk|obaw|boj|błęd/i, '😨', 'warn'], [/wymagan|perfekcj|cel|standard/i, '🎯', 'target'], [/rad[aęy]|lekcj|wniosek|pamiętaj|wskaz/i, '💡', 'bulb'], [/badan|studi|nauk|meta|autor|analiz/i, '🔬', 'doc'], [/szkoł|uczeln|student|edukac|nauczyc/i, '🎓', 'cap'], [/prac[aąęy]|biur|karier|zespół/i, '💼', 'briefcase'], [/sport|trening|bieg|zawodnik|siłown/i, '🏃', 'bolt'], [/osób|ludzi|uczestni|grup|ludzk/i, '👥', 'person'], [/wyślij|wyslij|udostępn|prześlij|oznacz/i, '📩', 'plane'], [/zapisz|zakładk/i, '🔖', 'check'], [/stres/i, '⚡', 'bolt'], [/sen|spać|zmęcz|regenerac/i, '😴', 'battery'], [/ostroż|limit|ogranicz|uwag|ryzyk|niepewn/i, '⚠️', 'warn'], [/%|procent|odsetek|dane|liczb|wynik/i, '📊', 'chart'], [/źródł|doi|pmid|literatur/i, '📚', 'doc'], [/pomiar|skal|miar|kwestionar|ankiet/i, '📏', 'chart']];
function iconFor(s, def) { s = String(s || ''); for (const [re, e] of ICONS) if (re.test(s)) return e; return def === undefined ? '✨' : def; } // emoji do opisu (Instagram) po słowach kluczowych
function glyphFor(s, def) { s = String(s || ''); for (const [re, , g] of ICONS) if (re.test(s)) return g; return def || 'bulb'; } // ikona wektorowa do scen wideo
const A = (hex, a) => hex + Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, '0');
let _hl = { g: [[0, '#FF5A00'], [0.35, '#FF5A00'], [0.675, '#FFA000'], [1, '#FFE600']], v: '#8B6CFF' };
function measureH(l) { if (l.type !== 'text') return l.h; const lay = layoutText(_mctx, l); return Math.max(l.text.size * l.text.lh, lay.h + 2 * lay.pad); }
function measureW(s, o) { _mctx.save(); _mctx.font = `${o.italic ? 'italic ' : ''}${o.weight || 400} ${o.size}px "${o.font}", sans-serif`; if ('letterSpacing' in _mctx) _mctx.letterSpacing = (o.ls || 0) + 'px'; const w = _mctx.measureText(s).width; _mctx.restore(); return w; }
function TXT(s, o) {
  const l = mkLayer('text', { x: o.x || 0, y: o.y || 0, w: o.w || 800 }); Object.assign(l.text, { s, font: o.font, size: Math.round(o.size), weight: o.weight || 700, color: o.color, align: o.align || 'center', lh: o.lh || 1.15, italic: !!o.italic, upper: !!o.upper, ls: o.ls || 0, hl: jclone(o.hl || _hl) });
  if (o.allg) l.text.allg = true; if (o.glow) l.text.shadow = { on: true, x: 0, y: 0, b: o.glow.b, c: o.glow.c };
  l.name = o.name || String(s).replace(/[\n*~]/g, ' ').trim().slice(0, 22); if (o.op != null) l.op = o.op; if (o.bg) { l.text.bg = Object.assign(l.text.bg, o.bg, { on: true }); } return l;
}
function SHP(kind, o) {
  const l = mkLayer('shape', { x: o.x, y: o.y, w: o.w, h: o.h, name: o.name || 'Kształt' }); Object.assign(l.shape, { kind, fill: o.fill || '#ffffff', fill2: o.fill2 || '', gAngle: o.gAngle == null ? 90 : o.gAngle, r: o.r || 0 });
  for (const k of ['stops', 'grad', 'glass']) if (o[k] != null) l.shape[k] = o[k]; if (o.stroke) l.shape.stroke = o.stroke; if (o.shadow) l.shape.shadow = Object.assign({ on: true, x: 0, y: 0 }, o.shadow);
  if (o.op != null) l.op = o.op; if (o.rot) l.rot = o.rot; return l;
}
function stack(items, top, bottom, gap, valign) { // pionowy układ warstw w zakresie [top,bottom]
  const hs = items.map(measureH), tot = hs.reduce((a, b) => a + b, 0) + gap * (items.length - 1); let y = top + Math.max(0, (bottom - top - tot)) * (valign == null ? 0.5 : valign);
  items.forEach((l, i) => { l.y = y + hs[i] / 2; y += hs[i] + gap; }); return items;
}
// Tło „poświata” z palety i DNA (v = wariant układu plam: 0 bazowy, 1 odbicie, 2 z siatką)
function glowBg(pal, dna, v, strong) {
  const col = (k) => pal[k] || k, k = strong ? 1.3 : 1, mir = !!dna.mirror && v % 3 === 1;
  const gl = (dna.glows && dna.glows.length ? dna.glows : DNA_DEFAULT.glows).map((g) => ({ x: mir ? 1 - g.x : g.x, y: g.y, r: g.r, c: col(g.c), a: Math.min(0.92, g.a * k) }));
  return { type: 'glow', c1: pal.bg, glows: gl, grid: v % 3 === 2 ? (dna.grid || 0.035) : 0, grain: dna.grain == null ? 0.05 : dna.grain };
}
function themeFor(variant, seq) {
  const b = P.cur.brand, pal = palOf(b), dna = Object.assign({}, DNA_DEFAULT, b.dna || {}), hlG = { g: gradStops(pal), v: pal.v }, v = seq || 0;
  if (variant === 'accent') return { v: 'accent', bg: { type: 'grad', c1: pal.a, c2: pal.b, angle: 20 }, fg: pal.on, ac: pal.on, mut: mix(pal.on, pal.a, 0.3), vi: pal.on, onAc: pal.b, bgc: pal.a, pal, dna, hl: { g: [[0, pal.on], [1, pal.on]], v: pal.on } };
  if (variant === 'light') { const ac = mix(pal.a, '#000000', 0.12); return { v: 'light', bg: { type: 'color', c1: '#F4F1EC' }, fg: '#0B1014', ac, mut: '#5B646E', vi: '#6A4CE0', onAc: pal.on, bgc: '#F4F1EC', pal, dna, hl: { g: [[0, ac], [1, pal.m]], v: '#6A4CE0' }, light: true }; }
  const strong = variant === 'grad'; return { v: variant === 'grad' ? 'grad' : 'dark', bg: glowBg(pal, dna, v, strong), fg: pal.ink, ac: pal.a, mut: pal.mut, vi: pal.v, onAc: pal.on, bgc: pal.bg, pal, dna, hl: hlG };
}
function pickVariant(kind, seq) {
  const b = P.cur.brand, strict = b.strictness == null ? 80 : b.strictness; if (strict >= 55) return 'dark'; const pool = ['dark', 'grad', 'accent', 'light']; return pool[(seq * 7 + kind.length) % pool.length]; // luźniejsza identyfikacja: więcej wariantów
}
// Automatyczne wyróżnienie końcówki tytułu gradientem (gdy autor nie wstawił znaczników)
function autoHL(s) {
  s = String(s || ''); if (/[*~]/.test(s)) return s; const lines = s.split('\n'), last = lines.pop().trim().split(/\s+/).filter(Boolean), n = last.length; if (n < 2) return s; const k = n <= 3 ? 1 : n <= 5 ? 2 : 3, a = last.slice(0, n - k).join(' '), g = last.slice(n - k).join(' ');
  return [...lines, (a ? a + ' ' : '') + '*' + g + '*'].join('\n');
}
function makeScene(kind, c, fmt, seq) {
  const b = P.cur.brand, F = FORMATS[fmt] || FORMATS.post45, W = F.w, H = F.h, land = W / H > 1.4, u = land ? H / 1350 : W / 1080, tall = H / W > 1.5; seq = seq || 0; c = c || {};
  const th = themeFor(c.theme || pickVariant(kind, seq), seq), pal = th.pal, dna = th.dna, strict = b.strictness == null ? 80 : b.strictness, loose = strict < 40; _hl = th.hl;
  const hf = loose && seq % 3 === 1 ? b.bodyFont : b.headingFont, bf = b.bodyFont, m = (land ? 110 : 90) * u, cw = Math.min(W - 2 * m, (land ? 1180 : 960) * u), cx = m + cw / 2, handle = c.handle != null ? c.handle : b.handle;
  const top = tall ? SAFE.top : 150 * u, bot = tall ? H - SAFE.bottom : H - 200 * u, footY = H - 105 * u, glass = dna.glass !== false;
  const sc = { w: W, h: H, bg: jclone(th.bg), layers: [] }, L = sc.layers, post = !tall && c.nofoot !== true;
  const T = (s, o) => TXT(s, Object.assign({ x: cx, w: cw, font: bf, align: 'left', color: th.fg }, o));
  const title = (s, o) => { const t = String(s || ''), n = t.replace(/[*~]/g, '').length, size = n <= 14 ? 150 : n <= 26 ? 128 : n <= 42 ? 110 : n <= 70 ? 94 : 80; return T(th.v === 'accent' ? t : autoHL(t), Object.assign({ size: size * u, font: hf, weight: dna.titleW || 800, italic: dna.italic !== false, upper: dna.caps !== false, lh: 1.04, name: 'Tytuł' }, o)); };
  const body = (s, o) => T(s, Object.assign({ size: 42 * u, weight: 400, lh: 1.38, name: 'Treść' }, o));
  const key = (s, o) => T(s, Object.assign({ size: 42 * u, weight: 500, lh: 1.38, color: th.vi, name: 'Wniosek' }, o));
  const note = (s, o) => T(s, Object.assign({ size: 28 * u, weight: 400, lh: 1.35, color: th.mut, name: 'Notka' }, o));
  const grad = (o) => Object.assign({ stops: gradStops(pal), gAngle: 0 }, o); const dkGrad = th.v === 'accent' || th.light;
  const gcard = (x, y, w, h, o) => SHP('rect', Object.assign({ x, y, w, h, r: 34 * u, fill: A(th.light ? '#000000' : '#FFFFFF', 0.05), glass: glass && !th.light, stroke: { w: 2 * u, c: A(th.light ? '#000000' : '#FFFFFF', 0.12) }, name: 'Karta (szkło)' }, o));
  const arrow = (x1, y1, x2, y2, o) => { o = o || {}; const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), ang = Math.atan2(dy, dx) * 180 / Math.PI, hs = 30 * u, ux = dx / len, uy = dy / len, col = o.c || th.ac, mid = len - hs;
    return [SHP('rect', { x: x1 + ux * mid / 2, y: y1 + uy * mid / 2, w: mid + 2 * u, h: 5 * u, r: 2.5 * u, fill: col, rot: ang, name: 'Strzałka' }), SHP('tri', { x: x2 - ux * hs / 2, y: y2 - uy * hs / 2, w: hs, h: hs * 0.95, fill: col, rot: ang, name: 'Grot' })]; };
  const pill = (txt, x, y) => { const size = (tall ? 32 : 24) * u, ls = 3.2 * u, tw = measureW(String(txt).toUpperCase(), { font: bf, size, weight: 600, ls }), pw = tw + 48 * u, ph = (tall ? 76 : 58) * u;
    return [SHP('rect', { x: x + pw / 2, y, w: pw, h: ph, r: ph / 2, fill: A(th.ac, 0.1), stroke: { w: 2 * u, c: A(th.ac, 0.7) }, name: 'Pigułka' }), TXT(txt, { x: x + pw / 2, y, w: pw + 20 * u, size, font: bf, weight: 600, color: th.ac, upper: true, ls, name: 'Etykieta' })]; };
  const tagItems = () => (c.tag ? pill(c.tag, m, top - (tall ? 0 : 0) + 20 * u) : []);
  const progress = () => { if (dna.progress === false || !(c.total > 1) || c.idx == null || tall) return; const n = Math.min(c.total, 12), gap = 10 * u, w = (cw - gap * (n - 1)) / n, on = Math.floor(c.idx * n / c.total);
    for (let i = 0; i < n; i++) L.push(i <= on ? SHP('rect', grad({ x: m + w / 2 + i * (w + gap), y: 92 * u, w, h: 9 * u, r: 4.5 * u, shadow: { c: A(pal.a, 0.6), b: 16 * u }, name: 'Postęp ' + (i + 1) })) : SHP('rect', { x: m + w / 2 + i * (w + gap), y: 92 * u, w, h: 9 * u, r: 4.5 * u, fill: A(th.light ? '#000000' : '#FFFFFF', 0.14), name: 'Postęp ' + (i + 1) })); };
  const foot = () => { if (!post) return; const lgY = footY;
    if (b.logos && b.logos[0]) { const lg = mkLayer('image', { x: m + 33 * u, y: lgY, w: 66 * u, h: 66 * u, name: 'Logo' }); lg.img.assetId = b.logos[0]; lg.img.fit = 'contain'; L.push(lg); }
    const mid = c.foot != null ? c.foot : kind === 'cta' && b.site ? b.site : (c.total > 1 && c.idx != null ? `${c.idx + 1} / ${c.total}` : ''); if (mid) L.push(TXT(mid, { x: W / 2 - 10 * u, y: lgY, w: 420 * u, size: 28 * u, font: bf, weight: 500, color: th.mut, name: 'Numer slajdu' }));
    if (handle) L.push(TXT(handle, { x: W - m - 200 * u, y: lgY, w: 400 * u, size: 28 * u, font: bf, weight: 500, color: th.mut, align: 'right', name: 'Uchwyt konta' })); };
  const photoTop = () => { // zdjęcie u góry z wtopieniem w tło (jak okładka karuzeli)
    const ph = H * 0.66, im = mkLayer('image', { x: W / 2, y: ph / 2, w: W, h: ph, name: 'Zdjęcie' }); im.img.assetId = c.assetId; im.img.fit = 'cover'; im.img.b = 0.85;
    L.push(im, SHP('rect', { x: W / 2, y: ph - H * 0.17, w: W, h: H * 0.34, fill: A(pal.bg, 0), fill2: pal.bg, gAngle: 90, name: 'Wtopienie' })); };
  const sw = (hot) => ({ stops: hot ? gradStops(pal) : null, fill: hot ? pal.a : A('#FFFFFF', 0.06) });
  const mo = !!c.motion, gs = gradStops(pal), gc1 = gs[0][1], gc2 = gs[gs.length - 1][1]; // mo = scena trafia na oś czasu rolki (animacje, licznik); bez tego slajd jest „w spoczynku”
  const fxL = (fk, o) => { const l = mkLayer('fx', { x: o.x, y: o.y, w: o.w, h: o.h, name: o.name || 'Efekt' }); Object.assign(l.fx, { kind: fk, c1: o.c1 || gc1, c2: o.c2 || gc2, c3: o.c3 || 'rgba(255,255,255,0.14)', n: o.n || 3, spd: o.spd || 1 }); for (const k of ['lit', 'cols', 'dl', 'p', 'rows', 'glyph', 'mini', 'disc', 'from', 'to', 'd']) if (o[k] != null) l.fx[k] = o[k]; if (o.op != null) l.op = o.op; return l; };
  const anm = (l, p, d, dl, e, loop) => { if (!mo) return l; l.keep = true; l.anim.in = { p, d, dl, e: e || 'outCubic', dir: 'bottom' }; if (loop) l.anim.loop = loop; return l; };
  const cnt = (l) => { if (mo) l.text.count = { d: 1.4, dl: 0.25 }; return l; };
  const lpill = (txt, xc, y, sz) => { const ls = 3.6 * u, tw = measureW(String(txt).toUpperCase(), { font: bf, size: sz, weight: 700, ls }), pw = tw + 64 * u, ph = sz * 2.1, a = SHP('rect', { x: xc, y, w: pw, h: ph, r: ph / 2, fill: A(th.ac, 0.14), stroke: { w: 2.5 * u, c: A(th.ac, 0.8) }, name: 'Pigułka' }), t = TXT(txt, { x: xc, y, w: pw + 30 * u, size: sz, font: bf, weight: 700, color: th.ac, upper: true, ls, name: 'Etykieta' });
    if (mo) { anm(a, 'reveal', 0.5, 0.35); a.anim.in.dir = 'left'; anm(t, 'fade', 0.4, 0.5); } return [a, t]; };
  const gfx = (g, x, y, d, o) => { o = o || {}; const l = fxL('glyph', { x, y, w: d, h: d, c1: pal.a, c2: pal.v, c3: gc2, glyph: g, mini: o.mini, disc: o.disc, from: o.from, to: o.to, dl: o.dl, d: o.d, name: o.name || (o.mini ? 'Ikona (chip)' : 'Ilustracja') }); if (mo) anm(l, 'pop', o.mini ? 0.45 : 0.7, o.at == null ? 0.05 : o.at, 'outBack', o.mini ? null : { p: 'float', amp: 0.8, spd: 0.8 }); return l; };
  let items;
  progress();
  if (mo) L.push(fxL('particles', { x: W / 2, y: H / 2, w: W, h: H, n: 26, c1: gc1, c2: pal.v, c3: '#FFFFFF', spd: 0.7, op: 0.38, name: 'Cząsteczki' }));
  if (kind === 'cover') {
    if (c.assetId) photoTop();
    const hasN = c.num != null && !c.assetId, dg = hasN && c.dots && c.dots.n ? c.dots : null; items = [];
    if (hasN) { const nl = String(c.num).length, nm = cnt(T(String(c.num), { size: (nl <= 2 ? (dg ? 300 : 400) : nl <= 4 ? (dg ? 250 : 310) : 220) * u * (dg && !tall ? 0.7 : 1), font: hf, weight: 900, italic: true, allg: true, align: 'center', lh: 1, glow: { b: 70 * u, c: A(pal.a, 0.45) }, name: 'Liczba' })); anm(nm, 'zoom', 0.6, 0.05, 'outBack', { p: 'pulse', amp: 0.5, spd: 0.7 }); items.push(nm); if (c.unit) items.push(anm(T(c.unit, { size: (dg ? (tall ? 72 : 56) : 84) * u, font: hf, weight: 800, italic: true, upper: true, align: 'center', lh: 1.05, name: 'Jednostka' }), 'rise', 0.6, 0.55)); }
    items.push(title(c.title || 'Tytuł, który zatrzymuje kciuk', hasN ? { align: 'center' } : {})); if (c.text) items.push(body(c.text, { size: 46 * u, color: th.fg, align: hasN ? 'center' : 'left' }));
    const dcols = dg ? (dg.n > 36 ? 9 : dg.n > 20 ? 8 : 6) : 0, drows = dg ? Math.ceil(dg.n / dcols) : 0, dcell = dg ? Math.min(cw / dcols, (tall ? 92 : 58) * u) : 0, dH = drows * dcell;
    L.push(...tagItems()); stack(items, top + (c.tag ? 90 * u : 0), bot - (dg ? dH + 36 * u : 0), 36 * u, c.assetId ? 1 : hasN ? (dg ? 0.2 : 0.45) : 0.58); L.push(...items);
    if (dg) { const dl = fxL('dots', { x: cx, y: bot - dH / 2, w: dcell * dcols, h: dH, n: dg.n, lit: dg.lit == null ? dg.n : dg.lit, cols: dcols, dl: 0.7, glyph: dg.glyph || 'doc', name: 'Siatka ikon' }); anm(dl, 'fade', 0.3, 0.6); L.push(dl); }
    if (c.total > 1 && !tall) L.push(...arrow(W - m - 150 * u, bot + 8 * u, W - m - 20 * u, bot + 8 * u, { c: th.ac }), TXT('Przesuń', { x: W - m - 300 * u, y: bot + 8 * u, w: 200 * u, size: 30 * u, font: bf, weight: 600, color: th.ac, align: 'right', name: 'Przesuń' }));
    foot();
  } else if (kind === 'point') {
    items = [title(c.title || 'Najważniejsza myśl')]; items[0].text.size = Math.round((String(c.title || '').length > 40 ? 84 : 104) * u);
    if (c.text) items.push(body(c.text)); if (c.key) items.push(key(c.key)); if (c.note) items.push(note(c.note, { name: 'Źródło' }));
    L.push(...tagItems()); stack(items, top + (c.tag ? 70 * u : 0), bot, 38 * u, tall ? 0.4 : 0.06); L.push(...items); foot();
  } else if (kind === 'list') {
    const its = (c.items && c.items.length ? c.items : ['Pierwszy punkt', 'Drugi punkt', 'Trzeci punkt']).slice(0, 6), t = title(c.title || 'Lista'); t.text.size = Math.round(100 * u); const hT = measureH(t); t.y = top + hT / 2; L.push(...tagItems(), t); let y = top + hT + 56 * u;
    its.forEach((s, i) => { const tx = T(s, { x: m + 100 * u + (cw - 100 * u) / 2, w: cw - 100 * u, size: 40 * u, weight: 500, lh: 1.3, name: 'Pozycja ' + (i + 1) }), h = measureH(tx);
      L.push(TXT(String(i + 1), { x: m + 45 * u, y: y + 30 * u, w: 90 * u, size: 66 * u, font: hf, weight: 800, italic: true, allg: true, align: 'left', lh: 1, name: 'Nr ' + (i + 1) })); tx.y = y + Math.max(h, 60 * u) / 2; tx.x = m + 100 * u + (cw - 100 * u) / 2; L.push(tx); y += Math.max(h, 60 * u) + 34 * u; });
    if (c.key) { const k = key(c.key); stack([k], y + 10 * u, bot, 0, 0); L.push(k); } foot();
  } else if (kind === 'quote') {
    const q = T('„', { size: 300 * u, font: hf, weight: 900, italic: true, allg: true, op: 0.9, lh: 1, w: 300 * u, x: m + 150 * u, y: top + 90 * u, name: 'Cudzysłów' }), t = T(c.title || 'Cytat, który warto zapamiętać.', { size: (String(c.title || '').length > 90 ? 70 : 88) * u, font: hf, weight: 800, italic: true, lh: 1.08, name: 'Cytat' }); items = [t];
    if (c.author) items.push(T('— ' + c.author, { size: 38 * u, weight: 600, color: th.vi, name: 'Autor' })); stack(items, top + 300 * u, bot, 44 * u, 0.1); L.push(q, ...items); foot();
  } else if (kind === 'stat') {
    const n = T(String(c.num != null ? c.num : '73%'), { size: 330 * u, font: hf, weight: 900, italic: true, allg: true, lh: 1, glow: { b: 70 * u, c: A(pal.a, 0.45) }, name: 'Liczba' }); items = [n, title(c.title || 'Co oznacza ta liczba', { size: 80 * u })];
    if (c.text) items.push(body(c.text, { color: th.mut, name: 'Komentarz' })); L.push(...tagItems()); stack(items, top + (c.tag ? 70 * u : 0), bot, 30 * u, 0.4); L.push(...items); foot();
  } else if (kind === 'photo') {
    if (c.assetId) sc.bg = { type: 'image', assetId: c.assetId, c1: '#000', dark: 0.12 }; const g = SHP('rect', { x: W / 2, y: H * 0.74, w: W, h: H * 0.52, fill: A(pal.bg, 0), fill2: A(pal.bg, 0.94), gAngle: 90, name: 'Przyciemnienie' });
    items = [title(c.title || 'Tytuł na zdjęciu', { color: '#ffffff' })]; if (c.text) items.push(body(c.text, { color: '#EEF1F4' })); L.push(g); stack(items, H * 0.5, bot, 30 * u, 1); L.push(...items); foot();
  } else if (kind === 'steps') {
    const its = (c.items && c.items.length ? c.items : ['Pierwszy krok', 'Drugi krok', 'Trzeci krok']).slice(0, 4), n = its.length, t = title(c.title || 'Stopnie'); t.text.size = Math.round(100 * u); const hT = measureH(t); t.y = top + hT / 2; L.push(...tagItems(), t);
    const extra = [c.text ? body(c.text, { size: 38 * u, color: th.vi }) : null, c.note ? note(c.note) : null].filter(Boolean), exH = extra.reduce((a, l) => a + measureH(l) + 20 * u, 0), yb = bot - exH, maxH = Math.min(520 * u, yb - (top + hT + 60 * u)), gap = 22 * u, bw = (cw - gap * (n - 1)) / n;
    its.forEach((s, i) => { const h = maxH * (0.46 + 0.54 * (n > 1 ? i / (n - 1) : 1)), x = m + bw / 2 + i * (bw + gap), c1 = mix(pal.a, pal.b, i / n * 0.9), c2 = mix(pal.a, pal.b, Math.min(1, (i + 1) / n * 0.9 + 0.1));
      L.push(SHP('rect', { x, y: yb - h / 2, w: bw, h, r: 24 * u, fill: c2, fill2: c1, gAngle: 90, name: 'Słupek ' + (i + 1) }), TXT(String(i + 1), { x: x - bw / 2 + 68 * u, y: yb - h + 56 * u, w: 100 * u, size: 70 * u, font: hf, weight: 900, italic: true, color: pal.on, align: 'left', lh: 1, name: 'Nr ' + (i + 1) }));
      const cap = TXT(s, { x, w: bw - 36 * u, size: 29 * u, font: bf, weight: 600, color: pal.on, align: 'left', lh: 1.2, name: 'Opis ' + (i + 1) }); cap.y = yb - 22 * u - measureH(cap) / 2; L.push(cap); });
    stack(extra, yb + 20 * u, bot + 20 * u, 20 * u, 0); L.push(...extra); foot();
  } else if (kind === 'flow') {
    const nd = (c.nodes && c.nodes.length >= 4 ? c.nodes : ['Ruch, który boli', 'Lęk', 'Unik', 'Ulga']).slice(0, 4), t = title(c.title || 'Schemat'); t.text.size = Math.round(100 * u); const hT = measureH(t); t.y = top + hT / 2; L.push(...tagItems(), t);
    const gx = 150 * u, nw = (cw - gx) / 2, nh = 92 * u, y1 = top + hT + 90 * u, y2 = y1 + 270 * u, xl = m + nw / 2, xr = m + cw - nw / 2, pos = [[xl, y1], [xr, y1], [xr, y2], [xl, y2]], hot = c.hot == null ? 3 : c.hot;
    nd.forEach((s, i) => { const [x, y] = pos[i], h = i === hot; L.push(h ? SHP('rect', grad({ x, y, w: nw, h: nh, r: 22 * u, shadow: { c: A(pal.a, 0.45), b: 30 * u }, name: 'Węzeł ' + (i + 1) })) : gcard(x, y, nw, nh, { r: 22 * u, stroke: { w: 2.5 * u, c: A(pal.a, 0.55) }, name: 'Węzeł ' + (i + 1) }), TXT(s, { x, y, w: nw - 30 * u, size: 34 * u, font: bf, weight: 600, color: h ? pal.on : th.fg, name: 'Etykieta ' + (i + 1) })); });
    const pd = 16 * u; L.push(...arrow(xl + nw / 2 + pd, y1, xr - nw / 2 - pd, y1), ...arrow(xr, y1 + nh / 2 + pd, xr, y2 - nh / 2 - pd), ...arrow(xr - nw / 2 - pd, y2, xl + nw / 2 + pd, y2), ...arrow(xl, y2 - nh / 2 - pd, xl, y1 + nh / 2 + pd));
    items = [c.text ? body(c.text, { color: th.fg }) : null, c.key ? key(c.key) : null].filter(Boolean); stack(items, y2 + nh / 2 + 50 * u, bot + 20 * u, 26 * u, 0); L.push(...items); foot();
  } else if (kind === 'chips') {
    const its = (c.items && c.items.length ? c.items : ['Pierwszy ruch', 'Drugi ruch', 'Trzeci ruch']).slice(0, 12), t = title(c.title || 'Lista rośnie'); t.text.size = Math.round(100 * u); const hT = measureH(t); t.y = top + hT / 2; L.push(...tagItems(), t);
    const hot = c.hot == null ? its.length - 1 : c.hot, ch = 66 * u, gap = 16 * u; let x = m, y = top + hT + 70 * u;
    its.forEach((s0, i) => { const struck = /^[-~]/.test(s0), s = struck ? s0.slice(1).trim() : s0, o = { font: bf, size: 31 * u, weight: 500 }, w = measureW(s, o) + 56 * u; if (x + w > m + cw + 1) { x = m; y += ch + gap; }
      const h = i === hot; L.push(SHP('rect', { x: x + w / 2, y: y + ch / 2, w, h: ch, r: ch / 2, fill: h ? A(pal.a, 0.14) : A(th.light ? '#000000' : '#FFFFFF', 0.05), stroke: { w: 2 * u, c: h ? A(pal.a, 0.85) : A(th.light ? '#000000' : '#FFFFFF', 0.13) }, name: 'Chip ' + (i + 1) }), TXT(s, { x: x + w / 2, y: y + ch / 2, w: w + 20 * u, size: o.size, font: bf, weight: 500, color: struck ? th.mut : th.fg, name: 'Chip tekst ' + (i + 1) }));
      if (struck) L.push(SHP('rect', { x: x + w / 2, y: y + ch / 2, w: w - 52 * u, h: 3 * u, fill: th.mut, name: 'Przekreślenie' })); x += w + gap; });
    items = [c.text ? body(c.text) : null, c.key ? key(c.key) : null].filter(Boolean); stack(items, y + ch + 60 * u, bot + 20 * u, 28 * u, 0); L.push(...items); foot();
  } else if (kind === 'meter') {
    const t = title(c.title || 'Zmierz to'); t.text.size = Math.round(100 * u); const hT = measureH(t); t.y = top + hT / 2; L.push(...tagItems(), t); const pre = c.text ? body(c.text, { size: 40 * u }) : null; let y = top + hT + 36 * u; if (pre) { stack([pre], y, y + 400 * u, 0, 0); L.push(pre); y += measureH(pre) + 56 * u; }
    L.push(T(c.label || 'PRZYKŁAD', { x: cx, y: y + 12 * u, size: 24 * u, weight: 600, ls: 3.2 * u, color: th.mut, upper: true, name: 'Etykieta sekcji' })); y += 56 * u;
    const bars = (c.items && c.items.length ? c.items : ['Przed|7|10', 'Po 5 powtórzeniach|4|10']).slice(0, 4);
    bars.forEach((s, i) => { const [lab, v, mx, txt] = String(s).split('|'), vt = txt && txt.trim() ? txt.trim() : `${v}/${mx || 10}`, vl = vt.length > 9, val = parseFloat(v) || 0, max = parseFloat(mx) || 10, fw = Math.max(26 * u, cw * clamp(val / max, 0, 1));
      L.push(T(lab, { size: 31 * u, weight: 500, color: th.mut, y: y + 18 * u, name: 'Etykieta ' + (i + 1) }), TXT(vt, { x: m + cw - (vl ? 230 : 120) * u, y: y + (vl ? 24 : 14) * u, w: (vl ? 460 : 240) * u, size: (vl ? 36 : 54) * u, font: hf, weight: 800, italic: true, color: th.fg, align: 'right', lh: 1, name: 'Wartość ' + (i + 1) }));
      y += 56 * u; L.push(SHP('rect', { x: cx, y: y + 10 * u, w: cw, h: 20 * u, r: 10 * u, fill: A(th.light ? '#000000' : '#FFFFFF', 0.09), name: 'Tor ' + (i + 1) }), SHP('rect', grad({ x: m + fw / 2, y: y + 10 * u, w: fw, h: 20 * u, r: 10 * u, shadow: { c: A(pal.a, 0.5), b: 18 * u }, name: 'Pasek ' + (i + 1) }))); y += 78 * u; });
    if (c.key) { const k = key(c.key, { weight: 600 }); stack([k], y + 20 * u, bot + 20 * u, 0, 0); L.push(k); } foot();
  } else if (kind === 'recap') {
    const its = (c.items && c.items.length ? c.items : ['Pierwsza rzecz', 'Druga rzecz', 'Trzecia rzecz', 'Czwarta rzecz']).slice(0, 6), t = title(c.title || (its.length + ' rzeczy do zapisania')); t.text.size = Math.round(100 * u); const hT = measureH(t); t.y = top + hT / 2; L.push(...tagItems(), t); let y = top + hT + 56 * u;
    its.forEach((s, i) => { const tx = T(s, { x: m + 90 * u + (cw - 90 * u) / 2, w: cw - 90 * u, size: 37 * u, weight: 400, lh: 1.25, name: 'Pozycja ' + (i + 1) }), h = Math.max(measureH(tx), 56 * u);
      L.push(TXT(String(i + 1), { x: m + 40 * u, y: y + 28 * u, w: 80 * u, size: 62 * u, font: hf, weight: 800, italic: true, allg: true, align: 'left', lh: 1, name: 'Nr ' + (i + 1) })); tx.y = y + h / 2; L.push(tx); y += h + 28 * u; });
    if (c.text || c.cta) { const tx = c.text ? body(c.text, { x: cx, w: cw - 80 * u, size: 36 * u, lh: 1.3, name: 'Treść karty' }) : null, hb = tx ? measureH(tx) : 0, bh = c.cta ? 84 * u : 0, ch = 60 * u + hb + (tx && c.cta ? 34 * u : 0) + bh, cy = Math.min(bot - ch / 2 + 20 * u, y + 20 * u + ch / 2);
      L.push(gcard(cx, cy, cw, ch)); let yy = cy - ch / 2 + 30 * u; if (tx) { tx.y = yy + hb / 2; tx.x = cx; L.push(tx); yy += hb + 34 * u; }
      if (c.cta) { const bw = measureW(c.cta, { font: bf, size: 31 * u, weight: 700 }) + 70 * u; L.push(SHP('rect', grad({ x: m + 40 * u + bw / 2, y: yy + bh / 2, w: bw, h: bh, r: bh / 2, name: 'Przycisk' })), TXT(c.cta, { x: m + 40 * u + bw / 2, y: yy + bh / 2, w: bw + 20 * u, size: 31 * u, font: bf, weight: 700, color: pal.on, name: 'Tekst przycisku' })); } }
    foot();
  } else if (kind === 'bignum') { // wielka liczba z ilustracją: pierścień z licznikiem (%), tłum postaci (osoby), kropki, chipy z ikonami
    const raw = String(c.num != null ? c.num : '43'), nl = raw.length, k = tall ? 1 : 0.8, ring = c.ring != null ? clamp(parseFloat(c.ring) || 0, 0, 100) : null, crowd = c.crowd || null, dots = !ring && ring !== 0 && !crowd && c.dots && c.dots.n ? c.dots : null, chips = (c.chips || []).slice(0, 6), RD = (tall ? 780 : 580) * u, gap = 26 * u, hasRing = ring != null;
    const nsz = hasRing ? RD * (nl <= 3 ? 0.25 : 0.2) : crowd ? (nl <= 3 ? 300 : 240) * u * k : (nl <= 3 ? (dots ? 330 : 400) : nl <= 5 ? 320 : 260) * u * (tall ? 1 : 0.78);
    const nm = cnt(T(raw, { size: nsz, font: hf, weight: 900, italic: true, allg: true, align: 'center', lh: 1, glow: { b: 70 * u, c: A(pal.a, 0.45) }, name: 'Liczba' })); anm(nm, 'zoom', 0.6, 0.05, 'outBack', { p: 'pulse', amp: 0.5, spd: 0.7 });
    items = hasRing ? [] : [nm]; if (c.title) items.push(title(c.title, { size: (String(c.title).length > 22 ? 72 : 90) * u * k, align: 'center', name: 'Opis liczby' })); if (c.text) items.push(body(c.text, { align: 'center', color: th.mut, size: 44 * u * k, name: 'Komentarz' }));
    const sumH = items.map(measureH).reduce((a, b) => a + b, 0) + gap * Math.max(0, items.length - 1), avail = bot - top, chh = 96 * u * k, cg = 22 * u, pad = 36 * u * k, icd = 64 * u * k, o = { font: bf, size: 46 * u * k, weight: 600 }; let cols = 0, rows = 0, cell = 0, dh = 0, chRows = [], chH = 0;
    if (hasRing) dh = RD; else if (crowd) dh = (tall ? 560 : 400) * u;
    else if (dots) { const dn = dots.n; cols = dn > 60 ? 10 : dn > 30 ? 9 : dn > 12 ? 6 : 5; rows = Math.ceil(dn / cols); cell = Math.min(cw / cols, 98 * u * k, Math.max(30 * u, (avail - sumH - 130 * u) / rows)); dh = rows * cell + (dots.legend ? 64 * u : 0); }
    if (chips.length) { let row = [], rw = 0; chips.forEach((s0, i) => { const tw = measureW(String(s0).toUpperCase(), o), w = pad * 2 + icd + 24 * u * k + tw; if (row.length && rw + cg + w > cw) { chRows.push({ row, rw }); row = []; rw = 0; } rw += (row.length ? cg : 0) + w; row.push({ i, w, tw }); }); if (row.length) chRows.push({ row, rw }); chH = chRows.length * chh + (chRows.length - 1) * cg; }
    const total = sumH + (dh ? dh + 50 * u : 0) + (chips.length ? 56 * u + chH : 0), y0 = top + (c.tag ? 40 * u : 0) + Math.max(0, avail - total) * 0.42; L.push(...tagItems()); let yy = y0;
    if (hasRing) { const cy = yy + RD / 2, rg = fxL('ring', { x: cx, y: cy, w: RD, h: RD, c1: gc1, c2: gc2, c3: pal.v, p: ring, dl: 0.3, name: 'Pierścień (wskaźnik)' }); anm(rg, 'fade', 0.4, 0); nm.x = cx; nm.y = cy; L.push(rg, nm); yy += RD + 50 * u; stack(items, yy, yy + sumH, gap, 0); L.push(...items); yy += sumH; }
    else { stack(items, yy, yy + sumH, gap, 0); L.push(...items); yy += sumH + 50 * u;
      if (crowd) { const cr = fxL('crowd', { x: cx, y: yy + dh / 2, w: cw, h: dh, rows: tall ? 4 : 3, cols: tall ? 6 : 5, lit: crowd.lit || 0, name: 'Tłum (osoby)' }); anm(cr, 'fade', 0.4, 0.3); L.push(cr); yy += dh; }
      if (dots) { const dl = fxL('dots', { x: cx, y: yy + rows * cell / 2, w: cell * cols, h: rows * cell, n: dots.n, lit: dots.lit, cols, dl: 0.55, glyph: dots.glyph, name: 'Kropki' }); anm(dl, 'fade', 0.3, 0.45); L.push(dl); if (dots.legend) L.push(note(dots.legend, { x: cx, y: yy + rows * cell + 36 * u, align: 'center', size: 30 * u, name: 'Legenda' })); yy += dh; } }
    if (chips.length) { yy += (hasRing || crowd || dots ? 6 : 0) * u + 50 * u; chRows.forEach((r, ri) => { let x = cx - r.rw / 2; r.row.forEach(({ i, w, tw }) => { const yc = yy + ri * (chh + cg) + chh / 2, box = SHP('rect', { x: x + w / 2, y: yc, w, h: chh, r: chh / 2, fill: A(pal.a, 0.12), stroke: { w: 2.5 * u, c: A(pal.a, 0.75) }, name: 'Chip ' + (i + 1) }), ic = gfx(glyphFor(chips[i], 'check'), x + pad + icd / 2, yc, icd * 1.75, { mini: true, at: 0.95 + i * 0.18 }), tx = TXT(chips[i], { x: x + pad + icd + 24 * u * k + tw / 2, y: yc, w: tw + 40 * u, size: 46 * u * k, font: bf, weight: 600, color: th.fg, upper: true, name: 'Chip tekst ' + (i + 1) }); anm(box, 'pop', 0.45, 0.9 + i * 0.18, 'outBack'); anm(tx, 'pop', 0.45, 0.95 + i * 0.18, 'outBack'); L.push(box, ic, tx); x += w + cg; }); }); }
    foot();
  } else if (kind === 'word') { // wielka ilustracja wektorowa (bateria, żarówka, tarcza…) + etykieta (temat) + duże hasło; ilustracja dobierana po słowach, można ją podać w c.glyph
    const hero = String(c.text ? c.text : c.title || 'Hasło'), lab = c.text ? c.title : '', g = c.glyph || glyphFor((c.title || '') + ' ' + (c.text || '')), d = (tall ? 760 : 540) * u, dv = d * 0.7, ht = title(hero, { align: 'center', name: 'Tytuł (hasło)' }); if (tall) ht.text.size = Math.round(ht.text.size * 1.12);
    const sz = 34 * u * (tall ? 1 : 0.8), lph = sz * 2.1, hH = measureH(ht), g1 = 14 * u, g2 = 54 * u, total = dv + (lab ? g1 + lph : 0) + g2 + hH + 60 * u, y0 = top + (c.tag ? 40 * u : 0) + Math.max(0, bot - top - total) * 0.4; let y = y0; L.push(...tagItems(), gfx(g, cx, y + dv / 2, d, g === 'battery' ? { from: 0.95, to: 0.07, dl: 0.7, d: 2.4 } : {})); y += dv;
    if (lab) { y += g1; L.push(...lpill(lab, cx, y + lph / 2, sz)); y += lph; } y += g2; ht.y = y + hH / 2; L.push(ht); y += hH + 40 * u;
    const ul = SHP('rect', grad({ x: cx, y, w: 240 * u, h: 11 * u, r: 5.5 * u, shadow: { c: A(pal.a, 0.6), b: 22 * u }, name: 'Akcent' })); if (mo) { anm(ul, 'reveal', 0.7, 1.2); ul.anim.in.dir = 'left'; } L.push(ul); foot();
  } else { // cta
    const dB = 640 * u, dv = dB * 0.8, t = title(c.title || 'Zapisz ten post i wróć do niego', tall ? { align: 'center' } : {}); items = [t]; if (c.text) items.push(body(c.text, { size: 44 * u, align: tall ? 'center' : 'left' })); L.push(...tagItems()); if (tall) L.push(gfx('plane', cx, top + dv / 2 - 20 * u, dB, { disc: true })); stack(items, top + (tall ? dv + 20 * u : c.tag ? 70 * u : 0), bot - 220 * u, 36 * u, tall ? 0.1 : 0.12); L.push(...items);
    if (!tall) { const yb = Math.max(...items.map((l) => l.y + measureH(l) / 2)), yt = bot - 60 * u - 58 * u - 20 * u, sp = yt - yb; if (sp > 240 * u) L.push(gfx('plane', cx, yb + sp / 2, Math.min(560 * u, sp * 1.3), { disc: true })); }
    const bw = Math.min(cw, measureW(c.cta || 'Obserwuj po więcej', { font: bf, size: 40 * u, weight: 800 }) + 120 * u), bx = tall ? cx : m + bw / 2, by = bot - 60 * u, bs = SHP('rect', grad({ x: bx, y: by, w: bw, h: 116 * u, r: 58 * u, shadow: { c: A(pal.a, 0.5), b: 40 * u }, name: 'Przycisk' })), bt = TXT(c.cta || 'Obserwuj po więcej', { x: bx, y: by, w: bw, size: 40 * u, font: bf, weight: 800, color: pal.on, name: 'Tekst przycisku' }); anm(bs, 'zoom', 0.5, 0.9, 'outBack', { p: 'pulse', amp: 1.4, spd: 1.2 }); anm(bt, 'fade', 0.4, 1.0, 'outCubic', { p: 'pulse', amp: 1.4, spd: 1.2 }); L.push(bs, bt);
    foot();
  }
  return sc;
}
// przykładowa treść do podglądu szablonów (motyw: powrót do ruchu po kontuzji)
const TPL_SAMPLE = {
  cover: { tag: 'Psychologia sportu', title: 'Po kontuzji boisz się ćwiczenia?', text: 'To nie słabość… to mechanizm', total: 9, idx: 0 },
  point: { title: 'Wracasz do treningu', text: 'Chcesz wykonać ruch, który znasz.\nZaczynasz mimo niechęci… brzuch się zaciska, jest ciężko.\n\nZamieniasz ćwiczenie na łatwiejsze – napięcie znika.', key: 'Mózg notuje: ulga to znak, że zrobiłeś dobrze', total: 9, idx: 2 },
  list: { title: '3 nawyki na dziś', items: ['Szklanka wody po przebudzeniu', '10 minut spaceru', 'Ostatni posiłek 3 h przed snem'], key: 'Zacznij od jednego, resztę dodasz za tydzień', total: 9, idx: 3 },
  quote: { title: 'Konsekwencja bije motywację.', author: 'Michał', total: 9, idx: 4 },
  stat: { num: '73%', title: 'osób rezygnuje po 3 tygodniach', text: 'dlatego plan musi być prosty', total: 9, idx: 4 },
  photo: { title: 'Trening zaczyna się w głowie', text: 'Zdjęcie dodasz w edytorze', total: 9, idx: 5 },
  steps: { title: '3 stopnie powrotu', items: ['Zielone światło od lekarza lub fizjo', 'Mały zakres, lekki ciężar', 'Dokładasz, gdy poprzedni nudzi'], text: 'Od poziomu 2 przekraczasz zakres dopiero, gdy wcześniejszy etap odczuwasz jako opanowany.', total: 9, idx: 6 },
  flow: { title: 'Ulga to nagroda', nodes: ['Ruch, który boli', 'Lęk', 'Unik', 'Ulga'], text: 'Mózg powtarza to, po czym przychodzi ulga', key: 'Dlatego następnym razem unik przychodzi szybciej', total: 9, idx: 3 },
  chips: { title: 'Lista rośnie', items: ['~Ten jeden ruch', '~Wyskoki', '~Martwy ciąg', 'Bieg', 'Podciąganie', 'Przysiad', 'Pompki'], text: 'Zaczyna się od jednego ruchu…\n\nza miesiąc dochodzi drugi, potem trzeci.', key: 'Wkrótce plan układa strach, a nie Ty…', total: 9, idx: 5 },
  meter: { title: 'Zmierz strach', text: 'Przed ruchem oceń lęk od 0 do 10.\nPo serii oceń jeszcze raz…', items: ['Przed|7|10', 'Po 5 powtórzeniach|4|10'], key: 'Liczba to dowód – którego unikanie Ci odbierało :)', total: 9, idx: 7 },
  recap: { title: '4 rzeczy do zapisania', items: ['Ulga to nagroda, więc **mózg** ją **powtarza**', 'Unikanie **podtrzymuje** lęk', 'Wracaj stopniami, od najłatwiejszego', 'Mierz strach **liczbą**, nie opinią'], text: 'Napisz w komentarzu ruch, który budzi obawy.', cta: 'jaki ruch budzi obawy u Ciebie?', total: 9, idx: 8 },
  cta: { title: 'Zapisz ten post', text: 'Przyda się, gdy zabraknie motywacji', cta: 'Obserwuj po więcej', total: 9, idx: 8 },
  bignum: { num: '17%', title: 'Strach przed błędem', dots: { n: 100, lit: 17, legend: '1 kropka = 1%' }, total: 9, idx: 4 },
  word: { title: 'Wypalenie', text: 'Przestaje ci zależeć', total: 9, idx: 2 },
};

// ── Sceny wideo: szablon → warstwy osi czasu (z animacjami) ──
function bgToLayer(bg, W, H, t0, t1) {
  let l; if (bg.type === 'image') { l = mkLayer('image', { x: W / 2, y: H / 2, w: W, h: H, name: 'Tło (obraz)' }); l.img.assetId = bg.assetId; l.img.fit = 'cover'; l.anim.loop = { p: 'kenburns', amp: 1, spd: 1 }; }
  else if (bg.type === 'glow') { l = mkLayer('fx', { x: W / 2, y: H / 2, w: W, h: H, name: 'Tło (poświata)' }); l.fx.kind = 'nightglow'; l.fx.bg = jclone(bg); l.fx.spd = 1; }
  else if (bg.type === 'grad' || bg.type === 'agrad') { l = mkLayer('shape', { x: W / 2, y: H / 2, w: W, h: H, name: 'Tło (gradient)' }); l.shape.fill = bg.c1; l.shape.fill2 = bg.c2; l.shape.gAngle = bg.angle || 90; }
  else { l = mkLayer('shape', { x: W / 2, y: H / 2, w: W, h: H, name: 'Tło' }); l.shape.fill = bg.c1; }
  l.track = 'bg'; l.t0 = t0; l.t1 = t1; return l;
}
function animateLayers(layers, style, dur) {
  let i = 0;
  for (const l of layers) {
    if (l.track === 'bg') continue; const a = l.anim; if (l.keep) { a.out = { p: 'fade', d: 0.3, dl: 0, e: 'inCubic', dir: 'bottom' }; delete l.keep; continue; } i++; const dl = Math.min(0.1 * i, dur * 0.4);
    if (style === 'calm') a.in = { p: l.type === 'text' ? 'rise' : 'fade', d: 0.8, dl, e: 'outCubic', dir: 'bottom' };
    else if (style === 'punchy') a.in = { p: l.type === 'shape' ? 'reveal' : (l.type === 'text' && /Tytu|Wezw|Liczba|Cytat/.test(l.name) ? 'pop' : 'slide'), d: 0.55, dl, e: 'outBack', dir: i % 2 ? 'left' : 'right' };
    else a.in = { p: l.type === 'text' ? (/Tytu|Wezw|Cytat|Opis|Liczba/.test(l.name) ? 'words' : 'rise') : l.type === 'shape' ? 'reveal' : 'zoom', d: l.type === 'text' ? 0.9 : 0.6, dl, e: 'outCubic', dir: 'left' };
    a.out = { p: 'fade', d: 0.3, dl: 0, e: 'inCubic', dir: 'bottom' };
  }
  return layers;
}
function sceneToReel(kind, c, t0, dur, style, seq) { // zwraca warstwy z przesuniętym czasem
  const sc = makeScene(kind, Object.assign({}, c, { total: 0, idx: null, motion: true }), 'story', seq), t1 = t0 + dur, out = [];
  out.push(bgToLayer(sc.bg, sc.w, sc.h, t0, t1)); for (const l of sc.layers) { l.t0 = t0; l.t1 = t1; out.push(l); }
  animateLayers(out, style || 'dynamic', dur); return out;
}
