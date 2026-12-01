// Rzeczy, które dostarcza KLIENT (ask) + instrukcja dla WYKONAWCY: skąd wziąć, gdzie wstawić, jak sprawdzić (builder).
// Każda pozycja ma format: co / skąd / gdzie wstawić / jak zweryfikować.
export const LINKS = {
  ceidg: 'https://aplikacja.ceidg.gov.pl/ceidg/ceidg.public.ui/search.aspx',
  krs: 'https://wyszukiwarka-krs.ms.gov.pl/',
  regon: 'https://wyszukiwarkaregon.stat.gov.pl/appBIR/index.aspx',
  dpf: 'https://www.dataprivacyframework.gov/list',
  cf: 'https://dash.cloudflare.com/',
  gtm: 'https://tagmanager.google.com/',
  uodo: 'https://uodo.gov.pl/pl/p/rodo',
  rodoNaruszenia: 'https://uodo.gov.pl/pl/p/naruszenia',
  isap: { uslude: 'https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=WDU20021441204', upk: 'https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=WDU20140000827', ceny: 'https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=WDU20140000915', pke: 'https://isap.sejm.gov.pl/isap.nsf/DocDetails.xsp?id=WDU20240001221' },
  rodoText: 'https://bip.uodo.gov.pl/pl/file/1460',
};
const L = (t, u) => ({ t, u });

