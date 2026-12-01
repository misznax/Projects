import test from 'node:test';
import assert from 'node:assert/strict';
import { isPrivateIPv4, isPrivateIPv6, guardUrl, safeFetch, parseRobots, ScanError } from '../api/ssrf.mjs';

test('IPv4: adresy prywatne i zarezerwowane', () => {
  for (const ip of ['10.0.0.1', '127.0.0.1', '169.254.169.254', '172.16.5.4', '172.31.255.255', '192.168.1.1', '100.64.0.1', '0.0.0.0', '224.0.0.1', '198.18.0.1', 'abc', '1.2.3']) assert.equal(isPrivateIPv4(ip), true, ip);
  for (const ip of ['8.8.8.8', '1.1.1.1', '172.32.0.1', '93.184.216.34']) assert.equal(isPrivateIPv4(ip), false, ip);
});
test('IPv6: loopback, ULA, link-local, mapped, NAT64, 6to4', () => {
  for (const ip of ['::1', '::', 'fc00::1', 'fd12:3456::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:10.1.2.3', '64:ff9b::a00:1', '2002:c0a8:0101::1', 'ff02::1', '2001:db8::1', 'nonsense']) assert.equal(isPrivateIPv6(ip), true, ip);
  for (const ip of ['2606:4700:4700::1111', '2a00:1450:4001:81b::200e', '::ffff:8.8.8.8']) assert.equal(isPrivateIPv6(ip), false, ip);
});
test('guardUrl: odrzuca niebezpieczne adresy', async () => {
  const pub = async () => ['93.184.216.34'];
  for (const u of ['ftp://example.com/', 'file:///etc/passwd', 'http://user:pw@example.com/', 'http://example.com:8080/', 'http://localhost/', 'http://127.0.0.1/', 'http://[::1]/', 'http://intranet/', 'http://srv.local/', 'http://169.254.169.254/latest/meta-data', 'http://2130706433/', 'javascript:alert(1)', 'not a url']) {
    await assert.rejects(() => guardUrl(u, { resolve: pub }), ScanError, u);
  }
  await assert.rejects(() => guardUrl('https://rebind.net/', { resolve: async () => ['93.184.216.34', '10.0.0.5'] }), (e) => e.code === 'private_ip');
  await assert.rejects(() => guardUrl('https://nodns.net/', { resolve: async () => [] }), (e) => e.code === 'dns');
  const u = await guardUrl('https://www.przyklad.pl/a?b=1', { resolve: pub });
  assert.equal(u.hostname, 'www.przyklad.pl');
});
test('safeFetch: przekierowanie na adres prywatny jest blokowane w każdym skoku', async () => {
  const resolve = async (h) => (h === 'good.net' ? ['93.184.216.34'] : ['10.0.0.1']);
  const fetchFn = async (u) => (u.startsWith('https://good.net') ? new Response('', { status: 302, headers: { location: 'https://evil.net/x' } }) : new Response('x'));
  await assert.rejects(() => safeFetch('https://good.net/', { fetchFn, opts: { resolve } }), (e) => e.code === 'private_ip');
});
test('safeFetch: limit przekierowań, limit rozmiaru i typ', async () => {
  const resolve = async () => ['93.184.216.34'];
  const loop = async (u) => new Response('', { status: 302, headers: { location: u + 'a' } });
  await assert.rejects(() => safeFetch('https://x.net/', { fetchFn: loop, opts: { resolve } }), (e) => e.code === 'redirects');
  const big = async () => new Response('a'.repeat(5000), { status: 200, headers: { 'content-type': 'text/html' } });
  const r = await safeFetch('https://x.net/', { fetchFn: big, maxBytes: 1000, opts: { resolve } });
  assert.equal(r.truncated, true);
  const bin = async () => new Response('PNG', { status: 200, headers: { 'content-type': 'image/png' } });
  assert.equal((await safeFetch('https://x.net/', { fetchFn: bin, opts: { resolve } })).text, '');
});
test('robots.txt: grupa * i najdłuższe dopasowanie', () => {
  const ok = parseRobots('User-agent: *\nDisallow: /prywatne/\nAllow: /prywatne/publiczne\nDisallow: /*.pdf$\n');
  assert.equal(ok('/'), true); assert.equal(ok('/prywatne/x'), false); assert.equal(ok('/prywatne/publiczne'), true); assert.equal(ok('/a.pdf'), false); assert.equal(ok('/a.pdfx'), true);
  const all = parseRobots('User-agent: LegalSiteAuditBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n');
  assert.equal(all('/'), false);
});
