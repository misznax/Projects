// Schemat D1 (prefiks lsa_). Tworzony leniwie (CREATE TABLE IF NOT EXISTS), jak pozostałe tabele Workera.
const STMTS = [
  `CREATE TABLE IF NOT EXISTS lsa_audits (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, url TEXT NOT NULL, host TEXT NOT NULL, profile TEXT NOT NULL DEFAULT '{}', auth TEXT NOT NULL DEFAULT '{}', behavior TEXT, created INTEGER NOT NULL, updated INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS lsa_audits_owner ON lsa_audits(owner, updated)`,
  `CREATE TABLE IF NOT EXISTS lsa_scans (id TEXT PRIMARY KEY, audit_id TEXT NOT NULL, status TEXT NOT NULL, started INTEGER NOT NULL, finished INTEGER, state TEXT NOT NULL DEFAULT '{}', n INTEGER NOT NULL DEFAULT 0, err TEXT, summary TEXT)`,
  `CREATE INDEX IF NOT EXISTS lsa_scans_audit ON lsa_scans(audit_id, started)`,
  `CREATE TABLE IF NOT EXISTS lsa_pages (id INTEGER PRIMARY KEY AUTOINCREMENT, scan_id TEXT NOT NULL, url TEXT NOT NULL, status INTEGER, ctype TEXT, title TEXT, sig TEXT)`,
  `CREATE INDEX IF NOT EXISTS lsa_pages_scan ON lsa_pages(scan_id)`,
  `CREATE TABLE IF NOT EXISTS lsa_confirms (audit_id TEXT NOT NULL, rule TEXT NOT NULL, answer TEXT NOT NULL, note TEXT, evidence TEXT, by TEXT, at INTEGER NOT NULL, hist TEXT NOT NULL DEFAULT '[]', PRIMARY KEY (audit_id, rule))`,
  `CREATE TABLE IF NOT EXISTS lsa_vendors (audit_id TEXT NOT NULL, key TEXT NOT NULL, name TEXT NOT NULL, cat TEXT, us INTEGER NOT NULL DEFAULT 0, manual INTEGER NOT NULL DEFAULT 0, detected INTEGER NOT NULL DEFAULT 0, dpa TEXT NOT NULL DEFAULT 'unknown', dpf TEXT NOT NULL DEFAULT 'unknown', note TEXT, PRIMARY KEY (audit_id, key))`,
  `CREATE TABLE IF NOT EXISTS lsa_log (id INTEGER PRIMARY KEY AUTOINCREMENT, audit_id TEXT NOT NULL, at INTEGER NOT NULL, by TEXT, action TEXT NOT NULL, detail TEXT)`,
  `CREATE INDEX IF NOT EXISTS lsa_log_audit ON lsa_log(audit_id, at)`,
  `CREATE TABLE IF NOT EXISTS lsa_rl (h TEXT NOT NULL, hr INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (h, hr))`,
];
const ready = new WeakSet();
export async function ensure(env) {
  if (!env.DB) throw Object.assign(new Error('Brak powiązania D1 (DB)'), { code: 'no_db' });
  if (ready.has(env.DB)) return;
  await env.DB.batch(STMTS.map((s) => env.DB.prepare(s)));
  ready.add(env.DB);
}
export const uid = () => { const b = crypto.getRandomValues(new Uint8Array(9)); return [...b].map((x) => x.toString(36).padStart(2, '0')).join('').slice(0, 14); };
export const jparse = (s, d = null) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

export async function logEvent(env, auditId, by, action, detail) {
  await env.DB.prepare('INSERT INTO lsa_log (audit_id, at, by, action, detail) VALUES (?1, ?2, ?3, ?4, ?5)').bind(auditId, Date.now(), by || '', action, String(detail || '').slice(0, 600)).run();
}

// Limit żądań na godzinę z jednego użytkownika/IP (tylko skrót w bazie)
export async function limit(env, request, who, name, max) {
  const enc = new TextEncoder().encode(`${who}|${name}|${env.STATS_SALT || 'projects'}`);
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
  const hr = Math.floor(Date.now() / 36e5);
  await env.DB.prepare('INSERT INTO lsa_rl (h, hr, n) VALUES (?1, ?2, 1) ON CONFLICT(h, hr) DO UPDATE SET n = n + 1').bind(h, hr).run();
  const r = await env.DB.prepare('SELECT n FROM lsa_rl WHERE h = ?1 AND hr = ?2').bind(h, hr).first();
  return !r || r.n <= max;
}
