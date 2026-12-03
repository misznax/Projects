# Creative Studio Social · v0.41

Studio treści na social media w przeglądarce: marka → grafiki (karuzele) → wideo (rolki 9:16) → audio → publikacja na Instagram, YouTube Shorts, TikTok i Facebook Reels.
Autor: Michał Rzekiecki · kontakt: kontakt@smialo.org · adres: https://projects.michus.workers.dev/06/

## Architektura

1. Jedna samowystarczalna strona `index.html` budowana przez `python3 build.py` z `src/*.js` + `src/app.src.html` + `vendor/mp4-muxer.min.js` (MIT).
2. Wdrożenie: wspólny Worker `projects` (`00_Worker/build.py` kopiuje plik do `dist/06/`), GitHub Actions po pushu na `main`.
3. Dane projektu: IndexedDB w przeglądarce użytkownika (`css-v1`: projekty, zasoby, wersje) + autozapis, migawki, eksport/import ZIP.
4. Jedna warstwa modelu (tekst, obraz, kształt, wideo, efekt, animacje wejścia/wyjścia/pętla, klatki kluczowe) i jedna funkcja `drawScene` dla edycji, podglądu i eksportu.
5. Dźwięk: własny silnik DSP w czystym JS (`src/dsp.js`): WSOLA (tempo), zmiana wysokości tonu, redukcja szumu STFT, usuwanie trzasków, korektor, kompresor, de-esser, usuwanie ciszy, głośność BS.1770 (LUFS), true peak, limiter, ducking, miks. Podgląd rolki gra dokładnie ten sam miks, który trafia do eksportu.
6. Eksport wideo: WebCodecs (H.264 + AAC) + mp4-muxer → MP4. Gdy przeglądarka nie ma własnego AAC (Firefox): wbudowany koder AAC-LC w WASM (`public/aac-worker.js`, ładowany dopiero wtedy); bez WebAssembly: Opus w MP4 z ostrzeżeniem; gdy brak WebCodecs: WebM (MediaRecorder).
7. AI przez Worker (klucze tylko jako sekrety): `/api/n/claude` (Claude, a bez klucza Llama), `/api/n/stt` (Whisper), `/api/s/img` (FLUX.1 schnell, Workers AI), `/api/s/status` (uczciwy stan integracji), `/api/s/usage` (licznik neuronów Workers AI, ostrzeżenie 90%), `/api/s/drive/list|get` (folder Google Drive udostępniony linkiem: lista i pobranie plików, bez kluczy), `/api/s/link?url=` (pobranie pliku z linku Drive / GitHub / Dropbox; inne hosty odrzucone, brak otwartego proxy), `/api/s/doc?id=` (tekst Dokumentu Google udostępnionego linkiem, np. „Rolki” z Agent John), `/api/s/gas` i `/api/s/gput` (wysyłka gotowych rolek na Twój Drive: tylko skrypt `script.google.com/macros/s/…/exec` i sesja uploadu `googleapis.com/upload/drive/v3/files…`, inne adresy odrzucone).

## Moduły (zakładki)

| Zakładka | Co robi |
|---|---|
| Start | **strona główna**: trzy karty „Rolka / Karuzela / Post”, każda z 4 krokami, wyborem tematu i „▶ Zacznij”; z boku mała Marka (3 kolory) i Projekt; pod spodem **Terminal** (co się łączy, co się pobiera, ✓/✗/!, mapa połączeń) |
| Marka | karta „Marka z automatu” (kolory, fonty, uchwyt, zasady z repo marki; odśwież / odepnij), ręczna edycja, logo, referencje, 12 szablonów |
| Pomysły | **start toru rolki**: jedna lista = tematy z `rolki.json` (z numerami R00x) + pomysły z Drive (z gotowym tekstem) + własne; „▶ Zrób rolkę” → weryfikacja tekstu (krok 2) → rolka. Ostrzeżenia o powtórkach, balans formatów, slot „materiał instruktażowy” |
| Grafiki | karuzele i posty: slajdy, warstwy, tło, usuwanie tła, obrazy AI, eksport PNG/JPG/ZIP |
| Wideo | oś czasu (10 ścieżek: Tło, Wideo, **Głowa**, Obrazy, Tekst, Grafiki, Animacje, Głos, Muzyka, Efekty dźw.), przyciski ⏮ ▶ ⏸ ⏹ + Spacja nad osią, klipy przeciągane w poziomie (czas) i w pionie (zmiana ścieżki, np. Wideo → Tło), lista **Warstw** z ikonami, ukryj / zablokuj / wyżej / niżej, sceny z szablonów, animacje, klatki kluczowe, napisy z nagrania, miks, eksport MP4; **🗣 Gadająca głowa** (wideo w kole / zaokrąglonym / prostokącie / pełnym ekranie, 4 rozmiary, 9 pozycji w bezpiecznej strefie, ramka, poświata, kadr, lustro, **miękkie krawędzie** i **miękkie przejście** wejścia i wyjścia z płynnym zanikiem dźwięku; po zaznaczeniu wideo pływający panel w lewym marginesie podglądu + te same opcje na górze panelu po prawej; dźwięk idzie na ścieżkę „Głos” i jest miksowany). Kolejność warstw: tła sceny → animowane tła → wideo → reszta (animowane tło nie zasłania już wideo, a pełnoekranowy efekt łapie kliknięcie dopiero, gdy pod kursorem nie ma nic innego); **📥 Rolka z dokumentu (Agent John)**: wklejony tekst dokumentu „Rolki” albo link → rolka z kartami w czasie, skrypt do telepromptera i opis |
| Import materiałów | jedno okno w każdym miejscu, gdzie dodajesz obraz / wideo / dźwięk: 🗂 biblioteka (też materiały z innych projektów aplikacji), ☁ folder Google Drive (z podfolderami), 🔗 link do pliku (Drive, GitHub, Dropbox), 📁 plik z urządzenia. Materiały z innych czatów i projektów Claude: zapis na Drive → folder udostępniony linkiem → wybór z listy |
| Audio | import nagrań z telefonu z Google Drive („☁ Z Drive”: folder Creative Studio > Audio Input udostępniony linkiem, link wklejany raz), nagrywanie z teleprompterem (okno rozciągalne i przeciągane, edytowalny tekst, wolne przewijanie w słowach/min, czcionka, szerokość, położenie, lustro, pełny ekran), edycja nieniszcząca (oryginał zostaje), łańcuch obróbki, raport jakości (LUFS, true peak, clipping, DC) |
| Publikacja | walidacja pod 4 sieci, opisy i hashtagi, bramka zatwierdzenia (6 kroków), FINAL PUBLISH, dziennik, kalendarz (ICS) |
| Asystent (✨) | pomysł własnymi słowami → szkic tekstu od AI (hook, lektor, karty, opis, hashtagi) → weryfikacja → rolka (albo karuzela) |

## Dane z automatu (v0.02): nic nie wgrywasz ręcznie

1. Aplikacja przy starcie wczytuje cztery pliki z `public/` (obok `index.html`): `brand.json` (paleta, fonty, zasady marki), `ideas.json` (pomysły z Drive), `ig.json` (ostatnie posty z Instagrama), `ref.json` + `ref-01..09.jpg` (wzorcowa karuzela i jej „DNA” układu).
2. Gdy pliku brak (offline), działa wbudowana kopia marki (`BRAND_BUILTIN`); aplikacja nie przestaje działać.
3. Odświeżanie: zaplanowane zadanie w chmurze czyta Drive (folder „Agent John”) i Instagram (Windsor), nadpisuje te pliki i commituje do `misznax/projects`; Worker wdraża się sam (~40 s). Przycisk „Odśwież” w aplikacji pobiera najnowsze pliki bez cache.
4. Źródło prawdy marki: repo `misznax/smialo` → `.claude/instagram/kolory-marki.md`. Zmiana ręczna kolorów/fontów/uchwytu odpina projekt od automatu (przycisk „Przypnij do automatu” przywraca).

### Schemat `ideas.json`

1. `items[]`: `id`, `title`, opcjonalnie `status`, `level` (M/U/O/H = siła dowodów), `hook`, `dur`, `spoken[]` (lektor), `cards[{t,text}]` (tekst na ekranie z czasem w sekundach), `shots[]`, `facts[{label,value,max,txt}]`, `summary`, `compare`, `note`, `src`, `doc` (id dokumentu w Drive), `variants[]`.
2. Pomysł z `cards` → rolka (pierwsza karta = okładka, karta z procentem = liczba, ostatnia = zakończenie); pomysł tylko z tematem → karuzela dobrana do struktury (spór → ostrzeżenie, ≥2 liczby → paski, źródło → osobny slajd).
3. „Rozwiń z AI” prosi model o 7–9 slajdów różnych rodzajów, wyłącznie z faktów pomysłu.

### Uczenie się z materiału (`src/learn.js`)

1. Analiza w przeglądarce (canvas, bez kluczy): poświaty (kolor i pozycja), pasek postępu, stopka, bloki tekstu, zdjęcie, akcenty → „DNA” układu, które steruje wszystkimi szablonami.
2. Wzorzec domyślny: karuzela „Po kontuzji” (v4). Własny materiał (obrazy lub wideo rolki) nadpisuje DNA w projekcie; rodzaje slajdów są rozpoznawane zgrubnie.

## Zmiany v0.41 (Pomysły zawsze z nową weryfikacją tekstu, alternatywa 60 s: problem + dwa badania)

