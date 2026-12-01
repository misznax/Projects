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
  ].join('\n'),

  STRUCT: 'STRUKTURA ROLKI: HOOK (0 do 2 s) → STAWKA (do 0:07, jedno zdanie: co traci lub zyskuje widz) → TREŚĆ (3 do 4 beatów, każdy to jedna myśl z konkretem: liczba, scena, nazwa; co beat zmiana kadru) → PUENTA (spełnia obietnicę hooka + jedna prośba: zapisz, wyślij komuś, obserwuj) → PĘTLA (ostatnia linia wraca do słowa z hooka). Tempo mówienia: 2,5 słowa na sekundę.',

  FORMULAS: ['Cost Confession: kwota albo cena jednego błędu', 'Negative Command: Przestań X. Zrób Y', 'Nobody Tells You: nikt ci nie mówi, że…', 'The Replacement: to zastąpiło drogie coś', 'Time Collapse: to zajmowało długo, teraz krótko', 'The Receipt: robiłem X przez N dni, oto liczby', 'Wrong Way, Right Way: robisz X źle i to nie twoja wina', 'Insider Leak: tego nam nie wolno było mówić', 'The Steal: weź gotowiec', 'If This, Then Watch: jeśli sytuacja, ten krótki czas to naprawia', 'Numbered With A Favourite: N rzeczy, numer k jest nieużywany', 'The Objection: „zarzut, który słyszysz”. Dobra, oto wersja, która działa', 'Before And After: stare, nowe, jedno zdanie o dźwigni', 'The Callout: konkretna grupa, to jedyne, co ignorujecie', 'The Flop Record: pierwsze N prób nic nie dało', 'The Verbatim Question: pytanie słowo w słowo, które słyszysz co tydzień', 'Head To Head: A kontra B', 'Cold Open Demo: start w trakcie czynności', 'The Deadline: coś zmienia się, zrób akcję przed tym', 'Permission: nie potrzebujesz tego, co wszyscy mówią, że trzeba', 'Mid-Sentence Start: …i wtedy zwrot akcji', 'Contrarian Flip: znane powiedzenie odwrócone', 'The Statistic: N% grupy i zaskakujący fakt', 'The Reveal: to jest nowe coś', 'Someone Else\'s Result: był jeden człowiek, który osiągnął efekt', 'The Superlative: najszybszy, największy, jedyny X to odpowiedź'].map((s, i) => (i + 1) + ' ' + s).join('\n'),

  // Dowody już zebrane w pracy nad kontem (dokument „IG partia 2 i decyzje 20.11.2026”, sekcje C i D; temat R005 sprawdzony 2026-12-01 na abstraktach).
  // Poziomy: M mocny, U umiarkowany, O ograniczony lub sporny, H ekstrapolacja. Pełnych tekstów nie wczytano: w opisie zaznacz „na podstawie abstraktu”.
  EVID: {
    T07: { src: 'Hill i Curran 2016, Personality and Social Psychology Review 20(3), DOI 10.1177/1088868315596286; komunikat prasowy Society for Personality and Social Psychology 2015', level: 'U',
      note: 'Zależności z pracy, sportu i edukacji, nie dowód przyczyny. Sprawdzono abstrakt i komunikat prasowy autorów, nie pełny tekst. Wyjaśnienie i rada pochodzą od autora badania, nie z liczb.',
      // fakty po ludzku (v0.32): wcześniej były żargonem („związki małe ujemne”), a model je powielał
      facts: ['Perfekcjonizm ma dwie twarze. Pierwsza: wysokie wymagania wobec siebie, dążenie do doskonałości. Druga: ciągły strach przed błędem i tym, co pomyślą inni', 'Naukowcy zebrali razem 43 badania z pracy, sportu i szkoły, łącznie 9838 osób, i porównali, kto częściej się wypala (Hill i Curran 2016)', 'Kto wymagał od siebie dużo, nie wypalał się częściej niż inni, a czasem nawet odrobinę rzadziej', 'Kto bardzo bał się błędu i oceny innych, wypalał się wyraźnie częściej', 'Wyjaśnienie autora badania: ten stres kończy się wypaleniem, gdy człowiekowi przestaje zależeć', 'Rada autora badania (to nie wynik liczb): stawiać realne cele i wybaczać sobie potknięcia', 'To zależności, nie dowód przyczyny'] },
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
  data(it, d) {
    const ev = this.EVID[it.topicId || it.id] || {}, facts = [].concat(it.facts || []).map((f) => (f.label || '') + ': ' + (f.txt || f.value)), more = (ev.facts || []).filter((x) => !facts.includes(x));
    return { tytul: it.title, hook_z_banku: d.hook || it.hook || '', notatka: it.note || ev.note || '', streszczenie: it.summary || '', fakty: [...facts, ...more], punkty: it.items || [], zrodlo: d.src || it.src || ev.src || '', poziom_dowodow: it.level || ev.level || '', spor_w_literaturze: it.compare ? 'tak' : '' };
  },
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
    if (/\{\{[^}]*\}\}/.test(all)) out.push({ lv: 'bad', text: 'W tekście zostało miejsce do uzupełnienia {{…}} (brakująca liczba lub dana). Wpisz prawdziwą wartość ze źródła albo usuń zdanie.' });
    const hit = []; for (const [re, name] of this.FORBID) if (re.test(all)) hit.push(name); if (hit.length) out.push({ lv: 'warn', text: 'Zakazane w tej marce: ' + hit.join(', ') + '. Zamień na inne słowo.' });
    if (/(pamiętaj o tym|zapisz się i obserwuj|dowiedz się więcej|to bardzo ważne|jak widać)/i.test(x.spoken.join(' '))) out.push({ lv: 'warn', text: 'Wata w lektorze („pamiętaj o tym”, „obserwuj mnie” itp.): zamień na konkret albo jedną prośbę (zapisz / wyślij komuś).' });
    if (this.ANTI.test(x.spoken.join('. '))) out.push({ lv: 'warn', text: 'Wygląda na antytezę „nie X, tylko Y”. Powiedz wprost, co jest prawdą.' });
    const say = x.spoken.join(' | ') + ' | ' + x.cards.map((c) => c.text).join(' | ');
    if (/zwi[ąa]z\p{L}*\s+(s[łl]ab|[śs]redni|silny|nieistotn|du[żz]|ma[łl])|(s[łl]ab|[śs]redni|silny|siln|du[żz]|ma[łl])\p{L}*\s+zwi[ąa]z\p{L}*|korelac|istotn\p{L}*\s+statystyczn|(?<![\p{L}])efekt(em|u)?\s+(ma[łl]|[śs]redni|du[żz])|metaanaliz/iu.test(say)) out.push({ lv: 'warn', text: 'Język statystyki w lektorze lub na ekranie („związek słaby / średni”, „korelacja”, „istotny”, „metaanaliza”). Widz tego nie zrozumie: powiedz, co z tego wynika („wypalali się częściej / tak samo często / rzadziej”).' });
    if (/przestani[ea]\s+dbani/i.test(say)) out.push({ lv: 'warn', text: 'Kalka z angielskiego („przestanie dbania”). Po polsku: „przestaje ci zależeć”.' });
    if (/(sprawd[źz]|zbadaj|oce[ńn]|zmierz|okre[śs]l)[,:]?\s+(kt[óo]r\p{L}*|jak\p{L}*|czy|ile|co)\s/iu.test(x.spoken.slice(-2).join(' '))) out.push({ lv: 'warn', text: 'Wezwanie, którego widz nie wykona („sprawdź, która…”: skąd ma to wiedzieć?). Podaj jak, albo zamień na jedną prostą prośbę: wyślij komuś, zapisz.' });
    if (this.HELLO.test(x.hook) || this.HELLO.test(x.spoken[0] || '')) out.push({ lv: 'warn', text: 'Rolka zaczyna się od powitania lub zapowiedzi. Zacznij od zdania, które normalnie padłoby w szóstej sekundzie.' });
    if (/[—–]/.test([x.hook, ...x.spoken, ...x.cards.map((c) => c.text)].join(' '))) out.push({ lv: 'warn', text: 'Długi myślnik w tekście mówionym lub na ekranie: zamień na przecinek.' });
    if ([...x.spoken, ...x.cards.map((c) => c.text)].some((l) => /[.…]$/.test(l))) out.push({ lv: 'warn', text: 'Kropka na końcu zdania w tekście mówionym lub na ekranie (kropki tylko w opisie).' });
    const long = x.cards.filter((c) => this.wc(c.text) > 6).length; if (long) out.push({ lv: 'warn', text: long + ' ' + (long === 1 ? 'karta ma' : 'karty mają') + ' więcej niż 6 słów (czytelność z wyciągniętej ręki).' });
    if (x.hashtags.length && x.hashtags.length !== 3) out.push({ lv: 'warn', text: 'Marka trzyma 3 hashtagi, jest ' + x.hashtags.length + '.' });
    return out;
  },
  wc(s) { return (String(s || '').match(/\S+/g) || []).length; },
  // ocena hooka 0-100 (skill ig-reel: długość, konkret, stawka, front, adres); wybiera hook z kodu, nie z „wyboru” modelu
  scoreHook(t) {
    t = String(t || '').trim(); const w = this.wc(t), ws = t.split(/\s+/);
    if (this.HELLO.test(t)) return 0;
    const L = w < 5 ? 60 : w <= 7 ? 100 : w <= 9 ? 80 : w <= 12 ? 60 : w <= 14 ? 40 : 20;
    const K = /\d/.test(t) ? 100 : /(?<![\p{L}])(dwa|dwie|dwóch|trzy|trzech|jeden|jedna|jedno|pierwsz\p{L}*)(?![\p{L}])/iu.test(t) ? 60 : 20;
    const st = /(nikt ci nie mówi|wypal|strat|koszt|błąd|błęd|ryzyk|kradn|niszcz|szkodz|zabij|marnuj|boli|sekret|kłamst|pułapk|myl)/i, S = st.test(t) ? 100 : 40;
    const first3 = ws.slice(0, 3).join(' '), first6 = ws.slice(0, 6).join(' '), F = (/\d/.test(first3) || st.test(first3)) ? 100 : (/\d/.test(first6) || st.test(first6)) ? 70 : 40;
    const A = /(?<![\p{L}])(ty|ci|cię|cie|tobie|twoj\p{L}*|wasz\p{L}*|perfekcjonist\p{L}*|biegac\p{L}*|początkując\p{L}*)(?![\p{L}])/iu.test(t) ? 100 : /(?<![\p{L}])(mój|moja|moje|robiłem|robiłam)(?![\p{L}])/iu.test(t) ? 70 : 40;
    return Math.max(0, Math.round((L + K + S + F + A) / 5) - (S < 100 && A < 100 ? 20 : 0)); // bez stawki i bez adresu = goły temat
  },

  // ── Główna procedura: plan → skrypt → kontrola i rozwinięcie → czyszczenie ──
  async write(it, d, o) { // o: {dur, hint, step(p, txt)}
    const dur = o.dur, words = Math.round(dur * 2.5), data = this.data(it, d), ex = this.sample(it), step = o.step || (() => {}), hint = o.hint ? '\nWSKAZÓWKI AUTORA (mają pierwszeństwo przed Twoimi pomysłami, ale nie zwalniają z zasad): ' + o.hint : '';
    const sys = this.SYS + '\n' + this.STRUCT;
    // 1. plan: kąt, 3 hooki z różnych formuł, które fakty wolno użyć, czego brakuje
    step(0.12, 'plan: kąt i trzy hooki');
    let plan = null;
    try {
      plan = await AI.json(sys, 'DANE (JSON): ' + JSON.stringify(data) + hint + '\n\nKROK 1 z 2: zaplanuj rolkę na ok. ' + dur + ' s. Zwróć JSON:\n{"kat":"jedno zdanie: nieoczywisty kąt, mit, pytanie albo spór wynikający z DANE","hooki":[{"formula":"numer i nazwa formuły","tekst":"hook do 9 słów","ekran":"do 6 słów na ekran"}],"wybor":0,"fakty":["do 6 twierdzeń, które wolno użyć, każde z DANE, przy liczbie dopisz źródło z DANE"],"pojecia":["żargon do objaśnienia w tekście, jeśli jest"],"brak":["czego brakuje, aby rolka była w pełni gotowa: liczba, źródło, scena do nagrania"]}\nDokładnie 3 hooki, z 3 RÓŻNYCH formuł. Formuły:\n' + this.FORMULAS, 1500);
    } catch (e) { console.warn('plan AI nie wyszedł, piszę bez planu', e); }
    const hooks = ((plan && plan.hooki) || []).map((x) => ({ f: String(x.formula || '').replace(/^\d+\s*/, '').split(':')[0].trim(), t: this.clean(String(x.tekst || x.hook || '').trim(), 'spoken').t, s: this.clean(String(x.ekran || x.tekst || '').trim(), 'card').t })).filter((x) => x.t);
    hooks.forEach((x) => { x.score = this.scoreHook(x.t); }); const w0 = Math.min(hooks.length - 1, Math.max(0, +(plan && plan.wybor) || 0)); let wi = w0; hooks.forEach((x, i) => { if (x.score > hooks[wi].score) wi = i; }); const hook = hooks.length ? hooks[wi].t : (d.hook || it.hook || '');
    // 2. skrypt z rozpiską ról i czasów
    step(0.4, 'skrypt z rozpiską czasu');
    const ask = (extra) => AI.json(sys, 'DANE (JSON): ' + JSON.stringify(data) + hint + '\nPLAN (z kroku 1): ' + JSON.stringify({ kat: plan && plan.kat || '', hook, fakty: plan && plan.fakty || [], pojecia: plan && plan.pojecia || [] }) + '\nWZÓR STRUKTURY I RYTMU (inny temat: nie kopiuj treści ani liczb): ' + JSON.stringify(ex)
      + '\n\nKROK 2 z 2: napisz pełną rolkę na ' + dur + ' s. Mówione razem ok. ' + words + ' słów (od ' + Math.round(words * 0.85) + ' do ' + Math.round(words * 1.15) + '), czyli 7 do 9 zdań. Zwróć JSON:\n{"spoken":[{"rola":"HOOK","text":"…"},{"rola":"STAWKA","text":"…"},{"rola":"TRESC","text":"…"},{"rola":"TRESC","text":"…"},{"rola":"TRESC","text":"…"},{"rola":"PUENTA","text":"…"}],"cards":[{"t":0,"text":"WIELKIMI LITERAMI, max 6 słów"}],"caption":"opis posta","hashtags":["trzy bez #"],"todo":["co autor musi sprawdzić albo nagrać"]}\n'
      + 'Wymagania: pierwsze zdanie = dokładnie wybrany hook. Role w kolejności: HOOK, STAWKA, 3 do 4 razy TRESC, PUENTA; ostatnie zdanie wraca do słowa z hooka (pętla). Zdań TRESC ma być tyle, ile jest beatów, każde z konkretem z DANE albo PLANU. Karty: 6 do 8, czasy w sekundach rosnące od 0, ostatnia najpóźniej ' + (dur - 2) + ' s, jedna karta na beat, pierwsza to hook albo nazwa zjawiska, ostatnia to hasło pętli. Opis: pierwsza linia = hook (musi przeżyć ucięcie „… więcej”), 2 do 4 krótkich zdań, jedno wezwanie, 2 do 3 emotikony, linia „Źródło: …” z pola zrodlo z DANE, jeśli jest; kropki w opisie dozwolone. Hashtagi dokładnie 3. W todo wpisz każdą brakującą liczbę, źródło lub scenę do nagrania.' + (extra || ''), 3000);
    let j = await ask(''); let r = this.shape(j, dur, hook), bad = this.defects(r, words, dur);
    // 3. kontrola długości i zasad: jedno rozwinięcie z konkretną listą braków
    if (bad.length) {
      step(0.72, 'rozwijam: ' + bad[0]);
      try { const j2 = await ask('\nPOPRAWKA: poprzednia wersja jest za słaba: ' + bad.join('; ') + '. Oto ona: ' + JSON.stringify(j) + '\nZachowaj hook i fakty, dopisz brakujące beaty i napisz pełną wersję od nowa według wymagań.'); const r2 = this.shape(j2, dur, hook); if (this.defects(r2, words, dur).length <= bad.length && r2.spoken.length >= r.spoken.length) { r = r2; bad = this.defects(r, words, dur); } } catch (e) { console.warn('rozwinięcie nie wyszło', e); }
    }
    step(0.92, 'czyszczenie wg zasad marki');
    const fixes = new Set(), cl = (arr, k) => arr.map((s) => { const c = this.clean(s, k); c.fx.forEach((f) => fixes.add(f)); return c.t; }).filter(Boolean);
    const spoken = cl(r.spoken, 'spoken'), cards = r.cards.map((c) => { const q = this.clean(c.text, 'card'); q.fx.forEach((f) => fixes.add(f)); return { t: c.t, text: q.t }; }).filter((c) => c.text);
    const todo = [...new Set([...(plan && plan.brak || []), ...r.todo].map((s) => String(s).trim()).filter(Boolean))].slice(0, 6);
    return { hook: spoken[0] ? spoken[0] : hook, hooks, kat: (plan && plan.kat) || '', spoken, cards, caption: this.capFix(r.caption, data.zrodlo), hashtags: r.hashtags.slice(0, 3), todo, fixes: [...fixes], short: bad, src: data.zrodlo, level: data.poziom_dowodow, note: data.notatka };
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
  capFix(c, src) { let t = String(c || '').replace(/\s*[—–]\s*/g, ', ').trim(); if (src && t && !/[zź]r[oó]d[łl]/i.test(t)) t += '\n\nŹródło: ' + src; return t; },
};
