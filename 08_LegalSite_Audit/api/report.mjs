// Raport (JSON/CSV) i szkice dokumentów. Szkice są PROJEKTAMI do weryfikacji – nie zawierają niczego, czego użytkownik lub skan nie dostarczył (braki = [UZUPEŁNIJ: …]).
import { DELIVERABLES } from './deliverables.mjs';
import { collectDeliverables, RULES_VERSION, STATUS, GROUPS } from './rules.mjs';
import { DPA_SEARCH } from './catalog.mjs';

export const DISCLAIMER = 'Raport ma charakter pomocniczy i nie stanowi porady prawnej. Skan statyczny wykrywa tylko to, co widać w kodzie HTML i nagłówkach; nie wykonuje JavaScriptu ani testu zachowania cookies w przeglądarce (chyba że wynik takiego testu został dodany). Aplikacja nie podaje łącznego wskaźnika zgodności i nie stwierdza, że strona jest w pełni zgodna z prawem. Podstawy prawne mają oznaczony stopień weryfikacji i datę.';

export function buildReport({ audit, scanRow, scan, ev, vendors, behavior }) {
  const deliverables = collectDeliverables(ev.items, DELIVERABLES);
  const groups = Object.entries(GROUPS).map(([k, label]) => ({ k, label, items: ev.items.filter((i) => i.group === k) })).filter((g) => g.items.length);
  const unverified = ev.items.filter((i) => i.status !== 'na' && i.verify !== 'verified');
  return {
    generatedAt: Date.now(), rulesVersion: RULES_VERSION, disclaimer: DISCLAIMER,
    audit: { id: audit.id, name: audit.name, url: audit.url, host: audit.host, profile: audit.profile, auth: audit.auth },
    scan: scanRow ? { id: scanRow.id, status: scanRow.status, started: scanRow.started, finished: scanRow.finished, n: scanRow.n, err: scanRow.err || '', pre: scan ? scan.pre : {}, warnings: scan ? scan.warnings : [], pages: scan ? scan.pages : [], platform: scan ? scan.platform : [], cmp: scan ? scan.cmp : [] } : null,
    behavior: behavior || { done: false },
    stats: ev.stats, items: ev.items, open: ev.open.map((i) => i.id), deliverables, groups, vendors,
    unverifiedBasis: unverified.map((i) => ({ id: i.id, title: i.title, verify: i.verify, basis: i.basis })),
    facts: ev.facts,
  };
}

