/* Moje rolki (v0.24): jedno okno ze WSZYSTKIMI rolkami ze wszystkich projektów zapisanych w tej przeglądarce.
   Miniatura, nazwa, czas, stan (wyeksportowana, na Drive), wyszukiwanie, jedno kliknięcie = otwarta rolka w Wideo. */
const REEL_THUMB_W = 108;
const whenText = (ts) => {
  const d = new Date(ts), n = new Date(), hm = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }), day0 = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((day0(n) - day0(d)) / 864e5);
  if (diff <= 0) return 'dziś ' + hm; if (diff === 1) return 'wczoraj ' + hm; if (diff < 7) return diff + ' dni temu'; return d.toLocaleDateString('pl-PL');
};
const pl = (n, a, b, c) => n + ' ' + (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? b : c);
const mmss = (s) => { const t = Math.round(s || 0); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
// podpis treści rolki: gdy się zmieni, miniatura jest rysowana od nowa
function reelSig(r) { const s = JSON.stringify([r.layers, r.audio, r.dur, r.bg]); let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return (r.layers || []).length + ':' + (r.audio || []).length + ':' + x; }
// moment, w którym widać najwięcej warstw (nie pierwsza klatka, która bywa pusta)
function reelBestTime(r) {
  const vis = (r.layers || []).filter((l) => !l.hide && l.type !== 'fx'), cand = new Set([0.6, 1.5, 3, 5]); for (const l of vis) cand.add(+(l.t0 + 0.9).toFixed(2));
  let best = 0.6, bs = -1; for (const t of [...cand].sort((a, b) => a - b)) { if (t > Math.max(0.1, (r.dur || 5) - 0.05)) continue; const s = vis.filter((l) => t >= l.t0 && t <= l.t1).length; if (s > bs) { bs = s; best = t; } }
  return Math.min(best, Math.max(0, (r.dur || 5) - 0.05));
}
// rysuje miniaturę poza ekranem, z klatką wideo (tymczasowe elementy video, zwalniane po użyciu)
async function reelThumbRender(r) {
  const k = REEL_THUMB_W / r.w, c = document.createElement('canvas'); c.width = REEL_THUMB_W; c.height = Math.round(r.h * k); const ts = reelBestTime(r), els = new Map(), urls = [];
  try {
    for (const l of (r.layers || []).slice().reverse()) {
      if (l.type !== 'video' || !l.video || !l.video.assetId || l.hide || ts < l.t0 || ts > l.t1 || els.size >= 3) continue;
      const b = await Assets.blob(l.video.assetId); if (!b) continue; const u = URL.createObjectURL(b); urls.push(u);
      const el = document.createElement('video'); el.muted = true; el.playsInline = true; el.preload = 'auto'; el.src = u;
      await new Promise((res) => { el.onloadeddata = res; el.onerror = res; setTimeout(res, 5000); }); if (!el.videoWidth) continue;
      const want = Math.max(0, (l.video.in || 0) + (ts - l.t0) * (l.video.speed || 1)), tt = Math.min(want, Math.max(0, (el.duration || want) - 0.05));
      if (Math.abs(el.currentTime - tt) > 0.02) await new Promise((res) => { el.onseeked = res; setTimeout(res, 3000); el.currentTime = tt; });
      els.set(l.id, el);
    }
    await preloadScene(r); const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.scale(k, k); drawScene(x, r, ts, { video: (l) => els.get(l.id) || null });
  } finally { for (const el of els.values()) { try { el.removeAttribute('src'); el.load(); } catch (e) { /* element i tak znika */ } } urls.forEach((u) => URL.revokeObjectURL(u)); }
  return c.toDataURL('image/jpeg', 0.62);
}
async function reelThumbSave(p, rid, rec) {
  if (P.cur && P.cur.id === p.id) { (P.cur.thumbs = P.cur.thumbs || {})[rid] = rec; try { await DBI.put('projects', P.cur); } catch (e) { /* zapisze się przy następnym autozapisie */ } return; }
  const fresh = await DBI.get('projects', p.id); if (!fresh) return; (fresh.thumbs = fresh.thumbs || {})[rid] = rec; await DBI.put('projects', fresh);
}
async function openReel(p, r) {
  await saveNow(); if (!P.cur || P.cur.id !== p.id) await openProject(p.id);
  if (r && P.cur.reels.some((x) => x.id === r.id)) { P.cur.curReel = r.id; touch(); S.go('video', true); } else S.go(r ? 'video' : 'creative', true);
}
async function reelsDialog() {
  await saveNow(); const list = await listProjects(), inf = await projInfos(list), rows = [];
  for (const p of list) { const rs = p.reels || []; if (rs.length) for (const r of rs) rows.push({ p, r }); else if ((p.posts || []).length) rows.push({ p, r: null }); }
  const hiddenN = list.filter((p) => !(p.reels || []).length && !(p.posts || []).length).length; let alive = true;
  const q = h('input', { type: 'search', placeholder: 'Szukaj rolki po nazwie lub numerze (np. R003)…', 'aria-label': 'Szukaj rolki', style: { width: '100%', marginBottom: '8px' } }), box = h('div', { class: 'zebra rr-list', style: { maxHeight: '56vh', overflow: 'auto' } });
  let m; const els = [], need = [];
  for (const { p, r } of rows) {
    const isCur = P.cur && p.id === P.cur.id && (!r || P.cur.curReel === r.id), i = inf[p.id], rec = r && (p.thumbs || {})[r.id], sig = r ? reelSig(r) : '';
    const empty = r && !(r.layers || []).length && !(r.audio || []).length, name = r ? (/^Rolka( \d+)?$/.test(r.name) || r.name === p.name ? p.name : p.name + ' · ' + r.name) : p.name;
    const th = h('div', { class: 'th' }, r ? '🎞' : '🖼'); if (rec && rec.u) { th.textContent = ''; th.style.backgroundImage = 'url(' + rec.u + ')'; }
    if (r && !empty && (!rec || rec.sig !== sig)) need.push({ p, r, sig, th });
    const meta = r ? [mmss(r.dur), pl((r.layers || []).length, 'warstwa', 'warstwy', 'warstw'), (r.audio || []).length ? pl((r.audio || []).length, 'dźwięk', 'dźwięki', 'dźwięków') : null].filter(Boolean).join(' · ') : pl((p.posts || []).length, 'grafika', 'grafiki', 'grafik') + ' (karuzela / post)';
    const badges = [isCur ? '● otwarta' : null, (p.publish || {}).video ? '✔ wyeksportowana' : null, i && i.archived ? '☁ na Drive' : null, empty ? 'pusta' : null].filter(Boolean).join('  ·  ');
    const el = h('div', { class: 'rr' + (isCur ? ' cur' : ''), 'data-q': (name + ' ' + (r ? r.name : '')).toLowerCase() }, th,
      h('div', { style: { flex: 1, minWidth: 0 } }, h('div', { style: { fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: name }, name),
        h('div', { class: 'fine' }, meta), badges ? h('div', { class: 'fine', style: { color: 'var(--ok)' } }, badges) : null, h('div', { class: 'fine' }, 'Zmieniono ' + whenText(p.updated))),
      h('button', { class: 'btn sm pri', onclick: async () => { m.close(); try { await openReel(p, r); } catch (e) { toast('Nie udało się otworzyć: ' + errText(e), 'bad', 8000); } } }, isCur && S.tab === 'video' ? 'Wróć' : 'Otwórz'));
    els.push(el); box.append(el);
  }
  if (!rows.length) box.append(h('div', { class: 'hint', style: { padding: '14px' } }, 'W tej przeglądarce nie ma jeszcze żadnej rolki.'));
  q.oninput = () => { const s = q.value.trim().toLowerCase(); for (const e of els) e.style.display = !s || e.dataset.q.includes(s) ? '' : 'none'; };
  const tip = h('details', { style: { marginTop: '8px' } }, h('summary', { class: 'fine', style: { cursor: 'pointer' } }, 'Nie ma tu rolki, którą robiłeś wcześniej?'),
    h('div', { class: 'hint', style: { marginTop: '4px' }, html: rich('Studio zapisuje projekty w przeglądarce, w której powstały (ten profil Chrome lub Edge na tym urządzeniu, nie w trybie prywatnym). Rolki z innego urządzenia lub przeglądarki tu nie wejdą. Przenieś je tak: tam (⋯ → Eksport projektu (ZIP)), tutaj „📥 Import ZIP”. Zarchiwizowaną na Drive rolkę też otwierasz importem pliku „projekt Studia.zip”.') }));
  m = modal('📂 Moje rolki', h('div', {}, q, box, hiddenN ? h('div', { class: 'fine', style: { marginTop: '6px' } }, 'Ukryto puste projekty bez rolek i grafik: ' + hiddenN + ' (usuniesz je w „Porządkuj projekty”).') : null, tip), [
    { t: '➕ Nowa rolka', cls: 'pri', fn: () => newReelDialog() },
    { t: '📥 Import ZIP…', fn: async (close) => { close(); const f = await pickFiles('.zip,application/zip', false); if (f[0]) await importProject(f[0]); return false; } },
    { t: '📁 Porządkuj projekty', fn: () => projectsDialog() }, { t: 'Zamknij' }], () => { alive = false; });
  setTimeout(() => q.focus(), 50);
  // miniatury brakujące lub nieaktualne: po kolei, w tle (najpierw najnowsze), bez blokowania okna
  (async () => { let n = 0; for (const j of need) { if (!alive || n++ >= 14) break; try { const u = await reelThumbRender(j.r); if (!alive) break; const rec = { u, sig: j.sig }; await reelThumbSave(j.p, j.r.id, rec); j.th.textContent = ''; j.th.style.backgroundImage = 'url(' + u + ')'; } catch (e) { console.warn('miniatura', e); } await tick(); } })();
}