export const DELIVERABLES = {
  firma: {
    title: 'Dane firmy',
    ask: 'Pełna nazwa firmy, adres siedziby (ulica, kod, miejscowość), NIP, REGON (dla spółek KRS), e-mail i telefon kontaktowy – dokładnie jak w rejestrze.',
    format: 'Wiadomość tekstowa lub skan wpisu z CEIDG/KRS',
    builder: {
      where: 'Stopka każdej podstrony, podstrona „Kontakt”, sekcja „Administrator” w polityce prywatności, regulamin.',
      steps: ['Wyszukaj klienta po NIP w CEIDG (JDG) albo KRS (spółki) i porównaj z danymi od klienta – bierz dane z rejestru, nie z wiadomości.', 'REGON sprawdź w wyszukiwarce GUS; zapisz datę sprawdzenia w audycie (pole „Dowód”).', 'Wstaw dane w stopce i w /kontakt jako zwykły tekst (nie obrazek) – skan musi je znaleźć.'],
      links: [L('CEIDG – wyszukiwarka', LINKS.ceidg), L('KRS – wyszukiwarka', LINKS.krs), L('REGON – GUS', LINKS.regon)],
    },
  },
  rodo_kontakt: {
    title: 'Kontakt w sprawach danych osobowych',
    ask: 'Adres e-mail do spraw danych osobowych (np. rodo@twojadomena.pl) oraz informacja, czy wyznaczono inspektora ochrony danych (IOD).',
    format: 'Adres e-mail + tak/nie dla IOD',
    builder: {
      where: 'Polityka prywatności (sekcja Administrator), klauzula pod formularzami.',
      steps: ['Załóż alias w domenie klienta: Cloudflare → wybierz domenę → Email → Email Routing → Routes → Create address (rodo@…) → przekieruj na skrzynkę klienta.', 'Wpisz adres w polityce i w klauzuli informacyjnej; przetestuj wysyłką z zewnętrznej skrzynki.'],
      links: [L('Panel Cloudflare', LINKS.cf)],
    },
  },
  opis_przetwarzania: {
    title: 'Opis przetwarzania danych (arkusz)',
    ask: 'Wypełniony arkusz: jakie dane zbieracie, od kogo, po co, na jakiej podstawie, komu je przekazujecie i jak długo przechowujecie (osobno: klienci, zapytania z formularza, newsletter, płatności).',
    format: 'Tabela (Excel/Google Sheets) – wzór: zakładka Dokumenty → Rejestr czynności',
    builder: {
      where: 'Polityka prywatności, klauzule przy formularzach, rejestr czynności przetwarzania.',
      steps: ['Pobierz szkielet rejestru (Dokumenty → Rejestr czynności, CSV) i wyślij klientowi do uzupełnienia.', 'Na podstawie arkusza uzupełnij szkielet polityki (Dokumenty → Szkielet polityki) – to PROJEKT, nie gotowy dokument.', 'Przed publikacją: przegląd prawnika/IOD klienta; wpisz datę przeglądu w audycie.'],
      links: [L('RODO – tekst (art. 13 i 30)', LINKS.rodoText), L('UODO – poradnik RODO', LINKS.uodo)],
    },
  },
  narzedzia: {
    title: 'Lista narzędzi i dostawców',
    ask: 'Lista usług powiązanych ze stroną: hosting, domena, poczta, newsletter, rezerwacje, płatności, CRM, analityka, reklamy, czat, kopie zapasowe – z informacją, kto jest właścicielem konta.',
    format: 'Lista (nazwa usługi + do czego służy) lub zrzuty paneli',
    builder: {
      where: 'Zakładka Dostawcy w tym audycie; rejestr czynności (kolumna „odbiorcy”).',
      steps: ['Dodaj brakujących dostawców ręcznie (Dostawcy → Dodaj) – skan nie widzi hostingu, poczty ani narzędzi za logowaniem.', 'Dla każdego otwórz link „DPA” (wyszukiwarka) i znajdź umowę powierzenia/Data Processing Addendum; zapisz status w audycie.', 'Dla dostawców z USA sprawdź certyfikat Data Privacy Framework (lista DPF) i zapisz wynik.'],
      links: [L('Lista certyfikowanych podmiotów DPF', LINKS.dpf)],
    },
  },
  rcp: {
    title: 'Dane do rejestru czynności przetwarzania',
    ask: 'Dla każdej grupy osób (klienci, osoby z formularza, newsletter, kandydaci, pracownicy): kategorie danych, cel, odbiorcy, okres przechowywania, zabezpieczenia.',
    format: 'Arkusz z szablonu (Dokumenty → Rejestr czynności)',
    builder: {
      where: 'Dokument wewnętrzny klienta (nie publikuje się na stronie); przechowuj na Dysku klienta.',
      steps: ['Pobierz CSV z zakładki Dokumenty i wgraj do Google Sheets klienta.', 'Uzupełnij wspólnie z klientem (30 min rozmowy wystarcza dla małej firmy).', 'Wgraj link do arkusza jako dowód w audycie (odpowiedź „Potwierdzam + załączam dokument”).'],
      links: [L('RODO art. 30 – tekst', LINKS.rodoText)],
    },
  },
  zgody: {
    title: 'Treści i miejsca zgód (newsletter, marketing)',
    ask: 'Decyzja, czy wysyłacie newsletter/informacje handlowe; zatwierdzona treść zgody; potwierdzenie, że narzędzie mailingowe stosuje podwójne potwierdzenie (double opt-in).',
    format: 'Zatwierdzony tekst zgody + zrzut ustawień narzędzia newsletterowego',
    builder: {
      where: 'Formularze zapisu; ustawienia narzędzia mailingowego (MailerLite/Mailchimp/FreshMail/Brevo itp.).',
      steps: ['Formularz: osobny, NIEzaznaczony checkbox z treścią zgody i linkiem do polityki; brak zgody zbiorczej z regulaminem.', 'W narzędziu włącz double opt-in oraz zapis daty, adresu IP i treści zgody (w panelu: ustawienia listy/formularza → potwierdzenie zapisu).', 'Zrób zrzut ustawień i dołącz jako dowód w audycie.'],
      links: [L('PKE – tekst ustawy (art. 398)', LINKS.isap.pke)],
    },
  },
  regulamin_dane: {
    title: 'Dane do regulaminu i informacji przedumownych',
    ask: 'Oferta i ceny brutto, formy płatności, sposób i termin realizacji (dostawy lub rozpoczęcia usługi), zasady reklamacji i zwrotów, adres do reklamacji, czy usługi mają oznaczony termin (np. zajęcia w konkretnym dniu).',
    format: 'Lista odpowiedzi lub istniejący regulamin/cennik',
    builder: {
      where: 'Regulamin (usług elektronicznych / sklepu), podstrony: Dostawa i płatności, Reklamacje, Odstąpienie od umowy (z wzorem formularza), pole zamówienia.',
      steps: ['Zbierz dane i ułóż w podstronach linkowanych ze stopki oraz z koszyka (przed zamówieniem).', 'Wzór formularza odstąpienia dodaj jako osobną stronę/PDF; zwróć uwagę na wyjątki (art. 38 UPK) przy usługach z oznaczonym terminem – ustal z prawnikiem.', 'Przycisk zamówienia: tekst „Zamawiam z obowiązkiem zapłaty” (lub równoważny jednoznaczny).'],
      links: [L('Ustawa o prawach konsumenta', LINKS.isap.upk), L('Ustawa o świadczeniu usług drogą elektroniczną', LINKS.isap.uslude)],
    },
  },
  zdrowie: {
    title: 'Opis zbierania danych o zdrowiu',
    ask: 'Jakie dane o zdrowiu zbieracie (ankieta, kontuzje, leki, pomiary), do czego, kto ma do nich dostęp, gdzie są przechowywane, jak długo; treść odrębnej zgody.',
    format: 'Opis + wzór zgody (jeśli istnieje)',
    builder: {
      where: 'Formularz ankiety, polityka prywatności (osobna sekcja), rejestr czynności.',
      steps: ['Rozdziel zgodę na dane o zdrowiu od zgody ogólnej i od regulaminu (osobny, niezaznaczony checkbox).', 'Minimalizacja: nie wymagaj danych zdrowotnych w zwykłym formularzu kontaktowym; zbieraj dopiero po nawiązaniu współpracy.', 'Rozważ przeniesienie ankiety poza stronę (zabezpieczony formularz/system z umową powierzenia) i krótki okres przechowywania.'],
      links: [L('RODO – tekst (art. 9: sprawdź w aktualnym tekście)', LINKS.rodoText)],
    },
  },
  cmp: {
    title: 'Decyzja o narzędziach analitycznych/marketingowych + dostęp do GTM/CMP',
    ask: 'Które narzędzia mają zostać na stronie (np. Google Analytics, Meta Pixel, Hotjar) i do czego; dostęp do kontenera Google Tag Manager i panelu narzędzia zgód (CMP).',
    format: 'Lista narzędzi + zaproszenie do GTM/CMP',
    builder: {
      where: 'Kod strony / GTM / panel CMP; polityka cookies.',
      steps: ['Wybierz CMP (np. Cookiebot, CookieYes, Complianz dla WordPressa – sprawdź aktualne ceny) albo prosty własny baner z blokowaniem skryptów.', 'Skonfiguruj blokowanie skryptów do czasu zgody; w GTM włącz Consent Mode i ustaw wyzwalacze tagów od zgody.', 'Przycisk „Odrzuć” ma być równie widoczny jak „Akceptuj”; zapisuj historię zgód.', 'Przetestuj w oknie incognito: DevTools → Network – przed kliknięciem nie powinno być żądań do GA/Meta; wynik wklej w zakładce Skan → Test zachowania.'],
      links: [L('Google Tag Manager', LINKS.gtm), L('PKE – tekst ustawy (art. 399)', LINKS.isap.pke)],
    },
  },
  hosting: {
    title: 'Dostęp do hostingu / DNS i informacja o serwerach',
    ask: 'Dostęp (lub zaproszenie) do panelu hostingu i DNS (np. Cloudflare), informacja gdzie są serwery i czy są kopie zapasowe.',
    format: 'Zaproszenie do panelu / opis',
    builder: {
      where: 'Panel DNS/CDN (Cloudflare) lub konfiguracja serwera; nagłówki odpowiedzi.',
      steps: ['Przekierowanie http→https: Cloudflare → SSL/TLS → Edge Certificates → Always Use HTTPS (lub reguła przekierowania).', 'HSTS: tamże → HSTS (zacznij od krótkiego max-age, potem zwiększaj).', 'Nagłówki bezpieczeństwa: Rules → Transform Rules → Modify Response Header (X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin, Permissions-Policy, CSP po testach).', 'Po zmianie uruchom ponownie skan i porównaj wynik.'],
      links: [L('Panel Cloudflare', LINKS.cf)],
    },
  },
  wielkosc: {
    title: 'Wielkość firmy (do oceny wyjątków)',
    ask: 'Liczba zatrudnionych osób oraz roczny obrót lub suma bilansowa (w przybliżeniu) – potrzebne do oceny, czy firma jest mikroprzedsiębiorcą.',
    format: 'Dwie liczby',
    builder: {
      where: 'Profil działalności w audycie (pole „Wielkość firmy”).',
      steps: ['Mikroprzedsiębiorca: poniżej 10 osób oraz obrót lub suma bilansowa nie więcej niż 2 mln EUR (kryteria sprawdź w aktualnym tekście ustawy przed wydaniem opinii).', 'Zapisz w profilu i uruchom ponownie ocenę.'],
      links: [],
    },
  },
  procedury: {
    title: 'Procedury: naruszenia danych i żądania osób',
    ask: 'Czy macie spisaną procedurę na wypadek naruszenia danych (kto, co i w jakim terminie zgłasza) oraz zasady odpowiadania na żądania osób (dostęp, usunięcie)? Kto jest odpowiedzialny?',
    format: 'Dokument 1–2 strony lub informacja „brak”',
    builder: {
      where: 'Dokumenty wewnętrzne klienta (nie na stronie).',
      steps: ['Jeśli brak: przygotuj krótką procedurę (kto stwierdza, kto ocenia ryzyko, kto zgłasza do UODO w ciągu 72 godzin, rejestr naruszeń) – szkic do przeglądu prawnika.', 'Zgłoszenia naruszeń do UODO: formularz na stronie urzędu.', 'Wgraj procedurę jako dowód w audycie.'],
      links: [L('UODO – zgłaszanie naruszeń', LINKS.rodoNaruszenia)],
    },
  },
  omnibus: {
    title: 'Informacja o promocjach cenowych',
    ask: 'Czy stosujecie obniżki cen? Dla każdego produktu/usługi w promocji: najniższa cena z 30 dni przed obniżką.',
    format: 'Lista produktów + ceny historyczne',
    builder: {
      where: 'Karta produktu / cennik – obok ceny promocyjnej.',
      steps: ['Przy każdej obniżce pokaż „Najniższa cena z 30 dni przed obniżką: X zł” (zasady szczegółowe: ustawa o informowaniu o cenach, art. 4 ust. 2–5).', 'Sklep: dodaj pole historii ceny lub regułę w eksporcie cen.'],
      links: [L('Ustawa o informowaniu o cenach', LINKS.isap.ceny)],
    },
  },
  ai: {
    title: 'Informacja o czacie AI / treściach generowanych',
    ask: 'Czy na stronie działa czat lub asystent AI i czy publikujecie treści generowane przez AI (obrazy, głosy, teksty)? Jakiego dostawcy używacie?',
    format: 'Tak/nie + nazwa narzędzia',
    builder: {
      where: 'Widżet czatu (komunikat początkowy), polityka prywatności.',
      steps: ['Jeśli czat AI: pokaż komunikat „Rozmawiasz z asystentem AI” przed pierwszą wiadomością; wymóg wynika z przepisów o systemach AI (art. 50 – do weryfikacji w aktualnym tekście).', 'Dodaj dostawcę czatu do listy dostawców i sprawdź umowę powierzenia.'],
      links: [],
    },
  },
  dzieci: {
    title: 'Informacja o usługach dla osób poniżej 16 lat',
    ask: 'Czy usługi/treści są kierowane do osób poniżej 16 lat (np. treningi dla młodzieży)? Jak uzyskujecie zgodę rodzica/opiekuna?',
    format: 'Tak/nie + opis procesu',
    builder: {
      where: 'Formularze zapisu, regulamin, polityka prywatności.',
      steps: ['Dodaj w formularzu oświadczenie rodzica/opiekuna i pole na jego dane; w polityce opisz zasady dla dzieci.', 'Szczegóły wieku zgody w Polsce sprawdź w aktualnych przepisach (RODO art. 8 i przepisy krajowe) przed wdrożeniem.'],
      links: [L('RODO – tekst', LINKS.rodoText)],
    },
  },
  dok_zatwierdzenie: {
    title: 'Zatwierdzenie dokumentów przez klienta (i prawnika)',
    ask: 'Akceptacja treści polityki prywatności, polityki cookies i regulaminu przez klienta; zalecany przegląd prawnika.',
    format: 'Zatwierdzenie e-mailem + data',
    builder: {
      where: 'Podstrony prawne; audyt (pole „Dowód”).',
      steps: ['Dokumenty wygenerowane w tej aplikacji to PROJEKTY – nie publikuj bez przeglądu osoby uprawnionej do porad prawnych.', 'Zapisz datę zatwierdzenia i wersję; ustaw przypomnienie o przeglądzie co 6–12 miesięcy.'],
      links: [],
    },
  },
};
