// Worker "projects": jedna usługa dla wszystkich aplikacji z repo (foldery NN_*).
// Adres -> aplikacja: apps.json (host) albo ścieżka /NN/. API wspólne: /api/transcript, /api/ask, /api/n/* (Notatnik).
// Dostęp: Cloudflare Access przed Workerem; /api/* dodatkowo sprawdza token Access (zmienna ACCESS_TEAM).
import APPS from './apps.json';
import { lsaHandle } from '../08_LegalSite_Audit/api/index.mjs';

const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
const b64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

// ── Cloudflare Access: weryfikacja tokena (gdy ustawiono ACCESS_TEAM, np. "moje.cloudflareaccess.com") ──
let certs = null;
async function accessOk(request, env, strict = false) {
  const url = new URL(request.url);
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') return true;
  const jwt = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!jwt) return !strict && request.headers.get('Sec-Fetch-Site') === 'same-origin'; // wywołanie z własnej strony; strict (panel admina) wymaga tokena Access
  if (!env.ACCESS_TEAM) return !strict; // bez zmiennej: wystarcza obecność nagłówka (Access jest przed Workerem)
  try {
    const [h, p, s] = jwt.split('.');
    const head = JSON.parse(new TextDecoder().decode(b64u(h))), pay = JSON.parse(new TextDecoder().decode(b64u(p)));
    if (!pay.exp || pay.exp * 1000 < Date.now()) return false;
    if (env.ACCESS_AUD && ![].concat(pay.aud).includes(env.ACCESS_AUD)) return false;
    if (!certs || certs.t < Date.now() - 36e5) certs = { t: Date.now(), keys: (await (await fetch(`https://${env.ACCESS_TEAM}/cdn-cgi/access/certs`)).json()).keys };
    const jwk = certs.keys.find((k) => k.kid === head.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(s), new TextEncoder().encode(h + '.' + p));
  } catch { return false; }
}

// ── Transkrypcja YouTube (bez kluczy) ──
const UA_APP = 'com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip';
const dec = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));

