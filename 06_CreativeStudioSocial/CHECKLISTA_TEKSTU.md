# Checklista tekstu rolki (przed pokazaniem Michałowi)

Bez przejścia wszystkich punktów (A-G, 24) tekst nie wychodzi. Każde „nie” = poprawka, nie tłumaczenie.

## A. Zrozumiałość
1. Czy każde zdanie zrozumie osoba, która nie zna psychologii? Czy dałoby się je powiedzieć koledze na głos?
2. Czy jest język statystyki („związek słaby / średni”, „korelacja”, „efekt”, „istotny”, „metaanaliza”)? Zamień na: „wypalali się częściej / tak samo często / rzadziej niż inni”.
3. Czy każde pojęcie ma objaśnienie w tym samym zdaniu (wypalenie, perfekcjonizm itd.)?
4. Czy jest kalka z angielskiego? („przestanie dbania” z „stop caring” → „przestaje ci zależeć”). Zdanie, które brzmi jak tłumaczenie, przepisz po polsku.

## B. Badanie wyjaśnione
5. W 2-3 zdaniach, w tej kolejności: kto badany (ile osób, skąd), co porównano, co wyszło.
6. Liczba badań i osób: albo wymieniasz, albo mówisz „aż 43 badania i niemal 10 tysięcy osób”; pełne źródło w opisie.
7. Wynik zawsze z punktem odniesienia („częściej niż inni”), nigdy goły przymiotnik („słaby”, „średni”).

## C. Prawda
8. Każde zdanie ma pokrycie w danych ze źródła (abstrakt, komunikat, pełny tekst). Zdanie spoza źródła („ryzyko rośnie ze zmęczeniem”, mechanizmy, przyczyny) wyrzucić.
9. Wyjaśnienie i rada autora badania są oznaczone jako autora („Autor badania tłumaczy”, „Jego rada”), nie jako wynik liczb.
10. Zależność, nie przyczyna: „wiązało się”, „częściej”, nigdy „powoduje”. Zastrzeżenie w opisie.

## D. Zaciekawienie
11. Hook dotyczy widza, ma konkret (liczba lub scena), front w pierwszych 3 słowach, do ok. 3 s. Wynik 75+ w 5 testach.
12. Odpowiedź nie pada od razu: pytanie albo obietnica, potem ok. 8 s wyjaśnienia, potem odpowiedź (najlepiej z zwrotem: „dobra / zła wiadomość”).
13. Bez antytezy „nie X, tylko Y”, bez „naprawdę”, bez powitania.

## E. Zakończenie
14. Puenta spełnia obietnicę hooka.
15. Prośba jest wykonalna w 5 sekund bez narzędzi (wyślij komuś, zapisz). Zakaz: „sprawdź, która twoja cecha…”, jeśli nie podajesz jak.
16. Pętla: ostatnia linia powtarza słowo z hooka.

## F. Test końcowy
17. Przeczytaj każdą linię jako ktoś, kto nie zna tematu: po każdej wiem „o co chodzi i po co mi to”? Jeśli nie, popraw linię.
18. Czas 15-45 s (2,5 słowa/s), minimum 7 linii mówionych, karty do 6 słów (aplikacja skraca dłuższe sama, nie blokuje), 3 hashtagi, źródło w opisie (min. 3 przy kilku badaniach).

## G. Dowód zdanie po zdaniu (twarda bramka, v0.34)
To jest kilka linijek, więc każde słowo ma pokrycie. Bez przejścia G tekst nie wychodzi, nawet jeśli A-F są zielone.
19. Każde zdanie z liczbą, skutkiem, ryzykiem lub twierdzeniem o ludziach ma w danych dosłowny fragment (fakt, punkt, abstrakt), z którego wynika. Brak fragmentu = zdanie wypada albo jest przepisane z faktów. Nie ma wyjątku dla „brzmi prawdopodobnie”.
20. Skutek („kosztuje cię X lat życia”, „traci się Y”) i stawka są dowolnie mocne tylko tak, jak mocne jest źródło. Stawkę bierzemy z danych, nie dokładamy jej, żeby hook dostał punkty. Hook wygrywa tylko z dowodem.
21. Liczba w tekście = ta sama liczba w danych (nie z numeru DOI, PMID ani roku). Dotyczy też „10 lat”, „2 razy”, „trzy badania”, „połowa”. Nic nie jest pomijane z założenia, że „małe liczby nic nie znaczą”.
22. Źródła w opisie: co najmniej 3 prace, skrótem po przecinku („Autor Rok (DOI/PMID)”), tylko te, które naprawdę sprawdziliśmy. Jedna meta-analiza liczy się za jedno źródło, choć zawiera dziesiątki badań. Źródło dopisuje kod, nie model.
23. Ostrzeżenia dla autora mówią, które zdanie, co z nim zrobić i którym przyciskiem. Nigdy surowa prośba modelu („sprawdź liczbę badań”). Pomysły na ujęcia do nagrania to osobna lista, nie ostrzeżenie.
24. Żadne dwie linie nie mówią tego samego (druga linia nie powtarza hooka innymi słowami). Karty to etykiety do 3 słów albo konkretne zdanie, nie powtórka lektora.

