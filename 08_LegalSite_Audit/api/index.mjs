// Router API aplikacji 08 (LegalSite Audit): /api/lsa/*  (Worker obcina prefiks /08 przed wywołaniem).
// Dostęp: Cloudflare Access (sprawdzany w worker.js). Dane są per użytkownik (e-mail z nagłówka Access); zapisy wymagają nagłówka x-lsa (ochrona CSRF).
import { ensure, uid, jparse, logEvent, limit } from './db.mjs';
import { guardUrl, ScanError } from './ssrf.mjs';
import { startScan, stepScan, normUrl } from './scanner.mjs';
import { evaluate, PROFILE_FIELDS, ANSWERS, STATUS, RULES } from './rules.mjs';
import { buildReport, toCsv, draft, vendorLinks } from './report.mjs';
import { VENDORS } from './catalog.mjs';

const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const T = (text, type, name) => new Response(text, { headers: { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-disposition': `attachment; filename="${name}"` } });
const userOf = (req) => (req.headers.get('Cf-Access-Authenticated-User-Email') || '').toLowerCase().slice(0, 120) || 'local';
const SIZES = ['micro', 'small', 'medium'], AUD = ['b2c', 'b2b', 'both'], FORMS = ['jdg', 'spolka', 'inna'];

export function cleanProfile(p = {}) {
  const o = { size: SIZES.includes(p.size) ? p.size : 'micro', audience: AUD.includes(p.audience) ? p.audience : 'b2c', legalForm: FORMS.includes(p.legalForm) ? p.legalForm : 'jdg', company: String(p.company || '').slice(0, 120) };
  for (const f of PROFILE_FIELDS) o[f.k] = p[f.k] === true;
  return o;
}

async function getAudit(env, id, who) {
  const r = await env.DB.prepare('SELECT * FROM lsa_audits WHERE id = ?1 AND owner = ?2').bind(id, who).first();
  return r ? { ...r, profile: jparse(r.profile, {}), auth: jparse(r.auth, {}), behavior: jparse(r.behavior, null) } : null;
}
async function latestScan(env, auditId) {
  const done = await env.DB.prepare("SELECT * FROM lsa_scans WHERE audit_id = ?1 AND status = 'done' ORDER BY started DESC LIMIT 1").bind(auditId).first();
  const last = await env.DB.prepare('SELECT * FROM lsa_scans WHERE audit_id = ?1 ORDER BY started DESC LIMIT 1').bind(auditId).first();
  return { done, last };
}
async function load(env, audit) {
  const { done, last } = await latestScan(env, audit.id);
  const scan = done ? jparse(done.summary, null) : null;
  const { results: confirms } = await env.DB.prepare('SELECT * FROM lsa_confirms WHERE audit_id = ?1').bind(audit.id).all();
  const { results: vrows } = await env.DB.prepare('SELECT * FROM lsa_vendors WHERE audit_id = ?1 ORDER BY name').bind(audit.id).all();
  const vendors = vrows.map((v) => ({ ...v, us: !!v.us, manual: !!v.manual, detected: !!v.detected, links: vendorLinks(v.name) }));
  const ev = evaluate({ profile: audit.profile, scan, confirms, vendors, behavior: audit.behavior });
  return { scanRow: done || last, scan, confirms, vendors, ev, last };
}

async function syncVendors(env, auditId, scan) {
  const keys = new Set((scan.vendors || []).map((v) => v.key));
  const stmts = (scan.vendors || []).map((v) => env.DB.prepare("INSERT INTO lsa_vendors (audit_id, key, name, cat, us, manual, detected) VALUES (?1, ?2, ?3, ?4, ?5, 0, 1) ON CONFLICT(audit_id, key) DO UPDATE SET name = excluded.name, cat = excluded.cat, us = excluded.us, detected = 1").bind(auditId, v.key, v.name, v.cat, v.us ? 1 : 0));
  const { results } = await env.DB.prepare('SELECT key FROM lsa_vendors WHERE audit_id = ?1 AND manual = 0').bind(auditId).all();
  for (const r of results) if (!keys.has(r.key)) stmts.push(env.DB.prepare('UPDATE lsa_vendors SET detected = 0 WHERE audit_id = ?1 AND key = ?2').bind(auditId, r.key));
  if (stmts.length) await env.DB.batch(stmts);
}

const clip = (s, n) => String(s ?? '').slice(0, n);
async function body(request) { try { const b = await request.json(); return b && typeof b === 'object' ? b : {}; } catch { return null; } }
const strList = (a, n, m) => (Array.isArray(a) ? a.slice(0, n).map((x) => clip(x, m)) : []);

export async function lsaHandle(request, env, ctx, url) {
  const path = url.pathname.replace(/^\/api\/lsa/, '') || '/';
  const method = request.method;
  if (method !== 'GET' && method !== 'HEAD' && !request.headers.get('x-lsa')) return J({ code: 'csrf' }, 403);
  try { await ensure(env); } catch (e) { return J({ code: e.code || 'db', msg: 'Brak bazy D1' }, 501); }
  const who = userOf(request);
  let m;

  if (path === '/meta' && method === 'GET') return J({ profileFields: PROFILE_FIELDS, answers: ANSWERS, statuses: STATUS, rules: RULES.length, vendorsKnown: VENDORS.length, user: who });

  if (path === '/audits' && method === 'GET') {
    const { results } = await env.DB.prepare('SELECT id, name, url, host, created, updated FROM lsa_audits WHERE owner = ?1 ORDER BY updated DESC LIMIT 100').bind(who).all();
    return J({ audits: results });
  }
  if (path === '/audits' && method === 'POST') {
    const b = await body(request); if (!b) return J({ code: 'bad' }, 400);
    if (b.authorized !== true) return J({ code: 'no_authorization', msg: 'Wymagane potwierdzenie uprawnienia do skanowania tej strony.' }, 400);
    let u; try { u = await guardUrl(String(b.url || '').trim(), { allowPrivate: env.LSA_ALLOW_PRIVATE === '1' }); } catch (e) { return J({ code: e.code || 'bad_url', msg: e.message }, 400); }
    const n = (await env.DB.prepare('SELECT COUNT(*) AS c FROM lsa_audits WHERE owner = ?1').bind(who).first()).c;
    if (n >= 100) return J({ code: 'limit', msg: 'Limit 100 audytów' }, 429);
    const id = uid(), now = Date.now(), nurl = normUrl(u.href) || u.href;
    const auth = { confirmed: true, by: who, at: now, role: ['owner', 'contractor'].includes(b.role) ? b.role : 'contractor', note: clip(b.authNote, 300) };
    await env.DB.prepare('INSERT INTO lsa_audits (id, owner, name, url, host, profile, auth, created, updated) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?8)').bind(id, who, clip(b.name || u.hostname, 120), nurl, u.hostname.toLowerCase(), JSON.stringify(cleanProfile(b.profile)), JSON.stringify(auth), now).run();
    await logEvent(env, id, who, 'audit_created', `${nurl}; autoryzacja: ${auth.role}${auth.note ? ' – ' + auth.note : ''}`);
    return J({ id }, 201);
  }
  if ((m = path.match(/^\/audits\/([\w-]+)$/))) {
    const a = await getAudit(env, m[1], who); if (!a) return J({ code: 'not_found' }, 404);
    if (method === 'GET') {
      const d = await load(env, a);
      return J({ audit: { id: a.id, name: a.name, url: a.url, host: a.host, profile: a.profile, auth: a.auth, created: a.created, updated: a.updated }, scan: d.scanRow ? { id: d.scanRow.id, status: d.scanRow.status, n: d.scanRow.n, started: d.scanRow.started, finished: d.scanRow.finished, err: d.scanRow.err || '' } : null, lastScan: d.last ? { id: d.last.id, status: d.last.status } : null, summary: d.scan, behavior: a.behavior, stats: d.ev.stats, open: d.ev.open.length, vendors: d.vendors });
    }
    if (method === 'PUT') {
      const b = await body(request); if (!b) return J({ code: 'bad' }, 400);
      await env.DB.prepare('UPDATE lsa_audits SET name = ?3, profile = ?4, updated = ?5 WHERE id = ?1 AND owner = ?2').bind(a.id, who, clip(b.name || a.name, 120), JSON.stringify(cleanProfile(b.profile || a.profile)), Date.now()).run();
      await logEvent(env, a.id, who, 'profile_updated', '');
      return J({ ok: true });
    }
    if (method === 'DELETE') {
      const { results } = await env.DB.prepare('SELECT id FROM lsa_scans WHERE audit_id = ?1').bind(a.id).all();
      const st = [];
      for (const s of results) st.push(env.DB.prepare('DELETE FROM lsa_pages WHERE scan_id = ?1').bind(s.id));
      st.push(env.DB.prepare('DELETE FROM lsa_scans WHERE audit_id = ?1').bind(a.id), env.DB.prepare('DELETE FROM lsa_confirms WHERE audit_id = ?1').bind(a.id), env.DB.prepare('DELETE FROM lsa_vendors WHERE audit_id = ?1').bind(a.id), env.DB.prepare('DELETE FROM lsa_log WHERE audit_id = ?1').bind(a.id), env.DB.prepare('DELETE FROM lsa_audits WHERE id = ?1 AND owner = ?2').bind(a.id, who));
      await env.DB.batch(st);
      return J({ ok: true });
    }
  }
  if ((m = path.match(/^\/audits\/([\w-]+)\/scan$/)) && method === 'POST') {
    const a = await getAudit(env, m[1], who); if (!a) return J({ code: 'not_found' }, 404);
    if (!(await limit(env, request, who, 'scan', 20))) return J({ code: 'rate', msg: 'Limit 20 skanów na godzinę' }, 429);
    try { await guardUrl(a.url, { allowPrivate: env.LSA_ALLOW_PRIVATE === '1' }); } catch (e) { return J({ code: e.code, msg: e.message }, 400); }
    const id = await startScan(env, a);
    await logEvent(env, a.id, who, 'scan_started', id);
    return J({ scanId: id }, 201);
  }
  if ((m = path.match(/^\/scans\/([\w-]+)\/step$/)) && method === 'POST') {
    const s = await env.DB.prepare('SELECT s.id, s.audit_id FROM lsa_scans s JOIN lsa_audits a ON a.id = s.audit_id WHERE s.id = ?1 AND a.owner = ?2').bind(m[1], who).first();
    if (!s) return J({ code: 'not_found' }, 404);
    if (!(await limit(env, request, who, 'step', 900))) return J({ code: 'rate' }, 429);
    const r = await stepScan(env, s.id, { allowPrivate: env.LSA_ALLOW_PRIVATE === '1' });
    if (r.done && r.status === 'done' && r.summary) { await syncVendors(env, s.audit_id, r.summary); await logEvent(env, s.audit_id, who, 'scan_done', `${r.n} stron`); }
    if (r.done && r.status === 'error') await logEvent(env, s.audit_id, who, 'scan_error', r.err || '');
    return J({ done: r.done, status: r.status || 'running', n: r.n || 0, queued: r.queued || 0, pre: r.pre || null, err: r.err || '' });
  }
  if ((m = path.match(/^\/audits\/([\w-]+)\/report(\.csv)?$/)) && method === 'GET') {
    const a = await getAudit(env, m[1], who); if (!a) return J({ code: 'not_found' }, 404);
    const d = await load(env, a);
    const rep = buildReport({ audit: a, scanRow: d.scanRow, scan: d.scan, ev: d.ev, vendors: d.vendors, behavior: a.behavior });
    if (m[2]) return T(toCsv(rep), 'text/csv', `audyt-${a.host}-${new Date().toISOString().slice(0, 10)}.csv`);
    return J(rep);
  }
  if ((m = path.match(/^\/audits\/([\w-]+)\/draft\/(clause|policy|rcp)$/)) && method === 'GET') {
    const a = await getAudit(env, m[1], who); if (!a) return J({ code: 'not_found' }, 404);
    const d = await load(env, a);
    const rep = buildReport({ audit: a, scanRow: d.scanRow, scan: d.scan, ev: d.ev, vendors: d.vendors, behavior: a.behavior });
    const txt = draft(m[2], rep);
    return m[2] === 'rcp' ? T(txt, 'text/csv', `rejestr-czynnosci-${a.host}.csv`) : J({ text: txt });
  }
  if ((m = path.match(/^\/audits\/([\w-]+)\/confirm$/)) && method === 'PUT') {
    const a = await getAudit(env, m[1], who); if (!a) return J({ code: 'not_found' }, 404);
    const b = await body(request); if (!b) return J({ code: 'bad' }, 400);
    const rule = String(b.rule || ''); if (!RULES.some((r) => r.id === rule)) return J({ code: 'bad_rule' }, 400);
    const ans = String(b.answer || '');
    const old = await env.DB.prepare('SELECT * FROM lsa_confirms WHERE audit_id = ?1 AND rule = ?2').bind(a.id, rule).first();
    if (ans === '') { if (old) await env.DB.prepare('DELETE FROM lsa_confirms WHERE audit_id = ?1 AND rule = ?2').bind(a.id, rule).run(); await logEvent(env, a.id, who, 'confirm_cleared', rule); return J({ ok: true }); }
    if (!ANSWERS[ans]) return J({ code: 'bad_answer' }, 400);
    const evidence = clip(b.evidence, 500);
    if (evidence && !/^https?:\/\//i.test(evidence)) return J({ code: 'bad_evidence', msg: 'Dowód: podaj link http(s) (np. do pliku na Dysku Google).' }, 400);
    if (ans === 'tak_dok' && !evidence) return J({ code: 'need_evidence', msg: 'Ta odpowiedź wymaga linku do dokumentu.' }, 400);
    const hist = jparse(old && old.hist, []); if (old) hist.push({ answer: old.answer, note: old.note, evidence: old.evidence, by: old.by, at: old.at }); hist.splice(0, Math.max(0, hist.length - 20));
    const now = Date.now();
    await env.DB.prepare('INSERT INTO lsa_confirms (audit_id, rule, answer, note, evidence, by, at, hist) VALUES (?1,?2,?3,?4,?5,?6,?7,?8) ON CONFLICT(audit_id, rule) DO UPDATE SET answer = excluded.answer, note = excluded.note, evidence = excluded.evidence, by = excluded.by, at = excluded.at, hist = excluded.hist').bind(a.id, rule, ans, clip(b.note, 800), evidence, who, now, JSON.stringify(hist)).run();
    await env.DB.prepare('UPDATE lsa_audits SET updated = ?2 WHERE id = ?1').bind(a.id, now).run();
    await logEvent(env, a.id, who, 'confirm', `${rule}: ${ANSWERS[ans]}${old ? ' (zmiana z: ' + ANSWERS[old.answer] + ')' : ''}`);
    return J({ ok: true });
  }
  if ((m = path.match(/^\/audits\/([\w-]+)\/vendors$/)) && method === 'PUT') {
    const a = await getAudit(env, m[1], who); if (!a) return J({ code: 'not_found' }, 404);
    const b = await body(request); if (!b) return J({ code: 'bad' }, 400);
    const DPA = ['unknown', 'yes', 'no'];
    let key = String(b.key || '');
    if (!key) { const nm = clip(b.name, 80).trim(); if (!nm) return J({ code: 'bad' }, 400); key = 'm-' + nm.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40); }
    if (!/^[\w-]{1,60}$/.test(key)) return J({ code: 'bad_key' }, 400);
    const ex = await env.DB.prepare('SELECT * FROM lsa_vendors WHERE audit_id = ?1 AND key = ?2').bind(a.id, key).first();
    const dpa = DPA.includes(b.dpa) ? b.dpa : ex ? ex.dpa : 'unknown', dpf = DPA.includes(b.dpf) ? b.dpf : ex ? ex.dpf : 'unknown';
    if (!ex) await env.DB.prepare('INSERT INTO lsa_vendors (audit_id, key, name, cat, us, manual, detected, dpa, dpf, note) VALUES (?1,?2,?3,?4,?5,1,0,?6,?7,?8)').bind(a.id, key, clip(b.name || key, 80), clip(b.cat || 'other', 20), b.us ? 1 : 0, dpa, dpf, clip(b.note, 500)).run();
    else await env.DB.prepare('UPDATE lsa_vendors SET dpa = ?3, dpf = ?4, note = ?5, us = ?6 WHERE audit_id = ?1 AND key = ?2').bind(a.id, key, dpa, dpf, b.note === undefined ? ex.note : clip(b.note, 500), b.us === undefined ? ex.us : b.us ? 1 : 0).run();
    await logEvent(env, a.id, who, 'vendor', `${key}: DPA=${dpa}, DPF=${dpf}`);
    return J({ ok: true, key });
  }
  if ((m = path.match(/^\/audits\/([\w-]+)\/vendors\/([\w-]+)$/)) && method === 'DELETE') {
    const a = await getAudit(env, m[1], who); if (!a) return J({ code: 'not_found' }, 404);
    await env.DB.prepare('DELETE FROM lsa_vendors WHERE audit_id = ?1 AND key = ?2 AND manual = 1').bind(a.id, m[2]).run();
    return J({ ok: true });
  }
  if ((m = path.match(/^\/audits\/([\w-]+)\/behavior$/)) && method === 'PUT') {
    const a = await getAudit(env, m[1], who); if (!a) return J({ code: 'not_found' }, 404);
    const b = await body(request); if (!b) return J({ code: 'bad' }, 400);
    if (b.clear === true) { await env.DB.prepare('UPDATE lsa_audits SET behavior = NULL, updated = ?2 WHERE id = ?1').bind(a.id, Date.now()).run(); await logEvent(env, a.id, who, 'behavior_cleared', ''); return J({ ok: true }); }
    const pre = b.preConsent && typeof b.preConsent === 'object' ? b.preConsent : null;
    if (!pre) return J({ code: 'bad', msg: 'Brak pola preConsent' }, 400);
    const rec = { done: true, at: clip(b.at || new Date().toISOString().slice(0, 16).replace('T', ' '), 40), tool: clip(b.tool || 'wpis ręczny', 60), by: who, note: clip(b.note, 400), preConsent: { nonEssentialRequests: strList(pre.nonEssentialRequests, 40, 200), nonEssentialCookies: strList(pre.nonEssentialCookies, 40, 80) } };
    if (b.postConsent && typeof b.postConsent === 'object') rec.postConsent = { requests: strList(b.postConsent.requests, 40, 200), cookies: strList(b.postConsent.cookies, 40, 80) };
    await env.DB.prepare('UPDATE lsa_audits SET behavior = ?2, updated = ?3 WHERE id = ?1').bind(a.id, JSON.stringify(rec), Date.now()).run();
    await logEvent(env, a.id, who, 'behavior_saved', `przed zgodą: ${rec.preConsent.nonEssentialRequests.length} żądań, ${rec.preConsent.nonEssentialCookies.length} ciasteczek`);
    return J({ ok: true });
  }
  if ((m = path.match(/^\/audits\/([\w-]+)\/log$/)) && method === 'GET') {
    const a = await getAudit(env, m[1], who); if (!a) return J({ code: 'not_found' }, 404);
    const { results } = await env.DB.prepare('SELECT at, by, action, detail FROM lsa_log WHERE audit_id = ?1 ORDER BY id DESC LIMIT 200').bind(a.id).all();
    return J({ log: results });
  }
  return J({ code: 'not_found' }, 404);
}
export { ScanError };
