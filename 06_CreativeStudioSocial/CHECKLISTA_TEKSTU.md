# Checklista tekstu rolki (przed pokazaniem Michałowi)

Bez przejścia wszystkich punktów tekst nie wychodzi. Każde „nie” = poprawka, nie tłumaczenie.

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
18. Czas 15-45 s (2,5 słowa/s), minimum 7 linii mówionych, karty do 6 słów, 3 hashtagi, źródło w opisie.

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