1. Ręczne wejście w „Pomysły” i kliknięcie pomysłu na rolkę otwiera od razu nowy widok „2 z 4 · Weryfikacja tekstu” (dwie kolumny: główny i alternatywa), tak samo jak ścieżka ze Startu. Dawny podgląd pomysłu zostaje tylko dla karuzel i po kliknięciu „🖼 Zamiast rolki: karuzela”. „← Lista pomysłów” czyści wybór, „Zrób rolkę” ze Startu zaczyna od pustej listy.
2. Tekst alternatywny (prawa kolumna) pisze się teraz na 60 s (ok. 150 słów, 9 do 11 zdań) w układzie: hook, jeden problem, badanie 1, badanie 2 (inne niż pierwsze) z jednym zdaniem o ograniczeniu, co z tego dla sportu i dla życia (po jednym kroku, oznaczone jako własna rada), puenta z pętlą. Liczby i nazwy tylko z danych; przy jednym badaniu w danych model ma nie dopisywać drugiego. Zmiana dotyczy podpowiedzi dla modelu (`Flow.ALT_HINT`): nie sprawdzona na prawdziwej odpowiedzi modelu, tylko struktura strony w Chrome headless.

## Zmiany v0.40 (edycja tekstu z zakładki Generowanie)

1. W „Generowaniu” są przyciski „✎ Edytuj tekst lub wygeneruj alternatywę” (pod „Generuj rolkę”) i „✎ Zmień tekst” (przy podglądzie). Otwierają Pomysły, krok 2 (`Flow.open`): pola tekstu, „Generuj tekst alternatywny”, „Generuj w inny sposób”, „Przepisz do głównego”, „Obowiązkowo w opisie”. Po zmianach wracasz do „Generowania” i klikasz „↻ Generuj ponownie”.

## Zmiany v0.39 (zakładka „Generowanie”: po akceptacji tekstu jedno kliknięcie → rolka do obejrzenia i zatwierdzenia)

1. Nowa zakładka „Generowanie” (`src/gen.js`) między „Pomysły” a „Grafiki”: wybierasz pomysł z zatwierdzonym tekstem (hook, karty z czasami), klikasz „🎬 Generuj rolkę”, oglądasz podgląd w odtwarzaczu (suwak, start/pauza) i zatwierdzasz („✔ Zatwierdź i przejdź do Publikacji”) albo „✎ Dopracuj w Wideo”.
2. Zakładka nie ma własnego silnika scen: używa tej samej ścieżki co „Zrób rolkę” (`Flow.approve` → `Ideas.cardsToScenes` → `Video.fromPlan`), czyli ilustracji z v0.38 (pierścień z licznikiem, tłum, siatka ikon, bateria, żarówka, samolocik). Zastępuje poprzednią rolkę z tego pomysłu (z pytaniem), więc „Generuj ponownie” po poprawce tekstu działa tak samo.
3. Poprawka błędu z v0.38: okładka rolki bez liczby w pierwszej karcie dostawała numer sceny jako „wielką liczbę” (na ekranie pojawiało się wymyślone „0” nad hasłem). `Video.fromPlan` przekazuje teraz `num` okładce tylko wtedy, gdy karta naprawdę zaczyna się od liczby.
4. Test w Chrome headless na R007 (28 s, 6 scen) i R005 (44 s, 8 scen): rolka buduje się bez otwierania zakładki Wideo, liczby na scenach zgodne z kartami (1-2%, 7,5%, 30), eksport MP4 540×960 28 s bez błędów. Podgląd w „Generowaniu” jest bez dźwięku: głos nagrywasz w Audio, zakończenie i podkład dokłada „⚡ Złóż domyślnie” w Wideo.
5. Nieprzetestowane na żywo: strona wdrożona i przeglądarka użytkownika (test w Chrome headless na lokalnym serwerze).

## Zmiany v0.38 (ilustracje w rolce, opis rolki z polem „Obowiązkowo”)

1. Sceny rolki to już nie karty tekstu, tylko ilustracje wektorowe rysowane w canvasie (wzór: rolka „Efekt reflektora”): pierścień-wskaźnik z licznikiem dla procentów (17%, 2%, 10%), tłum osób w perspektywie dla „9838 osób”, siatka ikon dokumentów dla „43 badania” (zapalają się po kolei), bateria, która się rozładowuje (wypalenie), żarówka (rada), gradientowy krążek z papierowym samolocikiem (wezwanie), chipy z małymi ikonami, licznik liczący od zera, cząsteczki w tle. Rysują je nowe efekty `glyph`, `ring`, `crowd`, `dots` (z ikonami) w `render.js` (12 ikon: osoba, dokument, bateria, tarcza, żarówka, samolot, ostrzeżenie, błyskawica, wykres, teczka, czapka, ptaszek).
2. Dobór ilustracji z karty robi `Ideas.cardsToScenes` + `glyphFor` (po słowach: wypalenie → bateria, rada → żarówka, osób → tłum, badania → dokumenty, procent → pierścień); ostatnia karta = krążek z samolocikiem. Nowe rodzaje scen: `bignum` (liczba z ilustracją) i `word` (ilustracja + etykieta + hasło). W karuzeli i poście (tryb „w spoczynku”) te same ilustracje są nieruchome, w stanie końcowym.
3. Opis rolki ma teraz układ: linia 1 = zaczepka (do 125 znaków, NIE powtarza hooka), „👇 Dla zainteresowanych (tego nie ma w rolce)” = szczegóły z ikonkami, wezwanie inne niż puenta, linia „Źródła:”. Nic z lektora i kart nie trafia do opisu.
4. Nowe pole „Obowiązkowo w opisie” (jedna rzecz w linii: nazwiska, rok, narzędzia pomiaru, liczby). Ikonka dobiera się sama (`Writer.capIcon`) albo wpisujesz własną emoji na początku linii. Przycisk „↻ Złóż opis z pól” układa opis (`Writer.compose`): Twoja zaczepka zostaje, jeśli nie powtarza hooka; obowiązkowe linie idą pierwsze, potem szczegóły spoza rolki (`EVID.<temat>.cap`, albo fakty niewystępujące w wideo), wezwanie, źródła. Bez AI, nic nie kosztuje. Przy zapisie przez AI pole trafia do promptu jako wymóg.
5. Kontrola opisu w `Writer.capIssues` (ostrzeżenia, nic nie blokuje; 2200 znaków blokuje): powtórka hooka w pierwszej linii, zdania opisu powtarzające lektora lub karty (`Writer.echo`), brak linii z pola „Obowiązkowo”, pierwsza linia dłuższa niż 125 znaków.
6. R005: nowy opis główny i alternatywny (zaczepka „Perfekcjonizm ma dwie twarze…”), w polu „Obowiązkowo”: „Perfekcjonizm mierzono m.in. FMPS i HMPS, wypalenie MBI i ABQ.”. Wszystkie szczegóły z faktów i „Badania w skrócie” (Hill i Curran 2016, Madigan i in. 2015, Olsson i in. 2022).
7. Poprawka: `Ideas.planReel` wywalał się dla pomysłów bez kart (teraz wraca do planu karuzeli).
8. Nieprzetestowane na żywo: generowanie opisu przez Llamę z nowym układem (test z atrapą odpowiedzi nie obejmuje promptu). Eksport MP4 ilustracji nie sprawdzony w tej sesji (podgląd i klatki tak).

## Zmiany v0.37 (biblioteka marki w samej aplikacji)

1. Zakończenia, podkłady i dzwonek leżą teraz w aplikacji (`public/marka-koniec-*.mp4`, `marka-podklad-*.mp3`, `marka-dzwonek-logo.mp3`, razem ok. 5,7 MB), obok `index.html`. „Złóż wg marki” pobiera je stąd (pole `local` w `marka-biblioteka.json`), bez Drive i bez Workera. Drive (pole `file`) zostaje kopią zapasową: gdy pliku w aplikacji brak albo serwer zwróci stronę błędu zamiast pliku (`BrandLib.here`), aplikacja bierze go z Drive.
2. Nowy przycisk „⚡ Złóż domyślnie (jednym kliknięciem)” w panelu Wideo: zakończenie, podkład i dzwonek oznaczone ★, bez okna wyboru (`BrandLib.quick`).
3. Terminal (Start) pokazuje skąd poszedł plik: „plik z aplikacji” albo „Drive przez Workera”.
4. Test w Chrome headless (3 warianty: z aplikacji, 404 w aplikacji, HTML zamiast pliku): rolka 10 s treści + zakończenie 2,43 s = 13 s, 1 warstwa zakończenia, podkład i dzwonek na ścieżkach, poziomy wyrównane. Nieprzetestowane na żywo: strona wdrożona (z chmury nie mam do niej dostępu).
5. Nowe zakończenie, podkład lub dzwonek: plik do `public/` (płaska nazwa, bez podfolderów), wpis w `marka-biblioteka.json` z polami `local` i `file`.

## Zmiany v0.36 (układ edytora tekstu, badanie w skrócie, karty)

