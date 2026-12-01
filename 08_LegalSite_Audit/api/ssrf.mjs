// Ochrona SSRF dla skanera. Zasady:
//  - tylko http/https, porty 80/443, bez danych logowania w URL,
//  - bez adresów IP, nazw lokalnych/wewnętrznych i nazw jednoczłonowych,
//  - nazwa rozwiązywana przez DNS-over-HTTPS; jeśli KTÓRYKOLWIEK adres jest prywatny/zarezerwowany → odmowa,
//  - przekierowania śledzone ręcznie, każdy skok sprawdzany od nowa (max 5),
//  - limit rozmiaru odpowiedzi i czasu.
// Uwaga: Worker nie może „przypiąć” IP do połączenia, więc ochrona przed DNS rebindingiem opiera się na
// ponownej walidacji w każdym skoku oraz na tym, że Workers nie mają dostępu do sieci prywatnych.
export class ScanError extends Error {
  constructor(code, msg) { super(msg || code); this.code = code; }
}

export const UA = 'LegalSiteAuditBot/1.0 (+https://aplikacje.smialo.org/08/; site compliance audit requested by the site owner)'; // nagłówki HTTP: tylko ASCII
const BAD_SUFFIX = /\.(localhost|local|internal|lan|home|corp|intranet|test|invalid|example|onion|arpa)$/i;

export function isPrivateIPv4(s) {
  const p = String(s).split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !(n >= 0 && n <= 255))) return true;
  const [a, b, c] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 192 && b === 168)
    || (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
}

export function parseIPv6(input) {
  let str = String(input).toLowerCase().replace(/^\[|\]$/g, '').split('%')[0];
  const m = str.match(/^(.*:)(\d+\.\d+\.\d+\.\d+)$/);
  if (m) {
    const q = m[2].split('.').map(Number);
    if (q.length !== 4 || q.some((n) => !(n >= 0 && n <= 255))) return null;
    str = m[1] + ((q[0] << 8) | q[1]).toString(16) + ':' + ((q[2] << 8) | q[3]).toString(16);
  }
  const halves = str.split('::');
  if (halves.length > 2) return null;
  const parse = (s) => (s === '' ? [] : s.split(':').map((x) => (/^[0-9a-f]{1,4}$/.test(x) ? parseInt(x, 16) : NaN)));
  const head = parse(halves[0]);
  const rest = halves.length === 2 ? parse(halves[1]) : [];
  if ([...head, ...rest].some(Number.isNaN)) return null;
  if (halves.length === 1) return head.length === 8 ? head : null;
  const fill = 8 - head.length - rest.length;
  if (fill < 1) return null;
  return [...head, ...Array(fill).fill(0), ...rest];
}

export function isPrivateIPv6(s) {
  const g = parseIPv6(s);
  if (!g) return true;
  const v4 = (hi, lo) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
  if (g.slice(0, 7).every((x) => x === 0)) return true; // :: i ::1
  if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return isPrivateIPv4(v4(g[6], g[7])); // ::ffff:a.b.c.d
  if (g[0] === 0x64 && g[1] === 0xff9b) return isPrivateIPv4(v4(g[6], g[7])); // NAT64
  if (g[0] === 0x2002) return isPrivateIPv4(v4(g[1], g[2])); // 6to4
  if (g.slice(0, 6).every((x) => x === 0)) return true; // ::/96
  if ((g[0] & 0xfe00) === 0xfc00) return true; // ULA
  if ((g[0] & 0xffc0) === 0xfe80 || (g[0] & 0xffc0) === 0xfec0) return true; // link-local, site-local
  if ((g[0] & 0xff00) === 0xff00) return true; // multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // dokumentacyjne
  return false;
}

