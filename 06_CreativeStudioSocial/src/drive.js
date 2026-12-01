/* WYSYŁKA I PORZĄDEK ROLEK NA GOOGLE DRIVE (folder główny „Śmiało – Rolki”: Lista rolek, Materiały/<numer-tytuł>, Opublikowane/<numer-tytuł>)
   Przeglądarka → Worker (api/s/gas, api/s/gput) → skrypt Google użytkownika (apps-script/Code.gs, kod wstawiany z build.py jako GAS_CODE) + sesja wznawialnego uploadu Drive.
   Nic nie wymaga kluczy: skrypt działa na koncie użytkownika, a Worker przepuszcza tylko dwa adresy (skrypt script.google.com i sesję uploadu googleapis.com).
   Po wysyłce plik leży na Drive, więc czat agenta (Drive) go widzi, w przeciwieństwie do biblioteki projektu, która jest tylko w IndexedDB przeglądarki. */
const DriveUp = {
  K: 'css-gas', KT: 'css-gas-token', CH: 8 * 1048576, ROOT_ID: '1d_ppqbdQk1VI9HOiWGnDe-to5ar74gcy', LIST_ID: '1UelfVTYkqeKlL5X80DzA5XWeGDRONy21imUMjEw-pXA' /* arkusz „Lista rolek” w folderze głównym */, DIR_WORK: 'Materiały', DIR_DONE: 'Opublikowane', NEED_VER: 2, _ok: false, // ROOT_ID = folder „Śmiało – Rolki” na Drive Michała; podfoldery rolek zakłada skrypt
  cfg() { try { const c = JSON.parse(localStorage.getItem(this.K) || 'null'); return c && c.url && c.token ? c : null; } catch { return null; } },
  save(c) { try { localStorage.setItem(this.K, JSON.stringify(c)); } catch { /* brak pamięci */ } },
  token() { let t = ''; try { t = localStorage.getItem(this.KT) || ''; } catch { t = ''; } if (!t) { const a = new Uint8Array(18); crypto.getRandomValues(a); t = [...a].map((x) => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join(''); try { localStorage.setItem(this.KT, t); } catch { /* nic */ } } return t; },
  code() { return GAS_CODE.replace('__TOKEN__', this.token()).replace('__FOLDER_ID__', this.ROOT_ID).replace('__LIST_ID__', this.LIST_ID); },
  urlOk(u) { return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,200}\/exec$/.test(String(u || '').trim()); },
  errMsg(j, st) {
    const c = j && j.code;
    if (st === 403 || c === 'forbidden') return 'Brak dostępu do serwera (zaloguj się ponownie do aplikacji).';
    if (st === 429 || c === 'rate') return 'Za dużo zapytań w ostatniej godzinie. Spróbuj za kilka minut.';
    if (c === 'bad_url') return 'To nie jest adres aplikacji internetowej skryptu Google. Powinien zaczynać się od https://script.google.com/macros/s/ i kończyć na /exec.';
    if (c === 'gas_private') return 'Skrypt wymaga logowania. W skrypcie: Wdróż → Zarządzaj wdrożeniami → ołówek → „Kto ma dostęp: Wszyscy” → Wdróż.';
    if (c === 'gas_html') return 'Skrypt Google zwrócił stronę błędu zamiast danych (zwykle „Nie znaleziono funkcji skryptu: doGet”). Przyczyny: kod wklejony do środka „function myFunction()” (krok 3) albo brak nowej wersji wdrożenia (krok 4).';
    if (c === 'net') return 'Brak połączenia ze skryptem Google: ' + ((j && j.msg) || '');
    if (c === 'too_big') return 'Za duży kawałek pliku.';
    if (j && j.error === 'token') return 'Hasło w skrypcie jest inne niż w aplikacji. Skopiuj kod skryptu z okna „Ustawienia Drive” jeszcze raz i wdróż nową wersję.';
    if (j && j.error) return 'Skrypt zgłosił błąd: ' + j.error;
    return 'Nieoczekiwana odpowiedź serwera' + (st ? ' (HTTP ' + st + ')' : '') + '.';
  },
  // Sprawdza raz na sesję, czy wdrożony skrypt jest w wersji 2 (ścieżki, przenoszenie). Starszy zakładałby foldery o złych nazwach, więc go odrzucamy.
  async ready() {
    if (this._ok) return; const j = await this.gas({ action: 'ping' });
    if ((j.ver || 0) < this.NEED_VER) throw new Error('Skrypt Drive jest w starej wersji (bez folderów Materiały i Opublikowane). W ⚙ Ustawienia Drive skopiuj nowy kod, wklej go w skrypcie (script.google.com), potem Wdróż → Zarządzaj wdrożeniami → ołówek → Wersja: Nowa wersja → Wdróż.');
    this._ok = true;
  },
  // Folder rolki: Materiały/R001-Efekt reflektora (w produkcji) albo Opublikowane/R001-Efekt reflektora (po publikacji)
  path(name, done) { return (done ? this.DIR_DONE : this.DIR_WORK) + '/' + name; },
  async names() { await this.ready(); const j = await this.gas({ action: 'names' }); return j.names || {}; }, // {Materiały:[nazwy folderów], Opublikowane:[…]}
  async mkdir(path) { await this.ready(); return this.gas({ action: 'ping', sub: path }); }, // zakłada folder pod ścieżką (jeśli go nie ma)
  async move(from, to) { await this.ready(); return this.gas({ action: 'move', from, to }); },
  async gas(payload, url, token) {
    const c = this.cfg(); url = url || (c && c.url); token = token || (c && c.token); if (!url) throw new Error('Drive nie jest skonfigurowany (⚙ Ustawienia Drive).');
    let r; try { r = await fetch('api/s/gas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url, payload: Object.assign({ token }, payload) }) }); } catch (e) { throw new Error('Brak połączenia z serwerem: ' + errText(e)); }
    let j = null; try { j = await r.json(); } catch { /* nie JSON */ }
    if (!r.ok || !j || j.ok !== true) throw new Error(this.errMsg(j, r.status));
    return j;
  },
  async put(session, chunk, range) { // jeden kawałek przez Workera; odpowiedź {status, range, body}
    let r; try { r = await fetch('api/s/gput?u=' + encodeURIComponent(session), { method: 'PUT', headers: { 'x-content-range': range }, body: chunk }); } catch (e) { throw new Error('Brak połączenia z serwerem: ' + errText(e)); }
    let j = null; try { j = await r.json(); } catch { /* nie JSON */ }
    if (!r.ok || !j || typeof j.status !== 'number') throw new Error(this.errMsg(j, r.status));
    return j;
  },
  next(range, def) { const m = /bytes=0-(\d+)/.exec(range || ''); return m ? +m[1] + 1 : def; }, // ile bajtów Drive już przyjął
  // Wysyła blob do folderu pod ścieżką sub (domyślnie folder główny). pr: progressModal. Zwraca {id, name, url, folder}.
  async upload(blob, name, mime, pr, sub, replace) {
    pr.set(0, 'łączenie z Drive'); await this.ready(); const s = await this.gas({ action: 'init', name, mime: mime || 'video/mp4', size: blob.size, sub: sub || '', replace: !!replace }); if (!s.url) throw new Error('Skrypt nie zwrócił adresu sesji wysyłania.');
    const total = blob.size; let off = 0, fin = null, stall = 0; const t0 = Date.now();
    while (off < total) {
      if (pr.cancel) throw new Error('cancel');
      const before = off, end = Math.min(off + this.CH, total), range = 'bytes ' + off + '-' + (end - 1) + '/' + total; let out = null, err = null;
      for (let tr = 0; tr < 4 && !out; tr++) {
        try { out = await this.put(s.url, blob.slice(off, end), range); }
        catch (e) { // błąd sieci: pytamy Drive, ile bajtów już ma, i próbujemy dalej od tego miejsca
          err = e; if (pr.cancel) throw new Error('cancel'); await sleep(1200 * (tr + 1));
          try { const q = await this.put(s.url, new Blob([]), 'bytes */' + total); if (q.status === 200 || q.status === 201 || q.status === 308) out = q; } catch { /* kolejna próba */ }
        }
      }
      if (!out) throw err || new Error('Wysyłanie przerwane.');
      if (out.status === 200 || out.status === 201) { try { fin = JSON.parse(out.body); } catch { fin = {}; } off = total; break; }
      if (out.status !== 308) throw new Error('Drive odrzucił plik (HTTP ' + out.status + '): ' + String(out.body || '').slice(0, 200));
      off = this.next(out.range, 0);
      if (off <= before) { if (++stall > 3) throw new Error('Drive nie przyjmuje danych (brak postępu po kilku próbach).'); } else stall = 0;
      const el = (Date.now() - t0) / 1000, sp = el > 1 ? off / 1e6 / el : 0;
      pr.set(off / total, 'wysyłanie na Drive: ' + (off / 1e6).toFixed(1) + ' z ' + (total / 1e6).toFixed(1) + ' MB' + (sp ? ' (' + sp.toFixed(1) + ' MB/s)' : ''));
    }
    if (!fin) throw new Error('Drive nie potwierdził zapisu pliku.');
    return { id: fin.id, name: fin.name || name, url: fin.webViewLink || (fin.id ? 'https://drive.google.com/file/d/' + fin.id + '/view' : ''), folder: s.folder || '' };
  },
  // Opis rolki jako plik tekstowy obok wideo (czat agenta czyta go razem z plikiem)
  captionText() {
    const p = P.cur.publish || {}, r = (typeof Video !== 'undefined' && Video.reel) || null, m = (r && r.meta) || {};
    const parts = [P.cur.name ? 'Projekt: ' + P.cur.name : '', m.concept ? 'Koncepcja: ' + m.concept : '', m.hook ? 'Hook: ' + m.hook : '', p.title ? 'Tytuł: ' + p.title : '', p.caption ? 'Opis:\n' + p.caption : '', p.hashtags ? 'Hashtagi: ' + p.hashtags : '', p.schedule ? 'Planowany termin: ' + p.schedule : ''].filter(Boolean);
    return parts.length > 1 ? parts.join('\n\n') + '\n' : '';
  },
  // Pełny przepływ z oknem postępu; zwraca wynik albo null (anulowano). Błędy lecą dalej do wywołującego.
  async deliver(blob, name, opt) {
    const draft = !!(opt && opt.draft);
    const pr = progressModal('Wysyłanie na Drive'); let res;
    try {
      res = await this.upload(blob, name, (opt && opt.mime) || blob.type || 'video/mp4', pr, opt && opt.sub, opt && opt.replace);
      let txt = ''; const t = draft ? '' : this.captionText(); if (t) { pr.set(0.98, 'zapis opisu obok pliku'); txt = name.replace(/\.[^.]+$/, '') + '_opis.txt'; try { await this.gas({ action: 'text', name: txt, text: t, sub: (opt && opt.sub) || '' }); } catch (e) { console.warn('Opis na Drive:', e); txt = ''; } }
      pr.close(); if (!draft) { (P.cur.publish = P.cur.publish || {}).drive = { id: res.id, name: res.name, url: res.url, folder: res.folder, size: blob.size, ts: Date.now(), text: txt }; touch(); } return res;
    } catch (e) { pr.close(); if (/^cancel$/.test(e && e.message)) { toast('Wysyłanie na Drive anulowane.', 'warn'); return null; } throw e; }
  },
  async text(name, text, sub) { await this.ready(); return this.gas({ action: 'text', name, text, sub: sub || '' }); }, // mały plik tekstowy do folderu pod ścieżką sub (ta sama nazwa = nadpisanie)
  resultBox(res) {
    return h('div', {}, h('div', { class: 'hint', html: rich('Plik jest na Twoim Drive w folderze „Śmiało – Rolki” (podfolder tej rolki). Czat agenta z dostępem do Drive widzi go tam, razem z plikiem „_opis.txt”, jeśli opis był wpisany.') }),
      h('div', { style: { marginTop: '8px', lineHeight: '1.7' } }, 'Plik: ', h('a', { href: res.url, target: '_blank', rel: 'noopener' }, res.name), h('br'), res.folder ? h('span', {}, 'Folder: ', h('a', { href: res.folder, target: '_blank', rel: 'noopener' }, 'Folder rolki na Drive')) : null));
  },
  // Wysyła rolkę już zapisaną w Publikacji (publish.video)
  async sendPublished() {
    const p = P.cur.publish, info = p && p.videoInfo; if (!p || !p.video || !info) { toast('Najpierw wyeksportuj rolkę (Wideo → Eksport).', 'warn'); return; }
    if (!this.cfg()) { this.setup(() => this.sendPublished()); return; }
    const b = await Assets.blob(p.video); if (!b) { toast('Brak pliku wideo w bibliotece. Wyeksportuj rolkę ponownie.', 'bad'); return; }
    try { const res = await this.deliver(b, info.name, { sub: reelPath() }); if (res) { modal('Wysłano na Drive', this.resultBox(res), [{ t: 'Zamknij' }]); if (typeof Publish !== 'undefined' && S.tab === 'publish') Publish.render(); } }
    catch (e) { console.error(e); modal('Nie udało się wysłać na Drive', h('div', {}, h('div', { class: 'warnrow bad' }, errText(e)), h('div', { class: 'hint', style: { marginTop: '8px' }, html: rich('Rolka jest zapisana w bibliotece projektu: wyślij ją ponownie z Publikacji (☁ Wyślij na Drive) albo sprawdź (⚙ Ustawienia Drive).') })), [{ t: 'Ustawienia Drive', cls: 'pri', fn: () => { this.setup(); } }, { t: 'Zamknij' }]); }
  },
  // Okno ustawień (v0.28): kreator w 5 krokach z ikonami, status na żywo i listą „co zrobić, gdy…”.
  setup(after) {
    const c = this.cfg(), code = this.code();
    const L = (href, t, cls) => h('a', { href, target: '_blank', rel: 'noopener', class: 'btn ' + (cls || '') }, t);
    const li = (...p) => h('div', { class: 'gli' }, ...p), k = (t) => h('kbd', {}, t), b = (t) => h('b', {}, t);
    const step = (n, icon, title, ...kids) => h('div', { class: 'gstep' }, h('div', { class: 'gnum' }, String(n)), h('div', { class: 'gbody' }, h('div', { class: 'gtit' }, h('span', { class: 'gic' }, icon), title), ...kids));
    const url = h('input', { type: 'text', placeholder: 'https://script.google.com/macros/s/…/exec', value: c ? c.url : '', 'aria-label': 'Adres aplikacji internetowej skryptu', style: { width: '100%', margin: '6px 0' } });
    const ta = h('textarea', { readonly: true, rows: 6, style: { width: '100%', fontFamily: 'monospace', fontSize: '11px' } }); ta.value = code;
    const stat = h('div', { class: 'gstat' }), stat2 = h('div', { class: 'gstat gstat2' }), fix = h('details', { class: 'gfix' });
    // Wynik widać w dwóch miejscach: na górze okna i tuż pod polem adresu (okno jest długie, przycisk leży na dole)
    const setStat = (cls, icon, title, sub) => { for (const el of [stat, stat2]) { el.className = 'gstat ' + (el === stat2 ? 'gstat2 ' : '') + cls; el.innerHTML = ''; el.append(h('span', { class: 'gsi' }, icon), h('div', {}, h('b', {}, title), sub ? h('div', { class: 'gsub' }, sub) : null)); } };
    if (c) setStat(this._ok ? 'ok' : 'idle', this._ok ? '✅' : '🔌', this._ok ? 'Połączono z Drive' : 'Adres zapisany, połączenie niesprawdzone', this._ok ? 'Skrypt odpowiada. Przycisk ☁ Wyślij na Drive działa.' : 'Kliknij „Zapisz i sprawdź” na dole.');
    else setStat('bad', '⛔', 'Drive niepołączony', 'Wysyłka rolek na Drive i zapis pomysłów do arkusza nie działają. Przejdź kroki 1 do 5 (ok. 3 minut, raz).');
    const ad = h('textarea', { rows: 3, placeholder: 'Wklej tutaj cały kod ze skryptu (w edytorze skryptu: Ctrl+A, potem Ctrl+C)', style: { width: '100%', fontFamily: 'monospace', fontSize: '11px' } });
    const adopt = h('details', { class: 'gfix gadopt' }, h('summary', {}, '🔑 Wynik „hasło inne niż w skrypcie”? Przejmij hasło ze skryptu (bez nowego wdrożenia)'),
      h('div', { class: 'gnote' }, 'Skrypt ma wpisane hasło z przeglądarki, w której kliknięto „Kopiuj kod”. W tej przeglądarce jest inne. Wklej kod ze skryptu, a aplikacja przejmie jego hasło.'), ad,
      h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => { const m = String(ad.value).match(/const\s+TOKEN\s*=\s*'([^']{6,80})'/); if (!m) { setStat('bad', '⛔', 'Nie widzę hasła w wklejonym kodzie', 'Wklej cały kod ze skryptu (zaczyna się od /* PO CO TO JEST). Szukam linii: const TOKEN = \'…\''); return; } try { localStorage.setItem(this.KT, m[1]); } catch { /* nic */ } ad.value = ''; toast('Hasło przejęte ze skryptu.', 'ok'); run(); } }, '🔑 Przejmij hasło i sprawdź')));
    const row = (msg, what) => h('div', { class: 'gfr' }, h('div', { class: 'gfm' }, msg), h('div', {}, what));
    fix.append(h('summary', {}, '🛟 Coś nie działa? Najczęstsze komunikaty i co zrobić'),
      row('„Nie znaleziono funkcji skryptu: doGet” (lub Studio: „Skrypt Google zwrócił stronę błędu”)', li('Kod wklejony ', b('do środka'), ' domyślnej ', k('function myFunction() {'), '. Zrób ', k('Ctrl+A'), ' → ', k('Delete'), ', wklej kod jeszcze raz (krok 3), potem nowa wersja wdrożenia (ramka „Zmieniasz kod?” w kroku 4).')),
      row('„Skrypt wymaga logowania”', li('Wdróż → Zarządzaj wdrożeniami → ołówek → Kto ma dostęp: ', b('Wszyscy'), ' → Wdróż.')),
      row('„Hasło w skrypcie jest inne niż w aplikacji”', li('Kliknij „Kopiuj kod skryptu” w kroku 1, wklej do skryptu (krok 3) i zrób nową wersję wdrożenia.')),
      row('„Stara wersja skryptu”', li('To samo: nowy kod z kroku 1 i Wdróż → Zarządzaj wdrożeniami → ołówek → ', b('Nowa wersja'), ' → Wdróż.')),
      row('„To nie jest adres aplikacji internetowej”', li('Adres ma zaczynać się od ', k('https://script.google.com/macros/s/'), ' i kończyć na ', k('/exec'), ' (nie na /dev).')));
    const body = h('div', {},
      h('div', { class: 'gtl' }, h('b', {}, 'TL;DR: '), 'wklej kod w script.google.com, wdróż jako aplikację internetową (dostęp ', b('Wszyscy'), '), wklej adres ', k('/exec'), ' na dole. Raz, ok. 3 minut.'),
      stat,
      h('div', { class: 'gnote' }, '💡 Po co: przycisk ☁ Wyślij na Drive wrzuca gotową rolkę do folderu „Śmiało – Rolki”, skąd agent bierze ją do Metricool. Bez skryptu: przeciągnij plik mp4 na Drive ręcznie do folderu rolki.'),
      step(1, '📋', 'Skopiuj kod skryptu',
        h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => navigator.clipboard.writeText(code).then(() => toast('Skopiowano kod skryptu', 'ok')).catch(() => { ta.select(); toast('Zaznaczono kod: skopiuj Ctrl+C', 'warn'); }) }, '📋 Kopiuj kod skryptu')),
        h('div', { class: 'gnote' }, 'Hasło i folder są już w kodzie. Niczego w nim nie edytujesz.'),
        h('details', { class: 'gsmall' }, h('summary', {}, 'Pokaż kod'), ta)),
      step(2, '🌐', 'Otwórz nowy projekt Apps Script',
        h('div', { class: 'row' }, L('https://script.google.com/home/projects/create', '🌐 script.google.com → Nowy projekt')),
        h('div', { class: 'gnote' }, 'Zaloguj się na konto, na którym leży folder „Śmiało – Rolki” (smialo.lec@gmail.com).')),
      step(3, '✂️', 'Wklej kod: najpierw skasuj wszystko',
        li(b('1.'), ' Kliknij w pole z kodem i naciśnij ', k('Ctrl+A'), ' → ', k('Delete'), ' (znika domyślne ', k('function myFunction() {}'), ').'),
        li(b('2.'), ' Wklej kod: ', k('Ctrl+V'), '. ', b('3.'), ' Zapisz: ', k('Ctrl+S'), '.'),
        h('div', { class: 'gwarn' }, '⚠️ ', b('Najczęstszy błąd:'), ' kod wklejony do środka ', k('function myFunction() {'), ' … ', k('}'), '. Pierwsza linia po wklejeniu ma zaczynać się od ', k('/* PO CO TO JEST'), ', a nie od ', k('function'), '.')),
      step(4, '🚀', 'Wdróż jako aplikację internetową',
        li(b('1.'), ' Niebieski przycisk ', b('Wdróż'), ' (prawy górny róg) → ', b('Nowe wdrożenie'), '.'),
        li(b('2.'), ' Koło zębate ⚙ obok „Wybierz typ” → ', b('Aplikacja internetowa'), '.'),
        li(b('3.'), ' Wykonaj jako: ', b('Ja'), '  ·  Kto ma dostęp: ', b('Wszyscy'), ' → ', b('Wdróż'), '.'),
        li(b('4.'), ' Okno uprawnień: ', b('Autoryzuj dostęp'), ' → wybierz konto → ', b('Zaawansowane'), ' → „Przejdź do … (niebezpieczne)” → ', b('Zezwól'), '. (To Twój własny skrypt, nikt inny go nie ma.)'),
        li(b('5.'), ' Skopiuj ', b('Adres URL aplikacji internetowej'), ' (kończy się na ', k('/exec'), ').'),
        h('details', { class: 'gsmall' }, h('summary', {}, '🔁 Zmieniasz kod w istniejącym skrypcie?'), h('div', { class: 'gli' }, 'Wdróż → ', b('Zarządzaj wdrożeniami'), ' → ołówek ✏️ → Wersja: ', b('Nowa wersja'), ' → Wdróż. Adres ', k('/exec'), ' zostaje ten sam. Bez nowej wersji działa stary kod.'))),
      step(5, '🔗', 'Wklej adres i sprawdź', url, h('div', { class: 'gnote' }, 'Potem kliknij „Zapisz i sprawdź”. Wynik pojawi się tuż poniżej.'), stat2, adopt),
      fix);
    const run = async () => {
      const u = url.value.trim();
      const show = () => { try { stat2.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* nic */ } };
      if (!this.urlOk(u)) { setStat('bad', '⛔', 'Zły adres', this.errMsg({ code: 'bad_url' })); fix.open = true; toast('Zły adres: ma kończyć się na /exec.', 'warn', 8000); show(); return false; }
      setStat('run', '⏳', 'Sprawdzam połączenie…', u.replace(/^(.{40}).*(.{12})$/, '$1…$2')); show();
      try {
        const j = await this.gas({ action: 'ping' }, u, this.token()); this.save({ url: u, token: this.token() }); this._ok = (j.ver || 0) >= this.NEED_VER;
        if (!this._ok) { setStat('bad', '⚠️', 'Połączono, ale stara wersja skryptu', 'Wklej nowy kod (krok 1 i 3) i zrób Nowa wersja wdrożenia.'); fix.open = true; toast('Skrypt Drive jest w starej wersji.', 'warn', 8000); show(); return false; }
        setStat('ok', '✅', 'Połączono z Drive', 'Folder: ' + (j.name || 'Śmiało – Rolki') + ' · skrypt v' + (j.ver || '?')); toast('Drive połączony. Folder: ' + (j.name || 'Śmiało – Rolki'), 'ok', 6000); try { Term.add('DRIVE', 'skrypt Google: połączony (v' + (j.ver || '?') + ')', 'ok'); } catch (e) { /* terminal opcjonalny */ }
        if (after) setTimeout(after, 150); return true;
      } catch (e) {
        const t = errText(e), tok = /Hasło/.test(t);
        if (tok) { setStat('bad', '🔑', 'Hasło w skrypcie jest inne niż w tej przeglądarce', 'Adres jest dobry, skrypt odpowiada. Nic nie wdrażasz od nowa: w edytorze skryptu zrób Ctrl+A → Ctrl+C, wklej w polu „Przejmij hasło” poniżej i kliknij przycisk.'); adopt.open = true; try { adopt.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch { /* nic */ } }
        else { setStat('bad', '⛔', 'Nie udało się połączyć', t); fix.open = true; show(); }
        toast(tok ? 'Skrypt odpowiada, ale hasło jest inne: przejmij je ze skryptu (pole pod adresem).' : 'Drive: ' + t, 'warn', 10000);
        try { Term.bad('DRIVE', 'ustawienia: ' + t); } catch (e2) { /* terminal opcjonalny */ } return false;
      }
    };
    const m = modal('☁ Ustawienia Drive: Śmiało – Rolki', body, [{ t: 'Zapisz i sprawdź', cls: 'pri', keep: true, fn: async (close) => { if (await run()) setTimeout(close, 1400); return false; } }, ...(c ? [{ t: 'Odłącz', cls: 'bad', fn: () => { try { localStorage.removeItem(this.K); } catch { /* nic */ } this._ok = false; toast('Drive odłączony.', 'warn'); } }] : []), { t: 'Zamknij' }]);
    m.box.classList.add('gwiz');
  },
};