1. Edytor rolki: tekst główny i tekst alternatywny leżą obok siebie (dwie kolumny, pola o połowę mniejsze). Alternatywa jest luźniejsza, merytoryczna, z liczbami i opisem badania, do 60 s (58 s). Dla R005 gotowa wersja jest od razu w polu (`Writer.EVID.T07.alt`); „Przepisz do głównego pola” i „Generuj w inny sposób” działają jak wcześniej.
2. Nowe pole „🔬 Badanie w skrócie”: co badano, kto był w grupach (także: czy była grupa kontrolna), jakie liczby, jakie wyniki, czy mają sens, jakie wnioski. Dla R005 wypełnione ręcznie z zapisem źródła liczb; dla innych tematów przycisk „✨ Opisz badanie (AI)” (`Writer.study`: tylko z DANE, czego brak pisze „brak w abstrakcie”, liczby spoza danych są oznaczane).
3. Opis posta, źródła, hashtagi i zastrzeżenie są w zwijanym menu (domyślnie zwinięte, jeden pasek z liczbą źródeł; minimum 3).
4. „🎞 Ułóż karty z mówionego”: duży wyróżniony przycisk pod polem kart. Karty są ≤6 słów, WIELKIMI LITERAMI, z liczbą, czasy z miejsca linii w lektorze (`Flow.autoCards`, `Writer.cardCut`). Ostrzeżenie „karty mają więcej niż 6 słów” niczego nie blokuje: zatwierdzenie samo skraca zbyt długie karty (`Flow.shortCards`), jest też przycisk „✂ Skróć”.
5. Strona startowa: diagnostyka (terminal i Usługi) jest zwinięta i buduje się dopiero po otwarciu; nic nie sprawdza się samo. Licznik AI odświeża się co 10 min, sprawdzenie nowej wersji co 15 min i tylko gdy karta jest widoczna.
6. R005: tekst główny (43 badania, 17%, 2%, 10%) i alternatywa sprawdzone na liczbach z DANE. Liczby z tabel pochodzą z zaakceptowanego rękopisu pracy czytanego przez narzędzie do stron (nie z PDF); przed publikacją porównaj z wersją z czasopisma (PSPR, DOI 10.1177/1088868315596286). Brak w tekście eksperymentu i grupy kontrolnej: to metaanaliza badań ankietowych.
7. Nieprzetestowane na żywo: generowanie alternatywy i opisu badania przez Llamę na Workerze (test z atrapą odpowiedzi przeszedł).

## Zmiany v0.35 (porządek po v0.34)

1. Powtórki: gdy druga linia lektora mówiła to samo co hook (np. „43 badania sprawdziły, co cię wypala” i „43 badania sprawdziły, co powoduje wypalenie u 9838 osób”), zostaje pierwsza (`Writer.dupOf`, ten sam rdzeń słów ≥75%, min. 3 wspólne). Zapis w „Poprawione automatycznie”.
2. Karty-etykiety do 3 słów („WYPALA 43”) nie są oceniane przez recenzenta AI jak zdania: kod sprawdza tylko liczby. Wcześniej recenzent (Llama) oznaczał je jako „bez dowodu”.
3. Jedno ostrzeżenie zamiast czterech: gdy recenzent nie potwierdził większości zdań, aplikacja nie wypisuje każdego z osobna, tylko pokazuje JEDEN komunikat z krokami (szukaj badań, zaznacz prace, „✓ Sprawdź zdania”, oceń sam w panelu „Dowody”). To samo po kliknięciu „✓ Sprawdź zdania w badaniach”. Zdania z liczbą spoza danych nadal są usuwane zawsze (kod, nie AI).
4. Dane tematu R005 (`EVID.T07`) i tekst w `public/ideas.json` sprawdzone ponownie 2026-12-02 w abstrakcie (PubMed 26231736), komunikacie prasowym SPSP (EurekAlert 877990) i abstraktach dwóch prac o sportowcach (Madigan i in. 2015, Olsson i in. 2022). Z faktów usunięto sformułowanie „oceny innych”, którego nie potwierdziły te źródła („strach przed błędem i wątpliwości co do własnych wyników”). Opis ma 4 źródła skrótem po przecinku. Status R005: „tekst do akceptacji”.
5. Nieprzetestowane na żywo (Llama jako recenzent nadal bywa zbyt surowa albo zbyt łagodna); tekst gotowy z agenta jest pewniejszy niż „✨ Przepisz tekst z AI”.

## Zmiany v0.34 (dowód każdego zdania)

1. Przyczyna „kosztuje cię 10 lat życia”: zdanie wymyślił model, a kod je przepuścił (kontrola liczb pomijała „lat” i liczby <10, „10” brało się z numeru DOI, ocena hooka premiowała cyfry i stawkę). Naprawione w kodzie, wpis w `CHECKLISTA_TEKSTU.md` (punkty 19-23, dziennik błędów).
2. Dowód zdanie po zdaniu: AI wskazuje numery fragmentów (fakty, punkty, abstrakty), kod podstawia dosłowny tekst, a drugie, niezależne wywołanie ocenia, czy zdanie z nich wynika. Zdanie bez dowodu jest przepisywane z faktów, a gdy się nie da, usuwane. Błąd liczby usuwany zawsze, także gdy AI nie działa (wtedy tekst jest oznaczony „niesprawdzony”). Zabezpieczenie: gdy bez dowodu jest ponad 40% zdań, nic nie jest usuwane, tylko ostrzeżenia.
3. Hook: wybierany dopiero po dowodzie. Język statystyki w hooku daje 0, a tryb dowodowy generuje 6 kandydatów wyłącznie z faktów.
4. Ostrzeżenia po ludzku: zdanie, co z nim zrobić i przycisk. Surowe uwagi modelu zniknęły; pomysły na ujęcia są osobną listą „Do nagrania”. Nowe przyciski: „✓ Sprawdź zdania w badaniach” (tylko sprawdza) i „🛠 Popraw zdania bez dowodu”. Panel „Dowody” pokazuje fragment przy każdej linii.
5. Źródła w opisie: co najmniej 3 prace skrótem po przecinku („Autor Rok (DOI/PMID)”), tylko zaznaczone w ramce „Badania do tekstu”; odznaczenie pracy usuwa ją z opisu. Ostrzeżenie, gdy w tekście są liczby, a źródeł mniej niż 3. Źródła dopisuje kod, nie model.
6. Tekst alternatywny dopracowuje wersję główną (dostaje ją jako „WERSJA GŁÓWNA AUTORA”), przechodzi te same bramki co główny i ma własne „Dowody”. „↶ Cofnij przepisanie” nazywa się teraz „↶ Przywróć poprzednią wersję”.
7. Koszt: ok. 9-12 zapytań AI i 1500-2500 neuronów na tekst (15-25% dziennego limitu 10 000 w planie Free). Nieprzetestowane na żywo: Europe PMC i Worker w prawdziwej przeglądarce; zgłoś log z terminala, gdy ramka badań pokaże „niedostępna”.

## Zmiany v0.33

1. Prawdziwe szukanie badań: ramka „Badania do tekstu” w kroku 2 szuka w Europe PMC (PubMed, recenzowane; najpierw metaanalizy i przeglądy systematyczne, bez wycofanych). Zapytanie po angielsku buduje AI z tematu (do poprawienia ręcznie), prace zaznaczasz na liście, a ich abstrakty trafiają do AI jako DANE. Zdanie „AI nie szuka źródeł” usunięte.
2. Źródło i poziom dowodów liczy kod z metadanych pracy (autorzy, rok, czasopismo, DOI/PMID; M tylko dla metaanalizy ≥10 randomizowanych prac bez języka korelacji, inaczej U, przegląd O). Liczby w tekście, których nie ma w danych ani w abstraktach, trafiają na listę „AI prosi o sprawdzenie” (tolerancja 6%).
3. Przeglądarka woła Europe PMC bezpośrednio, a gdy to się nie uda, przez Workera (`/api/s/epmc`: tylko ten host, tylko wyszukiwanie, limit 300/h). Gdy baza nie odpowiada albo nic nie zwróciła, jest to napisane w ramce i w „do sprawdzenia”, a tekst powstaje z samych faktów pomysłu.
4. Tekst alternatywny (pod polami tekstu): „✨ Generuj tekst alternatywny”, „↧ Przepisz do głównego pola” (poprzednia wersja do „↶ Cofnij przepisanie”), „↻ Generuj w inny sposób” (kolejny z 6 kątów, bez powtórek hooków i kątów; badania z pamięci, bez nowych zapytań).
5. Hook 100/100: sześć kandydatów z różnych formuł, ocena w 5 testach robiona kodem (rozbicie widać pod polem hooka), do 2 rund poprawek AI z informacją, czego brakuje, oraz naprawa bez AI („co wypala” → „co cię wypala”). Wybrany hook jest pierwszym zdaniem i (gdy ma tekst na ekran do 6 słów) pierwszą kartą. 100/100 to wynik testów skilla ig-reel, nie gwarancja zasięgu; decydują skip rate i retencja w Insights.

## Zmiany v0.32

1. Checklista tekstu rolki: `CHECKLISTA_TEKSTU.md` (23 punkty: zrozumiałość, wyjaśnione badanie, prawda ze źródła, zaciekawienie, wykonalna prośba, test końcowy, dowód zdanie po zdaniu) plus dziennik błędów R005.
2. Pisarz AI (`src/writer.js`): nowe reguły 9-12 w `SYS` (wyjaśnij badanie dla laika, wynik słowami „częściej / tak samo / rzadziej”, wykonalna prośba, nic spoza danych); fakty R005 (`EVID.T07`) przepisane po ludzku, rada autora osobno.
3. `Writer.check()` ostrzega o języku statystyki („związek słaby”, „korelacja”, „metaanaliza”), kalce „przestanie dbania” i prośbie „sprawdź, która…”.
4. Tekst R005 w `public/ideas.json` napisany od nowa według checklisty (hook 100/100, 8 linii, ok. 36 s, 8 kart, źródła: Hill i Curran 2016 oraz komunikat prasowy SPSP 2015).

## Zmiany v0.31

