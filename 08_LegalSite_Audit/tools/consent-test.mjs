// Test zachowania cookies/żądań PRZED i PO zgodzie (Playwright). Użycie: node tools/consent-test.mjs https://strona.pl
// Wynik (JSON na stdout) wklej w aplikacji: audyt → Skan → „Test zachowania cookies” → JSON.
// Uwaga: to test przy jednym przebiegu w czystym profilu; nie zastępuje przeglądu ręcznego (np. wariantów banera).
import { chromium } from 'playwright';
import { VENDORS, COOKIE_NONESSENTIAL } from '../api/catalog.mjs';

const url = process.argv[2];
if (!/^https:\/\//i.test(url || '')) { console.error('Podaj adres https://… jako argument'); process.exit(2); }
const host = new URL(url).hostname.replace(/^www\./, '');
const NEED = VENDORS.filter((v) => v.consent === 'yes' || v.consent === 'maybe');
const vendorOf = (u) => NEED.find((v) => v.hosts.some((h) => u.includes(h)));
const ACCEPT = /(zaakceptuj wszystk|akceptuj wszystk|akceptuj[eę]|zgadzam si[eę]|accept all|allow all|i agree)/i;

async function measure(page, ctx, ms) {
  const reqs = new Set();
  const onReq = (r) => { const v = vendorOf(r.url()); if (v) reqs.add(`${v.name}: ${r.url().slice(0, 140)}`); };
  page.on('request', onReq);
  return { stop: async () => { await page.waitForTimeout(ms); page.off('request', onReq); const ck = (await ctx.cookies()).filter((c) => COOKIE_NONESSENTIAL.test(c.name)).map((c) => c.name); return { requests: [...reqs].slice(0, 40), cookies: [...new Set(ck)] }; } };
}

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ locale: 'pl-PL', userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 LegalSiteAuditConsentTest' });
  const page = await ctx.newPage();
  const m = await measure(page, ctx, 4000);
  await page.goto(url, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
  const pre = await m.stop();
  const out = { at: new Date().toISOString().slice(0, 16).replace('T', ' '), url, tool: 'consent-test', preConsent: { nonEssentialRequests: pre.requests, nonEssentialCookies: pre.cookies } };
  const btn = page.locator('button, a, [role=button]').filter({ hasText: ACCEPT }).first();
  if (await btn.count()) {
    const m2 = await measure(page, ctx, 4000);
    await btn.click({ timeout: 5000 }).catch(() => {});
    const post = await m2.stop();
    out.postConsent = { requests: post.requests, cookies: post.cookies };
  } else out.note = 'Nie znaleziono przycisku akceptacji – zmierzono tylko stan przed zgodą.';
  console.log(JSON.stringify(out, null, 2));
} finally { await browser.close(); }