const csvCell = (v) => { let s = String(v ?? '').replace(/\r?\n/g, ' ').trim(); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
export function toCsv(rep) {
  const head = ['Lp', 'Grupa', 'Pozycja', 'Rodzaj', 'Priorytet', 'Status', 'Pewność', 'Podstawa prawna', 'Weryfikacja podstawy', 'Ustalenia', 'Dowód (adres i fragment)', 'Odpowiedź użytkownika', 'Notatka', 'Dowód (link)', 'Co dostarcza klient', 'Co zrobić'];
  const rows = [head];
  rep.items.forEach((i, n) => rows.push([n + 1, i.groupLabel, i.title, i.kindLabel, i.sev, i.statusLabel, i.conf, i.basis.join('; '), { verified: 'zweryfikowana', partial: 'częściowo zweryfikowana', unverified: 'niezweryfikowana' }[i.verify] + ' (' + i.verifiedOn + ')', (i.ev.join(' | ') || i.reason), (i.proof || []).map((x) => [x.where, x.what, x.code].filter(Boolean).join(' – ')).join(' || '), i.answerLabel, i.note, i.evidence, i.deliver.map((d) => DELIVERABLES[d]?.title).filter(Boolean).join('; '), i.fix]));
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}

const TODO = (what) => `[UZUPEŁNIJ: ${what}]`;
const HEAD = (t) => `PROJEKT DOKUMENTU – ${t}\nWygenerowano automatycznie (reguły ${RULES_VERSION}). To szkic do weryfikacji przez osobę uprawnioną do porad prawnych; nie publikuj bez przeglądu. Pola [UZUPEŁNIJ: …] wymagają danych od klienta.\n\n`;

export function draft(type, rep) {
  const s = rep.facts || {};
  const items = new Map(rep.items.map((i) => [i.id, i]));
  const vend = (rep.vendors || []).filter((v) => v.detected || v.manual);
  if (type === 'clause') {
    return HEAD('klauzula informacyjna pod formularzem') +
      `Administratorem Twoich danych osobowych jest ${TODO('pełna nazwa firmy, adres, NIP')}. Dane z formularza przetwarzamy w celu ${TODO('np. odpowiedzi na zapytanie / zawarcia i wykonania umowy')} na podstawie ${TODO('art. 6 ust. 1 lit. b lub f RODO – dobierz do celu')}. ` +
      `Dane będą przechowywane przez ${TODO('okres')}. Odbiorcami danych mogą być ${TODO('dostawcy: hosting, poczta, system rezerwacji – patrz zakładka Dostawcy')}. ` +
      `Masz prawo dostępu do danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, sprzeciwu oraz przenoszenia danych, a także prawo wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych. ` +
      `Podanie danych jest ${TODO('dobrowolne / wymagane – i skutki niepodania')}. Kontakt w sprawach danych: ${TODO('e-mail RODO')}. Więcej informacji: ${TODO('link do polityki prywatności')}.\n`;
  }
  if (type === 'rcp') {
    const head = ['Czynność przetwarzania', 'Kategorie osób', 'Kategorie danych', 'Cel', 'Podstawa prawna', 'Odbiorcy', 'Przekazanie poza EOG', 'Okres przechowywania', 'Środki bezpieczeństwa'];
    const rows = [head];
    const add = (...c) => rows.push(c.map((x) => x || TODO('…')));
    if (s.form) add('Obsługa zapytań z formularza', 'osoby kontaktujące się', 'imię, e-mail, telefon, treść wiadomości', 'odpowiedź na zapytanie', '', vend.filter((v) => ['email', 'booking'].includes(v.cat)).map((v) => v.name).join(', '), vend.some((v) => v.us) ? 'tak – ' + vend.filter((v) => v.us).map((v) => v.name).join(', ') : '', '', 'HTTPS, kontrola dostępu');
    if (s.newsletter) add('Newsletter', 'subskrybenci', 'e-mail, imię', 'wysyłka informacji handlowych', 'zgoda (art. 6 ust. 1 lit. a RODO; PKE art. 398)', vend.filter((v) => v.cat === 'email').map((v) => v.name).join(', '), '', 'do cofnięcia zgody', 'double opt-in, rejestr zgód');
    if (s.consumerSales) add('Sprzedaż i realizacja zamówień', 'klienci', 'dane identyfikacyjne, adresowe, zamówienia, płatności', 'wykonanie umowy, obowiązki podatkowe', 'art. 6 ust. 1 lit. b i c RODO', vend.filter((v) => v.cat === 'payment').map((v) => v.name).join(', '), '', '', '');
    if (s.health) add('Prowadzenie treningów – ankieta zdrowotna', 'klienci', 'dane o zdrowiu', 'bezpieczne ułożenie planu treningowego', 'wyraźna zgoda (art. 9 ust. 2 lit. a RODO)', '', '', '', 'ograniczony dostęp, szyfrowanie');
    if (s.analytics || s.ads) add('Analityka i marketing na stronie', 'odwiedzający', 'identyfikatory online, dane o aktywności', 'statystyki / marketing', 'zgoda (PKE art. 399; art. 6 ust. 1 lit. a RODO)', vend.filter((v) => ['analytics', 'marketing'].includes(v.cat)).map((v) => v.name).join(', '), vend.some((v) => v.us) ? 'tak' : '', '', 'baner zgód');
    if (rows.length === 1) add('', '', '', '', '', '', '', '', '');
    return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
  }
  if (type === 'policy') {
    const sec = [];
    sec.push(`1. Administrator danych\n${TODO('pełna nazwa, adres, NIP, e-mail do spraw danych' + (rep.audit.host ? ' – strona ' + rep.audit.host : ''))}. IOD: ${TODO('wyznaczono / nie wyznaczono')}.`);
    sec.push('2. Jakie dane i w jakim celu przetwarzamy\n' + [
      s.form ? `• Formularz kontaktowy – cel: odpowiedź na zapytanie; podstawa: ${TODO('art. 6 ust. 1 lit. b lub f')}; okres: ${TODO('')}.` : '',
      s.newsletter ? `• Newsletter – cel: wysyłka informacji handlowych; podstawa: zgoda; okres: do cofnięcia zgody${TODO(' + okres archiwizacji dowodu zgody')}.` : '',
      s.consumerSales ? `• Zamówienia i płatności – cel: wykonanie umowy i obowiązki prawne; okres: ${TODO('')}.` : '',
      s.health ? `• Dane o zdrowiu (ankieta) – cel: ${TODO('bezpieczne planowanie treningu')}; podstawa: wyraźna zgoda; okres: ${TODO('')}.` : '',
      (s.analytics || s.ads) ? `• Analityka i marketing (cookies) – cel: statystyki/reklama; podstawa: zgoda; szczegóły w polityce cookies.` : '',
    ].filter(Boolean).join('\n') || TODO('opisz rzeczywiste cele przetwarzania'));
    sec.push('3. Odbiorcy danych\n' + (vend.length ? vend.map((v) => `• ${v.name} (${v.cat || 'dostawca'})${v.us ? ' – USA' : ''}`).join('\n') : TODO('lista dostawców: hosting, poczta, narzędzia')) + '\n' + TODO('uzupełnij dostawców niewidocznych dla skanu: hosting, poczta, księgowość'));
    sec.push('4. Przekazywanie danych poza EOG\n' + (vend.some((v) => v.us) ? `Niektórzy dostawcy mają siedzibę w USA. Podstawa przekazania: ${TODO('certyfikat DPF dostawcy / standardowe klauzule umowne – wg ustaleń w zakładce Dostawcy')}.` : 'Nie wykryto dostawców spoza EOG – potwierdź.'));
    sec.push('5. Okres przechowywania\n' + TODO('okresy per cel (patrz rejestr czynności)'));
    sec.push('6. Twoje prawa\nPrawo dostępu do danych, sprostowania, usunięcia, ograniczenia przetwarzania, sprzeciwu, przenoszenia danych oraz cofnięcia zgody w dowolnym momencie (bez wpływu na zgodność z prawem wcześniejszego przetwarzania). Prawo wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych.');
    sec.push('7. Dobrowolność podania danych\n' + TODO('które dane są wymogiem umownym/ustawowym i skutki niepodania'));
    sec.push('8. Zautomatyzowane podejmowanie decyzji i profilowanie\n' + TODO('opisz, czy występuje profilowanie (np. reklamy)'));
    sec.push('9. Cookies\n' + (items.get('cookies.info') ? 'Szczegóły w polityce cookies: ' + TODO('link') : ''));
    return HEAD('szkielet polityki prywatności') + sec.join('\n\n') + '\n';
  }
  return null;
}

export const vendorLinks = (name) => ({ dpa: DPA_SEARCH(name) });
export { STATUS };
