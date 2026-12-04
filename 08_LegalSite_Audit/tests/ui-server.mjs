// Serwer deweloperski/testowy: serwuje index.html pod /08/ i API pod /08/api/lsa/* (D1 = atrapa w pamięci, fixture jako skanowana strona).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeD1 } from './d1shim.mjs';
import { startFixture } from './fixture-server.mjs';
import { lsaHandle } from '../api/index.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function startUi(port = 0, routes) {
  const env = { DB: makeD1(), LSA_ALLOW_PRIVATE: '1' };
  const fx = await startFixture(routes);
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://localhost');
    if (u.pathname === '/08/' || u.pathname === '/08/index.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(fs.readFileSync(path.join(root, 'index.html'))); }
    const m = u.pathname.match(/^\/08(\/api\/lsa\/.*)$/);
    if (!m) { res.writeHead(404); return res.end('nie ma'); }
    const chunks = []; for await (const c of req) chunks.push(c);
    u.pathname = m[1];
    const r = await lsaHandle(new Request(u, { method: req.method, headers: { 'Cf-Access-Authenticated-User-Email': 'michal@smialo.org', 'sec-fetch-site': 'same-origin', ...Object.fromEntries(Object.entries(req.headers).filter(([k]) => ['x-lsa', 'content-type'].includes(k))) }, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env, {}, u);
    res.writeHead(r.status, Object.fromEntries(r.headers)); res.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise((r) => srv.listen(port, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/08/`, fixture: fx.url, close: async () => { await new Promise((r) => { srv.closeAllConnections?.(); srv.close(r); }); await fx.close(); } };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await startUi(8788); console.log('UI:', s.url, 'fixture:', s.fixture); }