export async function dohResolve(host, fetchFn = fetch) {
  const out = [];
  for (const [type, num] of [['A', 1], ['AAAA', 28]]) {
    const r = await fetchFn(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`, { headers: { accept: 'application/dns-json' } });
    if (!r.ok) throw new ScanError('dns', 'Błąd DNS (HTTP ' + r.status + ')');
    const j = await r.json();
    for (const a of j.Answer || []) if (a.type === num && a.data) out.push(a.data);
  }
  return out;
}

export async function guardUrl(raw, opts = {}) {
  let u;
  try { u = new URL(String(raw).trim()); } catch { throw new ScanError('bad_url', 'Nieprawidłowy adres URL'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new ScanError('bad_url', 'Dozwolone tylko http i https');
  if (u.username || u.password) throw new ScanError('bad_url', 'Adres z danymi logowania jest niedozwolony');
  if (opts.allowPrivate) return u; // wyłącznie testy lokalne (zmienna LSA_ALLOW_PRIVATE)
  const port = u.port || (u.protocol === 'https:' ? '443' : '80');
  if (port !== '80' && port !== '443') throw new ScanError('bad_port', 'Dozwolone tylko porty 80 i 443');
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || host.startsWith('[') || /^\d+(\.\d+){3}$/.test(host) || BAD_SUFFIX.test(host) || host === 'localhost') {
    throw new ScanError('blocked_host', 'Adres IP, nazwy lokalne i wewnętrzne są niedozwolone');
  }
  const addrs = await (opts.resolve || dohResolve)(host);
  if (!addrs.length) throw new ScanError('dns', 'Brak rekordów DNS dla ' + host);
  for (const a of addrs) {
    if (a.includes(':') ? isPrivateIPv6(a) : isPrivateIPv4(a)) throw new ScanError('private_ip', 'Domena wskazuje na adres prywatny lub zarezerwowany');
  }
  return u;
}

const TEXTUAL = /^(text\/|application\/(xhtml\+xml|xml|json|javascript|ld\+json|rss\+xml|atom\+xml))/i;

function decodeBody(bytes, ctype) {
  let cs = (ctype.match(/charset=([\w-]+)/i) || [])[1];
  if (!cs) {
    const head = new TextDecoder('latin1').decode(bytes.subarray(0, 2048));
    cs = (head.match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1];
  }
  try { return new TextDecoder(cs || 'utf-8').decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
}

export async function safeFetch(raw, o = {}) {
  const { fetchFn = fetch, maxBytes = 1_500_000, timeoutMs = 8000, maxRedirects = 5, method = 'GET', headers = {}, opts = {} } = o;
  let cur = raw;
  const chain = [], cookies = [];
  const t0 = Date.now();
  for (let i = 0; i <= maxRedirects; i++) {
    const u = await guardUrl(cur, opts);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeoutMs);
    try {
      let res;
      try {
        res = await fetchFn(u.href, { method, redirect: 'manual', signal: ac.signal, headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5', 'accept-language': 'pl,en;q=0.5', ...headers } });
      } catch (e) {
        throw new ScanError(e && e.name === 'AbortError' ? 'timeout' : 'network', e && e.name === 'AbortError' ? 'Przekroczono czas odpowiedzi' : 'Błąd połączenia: ' + String((e && e.message) || e).slice(0, 120));
      }
      const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
      for (const c of sc) cookies.push({ raw: c, url: u.href });
      const loc = res.headers.get('location');
      if ([301, 302, 303, 307, 308].includes(res.status) && loc) {
        chain.push({ url: u.href, status: res.status });
        try { await res.body?.cancel(); } catch { /* ignoruj */ }
        cur = new URL(loc, u).href;
        continue;
      }
      const ctype = res.headers.get('content-type') || '';
      let text = '', bytes = 0, truncated = false;
      if (method !== 'HEAD' && res.body && TEXTUAL.test(ctype)) {
        const reader = res.body.getReader();
        const parts = [];
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.length;
          parts.push(value);
          if (bytes > maxBytes) { truncated = true; try { await reader.cancel(); } catch { /* ignoruj */ } break; }
        }
        const buf = new Uint8Array(Math.min(bytes, maxBytes + 65536));
        let off = 0;
        for (const p of parts) { if (off + p.length > buf.length) break; buf.set(p, off); off += p.length; }
        text = decodeBody(buf.subarray(0, off), ctype);
      } else {
        try { await res.body?.cancel(); } catch { /* ignoruj */ }
      }
      return { url: u.href, status: res.status, headers: res.headers, ctype, text, bytes, truncated, chain, cookies, ms: Date.now() - t0 };
    } finally { clearTimeout(timer); }
  }
  throw new ScanError('redirects', 'Zbyt wiele przekierowań');
}

// robots.txt: prosta zgodność (grupa naszego bota albo *), najdłuższe dopasowanie wygrywa.
export function parseRobots(txt) {
  const groups = [];
  let cur = null, lastWasUA = false;
  for (let line of String(txt || '').split(/\r?\n/)) {
    line = line.replace(/#.*/, '').trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'user-agent') {
      if (!cur || !lastWasUA) { cur = { agents: [], rules: [] }; groups.push(cur); }
      cur.agents.push(v.toLowerCase()); lastWasUA = true;
    } else if ((k === 'allow' || k === 'disallow') && cur) {
      lastWasUA = false;
      if (v) cur.rules.push({ allow: k === 'allow', path: v });
    } else lastWasUA = false;
  }
  const mine = groups.find((g) => g.agents.some((a) => a !== '*' && 'legalsiteauditbot'.includes(a))) || groups.find((g) => g.agents.includes('*'));
  const rules = mine ? mine.rules : [];
  return (path) => {
    let best = null;
    for (const r of rules) {
      const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
      if (re.test(path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
    }
    return !best || best.allow;
  };
}