1. „✨ Napisz tekst z AI”: przyczyna 2 linijek to błąd Workera (Workers AI oddaje poprawny JSON jako obiekt, Worker zamieniał go na „[object Object]”). Naprawione, sprawdzone na prawdziwej Llamie.
2. Hook wybiera kod według oceny 0 do 100 (długość, konkret, stawka, front, adres; jak w skillu ig-reel), a nie „wybór” modelu. Minimum 7 zdań lektora. Uwaga o waciе („pamiętaj o tym”, „obserwuj mnie”).
3. Gotowy tekst R005 (Dwa rodzaje perfekcjonizmu) jest w `public/ideas.json` jako „tekst gotowy” (id `t07`), razem z opisem ze źródłem i hashtagami; `Flow.draft` czyta teraz `caption` i `hashtags` z pomysłu.

## Zmiany v0.30

1. Analiza obrazów i klatek działa bez klucza Claude: Worker (`/api/n/claude`) rozpoznaje obrazy w zapytaniu i zleca je modelowi Mistral Small 3.1 na Workers AI (licencja Apache, bez dopłat w planie Free, liczy się do dziennego limitu neuronów). Llama 3.2 Vision odpada, bo licencja Meta wyłącza modele multimodalne dla UE.
2. `/api/s/status` zwraca `ai.vision`; terminal i tabela „Usługi” pokazują „Analiza obrazów: zastępczo, Mistral Small 3.1”. Z kluczem `ANTHROPIC_API_KEY` Worker nadal używa Claude (lepszy wynik).
3. Test na produkcji: obraz z kółkiem i napisem opisany poprawnie po polsku.
4. Worker: `gasCall` przepuszcza `names`, `move`, `idea` (foldery rolek i Lista rolek działają).

## Zmiany v0.29 (naprawa „Zapisz i sprawdź” w kreatorze Drive)
1. Przyczyna „nic się nie dzieje”: okno ustawień jest długie, wynik sprawdzenia pokazywał się w ramce na samej górze, a pole adresu i przycisk są na dole. Teraz wynik jest też tuż pod polem adresu (kroku 5), okno przewija się do niego, a przyciski „Zapisz i sprawdź / Zamknij” są przyklejone do dołu okna. Każdy wynik daje też komunikat (toast).
2. Częsta prawdziwa przyczyna: hasło wpisane w skrypcie pochodzi z przeglądarki, w której kliknięto „Kopiuj kod”; w innej przeglądarce lub komputerze hasło jest inne i skrypt odpowiada „token”. Studio mówi to wprost („Hasło w skrypcie jest inne niż w tej przeglądarce”) i otwiera blok „🔑 Przejmij hasło ze skryptu”: wklejasz cały kod ze skryptu (Ctrl+A, Ctrl+C w edytorze), aplikacja wyciąga linię `const TOKEN` i sprawdza połączenie. Bez nowego wdrożenia.
3. Sprawdzone na produkcji (Chrome, prawdziwy skrypt „Studio”): adres → „hasło inne” → wklejony kod → „Przejmij hasło” → ✅ „Połączono z Drive · Folder: Śmiało – Rolki · skrypt v3”.
4. Naprawione w Workerze (`00_Worker/worker.js`, `gasCall`, za zgodą): lista akcji dla skryptu Google to teraz `ping`, `init`, `text`, `names`, `move`, `idea`. Wcześniej `names` i `move` (lista i przenoszenie folderów rolek) oraz `idea` (💡 Pomysł → arkusz „Lista rolek”) dostawały 400 `{"code":"bad"}`.

## Zmiany v0.28 (czytelny kreator Drive, uporządkowany terminal)
1. ☁ Ustawienia Drive jako kreator: TL;DR na górze, kolorowy status (⛔ niepołączony / ⏳ sprawdzam / ✅ połączono, wersja skryptu), 5 ponumerowanych kroków z ikonami, pogrubieniami i klawiszami (Ctrl+A, Delete, Ctrl+V, Ctrl+S), klikalny link do script.google.com i tabela „🛟 Coś nie działa?” z typowymi komunikatami.
2. Krok 3 mówi wprost: najpierw skasuj domyślną `function myFunction() {}`. Kod wklejony do jej środka powoduje „Nie znaleziono funkcji skryptu: doGet” (Studio pokazuje to teraz jako „Skrypt Google zwrócił stronę błędu” z przyczyną i numerem kroku).
3. Przycisk „Zapisz i sprawdź” robi ping skryptu i od razu pokazuje wynik w ramce statusu; po sukcesie okno samo się zamyka, „Odłącz” kasuje konfigurację.
4. Terminal: kolumny czas · etykieta · opis · wynik, szybkie GET-y scalone w jeden wiersz („GET brand.json, ideas.json, ig.json, ref.json (4 zapytań)”), kroki sprawdzania połączeń zgrupowane (ZAPIS, WORKER, LIMIT, DANE, WERSJA, UWAGI, INFO).
5. LIMIT AI ma osobny różowy wiersz z paskiem `████░░░░░░ 42%`, liczbą neuronów i godziną resetu. Błędy: czerwone tło, wiersz „↳ szczegóły” pod spodem. Uwagi: bursztynowo, jedna zbiorcza linia. Licznik błędów i uwag w nagłówku, filtr „tylko ✗ i !”.
6. Terminal ma szerszą kolumnę niż tabela „Usługi” (1,25 : 1), żeby wiersze rzadziej się zawijały.
7. Skrypt Drive w wersji 3 (apps-script/Code.gs) bez zmian. Jeśli „Zapisz i sprawdź” mówi „stronę błędu”, to adres /exec należy do projektu ze starym kodem: zrób Nowe wdrożenie w projekcie z kodem v3 i wklej jego adres. Zgoda Google po „Zezwól” może zakończyć się stroną „Nie udało się otworzyć pliku” (przekierowanie na złe konto przeglądarki); zgoda i tak się zapisuje, wystarczy odświeżyć edytor i ponowić „Wdróż”.