const CLIENTS = [
  { ua: UA_APP, c: { clientName: 'ANDROID', clientVersion: '20.10.38', androidSdkVersion: 34 } },
  { ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)', c: { clientName: 'IOS', clientVersion: '20.10.4', deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' } },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', c: { clientName: 'WEB_EMBEDDED_PLAYER', clientVersion: '1.20250101.00.00' }, embed: true },
  { ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', c: { clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER', clientVersion: '2.0' }, embed: true },
];
async function tracksViaPlayer(id, why) {
  for (const k of CLIENTS) {
    try {
      const ctx = { client: { ...k.c, hl: 'pl', gl: 'PL' } };
      if (k.embed) ctx.thirdParty = { embedUrl: 'https://www.youtube.com/watch?v=' + id };
      const r = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': k.ua, 'accept-language': 'pl-PL,pl;q=0.9' },
        body: JSON.stringify({ context: ctx, videoId: id, contentCheckOk: true, racyCheckOk: true }),
      });
      if (!r.ok) { why.push(k.c.clientName + ' HTTP ' + r.status); continue; }
      const j = await r.json();
      const t = j?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
      if (t?.length) return t;
      const ps = j?.playabilityStatus;
      why.push(k.c.clientName + ': ' + (ps?.status || '?') + (ps?.reason ? ' – ' + ps.reason : '') + (ps && !t ? ' (brak ścieżek napisów)' : ''));
    } catch (e) { why.push(k.c.clientName + ' ' + String(e.message || e).slice(0, 60)); }
  }
  return null;
}
async function tracksViaWatch(id, why) {
  const r = await fetch('https://www.youtube.com/watch?v=' + id + '&hl=pl', { headers: { 'accept-language': 'pl-PL,pl;q=0.9', cookie: 'CONSENT=YES+1; SOCS=CAI', 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36' } });
  if (!r.ok) { why.push('WATCH HTTP ' + r.status); return null; }
  const m = (await r.text()).match(/"captionTracks":(\[.*?\]),"audioTracks"/s) || [];
  try { return m[1] ? JSON.parse(m[1]) : null; } catch { return null; }
}
const pick = (t) => t.find((x) => x.languageCode === 'pl' && x.kind !== 'asr') || t.find((x) => x.languageCode === 'pl') || t.find((x) => x.kind !== 'asr') || t[0];

export function parseCaptions(body) {
  body = body.trim();
  let parts = [], end = 0;
  if (body.startsWith('{')) {
    for (const e of JSON.parse(body).events || []) {
      if (!e.segs) continue;
      const t = e.segs.map((g) => g.utf8 || '').join('').replace(/\n/g, ' ').trim();
      if (t) parts.push(t);
      end = Math.max(end, ((e.tStartMs || 0) + (e.dDurationMs || 0)) / 1000);
    }
  } else {
    for (const m of body.matchAll(/<text start="([\d.]+)"(?: dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/g)) {
      const t = dec(dec(m[3])).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      if (t) parts.push(t);
      end = Math.max(end, +m[1] + +(m[2] || 0));
    }
  }
  return { text: parts.join(' ').replace(/\s+/g, ' ').trim(), dur: Math.round(end) };
}

async function transcript(id) {
  const why = [];
  let tracks = await tracksViaPlayer(id, why);
  if (!tracks?.length) { try { tracks = await tracksViaWatch(id, why); } catch (e) { why.push('WATCH ' + String(e.message || e).slice(0, 60)); } }
  if (!tracks?.length) return { code: 'no_captions', detail: why.join(' | ') || 'brak ścieżek napisów' };
  const t = pick(tracks), base = t.baseUrl.replace(/&fmt=[^&]*/, '');
  for (const u of [base + '&fmt=json3', base]) {
    try {
      const r = await fetch(u, { headers: { 'user-agent': UA_APP, 'accept-language': 'pl-PL,pl;q=0.9' } });
      if (!r.ok) continue;
      const body = await r.text();
      if (!body) continue;
      const p = parseCaptions(body);
      if (p.text.length >= 40) return { ...p, lang: t.languageCode + (t.kind === 'asr' ? ' (auto)' : '') };
    } catch {}
  }
  return { code: 'no_mcp', detail: 'ścieżka napisów jest, ale YouTube zwrócił pustą treść (blokada serwera)' };
}

// ── Streszczanie: Claude (gdy jest ANTHROPIC_API_KEY), inaczej Workers AI ──
function sse(stream, pick) {
  const rd = stream.getReader(), td = new TextDecoder(), te = new TextEncoder();
  let buf = '';
  return new ReadableStream({
    async pull(ctrl) {
      for (;;) {
        const { done, value } = await rd.read();
        if (done) { ctrl.close(); return; }
        buf += td.decode(value, { stream: true });
        const lines = buf.split('\n'); buf = lines.pop();
        let out = '';
        for (const l of lines) {
          if (!l.startsWith('data:')) continue;
          const d = l.slice(5).trim();
          if (!d || d === '[DONE]') continue;
          try { out += pick(JSON.parse(d)) || ''; } catch {}
        }
        if (out) { ctrl.enqueue(te.encode(out)); return; }
      }
    },
    cancel() { rd.cancel(); },
  });
}
async function ask(request, env, ctx) {
  let d; try { d = await request.json(); } catch { return J({ code: 'bad' }, 400); }
  const prompt = String(d.prompt || '');
  if (prompt.length < 20 || prompt.length > 200000) return J({ code: 'bad' }, 400);
  const head = { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' };
  if (env.ANTHROPIC_API_KEY) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: d.tier === 'quick' ? (env.MODEL_QUICK || 'claude-haiku-5-5') : (env.MODEL || 'claude-sonnet-5-5'), max_tokens: 4096, stream: true, messages: [{ role: 'user', content: prompt }] }),
    });
    if (!r.ok) return J({ code: 'upstream', status: r.status }, 502);
    return new Response(sse(r.body, (j) => j.type === 'content_block_delta' && j.delta?.text), { headers: head });
  }
  if (env.AI) {
    const s = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', { messages: [{ role: 'user', content: prompt }], stream: true, max_tokens: 2048 });
    if (ctx) ctx.waitUntil(neuronAdd(env, nLlama(null, prompt.length, 4000)).catch(() => {})); // strumień: szacunek (prompt + ok. 1300 tokenów odpowiedzi)
    return new Response(sse(s, (j) => j.response), { headers: head });
  }
  return J({ code: 'no_sample' }, 501);
}

const hostApp = (host) => APPS[host.split('.')[0]];

// ── Licznik odwiedzin: unikalne adresy IP (tylko hash SHA-256 z solą, bez surowego IP), per aplikacja ──
const PUBLIC_UNTIL = { anatomia: '2026-12-31T23:59:59+01:00' }; // adres publiczny działa do tej daty, potem 410
async function track(request, env, app) {
  if (!env.DB) return;
  const ua = request.headers.get('user-agent') || '';
  if (/bot|crawl|spider|uptime|monitor|curl|wget|preview/i.test(ua)) return;
  const ip = request.headers.get('cf-connecting-ip') || '';
  if (!ip) return;
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip + '|' + (env.STATS_SALT || 'projects')));
  const h = [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
  const now = Date.now();
  await env.DB.prepare('INSERT INTO visits (h, app, first_ts, last_ts, n, country) VALUES (?1, ?2, ?3, ?3, 1, ?4) ON CONFLICT(h, app) DO UPDATE SET last_ts = ?3, n = n + 1').bind(h, app, now, request.cf?.country || null).run();
}
async function stats(env) {
  if (!env.DB) return { code: 'no_db' };
  const a = await env.DB.prepare('SELECT app, COUNT(*) AS unique_ip, SUM(n) AS views, MAX(last_ts) AS last FROM visits GROUP BY app ORDER BY app').all();
  const c = await env.DB.prepare('SELECT app, country, COUNT(*) AS ip FROM visits GROUP BY app, country ORDER BY ip DESC LIMIT 30').all();
  return { apps: a.results, countries: c.results };
}