## Wbudowane w aplikację (v0.34)
- Punkty 19 i 21: `Writer.numCheck` (liczby ze zbioru faktów i abstraktów, bez DOI/PMID, bez wyjątków) oraz `Writer.verify` (AI wskazuje numery fragmentów, kod podstawia dosłowny tekst, drugie, niezależne wywołanie ocenia, czy zdanie z nich wynika). `Writer.audit` przepisuje zdania bez dowodu z faktów i usuwa te, których nie da się uratować; błędy liczb usuwa zawsze.
- Punkt 20: hook przechodzi `vet` (dowód) przed wyborem; hook z „STAT” albo liczbą spoza danych dostaje 0; tryb dowodowy generuje 6 kandydatów tylko z faktów.
- Punkt 22: `p.short`, `srcOf`, `capFix` składają „Źródła: Autor Rok (DOI), …”; ostrzeżenie, gdy w tekście są liczby, a zaznaczone są mniej niż 3 prace.
- Punkt 23: ostrzeżenia mają zdanie i działanie; przyciski „✓ Sprawdź zdania w badaniach” i „🛠 Popraw zdania bez dowodu”; panel „Dowody” pokazuje fragment przy każdej linii.
- Awaria AI: tekst oznaczony jako niesprawdzony, a kod usuwa mimo to wszystko, co ma liczbę spoza danych.

## Wbudowane w aplikację (v0.32)
- Pisarz AI: reguły 9-12 w `SYS` (jasność, wyjaśnienie badania, wykonalna prośba, nic spoza danych).
- Ostrzeżenia w `Writer.check()`: język statystyki, kalka „przestanie dbania”, prośba „sprawdź, która…”.
- Dane tematu R005 (`EVID.T07`) przepisane po ludzku, z oznaczeniem, co jest radą autora.

## Wbudowane w aplikację (v0.33)
- Punkt 8 (prawda): tekst dostaje abstrakty badań z Europe PMC (recenzowane, metaanalizy i przeglądy najpierw), reguła 13 w `SYS`; źródło i poziom dowodów liczy kod z metadanych pracy, nie model.
- Kontrola liczb (`Writer.numCheck`): liczba w tekście spoza danych i abstraktów trafia do „AI prosi o sprawdzenie”.
- Punkt 11 (hook): kod ocenia hooki w 5 testach, poprawia je (AI z informacją, czego brakuje, oraz naprawa „co wypala” → „co cię wypala”) i wybiera najwyższy; cel 100/100. Wynik to test z ig-reel, nie gwarancja zasięgu.
- Tekst alternatywny: inny kąt i hook na tych samych badaniach, „Przepisz do głównego pola”, „Generuj w inny sposób”; ta sama checklista obowiązuje obie wersje (`Writer.check`).

## Co było nie tak w pierwszej wersji R005 (dziennik błędów)
1. „Zebrano 43 badania” padało bez wyjaśnienia, co zebrano i po co.
2. „Słaby związek albo żaden”: język statystyki, nic z tego nie wynika dla widza.
3. „Przestanie dbania”: kalka z angielskiego.
4. Badania nie zostały wyjaśnione (kto, co porównano).
5. Brak zaciekawienia: hook bez pytania, odpowiedź na dłuższą metę płaska.
6. „Sprawdź, która twoja cecha wypala”: prośba niewykonalna (skąd widz ma to wiedzieć?).
7. Dopisana fraza „ryzyko rośnie wraz ze zmęczeniem” nie pochodziła ze źródła (zasada 8).

