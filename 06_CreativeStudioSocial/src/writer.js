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
  data(it, d, res) { // res: wynik Writer.research (badania zaznaczone przez użytkownika wchodzą do DANE razem z abstraktami)
    const ev = this.EVID[it.topicId || it.id] || {}, facts = [].concat(it.facts || []).map((f) => (f.label || '') + ': ' + (f.txt || f.value)), more = (ev.facts || []).filter((x) => !facts.includes(x));
    const used = ((res && res.items) || []).filter((p) => p.use), base = d.src || it.src || ev.src || '', lv = it.level || ev.level || '';
    return { tytul: it.title, hook_z_banku: d.hook || it.hook || '', notatka: it.note || ev.note || '', streszczenie: it.summary || '', fakty: [...facts, ...more], punkty: it.items || [], zrodlo: this.srcOf(base, used), poziom_dowodow: this.lowLevel([lv, ...used.map((p) => p.level)]), spor_w_literaturze: it.compare ? 'tak' : '',
      badania: used.map((p) => ({ zrodlo: p.cite, rodzaj: p.kindPl, poziom: p.level, liczba_prac: p.k || '', liczba_osob: p.n || '', abstrakt: p.abstract.slice(0, 1500) })) };
  },
  // ── BADANIA (v0.33): Europe PMC (PubMed, recenzowane), najpierw metaanalizy i przeglądy systematyczne. Źródło i poziom buduje KOD z metadanych, nie model ──
  EPMC: 'https://www.ebi.ac.uk/europepmc/webservices/rest/search',
  KINDPL: { MA: 'metaanaliza', SR: 'przegląd systematyczny', R: 'przegląd', X: 'badanie' },
  lowLevel(a) { const o = ['M', 'U', 'O', 'H'], l = a.filter(Boolean); return l.length ? l.sort((x, y) => o.indexOf(y) - o.indexOf(x))[0] : ''; }, // najniższy (najostrożniejszy) poziom
  srcOf(base, used) { // źródło pomysłu + zaznaczone badania (bez dubli po DOI / PMID)
    const add = used.filter((p) => !(p.doi && base.includes(p.doi)) && !(p.pmid && base.includes(p.pmid))).map((p) => p.cite); return [base, ...add].filter(Boolean).join('; ');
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
    p.level = this.levelOf(p); p.cite = who + ' ' + (year || '') + (jn ? ', ' + jn : '') + ', ' + (doi ? 'DOI ' + doi : pmid ? 'PMID ' + pmid : '');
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
    items = items.sort((a, b) => b.rk - a.rk).slice(0, 6); items.forEach((p, i) => { p.use = i < 3; }); return { q, ts: Date.now(), status, err, items };
  },
  numCheck(texts, data) { // liczby w tekście, których nie ma w DANE (±6%): AI zmyśla liczby najczęściej
    const norm = (s) => { const m = String(s).replace(/\s/g, '').match(/^(\d+)(?:[.,](\d+))?$/); return m ? +(m[1] + (m[2] ? '.' + m[2] : '')) : NaN; }, src = JSON.stringify(data), pool = [];
    for (const m of src.matchAll(/\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?/g)) { const v = m[0].includes(',') && /^\d{1,3}(,\d{3})+/.test(m[0]) ? +m[0].replace(/,/g, '') : norm(m[0]); if (!isNaN(v)) pool.push(v); }
    const out = [];
    for (const m of String(texts).matchAll(/(\d+(?:[  ]\d{3})*(?:[.,]\d+)?)\s*(tys\.?|tysi\p{L}*|mln|milion\p{L}*)?(?![\p{L}\d])(\s*(?:s|sek\p{L}*|min\p{L}*|godz\p{L}*|dni|dzie\p{L}*|tygod\p{L}*|lat\p{L}*|razy))?/gu)) {
      if (m[3]) continue; let v = norm(m[1].replace(/[ ]/g, ' ')); if (isNaN(v)) continue; if (m[2]) v *= /^mln|^milion/i.test(m[2]) ? 1e6 : 1000; if (v < 10 && v === Math.floor(v)) continue;
      if (!pool.some((p) => Math.abs(p - v) <= Math.max(0.06 * p, 0.005))) out.push(m[0].trim());
    }
    return [...new Set(out)];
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
  scoreHookParts(t) { // pięć testów 0-100 (L długość, K konkret, S stawka, F front, A adres) i wynik
    t = String(t || '').trim(); const w = this.wc(t), ws = t.split(/\s+/);
    if (this.HELLO.test(t)) return { L: 0, K: 0, S: 0, F: 0, A: 0, w, total: 0 };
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
    if (p.L < 100) o.push(p.w < 5 ? 'za krótki: ma być 5 do 7 słów' : 'za długi: skróć do 5 do 7 słów');
    if (p.K < 100) o.push('brak liczby zapisanej cyfrą (weź ją z DANE)');
    if (p.S < 100) o.push('brak słowa stawki (np. wypala, kosztuje, błąd, ryzyko, kradnie, niszczy, szkodzi, marnuje, boli, sekret, kłamstwo, pułapka, myli)');
    if (p.F < 100) o.push('liczba albo słowo stawki muszą paść w pierwszych 3 słowach');
    if (p.A < 100) o.push('brak zwrotu do widza (ty, cię, ci, twój albo nazwa grupy, np. „Perfekcjonisto”)');
    return o;
  },
  cardOf(e) { const c = this.clean(String(e || '').trim(), 'card').t; return c && this.wc(c) <= 6 ? c : ''; }, // tekst hooka na ekran: tylko podany przez model i do 6 słów, inaczej zostaje karta z tekstu
  hookFix(t) { // naprawa bez AI: „co wypala” → „co cię wypala” (dodaje adres, gdy to jedyny brak)
    const s = String(t || '').trim(), a = s.replace(/(?<![\p{L}])co\s+(wypala|kosztuje|kradnie|niszczy|marnuje|boli|myli)(?![\p{L}])/iu, 'co cię $1').replace(/(?<![\p{L}])co\s+szkodzi(?![\p{L}])/iu, 'co ci szkodzi'); return a !== s && this.scoreHook(a) > this.scoreHook(s) ? a : s;
  },
  bestOf(list) { let b = null; for (const x of list) if (!b || x.score > b.score) b = x; return b; }, // najwyższy wynik; remis: wcześniejszy na liście
  async optimizeHook(sys, data, pool, o) { // pula kandydatów → do 2 rund poprawek z informacją, czego brakuje; wybór najwyższego wyniku KODEM
    const mk = (t, s, f) => { const tt = this.clean(String(t || '').trim(), 'spoken').t; if (!tt) return null; const fx = this.hookFix(tt); return { t: fx, s: this.cardOf(s), f: String(f || '').replace(/^\d+\s*/, '').split(':')[0].trim(), score: this.scoreHook(fx) }; };
    const add = (x) => { if (x && !pool.some((p) => p.t.toLowerCase() === x.t.toLowerCase())) pool.push(x); };
    let best = this.bestOf(pool);
    for (let round = 0; round < 2 && (!best || best.score < 100); round++) {
      o.step(0.2 + round * 0.05, 'poprawiam hook (najlepszy ' + (best ? best.score : 0) + '/100)');
      try {
        const fb = best ? 'Najlepszy dotąd: „' + best.t + '” = ' + best.score + '/100; brakuje: ' + this.hookFails(best.t).join('; ') + '.' : '';
        const j = await AI.json(sys, 'DANE (JSON): ' + JSON.stringify(data) + '\n' + (o.angle ? 'KĄT: ' + o.angle + '\n' : '') + (o.avoid && o.avoid.length ? 'NIE POWTARZAJ hooków: ' + o.avoid.map((s) => '„' + s + '”').join(', ') + '\n' : '') + '\nZADANIE: napisz 8 hooków (8 hooków, każdy z innej formuły) do rolki o tym temacie. KAŻDY hook musi mieć naraz: (1) 5 do 7 słów, (2) liczbę zapisaną cyfrą wziętą z DANE (np. liczba badań lub osób), (3) słowo stawki: wypala, kosztuje, błąd, ryzyko, kradnie, niszczy, szkodzi, marnuje, boli, sekret, kłamstwo, pułapka albo myli, (4) liczbę lub słowo stawki w pierwszych 3 słowach, (5) zwrot do widza: ty, cię, ci, twój albo nazwę grupy (np. „Perfekcjonisto”). Bez powitania. Wzór poprawnego hooka: „Perfekcjonisto, 43 badania sprawdziły, co cię wypala”. ' + fb + '\nZwróć JSON: {"hooki":[{"formula":"nazwa formuły","tekst":"hook","ekran":"do 6 słów na ekran"}]}\nFormuły:\n' + this.FORMULAS, 900);
        [].concat(j.hooki || []).forEach((x) => add(mk(x.tekst || x.hook, x.ekran, x.formula)));
      } catch (e) { console.warn('poprawa hooka nie wyszła', e); }
      best = this.bestOf(pool);
    }
    return best;
  },

  // ── Główna procedura: plan → skrypt → kontrola i rozwinięcie → czyszczenie ──
  // kąty kolejnych wersji („Generuj w inny sposób”): każda wersja bierze inny, kod pilnuje, żeby się nie powtarzały
  SEEDS: ['mit: zacznij od powszechnego przekonania i pokaż, co mówią badania', 'pytanie do widza, na które odpowiedź jest w badaniach', 'liczby od razu: ile badań i osób, a dopiero potem wniosek', 'dobra i zła wiadomość z jednego badania', 'scena z życia widza (praca, siłownia, wieczór po treningu), a potem badanie', 'porównanie dwóch grup z badania: kto częściej, kto rzadziej'],
  async write(it, d, o) { // o: {dur, hint, res (gotowe badania), variant (0 = pierwsza wersja, 1+ = inny sposób), avoid:{hooks,kat}, step(p, txt)}
    const dur = o.dur, words = Math.round(dur * 2.5), step = o.step || (() => {}), hint = o.hint ? '\nWSKAZÓWKI AUTORA (mają pierwszeństwo przed Twoimi pomysłami, ale nie zwalniają z zasad): ' + o.hint : '';
    // 0. badania: szukamy w Europe PMC (recenzowane, najpierw metaanalizy i przeglądy); gotowe wyniki z poprzedniego razu nie kosztują nic
    let res = o.res && (o.res.status === 'ok' || o.res.status === 'empty') ? o.res : null;
    if (!res) { step(0.05, 'szukam badań'); try { res = await this.research(it, d, { q: (o.res && o.res.q) || d.q, step }); } catch (e) { res = { q: '', ts: Date.now(), status: 'error', err: errText(e), items: [] }; } }
    const data = this.data(it, d, res), ex = this.sample(it), sys = this.SYS + '\n' + this.STRUCT, avoid = o.avoid || {}, angle = o.variant ? this.SEEDS[(o.variant - 1) % this.SEEDS.length] : '';
    const var2 = (angle ? '\nKĄT TEJ WERSJI (obowiązkowy): ' + angle : '') + (avoid.hooks && avoid.hooks.length ? '\nNIE POWTARZAJ poprzednich wersji: hooki ' + avoid.hooks.map((s) => '„' + s + '”').join(', ') + (avoid.kat && avoid.kat.length ? '; kąty: ' + avoid.kat.join(' | ') : '') + '. Napisz INNĄ wersję: inny hook (inna formuła), inny kąt i inne zdania, na tych samych faktach.' : '');
    // 1. plan: kąt, 6 hooków z różnych formuł (kod ocenia je w 5 testach), które fakty wolno użyć, czego brakuje
    step(0.14, 'plan: kąt i hooki');
    let plan = null;
    try {
      plan = await AI.json(sys, 'DANE (JSON): ' + JSON.stringify(data) + hint + var2 + '\n\nKROK 1 z 2: zaplanuj rolkę na ok. ' + dur + ' s. Zwróć JSON:\n{"kat":"jedno zdanie: nieoczywisty kąt, mit, pytanie albo spór wynikający z DANE","hooki":[{"formula":"numer i nazwa formuły","tekst":"hook","ekran":"do 6 słów na ekran"}],"wybor":0,"fakty":["do 6 twierdzeń, które wolno użyć, każde z DANE, przy liczbie dopisz źródło z DANE"],"pojecia":["żargon do objaśnienia w tekście, jeśli jest"],"brak":["czego brakuje, aby rolka była w pełni gotowa: liczba, źródło, scena do nagrania"]}\nDokładnie 6 hooków, z 6 RÓŻNYCH formuł. Każdy hook ma mieć naraz: 5 do 7 słów, liczbę cyfrą z DANE, słowo stawki (wypala, kosztuje, błąd, ryzyko, kradnie, niszczy, szkodzi, marnuje, boli, sekret, kłamstwo, pułapka, myli), liczbę lub stawkę w pierwszych 3 słowach i zwrot do widza (ty, cię, ci, twój albo nazwa grupy, np. „Perfekcjonisto”). Wzór: „Perfekcjonisto, 43 badania sprawdziły, co cię wypala”. Formuły:\n' + this.FORMULAS, 1800);
    } catch (e) { console.warn('plan AI nie wyszedł, piszę bez planu', e); }
    const mkHook = (x) => { const t = this.hookFix(this.clean(String(x.tekst || x.hook || '').trim(), 'spoken').t); return t ? { f: String(x.formula || '').replace(/^\d+\s*/, '').split(':')[0].trim(), t, s: this.cardOf(x.ekran), score: this.scoreHook(t) } : null; };
    const pool = []; for (const x of (plan && plan.hooki) || []) { const k = mkHook(x); if (k && !pool.some((p) => p.t.toLowerCase() === k.t.toLowerCase())) pool.push(k); }
    const bank = !o.variant && it.hook ? mkHook({ tekst: it.hook, formula: 'z banku pomysłów' }) : null; if (bank && !pool.some((p) => p.t.toLowerCase() === bank.t.toLowerCase())) pool.push(bank);
    const best = (await this.optimizeHook(sys, data, pool, { step, angle, avoid: avoid.hooks })) || null, hooks = pool.slice().sort((a, b) => b.score - a.score).slice(0, 6), hook = best ? best.t : (d.hook || it.hook || '');
    // 2. skrypt z rozpiską ról i czasów
    step(0.4, 'skrypt z rozpiską czasu');
    const ask = (extra) => AI.json(sys, 'DANE (JSON): ' + JSON.stringify(data) + hint + var2 + '\nPLAN (z kroku 1): ' + JSON.stringify({ kat: plan && plan.kat || '', hook, fakty: plan && plan.fakty || [], pojecia: plan && plan.pojecia || [] }) + '\nWZÓR STRUKTURY I RYTMU (inny temat: nie kopiuj treści ani liczb): ' + JSON.stringify(ex)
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
    // hook wybrany kodem (najwyższy wynik w 5 testach) jest pierwszym zdaniem i pierwszą kartą: model nie może go po cichu zmienić
    if (best && best.t) { const first = spoken[0] || ''; if (first.toLowerCase() !== best.t.toLowerCase()) { if (!first || this.wc(first) <= 12) spoken[0] = best.t; else spoken.unshift(best.t); } if (best.s) { if (cards.length && cards[0].t <= 1) cards[0].text = best.s; else cards.unshift({ t: 0, text: best.s }); } }
    const fin = spoken[0] || hook, parts = this.scoreHookParts(fin), nb = this.numCheck([fin, ...spoken, ...cards.map((c) => c.text)].join(' | '), data);
    const rs = res.status === 'ok' ? '' : 'Baza badań: ' + (res.status === 'empty' ? 'brak wyników dla „' + res.q + '”, zmień zapytanie' : res.status === 'noquery' ? res.err : 'niedostępna (' + res.err + ')') + '. Tekst oparty tylko na faktach pomysłu.';
    const todo = [...new Set([rs, ...(plan && plan.brak || []), ...r.todo, ...nb.map((x) => 'Liczba „' + x + '” nie występuje w danych ani w abstraktach badań: sprawdź albo usuń')].map((s) => String(s).trim()).filter(Boolean))].slice(0, 8);
    return { hook: fin, hookScore: parts.total, hookParts: parts, hookF: best ? best.f : '', hooks, kat: (plan && plan.kat) || '', angle, spoken, cards, caption: this.capFix(r.caption, data.zrodlo), hashtags: r.hashtags.slice(0, 3), todo, fixes: [...fixes], short: bad, src: data.zrodlo, level: data.poziom_dowodow, note: data.notatka, res };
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