// ── Zapis stanu aplikacji w chmurze (np. Nawyk): D1. Tożsamość: e-mail z Cloudflare Access, a bez Access — tajny klucz synchronizacji (nagłówek X-Sync-Key, w bazie tylko jego skrót) ──
const STATE_APPS = ['nawyk'];
let stateReady = false;
async function sha256hex(t) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function appState(request, env, app) {
  if (!env.DB) return J({ code: 'no_db' }, 501);
  if (!STATE_APPS.includes(app)) return J({ code: 'not_found' }, 404);
  let u = (request.headers.get('Cf-Access-Authenticated-User-Email') || '').trim().toLowerCase().slice(0, 120);
  if (!u) {
    const k = request.headers.get('X-Sync-Key') || '';
    if (!/^[A-Za-z0-9_-]{24,64}$/.test(k)) return J({ code: 'no_user' }, 401); // bez e-maila i bez poprawnego klucza nic nie zapisujemy ani nie oddajemy
    u = 'k:' + await sha256hex(k);
  }
  if (!stateReady) {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS app_state (u TEXT NOT NULL, app TEXT NOT NULL, t INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (u, app))').run();
    stateReady = true;
  }
  if (request.method === 'GET') {
    const r = await env.DB.prepare('SELECT t, data FROM app_state WHERE u = ?1 AND app = ?2').bind(u, app).first();
    return J({ ok: true, data: r ? JSON.parse(r.data) : null });
  }
  if (request.method === 'PUT') {
    if (+(request.headers.get('content-length') || 0) > 4e5) return J({ code: 'too_big' }, 413);
    let b; try { b = await request.json(); } catch { return J({ code: 'bad' }, 400); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return J({ code: 'bad' }, 400);
    const data = JSON.stringify(b);
    if (data.length > 4e5) return J({ code: 'too_big' }, 413);
    const ex = await env.DB.prepare('SELECT 1 AS x FROM app_state WHERE u = ?1 AND app = ?2').bind(u, app).first();
    if (!ex) {
      const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM app_state').first();
      if (c && c.n >= 3000) return J({ code: 'full' }, 507); // bezpiecznik przed zaśmieceniem bazy
    }
    await env.DB.prepare('INSERT INTO app_state (u, app, t, data) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(u, app) DO UPDATE SET t = ?3, data = ?4').bind(u, app, Math.floor(+b.t || Date.now()), data).run();
    return J({ ok: true });
  }
  return J({ code: 'method' }, 405);
}


// ── Lista chętnych (strona główna): imię + e-mail + aplikacja, D1 ──
const WANT_APPS = ['Startup Board', 'Nawyk', 'Esencja', 'Notatnik Słuchacza', 'Anatomia 3D', 'Creative Studio Social'];
let interestReady = false;
async function interest(request, env) {
  if (request.method !== 'POST') return J({ code: 'method' }, 405);
  if (!env.DB) return J({ code: 'no_db' }, 501);
  const og = request.headers.get('origin');
  if (og) { let ok = false; try { ok = new URL(og).host === new URL(request.url).host; } catch {} if (!ok) return J({ code: 'forbidden' }, 403); }
  if (+(request.headers.get('content-length') || 0) > 2000) return J({ code: 'too_big' }, 413);
  if (!(await rl(request, env, 'interest', 10))) return J({ code: 'rate' }, 429);
  let b; try { b = await request.json(); } catch { return J({ code: 'bad' }, 400); }
  if (b.website) return J({ ok: true }); // pułapka na boty
  const name = String(b.name || '').trim().slice(0, 80), email = String(b.email || '').trim().toLowerCase().slice(0, 120), app = String(b.app || '');
  if (name.length < 2) return J({ code: 'bad_name' }, 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return J({ code: 'bad_email' }, 400);
  if (!WANT_APPS.includes(app)) return J({ code: 'bad_app' }, 400);
  if (!interestReady) {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS interest (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, app TEXT NOT NULL, country TEXT, notified INTEGER NOT NULL DEFAULT 0, UNIQUE (email, app))').run();
    interestReady = true;
  }
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM interest').first();
  if (c && c.n >= 5000) return J({ code: 'full' }, 507);
  await env.DB.prepare('INSERT OR IGNORE INTO interest (t, name, email, app, country) VALUES (?1, ?2, ?3, ?4, ?5)').bind(Date.now(), name, email, app, request.cf?.country || null).run();
  return J({ ok: true });
}

// ── limit żądań na IP (hash) w D1 — wspólny dla endpointów ──
let rlReady = false;
async function rl(request, env, name, max) { // limit żądań na godzinę z jednego IP (IP tylko jako skrót SHA-256 z solą)
  if (!env.DB) return true;
  const ip = request.headers.get('cf-connecting-ip') || 'x';
  const h = (await sha256hex(ip + '|' + name + '|' + (env.STATS_SALT || 'projects'))).slice(0, 20), hr = Math.floor(Date.now() / 36e5);
  if (!rlReady) { await env.DB.prepare('CREATE TABLE IF NOT EXISTS ana_rl (h TEXT NOT NULL, hr INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (h, hr))').run(); rlReady = true; }
  await env.DB.prepare('INSERT INTO ana_rl (h, hr, n) VALUES (?1, ?2, 1) ON CONFLICT(h, hr) DO UPDATE SET n = n + 1').bind(h, hr).run();
  const r = await env.DB.prepare('SELECT n FROM ana_rl WHERE h = ?1 AND hr = ?2').bind(h, hr).first();
  return !r || r.n <= max;
}

// ── Licznik neuronów Workers AI (szacunek w D1): dobowy darmowy limit 10 000, reset 00:00 UTC. Cloudflare nie ma alertu dla darmowych neuronów, więc ostrzeżenie robi aplikacja (/api/s/usage) ──
const NEURON_LIMIT = 10000;
let neuReady = false;
const nFlux = (steps) => 4 * 4.8 + steps * 9.6; // obraz 1024×1024 = 4 kafle po 4,8 + 9,6 za krok
const aiText = (r) => (r == null ? '' : typeof r === 'string' ? r : JSON.stringify(r)); // Workers AI oddaje poprawny JSON jako obiekt; klient oczekuje tekstu
const nLlama = (o, inChars, outChars) => { const u = o && o.usage; const i = u && u.prompt_tokens != null ? +u.prompt_tokens : Math.ceil(inChars / 3), c = u && u.completion_tokens != null ? +u.completion_tokens : Math.ceil(outChars / 3); return i * 26668 / 1e6 + c * 204805 / 1e6; };
const nWhisper = (o, bytes) => { const d = o && o.transcription_info && +o.transcription_info.duration; return (d > 0 ? d : bytes / 16000) / 60 * 46.63; };
async function neuronAdd(env, n) {
  if (!env.DB || !(n > 0)) return;
  if (!neuReady) { await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_usage (day TEXT PRIMARY KEY, n REAL NOT NULL, calls INTEGER NOT NULL)').run(); neuReady = true; }
  await env.DB.prepare('INSERT INTO ai_usage (day, n, calls) VALUES (?1, ?2, 1) ON CONFLICT(day) DO UPDATE SET n = n + ?2, calls = calls + 1').bind(new Date().toISOString().slice(0, 10), n).run();
}
async function neuronGet(env) {
  if (!env.DB) return { code: 'no_db' };
  if (!neuReady) { await env.DB.prepare('CREATE TABLE IF NOT EXISTS ai_usage (day TEXT PRIMARY KEY, n REAL NOT NULL, calls INTEGER NOT NULL)').run(); neuReady = true; }
  const day = new Date().toISOString().slice(0, 10), r = await env.DB.prepare('SELECT n, calls FROM ai_usage WHERE day = ?1').bind(day).first(), used = Math.round((r && r.n) || 0), d = new Date(); d.setUTCHours(24, 0, 0, 0);
  return { day, used, limit: NEURON_LIMIT, pct: Math.min(999, Math.round(used / NEURON_LIMIT * 1000) / 10), calls: (r && r.calls) || 0, resetAt: d.toISOString(), estimate: true };
}

function secure(res, url) { // nagłówki bezpieczeństwa dla stron i plików statycznych
  const h = new Headers(res.headers);
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), geolocation=(), microphone=(self), payment=(), usb=(), interest-cohort=()');
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('X-Frame-Options', 'SAMEORIGIN');
  if (url.protocol === 'https:') h.set('Strict-Transport-Security', 'max-age=31536000');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

// ── Google Drive: folder udostępniony linkiem (nagrania z telefonu) — lista i pobranie pliku, bez kluczy i logowania ──
const DRV_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
async function driveList(id) {
  let r; try { r = await fetch('https://drive.google.com/embeddedfolderview?id=' + id, { headers: { 'user-agent': DRV_UA, 'accept-language': 'pl,en;q=0.8' } }); } catch (e) { return J({ code: 'net', msg: String(e.message || e).slice(0, 160) }, 502); }
  if (/accounts\.google\.com/.test(r.url)) return J({ code: 'private' }, 403);
  if (r.status === 404) return J({ code: 'not_found' }, 404);
  if (!r.ok) return J({ code: 'drive', msg: 'HTTP ' + r.status }, 502);
  const html = await r.text(), at = [...html.matchAll(/id="entry-([\w-]+)"/g)], files = [];
  at.forEach((m, i) => {
    const seg = html.slice(m.index, i + 1 < at.length ? at[i + 1].index : html.length), t = seg.match(/class="flip-entry-title">([^<]*)</), d = seg.match(/class="flip-entry-last-modified"><div>([^<]*)</), href = (seg.match(/href="([^"]+)"/) || [])[1] || '';
    files.push({ id: m[1], name: dec(t ? t[1] : ''), date: d ? dec(d[1]) : '', folder: /\/folders\//.test(href) });
  });
  if (!files.length && /ServiceLogin|Sign in|Zaloguj/.test(html)) return J({ code: 'private' }, 403);
  return J({ files });
}
function passFile(r) { // odpowiedź pliku z Drive/GitHub/Dropbox → strumień do przeglądarki (z nazwą pliku w nagłówku)
  if (/accounts\.google\.com/.test(r.url)) return J({ code: 'private' }, 403);
  if (r.status === 404) return J({ code: 'not_found' }, 404);
  if (!r.ok) return J({ code: 'drive', msg: 'HTTP ' + r.status }, 502);
  const ct = r.headers.get('content-type') || '';
  if (/text\/html/i.test(ct)) return J({ code: 'private' }, 403); // strona logowania lub ostrzeżenie zamiast pliku
  const len = +(r.headers.get('content-length') || 0);
  if (len > 250e6) return J({ code: 'too_big' }, 413);
  const h = new Headers({ 'content-type': ct || 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  if (len && !r.headers.get('content-encoding')) h.set('content-length', String(len));
  const cd = r.headers.get('content-disposition') || '', m = cd.match(/filename\*=UTF-8''([^;]+)/i) || cd.match(/filename="?([^";]+)"?/i);
  if (m) { let nm = m[1]; try { nm = decodeURIComponent(nm); } catch { /* zostaw */ } h.set('x-filename', encodeURIComponent(nm)); }
  return new Response(r.body, { status: 200, headers: h });
}
async function driveGet(id) {
  let r; try { r = await fetch('https://drive.usercontent.google.com/download?id=' + id + '&export=download&confirm=t', { headers: { 'user-agent': DRV_UA } }); } catch (e) { return J({ code: 'net', msg: String(e.message || e).slice(0, 160) }, 502); }
  return passFile(r);
}
// Link do pliku: Google Drive, GitHub (raw/blob), Dropbox. Inne adresy odrzucone (bezpieczeństwo: brak otwartego proxy).
async function linkGet(raw) {
  let u; try { u = new URL(raw); } catch { return J({ code: 'bad' }, 400); } if (u.protocol !== 'https:') return J({ code: 'bad' }, 400);
  const host = u.hostname.toLowerCase();
  if (host === 'drive.google.com' || host === 'drive.usercontent.google.com' || host === 'docs.google.com') { const m = u.pathname.match(/\/(?:file\/d|d)\/([\w-]{10,})/), id = m ? m[1] : u.searchParams.get('id'); return id && /^[\w-]{10,100}$/.test(id) ? driveGet(id) : J({ code: 'bad' }, 400); }
  let target = null;
  if (host === 'raw.githubusercontent.com') target = u.href;
  else if (host === 'github.com') { const m = u.pathname.match(/^\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+)$/); if (m) target = 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3]; }
  else if (host === 'www.dropbox.com' || host === 'dropbox.com' || host === 'dl.dropboxusercontent.com') { u.hostname = 'dl.dropboxusercontent.com'; u.searchParams.delete('dl'); target = u.href; }
  if (!target) return J({ code: 'host', msg: host }, 400);
  let r; try { r = await fetch(target, { headers: { 'user-agent': DRV_UA } }); } catch (e) { return J({ code: 'net', msg: String(e.message || e).slice(0, 160) }, 502); }
  return passFile(r);
}
// Wyszukiwanie badań (06 Creative Studio Social v0.33): Europe PMC, tylko ten host i ta ścieżka (awaryjnie, gdy przeglądarka nie może wołać bazy bezpośrednio). Brak otwartego proxy.
async function epmcSearch(url) {
  const q = (url.searchParams.get('query') || '').slice(0, 600); if (!q.trim()) return J({ code: 'bad' }, 400);
  const ps = Math.min(25, Math.max(1, parseInt(url.searchParams.get('pageSize') || '10', 10) || 10));
  let r; try { r = await fetch('https://www.ebi.ac.uk/europepmc/webservices/rest/search?' + new URLSearchParams({ query: q, format: 'json', resultType: 'core', pageSize: String(ps) }), { headers: { accept: 'application/json', 'user-agent': DRV_UA } }); } catch (e) { return J({ code: 'net', msg: String(e.message || e).slice(0, 160) }, 502); }
  if (!r.ok) return J({ code: 'epmc', msg: 'HTTP ' + r.status }, 502);
  return new Response(await r.text(), { status: 200, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
}
async function docText(id) { // Dokument Google udostępniony linkiem → zwykły tekst (do importu rolki z projektu Agent John)
  let r; try { r = await fetch('https://docs.google.com/document/d/' + id + '/export?format=txt', { headers: { 'user-agent': DRV_UA } }); } catch (e) { return J({ code: 'net', msg: String(e.message || e).slice(0, 160) }, 502); }
  if (/accounts\.google\.com|ServiceLogin/.test(r.url) || r.status === 401 || r.status === 403) return J({ code: 'private' }, 403);
  if (r.status === 404) return J({ code: 'not_found' }, 404);
  if (!r.ok) return J({ code: 'drive', msg: 'HTTP ' + r.status }, 502);
  if (/text\/html/i.test(r.headers.get('content-type') || '')) return J({ code: 'private' }, 403);
  const t = (await r.text()).replace(/^﻿/, ''); if (t.length > 400000) return J({ code: 'too_big' }, 413);
  return J({ text: t });
}

// ── 06 Creative Studio Social: wysyłka gotowych rolek na Google Drive użytkownika ──
// Skrypt Google (Apps Script, wdrożony przez użytkownika jako aplikacja internetowa) zakłada sesję wznawialnego uploadu w folderze „Gotowe rolki”;
// plik idzie z przeglądarki kawałkami przez Workera (po stronie Google brak CORS, brak pamięci na cały plik). Dozwolone wyłącznie dwa adresy docelowe (brak otwartego proxy).
const GAS_RE = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,200}\/exec$/;
const GUP_RE = /^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?[^#\s]*upload_id=[\w-]{10,}[^#\s]*$/;
async function gasCall(request) {
  let b; try { b = await request.json(); } catch { return J({ code: 'bad' }, 400); }
  const u = String(b.url || '').trim(); if (!GAS_RE.test(u)) return J({ code: 'bad_url' }, 400);
  const p = b.payload && typeof b.payload === 'object' ? b.payload : null; if (!p || !['ping', 'init', 'text', 'names', 'move', 'idea'].includes(String(p.action))) return J({ code: 'bad' }, 400);
  const body = JSON.stringify(p); if (body.length > 200000) return J({ code: 'too_big' }, 413);
  let r; try { r = await fetch(u, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body, redirect: 'follow' }); } catch (e) { return J({ code: 'net', msg: String(e.message || e).slice(0, 160) }, 502); }
  const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch { /* HTML zamiast JSON */ }
  if (!j || typeof j !== 'object') return J({ code: /accounts\.google\.com|ServiceLogin|Sign in|Zaloguj/i.test(r.url + ' ' + t.slice(0, 3000)) ? 'gas_private' : 'gas_html', status: r.status }, 502);
  return J(j);
}
async function gPut(request, url) {
  const u = url.searchParams.get('u') || ''; if (!GUP_RE.test(u)) return J({ code: 'bad_url' }, 400);
  const cr = request.headers.get('x-content-range') || ''; if (!/^bytes (\d+-\d+|\*)\/(\d+|\*)$/.test(cr)) return J({ code: 'bad' }, 400);
  const body = await request.arrayBuffer(); if (body.byteLength > 16 * 1048576) return J({ code: 'too_big' }, 413);
  let r; try { r = await fetch(u, { method: 'PUT', headers: { 'content-range': cr, 'content-type': 'application/octet-stream' }, body: body.byteLength ? body : undefined, redirect: 'manual' }); } catch (e) { return J({ code: 'net', msg: String(e.message || e).slice(0, 160) }, 502); }
  const t = await r.text(); return J({ status: r.status, range: r.headers.get('range') || '', body: t.slice(0, 3000) });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    { const pre = url.pathname.match(/^\/\d\d(\/api\/.*)$/); if (pre) url.pathname = pre[1]; } // aplikacja otwarta pod /NN/ woła api/… względnie
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname.startsWith('/api/lsa/')) { // 08 LegalSite Audit: dane klientów i skaner → tylko z zweryfikowanym tokenem Access (strict, fail-closed)
        if (!(await accessOk(request, env, true))) return J({ code: 'forbidden' }, 403);
        return lsaHandle(request, env, ctx, url);
      }
      if (!(await accessOk(request, env))) return J({ code: 'forbidden' }, 403);
      if (['/api/transcript', '/api/ask', '/api/n/claude', '/api/n/stt'].includes(url.pathname) && !(await rl(request, env, 'ai', 120))) return J({ code: 'rate' }, 429);
      if (url.pathname === '/api/transcript') {
        const id = url.searchParams.get('id') || '';
        if (!/^[\w-]{11}$/.test(id)) return J({ code: 'bad' }, 400);
        const t = await transcript(id);
        return t.code ? J(t, t.code === 'no_captions' ? 404 : 502) : J(t);
      }
      if (url.pathname === '/api/interest') return interest(request, env);
      if (url.pathname === '/api/stats') return (await accessOk(request, env, true)) ? J(await stats(env)) : J({ code: 'forbidden' }, 403);
      const sm = url.pathname.match(/^\/api\/state\/([a-z0-9_-]+)$/);
      if (sm) return appState(request, env, sm[1]);
      // 06 Creative Studio Social: status integracji + obrazy AI (FLUX schnell na Workers AI; model nie przyjmuje wymiarów — kadrowanie robi przeglądarka)
      if (url.pathname === '/api/s/status') return J({ ai: { claude: !!env.ANTHROPIC_API_KEY, llama: !!env.AI, vision: !!(env.ANTHROPIC_API_KEY || env.AI), stt: !!(env.OPENAI_API_KEY || env.AI || env.GROQ_API_KEY) }, img: { flux: !!env.AI }, ckey: !!env.ANTHROPIC_API_KEY, publish: { metricool: false, meta: false, youtube: false, tiktok: false }, r2: false });
      if (url.pathname === '/api/s/usage') { const u = await neuronGet(env); return J(u, u.code ? 501 : 200); }
      if (url.pathname === '/api/s/img' && request.method === 'POST') {
        if (!env.AI) return J({ code: 'no_key' }, 501);
        if (!(await rl(request, env, 'img', 40))) return J({ code: 'rate' }, 429);
        let b; try { b = await request.json(); } catch { return J({ code: 'bad' }, 400); }
        const prompt = String(b.prompt || '').slice(0, 2000); if (!prompt) return J({ code: 'bad' }, 400);
        try { const steps = Math.min(8, Math.max(1, +b.steps || 4)), o = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', { prompt, steps }); if (!o || !o.image) throw new Error('brak obrazu w odpowiedzi modelu'); ctx.waitUntil(neuronAdd(env, nFlux(steps)).catch(() => {})); return J({ image: o.image, mime: 'image/jpeg' }); }
        catch (e) { return J({ code: 'ai_error', msg: String(e.message || e).slice(0, 200) }, 502); }
      }
      if (url.pathname === '/api/s/doc') {
        const id = url.searchParams.get('id') || '';
        if (!/^[\w-]{10,100}$/.test(id)) return J({ code: 'bad' }, 400);
        if (!(await rl(request, env, 'drive', 300))) return J({ code: 'rate' }, 429);
        return docText(id);
      }
      if (url.pathname === '/api/s/epmc') {
        if (!(await rl(request, env, 'epmc', 300))) return J({ code: 'rate' }, 429);
        return epmcSearch(url);
      }
      if (url.pathname === '/api/s/link') {
        if (!(await rl(request, env, 'drive', 300))) return J({ code: 'rate' }, 429);
        return linkGet(url.searchParams.get('url') || '');
      }
      if (url.pathname === '/api/s/drive/list' || url.pathname === '/api/s/drive/get') {
        const id = url.searchParams.get('id') || '';
        if (!/^[\w-]{10,100}$/.test(id)) return J({ code: 'bad' }, 400);
        if (!(await rl(request, env, 'drive', 300))) return J({ code: 'rate' }, 429);
        return url.pathname.endsWith('/list') ? driveList(id) : driveGet(id);
      }
      if (url.pathname === '/api/s/gas' && request.method === 'POST') { if (!(await rl(request, env, 'gas', 240))) return J({ code: 'rate' }, 429); return gasCall(request); }
      if (url.pathname === '/api/s/gput' && (request.method === 'PUT' || request.method === 'POST')) { if (!(await rl(request, env, 'gput', 900))) return J({ code: 'rate' }, 429); return gPut(request, url); }
      if (url.pathname === '/api/n/status') return J({ stt: !!(env.OPENAI_API_KEY || env.AI || env.GROQ_API_KEY), diar: !!env.OPENAI_API_KEY, claude: !!(env.ANTHROPIC_API_KEY || env.AI || env.GROQ_API_KEY), ckey: !!env.ANTHROPIC_API_KEY });
      // 04 Notatnik Słuchacza: proxy do OpenAI (transkrypcja + mówcy) i Claude (notatki, autorzy, weryfikacja); klucze tylko jako sekrety Workera
      if (url.pathname === '/api/n/stt' && request.method === 'POST') {
        if (+(request.headers.get('content-length') || 0) > 8e6) return J({ code: 'too_big' }, 413);
        if (!env.OPENAI_API_KEY) { // bez klucza OpenAI: Groq Whisper (jeśli jest GROQ_API_KEY), awaryjnie/inaczej Whisper z Workers AI (bez rozpoznawania mówców)
          if (!env.AI && !env.GROQ_API_KEY) return J({ code: 'no_key' }, 501);
          const f = (await request.formData()).get('file');
          if (!f) return J({ code: 'bad' }, 400);
          const errs = [];
          const out = (o) => { const segs = (o.segments || []).map((s) => ({ speaker: 'A', start: s.start, end: s.end, text: s.text })); return J({ segments: segs.length ? segs : [{ speaker: 'A', start: 0, end: 30, text: o.text || '' }] }); };
          if (env.GROQ_API_KEY) {
            try {
              const fd = new FormData(); fd.append('file', f, f.name || 'c.webm'); fd.append('model', 'whisper-large-v3-turbo'); fd.append('language', 'pl'); fd.append('response_format', 'verbose_json');
              const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + env.GROQ_API_KEY }, body: fd });
              if (!r.ok) throw new Error('groq ' + r.status + ' ' + (await r.text()).slice(0, 120));
              return out(await r.json());
            } catch (e) { errs.push(String(e.message || e).slice(0, 160)); }
          }
          if (env.AI) {
            try {
              const u8 = new Uint8Array(await f.arrayBuffer()); let bin = ''; for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
              const o = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: btoa(bin), language: 'pl' }); ctx.waitUntil(neuronAdd(env, nWhisper(o, u8.length)).catch(() => {})); return out(o);
            } catch (e) { errs.push(String(e.message || e).slice(0, 160)); }
          }
          return J({ code: 'stt_error', msg: errs.join(' | ') }, 502);
        }
        const r = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer ' + env.OPENAI_API_KEY, 'content-type': request.headers.get('content-type') || '' }, body: request.body });
        return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
      }
      if (url.pathname === '/api/n/claude' && request.method === 'POST') {
        let b; try { b = await request.json(); } catch { return J({ code: 'bad' }, 400); }
        if (!env.ANTHROPIC_API_KEY) { // bez klucza Anthropic: tryb podstawowy (Llama na Workers AI, awaryjnie Groq), bez wyszukiwania w sieci
          const m0 = ((b.messages || [])[0] || {}).content;
          if (Array.isArray(m0) && m0.some((c) => c && c.type === 'image')) { // analiza obrazów bez Claude: Mistral Small 3.1 (wizja, Workers AI)
            if (!env.AI) return J({ code: 'no_key' }, 501);
            const imgs = m0.filter((c) => c && c.type === 'image' && c.source && c.source.data).slice(0, 6), txt = m0.filter((c) => c && c.type === 'text').map((c) => c.text).join('\n').slice(0, 6000);
            const vm = [{ role: 'system', content: String(b.system || '').slice(0, 2000) }, { role: 'user', content: [{ type: 'text', text: txt }, ...imgs.map((c) => ({ type: 'image_url', image_url: { url: 'data:' + (c.source.media_type || 'image/jpeg') + ';base64,' + c.source.data } }))] }];
            try { const o = await env.AI.run('@cf/mistralai/mistral-small-3.1-24b-instruct', { messages: vm, max_tokens: Math.min(+b.max_tokens || 1800, 3000) }); const text = aiText(o.response) || (o.choices && o.choices[0] && o.choices[0].message && o.choices[0].message.content) || ''; ctx.waitUntil(neuronAdd(env, nLlama(o, txt.length + 1500 * imgs.length, String(text).length)).catch(() => {})); return J({ content: [{ type: 'text', text }] }); }
            catch (e) { return J({ code: 'ai_error', msg: String(e.message || e).slice(0, 300) }, 502); }
          }
          if (!env.AI && !env.GROQ_API_KEY) return J({ code: 'no_key' }, 501);
          const sys = String(b.system || '').slice(0, 2000) + (b.tools ? ' Tryb bez dostępu do internetu: zaznacz, że odpowiadasz z pamięci modelu i nie podawaj wymyślonych źródeł.' : '');
          const msgs = [{ role: 'system', content: sys }, { role: 'user', content: String(((b.messages || [])[0] || {}).content || '').slice(0, 60000) }];
          const mt = Math.min(+b.max_tokens || 1800, 3000), errs = [];
          if (env.AI) {
            try { const o = await env.AI.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', { messages: msgs, max_tokens: mt }); ctx.waitUntil(neuronAdd(env, nLlama(o, JSON.stringify(msgs).length, aiText(o.response).length)).catch(() => {})); return J({ content: [{ type: 'text', text: aiText(o.response) }] }); }
            catch (e) { errs.push(String(e).slice(0, 160)); }
          }
          if (env.GROQ_API_KEY) {
            try {
              const r = await fetch('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + env.GROQ_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ model: 'llama-3.3-70b-versatile', messages: msgs, max_tokens: mt }) });
              if (!r.ok) throw new Error('groq ' + r.status + ' ' + (await r.text()).slice(0, 120));
              const o = await r.json(); return J({ content: [{ type: 'text', text: (((o.choices || [])[0] || {}).message || {}).content || '' }] });
            } catch (e) { errs.push(String(e.message || e).slice(0, 160)); }
          }
          return J({ code: 'ai_error', msg: errs.join(' | ').slice(0, 300) }, 502);
        }
        const models = ['claude-haiku-5-5', 'claude-sonnet-5-5'];
        const body = { model: models.includes(b.model) ? b.model : models[0], max_tokens: Math.min(+b.max_tokens || 1800, 3000), system: String(b.system || '').slice(0, 2000), messages: Array.isArray(b.messages) ? b.messages.slice(0, 1) : [] };
        if (b.tools) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }];
        const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: JSON.stringify(body) });
        return new Response(r.body, { status: r.status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
      }
      if (url.pathname === '/api/ask' && request.method === 'POST') return ask(request, env, ctx);
      return J({ code: 'not_found' }, 404);
    }
    const nn = hostApp(url.hostname);
    const exp = PUBLIC_UNTIL[url.hostname.split('.')[0]];
    if (nn && exp && Date.now() > Date.parse(exp)) return new Response('Ten tymczasowy adres wygasł.', { status: 410, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    const pm = url.pathname.match(/^\/(\d\d)(\/|\/index\.html)?$/);
    const page = nn ? (url.pathname === '/' || url.pathname === '/index.html') : !!pm;
    if (page && request.method === 'GET' && env.DB) ctx.waitUntil(track(request, env, nn || pm[1]).catch(() => {}));
    if (nn) url.pathname = '/' + nn + (url.pathname === '/' ? '/' : url.pathname);
    return secure(await env.ASSETS.fetch(new Request(url, request)), new URL(request.url));
  },
};