## Dziennik błędów v0.33 (2 grudnia)
8. „Kosztuje cię 10 lat życia”: wymyślone przez model (Llama), nie ma tego w repozytorium ani w żadnym abstrakcie. Przeszło, bo: (a) stara kontrola liczb pomijała liczby przed „lat” i liczby poniżej 10; (b) pula liczb powstawała z całego JSON-a, więc „10” wzięło się z numeru DOI „10.1177/…”; (c) ocena hooka dawała punkty za cyfry i słowa o stawce (hook miał 100/100), a prompt tego żądał. Naprawa: punkty 19-21 i kod z v0.34.
9. Ostrzeżenia „AI prosi o sprawdzenie: nagrać scenę z trenerem” to były surowe notatki modelu, nie ostrzeżenia dla autora. Naprawa: punkt 23.
10. W opisie stało jedno źródło, choć tekst powoływał się na dziesiątki badań. Naprawa: punkt 22.

## Dziennik błędów v0.34 (2 grudnia, wieczór)
11. Druga linia powtarzała hook innymi słowami („43 badania sprawdziły, co cię wypala” i „43 badania sprawdziły, co powoduje wypalenie u 9838 osób”). Naprawa: punkt 24 i `Writer.dupOf`.
12. Cztery prawie identyczne ostrzeżenia („Zdanie bez pewnego dowodu…”) zamiast jednego z krokami. Naprawa: punkt 23.
13. Linia „To pozwala uniknąć wypalenia i żyć pełniej” (skutek spoza źródeł) i linia z „perfekcjonizm to nie tylko wysokie wymagania” nie miały pokrycia w badaniach. Zasada: skutku i rady nie dopisujemy; rada autora badania jest oznaczona jako jego rada.
14. W faktach tematu było „oceny innych”, czego nie potwierdził komunikat autorów („strach przed błędem i wątpliwości co do własnych wyników”). Zastąpione sformułowaniem ze sprawdzonego źródła.

## Dziennik błędów v0.36 (2 grudnia, noc)
15. „Ułóż karty z mówionego” robił karty po 7 słów i sam wywoływał ostrzeżenie „karty mają więcej niż 6 słów”; autor czytał to jako blokadę. Naprawa: karty ≤6 słów z liczbą, zatwierdzenie skraca dłuższe samo, ostrzeżenie niczego nie blokuje.
16. Tekst główny R005 podawał procenty, ale nie mówił, co to za badanie (rodzaj, kto, ile osób, czy była grupa kontrolna). Naprawa: pole „Badanie w skrócie” (dla autora) i tekst alternatywny z opisem badania, do 60 s. Uczciwie: to metaanaliza ankiet, nie eksperyment, więc grupy kontrolnej nie ma; „wymagania bez strachu” to wynik rachunku statystycznego, nie osobna grupa ludzi.

## Opis rolki (v0.38), zasady
1. Opis NIE powtarza rolki: ani hooka, ani zdań lektora, ani kart. Widz właśnie to usłyszał i przeczytał.
2. Linia 1 = zaczepka, która budzi ciekawość (pytanie, obietnica szczegółu), do 125 znaków (Instagram ucina po „… więcej”).
3. Dalej „👇 Dla zainteresowanych (tego nie ma w rolce)”: 3 do 5 linii, każda z ikonką, każda to szczegół spoza wideo (kogo badano, jak mierzono, liczby spoza rolki, ograniczenia, nazwiska i rok).
4. Linie z pola „Obowiązkowo w opisie” są zawsze w opisie, pierwsze, z ikonką.
5. Jedno wezwanie (💬), innymi słowami niż puenta rolki.
6. Linia „Źródła:” (min. 3), hashtagi 3. Opis do 2200 znaków. Każda liczba i twierdzenie z faktów lub „Badania w skrócie”, bez zakazanych słów i długich myślników.

## Dziennik błędów v0.38 (2 grudnia, noc)
17. Opis rolki powtarzał hook i zdania z lektora („Perfekcjonisto, 43 badania sprawdziły…” w opisie i w rolce). Naprawa: opis składany osobno (zaczepka + „Dla zainteresowanych”), `Writer.capIssues` ostrzega o powtórkach.
18. Fakty, które autor chciał mieć w opisie (np. „mierzono FMPS i HMPS, MBI i ABQ”), nie miały gdzie trafić. Naprawa: pole „Obowiązkowo w opisie” z ikonkami.
19. Sceny rolki były suchymi kartami tekstu. Naprawa: ilustracje wektorowe (pierścień, tłum, bateria, żarówka, samolot, siatka dokumentów) wzorowane na rolce „Efekt reflektora”. Wniosek na przyszłość: przed zmianą wyglądu rolki otwórz rolkę-wzorzec i porównaj klatki, nie opisuj z pamięci.