## Zmiany v0.27 (naprawa „✨ Napisz tekst z AI”, tabela usług obok terminala)
1. Przyczyna pustego „Mówione”: Worker ucina `system` do 2000 znaków (zasady Pisarza i polecenie „tylko JSON” ginęły), a Llama oddawała JSON z błędami (cudzysłowy, nowe linie, przecinki). Krok 2 padał po cichu.
2. `AI.pack`: długie zasady idą w wiadomości użytkownika (Worker nie ucina), w `system` zostaje krótka rola.
3. `AI.fixJson`: naprawia typowe błędy JSON od modelu (ogrodzenia ```, surowe nowe linie w tekście, niezescapowane cudzysłowy, końcowe przecinki). Do tego 2 próby, a przy złym JSON wpis ostrzeżenia w terminalu.
4. Błąd AI nie znika: czerwone pole „Ostatnia próba AI nie wyszła: …” w weryfikacji tekstu i wpis w terminalu (przycisk „Kopiuj” daje cały log do wklejenia).
5. Tabela „Usługi” obok terminala: pisanie tekstów, analiza obrazów, obrazy AI, mowa → napisy, limit AI, dane z serwera, plan rolek, Drive (pobieranie, wysyłka), publikacja, zapis projektów, hosting. Każdy wiersz: standard, co działa teraz (✓ standard, ↺ zastępczo, ✗ brak, ✋ ręcznie) i powód. Dane z `/api/s/status`, licznika i logu terminala.
6. Terminal i Usługi na całą szerokość pod kartami Start. Naprawiony przycisk „Sprawdź połączenia” (po kliknięciu blokował się).
7. Uczciwie: bez klucza `ANTHROPIC_API_KEY` teksty pisze Llama 3.3 70B (zastępczo), słabsza w polskim niż Claude. Z kluczem Worker używa Claude (`claude-haiku-5-5` / `claude-sonnet-5-5`) i tabela pokaże „✓ standard”.

## Zmiany v0.26 (Start, terminal, mocniejszy tekst z AI, magnes w Wideo)

1. **„✨ Napisz tekst z AI” przebudowane** (`src/writer.js`). Przyczyna dwóch linijek: stary prompt miał kilka zdań instrukcji, zero zasad marki, zero wzoru i zero kontroli długości, a bez klucza Claude pisał Llama, która przy słabym prompcie kończy po 2 zdaniach. Teraz: krok 1 plan (kąt, 3 hooki z różnych formuł z 26, fakty wolno użyć, braki), krok 2 pełny skrypt ról HOOK→STAWKA→TREŚĆ→PUENTA→pętla z wzorem rytmu z gotowej rolki, krok 3 kontrola (zdania, słowa, karty, opis) i jedna automatyczna poprawka, potem czyszczenie wg zasad marki (długie myślniki, „naprawdę”, kropki na końcu, karty wielkimi literami, 3 hashtagi, „Źródło:” w opisie).
2. Zasady i wiedza pochodzą z Agent John (Drive) i skilla ig-reel: fakty tylko z danych tematu, brak liczby = `{{twoja liczba}}` (blokuje zatwierdzenie, dopóki jej nie wpiszesz), źródła tylko te zweryfikowane (np. perfekcjonizm T07).
3. Weryfikacja tekstu: **warianty hooka** (klik podmienia lektora i pierwszą kartę), pole **„Wskazówki dla AI”**, lista automatycznych poprawek, dodatkowe uwagi (zakazane słowa, antyteza, powitanie, karta >6 słów). Koszt szkicu: 2 do 3 zapytań, ok. 500 do 900 neuronów.
4. **Start** (nowa strona główna): trzy karty z krokami od zera do gotowego materiału. Rolka → weryfikacja tekstu; Karuzela → slajdy z pomysłu; Post → jeden slajd 4:5 z najmocniejszym faktem (`Ideas.makePost`). Kolory marki z boku (3 próbki), reszta w zakładce Marka (przeniesiona na koniec).
5. **Terminal** (`src/term.js`): każde zapytanie sieciowe aplikacji (fetch) i każdy zapis dostaje wiersz `TAG komunikat ✓ czas`. Mapa połączeń: Przeglądarka › Worker › AI (Llama, Claude, Whisper, FLUX, Licznik) › Dane (brand, ideas, ig, ref, rolki) › Wyjście (Drive, Metricool). Rozłączone elementy są opisane wprost (np. brak klucza Claude → piszę Llamą, brak skryptu Google → Drive tylko przez link). Przyciski: Sprawdź połączenia (podsumowanie „wynik: N ✓ · M ✗ · K !”), Test AI, Kopiuj, Wyczyść, filtr „tylko ✗ i !”. Log można wkleić jako podstawę testu.
6. **Wideo, magnes audio ↔ obraz**: poprawione 2 usterki. Dźwięk sparowany z wideo jedzie teraz razem z obrazem już w trakcie przeciągania (wcześniej dopiero po puszczeniu). Chwyt za sparowane audio przesuwa całą parę (wcześniej rozjeżdżało synchro). Przyciąganie do krawędzi sąsiednich klipów działa dla pary, cofnij (Ctrl+Z) przywraca obie części.
7. Testy: t48 (Start, terminal, Writer, karuzela, post, kolory), t49 (przeciąganie, magnes, zmiana ścieżki, cofnij), t43 do t47 zaktualizowane.

## Zmiany v0.25 (jeden tor: Pomysł → Tekst → Wideo → Publikacja, licznik AI)

1. Pasek kroków pod zakładkami: **1 Pomysł › 2 Tekst › 3 Wideo › 4 Publikacja**. Kroki się klikają, ✓ = zrobione. W krokach 3 i 4 widać „komplet”: Wideo, Miniatura, Opis, Hashtagi, Źródło.
2. „Nowa rolka” (menu ⋯, 📂 Rolki, Wideo) nie tworzy już pustego projektu: prowadzi do listy pomysłów. Pusty projekt tylko świadomie: „＋ Pusta rolka” w Pomysłach.
3. Lista Pomysłów łączy `rolki.json` (np. R005 Dwa rodzaje perfekcjonizmu) z `ideas.json`; pomysł z gotowym tekstem (np. R007) jest oznaczony „tekst gotowy”, reszta „bez tekstu”. Opublikowane (R001) znikają.
4. **Weryfikacja tekstu (krok 2)**: hook, lektor, karty `0:03  TEKST`, czas, źródło, opis, hashtagi, podgląd kart, uwagi (hook >9 słów, lektor nie zdąży, liczby bez źródła, powtórka tematu). „✨ Napisz tekst z AI” (bez zmyślania źródeł, braki w „AI prosi o sprawdzenie”), „📥 Z dokumentu Agent John”, „↻ Ułóż karty z mówionego”.
5. „✓ Zatwierdzam tekst: zbuduj rolkę”: numer i projekt (R005…), sceny z kart, lektor w Audio, opis ze źródłem, hashtagi i miniatura z hooka w Publikacji, przejście do Wideo. Ponowne zatwierdzenie zastępuje rolkę (z pytaniem). W Wideo „✎ Tekst rolki (krok 2)” wraca do tekstu.
6. **Licznik AI** na pasku (np. „AI 42%”): zużycie dziennego limitu 10 000 neuronów Workers AI (szacunek z Workera: FLUX, Whisper, Llama; tabela `ai_usage` w D1, endpoint `/api/s/usage`). Przy 90% i 100% jednorazowe okno z opcjami (poczekać do resetu 00:00 UTC, oszczędzać, Workers Paid). Cloudflare nie ma alertu dla darmowych neuronów, stąd własny licznik; dokładna liczba: panel Cloudflare → Workers AI.
7. Usunięte: stare okno „Nowa rolka” z listą tematów, „Asystent treści” (zastąpiony torem), „📥 Rolka z dokumentu” w Wideo (przeniesione do kroku 2).

## Zmiany v0.24 (Moje rolki: łatwe otwieranie wcześniejszych rolek)

1. Nowe okno **📂 Moje rolki** (przycisk w nagłówku przy nazwie projektu, **Ctrl+O**, menu ⋯, w Wideo przycisk „Otwórz wcześniejszą rolkę…” pod listą Rolka). Pokazuje WSZYSTKIE rolki ze WSZYSTKICH projektów zapisanych w przeglądarce: miniatura, numer i nazwa, czas, liczba warstw i dźwięków, znaczniki „otwarta”, „wyeksportowana”, „na Drive”, kiedy zmieniono. Jedno kliknięcie „Otwórz” przełącza projekt i rolkę i przechodzi do Wideo.
2. Wyszukiwanie po nazwie lub numerze (np. R003). Puste projekty bez rolek i grafik są ukryte (usuwa je „Porządkuj projekty”). Projekty tylko z grafikami też są na liście (otwierają się w Grafikach).
3. Miniatury powstają same (starsze rolki też): rysowane w tle z najbogatszej klatki, z klatką z wideo; zapisane w projekcie (`thumbs`), rysowane od nowa tylko po zmianie rolki.
4. W oknie: ➕ Nowa rolka, 📥 Import ZIP (także „projekt Studia.zip” z archiwum na Drive), 📁 Porządkuj projekty (dawna lista Projekty). Podpowiedź wyjaśnia, że projekty są zapisane w przeglądarce, w której powstały (inny profil, urządzenie lub tryb prywatny = inna lista).
5. Nagłówek dopasowany do węższych ekranów (do 1024 px): mniejsze odstępy, na ≤1200 px przycisk i logo bez podpisów, czas zapisu bez sekund.

## Zmiany v0.23 (głos: ton i charyzma, porządek w Wideo)

1. Nowa funkcja **Ton i charyzma głosu** (kolor różowy): obniżenie tonu (do −6 półtonów), ciepło, wyrazistość, blask, wyrównanie głośności, łagodzenie „s”, redukcja szumu. 5 gotowych stylów (Charyzmatyczny, Niski i mocny, Ciepły lektor, Wyraźny i energiczny, Tylko czyszczenie), odsłuch 8 s z obróbką i bez.
2. Działa na klipie głosu, na dźwięku zaznaczonego wideo (gadająca głowa, np. z HeyGen) oraz na głównym głosie osi. Oryginał zostaje w projekcie i wraca przyciskiem „Przywróć oryginał”. Zmieniony klip na osi ma różowy znacznik.
3. Dostęp z trzech miejsc: pasek nad osią (grupa GŁOS I DŹWIĘK), lewy panel (sekcja „Głos i napisy”), prawy panel klipu dźwięku.
4. Porządek w Wideo: pasek nad osią w grupach (GŁOS I DŹWIĘK, MONTAŻ), lewy panel w kolejności Rolka → Dodaj na oś czasu (Obraz i wideo / Tekst, grafika i sceny / Dźwięk) → Głos i napisy → Złóż rolkę → Warstwy.
5. E-mail kontaktowy w aplikacji i README: tylko kontakt@smialo.org.

## Zmiany v0.22 (usuwanie rolek, Marka, spontaniczne pomysły)

1. Błąd: po zaznaczeniu „nie pytaj więcej” w natywnym oknie przeglądarki confirm() zwracał na stałe false i nie dało się usunąć żadnej rolki. Wszystkie confirm() i prompt() zastąpiły własne okna (`askYes`, `askText` w `core.js`), których przeglądarka nie zablokuje.
2. Wideo i Grafiki: zamiast menu „⋯” są przyciski ✎ (nazwa) i ✕ (usuń). Usunięcie jest od razu, z przyciskiem „Cofnij” (10 s); cofnięcie ostatniej rolki usuwa automatycznie utworzoną pustą.
3. Marka: trzy kolory w jednej kompaktowej linii (ustawia się je raz na długo), mniejsza karta „Marka z automatu”; duży Brand Kit i przykładowy nagłówek wyszły z panelu: otwiera je mały przycisk „🎨 Brand kit”.
4. „💡 Pomysł” (pasek u góry, menu ⋯, okno Nowa rolka): spontaniczny pomysł w 1-2 zdaniach, zapis jako nowy wiersz (status „pomysł”) w arkuszu **Lista rolek** na Drive (kolumna „Hook roboczy” = cały pomysł). Okno pokazuje potwierdzenie z numerem wiersza i linkiem. Pomysł najpierw trafia do kolejki w przeglądarce (`css-quick-ideas`) i znika z niej po potwierdzeniu zapisu, więc nie ginie bez Drive lub przy awarii sieci; zaległe wysyłają się same.
5. Skrypt Drive w wersji 3 (`apps-script/Code.gs`, akcja `idea`, blokada LockService, wykrywanie duplikatów, ID arkusza wstawia aplikacja). Wymaga jednorazowej aktualizacji: ⚙ Ustawienia Drive → skopiuj kod → wklej → Wdróż → Zarządzaj wdrożeniami → ołówek → Nowa wersja → zaakceptuj uprawnienie do arkuszy. Starszy skrypt nadal obsługuje wysyłkę rolek.

## Zmiany v0.21

1. Pliki archiwum mają w nazwie numer i tytuł rolki (np. `R001-Efekt reflektora - rolka (final).mp4`), tak jak pliki już leżące w folderze R001.

## Zmiany v0.20 (numeracja rolek, porządek na Drive)

1. Każda rolka ma od początku stały numer: litera typu (R rolka, K karuzela, P post) + 3 cyfry, np. R001. Numer nadaje się raz i nigdy nie jest używany ponownie. Kolejny wolny numer to największy znany (rolki.json `numeracja` i `topics[].num`, projekty w przeglądarce, foldery na Drive) + 1.
2. Folder rolki na Drive nazywa się `R001-Efekt reflektora` (numer, myślnik, tytuł; bez numeru banku tematów T04). Leży w `Śmiało – Rolki / Materiały` w produkcji, po publikacji w `Opublikowane`. Wszystko jednej rolki jest w tym jednym folderze: rolka (final), podkład muzyczny, miniatura, opis i hashtagi, projekt Studia (ZIP); szkice w podfolderze Szkice.
3. Nowa rolka: lista pokazuje numery; temat bez numeru (format do ustalenia) wybierasz „jako rolka” lub „jako karuzela” i numer nadaje się od razu; pusta rolka ma wybór typu. Folder na Drive zakłada się od razu, gdy Drive jest połączony.
4. Publikacja, sekcja 8: Archiwizuj na Drive (ponowna archiwizacja nadpisuje pliki o tych samych nazwach, stare idą do kosza Drive), „Opublikowana: przenieś do Opublikowane” (przenosi cały folder).
5. Skrypt Drive w wersji 2 (`apps-script/Code.gs`): ścieżki, akcje `names` i `move`, nadpisywanie opisu. Studio odmawia pracy ze starszym skryptem (zakładałby foldery o złych nazwach): wklej nowy kod z ⚙ Drive i zrób Wdróż → Zarządzaj wdrożeniami → ołówek → Nowa wersja.
6. Rejestr pomysłów to arkusz „Lista rolek” na Drive (numer, typ, tytuł, status, kategoria, autorzy badań, źródło, hook, temat z banku, data, folder). Studio go nie edytuje: status i datę wpisuje Agent John. W `rolki.json` temat R1 przemianowany na T27.

## Zmiany v0.19 (lista tematów, pusta rolka, status projektów)

1. Okno "Nowa rolka" (⋯ → Nowa rolka, przycisk w Wideo, Projekty, po archiwizacji): lista tematów T01–T26 z banku (public/rolki.json → topics, pole prio 1/2/3) albo "Pusta rolka" z własną nazwą. Wybrany temat ustawia nazwę "Tnn Tytuł" i planId (folder na Drive "Tnn Tytuł")
2. Pusty bieżący projekt jest używany ponownie (nie powstaje kolejny). Temat, który ma już projekt, ma przycisk "Otwórz projekt"
3. ⋯ → Projekty: status każdego projektu (pusty / temat bez materiałów / zawartość: grafiki, rolki, pliki, nagrania, rolka, miniatura, opis), znacznik archiwum na Drive, przycisk "Usuń puste" (pomija bieżący projekt i projekty z tematem)
4. Usunięto okno z domyślną nazwą "Nowa rolka <data>", które tworzyło projekty bez identyfikacji

## Zmiany v0.18 (zamykanie projektu)

1. W pasku Wideo przycisk "✕ Zamknij i nowa rolka": zapisuje bieżący projekt i otwiera pusty (stary zostaje w ⋯ → Projekty…)

## Zmiany v0.17 (archiwum rolki na Drive, folder główny Rolki do publikacji)

1. Sekcja 8 w Publikacji i pozycja w menu ⋯: "Archiwizuj na Drive" zapisuje w podfolderze "numer nazwa" (np. T04 Efekt reflektora) projekt Studia (ZIP ze wszystkimi materiałami), gotową rolkę, miniaturę i opis. Powrót: pobierz ZIP i ⋯ → Import projektu
2. Skrypt Apps Script (nowa wersja kodu, trzeba wkleić i wdrożyć nową wersję) umie podfoldery (pole sub) i pisze do istniejącego folderu głównego (ROOT_ID w drive.js) zamiast do nowego "Gotowe rolki"
3. Przycisk "➕ Nowa rolka" tworzy nowy projekt (stary zostaje zapisany w przeglądarce)

## Zmiany v0.16 (czytelniejsze opisy wysyłki na Drive i polecenia dla agenta)

1. Okno (⚙ Drive) zaczyna się od "Po co to jest" i podaje alternatywę bez skryptu (ręczne przeciągnięcie mp4 na Drive)
2. Nagłówek kodu skryptu Apps Script mówi, do czego służy i co zrobić
3. Krok 2 w Publikacji wyjaśnia, że polecenie to zwykłe zdanie do czatu z agentem (wystarczy napisać: publikuj)

## Zmiany v0.15 (Publikacja: 3 kroki do Metricool, Instagram i Facebook)

1. Sekcja 7 w trybie Metricool ma 3 numerowane kroki: wyślij na Drive, skopiuj polecenie, agent ustawia publikację
2. Polecenie dla agenta uwzględnia zaznaczone sieci (np. Instagram i Facebook) i mówi, że publikacja idzie przez Metricool
3. Przycisk wysyłki na Drive podaje wprost, dlaczego jest wyszarzony (brak eksportu, zatwierdzeń lub sieci)
4. Sieci z planu (rolki.json) wpisują się ponownie, gdy agent zmieni listę sieci rolki

## Zmiany v0.14 (Publikacja w sekcjach, opis i miniatura automatycznie, Audio przed Wideo)

1. **Kolejność zakładek**: Audio stoi przed Wideo (Marka, Pomysły, Grafiki, Audio, Wideo, Publikacja). Skróty Ctrl+1 do 6 idą za kolejnością.
2. **Publikacja w 7 numerowanych sekcjach**: 1 Materiał, 2 Miniatura z hookiem, 3 Opis i hashtagi, 4 Termin (lewa kolumna), 5 Sieci i kontrola, 6 Zatwierdzenie, 7 Publikacja (prawa kolumna), pod spodem Historia i Kalendarz.
3. **Tryb publikacji**: Automatyczna (zalecana: „☁ Wyślij pakiet do agenta” wysyła na Drive plik, miniaturę i opis, potem agent ustawia publikację w Metricool na polecenie) albo Ręczna (FINAL PUBLISH: pakiet ZIP i strony wgrywania). Oba tryby wymagają kompletu zatwierdzeń.
4. **Opis, hashtagi i tekst miniatury wpisują się same**: Studio czyta `public/rolki.json` (plan agenta: opis ze źródłami, hashtagi, sieci, tekst miniatury; pole `active` = rolka czekająca na publikację). Wpisuje tylko puste pola, nic nie nadpisuje. Wybór innej rolki z planu pyta o zastąpienie. Kontrola ostrzega, gdy w opisie brakuje linii „Źródło:”.
5. **Miniatura z hookiem** (`src/cover.js`): rysowana w kodzie, bez AI, 1080×1920: ciemne tło marki, stożek reflektora, siatka sześciokątów, nazwa zjawiska w fioletowej pigułce, hook w 3 liniach (środkowa linia z gradientem pomarańcz → żółć), podpis, logo lewy dół, @trenuj.smialo prawy dół. Treść w pasie bezpiecznym siatki profilu (3:4). Opcja „Z klatki rolki” używa klatki wyeksportowanego filmu jako tła. Powstaje sama, gdy jest tekst z planu, a miniatury brak. Trafia do pakietu ZIP i na Drive.
6. Test: Chrome headless (budowa, zakładki, Publikacja z planem, miniatura, eksport do Drive z atrapą).

## Zmiany v0.13 (Biblioteka marki, Szkic na Drive z odtwarzaczem)

1. **🏷 Złóż wg marki** (panel Wideo, sekcja „Marka”): jeden przycisk dokłada zakończenie, podkład i dzwonek z biblioteki marki i wyrównuje poziomy. Zakończenie startuje po ostatnim klipie wideo lub głosie, podkład idzie pod cały film (zapętlony, fade-in 1 s, fade-out 1,5 s, ducking wyłączony, stały poziom: ok. 17 LU pod głosem, czyli ok. 14% amplitudy), dzwonek startuje razem z zakończeniem. Głos nie jest ruszany. Ponowne złożenie zastępuje poprzednie (elementy mają znacznik `brand`).
2. **Biblioteka marki** = `public/marka-biblioteka.json` (zakończenia, podkłady, dzwonki z domyślnym wyborem ★) + pliki na Drive w folderze udostępnionym linkiem. Pliki pobiera Worker (`api/s/drive/get`), pobrane raz zostają w bibliotece projektu. Manifest aktualizuje agent (zmiana jednego małego pliku, bez zmiany kodu).
3. **Szkic na Drive**: „☁ Eksportuj na Drive” działa też dla jakości „Szkic” (540×960, 15 fps, 2 Mb/s). Plik ma w nazwie `_SZKIC`, nie zapisuje `_opis.txt` i nie nadpisuje rekordu publikacji. Po eksporcie szkicu okno wyników ma odtwarzacz, więc rolkę (z zakończeniem, podkładem i lektorem) obejrzysz przed pełnym eksportem i wysyłką. Szkic nadal nie trafia do Publikacji.
4. **Zakładka 🏷 Marka w oknie importu** (wideo: zakończenia, dźwięk: podkłady i dzwonki) i okno „Złóż wg marki” pokazują karty: nazwę, opis, projekt źródłowy, podgląd (miniatura i odtwarzacz wideo, odsłuch dźwięku) prosto z Drive, bez wgrywania. Plik trafia do biblioteki projektu po „Użyj”, z opisem (`desc`) i źródłem (`origin`).
5. **Biblioteka projektu** (zakładka 🗂): pełne nazwy, miniatury wideo, ▶ odsłuch przy dźwięku, opis, typ, czas, rozmiar i nazwa projektu przy każdym elemencie.
6. Długość: rolka kończy się na pełnej sekundzie po zakończeniu (np. treść 10 s + zakończenie 2,43 s = 13 s), ostatnia klatka zakończenia trzyma się do końca, podkład sięga do końca.
7. Test (Chrome headless, atrapa Workera i Drive): składanie, ponowne składanie (zamiana, bez duplikatów), poziomy (głos −18 LUFS, podkład −35, dzwonek −24), klatki zakończenia, eksport Szkicu 540×960 H.264 + AAC z odtwarzaczem i nazwą `_SZKIC`. Niesprawdzone: prawdziwy upload na Drive (Apps Script), odsłuch na urządzeniu.

## Zmiany v0.12 (AAC w Firefoxie, eksport na Drive)

1. **Koder AAC w WASM** (`src/aacshim.js` + `public/aac-worker.js`): przeglądarka bez własnego AAC (Firefox) nie zapisuje już Opus w MP4, tylko AAC-LC, który przyjmują Instagram, TikTok i YouTube. Plik workera to niezmieniony koder z paczki `@mediabunny/aac-encoder` (MPL-2.0, libavcodec/FFmpeg LGPL; patrz `public/aac-NOTICE.txt`), ok. 0,9 MB, ładowany tylko gdy natywnego AAC brak. Opóźnienie kodera (1024 próbki) jest kompensowane: sygnały dźwięku i błyski obrazu zgodne co do ok. 1 ms. Test: Chrome z wymuszonym brakiem AAC (`window.__forceAacWasm = true`).
2. **☁ Eksportuj na Drive** (okno eksportu) i **☁ Wyślij na Drive** (Publikacja, dla już wyeksportowanej rolki): plik trafia do folderu „Gotowe rolki” na Twoim Google Drive, razem z plikiem `…_opis.txt` (koncepcja, hook, tytuł, opis, hashtagi, termin), jeśli są wpisane. Biblioteka projektu to IndexedDB w przeglądarce, więc czat agenta jej nie widzi; Drive widzi.
3. **Jak to działa**: przeglądarka → Worker → skrypt Google (Apps Script) na Twoim koncie → sesja wznawialnego uploadu Drive. Plik idzie kawałkami po 8 MB przez Workera (bez problemów CORS), z ponawianiem po błędzie sieci i wznawianiem od miejsca, które Drive już ma. Skrypt: `apps-script/Code.gs` (hasło generuje aplikacja i wstawia do kodu).
4. **⚙ Ustawienia Drive** (jednorazowo, ok. 3 min): okno pokazuje kod skryptu z przyciskiem „Kopiuj”, kroki wdrożenia (script.google.com → Nowy projekt → wklej → Wdróż → Aplikacja internetowa → Wykonaj jako: Ja, Dostęp: Wszyscy → autoryzuj) i pole na adres `…/exec`. „Zapisz i sprawdź” robi test połączenia; folder „Gotowe rolki” powstaje sam. Zmiana nazwy lub ID folderu: stałe `FOLDER_NAME` / `FOLDER_ID` na górze skryptu.
5. (Od v0.13 Szkic można wysłać na Drive, patrz „Zmiany v0.13”.) Test na prawdziwym Google niewykonany (sprawdzono z atrapą skryptu i sesji uploadu oraz kod Workera: obce adresy odrzucane).

## Zmiany v0.11 (parowanie dźwięku, „zastosuj do wszystkich”, odświeżanie podglądu, eksport do biblioteki)

1. **Fragmenty po usunięciu ciszy zostają sparowane z wideo**: dźwięk powiązany z wideo po cięciu dalej podąża za obrazem (położenie i tempo wynikają z warstwy wideo), więc zmiana tempa i przesunięcie wideo działają na wszystkie fragmenty. Fragment zna swój zakres w pliku; przycięcie wideo ucina fragmenty poza zakresem (po wydłużeniu wracają). Przycięcie fragmentu ręcznie jest zapamiętywane, cięcie (S) dzieli zakres.
2. **Parowanie i odparowanie**: w panelu klipu dźwięku „🔓 Odparuj od wideo” / „Odparuj wszystkie (N)” oraz „🔗 Sparuj z wideo” / „Sparuj wszystkie (N)” (dla dźwięku z tego samego pliku co wideo na osi). Odparowany klip ma własne tempo: suwak ⏩ działa też dla klipów dźwięku.
3. **⇉ Zastosuj do wszystkich**: tempo (przycisk „⇉ wszystkie” przy suwaku na pasku osi i w panelu wideo), głośność i wyciszenie wideo, cały wygląd wideo / głowy (kształt, rozmiar, miejsce, kadr, ramka, poświata, przejścia), animacje wejścia i wyjścia, głośność i fade klipów dźwięku, a w oknie „Usuń ciszę” opcja dla wszystkich klipów ścieżki (każdy z własnym progiem). Kopiowanie dotyczy klipów tego samego typu i ścieżki; cofnij: Ctrl+Z.
4. **⟳ Odśwież podgląd** (obok ⏹): odtwarza elementy wideo, dekoduje dźwięk od nowa i rysuje klatkę, gdy obraz zamarł albo dźwięk nie gra.
5. **📚 Eksportuj do biblioteki** (okno eksportu): gotowy plik trafia do biblioteki projektu i do Publikacji bez pobierania na urządzenie (pobierzesz go potem z Publikacji). Automatyczne publikowanie na Instagramie wymaga adaptera Metricool (plan).

## Zmiany v0.10 (synchronizacja eksportu, usuwanie ciszy)

1. **Eksport trzyma rzeczywisty czas klatek**: DTS liczony jest z numerów klatek wyświetlania, a nie z kolejności wyjścia kodera. Gdy koder pominie klatki (w teście symulującym brak co 3. klatki obraz miał 6 s przy 9 s dźwięku), czas obrazu już się nie ściska, a pominięta klatka po prostu trwa dłużej. Test: 30/15 kl./s, tempo 1× i 1,5×, źródło ze zmienną liczbą klatek i klatkami B: błyski obrazu i sygnały dźwięku zgodne co do kilku ms.
2. **Okno „Eksport zakończony”**: wiersze „Klatki obrazu (np. 90 z 90)” i „Czas obrazu / dźwięku”, z ostrzeżeniem ⚠ przy różnicy powyżej 0,15 s.
3. **🔇 Usuń ciszę** (pasek osi czasu i panel klipu dźwięku): klip dzieli się na fragmenty z mową, a przerwy znikają. Nic się nie przesuwa: w miejscu ciszy zostaje luka, obraz i inne klipy stoją na swoich miejscach. Próg ciszy dobiera się automatycznie (tło vs. mowa), a można go zmienić; ustawiane są też minimalna długość przerwy i margines przy mowie. Opcja „Zamknij luki” przysuwa fragmenty jednego klipu do siebie (nie dla dźwięku powiązanego z wideo, który po cięciu zostaje odłączony od warstwy). Cofanie: Ctrl+Z.
4. Tempo (⏩ na pasku osi czasu) działa na zaznaczone wideo i jego dźwięk razem (0,5–2×); przy tempie 1× nic się nie zmienia.

## Zmiany v0.09 (eksport: Baseline, HEVC, szkic, baner nowej wersji)

1. **Kodowanie H.264 Baseline** (bez klatek B): kolejność klatek nie może się już rozjechać, więc błąd „Timestamps must be monotonically increasing” nie ma jak wystąpić. Składanie pliku nadal liczy DTS i PTS niezależnie od kodera (zabezpieczenie na Safari / inne kodery), a dźwięk trafia do bufora i jest składany z gwarancją niemalejących czasów. Przy błędzie komunikat zawiera dane diagnostyczne (kodek, kolejność klatek).
2. **HEVC (iPhone) w szybkim dekodowaniu**: pliki H.265 (`hvc1`/`hev1`, także 10-bit) są dekodowane po kolei przez WebCodecs, jeśli dekoder przeglądarki je obsługuje. Wcześniej szły wolną metodą z przewijaniem (4K HEVC: ok. 1 s na klatkę). Po eksporcie okno pokazuje, które wideo szło szybko, a które wolno, z powodem.
3. **Szkic ok. 30%** w oknie eksportu: 540×960, 15 kl./s, 2 Mb/s, ok. 3× szybciej niż pełna wersja przy tym samym materiale i bez zmiany czasu i dźwięku. Plik tylko się pobiera i nie trafia do Publikacji. Dodatkowo „Średnia” (720×1280).
4. **Baner „nowa wersja”**: aplikacja co 5 minut i po powrocie do karty czyta `version.json`; jeśli na serwerze jest nowsza wersja, pokazuje zielony pasek „Odśwież teraz” (projekt zapisuje się sam). Wersja jest też w komunikatach błędów.

## Zmiany v0.08 (eksport MP4: błąd DTS i szybkość)

1. **Naprawa błędu „Timestamps must be monotonically increasing (DTS went from … to …)”**: sprzętowy koder H.264 zwraca klatki B w kolejności dekodowania. Eksport buforuje je, wylicza opóźnienie i zapisuje osobno DTS (rosnący) i PTS (przesunięcie kompozycji), a dźwięk dostaje tyle samo ciszy na starcie (synchronizacja A/V bez zmian). Test syntetyczny z przestawionymi klatkami: plik poprawny (DTS ściśle rosnące, PTS unikalne, ffmpeg dekoduje bez błędów).
2. **Szybkie dekodowanie wideo** (`src/fastvid.js`): zamiast przewijania każdego `<video>` do każdej klatki (dekodowanie od klatki kluczowej, ~15 s na 6 s materiału z dwiema warstwami) eksport dekoduje pliki MP4/MOV po kolei przez WebCodecs, z obsługą klatek B, listy edycji i obrotu iPhone'a. Każda warstwa przechodzi na przewijanie osobno, gdy kodek lub plik jest nieobsługiwany. Wynik: ok. 3× szybciej (5 s zamiast 16 s w teście), obraz zgodny z metodą starą (różnica ≈ szum kodera). Okno eksportu ma przełącznik „Szybkie dekodowanie” (wyłączenie = stara metoda).
3. **Rozdzielczość**: domyślnie 1080×1920 (standard Instagram); opcja „720×1280 (szybka próba)” skraca eksport ok. 2×. Podczas eksportu podgląd nie renderuje się przy każdym `seeked`.
4. **💾 Zapisz projekt** na pasku osi czasu: pobiera ZIP z konfiguracją i zasobami (to samo co „Eksport projektu” w menu ⋯; wczytanie: „Import projektu”). Postęp eksportu pokazuje klatki/s, a czas w minutach przy dłuższych operacjach.

## Zmiany v0.07 (kadr głowy i widoczny suwak tempa)

1. **Suwak tempa na pasku osi czasu** („⏩ Tempo” obok „Wyrównaj poziomy”): zawsze w widoku, aktywny po zaznaczeniu wideo, gadającej głowy albo ich dźwięku. Wcześniej leżał na dole długich paneli i na laptopie (1366×768) wypadał poza ekran. W panelu po prawej sekcja „Tempo i dźwięk” jest teraz pierwsza.
2. **Oddalanie kadru głowy**: suwak „Kadr” 0,35–3× (wcześniej tylko 1–3×), przyciski „⤢ Cały obraz” (całe wideo w kształcie), 0,75×, 1×, 1,5×. Puste miejsca w kole wypełnia rozmyty, przyciemniony obraz z tego samego wideo (podgląd = eksport, bez `ctx.filter`). Domyślny schemat „Koło u dołu” startuje z 0,8× (twarz plus otoczenie). Tło z rozmytego obrazu dotyczy ścieżki Głowa.
3. Pływający panel nad podglądem: kolejność Kształt, Rozmiar, Kadr, Miękkie krawędzie, Przejście, potem Ścieżka i Schemat miejsca (krótszy, mniej przewijania).

## Zmiany v0.06 (dźwięk i tempo)

1. **Dodawanie muzyki i efektów**: przy każdej ścieżce na osi czasu jest przycisk ＋, puste paski mają podpowiedź, a **dwuklik** w pusty pasek dodaje klip w tym miejscu (dźwięk: okno wyboru źródła, reszta: menu). W lewym panelu są osobne przyciski „🎙 Głos", „🎵 Muzyka", „🔔 Efekt". Muzyka może pochodzić z Audio Studio, biblioteki, Drive, linku lub pliku.
2. **🔊 Wyrównaj poziomy** (pasek nad osią): mierzy głośność (LUFS) użytej części każdego klipu i ustawia wzmocnienie: głos −18 LUFS (każdy klip jednakowo, także dźwięk z wideo), muzyka 11 LU pod głosem (17 LU bez ducking), efekty 6 LU pod głosem. Eksport i tak normalizuje całość do celu z ustawień rolki.
3. **Tempo wideo i mowy**: suwak 0,5–2× (+ szybkie 0,8 / 1 / 1,15 / 1,25 / 1,5 / 2×) na pasku osi czasu i w panelu po prawej. Klip skraca się lub wydłuża, żeby pokazać ten sam fragment pliku; dźwięk jest rozciągany algorytmem WSOLA bez zmiany wysokości głosu (nieniszcząco, w miksie podglądu i eksportu). Wcześniej zmiana prędkości wyciszała dźwięk.

## Zmiany v0.05 (wideo)

1. **Kolejność warstw wg ścieżki**: Tło < animowane tło < wideo w tle < Wideo < Głowa < obrazy / teksty / grafiki. Nowa gadająca głowa zawsze ląduje nad zwykłym wideo (wcześniej trafiała pod pełnoekranowe wideo i klik zaznaczał wideo). Starsze rolki naprawiają się przy otwarciu.
2. **Przeciąganie klipu między ścieżkami** (Wideo ⇄ Tło ⇄ Głowa; obraz ⇄ grafika; dźwięk głos / muzyka / efekty). Ścieżka docelowa podświetla się na zielono, niedozwolona na czerwono. To samo: przełącznik „Ścieżka” w panelu wideo. Wideo na ścieżce Tło nie reaguje na klik w podglądzie (zaznaczasz je na osi czasu).
3. **Transport nad osią czasu**: ⏮ ▶ Odtwarzaj, ⏸ Pauza, ⏹ Stop, czas, pętla. **Spacja** = odtwarzaj / pauza wszędzie poza polami tekstowymi i liczbowymi (także po kliknięciu w podgląd, suwak, pole wyboru, przycisk).
4. **Rozróżnienie warstw**: osobna ścieżka „Głowa” (różowa), tło w paski, ikony ścieżek, opisowe nazwy efektów (np. „Tło: płynący gradient”) i panel „Warstwy” w lewej kolumnie.
5. **Schemat miejsca gadającej głowy**: „📌 Zapamiętaj to miejsce” zapisuje miejsce, kształt, rozmiar, ramkę, poświatę i przejścia; domyślny schemat stosuje się do każdej nowej głowy. Okno „Schematy…”: zastosuj, ustaw domyślny, usuń. Zapis w przeglądarce (wspólny dla wszystkich projektów).
6. **Przycinanie i cięcie wideo**: lewa krawędź nie cofa się przed początek pliku, prawa nie wychodzi poza długość pliku; druga połowa po cięciu i duplikat dostają własny obraz i powiązany dźwięk; duplikat leży tuż nad oryginałem.

## Co działa naprawdę (przetestowane w Chrome)

1. Wszystkie zakładki bez błędów w konsoli, autozapis, historia, eksport i import projektu (ZIP z zasobami).
2. Eksport MP4 1080×1920 30 fps (ffprobe: h264 + audio), miks rolki dokładnie na celu LUFS.
3. Obróbka głosu, raport jakości, nagrywanie z mikrofonu, pakiet do wgrania (wideo, opisy per sieć, metadane, CZYTAJ.txt), plik kalendarza ICS.

## Wymaga konfiguracji (sekrety Workera lub kont)

1. `ANTHROPIC_API_KEY`: lepsze teksty i analiza obrazów (bez niego działa Llama).
2. Automatyczna publikacja (Metricool, Meta Graph API, YouTube Data API, TikTok Content Posting API) oraz R2 na publiczne adresy plików: **jeszcze nie podłączone**, w v0.01 publikacja = walidacja + pakiet + otwarcie stron wgrywania. Nic nie jest wysyłane bez Twojego zatwierdzenia w serwisie.

## Ograniczenia v0.02 (uczciwie)

1. Rolki tylko 9:16. Wideo HEVC/H.265 (domyślny format iPhone'a) Chrome zwykle nie odczyta (widać wtedy tylko ramkę, a dźwięk gra): aplikacja pokazuje komunikat; nagrywaj w trybie „Najbardziej zgodny” (H.264).
2. Obrazy AI: FLUX generuje 1024×1024, aplikacja kadruje do formatu; brak zachowania tożsamości osoby.
3. AAC: Chrome na Windows i macOS oraz Safari 26+ mają własny; w pozostałych (Firefox, Linux) działa wbudowany koder WASM (v0.12). Opus w MP4 zostaje tylko tam, gdzie nie ma WebAssembly.
4. Zmiana tempa/tonu bez Rubber Band (licencja GPL); własny WSOLA, jakość dobra dla mowy, słabsza dla muzyki przy skrajnych wartościach.
5. Brak analizy PDF, brak synchronizacji projektów między urządzeniami.
6. Szkło (rozmycie) używa `ctx.filter`: w Safari zastępuje je półprzezroczysta warstwa; w eksporcie MP4 rozmycie spowalnia kodowanie.
7. Rozpoznawanie rodzajów slajdów w wgranym materiale jest heurystyczne; automat zadziałał na jednej karuzeli wzorcowej, różnicowanie pomysłów zależy od danych w `ideas.json`.
8. Test produkcyjny przeglądarką Chrome na prawdziwym koncie niewykonany (sprawdzono lokalnie z atrapą Workera i przez pobranie wdrożonego pliku).
9. Lista folderu Drive czyta publiczny widok `embeddedfolderview` (HTML): jeśli Google zmieni układ strony, lista może przestać działać; wtedy zostaje import z linku do pojedynczego pliku. Nie sprawdzono na żywym Drive.

## Plan

1. v0.13: adapter Metricool (planowanie wpisów na Instagramie z pliku z Drive) + R2 (chmura projektów, publiczne adresy mediów); nagrywanie gadającej głowy kamerą w aplikacji.
2. v0.14: bezpośrednie API (YouTube, Meta, TikTok), format 4:5 w wideo.
3. v1.0 po zatwierdzeniu; od tej wersji kopie w `backup/`.
