// Legal Rules Engine: reguły warunkowe z wersją i stopniem weryfikacji podstawy prawnej.
// Fakty = profil + skan + potwierdzenia użytkownika. Nie ma jednego „% zgodności” i nigdy nie ma statusu „100% zgodna”.
// Każda reguła odpowiada na: CO (title/fix) · DLACZEGO (basis/why) · JAK (builder: gdzie/kroki/weryfikacja).
import { LINKS } from './deliverables.mjs';
import { hasDoc } from './scanner.mjs';

export const RULES_VERSION = '2026-12-02.1';
const ON = '2026-12-02';
const SEV = { wysoki: 3, sredni: 2, niski: 1 };
export const KIND = { obowiazek: 'Obowiązek prawny', zalezny: 'Wymóg zależny od okoliczności', dobra_praktyka: 'Dobra praktyka', techniczna: 'Rekomendacja techniczna' };
export const STATUS = {
  ok_confirmed: 'Potwierdzone przez użytkownika', ok_detected: 'Wykryte na stronie (do weryfikacji merytorycznej)', gap: 'Brak / niezgodność',
  check: 'Wykryto – wymaga sprawdzenia', unknown: 'Brak danych – odpowiedz', pending: 'Do sprawdzenia (zadanie)', na: 'Nie dotyczy',
};
export const ANSWERS = { tak: 'Potwierdzam', nie: 'Nie', nie_wiem: 'Nie wiem', sprawdze: 'Muszę to sprawdzić', tak_dok: 'Potwierdzam i załączam dokument' };
export const GROUPS = { ident: 'Tożsamość i kontakt', rodo: 'Dane osobowe (RODO)', cookies: 'Cookies i śledzenie', shop: 'Sprzedaż konsumencka', a11y: 'Dostępność', tech: 'Bezpieczeństwo i jakość techniczna', special: 'Przypadki szczególne' };

export const PROFILE_FIELDS = [
  { k: 'form', label: 'Strona ma formularz kontaktowy / zapytań', hint: 'zbiera imię, e-mail, telefon' },
  { k: 'newsletter', label: 'Newsletter / informacje handlowe', hint: 'zapis e-mail na listę' },
  { k: 'sells', label: 'Sprzedaż online lub płatności na stronie', hint: 'sklep, pakiety, kursy' },
  { k: 'booking', label: 'Rezerwacje / konta użytkowników', hint: 'kalendarz, logowanie' },
  { k: 'analytics', label: 'Analityka (np. GA, Clarity)', hint: 'mierzysz ruch' },
  { k: 'ads', label: 'Reklamy / piksele remarketingowe', hint: 'Meta Pixel, Google Ads' },
  { k: 'chat', label: 'Czat na stronie', hint: 'Tidio, Crisp, Messenger' },
  { k: 'aiChat', label: 'Czat lub asystent AI', hint: 'bot odpowiadający klientom' },
  { k: 'health', label: 'Zbierasz dane o zdrowiu', hint: 'ankieta, kontuzje, leki, pomiary' },
  { k: 'minors', label: 'Usługi dla osób poniżej 16 lat', hint: 'młodzież, zgoda rodzica' },
  { k: 'promos', label: 'Stosujesz obniżki cen / promocje', hint: 'cena przed i po' },
  { k: 'dated', label: 'Usługi z oznaczonym terminem', hint: 'zajęcia w konkretnym dniu/godzinie' },
  { k: 'largeScale', label: 'Przetwarzanie na dużą skalę lub systematyczny monitoring', hint: 'rzadko dla małej firmy' },
];

const R = (st, conf, ...ev) => ({ st, conf, ev: ev.flat().filter(Boolean) });
const NOSCAN = R('unknown', 'brak skanu', 'Skan nie został jeszcze wykonany – uruchom skan w zakładce Skan.');
const fmtList = (a, n = 5) => (a.length > n ? a.slice(0, n).join(', ') + ` (+${a.length - n})` : a.join(', '));
const needsConsent = (v) => v.consent === 'yes' || v.consent === 'maybe';

export function buildFacts(profile = {}, scan = null, vendorRows = [], behavior = null) {
  const p = { size: 'micro', audience: 'b2c', ...profile };
  const s = scan;
  const V = (cat) => (s ? s.vendors.filter((v) => v.cat === cat) : []);
  const f = { p, s, hasScan: !!s, vendorRows, behavior };
  f.sells = !!p.sells || !!(s && (s.words.orderBtn || (s.words.cart && s.words.price) || V('payment').length));
  f.booking = !!p.booking || !!(s && V('booking').length);
  f.newsletter = !!p.newsletter || !!(s && s.forms.some((x) => x.newsletter));
  f.form = !!p.form || !!(s && s.formsPersonal.length);
  f.analytics = !!p.analytics || !!(s && V('analytics').length);
  f.ads = !!p.ads || !!(s && V('marketing').length);
  f.chat = !!p.chat || !!(s && V('chat').length);
  f.aiChat = !!p.aiChat || !!(s && s.words.aiChat);
  f.health = !!p.health || !!(s && s.forms.some((x) => x.health));
  f.minors = !!p.minors;
  f.eservice = f.form || f.newsletter || f.sells || f.booking;
  f.collectsData = f.eservice || f.analytics || f.ads || f.chat;
  f.b2c = p.audience !== 'b2b';
  f.consumerSales = f.sells && f.b2c;
  f.consentVendors = s ? s.vendors.filter(needsConsent) : [];
  f.nonEssential = f.analytics || f.ads || f.consentVendors.length > 0;
  f.usVendors = [...(s ? s.vendors.filter((v) => v.us) : []), ...vendorRows.filter((r) => r.us && !(s && s.vendors.some((v) => v.key === r.key)))];
  return f;
}

