/* PISARZ ROLEK (v0.26): jedna wiedza o marce i zasadach, z której korzysta „✨ Napisz tekst z AI”.
   Źródła: dokument „Agent John: dostępy i zasady” (zasady 12, 15–20), skill agent-od-rolek (struktura, zakazy), skill ig-reel (26 formuł hooka),
   decyzje z „IG partia 2 i decyzje” (ton, dowody). Zmiana zasad = zmiana tego jednego pliku.
   Dlaczego wcześniej wychodziły 2 linijki: model dostawał kilka zdań instrukcji, zero zasad, zero wzoru i zero źródeł, a bez klucza Claude odpowiada
   mały model (Llama), który przy ubogim poleceniu skraca. Teraz: plan (kąt + 3 hooki) → skrypt według struktury z wzorem → kontrola długości i zasad
   z automatycznym rozwinięciem → czyszczenie (kropki, myślniki, zakazane słowa). Liczby i źródła tylko z DANE (także z tabeli EVID poniżej). */
const Writer = {
  SYS: [
    'Jesteś scenarzystą krótkich pionowych wideo dla Michała Rzekieckiego: trener personalny (smialo.org, konto @trenuj.smialo), magister psychologii (2016), uczy zabawą i konkretem. Odbiorca: dorosła osoba, która chce poprawić zdrowie i sprawność, nie sportowiec elitarny. Piszesz po polsku językiem mówionym: krótkie zdania, obrazy, sceny, liczby zamiast przymiotników.',
    'TON: szczery i śmiały: ciekawość, konkret, prowokacja intelektualna, odrobina humoru, bez wykładu i moralizowania. Barwnie i z bogatym słownictwem, ale bez waty. Brzmisz jak ktoś, kto wie, co mówi.',
    'ZASADY TWARDE:',
    '1. Używasz WYŁĄCZNIE faktów z sekcji DANE. Nie zmyślasz liczb, procentów, badań, autorów, nazw, historii klientów ani źródeł. Brakującą liczbę zapisz jako {{twoja liczba}}. Własną radę oznacz słowami „moja rada” albo pomiń.',
    '2. Każda liczba i twierdzenie naukowe musi wynikać z DANE. Spór w literaturze pokaż jako spór. Jedno badanie to nie dowód. Wynik z laboratorium, z korelacji albo z przeglądu nie znaczy „w twoim treningu”: mów ostrożnie („badania pokazują”, „u badanych”).',
    '3. Żargon tylko z objaśnieniem w tym samym zdaniu. Używaj słów ze środowiska (nazwy ruchów, narzędzi, tematy sporne), ale tylko prawdziwych. Szukaj kąta, o którym mało kto mówi: mit, pytanie, spór, związek z inną dziedziną.',
    '4. Zakazane: słowa „szyty”, „dopasowany”, „na miarę”, „pod Ciebie”, „naprawdę”; zwroty „w dzisiejszym świecie”, „warto pamiętać”, „dzisiaj opowiem”, „w tym filmie”; antyteza „nie X, tylko Y”; powitania i przedstawianie się. Żadnych długich myślników: zamiast nich przecinek.',
    '5. Hook mówi do odbiorcy (ty), ma konkret (liczbę, scenę lub nazwę), do 9 słów, sedno w pierwszych 3 słowach. Nie mówi o autorze.',
    '6. Bez kropek na końcu zdań w tekście mówionym i na ekranie. Kropki tylko w opisie posta.',
    '7. Nie przedstawiaj autora jako psychologa sportu: psychologia stoi obok treningu. Bez terapii, leczenia, diagnozy bólu i obietnic gwarantowanego efektu.',
    '8. Jedna rolka to jedna myśl.',
    '9. JASNOŚĆ: najpierw wyjaśnij badanie jednym zdaniem dla laika (kto, ile osób, co porównano; np. „Aż 43 badania i niemal 10 tysięcy osób mówią o tym, że…”), dopiero potem wynik. Wynik przetłumacz ze statystyki na zwykłe zdanie: „wypalali się częściej / tak samo często / rzadziej”. Zakazane w lektorze i na ekranie: „związek słaby / średni / silny”, „korelacja”, „istotny”, „efekt”, „metaanaliza”. Pojęcia definiuj prostym polskim słowem, bez kalk z angielskiego.',
    '10. Każde zdanie ma być zrozumiałe dla kogoś, kto nie zna psychologii, i odpowiadać na pytanie widza „po co mi to”. Zdanie, którego nie umiałbyś powiedzieć koledze na głos, wyrzuć.',
    '11. Puenta i prośba muszą być wykonalne dla widza w ciągu dnia, bez narzędzi. Nigdy „sprawdź, która twoja cecha…” ani „zbadaj” bez sposobu. Radę podaj tylko wtedy, gdy jest w DANE (jako rada autorów); inaczej jedna prośba: wyślij komuś albo zapisz.',
    '12. Nie dopisuj niczego spoza DANE: przyczyn, mechanizmów, „ryzyko rośnie z…”. Zależność opisuj słowami „częściej”, „wiązało się”, nigdy „powoduje”.',
    '13. BADANIA: w DANE.badania są abstrakty (po angielsku) recenzowanych prac z bazy Europe PMC. Wolno użyć tylko tego, co w nich napisano: kto badał (autorzy, rok), ile prac lub osób, co porównano, co wyszło. Przetłumacz sens na prosty polski, nie kalkuj. Gdy abstrakt nie podaje liczby, nie podawaj jej. Dwie prace o różnym wyniku to spór: pokaż obie strony. Wniosku z zawodników czy laboratorium nie przenoś na „twój trening” bez słowa „u badanych”.',
    '14. PRAWDA: każde twierdzenie, liczba, skutek i porównanie w tekście musi mieć dosłowne potwierdzenie w DANE (kod sprawdza to po napisaniu i usuwa zdania bez dowodu). Nigdy nie dopisuj skutków życiowych ani zdrowotnych (lata życia, procenty, straty, pieniądze), których nie ma w DANE, nawet jeśli brzmią efektownie. Stawką rolki jest tylko to, co mówią badania. Gdy nie masz dowodu, napisz pytanie do widza albo prośbę (zapisz, wyślij komuś), nie twierdzenie.',
  ].join('\n'),

  STRUCT: 'STRUKTURA ROLKI: HOOK (0 do 2 s) → STAWKA (do 0:07, jedno zdanie: dlaczego to dotyczy widza, wyłącznie na podstawie DANE, bez zmyślonych strat) → TREŚĆ (3 do 4 beatów, każdy to jedna myśl z konkretem: liczba, scena, nazwa; co beat zmiana kadru) → PUENTA (spełnia obietnicę hooka + jedna prośba: zapisz, wyślij komuś, obserwuj) → PĘTLA (ostatnia linia wraca do słowa z hooka). Tempo mówienia: 2,5 słowa na sekundę.',

  FORMULAS: ['Cost Confession: kwota albo cena jednego błędu', 'Negative Command: Przestań X. Zrób Y', 'Nobody Tells You: nikt ci nie mówi, że…', 'The Replacement: to zastąpiło drogie coś', 'Time Collapse: to zajmowało długo, teraz krótko', 'The Receipt: robiłem X przez N dni, oto liczby', 'Wrong Way, Right Way: robisz X źle i to nie twoja wina', 'Insider Leak: tego nam nie wolno było mówić', 'The Steal: weź gotowiec', 'If This, Then Watch: jeśli sytuacja, ten krótki czas to naprawia', 'Numbered With A Favourite: N rzeczy, numer k jest nieużywany', 'The Objection: „zarzut, który słyszysz”. Dobra, oto wersja, która działa', 'Before And After: stare, nowe, jedno zdanie o dźwigni', 'The Callout: konkretna grupa, to jedyne, co ignorujecie', 'The Flop Record: pierwsze N prób nic nie dało', 'The Verbatim Question: pytanie słowo w słowo, które słyszysz co tydzień', 'Head To Head: A kontra B', 'Cold Open Demo: start w trakcie czynności', 'The Deadline: coś zmienia się, zrób akcję przed tym', 'Permission: nie potrzebujesz tego, co wszyscy mówią, że trzeba', 'Mid-Sentence Start: …i wtedy zwrot akcji', 'Contrarian Flip: znane powiedzenie odwrócone', 'The Statistic: N% grupy i zaskakujący fakt', 'The Reveal: to jest nowe coś', 'Someone Else\'s Result: był jeden człowiek, który osiągnął efekt', 'The Superlative: najszybszy, największy, jedyny X to odpowiedź'].map((s, i) => (i + 1) + ' ' + s).join('\n'),

  // Dowody już zebrane w pracy nad kontem (dokument „IG partia 2 i decyzje 20.11.2026”, sekcje C i D; temat R005 sprawdzony 2026-12-01 na abstraktach).
  // Poziomy: M mocny, U umiarkowany, O ograniczony lub sporny, H ekstrapolacja. Pełnych tekstów nie wczytano: w opisie zaznacz „na podstawie abstraktu”.
  EVID: {
    T07: { src: 'Hill i Curran 2016 (DOI 10.1177/1088868315596286, PMID 26231736), Madigan i in. 2015 (DOI 10.1123/jsep.2014-0266), Olsson i in. 2022 (J Clin Sport Psychol), komunikat SPSP 2015 (wyjaśnienie i rada autora)', level: 'U',
      note: 'Zależności z pracy, sportu i edukacji, nie dowód przyczyny. Sprawdzono abstrakty i komunikat prasowy autorów, nie pełne teksty. Wyjaśnienie i rada pochodzą od autora badania, nie z liczb. W niektórych analizach wyniki różniły się zależnie od dziedziny (praca, sport, szkoła).',
      // opis (v0.38): zaczepka ≠ hook, „Dla zainteresowanych” = szczegóły, których NIE ma w rolce (wszystkie z faktów i study poniżej), obowiązkowe linie od autora w polu must
      tease: 'Perfekcjonizm ma dwie twarze. Tylko jedna z nich idzie w parze z wypaleniem. Którą masz ty? 🔥', cta: '💬 Kto z twoich znajomych jest perfekcjonistą? Wyślij mu tę rolkę.',
      must: 'Perfekcjonizm mierzono m.in. FMPS i HMPS, wypalenie MBI i ABQ.',
      cap: ['Strach przed błędem a wypalenie wg dziedziny (skala od -1 do +1): praca +0,51, sport +0,33, szkoła +0,26 (szkoła: tylko 3 badania).', 'Trzymiesięczna obserwacja młodych sportowców: strach przed błędem zapowiadał wzrost wypalenia, a wysokie wymagania jego spadek (Madigan i in. 2015).', 'U 256 dorosłych sportowców wypalenie szło w parze ze strachem przed błędem; pośredniczył w tym odczuwany stres (Olsson i in. 2022).', 'Ograniczenia: większość badań to jednorazowe ankiety (3 śledziły ludzi w czasie), bez grupy kontrolnej, więc to zależności, nie dowód przyczyny. Ochrona przez wysokie wymagania jest słaba: po poprawce na stronniczość publikacji -0,08, bez istotności.'],
      // fakty po ludzku, każdy sprawdzony 2026-12-02 w abstrakcie (PubMed 26231736, kar.kent.ac.uk/48051, Olsson i in.) albo w komunikacie prasowym SPSP (EurekAlert 877990)
      facts: ['Perfekcjonizm ma dwie twarze. Pierwsza: wysokie wymagania wobec siebie. Druga: strach przed błędem i wątpliwości co do własnych wyników', 'Naukowcy zebrali razem 43 badania z pracy, sportu i szkoły, łącznie 9838 osób, i porównali, kto częściej się wypala (Hill i Curran 2016)', 'Kto wymagał od siebie dużo, wypalał się tak samo często jak inni albo odrobinę rzadziej', 'Kto bał się błędu i wątpił w swoje wyniki, wypalał się wyraźnie częściej', 'Wyjaśnienie autora badania: taki stres kończy się wypaleniem, czyli momentem, gdy człowiekowi przestaje zależeć', 'Rada autora badania (to nie wynik liczb): stawiać realne cele, traktować porażkę jak lekcję i wybaczać sobie potknięcia', 'W trzymiesięcznej obserwacji młodych sportowców strach przed błędem zapowiadał wzrost wypalenia, a wysokie wymagania jego spadek (Madigan i in. 2015)', 'U 256 dorosłych sportowców wypalenie szło w parze ze strachem przed błędem, a przy wysokich wymaganiach było rzadsze albo bez związku; pośredniczył w tym odczuwany stres (Olsson i in. 2022)', 'To zależności, nie dowód przyczyny. W niektórych analizach wyniki różniły się zależnie od dziedziny (praca, sport, szkoła)', "Siła związku z wypaleniem ogółem (skala od -1 do +1, tabela 2 w pracy Hill i Curran 2016): strach przed błędem i wątpliwości co do wyników +0,41, czyli 17% różnic między ludźmi; wysokie wymagania wobec siebie -0,14, czyli 2%; wysokie wymagania po statystycznym odjęciu strachu -0,31, czyli 10%; strach po odjęciu wymagań +0,44, czyli 19%", "Strach przed błędem a wypalenie wg dziedziny: praca +0,51 (26%), sport +0,33 (11%), szkoła +0,26 (7%, tylko 3 badania)", "Wysokie wymagania wobec siebie a wypalenie wg dziedziny: praca +0,04 (praktycznie zero), sport -0,23, szkoła -0,41 (tylko 3 badania)", "Wysokie wymagania wobec siebie chroniły słabiej w badaniach niepublikowanych (-0,01) niż w opublikowanych (-0,20); po poprawce na stronniczość publikacji -0,08, bez istotności", "Zbiory danych: praca ok. 21, sport ok. 19, szkoła 3. Wszyscy wypełniali kwestionariusze perfekcjonizmu i wypalenia; większość badań to jednorazowe ankiety, autorzy wymieniają 3 badania śledzące ludzi w czasie; nie było grupy kontrolnej ani losowania"],
      study: {"co": "Czy bardziej wypala wysoki poziom wymagań wobec siebie, czy strach przed błędem. To metaanaliza: autorzy zebrali 43 wcześniejsze badania i policzyli ich wyniki razem (Hill i Curran 2016, PubMed 26231736).", "grupy": "Łącznie 9838 osób: praca (ok. 21 zbiorów danych), sport (ok. 19), szkoła (3). Brak grupy kontrolnej i losowania: kryteria włączenia dotyczyły kwestionariuszy i wielkości efektu, nie eksperymentów. Większość badań to jednorazowe ankiety (autorzy wymieniają 3 badania śledzące ludzi w czasie). Perfekcjonizm mierzono m.in. FMPS i HMPS, wypalenie MBI i ABQ.", "liczby": "Siła związku z wypaleniem (skala -1…+1): strach przed błędem +0,41 (17% różnic między ludźmi), wysokie wymagania -0,14 (2%), wysokie wymagania po odjęciu strachu -0,31 (10%). Strach wg dziedziny: praca +0,51, sport +0,33, szkoła +0,26.", "wyniki": "Strach przed błędem szedł w parze z wypaleniem w trzech dziedzinach, najmocniej w pracy. Same wysokie wymagania: związek słaby (-0,14), w pracy żaden (+0,04), w sporcie -0,23, w szkole -0,41 (3 badania). Gdy statystycznie odjąć strach, wymagania wiążą się z rzadszym wypaleniem (-0,31).", "sens": "Częściowo. Kierunek powtarza się w trzech dziedzinach, a trzymiesięczna obserwacja młodych sportowców go potwierdza (Madigan 2015). Ale: 1) to korelacje z ankiet, nie dowód przyczyny; 2) „wymagania bez strachu” to wynik rachunku (strach statystycznie odjęty), nie osobna grupa ludzi; 3) ochrona przez wymagania jest słaba i niepewna: w pracach niepublikowanych -0,01, po poprawce na stronniczość publikacji -0,08 (nieistotne); 4) szkoła to tylko 3 badania; 5) głównie kraje zachodnie i prace po angielsku.", "wnioski": "Wolno powiedzieć: strach przed błędem i wątpliwości co do wyników idą w parze z wypaleniem wyraźnie mocniej niż same wysokie wymagania. Nie wolno powiedzieć, że strach powoduje wypalenie ani że wysokie wymagania chronią. Rada „traktuj porażkę jak lekcję i wybaczaj sobie” to rada autora badania, nie wynik liczb; autorzy piszą, że sposoby zmniejszania takiego wypalenia trzeba dopiero opracować.", "liczby_zrodlo": "Tabele 2 i 3 wersji przyjętej do druku (ray.yorksj.ac.uk/701), odczytane dwukrotnie; przed publikacją sprawdź w wersji z czasopisma."},
      alt: {"n": 1, "hook": "Perfekcjonisto, 43 badania sprawdziły, co cię wypala", "spoken": ["Perfekcjonisto, 43 badania sprawdziły, co cię wypala", "Naukowcy zebrali wyniki prawie 10 tysięcy ludzi z pracy, sportu i szkoły", "Wszyscy wypełniali ankiety o wymaganiach wobec siebie, strachu przed błędem i wypaleniu", "Wynik to liczba od minus 1 do plus 1: im dalej od zera, tym mocniejszy związek", "Strach przed błędem i wątpienie w swoje wyniki: plus 0,41, czyli 17% tego, dlaczego jedni się wypalają, a drudzy nie", "Same wysokie wymagania wobec siebie: minus 0,14, czyli 2%. To prawie nic, a w pracy praktycznie zero", "Ale gdy statystycznie odjąć strach, wymagania dają minus 0,31, czyli 10% na plus: tacy ludzie wypalają się rzadziej", "Najmocniej strach widać w pracy: plus 0,51. W sporcie 0,33, w szkole 0,26", "To ankiety, więc widać tylko, co idzie w parze z czym", "Autor badania radzi: traktuj porażkę jak lekcję i wybaczaj sobie potknięcia", "Wyślij to perfekcjoniście, który właśnie przyszedł ci na myśl"], "cards": [{"t": 0, "text": "43 BADANIA: CO CIĘ WYPALA?"}, {"t": 3, "text": "9838 OSÓB: PRACA, SPORT, SZKOŁA"}, {"t": 12, "text": "SKALA OD -1 DO +1"}, {"t": 18, "text": "STRACH PRZED BŁĘDEM: +0,41 (17%)"}, {"t": 25, "text": "SAME WYMAGANIA: -0,14 (2%)"}, {"t": 32, "text": "WYMAGANIA BEZ STRACHU: -0,31 (10%)"}, {"t": 39, "text": "STRACH W PRACY: +0,51"}, {"t": 49, "text": "RADA AUTORA: PORAŻKA = LEKCJA"}, {"t": 54, "text": "WYŚLIJ PERFEKCJONIŚCIE"}], "dur": 58, "must": "Perfekcjonizm mierzono m.in. FMPS i HMPS, wypalenie MBI i ABQ.", "cap": ["Trzymiesięczna obserwacja młodych sportowców: strach przed błędem zapowiadał wzrost wypalenia, a wysokie wymagania jego spadek (Madigan i in. 2015).", "U 256 dorosłych sportowców wypalenie szło w parze ze strachem przed błędem; pośredniczył w tym odczuwany stres (Olsson i in. 2022).", "Wysokie wymagania wobec siebie a wypalenie wg dziedziny: praca +0,04, sport -0,23, szkoła -0,41 (szkoła: tylko 3 badania).", "Ograniczenia: bez grupy kontrolnej i losowania, 3 badania śledziły ludzi w czasie. Ochrona przez wysokie wymagania słabnie po poprawce na stronniczość publikacji: -0,08, bez istotności."], "caption": "Perfekcjonizm ma dwie twarze. Tylko jedna z nich idzie w parze z wypaleniem. Którą masz ty? 🔥\n\n👇 Dla zainteresowanych (tego nie ma w rolce):\n📏 Perfekcjonizm mierzono m.in. FMPS i HMPS, wypalenie MBI i ABQ.\n📆 Trzymiesięczna obserwacja młodych sportowców: strach przed błędem zapowiadał wzrost wypalenia, a wysokie wymagania jego spadek (Madigan i in. 2015).\n🏅 U 256 dorosłych sportowców wypalenie szło w parze ze strachem przed błędem; pośredniczył w tym odczuwany stres (Olsson i in. 2022).\n🏢 Wysokie wymagania wobec siebie a wypalenie wg dziedziny: praca +0,04, sport -0,23, szkoła -0,41 (szkoła: tylko 3 badania).\n⚠️ Ograniczenia: bez grupy kontrolnej i losowania, 3 badania śledziły ludzi w czasie. Ochrona przez wysokie wymagania słabnie po poprawce na stronniczość publikacji: -0,08, bez istotności.\n\n💬 Kto z twoich znajomych jest perfekcjonistą? Wyślij mu tę rolkę.", "hashtags": ["perfekcjonizm", "wypalenie", "psychologiasportu"], "src": "Hill i Curran 2016 (DOI 10.1177/1088868315596286), Madigan i in. 2015 (DOI 10.1123/jsep.2014-0266), Olsson i in. 2022 (J Clin Sport Psychol), komunikat SPSP 2015", "level": "U", "kat": "opis badania z liczbami", "f": "The Statistic", "note": "Zależności z ankiet, nie dowód przyczyny. Liczby z tabel 2 i 3 pracy Hill i Curran 2016 (wersja przyjęta do druku). Wyjaśnienie i rada pochodzą od autora badania."} },
    T18: { src: 'Soderstrom i Bjork 2015, PMID 25910388', level: 'U', note: 'Przeniesienie na siłownię to ekstrapolacja [H].', facts: ['Dobry wynik w trakcie treningu to nie to samo co nauka: wydajność w trakcie ćwiczenia może nie oznaczać trwałego uczenia się'] },
    T19: { src: 'Czyż 2024, PMID 39205981 (SMD 0,55); Ammar 2024, DOI 10.1007/s10648-024-09892-z (brak istotnej różnicy)', level: 'O', note: 'Temat sporny: pokaż jako spór.', facts: ['Mieszana kolejność ćwiczeń zamiast serii tego samego: jedna metaanaliza SMD 0,55, druga bez istotnej różnicy'] },
    T20: { src: 'Beilock i Carr 2001, badanie 54 początkujących golfistów', level: 'U', note: 'Badanie laboratoryjne.', facts: ['Pod presją psuje wykonanie myślenie o samym ruchu (u początkujących golfistów)'] },
    T21: { src: 'Rupprecht 2021, DOI 10.1080/1750984X.2021.1944271', level: 'U', note: 'Podejście do ciężaru to ekstrapolacja [H].', facts: ['Rutyna przed podejściem: SMC 0,31 w układzie pre-post; g 0,64 i 0,70 w eksperymentach'] },
    T22: { src: 'Terry 2020, DOI 10.1037/bul0000216', level: 'M', note: 'Efekty małe.', facts: ['Muzyka podczas ćwiczeń: nastrój g 0,48, wynik g 0,31, odczuwany wysiłek g 0,22'] },
    T23: { src: 'Oliveira 2015, DOI 10.3389/fpsyg.2015.01105', level: 'U', note: '', facts: ['Narzucona intensywność obniża przyjemność: SMD -0,41, powyżej progu -1,30'] },
    T24: { src: 'Behm 2024, DOI 10.1007/s40279-023-01949-3; exercise snacks PMID 40881585', level: 'O', note: 'Wnioski ostrożne.', facts: ['Minimalna dawka: jeden trening tygodniowo dla początkujących; krótkie „przekąski ruchowe” w ciągu dnia'] },
    T25: { src: 'Przegląd literatury, European Psychiatry 2021', level: 'O', note: 'Korelacje, nie przyczyna.', facts: ['Lęk o wygląd ciała wiąże się z unikaniem ćwiczeń'] },
    T26: { src: 'Mahmoud 2019, PMID 31773477; przegląd zakresowy 2025, PMID 40111906; De Carvalho 2020, PMID 32081511', level: 'U', note: 'Nie obiecujemy naprawy postawy i nie diagnozujemy bólu.', facts: ['Brak związku pochylonej głowy z większością miar bólu szyi u nastolatków', 'Najsilniejszy związek bólu pleców z zachowaniem siedzącym: przerwy w siedzeniu i statyczne siedzenie', 'Dłuższe mierzone siedzenie wiązało się z natychmiastowym wzrostem bólu pleców'] },
    T27: { src: 'Chaabene, Behm, Negra, Granacher 2019, DOI 10.3389/fphys.2019.01468; Kay i Blazevich 2012, PMID 21659901; Simic 2013, PMID 22316148', level: 'U', note: 'Przegląd o sile maksymalnej i mocy. Wyczynowcom autorzy radzą ostrożność przed zawodami.', facts: ['Do 60 s na grupę mięśniową strata siły 1-2%, powyżej 60 s 4,0-7,5%', 'Samo rozciąganie jako cała rozgrzewka lepiej pominąć'] },
  },
  // wzór struktury i rytmu, gdyby w pomysłach nie było żadnej gotowej rolki (inny temat: nie kopiować treści ani liczb)
  SAMPLE: { hook: 'Minuta decyduje, czy rozciąganie kradnie ci siłę', spoken: ['Minuta decyduje, czy rozciąganie kradnie ci siłę', 'Do sześćdziesięciu sekund na mięsień: strata jeden, dwa procent', 'Powyżej minuty: nawet siedem i pół procent, a to już ma znaczenie pod ciężarem', 'Pół minuty na łydkę przed przysiadami? Śmiało', 'Po pełnej rozgrzewce, z ruchem i lekką serią, rozciąganie do minuty siły nie obniża', 'Pilnuj jednej liczby: minuta'], cards: [{ t: 0, text: 'MINUTA DECYDUJE' }, { t: 3, text: 'DO 60 s: SPADEK 1-2%' }, { t: 7, text: 'POWYŻEJ 60 s: DO 7,5%' }, { t: 12, text: '30 s NA ŁYDKĘ: ŚMIAŁO' }, { t: 15, text: 'PO ROZGRZEWCE: BEZ STRATY' }, { t: 23, text: 'PILNUJ: 1 MINUTY' }] },

  FORBID: [[/(?<![\p{L}])naprawd[eę](?![\p{L}])/iu, '„naprawdę”'], [/\bszyt\w*/i, '„szyty”'], [/(?<![\p{L}])dopasowan\p{L}*/iu, '„dopasowany”'], [/(?<![\p{L}])na miar[ęe](?![\p{L}])/iu, '„na miarę”'], [/\bpod ciebie\b/i, '„pod Ciebie”'], [/w dzisiejszym świecie/i, '„w dzisiejszym świecie”'], [/warto pamiętać/i, '„warto pamiętać”'], [/dzisiaj opowiem|w tym filmie|w tym materiale/i, 'zapowiedź „dzisiaj opowiem / w tym filmie”']],
  ANTI: /\bnie\s+[^.,;:!?]{2,40}[,;]\s*(tylko|lecz|ale)\s/i,
  HELLO: /^(cześć|czesc|hej|witaj|witajcie|jestem|nazywam się|dzisiaj|dziś)(?![\p{L}])/iu,

  // wszystko, co wiemy o temacie: pola pomysłu + dowody z EVID (źródło i poziom dopisują się, gdy pomysł ich nie ma)
  data(it, d, res) { // res: wynik Writer.research (badania zaznaczone przez użytkownika wchodzą do DANE razem z abstraktami)
    const ev = this.EVID[it.topicId || it.id] || {}, facts = [].concat(it.facts || []).map((f) => (f.label || '') + ': ' + (f.txt || f.value)), more = (ev.facts || []).filter((x) => !facts.includes(x));
    const used = ((res && res.items) || []).filter((p) => p.use), base = this.baseSrc(it, d), lv = it.level || ev.level || '';
    return { tytul: it.title, hook_z_banku: d.hook || it.hook || '', notatka: it.note || ev.note || '', streszczenie: it.summary || '', fakty: [...facts, ...more], punkty: it.items || [], zrodlo: this.srcOf(base, used), poziom_dowodow: this.lowLevel([lv, ...used.map((p) => p.level)]), spor_w_literaturze: it.compare ? 'tak' : '',
      badania: used.map((p) => ({ zrodlo: p.cite, skrot: p.short, rodzaj: p.kindPl, poziom: p.level, liczba_prac: p.k || '', liczba_osob: p.n || '', abstrakt: p.abstract.slice(0, 1500) })) };
  },
  // ── BADANIA (v0.33): Europe PMC (PubMed, recenzowane), najpierw metaanalizy i przeglądy systematyczne. Źródło i poziom buduje KOD z metadanych, nie model ──
  // „Badanie w skrócie” (v0.36): opis badania dla autora, nie do publikacji. Gotowy opis tematu jest w EVID.<temat>.study; dla reszty pisze go AI wyłącznie z DANE (abstrakty zaznaczonych prac i fakty)
  STUDY_KEYS: [['co', 'Co badano'], ['grupy', 'Kto i jakie grupy'], ['liczby', 'Liczby'], ['wyniki', 'Wyniki'], ['sens', 'Czy mają sens'], ['wnioski', 'Wnioski']],
  async study(it, d, res) {
    const data = this.data(it, d, res); if (!(data.badania || []).length && !(data.fakty || []).length) throw new Error('Brak danych o badaniu: kliknij „🔎 Szukaj badań” i zaznacz prace w ramce „Badania do tekstu”.');
    const j = await AI.json('Jesteś rzetelnym metodologiem badań. Piszesz po polsku, prostym językiem, bardzo zwięźle (1 do 3 krótkich zdań na punkt). Opierasz się wyłącznie na DANE: czego w nich nie ma, o tym piszesz „brak w abstrakcie”. Niczego nie zgadujesz i nie dopisujesz liczb.',
      'DANE (JSON): ' + JSON.stringify(data) + '\n\nOpisz badanie dla autora rolki (to notatka dla niego, nie tekst do publikacji). Zwróć JSON: {"co":"co badano i jakiego rodzaju to badanie (metaanaliza, przegląd, eksperyment, ankieta)","grupy":"kto był badany, ile osób lub prac, jakie grupy, czy była grupa kontrolna i losowanie (jeśli DANE o tym milczą: „brak w abstrakcie”)","liczby":"najważniejsze liczby z DANE: wielkości prób, wyniki, siła efektu","wyniki":"co wyszło, prostymi słowami","sens":"czy wyniki mają sens: ograniczenia wynikające z DANE (korelacja to nie przyczyna, rodzaj próby, wielkość efektu, spór w literaturze, możliwa stronniczość)","wnioski":"co WOLNO wywnioskować, a czego NIE wolno"}', 1500);
    const o = { ai: true, ts: Date.now() }; for (const [k] of this.STUDY_KEYS) o[k] = String((j && j[k]) || '').trim();
    if (!o.co && !o.wyniki) throw new Error('Model nie zwrócił opisu badania. Kliknij jeszcze raz.'); o.bad = this.numCheck(this.STUDY_KEYS.map(([k]) => o[k]).join(' '), data); return o;
  },
  EPMC: 'https://www.ebi.ac.uk/europepmc/webservices/rest/search',
  KINDPL: { MA: 'metaanaliza', SR: 'przegląd systematyczny', R: 'przegląd', X: 'badanie' },
  lowLevel(a) { const o = ['M', 'U', 'O', 'H'], l = a.filter(Boolean); return l.length ? l.sort((x, y) => o.indexOf(y) - o.indexOf(x))[0] : ''; }, // najniższy (najostrożniejszy) poziom
  srcOf(base, used) { // źródło pomysłu + zaznaczone badania skrótami po przecinku „Autor Rok (DOI / PMID)” (bez dubli po DOI / PMID)
    const add = used.filter((p) => !(p.doi && base.includes(p.doi)) && !(p.pmid && base.includes(p.pmid))).map((p) => p.short); return [base, add.join(', ')].filter(Boolean).join('; ');
  },
  epmcParams(q, tier) { // tier 0: metaanalizy i przeglądy systematyczne, 1: + przeglądy, 2: bez ograniczenia rodzaju
    const q2 = String(q).replace(/[^\p{L}\p{N}\s"-]/gu, ' ').replace(/\s+/g, ' ').trim(), ty = ['PUB_TYPE:"Meta-Analysis" OR PUB_TYPE:"Systematic Review"', 'PUB_TYPE:"Meta-Analysis" OR PUB_TYPE:"Systematic Review" OR PUB_TYPE:"Review"', ''][tier];
    return { query: '(' + q2 + ')' + (ty ? ' AND (' + ty + ')' : '') + ' AND SRC:MED AND HAS_ABSTRACT:y NOT PUB_TYPE:"Retracted Publication"', format: 'json', resultType: 'core', pageSize: '12' };
  },
  async epmcGet(params) { // najpierw bezpośrednio z przeglądarki (Europe PMC zezwala na CORS), awaryjnie przez Workera
    const qs = new URLSearchParams(params).toString(); let last = null;
    for (const base of [this.EPMC, 'api/s/epmc']) {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 14000);
      try { const r = await fetch(base + '?' + qs, { signal: ctl.signal, cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); clearTimeout(tm); if (j && j.resultList) return j; throw new Error('nieoczekiwana odpowiedź bazy'); } catch (e) { clearTimeout(tm); last = e; }
    }
    throw last;
  },
  htmlText(s) { return String(s || '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#?\w+;/g, ' ').replace(/\s+/g, ' ').trim(); },
  paper(r) { // rekord Europe PMC → badanie (null, gdy to nie recenzowana praca z abstraktem)
    const T = [].concat((r.pubTypeList && r.pubTypeList.pubType) || String(r.pubType || '').split(';')).map((s) => String(s).trim().toLowerCase()).join(' ; ');
    if (/retract|erratum|comment|editorial|letter|preprint|withdrawn/.test(T)) return null;
    const abs = this.htmlText(r.abstractText); if (abs.length < 300) return null;
    const kind = /meta-analysis/.test(T) ? 'MA' : /systematic review/.test(T) ? 'SR' : /review/.test(T) ? 'R' : 'X', year = +r.pubYear || 0, au = String(r.authorString || '').replace(/\.$/, '').split(',').map((s) => s.trim()).filter(Boolean);
    const sur = (au[0] || '').split(/\s+/)[0], who = au.length > 2 ? sur + ' i wsp.' : au.length === 2 ? sur + ' i ' + au[1].split(/\s+/)[0] : sur;
    const jn = (r.journalInfo && r.journalInfo.journal && r.journalInfo.journal.title) || r.journalTitle || '', pmid = String(r.pmid || (r.source === 'MED' ? r.id : '') || ''), doi = String(r.doi || '');
    const km = abs.match(/\b(\d{1,4})\s+(?:[\w-]+\s+){0,3}?(?:studies|trials|samples|articles|papers|reports|investigations)\b/i), nm = abs.match(/\b(\d{1,3}(?:[,.]\d{3})+|\d{3,7})\s+(?:[\w-]+\s+){0,2}?(?:participants|patients|individuals|subjects|athletes|students|employees|adults|persons|people|children|women|men|respondents)\b/i) || abs.match(/\bN\s*=\s*(\d[\d,]*)/);
    const p = { id: pmid || doi || String(r.id || ''), pmid, doi, title: this.htmlText(r.title).replace(/\.$/, ''), who, year, journal: jn, kind, kindPl: this.KINDPL[kind], cites: +r.citedByCount || 0, abstract: abs, k: km ? +km[1] : 0, n: nm ? +String(nm[1]).replace(/[,.]/g, '') : 0, oa: r.isOpenAccess === 'Y' };
    p.level = this.levelOf(p); p.cite = who + ' ' + (year || '') + (jn ? ', ' + jn : '') + ', ' + (doi ? 'DOI ' + doi : pmid ? 'PMID ' + pmid : ''); p.short = who + ' ' + (year || '') + ' (' + (doi ? 'DOI ' + doi : pmid ? 'PMID ' + pmid : p.kindPl) + ')';
    p.url = pmid ? 'https://pubmed.ncbi.nlm.nih.gov/' + pmid + '/' : doi ? 'https://doi.org/' + doi : '';
    return p;
  },
  levelOf(p) { // M: metaanaliza z ≥10 prac, z randomizacją i bez języka korelacji; U: metaanaliza lub przegląd systematyczny; O: reszta
    const a = p.abstract.toLowerCase(); if (p.kind === 'MA' && p.k >= 10 && /randomi[sz]ed/.test(a) && !/correlat|associat|cross-sectional|observational/.test(a)) return 'M'; return p.kind === 'MA' || p.kind === 'SR' ? 'U' : 'O';
  },
  rank(list) { // jakość rodzaju badania + cytowania + świeżość; kolejność z bazy (trafność) jako premia
    return list.map((p, i) => Object.assign(p, { rk: ({ MA: 30, SR: 20, R: 8, X: 0 })[p.kind] + Math.min(20, Math.log2(1 + p.cites) * 2.5) + (p.year >= 2018 ? 10 : p.year >= 2010 ? 6 : p.year >= 2000 ? 2 : 0) + Math.max(0, 12 - i) })).sort((a, b) => b.rk - a.rk);
  },
  async makeQuery(it) { // polski temat → angielskie słowa kluczowe literatury naukowej
    const base = [it.title, it.summary, (it.items || []).join(' ')].filter(Boolean).join('. ').slice(0, 400);
    try { const j = await AI.json('Jesteś bibliotekarzem naukowym. Zamieniasz polski temat rolki o treningu i psychologii na zapytanie do bazy PubMed.', 'TEMAT: ' + base + '\nZwróć JSON: {"q":"2 do 5 angielskich słów kluczowych, jakich używa literatura naukowa, np. perfectionism burnout; bez operatorów i bez cudzysłowów"}', 200); const q = String(j.q || '').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim(); if (q.split(' ').length >= 2 && /^[\x20-\x7E]+$/.test(q)) return q.slice(0, 80); } catch (e) { console.warn('zapytanie do bazy badań: AI nie odpowiedziało', e); }
    return '';
  },
  async research(it, d, o) { // o: {q (edytowane przez autora), step(p, txt)} → {q, ts, status: ok|empty|noquery|error, err, items:[{…, use}]}
    const step = o.step || (() => {}); let q = String(o.q || '').trim(); if (!q) { step(0.07, 'tłumaczę temat na zapytanie do bazy badań'); q = await this.makeQuery(it); }
    if (!q) return { q: '', ts: Date.now(), status: 'noquery', err: 'AI nie zbudowało zapytania: wpisz je ręcznie po angielsku (np. perfectionism burnout)', items: [] };
    step(0.1, 'szukam badań (Europe PMC): ' + q); let items = [], status = 'empty', err = '';
    try {
      for (let tier = 0; tier < 3 && items.length < 2; tier++) { const j = await this.epmcGet(this.epmcParams(q, tier)); for (const p of this.rank(((j.resultList && j.resultList.result) || []).map((r) => this.paper(r)).filter(Boolean))) if (!items.some((x) => x.id === p.id)) items.push(p); }
      status = items.length ? 'ok' : 'empty';
    } catch (e) { status = 'error'; err = errText(e); }
    items = items.sort((a, b) => b.rk - a.rk).slice(0, 8); items.forEach((p, i) => { p.use = i < 5; }); return { q, ts: Date.now(), status, err, items };
  },
  // ── PRAWDA (v0.34) ──
  // Skąd wzięło się „Kosztuje cię 10 lat życia”: stara kontrola liczb pomijała liczby z jednostką czasu („lat”), numer DOI („10.1177…”) wpuszczał „10” do puli dozwolonych liczb,
  // a punktacja hooka nagradzała liczbę i słowo „kosztuje”, więc model je zmyślał. Teraz: (1) pula liczb tylko z treści faktów i abstraktów, (2) nic nie jest pomijane,
  // (3) każde zdanie musi mieć dowód: wskazany po numerze dosłowny fragment faktów lub abstraktu (tekst fragmentu bierze KOD, nie model),
  // (4) drugi, osobny recenzent ocenia samą parę „zdanie + fragmenty”. Zdanie bez dowodu jest przepisywane, a gdy się nie da: usuwane. Hook bez dowodu nie może wygrać.
  STAT: /zwi[ąa]z\p{L}*\s+(s[łl]ab|[śs]redni|silny|nieistotn|du[żz]|ma[łl])|(s[łl]ab|[śs]redni|silny|siln|du[żz]|ma[łl])\p{L}*\s+zwi[ąa]z\p{L}*|korelac\p{L}*|istotn\p{L}*\s+statystyczn\p{L}*|(?<![\p{L}])efekt(em|u)?\s+(ma[łl]|[śs]redni|du[żz])\p{L}*|meta-?analiz\p{L}*/iu,
  CTA: /(?<![\p{L}])(wy[śs]lij|zapisz|obserwuj|komentuj|oznacz|podziel|prze[śs]lij|napisz|daj znać|podaj dalej|poka[żz])(?![\p{L}])/iu,
  poolText(data) { // treść, z której wolno brać liczby: fakty i abstrakty (BEZ numerów DOI/PMID); lata tylko ze źródeł
    const s = (x) => (typeof x === 'string' ? x : JSON.stringify(x)), b = (data.badania || []).map((x) => [x.abstrakt, x.liczba_prac, x.liczba_osob].join(' ')), yrs = String(data.zrodlo || '').match(/(?<![\d.])(?:19|20)\d{2}(?![\d])/g) || [];
    return [data.tytul, data.hook_z_banku, data.streszczenie, data.notatka, ...(data.fakty || []).map(s), ...(data.punkty || []).map(s), ...b, ...yrs].join(' | ');
  },
  numCheck(texts, data) { // liczby w tekście, których nie ma w treści DANE (±6%); „10 lat”, „3 razy częściej” i „dziesięć lat” też podlegają kontroli
    const norm = (s) => { const m = String(s).replace(/\s/g, '').match(/^(\d+)(?:[.,](\d+))?$/); return m ? +(m[1] + (m[2] ? '.' + m[2] : '')) : NaN; }, pool = [], T = String(texts || '');
    for (const m of this.poolText(data).matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?/g)) { const v = m[0].includes(',') && /^\d{1,3}(,\d{3})+/.test(m[0]) ? +m[0].replace(/,/g, '') : norm(m[0]); if (!isNaN(v)) pool.push(v); }
    const inPool = (v) => pool.some((p) => Math.abs(p - v) <= Math.max(0.06 * p, 0.005)), out = [], UNIT = /^\s*(%|proc|razy|krotn|lat(?![\p{L}])|lata|miesi|tygod|dni(?![\p{L}])|godz|os[óo]b|bada|pacjent|uczestni)/iu;
    for (const m of T.matchAll(/(\d+(?:[\s ]\d{3})*(?:[.,]\d+)?)\s*(tys\.?|tysi\p{L}*|mln|milion\p{L}*)?(?![\p{L}\d])/gu)) {
      let v = norm(m[1]); if (isNaN(v)) continue; if (m[2]) v *= /^mln|^milion/i.test(m[2]) ? 1e6 : 1000;
      const unit = UNIT.test(T.slice(m.index + m[0].length, m.index + m[0].length + 18)); if (v < 10 && v === Math.floor(v) && !unit) continue; // małe liczby bez jednostki to zwykłe słowa („2 grupy”)
      if (!inPool(v)) out.push(m[0].trim());
    }
    for (const [st, v] of [['dziesi', 10], ['pi[ęe]tna', 15], ['dwadzie', 20], ['dwudziest', 20], ['trzydzie', 30], ['czterdzie', 40], ['pi[ęe][ćc]dziesi', 50], ['sto(?![\\p{L}])|stu(?![\\p{L}])', 100]]) { // liczby słowami z jednostką
      for (const m of T.matchAll(new RegExp('(?<![\\p{L}])(?:' + st + ')\\p{L}*\\s+(?:lat(?![\\p{L}])|lata|razy|proc\\p{L}*|miesi\\p{L}*|tygod\\p{L}*|dni(?![\\p{L}])|godz\\p{L}*)', 'giu'))) if (!inPool(v)) out.push(m[0].trim());
    }
    return [...new Set(out)];
  },
  nrm(s) { return String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); },
  // ── Opis posta (v0.38): zaczepka + „Dla zainteresowanych” (szczegóły spoza rolki, ikonki) + wezwanie + źródła ──
  capIcon(s) { s = String(s || ''); const R = [[/ogranicz|nie dowód|bez grupy kontrolnej|stronnicz/i, '⚠️'], [/dziedzin|w pracy|praca\s*[+-]/i, '🏢'], [/mierzon|kwestionar|skal[aęi]\s+pomiar|FMPS|HMPS|MBI|ABQ|CAPS|ankiet/i, '📏'], [/obserwacj|śledz|miesi[ęe]c|w czasie/i, '📆'], [/sportowc|zawodnik/i, '🏅'], [/rad[aęy]\b|lekcj|wniosek/i, '💡'], [/wyślij|udostępn|zapisz|oznacz/i, '💬'], [/metaanaliz|bada[nń]\s+\d|\d+\s+bada|Hill|Curran|Madigan|Olsson|PMID|DOI/i, '🔬']]; for (const [re, e] of R) if (re.test(s)) return e; return iconFor(s, '🔹'); },
  hasEmoji(s) { return /^\s*[\p{Extended_Pictographic}]/u.test(String(s || '')); },
  mustList(txt) { return String(txt || '').split(/\r?\n/).map((l) => l.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean).map((l) => (this.hasEmoji(l) ? l : this.capIcon(l) + ' ' + l)); }, // linie „Obowiązkowo w opisie” z ikonką (własną albo dobraną po słowach)
  tok(s) { return this.nrm(String(s || '').replace(/[\p{Extended_Pictographic}️‍]/gu, '')).split(' ').filter((w) => w.length >= 3).map((w) => w.slice(0, 5)); },
  covers(a, b) { const A = [...new Set(this.tok(a))], B = new Set(this.tok(b)); if (A.length < 2) return A.length === 1 && B.has(A[0]); let n = 0; A.forEach((w) => { if (B.has(w)) n++; }); return n / A.length >= 0.8; }, // czy tekst b zawiera (prawie) wszystkie słowa z a
  echo(q, t) { // czy zdanie opisu (t) powtarza linię rolki (q): większość słów zdania jest w linii albo prawie cała dłuższa linia rolki jest w zdaniu
    const Q = [...new Set(this.tok(q))], Tk = [...new Set(this.tok(t))]; if (!Q.length || !Tk.length) return false; const S = new Set(Q); let n = 0; Tk.forEach((w) => { if (S.has(w)) n++; });
    return (n >= 3 && n / Tk.length >= 0.6) || (Q.length >= 5 && n / Q.length >= 0.85);
  },
  capParts(c) { const lines = this.stripSrc(c || '').split('\n').map((l) => l.trim()).filter(Boolean), isTag = (l) => /^#/.test(l), isHead = (l) => /dla zainteresowanych/i.test(l), isCta = (l) => /^\s*💬/u.test(l); return { lines, first: lines.find((l) => !isTag(l)) || '', body: lines.filter((l, i) => i > 0 && !isTag(l) && !isHead(l) && !isCta(l)) }; },
  compose(it, x, o) { // składa opis z pól: zaczepka (nie hook), „Dla zainteresowanych” = obowiązkowe linie autora + szczegóły spoza rolki, wezwanie; źródła dopisuje capFix
    o = o || {}; const ev = this.EVID[it.topicId || it.id] || {}, va = o.alt && ev.alt ? Object.assign({}, ev, ev.alt) : ev, say = [x.hook, ...(x.spoken || []), ...(x.cards || []).map((c) => c.text)].filter(Boolean), dupSay = (t) => say.some((q) => this.echo(q, t));
    const num = (t) => String(t).match(/\d+(?:[.,]\d+)?/g) || [], sayN = new Set(num(say.join(' '))), novel = (t) => !dupSay(t) && !(num(t).length && num(t).every((n) => sayN.has(n)));
    const must = this.mustList(x.must || ''), same = (a, b) => this.covers(a, b) || this.covers(b, a);
    let pool = [].concat(va.cap || ev.cap || [], it.cap || []); if (!pool.length) pool = [].concat(ev.facts || []).filter((f) => String(f).length <= 200).slice(0, 8);
    const more = pool.filter(novel).filter((t) => !must.some((m) => same(m, t))).map((t) => (this.hasEmoji(t) ? t : this.capIcon(t) + ' ' + t)).slice(0, Math.max(0, 6 - must.length));
    const cur = String(o.head || '').replace(/\s+$/, ''), keep = cur && cur.length <= 125 && !dupSay(cur) && !/dla zainteresowanych|^[^\p{L}]*źr[oó]d/iu.test(cur), head = keep ? cur : (va.tease || ev.tease || it.tease || 'Za tą rolką stoi konkretne badanie. Szczegóły poniżej 👇');
    const det = [...must, ...more], cta = va.cta || ev.cta || it.cta || '💬 Wyślij tę rolkę komuś, komu się przyda.';
    return [head, det.length ? '👇 Dla zainteresowanych (tego nie ma w rolce):\n' + det.join('\n') : '', cta].filter(Boolean).join('\n\n');
  },
  capIssues(x) { // uwagi do opisu: powtórki względem rolki, zaczepka, długość, brakujące linie obowiązkowe
    const out = [], c = String(x.caption || ''); if (!c.trim()) return out;
    const say = [x.hook, ...x.spoken, ...x.cards.map((k) => k.text)].filter(Boolean), P = this.capParts(c), first = P.first.replace(/[\p{Extended_Pictographic}️‍]/gu, '').trim();
    if (first && x.hook && this.echo(x.hook, first)) out.push({ lv: 'warn', text: 'Pierwsza linia opisu powtarza hook rolki. Zacznij od innej zaczepki (ciekawość, pytanie), bez tych samych słów: widz właśnie to usłyszał.' });
    else if (first && P.first.length > 125) out.push({ lv: 'warn', text: 'Pierwsza linia opisu ma ' + P.first.length + ' znaków. Instagram ucina po ok. 125 („… więcej”): zaczepka musi zmieścić się przed cięciem.' });
    const dup = []; for (const l of P.body) for (const sn of l.split(/(?<=[.!?])\s+/)) { const t = sn.replace(/[\p{Extended_Pictographic}️‍]/gu, '').trim(); if (this.wc(t) >= 4 && say.some((q) => this.echo(q, t))) dup.push(t); }
    if (dup.length) out.push({ lv: 'warn', text: 'Opis powtarza to, co jest w rolce („' + dup[0].slice(0, 60) + (dup[0].length > 60 ? '…' : '') + '”' + (dup.length > 1 ? ' i ' + (dup.length - 1) + ' kolejne' : '') + '). Daj szczegół, którego w wideo nie ma: kogo badano, jak mierzono, liczby spoza rolki, ograniczenia.' });
    const miss = this.mustList(x.must || '').filter((m) => !this.covers(m, c)); if (miss.length) out.push({ lv: 'warn', text: 'W opisie brakuje ' + miss.length + ' z pola „Obowiązkowo w opisie”: „' + miss[0].replace(/^\S+\s/, '').slice(0, 60) + '…”. Kliknij „↻ Złóż opis z pól”.' });
    if (c.length > 2200) out.push({ lv: 'bad', text: 'Opis ma ' + c.length + ' znaków, a Instagram przyjmuje 2200. Skróć szczegóły.' });
    return out;
  },
  dupOf(a, b) { // czy dwie linie mówią to samo (te same rdzenie słów): chroni przed powtórką hooka w kolejnej linii
    const tk = (x) => this.nrm(x).split(' ').filter((w) => w.length >= 2).map((w) => w.slice(0, 5)), A = new Set(tk(a)), B = new Set(tk(b)); if (!A.size || !B.size) return false;
    let n = 0; A.forEach((w) => { if (B.has(w)) n++; }); return n >= 3 && n / Math.min(A.size, B.size) >= 0.75;
  },
  snips(data) { // fragmenty DANE z numerami (fakty, streszczenie, zdania abstraktów): dowodem jest zawsze dosłowny fragment, wskazany po numerze
    const out = [], add = (id, text, from) => { const t = String(text || '').replace(/\s+/g, ' ').trim(); if (t.length > 2) out.push({ id, t: t.slice(0, 420), from }); }, s = (x) => (typeof x === 'string' ? x : JSON.stringify(x));
    (data.fakty || []).forEach((x, i) => add('F' + (i + 1), s(x), 'fakty tematu')); (data.punkty || []).forEach((x, i) => add('P' + (i + 1), s(x), 'fakty tematu')); add('S1', data.streszczenie, 'fakty tematu'); add('N1', data.notatka, 'fakty tematu');
    (data.badania || []).forEach((b, i) => { const f = b.skrot || b.zrodlo || 'badanie ' + (i + 1); add('B' + (i + 1) + '.0', f + ': ' + [b.rodzaj, b.liczba_prac ? b.liczba_prac + ' prac' : '', b.liczba_osob ? b.liczba_osob + ' osób' : ''].filter(Boolean).join(', '), f); String(b.abstrakt || '').split(/(?<=[.!?])\s+(?=[A-Z0-9])/).slice(0, 14).forEach((t, k) => add('B' + (i + 1) + '.' + (k + 1), t, f)); });
    return out;
  },
  async verify(lines, data) { // → [{st:'ok'|'no'|'weak', why, q:[fragmenty], from, hard}]: liczby sprawdza kod, dowody wskazuje AI (po numerach fragmentów), parę „zdanie + fragmenty” ocenia drugi, osobny recenzent
    const res = lines.map(() => null), sn = this.snips(data), byId = {}; sn.forEach((x) => { byId[x.id] = x; });
    lines.forEach((t, i) => { const nb = this.numCheck(t, data); if (nb.length) res[i] = { st: 'no', hard: true, why: 'liczba „' + nb[0] + '” nie występuje w badaniach ani w danych tematu', q: [], from: '' }; });
    const rest = lines.map((t, i) => i).filter((i) => !res[i]); if (!rest.length) return res;
    const A = await AI.json('Jesteś redaktorem naukowym. Nie piszesz tekstów: wskazujesz dowody we fragmentach.', 'FRAGMENTY (id: tekst):\n' + sn.map((x) => x.id + ': ' + x.t).join('\n') + '\n\nLINIE (JSON): ' + JSON.stringify(rest.map((i) => ({ i, t: lines[i] }))) + '\n\nDla każdej linii wskaż id fragmentów, które razem potwierdzają WSZYSTKIE jej twierdzenia, liczby i skutki (1 do 4 id). Gdy żaden fragment tego nie potwierdza: "id":[]. Linia będąca wyłącznie pytaniem do widza lub prośbą (zapisz, wyślij komuś), bez żadnego twierdzenia: "id":["-"]. Zwróć JSON: {"dowody":[{"i":0,"id":["F2","B1.3"]}]}', 1200);
    const ev = {}; for (const e of [].concat((A && A.dowody) || [])) if (e && e.i != null) ev[+e.i] = [].concat(e.id || e.ids || []).map((x) => String(x).trim().toUpperCase()).filter(Boolean);
    const judge = [];
    for (const i of rest) {
      const ids = ev[i], t = lines[i]; if (!ids) { res[i] = { st: 'weak', why: 'recenzent nie odpowiedział o to zdanie', q: [], from: '' }; continue; }
      if (ids.length === 1 && ids[0] === '-') { res[i] = (/\?\s*$/.test(t) || this.CTA.test(t)) && !/\d|%/.test(t) ? { st: 'ok', why: '', q: [], from: '' } : { st: 'weak', why: 'to zdanie brzmi jak twierdzenie, a nie wskazano dowodu', q: [], from: '' }; continue; }
      if (!ids.length) { res[i] = { st: 'no', why: 'nie znalazłem w badaniach ani w danych tematu dowodu na to zdanie', q: [], from: '' }; continue; }
      const got = ids.map((id) => byId[id]).filter(Boolean); if (!got.length) { res[i] = { st: 'weak', why: 'wskazany fragment nie istnieje', q: [], from: '' }; continue; }
      judge.push({ i, linia: t, fragmenty: got.map((g) => g.t), from: [...new Set(got.map((g) => g.from))].join(', ') });
    }
    if (judge.length) {
      const B = await AI.json('Jesteś surowym recenzentem naukowym. Oceniasz wyłącznie parę: linia i fragmenty.', 'Dla każdej pary oceń, czy FRAGMENTY potwierdzają WSZYSTKO, co mówi LINIA: liczby, skutki, przyczyny, grupy, porównania, słowa „zawsze” i „każdy”. wynika=true tylko gdy nic w linii nie wykracza poza fragmenty. Jeśli linia dodaje cokolwiek, czego nie ma we fragmentach (skutek, lata życia, mechanizm, przyczynę, inną grupę), wynika=false, a w polu "dodaje" napisz co. Pary: ' + JSON.stringify(judge.map((x) => ({ i: x.i, linia: x.linia, fragmenty: x.fragmenty }))) + '\nZwróć JSON: {"oceny":[{"i":0,"wynika":true,"dodaje":""}]}', 900);
      const jm = {}; for (const e of [].concat((B && B.oceny) || [])) if (e && e.i != null) jm[+e.i] = e;
      for (const x of judge) { const e = jm[x.i]; res[x.i] = !e ? { st: 'weak', why: 'recenzent nie ocenił tego zdania', q: x.fragmenty, from: x.from } : (e.wynika === true || e.wynika === 'true') ? { st: 'ok', why: '', q: x.fragmenty, from: x.from } : { st: 'no', why: 'dodaje coś, czego nie ma w badaniach: ' + String(e.dodaje || 'skutek lub liczbę').slice(0, 120), q: x.fragmenty, from: x.from }; }
    }
    return res.map((x) => x || { st: 'weak', why: '', q: [], from: '' });
  },
  async statFix(spoken, cards, fixes) { // język statystyki → zwykły polski: jedna poprawka AI tylko dla linii, które go mają (hook ma osobną kontrolę)
    const L = [...spoken.map((t, i) => ({ k: 's', i, t })).slice(1), ...cards.map((c, i) => ({ k: 'c', i, t: c.text }))].filter((x) => this.STAT.test(x.t)); if (!L.length) return { spoken, cards };
    try {
      const j = await AI.json('Jesteś redaktorem tekstów mówionych po polsku.', 'Przepisz każdą linię prostym językiem dla laika: bez słów „metaanaliza”, „korelacja”, „istotny statystycznie”, „efekt”, „związek słaby / średni / silny”. Zamiast tego powiedz, co z tego wynika dla ludzi („wypalali się częściej / tak samo często / rzadziej”). Zachowaj liczby i fakty, niczego nie dodawaj i nie zmieniaj sensu. Karty: WIELKIMI LITERAMI, najwyżej 6 słów. LINIE: ' + JSON.stringify(L.map((x, n) => ({ n, rodzaj: x.k === 'c' ? 'karta' : 'lektor', t: x.t }))) + '\nZwróć JSON: {"linie":[{"n":0,"t":"…"}]}', 900);
      const sp = spoken.slice(), cd = cards.map((c) => Object.assign({}, c));
      for (const e of [].concat((j && j.linie) || [])) { const x = e && L[+e.n]; if (!x) continue; const t = this.clean(String(e.t || ''), x.k === 'c' ? 'card' : 'spoken').t; if (!t || this.STAT.test(t) || (x.k === 'c' && this.wc(t) > 6)) continue; if (x.k === 's') sp[x.i] = t; else cd[x.i].text = t; fixes.add('język statystyki zamieniony na zwykły'); }
      return { spoken: sp, cards: cd };
    } catch (e) { console.warn('uproszczenie języka statystyki nie wyszło', e); return { spoken, cards }; }
  },
  async audit(r, data, o) { // r: {spoken[], cards[{t,text}], caption}; o: {step, hook (już sprawdzony: pomijany), dry (tylko ocena, bez zmian), keep0 (nie usuwaj 1. zdania)} → {spoken, cards, caption, removed, weak, lines, n, ok, fixed, unchecked, mass}
    const step = o.step || (() => {}), hookN = this.nrm(o.hook || ''), items = [], push = (x) => { const t = x.vt || x.t; if (this.wc(t) >= 2 && this.nrm(t) !== hookN) { if (x.k === 'c' && this.wc(t) < 4) x.local = true; items.push(x); } }; // karta do 3 słów to etykieta: sprawdzam tylko liczby, bez recenzenta
    r.spoken.forEach((t, i) => push({ k: 's', i, t })); r.cards.forEach((c, i) => push({ k: 'c', i, t: c.text }));
    const skip = (ln) => /^[^\p{L}#]*(?:źr[oó]d[łl]\p{L}*\s*:|dla zainteresowanych)|^\s*#/iu.test(ln), capL = String(r.caption || '').split('\n').map((ln) => (skip(ln) ? [ln] : ln.split(/(?<=[.!?])\s+/)));
    capL.forEach((a, li) => { if (a.length === 1 && skip(a[0])) return; a.forEach((sn, si) => { const vt = sn.replace(/[\p{Extended_Pictographic}️‍]/gu, '').trim(); if (this.wc(vt) >= 4) push({ k: 'p', li, si, t: sn, vt }); }); });
    const run = async (arr) => { let out = []; for (let i = 0; i < arr.length; i += 20) out = out.concat(await this.verify(arr.slice(i, i + 20).map((x) => x.vt || x.t), data)); return out; };
    let unchecked = false, fixed = 0;
    items.filter((x) => x.local).forEach((x) => { const nb = this.numCheck(x.t, data); x.v = nb.length ? { st: 'no', hard: true, why: 'liczba „' + nb[0] + '” nie występuje w badaniach', q: [], from: '' } : { st: 'ok', why: 'krótka etykieta: sprawdzono tylko liczby', q: [], from: '' }; });
    const jr = items.filter((x) => !x.local);
    try { const v = await run(jr); jr.forEach((x, i) => { x.v = v[i]; }); } catch (e) { console.warn('kontrola prawdy: AI nie odpowiedziało', e); unchecked = true; jr.forEach((x) => { const nb = this.numCheck(x.vt || x.t, data); x.v = nb.length ? { st: 'no', hard: true, why: 'liczba „' + nb[0] + '” nie występuje w badaniach', q: [], from: '' } : { st: 'weak', why: 'kontrola AI nie odpowiedziała', q: [], from: '' }; }); }
    const bad = items.filter((x) => x.v.st !== 'ok');
    if (bad.length && !unchecked && !o.dry) {
      step(0.95, 'poprawiam zdania bez dowodu (' + bad.length + ')');
      try {
        const j = await AI.json('Jesteś redaktorem tekstów mówionych po polsku. Piszesz wyłącznie to, co wynika z DANE.', 'DANE (JSON): ' + JSON.stringify(data) + '\n\nPoniższe linie rolki NIE mają potwierdzenia w DANE (powód przy każdej). Przepisz każdą tak, by KAŻDE twierdzenie, liczba i skutek wynikały dosłownie z DANE. Zachowaj rytm, długość i rolę linii (karty: WIELKIMI LITERAMI, najwyżej 6 słów). Nie wymyślaj skutków, liczb ani porównań. Jeśli linii nie da się oprzeć na DANE, zwróć dla niej "". LINIE: ' + JSON.stringify(bad.map((x, n) => ({ n, rodzaj: x.k === 'c' ? 'karta' : x.k === 'p' ? 'opis' : 'lektor', t: x.vt || x.t, powod: x.v.why }))) + '\nZwróć JSON: {"linie":[{"n":0,"t":"…"}]}', 1400);
        const ch = [];
        for (const e of [].concat((j && j.linie) || [])) { const x = e && bad[+e.n]; if (!x) continue; const t = this.clean(String(e.t || ''), x.k === 'c' ? 'card' : x.k === 's' ? 'spoken' : 'x').t; if (!t || (x.k === 'c' && this.wc(t) > 6) || this.nrm(t) === this.nrm(x.vt || x.t)) continue; x.t2 = t; ch.push(x); }
        if (ch.length) { step(0.97, 'sprawdzam poprawione zdania'); const v2 = await run(ch.map((x) => ({ t: x.t2 }))); ch.forEach((x, i) => { if (v2[i].st === 'ok') { x.t = x.t2; if (x.vt) x.vt = x.t2; x.v = v2[i]; x.fixed = true; fixed++; } }); }
      } catch (e) { console.warn('poprawka zdań bez dowodu nie wyszła', e); }
    }
    const soft = jr.filter((x) => x.v.st === 'no' && !x.v.hard).length, mass = soft > Math.ceil(jr.length * 0.4); // gdy „brak dowodu” dotyczy większości zdań, to raczej zawiodła kontrola niż tekst: nic nie usuwam, ostrzegam
    const removed = [], weak = [], sp = r.spoken.slice(), cd = r.cards.map((c) => Object.assign({}, c)), cap = capL.map((a) => a.slice()), lines = [];
    for (const x of items) {
      const st = x.v.st, txt = x.vt || x.t, rm = st === 'no' && !o.dry && (x.v.hard || !mass) && !(o.keep0 && x.k === 's' && x.i === 0);
      lines.push({ k: x.k, t: txt, st, why: x.v.why || '', q: (x.v.q || [])[0] || '', from: x.v.from || '', fixed: !!x.fixed });
      if (o.dry) continue;
      if (x.k === 's') { if (x.fixed) sp[x.i] = x.t; if (rm) { sp[x.i] = null; removed.push(txt); } } else if (x.k === 'c') { if (x.fixed) cd[x.i].text = x.t; if (rm) { cd[x.i] = null; removed.push(txt); } } else { if (x.fixed) cap[x.li][x.si] = x.t; if (rm) { cap[x.li][x.si] = null; removed.push(txt); } }
      if ((st === 'weak' && !x.fixed && !unchecked) || (st === 'no' && !rm)) weak.push(txt);
    }
    if (o.dry) items.forEach((x) => { if (x.v.st !== 'ok') weak.push(x.vt || x.t); });
    const orig = String(r.caption || '').split('\n'), caption = o.dry ? r.caption : cap.map((a, li) => (orig[li].trim() ? a.filter((s) => s != null).join(' ') : '')).filter((s, li) => s.trim() || !orig[li].trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    return { spoken: sp.filter((s) => s != null), cards: cd.filter(Boolean), caption, removed, weak: [...new Set(weak)], lines, n: items.length, ok: lines.filter((l) => l.st === 'ok').length, fixed, unchecked, mass };
  },
  srcN(s) { const t = String(s || ''); return Math.max((t.match(/\b(?:DOI|PMID)\b/gi) || []).length, (t.match(/(?<![\d.])(?:19|20)\d{2}(?![\d])/g) || []).length); }, // ile źródeł wymieniono (grubo: DOI/PMID albo lata)
  stripSrc(c) { return String(c || '').split('\n').filter((ln) => !/^\s*(?:📚\s*)?[zź]r[oó]d[łl]\p{L}*\s*:/iu.test(ln)).join('\n').replace(/\n{3,}/g, '\n\n').trim(); },
  cardSafe(e, data) { const c = this.cardOf(e); return c && !this.STAT.test(c) && !this.numCheck(c, data).length ? c : ''; }, // karta hooka na ekran: bez języka statystyki i bez liczb spoza DANE
  srcManual(it, d) { return !!(d.src && d.src !== d.srcAuto && d.src !== (it.src || '')); }, // źródło wpisane ręcznie wygrywa; automatyczne (z poprzedniego pisania) jest liczone od nowa
  baseSrc(it, d) { const ev = this.EVID[it.topicId || it.id] || {}; return this.srcManual(it, d) ? d.src : (it.src || ev.src || ''); },
  sample(it) { // wzór: pierwsza gotowa rolka z pomysłów (inny temat), w przeciwnym razie wbudowany
    const r = ((SYNC.ideas && SYNC.ideas.items) || []).find((x) => x.id !== it.id && x.spoken && x.spoken.length >= 4 && x.cards && x.cards.length >= 4);
    const s = r ? { hook: r.hook || r.spoken[0], spoken: r.spoken, cards: r.cards } : this.SAMPLE;
    return { hook: this.noDot(s.hook), spoken: s.spoken.map((l) => this.noDot(l)), cards: s.cards.map((c) => ({ t: c.t, text: String(c.text).replace(/[.]+$/, '') })) };
  },
  noDot(s) { return String(s || '').trim().replace(/[.…]+$/, '').trim(); },

  // czyszczenie tekstu z AI do wymagań marki; zwraca teksty i listę poprawek (pokazywaną autorowi)
  clean(s, kind) {
    let t = String(s || '').replace(/\s*[—–]\s*/g, ', ').replace(/\s+/g, ' ').trim(); const fx = [];
    if (/(?<![\p{L}])naprawd[eę](?![\p{L}])/iu.test(t)) { t = t.replace(/\s*(?<![\p{L}])naprawd[eę](?![\p{L}]),?/giu, '').replace(/^\s+/, ''); fx.push('usunięte „naprawdę”'); }
    if (kind === 'spoken' || kind === 'card') { const n = t.replace(/[.…]+$/, '').trim(); if (n !== t) fx.push('kropka na końcu'); t = n; }
    if (kind === 'card') t = t.toLocaleUpperCase('pl').replace(/(\d)\s+S\b/g, '$1 s').replace(/(\d)\s+MIN\b/g, '$1 min');
    return { t, fx };
  },

  // uwagi do tekstu (używane w Flow.parse): zwraca [{lv, text}]
  check(x) {
    const out = [], all = [x.hook, ...x.spoken, ...x.cards.map((c) => c.text), x.caption].join(' \n ');
    for (const p of this.capIssues(x)) out.push(p);
    if (/\{\{[^}]*\}\}/.test(all)) out.push({ lv: 'bad', text: 'W tekście zostało miejsce do uzupełnienia {{…}} (brakująca liczba lub dana). Wpisz prawdziwą wartość ze źródła albo usuń zdanie.' });
    const hit = []; for (const [re, name] of this.FORBID) if (re.test(all)) hit.push(name); if (hit.length) out.push({ lv: 'warn', text: 'Zakazane w tej marce: ' + hit.join(', ') + '. Zamień na inne słowo.' });
    if (/(pamiętaj o tym|zapisz się i obserwuj|dowiedz się więcej|to bardzo ważne|jak widać)/i.test(x.spoken.join(' '))) out.push({ lv: 'warn', text: 'Wata w lektorze („pamiętaj o tym”, „obserwuj mnie” itp.): zamień na konkret albo jedną prośbę (zapisz / wyślij komuś).' });
    if (this.ANTI.test(x.spoken.join('. '))) out.push({ lv: 'warn', text: 'Wygląda na antytezę „nie X, tylko Y”. Powiedz wprost, co jest prawdą.' });
    const say = x.spoken.join(' | ') + ' | ' + x.cards.map((c) => c.text).join(' | ');
    if (this.STAT.test(say)) out.push({ lv: 'warn', text: 'Język statystyki w lektorze lub na ekranie („związek słaby / średni”, „korelacja”, „istotny”, „metaanaliza”). Widz tego nie zrozumie: powiedz, co z tego wynika („wypalali się częściej / tak samo często / rzadziej”).' });
    if (/przestani[ea]\s+dbani/i.test(say)) out.push({ lv: 'warn', text: 'Kalka z angielskiego („przestanie dbania”). Po polsku: „przestaje ci zależeć”.' });
    if (/(sprawd[źz]|zbadaj|oce[ńn]|zmierz|okre[śs]l)[,:]?\s+(kt[óo]r\p{L}*|jak\p{L}*|czy|ile|co)\s/iu.test(x.spoken.slice(-2).join(' '))) out.push({ lv: 'warn', text: 'Wezwanie, którego widz nie wykona („sprawdź, która…”: skąd ma to wiedzieć?). Podaj jak, albo zamień na jedną prostą prośbę: wyślij komuś, zapisz.' });
    if (this.HELLO.test(x.hook) || this.HELLO.test(x.spoken[0] || '')) out.push({ lv: 'warn', text: 'Rolka zaczyna się od powitania lub zapowiedzi. Zacznij od zdania, które normalnie padłoby w szóstej sekundzie.' });
    if (/[—–]/.test([x.hook, ...x.spoken, ...x.cards.map((c) => c.text)].join(' '))) out.push({ lv: 'warn', text: 'Długi myślnik w tekście mówionym lub na ekranie: zamień na przecinek.' });
    if ([...x.spoken, ...x.cards.map((c) => c.text)].some((l) => /[.…]$/.test(l))) out.push({ lv: 'warn', text: 'Kropka na końcu zdania w tekście mówionym lub na ekranie (kropki tylko w opisie).' });
    const long = x.cards.filter((c) => this.wc(c.text) > 6).length; if (long) out.push({ lv: 'warn', fixCards: true, text: long + ' ' + (long === 1 ? 'karta ma' : long < 5 ? 'karty mają' : 'kart ma') + ' więcej niż 6 słów (czytelność z wyciągniętej ręki). To nie blokuje zatwierdzenia: przy budowie rolki skrócę je same.' });
    if (x.hashtags.length && x.hashtags.length !== 3) out.push({ lv: 'warn', text: 'Marka trzyma 3 hashtagi, jest ' + x.hashtags.length + '.' });
    return out;
  },
  wc(s) { return (String(s || '').match(/\S+/g) || []).length; },
  // karta na ekran z linii lektora (v0.36): do 6 słów, WIELKIMI LITERAMI, zaczyna od zdania z liczbą, nie kończy się na „i”, „że”, „się”
  CARD_TAIL: /^(i|a|w|z|o|u|na|do|że|bo|czy|co|się|to|jak|ale|lub|oraz|od|po|dla|ze|we|nie|by|który|która|które)$/i,
  cardCut(s, max) { // karta ≤max słów z długiego zdania: zaczyna od klauzuli z liczbą (z krótkim kontekstem przed nią), nie kończy na spójniku
    max = max || 6; const raw = String(s || '').replace(/[„”"]/g, '').replace(/\s+/g, ' ').trim(); if (!raw) return '';
    const cl = raw.split(/(?<=[,:;])\s+/).map((c) => c.trim()).filter(Boolean); let at = Math.max(0, cl.findIndex((c) => /\d/.test(c))), out = [];
    if (at > 0) { const dw = cl[at].split(/\s+/).length; if (dw <= 2) { out = cl[at - 1].split(/\s+/).slice(-(max - dw)); while (out.length > 1 && this.CARD_TAIL.test(out[0])) out.shift(); } }
    for (let i = at; i < cl.length; i++) { const w = cl[i].split(/\s+/); if (out.length && out.length + w.length > max) break; out = out.concat(w); if (out.length >= max) break; }
    out = out.slice(0, max); while (out.length > 2 && this.CARD_TAIL.test(out[out.length - 1].replace(/[.,;:!?…]+$/, ''))) out.pop();
    return out.join(' ').replace(/[.,;:!?…]+$/, '').toLocaleUpperCase('pl-PL');
  },
  // ocena hooka 0-100 (skill ig-reel: długość, konkret, stawka, front, adres); wybiera hook z kodu, nie z „wyboru” modelu
  scoreHookParts(t) { // pięć testów 0-100 (L długość, K konkret, S stawka, F front, A adres) i wynik
    t = String(t || '').trim(); const w = this.wc(t), ws = t.split(/\s+/);
    if (this.HELLO.test(t) || this.STAT.test(t)) return { L: 0, K: 0, S: 0, F: 0, A: 0, w, total: 0 };
    const L = w < 5 ? 60 : w <= 7 ? 100 : w <= 9 ? 80 : w <= 12 ? 60 : w <= 14 ? 40 : 20;
    const K = /\d/.test(t) ? 100 : /(?<![\p{L}])(dwa|dwie|dwóch|trzy|trzech|jeden|jedna|jedno|pierwsz\p{L}*)(?![\p{L}])/iu.test(t) ? 60 : 20;
    const st = /(nikt ci nie mówi|wypal|strat|koszt|błąd|błęd|ryzyk|kradn|niszcz|szkodz|zabij|marnuj|boli|sekret|kłamst|pułapk|myl)/i, S = st.test(t) ? 100 : 40;
    const first3 = ws.slice(0, 3).join(' '), first6 = ws.slice(0, 6).join(' '), F = (/\d/.test(first3) || st.test(first3)) ? 100 : (/\d/.test(first6) || st.test(first6)) ? 70 : 40;
    const A = /(?<![\p{L}])(ty|ci|cię|cie|tobie|twoj\p{L}*|wasz\p{L}*|perfekcjonist\p{L}*|biegac\p{L}*|początkując\p{L}*)(?![\p{L}])/iu.test(t) ? 100 : /(?<![\p{L}])(mój|moja|moje|robiłem|robiłam)(?![\p{L}])/iu.test(t) ? 70 : 40;
    return { L, K, S, F, A, w, total: Math.max(0, Math.round((L + K + S + F + A) / 5) - (S < 100 && A < 100 ? 20 : 0)) }; // bez stawki i bez adresu = goły temat
  },
  scoreHook(t) { return this.scoreHookParts(t).total; },
  hookFails(t) { // czego brakuje do 100/100 (po polsku, także jako polecenie dla AI)
    const p = this.scoreHookParts(t), o = [];
    if (this.HELLO.test(String(t).trim())) return ['zacznij od sedna, nie od powitania'];
    if (this.STAT.test(String(t))) return ['język statystyki (korelacja, metaanaliza, efekt, związek słaby): powiedz po ludzku, co z tego wynika'];
    if (p.L < 100) o.push(p.w < 5 ? 'za krótki: ma być 5 do 7 słów' : 'za długi: skróć do 5 do 7 słów');
    if (p.K < 100) o.push('brak liczby zapisanej cyfrą (weź ją z DANE)');
    if (p.S < 100) o.push('brak słowa stawki, które wynika z DANE (np. wypala, błąd, ryzyko, kradnie, boli, sekret, pułapka, myli)');
    if (p.F < 100) o.push('liczba albo słowo stawki muszą paść w pierwszych 3 słowach');
    if (p.A < 100) o.push('brak zwrotu do widza (ty, cię, ci, twój albo nazwa grupy, np. „Perfekcjonisto”)');
    return o;
  },
  cardOf(e) { const c = this.clean(String(e || '').trim(), 'card').t; return c && this.wc(c) <= 6 ? c : ''; }, // tekst hooka na ekran: tylko podany przez model i do 6 słów, inaczej zostaje karta z tekstu
  hookFix(t) { // naprawa bez AI: „co wypala” → „co cię wypala” (dodaje adres, gdy to jedyny brak)
    const s = String(t || '').trim(), a = s.replace(/(?<![\p{L}])co\s+(wypala|kosztuje|kradnie|niszczy|marnuje|boli|myli)(?![\p{L}])/iu, 'co cię $1').replace(/(?<![\p{L}])co\s+szkodzi(?![\p{L}])/iu, 'co ci szkodzi'); return a !== s && this.scoreHook(a) > this.scoreHook(s) ? a : s;
  },
  bestOf(list) { let b = null; for (const x of list) if (!b || x.score > b.score) b = x; return b; }, // najwyższy wynik; remis: wcześniejszy na liście
  async optimizeHook(sys, data, pool, o) { // pula kandydatów → do 2 rund poprawek wyniku → DOWÓD w badaniach (hook bez dowodu nie wygra); wybór najwyższego wyniku KODEM spośród sprawdzonych
    const mk = (t, s, f) => { const tt = this.clean(String(t || '').trim(), 'spoken').t; if (!tt) return null; const fx = this.hookFix(tt); return { t: fx, s: this.cardSafe(s, data), f: String(f || '').replace(/^\d+\s*/, '').split(':')[0].trim(), score: this.scoreHook(fx) }; };
    const add = (x) => { if (x && !pool.some((p) => p.t.toLowerCase() === x.t.toLowerCase())) pool.push(x); };
    const RULES = 'Każdy hook musi mieć naraz: (1) 5 do 7 słów, (2) liczbę zapisaną cyfrą wziętą z DANE (np. liczba badań lub osób), (3) słowo stawki, ale PRAWDZIWE: tylko skutek, który mówią DANE (np. „wypala”, gdy badania mówią o wypaleniu), bez zmyślonych strat, lat życia, procentów i pieniędzy, (4) liczbę lub słowo stawki w pierwszych 3 słowach, (5) zwrot do widza: ty, cię, ci, twój albo nazwę grupy (np. „Perfekcjonisto”). Każde twierdzenie w hooku musi mieć dosłowne potwierdzenie w DANE, inaczej hook odpada po kontroli. Bez powitania i bez języka statystyki (korelacja, metaanaliza, efekt).';
    const ask = async (n, extra, max) => { const j = await AI.json(sys, 'DANE (JSON): ' + JSON.stringify(data) + '\n' + (o.angle ? 'KĄT: ' + o.angle + '\n' : '') + (o.avoid && o.avoid.length ? 'NIE POWTARZAJ hooków: ' + o.avoid.map((s) => '„' + s + '”').join(', ') + '\n' : '') + '\nZADANIE: napisz ' + n + ' hooków (każdy z innej formuły) do rolki o tym temacie. ' + RULES + (extra || '') + '\nZwróć JSON: {"hooki":[{"formula":"nazwa formuły","tekst":"hook","ekran":"do 6 słów na ekran"}]}\nFormuły:\n' + this.FORMULAS, max); [].concat(j.hooki || []).forEach((x) => add(mk(x.tekst || x.hook, x.ekran, x.formula))); };
    pool.filter((x) => x.f === 'z banku pomysłów').forEach((x) => { x.v = { st: 'ok', why: 'hook z banku pomysłów, zatwierdzony przez autora', q: [], from: 'zatwierdzony przez autora' }; });
    let best = this.bestOf(pool);
    for (let round = 0; round < 2 && (!best || best.score < 100); round++) {
      o.step(0.2 + round * 0.05, 'poprawiam hook (najlepszy ' + (best ? best.score : 0) + '/100)');
      try { await ask(8, ' Wzór poprawnego hooka: „Perfekcjonisto, 43 badania sprawdziły, co cię wypala”. ' + (best ? 'Najlepszy dotąd: „' + best.t + '” = ' + best.score + '/100; brakuje: ' + this.hookFails(best.t).join('; ') + '.' : ''), 900); } catch (e) { console.warn('poprawa hooka nie wyszła', e); }
      best = this.bestOf(pool);
    }
    const vet = async (n) => {
      const c = pool.filter((x) => !x.v).sort((a, b) => b.score - a.score).slice(0, n); if (!c.length) return; let v;
      try { v = await this.verify(c.map((x) => x.t), data); } catch (e) { console.warn('kontrola hooków: AI nie odpowiedziało', e); v = c.map((x) => { const nb = this.numCheck(x.t, data); return nb.length ? { st: 'no', hard: true, why: 'liczba „' + nb[0] + '” nie występuje w badaniach ani w danych tematu', q: [], from: '' } : { st: 'weak', why: 'kontrola AI nie odpowiedziała', q: [], from: '' }; }); }
      c.forEach((x, i) => { x.v = v[i]; });
    };
    const win = () => this.bestOf(pool.filter((x) => x.v && x.v.st === 'ok'));
    o.step(0.3, 'sprawdzam hooki w badaniach'); await vet(4); let w = win();
    if (!w) { o.step(0.32, 'sprawdzam kolejne hooki'); await vet(4); w = win(); }
    if (!w) { o.step(0.34, 'hooki bez dowodu odpadły: piszę nowe z faktów'); try { await ask(6, ' TRYB DOWODOWY: oprzyj każdy hook na jednym konkretnym fakcie z DANE (liczba badań albo osób, wynik). Pytanie do widza też jest dobre. Żadnego skutku, którego nie ma w DANE.', 800); } catch (e) { console.warn('hooki z faktów nie wyszły', e); } await vet(6); w = win(); }
    return w || this.bestOf(pool.filter((x) => x.v && x.v.st === 'weak')) || null;
  },

  // ── Główna procedura: plan → skrypt → kontrola i rozwinięcie → czyszczenie ──
  // kąty kolejnych wersji („Generuj w inny sposób”): każda wersja bierze inny, kod pilnuje, żeby się nie powtarzały
  SEEDS: ['mit: zacznij od powszechnego przekonania i pokaż, co mówią badania', 'pytanie do widza, na które odpowiedź jest w badaniach', 'liczby od razu: ile badań i osób, a dopiero potem wniosek', 'dobra i zła wiadomość z jednego badania', 'scena z życia widza (praca, siłownia, wieczór po treningu), a potem badanie', 'porównanie dwóch grup z badania: kto częściej, kto rzadziej'],
  async write(it, d, o) { // o: {dur, hint, res (gotowe badania), variant (0 = pierwsza wersja, 1+ = inny sposób), avoid:{hooks,kat}, step(p, txt)}
    const dur = o.dur, words = Math.round(dur * 2.5), step = o.step || (() => {}), hint = o.hint ? '\nWSKAZÓWKI AUTORA (mają pierwszeństwo przed Twoimi pomysłami, ale nie zwalniają z zasad): ' + o.hint : ''; const must = String(o.must || '').trim() ? '\nOBOWIĄZKOWO W OPISIE POSTA (wpisz każdy fakt zgrabnie, w osobnej linii z ikoną emoji na początku; nie zmieniaj liczb, nazwisk ani nazw): ' + String(o.must).trim().split(/\r?\n/).join(' | ') : '';
    // 0. badania: szukamy w Europe PMC (recenzowane, najpierw metaanalizy i przeglądy); gotowe wyniki z poprzedniego razu nie kosztują nic
    let res = o.res && (o.res.status === 'ok' || o.res.status === 'empty') ? o.res : null;
    if (!res) { step(0.05, 'szukam badań'); try { res = await this.research(it, d, { q: (o.res && o.res.q) || d.q, step }); } catch (e) { res = { q: '', ts: Date.now(), status: 'error', err: errText(e), items: [] }; } }
    const data = this.data(it, d, res), ex = this.sample(it), sys = this.SYS + '\n' + this.STRUCT, avoid = o.avoid || {}, angle = o.variant ? this.SEEDS[(o.variant - 1) % this.SEEDS.length] : '';
    const var2 = (angle ? '\nKĄT TEJ WERSJI (obowiązkowy): ' + angle : '') + (avoid.hooks && avoid.hooks.length ? '\nNIE POWTARZAJ poprzednich wersji: hooki ' + avoid.hooks.map((s) => '„' + s + '”').join(', ') + (avoid.kat && avoid.kat.length ? '; kąty: ' + avoid.kat.join(' | ') : '') + '. Napisz INNĄ wersję: inny hook (inna formuła), inny kąt i inne zdania, na tych samych faktach.' : '');
    // 1. plan: kąt, 6 hooków z różnych formuł (kod ocenia je w 5 testach), które fakty wolno użyć, czego brakuje
    step(0.14, 'plan: kąt i hooki');
    let plan = null;
    try {
      plan = await AI.json(sys, 'DANE (JSON): ' + JSON.stringify(data) + hint + var2 + '\n\nKROK 1 z 2: zaplanuj rolkę na ok. ' + dur + ' s. Zwróć JSON:\n{"kat":"jedno zdanie: nieoczywisty kąt, mit, pytanie albo spór wynikający z DANE","hooki":[{"formula":"numer i nazwa formuły","tekst":"hook","ekran":"do 6 słów na ekran"}],"wybor":0,"fakty":["do 6 twierdzeń, które wolno użyć, każde z DANE, przy liczbie dopisz źródło z DANE"],"pojecia":["żargon do objaśnienia w tekście, jeśli jest"],"brak":["tylko sceny lub ujęcia, które autor musi nagrać; NIE liczby ani źródła"]}\nDokładnie 6 hooków, z 6 RÓŻNYCH formuł. Każdy hook ma mieć naraz: 5 do 7 słów, liczbę cyfrą z DANE, słowo stawki, ale tylko PRAWDZIWE, czyli wynikające z DANE (np. wypala, błąd, ryzyko, boli, sekret, pułapka, myli: bez zmyślonych skutków, lat życia, procentów i strat), liczbę lub stawkę w pierwszych 3 słowach i zwrot do widza (ty, cię, ci, twój albo nazwa grupy, np. „Perfekcjonisto”). Każde twierdzenie ma mieć potwierdzenie w DANE. Wzór: „Perfekcjonisto, 43 badania sprawdziły, co cię wypala”. Formuły:\n' + this.FORMULAS, 1800);
    } catch (e) { console.warn('plan AI nie wyszedł, piszę bez planu', e); }
    const mkHook = (x) => { const t = this.hookFix(this.clean(String(x.tekst || x.hook || '').trim(), 'spoken').t); return t ? { f: String(x.formula || '').replace(/^\d+\s*/, '').split(':')[0].trim(), t, s: this.cardSafe(x.ekran, data), score: this.scoreHook(t) } : null; };
    const pool = []; for (const x of (plan && plan.hooki) || []) { const k = mkHook(x); if (k && !pool.some((p) => p.t.toLowerCase() === k.t.toLowerCase())) pool.push(k); }
    const bank = !o.variant && it.hook ? mkHook({ tekst: it.hook, formula: 'z banku pomysłów' }) : null; if (bank && !pool.some((p) => p.t.toLowerCase() === bank.t.toLowerCase())) pool.push(bank);
    const best = (await this.optimizeHook(sys, data, pool, { step, angle, avoid: avoid.hooks })) || null, hooks = pool.filter((x) => !x.v || x.v.st !== 'no').sort((a, b) => b.score - a.score).slice(0, 6), hook = best ? best.t : (d.hook || it.hook || '');
    // 2. skrypt z rozpiską ról i czasów
    step(0.4, 'skrypt z rozpiską czasu');
    const ask = (extra) => AI.json(sys, 'DANE (JSON): ' + JSON.stringify(data) + hint + var2 + must + '\nPLAN (z kroku 1): ' + JSON.stringify({ kat: plan && plan.kat || '', hook, fakty: plan && plan.fakty || [], pojecia: plan && plan.pojecia || [] }) + (o.base ? '\nWERSJA GŁÓWNA AUTORA (punkt wyjścia: zachowaj jej zdania, które wynikają z DANE, i dopracuj resztę: jasność, rytm, hook; nie dodawaj niczego spoza DANE): ' + JSON.stringify(o.base) : '') + '\nWZÓR STRUKTURY I RYTMU (inny temat: nie kopiuj treści ani liczb): ' + JSON.stringify(ex)
      + '\n\nKROK 2 z 2: napisz pełną rolkę na ' + dur + ' s. Mówione razem ok. ' + words + ' słów (od ' + Math.round(words * 0.85) + ' do ' + Math.round(words * 1.15) + '), czyli 7 do 9 zdań. Zwróć JSON:\n{"spoken":[{"rola":"HOOK","text":"…"},{"rola":"STAWKA","text":"…"},{"rola":"TRESC","text":"…"},{"rola":"TRESC","text":"…"},{"rola":"TRESC","text":"…"},{"rola":"PUENTA","text":"…"}],"cards":[{"t":0,"text":"WIELKIMI LITERAMI, max 6 słów"}],"caption":"opis posta w układzie: linia 1 = zaczepka budząca ciekawość (do 120 znaków, z innymi słowami niż hook i bez zdań z lektora czy kart); pusta linia; 👇 Dla zainteresowanych (tego nie ma w rolce):; 3 do 5 linii, każda z ikoną emoji na początku, każda to SZCZEGÓŁ z DANE nieobecny w mówionym tekście i na kartach (rodzaj badania, kogo badano, jak mierzono, liczby spoza rolki, ograniczenia); pusta linia; jedna linia wezwania z 💬 innymi słowami niż puenta rolki","hashtags":["trzy bez #"],"todo":["tylko sceny lub ujęcia do nagrania"]}\n'
      + 'Wymagania: opis posta NIE powtarza zdań lektora ani kart (zaczepka i szczegóły są inne niż w rolce). Pierwsze zdanie = dokładnie wybrany hook. Role w kolejności: HOOK, STAWKA, 3 do 4 razy TRESC, PUENTA; ostatnie zdanie wraca do słowa z hooka (pętla). Zdań TRESC ma być tyle, ile jest beatów, każde z konkretem z DANE albo PLANU. Karty: 6 do 8, czasy w sekundach rosnące od 0, ostatnia najpóźniej ' + (dur - 2) + ' s, jedna karta na beat, pierwsza to hook albo nazwa zjawiska, ostatnia to hasło pętli. Opis: pierwsza linia = hook (musi przeżyć ucięcie „… więcej”), 2 do 4 krótkich zdań, jedno wezwanie, 2 do 3 emotikony, linia „Źródło: …” z pola zrodlo z DANE, jeśli jest; kropki w opisie dozwolone. Hashtagi dokładnie 3. W todo wpisz wyłącznie sceny lub ujęcia do nagrania (nie liczby i nie źródła: te sprawdza kod). Każde zdanie musi wynikać z DANE: nie dopisuj skutków ani liczb.' + (extra || ''), 3000);
    let j = await ask(''); let r = this.shape(j, dur, hook), bad = this.defects(r, words, dur);
    // 3. kontrola długości i zasad: jedno rozwinięcie z konkretną listą braków
    if (bad.length) {
      step(0.72, 'rozwijam: ' + bad[0]);
      try { const j2 = await ask('\nPOPRAWKA: poprzednia wersja jest za słaba: ' + bad.join('; ') + '. Oto ona: ' + JSON.stringify(j) + '\nZachowaj hook i fakty, dopisz brakujące beaty i napisz pełną wersję od nowa według wymagań.'); const r2 = this.shape(j2, dur, hook); if (this.defects(r2, words, dur).length <= bad.length && r2.spoken.length >= r.spoken.length) { r = r2; bad = this.defects(r, words, dur); } } catch (e) { console.warn('rozwinięcie nie wyszło', e); }
    }
    step(0.92, 'czyszczenie wg zasad marki');
    const fixes = new Set(), cl = (arr, k) => arr.map((s) => { const c = this.clean(s, k); c.fx.forEach((f) => fixes.add(f)); return c.t; }).filter(Boolean);
    let spoken = cl(r.spoken, 'spoken'), cards = r.cards.map((c) => { const q = this.clean(c.text, 'card'); q.fx.forEach((f) => fixes.add(f)); return { t: c.t, text: q.t }; }).filter((c) => c.text);
    // hook wybrany kodem (najwyższy wynik w 5 testach, po kontroli prawdy) jest pierwszym zdaniem i pierwszą kartą: model nie może go po cichu zmienić
    if (best && best.t) { const first = spoken[0] || ''; if (first.toLowerCase() !== best.t.toLowerCase()) { if (!first || this.wc(first) <= 12) spoken[0] = best.t; else spoken.unshift(best.t); } if (best.s) { if (cards.length && cards[0].t <= 1) cards[0].text = best.s; else cards.unshift({ t: 0, text: best.s }); } }
    { const sp2 = []; spoken.forEach((t, i) => { if (i > 0 && sp2.some((u) => this.dupOf(u, t))) { fixes.add('usunięta powtórka: „' + t.slice(0, 50) + (t.length > 50 ? '…' : '') + '”'); return; } sp2.push(t); }); spoken = sp2; const cd2 = []; cards.forEach((c, i) => { if (i > 0 && cd2.some((u) => this.nrm(u.text) === this.nrm(c.text))) return; cd2.push(c); }); cards = cd2; }
    step(0.93, 'upraszczam język statystyki');
    ({ spoken, cards } = await this.statFix(spoken, cards, fixes));
    // PRAWDA (v0.34): każde zdanie lektora, każda karta i zdanie opisu musi mieć dowód w DANE; bez dowodu: przepisanie, a gdy się nie da, usunięcie
    step(0.94, 'sprawdzam każde zdanie w badaniach');
    const A = await this.audit({ spoken, cards, caption: this.stripSrc(String(r.caption || '').replace(/\s*[—–]\s*/g, ', ')) }, data, { step, hook: spoken[0] || hook, keep0: true });
    spoken = A.spoken; cards = A.cards; A.removed.forEach((t) => fixes.add('usunięte zdanie bez dowodu: „' + t.slice(0, 60) + (t.length > 60 ? '…' : '') + '”')); if (A.fixed) fixes.add('przepisane zdania bez dowodu: ' + A.fixed);
    const fin = spoken[0] || hook, parts = this.scoreHookParts(fin), caption = this.capFix(A.caption, data.zrodlo), bad2 = this.defects({ spoken, cards, roles: r.roles, caption }, words, dur), has = (t) => [fin, ...spoken, ...cards.map((c) => c.text), caption].join(' \n ').toLowerCase().includes(String(t).toLowerCase());
    // ostrzeżenia: tylko takie, z którymi autor może coś zrobić (nic z surowych próśb modelu)
    const warn = [];
    if (res.status !== 'ok') warn.push({ lv: 'warn', text: 'Baza badań: ' + (res.status === 'empty' ? 'brak wyników dla „' + res.q + '”, zmień zapytanie' : res.status === 'noquery' ? res.err : 'niedostępna (' + res.err + ')') + '. Tekst oparty tylko na faktach pomysłu.' });
    if (A.unchecked) warn.push({ lv: 'warn', text: 'Kontrola prawdy nie odpowiedziała (AI niedostępne): liczby sprawdził kod, ale zdania NIE zostały sprawdzone w badaniach. Kliknij „✓ Sprawdź zdania w badaniach”, gdy AI wróci.' });
    if (A.mass) warn.push({ lv: 'warn', text: 'Kontrola AI nie potwierdziła ' + (A.n - A.ok) + ' z ' + A.n + ' zdań, więc niczego nie usunąłem (to zwykle pomyłka kontroli albo brak pracy o tym temacie). Co zrobić: 1) w ramce „Badania do tekstu” kliknij „🔎 Szukaj badań” i zaznacz prace, 2) kliknij „✓ Sprawdź zdania w badaniach”, 3) zdania ze znakiem ✗ lub ⚠ w panelu „Dowody” oceń sam: obok widać fragment badania. Liczby i język statystyki sprawdza kod, tu nie ma pomyłki.' });
    if (best && best.v && best.v.st === 'weak') warn.push({ lv: 'warn', s: fin, text: 'Hook nie ma pewnego dowodu w badaniach („' + fin + '”): ' + (best.v.why || 'brak oceny') + '. Wybierz inny z listy wariantów albo przepisz.' });
    if (!A.mass) A.weak.forEach((t) => warn.push({ lv: 'warn', s: t, text: 'Zdanie bez pewnego dowodu: „' + t + '”. Zmień je albo usuń (przycisk „🛠 Popraw zdania bez dowodu” zrobi to za Ciebie).' }));
    const hv = best && best.v ? best.v : null, proofs = [...(best ? [{ k: 'h', t: fin, st: hv ? hv.st : 'weak', why: hv ? hv.why : '', q: (hv && hv.q && hv.q[0]) || '', from: (hv && hv.from) || '', fixed: false }] : []), ...A.lines], shots = [...new Set([...(plan && plan.brak || []), ...r.todo].map((s) => String(s).trim()).filter((s) => /nagra|scen|ujęci|kadr|pokaż|zdjęci|film/i.test(s)))].slice(0, 3);
    return { hook: fin, hookScore: parts.total, hookParts: parts, hookF: best ? best.f : '', hooks, kat: (plan && plan.kat) || '', angle, spoken, cards, caption, hashtags: r.hashtags.slice(0, 3), warn: warn.filter((w) => !w.s || has(w.s)), shots, proofs, removed: A.removed, checked: { n: A.n, ok: A.ok, unchecked: A.unchecked }, fixes: [...fixes], short: bad2, src: data.zrodlo, level: data.poziom_dowodow, note: data.notatka, res };
  },
  shape(j, dur, hook) { // ujednolicenie odpowiedzi modelu
    const sp = [].concat(j.spoken || []).map((x) => (typeof x === 'string' ? { rola: '', text: x } : { rola: String(x.rola || '').toUpperCase(), text: String(x.text || x.tekst || '') })).filter((x) => x.text.trim());
    const cs = [].concat(j.cards || []).map((c, i, a) => (typeof c === 'string' ? { t: Math.round(i * dur / a.length), text: c } : { t: Math.max(0, +c.t || 0), text: String(c.text || '').trim() })).filter((c) => c.text);
    if (sp.length && hook && !sp[0].text.trim()) sp[0].text = hook;
    return { spoken: sp.map((x) => x.text.trim()), roles: sp.map((x) => x.rola), cards: cs, caption: String(j.caption || '').trim(), hashtags: [].concat(j.hashtags || []).map((s) => String(s).replace(/^#/, '').replace(/\s+/g, '')).filter(Boolean), todo: [].concat(j.todo || []).map(String) };
  },
  defects(r, words, dur) { // co jest nie tak, żeby poprosić o poprawkę
    const out = [], sw = this.wc(r.spoken.join(' '));
    if (r.spoken.length < 7) out.push('za mało zdań lektora (' + r.spoken.length + ', ma być 7 do 9)');
    if (sw < words * 0.75) out.push('za krótki tekst (' + sw + ' słów, ma być ok. ' + words + ')');
    if (sw > words * 1.3) out.push('za długi tekst (' + sw + ' słów, ma być ok. ' + words + ')');
    if (r.cards.length < 5) out.push('za mało kart (' + r.cards.length + ', ma być 6 do 8)');
    if (r.roles.some(Boolean) && !(r.roles.includes('STAWKA') && r.roles.includes('PUENTA'))) out.push('brak roli STAWKA albo PUENTA');
    if (!r.caption) out.push('brak opisu posta');
    return out;
  },
  capFix(c, src) { let t = String(c || '').replace(/\s*[—–]\s*/g, ', ').trim(); if (src && t) t = this.stripSrc(t) + '\n\nŹródła: ' + src; return t; }, // linia źródeł powstaje z kodu (skrótami), nie z tego, co napisze model
};
