// Katalog sygnatur: dostawcy zewnętrzni, narzędzia zgód (CMP), platformy.
// cat: analytics | marketing | embed | font | cdn | payment | email | booking | chat | captcha | social | other
// consent: 'yes' = zwykle wymaga zgody (PKE art. 399 / RODO), 'maybe' = zależy od konfiguracji, 'info' = wymaga informacji/oceny, 'no' = zwykle niezbędne
// us: dostawca z grupy podmiotów z USA (transfer poza EOG – sprawdź certyfikat DPF).
const V = (key, name, cat, consent, hosts, o = {}) => ({ key, name, cat, consent, hosts, us: !!o.us, inline: o.inline || [], note: o.note || '' });

export const VENDORS = [
  V('ga', 'Google Analytics', 'analytics', 'yes', ['google-analytics.com', 'analytics.google.com', 'googletagmanager.com/gtag/js'], { us: true, inline: [/gtag\(\s*['"]config['"]\s*,\s*['"](G|UA|AW)-/i, /['"]UA-\d{4,}-\d+['"]/, /_gaq\.push/] }),
  V('gtm', 'Google Tag Manager', 'analytics', 'maybe', ['googletagmanager.com/gtm.js', 'googletagmanager.com/ns.html'], { us: true, inline: [/googletagmanager\.com\/gtm\.js/i, /['"]GTM-[A-Z0-9]{4,}['"]/], note: 'Zawartość kontenera GTM jest niewidoczna ze skanu statycznego – sprawdź tagi w panelu GTM.' }),
  V('gads', 'Google Ads / DoubleClick', 'marketing', 'yes', ['googleadservices.com', 'doubleclick.net', 'googlesyndication.com'], { us: true }),
  V('meta', 'Meta Pixel / Facebook SDK', 'marketing', 'yes', ['connect.facebook.net', 'facebook.com/tr'], { us: true, inline: [/fbq\(\s*['"]init['"]/i] }),
  V('fbplug', 'Wtyczki Facebook/Instagram (embed)', 'social', 'yes', ['facebook.com/plugins', 'instagram.com/embed', 'platform.instagram.com', 'instagram.com/p/', 'www.instagram.com'], { us: true }),
  V('tiktok', 'TikTok Pixel', 'marketing', 'yes', ['analytics.tiktok.com', 'tiktok.com/embed'], { inline: [/ttq\.load\(/i] }),
  V('linkedin', 'LinkedIn Insight', 'marketing', 'yes', ['snap.licdn.com', 'px.ads.linkedin.com'], { us: true }),
  V('pinterest', 'Pinterest Tag', 'marketing', 'yes', ['s.pinimg.com/ct', 'ct.pinterest.com'], { us: true }),
  V('twitter', 'X/Twitter (pixel, widgety)', 'marketing', 'yes', ['static.ads-twitter.com', 'platform.twitter.com', 'syndication.twitter.com'], { us: true }),
  V('hotjar', 'Hotjar', 'analytics', 'yes', ['hotjar.com', 'static.hotjar.com'], { inline: [/hj\(\s*['"]/i, /hjid\s*[:=]/i] }),
  V('clarity', 'Microsoft Clarity', 'analytics', 'yes', ['clarity.ms'], { us: true, inline: [/clarity\(\s*['"]/i] }),
  V('matomo', 'Matomo', 'analytics', 'maybe', ['matomo.cloud', 'matomo.js', 'piwik.js'], { inline: [/_paq\.push/] }),
  V('plausible', 'Plausible', 'analytics', 'maybe', ['plausible.io'], { note: 'Analityka bez cookies – oceń, czy zgoda jest wymagana (zależy od konfiguracji).' }),
  V('youtube', 'YouTube (embed)', 'embed', 'yes', ['youtube.com/embed', 'youtube.com/iframe_api'], { us: true }),
  V('youtube-nc', 'YouTube (youtube-nocookie)', 'embed', 'maybe', ['youtube-nocookie.com'], { us: true, note: 'Tryb „nocookie” zmniejsza, ale nie wyklucza zapisu danych na urządzeniu.' }),
  V('vimeo', 'Vimeo (embed)', 'embed', 'yes', ['player.vimeo.com', 'vimeo.com/api'], { us: true }),
  V('gmaps', 'Mapy Google (embed/API)', 'embed', 'yes', ['maps.googleapis.com', 'google.com/maps/embed', 'maps.google.com', 'maps.gstatic.com'], { us: true }),
  V('gfonts', 'Google Fonts (zewnętrzne)', 'font', 'info', ['fonts.googleapis.com', 'fonts.gstatic.com'], { us: true, note: 'Rekomendacja: hostować czcionki lokalnie (przekazywanie adresu IP do Google).' }),
  V('recaptcha', 'Google reCAPTCHA', 'captcha', 'info', ['google.com/recaptcha', 'gstatic.com/recaptcha', 'recaptcha.net'], { us: true, note: 'Często uznawana za niezbędną dla bezpieczeństwa formularza – oceń i opisz w polityce.' }),
  V('hcaptcha', 'hCaptcha', 'captcha', 'info', ['hcaptcha.com'], { us: true }),
  V('turnstile', 'Cloudflare Turnstile', 'captcha', 'info', ['challenges.cloudflare.com'], { us: true }),
  V('cloudflare-ins', 'Cloudflare Web Analytics', 'analytics', 'maybe', ['static.cloudflareinsights.com'], { us: true }),
  V('stripe', 'Stripe', 'payment', 'no', ['js.stripe.com', 'checkout.stripe.com'], { us: true }),
  V('paypal', 'PayPal', 'payment', 'no', ['paypal.com', 'paypalobjects.com'], { us: true }),
  V('p24', 'Przelewy24', 'payment', 'no', ['przelewy24.pl']),
  V('payu', 'PayU', 'payment', 'no', ['payu.com', 'payu.pl']),
  V('tpay', 'Tpay', 'payment', 'no', ['tpay.com']),
  V('blik', 'BLIK', 'payment', 'no', ['blik.com']),
  V('mailchimp', 'Mailchimp', 'email', 'no', ['list-manage.com', 'chimpstatic.com', 'mailchimp.com'], { us: true }),
  V('mailerlite', 'MailerLite', 'email', 'no', ['mailerlite.com', 'assets.mailerlite.com']),
  V('getresponse', 'GetResponse', 'email', 'no', ['getresponse.com', 'getresponse.pl']),
  V('freshmail', 'FreshMail', 'email', 'no', ['freshmail.com', 'freshmail.pl']),
  V('brevo', 'Brevo (Sendinblue)', 'email', 'no', ['sibforms.com', 'sendinblue.com', 'brevo.com']),
  V('convertkit', 'ConvertKit/Kit', 'email', 'no', ['convertkit.com', 'kit.com'], { us: true }),
  V('calendly', 'Calendly', 'booking', 'maybe', ['calendly.com', 'assets.calendly.com'], { us: true }),
  V('booksy', 'Booksy', 'booking', 'maybe', ['booksy.com']),
  V('fitssey', 'Fitssey', 'booking', 'maybe', ['fitssey.com'], { us: true }),
  V('setmore', 'Setmore', 'booking', 'maybe', ['setmore.com'], { us: true }),
  V('tidio', 'Tidio (czat)', 'chat', 'maybe', ['tidio.co', 'tidiochat.com']),
  V('crisp', 'Crisp (czat)', 'chat', 'maybe', ['crisp.chat']),
  V('tawk', 'Tawk.to (czat)', 'chat', 'maybe', ['tawk.to'], { us: true }),
  V('intercom', 'Intercom (czat)', 'chat', 'maybe', ['intercom.io', 'intercomcdn.com'], { us: true }),
  V('livechat', 'LiveChat', 'chat', 'maybe', ['livechatinc.com', 'livechat.com']),
  V('drift', 'Drift (czat)', 'chat', 'maybe', ['drift.com', 'driftt.com'], { us: true }),
  V('jsdelivr', 'jsDelivr (CDN)', 'cdn', 'info', ['cdn.jsdelivr.net'], { note: 'CDN widzi adres IP odwiedzającego – rozważ hosting lokalny bibliotek.' }),
  V('cdnjs', 'cdnjs (CDN)', 'cdn', 'info', ['cdnjs.cloudflare.com'], { us: true }),
  V('unpkg', 'unpkg (CDN)', 'cdn', 'info', ['unpkg.com'], { us: true }),
  V('jquery', 'code.jquery.com (CDN)', 'cdn', 'info', ['code.jquery.com']),
  V('bootstrapcdn', 'BootstrapCDN', 'cdn', 'info', ['maxcdn.bootstrapcdn.com', 'stackpath.bootstrapcdn.com']),
  V('fontawesome', 'Font Awesome (CDN)', 'cdn', 'info', ['use.fontawesome.com', 'kit.fontawesome.com']),
  V('gravatar', 'Gravatar', 'cdn', 'info', ['gravatar.com', 'secure.gravatar.com'], { us: true }),
  V('disqus', 'Disqus', 'social', 'yes', ['disqus.com'], { us: true }),
  V('addthis', 'AddThis/ShareThis', 'social', 'yes', ['addthis.com', 'sharethis.com'], { us: true }),
  V('openai', 'Widget AI / OpenAI', 'chat', 'maybe', ['openai.com', 'chatgpt.com', 'botpress.cloud', 'voiceflow.com', 'landbot.io'], { us: true }),
];

export const CMPS = [
  { key: 'cookiebot', name: 'Cookiebot', re: /consent\.cookiebot\.com|consentcdn\.cookiebot\.com|cookiebot\.com\/uc\.js/i, blocks: true },
  { key: 'cookieyes', name: 'CookieYes', re: /cdn-cookieyes\.com|cookieyes\.com|cky-consent|cookie-law-info/i, blocks: true },
  { key: 'onetrust', name: 'OneTrust', re: /cdn\.cookielaw\.org|onetrust\.com|optanon/i, blocks: true },
  { key: 'usercentrics', name: 'Usercentrics', re: /usercentrics\.eu|app\.usercentrics/i, blocks: true },
  { key: 'iubenda', name: 'iubenda', re: /iubenda\.com|_iub\.csConfiguration/i, blocks: true },
  { key: 'termly', name: 'Termly', re: /termly\.io/i, blocks: true },
  { key: 'complianz', name: 'Complianz', re: /complianz|cmplz/i, blocks: true },
  { key: 'cookie-script', name: 'Cookie-Script', re: /cookie-script\.com/i, blocks: true },
  { key: 'osano', name: 'Osano', re: /osano\.com/i, blocks: true },
  { key: 'borlabs', name: 'Borlabs Cookie', re: /borlabs-cookie|borlabs\.io/i, blocks: true },
  { key: 'rcb', name: 'Real Cookie Banner', re: /real-cookie-banner|devowl\.io/i, blocks: true },
  { key: 'moove', name: 'GDPR Cookie Compliance (Moove)', re: /gdpr-cookie-compliance|moove_gdpr/i, blocks: true },
  { key: 'klaro', name: 'Klaro', re: /klaro(\.min)?\.js|kiprotect\.com\/klaro/i, blocks: true },
  { key: 'tarteaucitron', name: 'tarteaucitron', re: /tarteaucitron/i, blocks: true },
  { key: 'axeptio', name: 'Axeptio', re: /axept\.io|axeptio/i, blocks: true },
  { key: 'cookieconsent', name: 'cookieconsent (biblioteka JS)', re: /cookieconsent(\.min)?\.js|cc-window|cc-banner/i, blocks: false },
  { key: 'cookie-notice', name: 'Cookie Notice (baner informacyjny)', re: /cookie-notice|cookie_notice|cn-notice/i, blocks: false },
];

export const PLATFORMS = [
  { name: 'WordPress', re: /wp-content\/|wp-includes\/|wp-json/i },
  { name: 'WooCommerce', re: /woocommerce/i },
  { name: 'Elementor', re: /elementor/i },
  { name: 'Shopify', re: /cdn\.shopify\.com|myshopify\.com/i },
  { name: 'Wix', re: /wixstatic\.com|wix\.com\/|_wixCIDX/i },
  { name: 'Squarespace', re: /squarespace\.com|static1\.squarespace/i },
  { name: 'Webflow', re: /webflow\.com|data-wf-page/i },
  { name: 'PrestaShop', re: /prestashop/i },
  { name: 'IdoSell/IAI', re: /iai-shop|idosell/i },
  { name: 'Next.js', re: /_next\/static/i },
  { name: 'Astro', re: /astro-island|\/_astro\//i },
  { name: 'Cloudflare Pages/Workers', re: /cf-ray/i },
];

// Nazwy cookies zwykle niezwiązanych z niezbędnymi (heurystyka – oznaczana jako „prawdopodobne”)
export const COOKIE_NONESSENTIAL = /^(_ga|_gid|_gat|_gcl_|_fbp|_fbc|_hj|_clck|_clsk|ajs_|_pin_|_ttp|__utm|IDE|test_cookie|fr$|datr|_uet|MUID|ANONCHK|hubspotutk|__hs)/i;

export const DPA_SEARCH = (name) => 'https://www.google.com/search?q=' + encodeURIComponent(name + ' data processing addendum DPA RODO');
export const DPF_URL = 'https://www.dataprivacyframework.gov/list';

export function matchHostVendors(url) {
  const out = [];
  for (const v of VENDORS) for (const h of v.hosts) if (url.includes(h)) { out.push(v); break; }
  return out;
}