// ── Definicje reguł ──────────────────────────────────────────────────────────
// applies(f) → true | false | 'powód nie dotyczy'
export const RULES = [
  // ───────────── Tożsamość i kontakt
  {
    id: 'ident.provider', group: 'ident', title: 'Dane identyfikujące usługodawcę na stronie', kind: 'zalezny', sev: 'wysoki',
    basis: ['UŚUDE art. 5 (obowiązki informacyjne usługodawcy)', 'UPK art. 12 (informacje przed zawarciem umowy – sprzedaż konsumencka)'], verify: 'partial', src: [LINKS.isap.uslude, LINKS.isap.upk],
    why: 'Odwiedzający musi wiedzieć, kto prowadzi stronę i jak się z nim skontaktować (dane firmy, adres, e-mail, numery rejestrowe). Dokładny zakres elementów sprawdź w aktualnym tekście ustawy.',
    applies: (f) => f.eservice || f.collectsData || 'Strona nie świadczy usług elektronicznych ani nie zbiera danych – dane firmy nadal zalecane (dobra praktyka).',
    check(f) {
      if (!f.s) return NOSCAN; const i = f.s.ident, miss = [];
      if (!i.email.length) miss.push('adres e-mail');
      if (!(i.street && i.postal)) miss.push('adres (ulica i kod pocztowy)');
      if (!i.nip.length) miss.push('NIP'); else if (i.nip.some((n) => !n.valid)) miss.push('poprawny NIP (suma kontrolna nie zgadza się)');
      const have = [i.email.length ? 'e-mail ' + fmtList(i.email, 2) : '', i.phone.length ? 'telefon ' + fmtList(i.phone, 2) : '', i.street && i.postal ? 'adres ' + (i.addr || '') : i.postal ? 'kod pocztowy ' + (i.addr || '') + ' (bez ulicy)' : '', i.nip.length ? 'NIP ' + i.nip.map((n) => n.nip + (n.valid ? '' : ' (błędny)')).join(', ') : '', i.regon.length ? 'REGON ' + i.regon.join(', ') : '', i.krs.length ? 'KRS ' + i.krs.join(', ') : ''].filter(Boolean);
      const ev = have.length ? ['Znaleziono na stronie: ' + have.join('; ') + '.'] : [];
      return miss.length ? R('gap', 'wykryte (skan statyczny)', 'Nie wykryto: ' + miss.join(', ') + '.', ...ev) : R('ok', 'wykryte (skan statyczny)', ...ev);
    },
    consequence: 'Brak podstawowych danych utrudnia kontakt i może stanowić naruszenie obowiązków informacyjnych (ryzyko postępowania UOKiK/UODO).',
    fix: 'Uzupełnij stopkę i podstronę Kontakt o pełne dane firmy jako zwykły tekst.', ask: 'Czy pełne dane firmy (nazwa, adres, NIP, e-mail) są widoczne na stronie?', deliver: ['firma'],
    builder: { where: 'Stopka + /kontakt + polityka prywatności.', steps: ['Zweryfikuj dane w CEIDG/KRS i wstaw jako tekst.', 'Uruchom skan ponownie – pozycja powinna przejść na „Wykryte”.'], verify: 'Wyświetl źródło strony (Ctrl+U) i wyszukaj NIP – musi być w HTML, nie w obrazku.' },
  },
  // ───────────── RODO
  {
    id: 'rodo.policy', group: 'rodo', title: 'Polityka prywatności / informacja o przetwarzaniu danych', kind: 'obowiazek', sev: 'wysoki',
    basis: ['RODO art. 13 i 14 (obowiązek informacyjny)', 'RODO art. 12 (przejrzysta komunikacja)'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Osoba, od której zbierasz dane (formularz, newsletter, zamówienie, ciasteczka analityczne), musi dostać informacje o administratorze, celach, podstawach prawnych, odbiorcach, okresie i swoich prawach.',
    applies: (f) => f.collectsData || 'Nie wykryto zbierania danych – jeśli strona jest wyłącznie wizytówką bez formularzy i śledzenia, polityka nie jest wymagana (zalecana).',
    check(f) {
      if (!f.s) return NOSCAN;
      const pv = f.s.privacy;
      if (!pv) return R('check', 'stary skan', 'Skan wykonano starszą wersją narzędzia – uruchom skan ponownie, aby sprawdzić treść polityki.');
      if (pv.verdict === 'ok') return R('ok', 'wykryte (treść pobrana i sprawdzona)', `Strona polityki: ${pv.url} (HTTP ${pv.status}, ${pv.words} słów). Wykryte frazy: ${fmtList(pv.found, 6)}.`);
      if (pv.verdict === 'thin') return R('gap', 'wykryte (treść pobrana)', `Strona ${pv.url} jest nazwana jak polityka prywatności, ale ${pv.reason}.`, 'Treść jest zbyt krótka lub niekompletna, by uznać ją za politykę prywatności.');
      if (pv.verdict === 'broken') return R('gap', 'wykryte (link nie działa)', 'Link do polityki prywatności prowadzi do błędu: ' + fmtList(pv.broken.map((x) => `${x.href} (HTTP ${x.status || 'błąd'})`), 2));
      if (pv.verdict === 'unfetched') return R('check', 'niepełny skan', `Znaleziono link do polityki (${pv.links[0].href}), ale ${pv.reason} – sprawdź ręcznie.`);
      return R('gap', 'wykryte (skan statyczny)', `Nie znaleziono strony ani linku do polityki prywatności na ${f.s.okN} przeskanowanych stronach (sprawdzono menu, stopkę i treść stron).`);
    },
    consequence: 'Naruszenie obowiązku informacyjnego – ryzyko kontroli i kary administracyjnej UODO.', fix: 'Opublikuj politykę prywatności i podlinkuj ją w stopce oraz przy każdym formularzu.',
    ask: 'Czy polityka prywatności jest opublikowana i podlinkowana w stopce?', deliver: ['firma', 'rodo_kontakt', 'opis_przetwarzania', 'dok_zatwierdzenie'],
    builder: { where: 'Podstrona /polityka-prywatnosci + link w stopce.', steps: ['Zbierz arkusz od klienta (opis przetwarzania).', 'Wygeneruj szkielet (Dokumenty → Szkielet polityki), uzupełnij, oddaj do przeglądu prawnika.', 'Opublikuj, podlinkuj w stopce i pod formularzami.'], verify: 'Uruchom skan ponownie; sprawdź w stopce na kilku podstronach.' },
  },
  {
    id: 'rodo.policy_content', group: 'rodo', title: 'Zawartość polityki prywatności (elementy z art. 13)', kind: 'obowiazek', sev: 'sredni',
    basis: ['RODO art. 13 ust. 1 lit. a–f', 'RODO art. 13 ust. 2 lit. a–f'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Polityka musi zawierać m.in.: tożsamość i kontakt administratora, cele i podstawy prawne, odbiorców, okres przechowywania, prawa osoby, prawo skargi do organu nadzorczego, informację o dobrowolności podania danych.',
    applies: (f) => f.collectsData || false,
    check(f) {
      if (!f.s) return NOSCAN;
      const pv = f.s.privacy || {};
      if (!f.s.privacyEl) return pv.verdict === 'unfetched' ? R('check', 'niepełny skan', 'Polityka jest dostępna tylko jako plik/link, którego treści skan nie przeanalizował (np. PDF) – sprawdź ręcznie.') : R('unknown', 'brak danych', pv.verdict === 'broken' ? 'Link do polityki nie działa – brak treści do oceny.' : 'Brak polityki do oceny treści.');
      const el = f.s.privacyEl, need = { administrator: 'administrator', cel: 'cele', podstawa: 'podstawy prawne', odbiorcy: 'odbiorcy', okres: 'okres przechowywania', prawa: 'prawa osoby (dostęp, sprostowanie, usunięcie, ograniczenie, sprzeciw, przenoszenie)', skarga: 'prawo skargi do UODO', dobrowolnosc: 'dobrowolność/wymóg podania danych', kontakt: 'kontakt' };
      if (f.newsletter || f.analytics || f.ads) need.cofniecie = 'prawo do cofnięcia zgody';
      const miss = Object.entries(need).filter(([k]) => !el[k]).map(([, v]) => v);
      const ev = [`Analiza słów kluczowych na stronie: ${f.s.privacyUrl} (${pv.words || '?'} słów; skan sprawdza obecność fraz, nie poprawność ani kompletność merytoryczną).`];
      return miss.length ? R('gap', 'wykryte (słowa kluczowe)', ...ev, 'Nie wykryto fraz dotyczących: ' + miss.join('; ')) : R('ok', 'wykryte (słowa kluczowe)', ...ev, 'Wykryto frazy dla wszystkich wymaganych elementów – nadal wymagany przegląd merytoryczny.');
    },
    consequence: 'Niepełna informacja = naruszenie art. 13; ryzyko wezwania UODO do uzupełnienia.', fix: 'Uzupełnij politykę o brakujące elementy (patrz lista) zgodnie z rzeczywistym przetwarzaniem.',
    ask: 'Czy polityka zawiera wszystkie elementy z art. 13 i zgadza się z faktycznym przetwarzaniem?', deliver: ['opis_przetwarzania', 'rodo_kontakt', 'dok_zatwierdzenie'],
    builder: { where: 'Polityka prywatności (sekcje wg szkieletu).', steps: ['Porównaj brakujące elementy z listą art. 13 ust. 1–2 (link do tekstu).', 'Dopisz sekcje wg arkusza klienta; nie kopiuj cudzych polityk bez dopasowania.', 'Przegląd prawnika.'], verify: 'Skan ponowny + ręczne porównanie z arkuszem przetwarzania.' },
  },
  {
    id: 'rodo.form_clause', group: 'rodo', title: 'Klauzula informacyjna przy formularzach', kind: 'obowiazek', sev: 'wysoki',
    basis: ['RODO art. 13 (informacje w momencie pozyskiwania danych)'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Informacja o przetwarzaniu ma być podana w chwili zbierania danych – przy formularzu powinna być krótka klauzula lub wyraźny link do polityki.',
    applies: (f) => f.form || false,
    check(f) {
      if (!f.s) return NOSCAN;
      const forms = f.s.formsPersonal; if (!forms.length) return R('unknown', 'brak danych', 'Profil mówi o formularzu, ale skan nie znalazł formularza w HTML (formularz może być osadzony z zewnętrznej usługi lub ładowany skryptem).');
      const bad = forms.filter((x) => !x.clause);
      return bad.length ? R('gap', 'prawdopodobne (heurystyka)', `Formularze bez klauzuli/odnośnika do polityki w treści formularza: ${bad.length} z ${forms.length}`, 'Strony: ' + fmtList([...new Set(bad.map((x) => x.page))], 3)) : R('ok', 'wykryte (heurystyka)', `Klauzula/odnośnik wykryte w ${forms.length} formularzach.`);
    },
    consequence: 'Zbieranie danych bez informacji o przetwarzaniu – ryzyko zarzutu naruszenia art. 13.', fix: 'Dodaj pod przyciskiem wysyłki krótką klauzulę z linkiem do polityki prywatności.',
    ask: 'Czy pod każdym formularzem jest klauzula informacyjna lub link do polityki?', deliver: ['rodo_kontakt', 'opis_przetwarzania'],
    builder: { where: 'Szablon formularza (Contact Form 7/Elementor/własny HTML).', steps: ['Użyj szkicu z Dokumenty → Klauzula pod formularzem; podmień dane administratora.', 'Link do polityki ma być klikalny (nowa karta).'], verify: 'Skan ponowny – heurystyka szuka słów „polityka prywatności”/„administrator” w treści formularza.' },
  },
  {
    id: 'rodo.consent_checkbox', group: 'rodo', title: 'Poprawność pól zgody (niezaznaczone, rozdzielone)', kind: 'obowiazek', sev: 'wysoki',
    basis: ['RODO art. 7 (warunki wyrażenia zgody)', 'PKE art. 398 (informacja handlowa)'], verify: 'partial', src: [LINKS.rodoText, LINKS.isap.pke],
    why: 'Zgoda musi być dobrowolna i wyraźna: pole nie może być domyślnie zaznaczone, a zgody marketingowej nie wolno łączyć z regulaminem lub niezbędną zgodą.',
    applies: (f) => (f.s ? f.s.forms.some((x) => x.checks.length) : f.form || f.newsletter) || false,
    check(f) {
      if (!f.s) return NOSCAN;
      const all = f.s.forms.flatMap((x) => x.checks.map((c) => ({ ...c, page: x.page, bundled: x.marketingBundled })));
      const pre = all.filter((c) => c.checked), bund = f.s.forms.filter((x) => x.marketingBundled);
      if (pre.length || bund.length) return R('gap', 'wykryte (skan statyczny)', pre.length ? `Pola zaznaczone domyślnie: ${pre.length} (${fmtList(pre.map((c) => c.name || 'bez nazwy'), 3)})` : '', bund.length ? `Zgoda marketingowa połączona z regulaminem/polityką w jednym polu: ${bund.length} formularzy` : '');
      return R('ok', 'wykryte (skan statyczny)', `Przeanalizowano ${all.length} pól wyboru: brak domyślnie zaznaczonych i brak zgód zbiorczych.`);
    },
    consequence: 'Zgoda wyrażona przez domyślnie zaznaczone pole może być uznana za nieważną – dane przetwarzane bez podstawy prawnej.', fix: 'Rozdziel zgody, odznacz pola domyślnie, każdą zgodę opisz osobno.',
    ask: 'Czy każda zgoda ma własne, niezaznaczone pole?', deliver: ['zgody'],
    builder: { where: 'Formularze (HTML / wtyczka formularzy).', steps: ['Usuń atrybut checked; rozdziel pola: regulamin/polityka (informacja) vs zgoda marketingowa.', 'Zapisuj treść zgody i datę.'], verify: 'Skan ponowny.' },
  },
  {
    id: 'rodo.newsletter', group: 'rodo', title: 'Newsletter: odrębna zgoda i potwierdzenie zapisu', kind: 'obowiazek', sev: 'wysoki',
    basis: ['PKE art. 398 (informacje handlowe wymagają zgody)', 'RODO art. 6 i 7'], verify: 'verified', src: [LINKS.isap.pke, LINKS.rodoText],
    why: 'Wysyłka informacji handlowych drogą elektroniczną wymaga uprzedniej zgody odbiorcy; zgodę trzeba umieć udowodnić (data, treść, źródło).',
    applies: (f) => f.newsletter || false,
    check(f) {
      if (!f.s) return NOSCAN;
      const nf = f.s.forms.filter((x) => x.newsletter);
      if (!nf.length) return R('unknown', 'brak danych', 'Profil wskazuje newsletter, ale skan nie znalazł formularza zapisu w HTML (może być osadzony z narzędzia).');
      const noCheck = nf.filter((x) => !x.consentLike && !x.clause);
      if (noCheck.length) return R('gap', 'prawdopodobne (heurystyka)', `Formularze zapisu bez widocznej zgody/klauzuli: ${noCheck.length} z ${nf.length}`);
      return R('check', 'wykryte (heurystyka)', 'Formularz zapisu ma pole zgody/klauzulę. Podwójne potwierdzenie (double opt-in) i dowód zgody nie są widoczne ze skanu – potwierdź w narzędziu mailingowym.');
    },
    consequence: 'Wysyłka bez zgody to ryzyko skargi do UODO/UOKE (nieuczciwa praktyka rynkowa).', fix: 'Dodaj odrębną zgodę, włącz double opt-in i zapis dowodu zgody.',
    ask: 'Czy zapis na newsletter wymaga potwierdzenia e-mailem i zapisujecie dowód zgody?', deliver: ['zgody', 'narzedzia'],
    builder: { where: 'Formularz + panel narzędzia mailingowego.', steps: ['Włącz double opt-in; zapisuj datę/IP/treść zgody.', 'Zrzut ustawień jako dowód.'], verify: 'Zapisz się testowym adresem i sprawdź, czy wymagane jest kliknięcie w link potwierdzający.' },
  },
  {
    id: 'rodo.health', group: 'rodo', title: 'Dane o zdrowiu: odrębna, wyraźna zgoda i minimalizacja', kind: 'zalezny', sev: 'wysoki',
    basis: ['RODO art. 9 (szczególne kategorie danych)', 'RODO art. 7'], verify: 'partial', src: [LINKS.rodoText],
    why: 'Dane o zdrowiu (ankieta zdrowotna, kontuzje, leki) to szczególna kategoria – wymagają szczególnej podstawy (zwykle wyraźnej zgody) i wyższych zabezpieczeń. Treść art. 9 sprawdź w aktualnym tekście rozporządzenia.',
    applies: (f) => f.health || false,
    check(f) {
      if (!f.s) return NOSCAN;
      const hf = f.s.forms.filter((x) => x.health);
      if (!hf.length) return R('unknown', 'brak danych', 'Profil wskazuje dane o zdrowiu, ale skan nie znalazł takiego formularza (może być poza stroną).');
      const noConsent = hf.filter((x) => !x.checks.some((c) => /(zdrow|medycz|wyra[żz]n\w*\s+zgod)/i.test(c.ctx)));
      return noConsent.length ? R('gap', 'prawdopodobne (heurystyka)', `Formularze z polami zdrowotnymi bez odrębnego pola zgody dotyczącego zdrowia: ${noConsent.length} z ${hf.length}`, 'Strony: ' + fmtList([...new Set(noConsent.map((x) => x.page))], 3)) : R('check', 'wykryte (heurystyka)', 'Formularz zdrowotny ma pole zgody wspominające o zdrowiu – sprawdź, czy to odrębna, wyraźna zgoda.');
    },
    consequence: 'Przetwarzanie danych o zdrowiu bez właściwej podstawy – najwyższe ryzyko wśród zagadnień strony (UODO, roszczenia osób).', fix: 'Dodaj odrębną zgodę na dane o zdrowiu, ogranicz zakres pól, opisz przetwarzanie w polityce i rejestrze.',
    ask: 'Czy zbieranie danych o zdrowiu opiera się na odrębnej, wyraźnej zgodzie i jest opisane w polityce?', deliver: ['zdrowie', 'opis_przetwarzania', 'dok_zatwierdzenie'],
    builder: { where: 'Ankieta/formularz, polityka, rejestr czynności.', steps: ['Osobny niezaznaczony checkbox z treścią zgody.', 'Usuń zbędne pola; krótki okres przechowywania; ogranicz dostęp.'], verify: 'Przegląd formularza + skan ponowny.' },
  },
  {
    id: 'rodo.ropa', group: 'rodo', title: 'Rejestr czynności przetwarzania', kind: 'zalezny', sev: 'sredni',
    basis: ['RODO art. 30 (rejestrowanie czynności), w tym ust. 5 (wyłączenie dla małych podmiotów)'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Wyłączenie dla firm zatrudniających mniej niż 250 osób nie działa, gdy przetwarzanie nie jest sporadyczne, niesie ryzyko dla osób lub obejmuje dane szczególnych kategorii – w praktyce większość firm prowadzi rejestr.',
    applies: (f) => f.collectsData || false,
    check: (f) => R('unknown', 'brak danych', 'Rejestr jest dokumentem wewnętrznym – nie da się go wykryć ze strony.', f.health ? 'Dane o zdrowiu → wyłączenie z art. 30 ust. 5 nie działa.' : ''),
    consequence: 'Brak rejestru utrudnia wykazanie zgodności (zasada rozliczalności) i jest częstym zarzutem w kontrolach.', fix: 'Przygotuj rejestr (szablon w Dokumenty) i uzupełnij z klientem.',
    ask: 'Czy firma prowadzi rejestr czynności przetwarzania?', deliver: ['rcp'],
    builder: { where: 'Arkusz na Dysku klienta.', steps: ['Pobierz CSV z Dokumenty → Rejestr czynności.', 'Uzupełnij z klientem, wgraj link jako dowód.'], verify: 'Link do arkusza w polu „Dowód”.' },
  },
  {
    id: 'rodo.dpa', group: 'rodo', title: 'Umowy powierzenia z dostawcami przetwarzającymi dane', kind: 'obowiazek', sev: 'wysoki',
    basis: ['RODO art. 28 (podmiot przetwarzający)'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Jeśli dostawca (hosting, poczta, newsletter, rezerwacje, czat) przetwarza dane w Twoim imieniu, potrzebna jest umowa powierzenia (zwykle Data Processing Addendum zaakceptowany w panelu).',
    applies: (f) => f.collectsData || false,
    check(f) {
      const rel = (f.s ? f.s.vendors : []).filter((v) => ['email', 'booking', 'chat', 'payment', 'analytics'].includes(v.cat));
      const rows = new Map(f.vendorRows.map((r) => [r.key, r]));
      const all = new Map(); for (const v of rel) all.set(v.key, { name: v.name, dpa: (rows.get(v.key) || {}).dpa || 'unknown' });
      for (const r of f.vendorRows) if (!all.has(r.key) && !['cdn', 'font'].includes(r.cat)) all.set(r.key, { name: r.name, dpa: r.dpa });
      const arr = [...all.values()];
      if (!arr.length) return R('unknown', 'brak danych', f.hasScan ? 'Skan nie wykrył dostawców przetwarzających dane. Hosting, poczta i narzędzia za logowaniem nie są widoczne – dodaj je ręcznie w zakładce Dostawcy.' : 'Skan nie został wykonany; dodaj dostawców ręcznie.');
      const no = arr.filter((x) => x.dpa === 'no'), unk = arr.filter((x) => x.dpa === 'unknown');
      if (no.length) return R('gap', 'potwierdzone przez użytkownika', 'Brak umowy powierzenia: ' + fmtList(no.map((x) => x.name)));
      if (unk.length) return R('check', 'brak danych', 'Status umowy nieustalony dla: ' + fmtList(unk.map((x) => x.name)), 'Ustal status w zakładce Dostawcy.');
      return R('ok', 'potwierdzone przez użytkownika', 'Umowy powierzenia potwierdzone dla: ' + fmtList(arr.map((x) => x.name)) + '. Pamiętaj o hostingu i poczcie, jeśli nie ma ich na liście.');
    },
    consequence: 'Powierzenie danych bez umowy to naruszenie art. 28 – ryzyko kary po stronie administratora.', fix: 'Zaakceptuj/zawrzyj DPA z każdym dostawcą przetwarzającym dane i zapisz dowód.',
    ask: 'Czy ze wszystkimi dostawcami przetwarzającymi dane masz zawarte umowy powierzenia?', deliver: ['narzedzia'],
    builder: { where: 'Panele dostawców (ustawienia konta → DPA/umowa powierzenia) oraz zakładka Dostawcy.', steps: ['Dla każdego dostawcy użyj linku „DPA” (wyszukiwarka) i znajdź dokument/akceptację w panelu.', 'Zapisz status i link do dowodu.'], verify: 'Wszystkie wiersze w Dostawcach mają status „tak”.' },
  },
  {
    id: 'rodo.transfer', group: 'rodo', title: 'Przekazywanie danych poza EOG (np. do USA)', kind: 'zalezny', sev: 'sredni',
    basis: ['RODO art. 13 ust. 1 lit. f (informacja o przekazaniu poza EOG)', 'Decyzja Komisji o odpowiednim stopniu ochrony – Data Privacy Framework (UE–USA)'], verify: 'partial', src: [LINKS.rodoText, LINKS.dpf],
    why: 'Dostawcy z USA mogą otrzymywać dane z Twojej strony. Przekazanie wymaga podstawy (np. certyfikat DPF dostawcy lub standardowe klauzule umowne) i informacji w polityce. Decyzja DPF była kwestionowana przed sądami UE (apelacja w sprawie Latombe) – obserwuj rozwój.',
    applies: (f) => f.usVendors.length > 0 || (!f.hasScan && f.collectsData ? true : false),
    check(f) {
      if (!f.usVendors.length) return R('ok', 'wykryte (skan statyczny)', 'Nie wykryto dostawców z USA na przeskanowanych stronach (to nie obejmuje hostingu i narzędzi za logowaniem).');
      const rows = new Map(f.vendorRows.map((r) => [r.key, r])), bad = [], unk = [];
      for (const v of f.usVendors) { const d = (rows.get(v.key) || {}).dpf || 'unknown'; if (d === 'no') bad.push(v.name); else if (d !== 'yes') unk.push(v.name); }
      const ev = [`Dostawcy z USA: ${fmtList(f.usVendors.map((v) => v.name), 6)}`];
      if (f.s && f.s.privacyEl && !f.s.privacyEl.transfer) ev.push('Polityka nie zawiera fraz o przekazywaniu danych poza EOG.');
      if (bad.length) return R('gap', 'potwierdzone przez użytkownika', ...ev, 'Brak podstawy przekazania: ' + fmtList(bad));
      if (unk.length || (f.s && f.s.privacyEl && !f.s.privacyEl.transfer)) return R('check', 'brak danych', ...ev, unk.length ? 'Nieustalony certyfikat DPF: ' + fmtList(unk) : '');
      return R('ok', 'potwierdzone przez użytkownika', ...ev, 'Certyfikat DPF potwierdzony.');
    },
    consequence: 'Przekazanie danych bez podstawy – ryzyko zakwestionowania zgodności (UODO).', fix: 'Sprawdź certyfikat DPF dostawców, opisz transfery w polityce lub zmień dostawcę na unijnego.',
    ask: 'Czy dostawcy spoza EOG mają podstawę przekazania (DPF/SCC) i opisano to w polityce?', deliver: ['narzedzia', 'opis_przetwarzania'],
    builder: { where: 'Zakładka Dostawcy (kolumna DPF) + sekcja polityki o transferach.', steps: ['Wyszukaj dostawcę na liście DPF (aktywny certyfikat obejmujący dane klientów/ludzi).', 'Zapisz wynik; dopisz w polityce kategorie odbiorców i podstawę przekazania.'], verify: 'Zrzut wpisu z listy DPF jako dowód.' },
  },
  {
    id: 'rodo.breach', group: 'rodo', title: 'Procedura zgłaszania naruszeń ochrony danych', kind: 'obowiazek', sev: 'sredni',
    basis: ['RODO art. 33 (zgłoszenie do organu nadzorczego – co do zasady do 72 godzin)', 'RODO art. 34 (zawiadomienie osób)'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Naruszenie (np. wyciek bazy zapytań, przejęcie skrzynki) trzeba ocenić i – gdy ryzyko jest istotne – zgłosić do UODO bez zbędnej zwłoki, w miarę możliwości w ciągu 72 godzin od stwierdzenia.',
    applies: (f) => f.collectsData || false, check: () => R('unknown', 'brak danych', 'Procedura jest dokumentem wewnętrznym – nie da się jej wykryć ze strony.'),
    consequence: 'Brak procedury grozi spóźnionym zgłoszeniem i wyższą karą.', fix: 'Spisz krótką procedurę i rejestr naruszeń.', ask: 'Czy firma ma procedurę postępowania przy naruszeniu danych (w tym zgłoszenie w 72 h)?', deliver: ['procedury'],
    builder: { where: 'Dokument wewnętrzny klienta.', steps: ['Szkic 1–2 strony; przegląd prawnika.', 'Rejestr naruszeń jako arkusz.'], verify: 'Dokument wgrany jako dowód.' },
  },
  {
    id: 'rodo.rights', group: 'rodo', title: 'Obsługa żądań osób (dostęp, usunięcie, sprzeciw)', kind: 'obowiazek', sev: 'sredni',
    basis: ['RODO art. 12 (tryb wykonywania praw osób)', 'RODO art. 13 ust. 2 lit. b'], verify: 'partial', src: [LINKS.rodoText],
    why: 'Musisz umieć odpowiedzieć na żądania osób w ustawowym terminie (zwykle miesiąc – sprawdź art. 12 ust. 3 w aktualnym tekście) i zweryfikować tożsamość wnioskodawcy.',
    applies: (f) => f.collectsData || false, check: () => R('unknown', 'brak danych', 'Zasady obsługi żądań to proces wewnętrzny – nie widać go na stronie.'),
    consequence: 'Nieobsłużone żądanie to częsty powód skarg do UODO.', fix: 'Wyznacz osobę i kanał (e-mail RODO), spisz zasady.', ask: 'Czy wiadomo, kto i jak odpowiada na żądania osób, których dane dotyczą?', deliver: ['procedury', 'rodo_kontakt'],
    builder: { where: 'Procedura wewnętrzna + e-mail RODO.', steps: ['Alias e-mail RODO; szablony odpowiedzi.', 'Rejestr żądań (data wpływu, odpowiedź).'], verify: 'Test: wyślij testowe żądanie dostępu i zmierz czas reakcji.' },
  },
  {
    id: 'rodo.dpia_iod', group: 'rodo', title: 'Ocena skutków (DPIA) i inspektor ochrony danych (IOD)', kind: 'zalezny', sev: 'niski',
    basis: ['RODO art. 35 (ocena skutków)', 'RODO art. 37 (wyznaczenie IOD)'], verify: 'partial', src: [LINKS.rodoText],
    why: 'Dotyczy przetwarzania na dużą skalę lub systematycznego monitorowania – dla małej firmy zwykle nie.',
    applies: (f) => f.p.largeScale === true || 'Profil nie wskazuje przetwarzania na dużą skalę – zwykle nie dotyczy małej firmy.',
    check: () => R('unknown', 'brak danych', 'Wymaga oceny wykonawcy/prawnika.'), consequence: 'Brak wymaganej DPIA/IOD – ryzyko kary.', fix: 'Oceń przesłanki z art. 35 i 37; w razie potrzeby wykonaj DPIA / wyznacz IOD.', ask: 'Czy ocena skutków lub wyznaczenie IOD było analizowane?', deliver: ['rodo_kontakt'],
    builder: { where: 'Dokument wewnętrzny.', steps: ['Sprawdź listę przesłanek w art. 35 i 37; zapisz decyzję i uzasadnienie.'], verify: 'Notatka z oceny jako dowód.' },
  },
  // ───────────── Cookies
  {
    id: 'cookies.cmp', group: 'cookies', title: 'Mechanizm zgody na cookies i technologie śledzące', kind: 'obowiazek', sev: 'wysoki',
    basis: ['PKE art. 399 (zapis informacji i dostęp do urządzenia końcowego wymaga zgody, z wyjątkiem niezbędnych)', 'RODO art. 7'], verify: 'verified', src: [LINKS.isap.pke, LINKS.rodoText],
    why: 'Narzędzia analityczne, reklamowe i osadzenia (np. YouTube, mapy) zapisują lub odczytują dane z urządzenia – wymagają uprzedniej zgody użytkownika, chyba że są niezbędne do usługi.',
    applies: (f) => f.nonEssential || 'Nie wykryto narzędzi wymagających zgody (stan na dzień skanu).',
    check(f) {
      if (!f.s) return NOSCAN;
      const vs = f.consentVendors; const cmps = f.s.cmp;
      const ev = [vs.length ? 'Wykryte narzędzia wymagające/mogące wymagać zgody: ' + fmtList(vs.map((v) => v.name), 6) : 'Brak wykrytych narzędzi w kodzie – profil wskazuje analitykę/reklamy (mogą być ładowane przez GTM).'];
      if (!cmps.length) return R('gap', 'wykryte (skan statyczny)', ...ev, 'Nie wykryto mechanizmu zgody (CMP) w kodzie HTML.');
      const blocking = cmps.filter((c) => c.blocks);
      if (!blocking.length) return R('gap', 'prawdopodobne (skan statyczny)', ...ev, 'Wykryto tylko baner informacyjny: ' + fmtList(cmps.map((c) => c.name)) + ' – nie blokuje skryptów do czasu zgody.');
      return R('check', 'wykryte (skan statyczny)', ...ev, 'Wykryto CMP: ' + fmtList(blocking.map((c) => c.name)) + '. Konfiguracja (blokowanie przed zgodą) wymaga testu w przeglądarce.');
    },
    consequence: 'Śledzenie bez zgody – ryzyko decyzji UODO/UOKE i skarg użytkowników.', fix: 'Wdróż baner zgód z blokowaniem skryptów do czasu zgody i przyciskiem „Odrzuć”.',
    ask: 'Czy na stronie działa mechanizm zgód, który blokuje analitykę i reklamy do czasu zgody?', deliver: ['cmp'],
    builder: { where: 'Kod strony / GTM / panel CMP.', steps: ['Wybierz CMP, ustaw kategorie i blokowanie; w GTM włącz Consent Mode.', 'Wykonaj test behawioralny (poniżej) i wklej wynik.'], verify: 'Test w incognito + wynik w zakładce Skan → Test zachowania.' },
  },
  {
    id: 'cookies.prior', group: 'cookies', title: 'Brak ładowania narzędzi niezbędnych do zgody przed jej udzieleniem', kind: 'obowiazek', sev: 'wysoki',
    basis: ['PKE art. 399', 'RODO art. 7'], verify: 'verified', src: [LINKS.isap.pke],
    why: 'Sam baner nie wystarcza – skrypty analityczne i reklamowe nie mogą się wykonywać, dopóki użytkownik się nie zgodzi.',
    applies: (f) => f.nonEssential || false,
    check(f) {
      const b = f.behavior;
      if (b && b.done && b.preConsent) { const n = (b.preConsent.nonEssentialRequests || []).length + (b.preConsent.nonEssentialCookies || []).length; return n ? R('gap', 'test wykonany', `Przed zgodą wykryto ${n} żądań/ciasteczek niezwiązanych z niezbędnymi: ` + fmtList([...(b.preConsent.nonEssentialRequests || []), ...(b.preConsent.nonEssentialCookies || [])], 4), 'Data testu: ' + (b.at || '?')) : R('ok', 'test wykonany', 'Test w przeglądarce: brak niezbędnych-niewymaganych żądań i ciasteczek przed zgodą.', 'Data testu: ' + (b.at || '?')); }
      if (!f.s) return NOSCAN;
      const direct = f.consentVendors.filter((v) => !v.gated && v.key !== 'gtm');
      if (direct.length) return R('gap', 'prawdopodobne (skan statyczny – test przeglądarkowy niewykonany)', 'Skrypty w HTML bez oznaczenia blokady do czasu zgody: ' + fmtList(direct.map((v) => v.name)), 'Pewność: skan statyczny; potwierdź testem w przeglądarce.');
      if (f.consentVendors.some((v) => v.key === 'gtm')) return R('check', 'niewykonany test', 'Wykryto Google Tag Manager – zawartość kontenera i warunki odpalania tagów nie są widoczne ze skanu.');
      if (f.consentVendors.length) return R('check', 'niewykonany test', 'Narzędzia mają oznaczenia blokady (np. type=text/plain) – skuteczność wymaga testu w przeglądarce.');
      return R('unknown', 'niewykonany test', 'Test zachowania cookies przed/po zgodzie nie został wykonany.');
    },
    consequence: 'Śledzenie przed zgodą jest najczęstszym zarzutem wobec stron z banerem.', fix: 'Zablokuj skrypty do czasu zgody (CMP/GTM) i powtórz test.', ask: 'Czy przetestowano w przeglądarce, że przed kliknięciem „Akceptuję” nie ładują się narzędzia analityczne/reklamowe?', deliver: ['cmp'],
    builder: { where: 'Przeglądarka (incognito) lub workflow GitHub „Test zgód”.', steps: ['Otwórz stronę w incognito, DevTools → Network → wyczyść → odśwież bez klikania w baner.', 'Szukaj żądań do google-analytics.com, googletagmanager.com, facebook.com/tr, clarity.ms, doubleclick.net; Application → Cookies: _ga, _fbp.', 'Wynik wklej w Skan → Test zachowania (JSON z narzędzia tools/consent-test.mjs lub ręczny wpis).'], verify: 'Po poprawce powtórz test – reguła przechodzi na „Test wykonany – OK”.' },
  },
  {
    id: 'cookies.info', group: 'cookies', title: 'Informacja o cookies (polityka cookies)', kind: 'obowiazek', sev: 'sredni',
    basis: ['PKE art. 399 (informacja towarzysząca zgodzie)', 'RODO art. 13'], verify: 'partial', src: [LINKS.isap.pke],
    why: 'Użytkownik musi wiedzieć, jakich technologii używasz, w jakim celu i jak je wyłączyć.',
    applies: (f) => f.nonEssential || (f.s ? f.s.cookies.length > 0 : false) || false,
    check(f) { if (!f.s) return NOSCAN; if (hasDoc(f.s, 'cookies')) return R('ok', 'wykryte (skan statyczny)', 'Znaleziono stronę/link o cookies.'); if (f.s.privacyEl && f.s.privacyEl.cookies) return R('ok', 'wykryte (skan statyczny)', 'Informacja o cookies znajduje się w polityce prywatności.'); return R('gap', 'wykryte (skan statyczny)', 'Nie znaleziono polityki cookies ani wzmianki w polityce prywatności.'); },
    consequence: 'Brak informacji osłabia ważność zgody.', fix: 'Dodaj politykę cookies z listą narzędzi, celów i okresów.', ask: 'Czy istnieje polityka cookies z listą narzędzi?', deliver: ['cmp', 'opis_przetwarzania'],
    builder: { where: 'Podstrona /polityka-cookies lub sekcja w polityce.', steps: ['Lista z CMP (generator listy ciasteczek) lub z zakładki Skan.', 'Link w banerze i w stopce.'], verify: 'Skan ponowny.' },
  },
  {
    id: 'cookies.reject', group: 'cookies', title: 'Przycisk „Odrzuć” równorzędny z „Akceptuj”', kind: 'dobra_praktyka', sev: 'sredni',
    basis: ['Wytyczne organów ochrony danych (brak jednolitego przepisu – do weryfikacji)', 'RODO art. 7 (dobrowolność zgody)'], verify: 'unverified', src: [],
    why: 'Zgoda jest dobrowolna, gdy odmowa jest równie łatwa jak zgoda. Organy zwykle oczekują równorzędnego przycisku odmowy na pierwszej warstwie banera.',
    applies: (f) => (f.s ? f.s.cmp.length > 0 || f.nonEssential : false) || false,
    check(f) { if (!f.s) return NOSCAN; if (!f.s.cmp.length) return R('unknown', 'brak danych', 'Brak wykrytego banera.'); if (f.s.words.bannerReject) return R('check', 'wykryte (skan statyczny)', 'W HTML wykryto frazę odmowy („odrzuć”/„reject”). Równorzędność wizualna wymaga oceny na ekranie.'); return R('unknown', 'niewykonany test', 'Baner jest zapewne renderowany skryptem – skan statyczny nie widzi jego przycisków.'); },
    consequence: 'Utrudniona odmowa może podważać ważność zgód.', fix: 'Dodaj „Odrzuć wszystkie” na pierwszej warstwie, o takim samym wyglądzie jak „Akceptuj”.', ask: 'Czy na pierwszej warstwie banera jest równie widoczny przycisk „Odrzuć”?', deliver: ['cmp'],
    builder: { where: 'Ustawienia wyglądu CMP.', steps: ['Włącz „Reject all” na pierwszej warstwie; ten sam rozmiar/kontrast.'], verify: 'Zrzut ekranu banera jako dowód.' },
  },
  {
    id: 'cookies.log', group: 'cookies', title: 'Dowód udzielenia zgody (historia zgód)', kind: 'zalezny', sev: 'sredni',
    basis: ['RODO art. 7 ust. 1 (administrator musi wykazać zgodę)'], verify: 'partial', src: [LINKS.rodoText],
    why: 'Musisz umieć wykazać, że użytkownik się zgodził (data, wersja banera, wybór).',
    applies: (f) => (f.s ? f.s.cmp.length > 0 : false) || false, check: () => R('unknown', 'brak danych', 'Zapis historii zgód to funkcja panelu CMP – nie widać jej na stronie.'),
    consequence: 'Brak dowodu zgody utrudnia obronę w razie kontroli.', fix: 'Włącz rejestr zgód w CMP i ustaw okres przechowywania.', ask: 'Czy CMP zapisuje historię zgód (data, wybór, wersja)?', deliver: ['cmp'],
    builder: { where: 'Panel CMP → Rejestr/Consent logs.', steps: ['Włącz logowanie; zrób zrzut ustawień.'], verify: 'Zrzut jako dowód.' },
  },
  {
    id: 'cookies.fonts', group: 'cookies', title: 'Czcionki Google ładowane z serwerów Google', kind: 'techniczna', sev: 'niski',
    basis: ['RODO art. 5 ust. 1 lit. c (minimalizacja) – rekomendacja', 'Orzecznictwo niemieckie (LG München I, 2022) – niewiążące w PL, ilustruje ryzyko'], verify: 'unverified', src: [],
    why: 'Ładowanie fonts.googleapis.com przekazuje adres IP odwiedzającego do Google. Najprostsze rozwiązanie: hostować czcionki lokalnie.',
    applies: (f) => (f.s ? f.s.vendors.some((v) => v.key === 'gfonts') : false) || 'Nie wykryto zewnętrznych czcionek Google.',
    check: () => R('gap', 'wykryte (skan statyczny)', 'Wykryto zewnętrzne ładowanie czcionek Google.'), consequence: 'Niskie ryzyko, ale łatwe do usunięcia.', fix: 'Pobierz czcionki i serwuj z własnej domeny.', ask: 'Czy czcionki są hostowane lokalnie?', deliver: [],
    builder: { where: 'CSS motywu / plik head.', steps: ['Pobierz pliki .woff2, dodaj @font-face, usuń linki do fonts.googleapis.com.', 'WordPress: wtyczka lokalnych czcionek lub opcja w motywie.'], verify: 'Skan ponowny – brak hosta fonts.googleapis.com.' },
  },
  {
    id: 'cookies.embeds', group: 'cookies', title: 'Osadzenia zewnętrzne (YouTube, mapy, social) a zgoda', kind: 'zalezny', sev: 'sredni',
    basis: ['PKE art. 399', 'RODO art. 6–7'], verify: 'partial', src: [LINKS.isap.pke],
    why: 'Osadzenia ładują zasoby i cookies podmiotów trzecich już przy wejściu na stronę. Bez zgody powinny być zastąpione zaślepką („kliknij, aby załadować”).',
    applies: (f) => (f.s ? f.s.vendors.some((v) => ['embed', 'social'].includes(v.cat)) : false) || 'Nie wykryto osadzeń zewnętrznych.',
    check(f) { const e = f.s.vendors.filter((v) => ['embed', 'social'].includes(v.cat)); const direct = e.filter((v) => !v.gated); return direct.length ? R('gap', 'prawdopodobne (skan statyczny)', 'Osadzenia ładowane bezpośrednio: ' + fmtList(direct.map((v) => v.name)), 'Strony: ' + fmtList([...new Set(direct.flatMap((v) => v.pages))], 3)) : R('check', 'wykryte (skan statyczny)', 'Osadzenia oznaczone jako zablokowane: ' + fmtList(e.map((v) => v.name)) + ' – potwierdź w przeglądarce.'); },
    consequence: 'Transfer danych do podmiotów trzecich przed zgodą.', fix: 'Dodaj zaślepkę ładowaną po zgodzie lub użyj trybu bez śledzenia.', ask: 'Czy osadzenia ładują się dopiero po zgodzie?', deliver: ['cmp'],
    builder: { where: 'Kod osadzeń / CMP (blokowanie iframe).', steps: ['Zamień src na data-src + blokadę przez CMP albo użyj zaślepki.'], verify: 'Network w incognito: brak żądań do youtube.com/maps przed zgodą.' },
  },
  {
    id: 'cookies.server', group: 'cookies', title: 'Ciasteczka ustawiane przez serwer przy pierwszym wejściu', kind: 'zalezny', sev: 'sredni',
    basis: ['PKE art. 399'], verify: 'verified', src: [LINKS.isap.pke],
    why: 'Ciasteczka wysłane w nagłówku odpowiedzi serwera pojawiają się, zanim użytkownik zdąży cokolwiek wybrać. Muszą być niezbędne albo objęte zgodą.',
    applies: (f) => (f.s ? f.s.cookies.length > 0 : false) || 'Serwer nie ustawił ciasteczek w odpowiedziach na przeskanowane strony.',
    check(f) { const ne = f.s.cookies.filter((c) => c.nonEssential); return ne.length ? R('gap', 'prawdopodobne (nazwy ciasteczek)', 'Ciasteczka wyglądające na analityczne/reklamowe ustawione przez serwer: ' + fmtList(ne.map((c) => c.name))) : R('check', 'wykryte (skan statyczny)', 'Ciasteczka ustawione przez serwer: ' + fmtList(f.s.cookies.map((c) => c.name)) + ' – zakwalifikuj jako niezbędne lub objęte zgodą.'); },
    consequence: 'Zapis ciasteczek nieniezbędnych bez zgody.', fix: 'Zakwalifikuj każde ciasteczko; nieniezbędne wyłącz do czasu zgody.', ask: 'Czy wszystkie ciasteczka ustawiane przez serwer są niezbędne?', deliver: ['cmp', 'hosting'],
    builder: { where: 'Konfiguracja serwera/CMS.', steps: ['Zidentyfikuj źródło ciasteczka (wtyczka/serwer), wyłącz albo objmij zgodą.'], verify: 'Skan ponowny – lista ciasteczek.' },
  },
  // ───────────── Sprzedaż konsumencka
  {
    id: 'shop.terms', group: 'shop', title: 'Regulamin świadczenia usług drogą elektroniczną / sklepu', kind: 'zalezny', sev: 'wysoki',
    basis: ['UŚUDE art. 8 (regulamin usług elektronicznych)'], verify: 'verified', src: [LINKS.isap.uslude],
    why: 'Usługodawca świadczący usługi elektroniczne (konto, newsletter, rezerwacje, sklep) udostępnia regulamin nieodpłatnie, w sposób umożliwiający jego pozyskanie, odtwarzanie i utrwalanie.',
    applies: (f) => f.eservice || 'Brak usług elektronicznych na stronie.', check(f) { if (!f.s) return NOSCAN; return hasDoc(f.s, 'terms') ? R('ok', 'wykryte (skan statyczny)', 'Znaleziono regulamin: ' + fmtList([...(f.s.docs.terms || []), ...(f.s.docLinks.terms || []).map((x) => x.href)].filter((x, i, a) => a.indexOf(x) === i), 2)) : R('gap', 'wykryte (skan statyczny)', 'Nie znaleziono regulaminu.'); },
    consequence: 'Brak regulaminu – ryzyko zarzutu naruszenia obowiązków informacyjnych.', fix: 'Opublikuj regulamin i podlinkuj w stopce i przy zamówieniu/zapisie.', ask: 'Czy regulamin jest opublikowany i dostępny przed zawarciem umowy?', deliver: ['regulamin_dane', 'firma', 'dok_zatwierdzenie'],
    builder: { where: 'Podstrona /regulamin; link w stopce i w koszyku.', steps: ['Zbierz dane (oferta, płatności, reklamacje, odstąpienie).', 'Szkic regulaminu przeglądnie prawnik.'], verify: 'Skan ponowny.' },
  },
  {
    id: 'shop.withdrawal', group: 'shop', title: 'Prawo odstąpienia od umowy: pouczenie i wzór formularza', kind: 'obowiazek', sev: 'wysoki',
    basis: ['UPK art. 12 (informacje przed zawarciem umowy)', 'UPK art. 27 (prawo odstąpienia – 14 dni)', 'UPK art. 38 (wyjątki)'], verify: 'verified', src: [LINKS.isap.upk],
    why: 'Konsument kupujący na odległość może co do zasady odstąpić od umowy w 14 dni; musisz go o tym poinformować i podać wzór formularza. Niektóre umowy są wyłączone (art. 38).',
    applies: (f) => f.consumerSales || 'Brak sprzedaży online konsumentom.',
    check(f) { if (!f.s) return NOSCAN; const ev = f.p.dated ? ['Usługi z oznaczonym terminem mogą podlegać wyjątkowi z art. 38 – ustal z prawnikiem, jak sformułować pouczenie.'] : []; return hasDoc(f.s, 'withdrawal') || hasDoc(f.s, 'withdrawal_text') ? R('ok', 'wykryte (skan statyczny)', 'Wykryto stronę/frazy o odstąpieniu od umowy.', ...ev) : R('gap', 'wykryte (skan statyczny)', 'Nie wykryto pouczenia o odstąpieniu ani wzoru formularza.', ...ev); },
    consequence: 'Brak pouczenia wydłuża termin odstąpienia i grozi sankcjami UOKiK.', fix: 'Dodaj pouczenie i wzór formularza odstąpienia (osobna strona/PDF) oraz link w regulaminie.', ask: 'Czy konsument dostaje pouczenie o odstąpieniu i wzór formularza?', deliver: ['regulamin_dane', 'dok_zatwierdzenie'],
    builder: { where: 'Regulamin + osobna strona/PDF; e-mail potwierdzający zamówienie.', steps: ['Wstaw pouczenie i wzór; dołącz do e-maila z potwierdzeniem.', 'Dla usług z terminem – wyjątek art. 38 (konsultacja prawnika).'], verify: 'Skan ponowny + zamówienie testowe.' },
  },
  {
    id: 'shop.precontract', group: 'shop', title: 'Informacje przedumowne: cena brutto, płatność, dostawa, reklamacje', kind: 'obowiazek', sev: 'wysoki',
    basis: ['UPK art. 12 ust. 1 (zakres informacji przed zawarciem umowy na odległość)'], verify: 'partial', src: [LINKS.isap.upk],
    why: 'Przed zamówieniem konsument musi znać m.in. cechy świadczenia, cenę całkowitą z podatkami, koszty dostawy, sposoby płatności i realizacji, zasady reklamacji.',
    applies: (f) => f.consumerSales || 'Brak sprzedaży online konsumentom.',
    check(f) { if (!f.s) return NOSCAN; const miss = []; if (!f.s.words.price) miss.push('ceny'); if (!hasDoc(f.s, 'shipping')) miss.push('dostawa/płatności'); if (!hasDoc(f.s, 'complaints') && !hasDoc(f.s, 'complaints_text')) miss.push('reklamacje'); return miss.length ? R('gap', 'wykryte (skan statyczny)', 'Nie wykryto: ' + miss.join(', ')) : R('check', 'wykryte (skan statyczny)', 'Wykryto ceny, dostawę/płatności i reklamacje – sprawdź kompletność i „brutto”.'); },
    consequence: 'Niepełne informacje – ryzyko wydłużenia terminu odstąpienia i kar UOKiK.', fix: 'Uzupełnij podstrony i pokaż ceny brutto.', ask: 'Czy przed zamówieniem widać cenę brutto, koszty i zasady dostawy/reklamacji?', deliver: ['regulamin_dane'],
    builder: { where: 'Karta produktu, koszyk, podstrony informacyjne.', steps: ['Cena brutto przy produkcie i w koszyku; linki do dostawy/płatności/reklamacji.'], verify: 'Przejdź ścieżkę zakupu testowo.' },
  },
  {
    id: 'shop.button', group: 'shop', title: 'Przycisk zamówienia z obowiązkiem zapłaty', kind: 'obowiazek', sev: 'wysoki',
    basis: ['UPK art. 8 (potwierdzenie obowiązku zapłaty przy zamówieniu)'], verify: 'verified', src: [LINKS.isap.upk],
    why: 'Przycisk składający zamówienie ma być oznaczony jednoznacznie (np. „Zamawiam z obowiązkiem zapłaty”), aby konsument wiedział, że wiąże się to z płatnością.',
    applies: (f) => f.consumerSales || 'Brak sprzedaży online konsumentom.',
    check(f) { if (!f.s) return NOSCAN; return f.s.words.orderBtn ? R('ok', 'wykryte (skan statyczny)', 'Wykryto przycisk/frazę „zamawiam z obowiązkiem zapłaty”.') : R('unknown', 'niewykonany test', 'Koszyk/kasa zwykle jest za interakcją (JS, sesja) – skan statyczny tego nie sprawdza. Zrób zamówienie testowe.'); },
    consequence: 'Umowa może nie być wiążąca dla konsumenta.', fix: 'Zmień tekst przycisku na jednoznaczny.', ask: 'Czy przycisk składający zamówienie zawiera informację o obowiązku zapłaty?', deliver: ['regulamin_dane'],
    builder: { where: 'Szablon kasy (WooCommerce/Shopify/własny).', steps: ['Zmień etykietę przycisku; w WooCommerce: Ustawienia → płatności → tekst przycisku.'], verify: 'Zrzut ekranu kasy jako dowód.' },
  },
  {
    id: 'shop.omnibus', group: 'shop', title: 'Najniższa cena z 30 dni przy obniżkach', kind: 'obowiazek', sev: 'sredni',
    basis: ['Ustawa o informowaniu o cenach towarów i usług, art. 4 ust. 2–5'], verify: 'verified', src: [LINKS.isap.ceny],
    why: 'Przy ogłaszaniu obniżki ceny podajesz obok ceny promocyjnej najniższą cenę z 30 dni przed obniżką (szczegóły i wyjątki w ustawie).',
    applies: (f) => (f.consumerSales && (f.p.promos || (f.s && f.s.words.promo))) || 'Nie wykryto promocji cenowych.',
    check(f) { if (!f.s) return NOSCAN; return f.s.words.lowest30 ? R('ok', 'wykryte (skan statyczny)', 'Wykryto frazy o najniższej cenie z 30 dni.') : R('check', 'wykryte (skan statyczny)', 'Wykryto promocje, nie wykryto informacji o najniższej cenie z 30 dni.'); },
    consequence: 'Kary za wprowadzanie w błąd co do obniżek.', fix: 'Pokaż najniższą cenę z 30 dni przy każdej obniżce.', ask: 'Czy przy obniżkach podajecie najniższą cenę z 30 dni?', deliver: ['omnibus'],
    builder: { where: 'Karta produktu / cennik.', steps: ['Dodaj pole „Najniższa cena z 30 dni” (wtyczka lub własne pole).'], verify: 'Sprawdź produkty promocyjne.' },
  },
  {
    id: 'shop.complaints', group: 'shop', title: 'Informacje o reklamacjach i rękojmi', kind: 'obowiazek', sev: 'sredni',
    basis: ['UPK art. 7a (termin odpowiedzi na reklamację – sprawdź aktualne brzmienie)', 'Kodeks cywilny – rękojmia (art. nr: do weryfikacji)'], verify: 'partial', src: [LINKS.isap.upk],
    why: 'Konsument musi wiedzieć, jak zgłosić reklamację. Termin odpowiedzi zmieniał się w kolejnych tekstach jednolitych – sprawdź aktualny tekst art. 7a przed wpisaniem liczby dni.',
    applies: (f) => f.consumerSales || 'Brak sprzedaży online konsumentom.', check(f) { if (!f.s) return NOSCAN; return hasDoc(f.s, 'complaints') || hasDoc(f.s, 'complaints_text') ? R('ok', 'wykryte (skan statyczny)', 'Wykryto stronę/frazy o reklamacjach.') : R('gap', 'wykryte (skan statyczny)', 'Nie wykryto informacji o reklamacjach.'); },
    consequence: 'Brak informacji o reklamacjach – ryzyko sankcji UOKiK.', fix: 'Dodaj procedurę reklamacyjną (adres, termin, tryb).', ask: 'Czy konsument widzi zasady składania reklamacji?', deliver: ['regulamin_dane', 'dok_zatwierdzenie'],
    builder: { where: 'Regulamin / podstrona Reklamacje.', steps: ['Sprawdź aktualny art. 7a (link) i wpisz poprawny termin.'], verify: 'Przegląd prawnika.' },
  },
  {
    id: 'shop.withdrawal_button', group: 'shop', title: 'Elektroniczny przycisk odstąpienia od umowy (nowe wymogi UE)', kind: 'zalezny', sev: 'niski',
    basis: ['Dyrektywa (UE) 2023/2673 (stosowanie od 19.06.2026) – stan implementacji w PL do weryfikacji'], verify: 'partial', src: [],
    why: 'Przepisy UE wprowadzają funkcję odstąpienia „jednym kliknięciem”. W obowiązującym tekście UPK w dniu audytu nie wykryto jeszcze odpowiedniego przepisu – status do bieżącego monitorowania.',
    applies: (f) => f.consumerSales || 'Brak sprzedaży online konsumentom.', check: (f) => (f.s && f.s.words.withdrawalBtn ? R('check', 'wykryte (skan statyczny)', 'Wykryto frazę o odstąpieniu od umowy – sprawdź, czy to przycisk elektroniczny.') : R('check', 'brak danych', 'Wymaga weryfikacji aktualnego stanu prawnego i konfiguracji sklepu.')),
    consequence: 'Zależy od terminu wdrożenia przepisów krajowych.', fix: 'Śledź wdrożenie w PL; przygotuj funkcję odstąpienia w koncie klienta/e-mailu.', ask: 'Czy sklep ma elektroniczną funkcję odstąpienia od umowy?', deliver: [],
    builder: { where: 'Sklep / konto klienta.', steps: ['Sprawdź aktualny tekst UPK (link) pod kątem przycisku odstąpienia.', 'Zapisz decyzję i datę sprawdzenia.'], verify: 'Notatka z datą.' },
  },
  {
    id: 'shop.odr', group: 'shop', title: 'Przestarzały link do platformy ODR', kind: 'techniczna', sev: 'niski',
    basis: ['Rozporządzenie (UE) 2024/3228 – likwidacja platformy ODR (od 20.07.2025)'], verify: 'verified', src: ['https://eur-lex.europa.eu/eli/reg/2024/3228/oj'],
    why: 'Europejska platforma ODR została zlikwidowana; link do niej w regulaminie lub stopce jest nieaktualny i wprowadza w błąd.',
    applies: (f) => f.sells || (f.s ? f.s.odrLink : false) || 'Brak sprzedaży i brak linku.', check: (f) => (!f.s ? NOSCAN : f.s.odrLink ? R('gap', 'wykryte (skan statyczny)', 'Wykryto link do platformy ODR (ec.europa.eu/consumers/odr).') : R('ok', 'wykryte (skan statyczny)', 'Nie wykryto przestarzałego linku do platformy ODR.')),
    consequence: 'Nieaktualna informacja dla konsumenta.', fix: 'Usuń link i opis platformy ODR z regulaminu/stopki.', ask: 'Czy usunięto odniesienia do platformy ODR?', deliver: [],
    builder: { where: 'Regulamin, stopka.', steps: ['Wyszukaj „odr” w treści i usuń akapit.'], verify: 'Skan ponowny.' },
  },
  // ───────────── Dostępność
  {
    id: 'a11y.eaa', group: 'a11y', title: 'Wymogi dostępności dla sprzedaży konsumenckiej online', kind: 'zalezny', sev: 'sredni',
    basis: ['Europejski akt o dostępności (dyrektywa (UE) 2019/882) i ustawa krajowa – numery przepisów do weryfikacji', 'Wyjątek dla mikroprzedsiębiorców świadczących usługi'], verify: 'partial', src: [],
    why: 'Sklepy internetowe dla konsumentów muszą spełniać wymogi dostępności, z wyjątkiem mikroprzedsiębiorców świadczących usługi (wyjątek zweryfikowany w audycie – potwierdź kryteria wielkości firmy).',
    applies: (f) => (f.consumerSales ? (f.p.size === 'micro' ? 'Mikroprzedsiębiorca – wyjątek dla usług (potwierdź kryteria: zatrudnienie i obrót).' : true) : 'Brak sprzedaży online konsumentom.'),
    check: () => R('unknown', 'brak danych', 'Pełna ocena dostępności wymaga audytu WCAG (ręcznego i narzędziowego).'), consequence: 'Ryzyko kontroli i kar dla podmiotów objętych przepisami.', fix: 'Zleć audyt dostępności (WCAG 2.1 AA) i opublikuj deklarację dostępności.', ask: 'Czy przeprowadzono audyt dostępności i opublikowano deklarację?', deliver: ['wielkosc'],
    builder: { where: 'Cała strona + podstrona Deklaracja dostępności.', steps: ['Potwierdź status mikroprzedsiębiorcy; jeśli nie – plan audytu WCAG.'], verify: 'Raport z audytu jako dowód.' },
  },
  {
    id: 'a11y.basic', group: 'a11y', title: 'Podstawy dostępności technicznej (alt, język, nagłówki)', kind: 'techniczna', sev: 'niski',
    basis: ['WCAG 2.1 – kryteria podstawowe (rekomendacja)'], verify: 'unverified', src: [],
    why: 'Teksty alternatywne obrazów, atrybut języka i poprawna struktura nagłówków to podstawa czytelności dla czytników ekranu i SEO.', applies: () => true,
    check(f) { if (!f.s) return NOSCAN; const i = f.s.img, q = f.s.seo, ev = [`Obrazy bez atrybutu alt: ${i.noAlt} z ${i.total}`, `Strony bez lang: ${q.noLang}; bez H1: ${q.noH1}; z wieloma H1: ${q.multiH1}`, f.s.words.skip ? 'Wykryto link „przejdź do treści”.' : 'Nie wykryto linku „przejdź do treści”.']; return i.noAlt || q.noLang || q.noH1 ? R('gap', 'wykryte (skan statyczny)', ...ev) : R('ok', 'wykryte (skan statyczny)', ...ev); },
    consequence: 'Gorsza dostępność i widoczność w wyszukiwarkach.', fix: 'Uzupełnij alt, lang i strukturę nagłówków.', ask: 'Czy obrazy mają opisy alternatywne, a strona atrybut języka?', deliver: [],
    builder: { where: 'Szablony i treści.', steps: ['Dodaj alt (puste alt="" dla ozdobnych), <html lang="pl">, jeden H1 na stronę.'], verify: 'Skan ponowny.' },
  },
  // ───────────── Technika
  {
    id: 'tech.https', group: 'tech', title: 'HTTPS, przekierowanie z HTTP i HSTS', kind: 'techniczna', sev: 'wysoki',
    basis: ['RODO art. 32 (bezpieczeństwo przetwarzania – odpowiednie środki techniczne)'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Dane z formularzy muszą być szyfrowane w transmisji. HSTS wymusza HTTPS w przeglądarce.', applies: () => true,
    check(f) { if (!f.s) return NOSCAN; const ev = [`HTTPS: ${f.s.https ? 'tak' : 'nie'}`, `Przekierowanie http→https: ${f.s.pre.httpRedirect || 'nieznane'}`, `HSTS: ${f.s.headers['strict-transport-security'] ? 'tak' : 'brak'}`]; if (!f.s.https || /^nie/.test(f.s.pre.httpRedirect || '')) return R('gap', 'wykryte (skan statyczny)', ...ev); if (!f.s.headers['strict-transport-security']) return R('check', 'wykryte (skan statyczny)', ...ev); return R('ok', 'wykryte (skan statyczny)', ...ev); },
    consequence: 'Przechwycenie danych z formularza; ostrzeżenia przeglądarki.', fix: 'Włącz wymuszanie HTTPS i HSTS.', ask: 'Czy cała strona działa wyłącznie przez HTTPS z HSTS?', deliver: ['hosting'],
    builder: { where: 'Cloudflare → SSL/TLS lub konfiguracja serwera.', steps: ['Always Use HTTPS; HSTS (krótki max-age na start).'], verify: 'Skan ponowny; curl -I http://domena/ pokazuje 301 na https.' },
  },
  {
    id: 'tech.headers', group: 'tech', title: 'Nagłówki bezpieczeństwa HTTP', kind: 'techniczna', sev: 'niski', basis: ['RODO art. 32 – rekomendacja techniczna'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Nagłówki ograniczają skutki ataków (XSS, clickjacking) i wycieki referrera.', applies: () => true,
    check(f) { if (!f.s) return NOSCAN; const h = f.s.headers, miss = []; if (!h['content-security-policy']) miss.push('Content-Security-Policy'); if (!h['x-content-type-options']) miss.push('X-Content-Type-Options'); if (!h['referrer-policy']) miss.push('Referrer-Policy'); if (!h['x-frame-options'] && !/frame-ancestors/i.test(h['content-security-policy'] || '')) miss.push('X-Frame-Options / frame-ancestors'); if (!h['permissions-policy']) miss.push('Permissions-Policy'); const ev = [miss.length ? 'Brak: ' + miss.join(', ') : 'Wszystkie podstawowe nagłówki obecne.']; return miss.length >= 3 ? R('gap', 'wykryte (skan statyczny)', ...ev) : miss.length ? R('check', 'wykryte (skan statyczny)', ...ev) : R('ok', 'wykryte (skan statyczny)', ...ev); },
    consequence: 'Większa powierzchnia ataku.', fix: 'Dodaj nagłówki w konfiguracji serwera/CDN (CSP wdrażaj stopniowo).', ask: 'Czy nagłówki bezpieczeństwa są ustawione?', deliver: ['hosting'],
    builder: { where: 'Cloudflare Transform Rules / serwer.', steps: ['Dodaj X-Content-Type-Options: nosniff, Referrer-Policy, Permissions-Policy; CSP w trybie report-only, potem egzekwowany.'], verify: 'Skan ponowny.' },
  },
  {
    id: 'tech.mixed', group: 'tech', title: 'Zasoby ładowane przez HTTP na stronie HTTPS', kind: 'techniczna', sev: 'sredni', basis: ['RODO art. 32 – rekomendacja techniczna'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Mieszana zawartość obniża bezpieczeństwo i bywa blokowana przez przeglądarki.', applies: () => true, check: (f) => (!f.s ? NOSCAN : f.s.mixed ? R('gap', 'wykryte (skan statyczny)', `Wykryto ${f.s.mixed} zasobów ładowanych przez http://`) : R('ok', 'wykryte (skan statyczny)', 'Brak zasobów http:// na stronach https.')),
    consequence: 'Ostrzeżenia przeglądarki, możliwość podmiany zasobów.', fix: 'Zmień adresy zasobów na https://.', ask: 'Czy wszystkie zasoby ładują się przez HTTPS?', deliver: [],
    builder: { where: 'Treści i szablony.', steps: ['Wyszukaj „http://” w treściach/motywie i popraw.'], verify: 'Skan ponowny.' },
  },
  {
    id: 'tech.cookie_flags', group: 'tech', title: 'Flagi bezpieczeństwa ciasteczek (Secure, HttpOnly, SameSite)', kind: 'techniczna', sev: 'niski', basis: ['RODO art. 32 – rekomendacja techniczna'], verify: 'verified', src: [LINKS.rodoText],
    why: 'Ciasteczka sesyjne powinny mieć flagi ograniczające kradzież i nadużycia.', applies: (f) => (f.s ? f.s.cookies.length > 0 : false) || 'Serwer nie ustawił ciasteczek przy skanie.',
    check(f) { const bad = f.s.cookies.filter((c) => (f.s.https && !c.secure) || !c.sameSite); return bad.length ? R('gap', 'wykryte (skan statyczny)', 'Ciasteczka bez Secure lub SameSite: ' + fmtList(bad.map((c) => c.name))) : R('ok', 'wykryte (skan statyczny)', 'Wszystkie ciasteczka ustawione przez serwer mają Secure i SameSite.'); },
    consequence: 'Wyższe ryzyko przejęcia sesji.', fix: 'Ustaw flagi w konfiguracji aplikacji/CMS.', ask: 'Czy ciasteczka mają flagi Secure/HttpOnly/SameSite?', deliver: ['hosting'],
    builder: { where: 'Konfiguracja aplikacji/CMS.', steps: ['WordPress: wtyczka bezpieczeństwa lub wp-config; serwer: nagłówek Set-Cookie.'], verify: 'Skan ponowny.' },
  },
  {
    id: 'tech.seo', group: 'tech', title: 'Podstawy techniczne SEO (tytuł, opis, H1, viewport, indeksowanie)', kind: 'dobra_praktyka', sev: 'niski', basis: ['Dobra praktyka (nie jest wymogiem prawnym)'], verify: 'unverified', src: [],
    why: 'Wpływa na widoczność strony; ułatwia też dostępność.', applies: () => true,
    check(f) { if (!f.s) return NOSCAN; const q = f.s.seo, p = f.s.pre; const ev = [`Strony bez tytułu: ${q.noTitle}; bez opisu: ${q.noDesc}; bez viewport: ${q.noViewport}`, `robots.txt: ${p.robots || '?'}; sitemap: ${p.sitemap ? 'tak' : 'nie wykryto'}`, q.noindex.length ? 'Strony z noindex: ' + fmtList(q.noindex, 3) : '']; return q.noTitle || q.noViewport || !p.sitemap ? R('gap', 'wykryte (skan statyczny)', ...ev) : q.noDesc ? R('check', 'wykryte (skan statyczny)', ...ev) : R('ok', 'wykryte (skan statyczny)', ...ev); },
    consequence: 'Słabsza widoczność.', fix: 'Uzupełnij meta, dodaj sitemap.xml.', ask: 'Czy podstawy SEO są ustawione?', deliver: [],
    builder: { where: 'CMS/szablon.', steps: ['Uzupełnij tytuły i opisy, dodaj sitemap.xml i viewport.'], verify: 'Skan ponowny.' },
  },
  // ───────────── Przypadki szczególne
  {
    id: 'ai.disclosure', group: 'special', title: 'Czat lub asystent AI: informacja, że to system AI', kind: 'zalezny', sev: 'sredni', basis: ['Rozporządzenie o sztucznej inteligencji (AI Act), art. 50 – do weryfikacji w aktualnym tekście'], verify: 'unverified', src: [],
    why: 'Użytkownik powinien wiedzieć, że rozmawia z systemem AI, a treści generowane (np. deepfake) mogą wymagać oznaczenia.', applies: (f) => f.aiChat || 'Nie wykryto czatu AI.',
    check: () => R('unknown', 'brak danych', 'Wymaga sprawdzenia widżetu czatu i treści generowanych.'), consequence: 'Zależy od terminów stosowania przepisów.', fix: 'Dodaj komunikat o AI w czacie i opis w polityce.', ask: 'Czy czat pokazuje, że rozmawia się z AI?', deliver: ['ai', 'narzedzia'],
    builder: { where: 'Ustawienia widżetu czatu.', steps: ['Komunikat powitalny: „Jestem asystentem AI”.'], verify: 'Zrzut czatu jako dowód.' },
  },
  {
    id: 'minors.consent', group: 'special', title: 'Dzieci i młodzież: zgoda rodzica/opiekuna', kind: 'zalezny', sev: 'sredni', basis: ['RODO art. 8 (zgoda dziecka – wiek określa prawo krajowe; do weryfikacji w aktualnym tekście)'], verify: 'unverified', src: [LINKS.rodoText],
    why: 'Gdy usługi są kierowane do młodych osób, zgoda na przetwarzanie danych może wymagać udziału rodzica/opiekuna.', applies: (f) => f.minors || (f.s ? f.s.words.minors : false) || 'Nie wykryto usług dla małoletnich.',
    check: () => R('unknown', 'brak danych', 'Wymaga odpowiedzi właściciela.'), consequence: 'Zgoda dziecka może być nieważna.', fix: 'Dodaj mechanizm zgody rodzica/opiekuna.', ask: 'Czy dla osób poniżej wieku zgody uzyskujecie zgodę rodzica/opiekuna?', deliver: ['dzieci'],
    builder: { where: 'Formularz zapisu.', steps: ['Pole oświadczenia rodzica + dane kontaktowe.'], verify: 'Test formularza.' },
  },
];

// ── Dowody: gdzie dokładnie (adres strony + fragment kodu) skan to znalazł albo czego i gdzie szukał ──
const P = (where, what, code = '') => ({ where, what, code });
const okPagesOf = (f) => f.s.pages.filter((p) => p.status >= 200 && p.status < 300);
const SEARCHED = {
  'rodo.policy': 'linków i stron o nazwie/tytule: polityka prywatności, RODO, klauzula informacyjna, privacy',
  'cookies.info': 'linków i stron: polityka cookies / ciasteczka; wzmianki o cookies w polityce prywatności',
  'shop.terms': 'linków i stron: regulamin, warunki sprzedaży/korzystania',
  'shop.withdrawal': 'pouczenia o odstąpieniu (frazy „prawo odstąpienia”, „odstąpić od umowy w terminie 14 dni”), wzoru formularza, stron zwrot/odstąpienie',
  'shop.precontract': 'cen, informacji o dostawie i płatnościach, reklamacjach (strony dostawa/płatności/reklamacje i frazy w treści)',
  'shop.complaints': 'strony/fraz o reklamacjach i rękojmi (reklamacja + termin/adres/tryb)',
  'ident.provider': 'adresu e-mail, ulicy i kodu pocztowego, NIP/REGON/KRS w widocznym tekście stron',
  'cookies.cmp': 'sygnatur banerów zgód (Cookiebot, CookieYes, Complianz, OneTrust, Usercentrics i in.) w kodzie stron',
};
const scopeP = (f, key) => ({ kind: 'scope', where: '', what: SEARCHED[key] ? 'Szukano: ' + SEARCHED[key] + '.' : '', sum: `Sprawdzono ${f.s.okN} ${f.s.okN === 1 ? 'stronę' : f.s.okN < 5 ? 'strony' : 'stron'}`, list: okPagesOf(f).map((p) => p.url).slice(0, 14), skipped: (f.s.badPages || []).slice(0, 6).map((b) => `${b.url} [${b.status || 'błąd'}]`), code: '' });
const vP = (v) => (v.ev && v.ev.length ? v.ev.map((e) => P(e.page || (v.pages || [])[0] || '', `${v.name}: ${e.gated ? 'oznaczony jako blokowany do czasu zgody' : ({ form: 'formularz wysyła dane do tego dostawcy', inline: 'kod uruchamiany bezpośrednio w stronie', noscript: 'piksel w <noscript>' }[e.via] || 'ładowany bezpośrednio, bez blokady do czasu zgody')}`, e.snip)) : [P((v.pages || [])[0] || '', `${v.name} wykryty w kodzie strony`)]);
const formP = (x, what) => P(x.page, what, [x.open, '… pola: ' + (x.fields || []).map((c) => c.name || c.type).join(', ')].filter(Boolean).join('\n'));
const hdrList = (h) => Object.entries(h || {}).map(([k, v]) => `${k}: ${v}`).join('\n');
const PROOFS = {
  'ident.provider': (f) => { const i = f.s.ident, at = i.at || {}, out = []; if (i.addr) out.push(P(i.addrPage || f.s.rootUrl, `Adres znaleziony w tekście strony: „${i.addr}”${i.street && i.postal ? '' : ' – brak pełnego adresu (ulica + kod pocztowy)'}`)); if (i.email.length) out.push(P(at.email || f.s.rootUrl, `E-mail widoczny w tekście: ${i.email[0]}`)); if (i.phone.length) out.push(P(at.phone || f.s.rootUrl, `Telefon widoczny w tekście: ${i.phone[0]}`)); if (!i.nip.length || i.nip.some((n) => !n.valid)) out.push(scopeP(f, 'ident.provider')); return out; },
  'rodo.policy': (f) => {
    const pv = f.s.privacy || {};
    if (pv.verdict === 'ok' || pv.verdict === 'thin') return [P(pv.url, `Strona pobrana (HTTP ${pv.status}), tytuł „${pv.title || '—'}”, ${pv.words} słów. Wykryte frazy: ${fmtList(pv.found, 8) || '—'}. Nie wykryto: ${fmtList(pv.missing, 8) || '—'}.`, pv.snippet ? '„' + pv.snippet.slice(0, 200) + '…”' : ''), ...(pv.links || []).slice(0, 2).map((l) => P(l.from[0], `Link w nawigacji/stopce: „${l.text}” → ${l.href}`))];
    if (pv.verdict === 'broken') return pv.broken.map((b) => P(b.from, `Link „${b.text}” → ${b.href} – odpowiedź HTTP ${b.status || 'błąd'} (strona nie działa)`));
    if (pv.verdict === 'unfetched') return pv.links.map((l) => P(l.from[0], `Link „${l.text}” → ${l.href} – treść nie została pobrana`));
    return [scopeP(f, 'rodo.policy')];
  },
  'rodo.policy_content': (f) => { const pv = f.s.privacy; return pv && pv.url ? [P(pv.url, `Analiza treści (${pv.words} słów). Wykryte frazy: ${fmtList(pv.found, 9) || '—'}. Nie wykryto: ${fmtList(pv.missing, 9) || '—'}.`)] : []; },
  'rodo.form_clause': (f) => f.s.formsPersonal.slice(0, 3).map((x) => (x.clause ? P(x.page, 'Klauzula/odnośnik wykryty w formularzu: „' + x.clauseText + '”', x.open) : formP(x, 'Formularz z danymi osobowymi bez klauzuli i bez linku do polityki w jego treści'))),
  'rodo.consent_checkbox': (f) => f.s.forms.flatMap((x) => x.checks.filter((c) => c.checked).map((c) => formP(x, `Pole zgody „${(c.ctx || c.name || '').slice(0, 110)}” jest domyślnie zaznaczone (atrybut checked)`))).concat(f.s.forms.filter((x) => x.marketingBundled).map((x) => formP(x, 'Zgoda marketingowa połączona z regulaminem/polityką w jednym polu'))).slice(0, 4),
  'rodo.newsletter': (f) => f.s.forms.filter((x) => x.newsletter).slice(0, 3).map((x) => formP(x, x.consentLike || x.clause ? 'Formularz zapisu na newsletter (zgoda/klauzula wykryta w treści)' : 'Formularz zapisu na newsletter bez widocznej zgody i klauzuli')),
  'rodo.health': (f) => f.s.forms.filter((x) => x.health).slice(0, 3).map((x) => formP(x, 'Formularz z polami o zdrowiu' + (x.checks.some((c) => /zdrow/i.test(c.ctx)) ? ' (jest pole zgody dot. zdrowia)' : ' – brak odrębnej zgody dot. zdrowia'))),
  'cookies.cmp': (f) => (f.s.cmp.length ? f.s.cmp.map((c) => P(c.page, `Wykryto mechanizm zgód: ${c.name}${c.blocks ? '' : ' (tylko informacyjny)'}`, c.snip)) : [scopeP(f, 'cookies.cmp'), ...f.consentVendors.slice(0, 3).flatMap(vP).slice(0, 3)]),
  'cookies.prior': (f) => f.consentVendors.filter((v) => !v.gated).flatMap(vP).slice(0, 4),
  'cookies.embeds': (f) => f.s.vendors.filter((v) => ['embed', 'social'].includes(v.cat)).flatMap(vP).slice(0, 4),
  'cookies.fonts': (f) => f.s.vendors.filter((v) => v.key === 'gfonts').flatMap(vP).slice(0, 3),
  'cookies.server': (f) => f.s.cookies.filter((c) => c.nonEssential).concat(f.s.cookies.filter((c) => !c.nonEssential)).slice(0, 4).map((c) => P(c.url || f.s.rootUrl, `Ciasteczko „${c.name}” ustawione w odpowiedzi serwera (Secure: ${c.secure ? 'tak' : 'nie'}, HttpOnly: ${c.httpOnly ? 'tak' : 'nie'}, SameSite: ${c.sameSite || 'brak'})${c.nonEssential ? ' – nazwa wskazuje na analitykę/reklamę' : ''}`, 'Set-Cookie: ' + c.name + '=… (wartość celowo nie jest zapisywana)')),
  'rodo.dpa': (f) => f.s.vendors.filter((v) => ['email', 'booking', 'chat', 'payment', 'analytics'].includes(v.cat)).flatMap(vP).slice(0, 4),
  'rodo.transfer': (f) => f.s.vendors.filter((v) => v.us).flatMap(vP).slice(0, 4),
  'tech.https': (f) => [P(f.s.rootUrl, `Adres strony głównej: ${f.s.https ? 'https (szyfrowany)' : 'http (BEZ szyfrowania)'}; przekierowanie http→https: ${(f.s.pre || {}).httpRedirect || '?'}; nagłówek HSTS: ${f.s.headers['strict-transport-security'] || 'brak'}.`)],
  'tech.headers': (f) => { const need = ['content-security-policy', 'x-content-type-options', 'referrer-policy', 'x-frame-options', 'permissions-policy', 'strict-transport-security']; return [P(f.s.headersUrl || f.s.rootUrl, `Nagłówki odpowiedzi serwera. Brakujące: ${need.filter((k) => !f.s.headers[k]).join(', ') || 'żadne'}.`, hdrList(f.s.headers) || '(brak nagłówków bezpieczeństwa w odpowiedzi)')]; },
  'tech.cookie_flags': (f) => f.s.cookies.filter((c) => !c.secure || !c.sameSite || !c.httpOnly).slice(0, 4).map((c) => P(c.url || f.s.rootUrl, `Ciasteczko „${c.name}”: Secure ${c.secure ? 'tak' : 'NIE'}, HttpOnly ${c.httpOnly ? 'tak' : 'NIE'}, SameSite ${c.sameSite || 'BRAK'}`, 'Set-Cookie: ' + c.name + '=…')),
  'tech.mixed': (f) => ((f.s.seoPages || {}).mixed || []).map((m) => P(m.url, `${m.n} zasobów ładowanych przez http:// na stronie https`, m.ex)),
  'a11y.basic': (f) => { const sp = f.s.seoPages || {}; return [...(sp.noAlt || []).map((m) => P(m.url, `Obrazy bez atrybutu alt: ${m.n}`, m.ex)), ...(sp.noLang && sp.noLang.length ? [P(sp.noLang[0], `Strony bez atrybutu lang w <html>: ${f.s.seo.noLang} (np. ta)`)] : [])]; },
  'tech.seo': (f) => { const sp = f.s.seoPages || {}; return [['noDesc', 'Strona bez meta description'], ['noTitle', 'Strona bez tytułu'], ['noViewport', 'Strona bez meta viewport'], ['noH1', 'Strona bez nagłówka H1']].filter(([k]) => (sp[k] || []).length).map(([k, t]) => P(sp[k][0], t + ` (łącznie stron: ${f.s.seo[k]})`)); },
};
function proofFor(id, f, base) {
  if (!f.s) return [];
  let out = [];
  try { out = (PROOFS[id] ? PROOFS[id](f, base) : []).filter(Boolean); } catch { out = []; }
  if (!out.length) out = [scopeP(f, id)];
  return out.slice(0, 6).map((x) => ({ kind: x.kind || 'found', where: String(x.where || ''), what: String(x.what || '').slice(0, 420), code: String(x.code || '').slice(0, 520), ...(x.kind === 'scope' ? { sum: x.sum, list: x.list, skipped: x.skipped } : {}) }));
}

// ── Ocena ────────────────────────────────────────────────────────────────────
export function evaluate({ profile, scan, confirms = [], vendors = [], behavior = null }) {
  const f = buildFacts(profile, scan, vendors, behavior);
  const cmap = new Map(confirms.map((c) => [c.rule, c]));
  const items = [];
  for (const r of RULES) {
    const ap = r.applies(f);
    const base = ap === true ? r.check(f) : null;
    let st, conf = '', ev = [], reason = '';
    if (ap !== true) { st = 'na'; reason = typeof ap === 'string' ? ap : 'Nie dotyczy tego profilu.'; }
    else { st = base.st === 'ok' ? 'ok_detected' : base.st; conf = base.conf; ev = base.ev; }
    const c = cmap.get(r.id); let conflict = false;
    if (c && ap === true) {
      if (c.answer === 'tak' || c.answer === 'tak_dok') { conflict = base.st === 'gap'; st = 'ok_confirmed'; }
      else if (c.answer === 'nie') st = 'gap';
      else if (c.answer === 'nie_wiem') st = 'unknown';
      else if (c.answer === 'sprawdze') st = 'pending';
    }
    items.push({
      id: r.id, group: r.group, groupLabel: GROUPS[r.group], title: r.title, kind: r.kind, kindLabel: KIND[r.kind], sev: r.sev, basis: r.basis, verify: r.verify, verifiedOn: ON, src: r.src,
      why: r.why, status: st, statusLabel: STATUS[st], conf, ev, reason, conflict, consequence: r.consequence, fix: r.fix, ask: r.ask, deliver: r.deliver, builder: r.builder,
      answer: c ? c.answer : '', answerLabel: c ? ANSWERS[c.answer] : '', note: c ? c.note || '' : '', evidence: c ? c.evidence || '' : '', answerBy: c ? c.by || '' : '', answerAt: c ? c.at : 0,
      scanBased: ap === true ? base.st : '', open: ['gap', 'check', 'unknown', 'pending'].includes(st),
      proof: ap === true ? proofFor(r.id, f, base) : [],
    });
  }
  const order = (i) => (['gap', 'pending', 'unknown', 'check'].indexOf(i.status) + 1 || 9) * 10 - SEV[i.sev] - (i.kind === 'obowiazek' ? 0.5 : 0);
  const stats = { applicable: 0 };
  for (const k of Object.keys(STATUS)) stats[k] = 0;
  for (const i of items) { stats[i.status]++; if (i.status !== 'na') stats.applicable++; }
  const open = items.filter((i) => i.open).sort((a, b) => order(a) - order(b));
  return { items, stats, open, facts: { sells: f.sells, newsletter: f.newsletter, form: f.form, analytics: f.analytics, ads: f.ads, health: f.health, consumerSales: f.consumerSales, nonEssential: f.nonEssential, size: f.p.size, audience: f.p.audience }, rulesVersion: RULES_VERSION };
}

// Zbiorcza lista „co dostarcza klient” (deduplikowana) z odwołaniem do reguł
export function collectDeliverables(items, DEL) {
  const m = new Map();
  for (const i of items) {
    if (!i.open) continue;
    for (const id of i.deliver) { const d = DEL[id]; if (!d) continue; const e = m.get(id) || { id, title: d.title, ask: d.ask, format: d.format, builder: d.builder, rules: [], sev: 0 }; e.rules.push({ id: i.id, title: i.title, status: i.status }); e.sev = Math.max(e.sev, SEV[i.sev]); m.set(id, e); }
  }
  return [...m.values()].sort((a, b) => b.sev - a.sev || b.rules.length - a.rules.length);
}
