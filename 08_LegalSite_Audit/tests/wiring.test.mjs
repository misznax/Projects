// Test podpięcia: prawdziwy 00_Worker/worker.js (bundle esbuild) + atrapa D1 → /08/api/lsa/* i /api/lsa/*.
// Pomijany, gdy brak esbuild (np. czysty CI) – wtedy zadziała build.py w deployu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import { makeD1 } from './d1shim.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const esb = ['/opt/npm-tools/node_modules/.bin/esbuild', path.join(root, 'node_modules/.bin/esbuild'), path.join(root, '05_Anatomia/node_modules/.bin/esbuild')].find(existsSync);
const out = '/tmp/lsa-worker.bundle.mjs';
let worker;
test.before(async () => {
  if (!esb) return;
  execFileSync(esb, [path.join(root, '00_Worker/worker.js'), '--bundle', '--format=esm', '--platform=neutral', '--main-fields=module,main', `--outfile=${out}`, '--log-level=error']);
  worker = (await import(pathToFileURL(out).href + '?t=' + Date.now())).default;
});
const skip = !esb && 'brak esbuild';
const env = () => ({ DB: makeD1() });
const req = (method, p, body, who = 'michal@test.pl') => new Request('http://localhost' + p, { method, body: body ? JSON.stringify(body) : undefined, headers: { 'Cf-Access-Authenticated-User-Email': who, ...(method !== 'GET' ? { 'x-lsa': '1' } : {}) } });

test('Worker: /api/lsa/meta odpowiada (JSON, reguły)', { skip }, async () => {
  const r = await worker.fetch(req('GET', '/api/lsa/meta'), env(), { waitUntil() {} });
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.ok(j.rulesVersion || j.rules, 'meta zawiera wersję/ reguły');
});
test('Worker: prefiks /08/api/lsa/meta obcinany jak w innych aplikacjach', { skip }, async () => {
  const r = await worker.fetch(req('GET', '/08/api/lsa/meta'), env(), { waitUntil() {} });
  assert.equal(r.status, 200);
});
test('Worker: lista audytów pusta, zapis bez x-lsa = 403, brak Access = 403', { skip }, async () => {
  const e = env();
  const l = await worker.fetch(req('GET', '/api/lsa/audits'), e, { waitUntil() {} });
  assert.equal(l.status, 200);
  const w = await worker.fetch(new Request('http://localhost/api/lsa/audits', { method: 'POST', body: '{}' }), e, { waitUntil() {} });
  assert.equal(w.status, 403);
  const noAccess = await worker.fetch(new Request('http://projects.example/api/lsa/audits'), e, { waitUntil() {} });
  assert.equal(noAccess.status, 403);
});
test('Worker: API 08 fail-closed – sfałszowany token / nagłówek Same-Origin bez weryfikacji Access = 403', { skip }, async () => {
  const e = env();
  const fake = 'eyJhbGciOiJSUzI1NiJ9.' + btoa(JSON.stringify({ exp: 9999999999 })).replace(/=/g, '') + '.x';
  const h1 = { 'Cf-Access-Jwt-Assertion': fake, 'Cf-Access-Authenticated-User-Email': 'x@y.pl' };
  assert.equal((await worker.fetch(new Request('https://projects.example/api/lsa/audits', { headers: h1 }), e, { waitUntil() {} })).status, 403);
  const h2 = { 'Sec-Fetch-Site': 'same-origin', 'Cf-Access-Authenticated-User-Email': 'x@y.pl' };
  assert.equal((await worker.fetch(new Request('https://projects.example/api/lsa/audits', { headers: h2 }), e, { waitUntil() {} })).status, 403);
});
test('Repo: aplikacja 08 bez własnej subdomeny (apps.json bez wpisu, wrangler bez nowych routes)', () => {
  const apps = JSON.parse(readFileSync(path.join(root, '00_Worker/apps.json'), 'utf8'));
  assert.equal(Object.values(apps).includes('08'), false);
  assert.ok(!/audyt/i.test(readFileSync(path.join(root, '00_Worker/wrangler.jsonc'), 'utf8')));
  assert.ok(existsSync(path.join(root, '08_LegalSite_Audit/index.html')));
});