// ── Spontaniczny pomysł → nowy wiersz w arkuszu „Lista rolek” na Drive (skrypt Drive w wersji 3). Pomysł najpierw trafia do kolejki w przeglądarce,
// więc nie ginie, gdy Drive nie jest skonfigurowany albo sieć zawiedzie; znika z kolejki dopiero po potwierdzeniu zapisu w arkuszu. ──
const QuickIdea = {
  K: 'css-quick-ideas', busy: false,
  load() { try { const a = JSON.parse(localStorage.getItem(this.K) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } },
  store(a) { try { localStorage.setItem(this.K, JSON.stringify(a.slice(-100))); } catch { /* brak pamięci */ } },
  OLD: 'Skrypt Drive jest w starej wersji (bez zapisu do Listy rolek). W ⚙ Ustawienia Drive skopiuj nowy kod, wklej go w skrypcie (script.google.com), potem Wdróż → Zarządzaj wdrożeniami → ołówek → Wersja: Nowa wersja → Wdróż. Zaakceptuj dodatkowe uprawnienie do arkuszy Google (to Twój własny skrypt).',
  async send(it) {
    if (!DriveUp.cfg()) throw new Error('Drive nie jest skonfigurowany (⚙ Ustawienia Drive).');
    try { return await DriveUp.gas({ action: 'idea', text: it.text, typ: it.typ }); } catch (e) { if (/\baction$/.test(errText(e))) throw new Error(this.OLD); throw e; }
  },
  // Zapis jednego pomysłu: {ok:true,row,url,dup} albo {ok:false,pending:true,err}
  async save(text, typ) {
    const q = this.load(), it = { id: uid('i'), text: String(text || '').replace(/\s+/g, ' ').trim(), typ: typ || 'R', ts: Date.now() }; if (!it.text) return { ok: false, err: 'Wpisz pomysł.' };
    q.push(it); this.store(q);
    try { const r = await this.send(it); this.store(this.load().filter((x) => x.id !== it.id)); this.flush(); return { ok: true, row: r.row, url: r.url, dup: !!r.dup }; }
    catch (e) { return { ok: false, pending: true, err: errText(e) }; }
  },
  // Wysyła zaległe pomysły (po konfiguracji Drive, po sieciowej awarii, przy starcie aplikacji). Po cichu, chyba że loud.
  async flush(loud) {
    if (this.busy || !DriveUp.cfg()) return 0; this.busy = true; let n = 0;
    try { for (const it of this.load()) { try { await this.send(it); this.store(this.load().filter((x) => x.id !== it.id)); n++; } catch (e) { if (loud) toast('Pomysły czekają w kolejce: ' + errText(e), 'warn', 8000); break; } } }
    finally { this.busy = false; }
    if (n) toast('Wysłano zaległe pomysły do Listy rolek: ' + n, 'ok', 6000); return n;
  },
};
