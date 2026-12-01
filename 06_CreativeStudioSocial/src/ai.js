/* Warstwa dostawców AI (adaptery): tekst = Claude albo Llama (Worker), obrazy = FLUX (Workers AI), STT = Whisper (Worker). Klucze tylko w Workerze. */
const AI = {
  st: null,
  async status(force) { if (this.st && !force) return this.st; try { const r = await fetch('api/s/status'); this.st = r.ok ? await r.json() : { error: 'HTTP ' + r.status }; } catch (e) { this.st = { error: errText(e) }; } return this.st; },
  async post(url, body, isForm) {
    let r; try { r = await fetch(url, { method: 'POST', headers: isForm ? undefined : { 'content-type': 'application/json' }, body: isForm ? body : JSON.stringify(body) }); } catch (e) { throw new Error('Brak połączenia z serwerem (' + (navigator.onLine ? 'online' : 'offline') + '): ' + errText(e)); }
    const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch { j = { raw: txt.slice(0, 200) }; }
    if (!r.ok) throw new Error(({ no_key: 'Brak klucza dostawcy w Workerze (' + url + ')', rate: 'Limit zapytań na godzinę (spróbuj za chwilę)', forbidden: 'Odmowa dostępu (403)', ai_error: 'Błąd modelu: ' + (j.msg || '') }[j.code]) || ('HTTP ' + r.status + ' ' + (j.msg || j.raw || j.code || ''))); if (/api\/(n\/claude|n\/stt|s\/img)/.test(url)) { try { Flow.pullUsage(2500); } catch (e) { /* licznik jest dodatkiem */ } } return j;
  },
  // Worker ucina pole system do 2000 znaków (reszta zasad i polecenie JSON by przepadły), więc długie zasady idą na początek wiadomości użytkownika (limit 60 000)
  pack(system, user) {
    if (system.length <= 1800) return { system, user };
    return { system: 'Jesteś redaktorem treści trenera personalnego. Zasady, dane i zadanie są w wiadomości użytkownika: przeczytaj je całe i stosuj każdą zasadę.', user: '=== ZASADY (obowiązują bezwzględnie) ===\n' + system + '\n\n=== ZADANIE I DANE ===\n' + user };
  },
  async text(system, user, max = 2200, model) { // zwraca tekst; model: 'claude-haiku-5-5' (domyślnie) | 'claude-sonnet-5-5'
    const p = this.pack(system, user);
    const j = await this.post('api/n/claude', { model: model || 'claude-sonnet-5-5', max_tokens: max, system: p.system, messages: [{ role: 'user', content: p.user }] });
    return ((j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') || '').trim();
  },
  // Naprawa typowych usterek JSON od Llama: nieuciekane cudzysłowy i nowe linie w tekstach, przecinki na końcu, ogrodzenie ```
  fixJson(t) {
    let s = String(t).replace(/```(?:json)?/gi, ''); const i = s.search(/[\[{]/); if (i < 0) return s; s = s.slice(i);
    const close = s.lastIndexOf(s[0] === '{' ? '}' : ']'); if (close > 0) s = s.slice(0, close + 1);
    let o = '', ins = false, key = false; const st = [];
    for (let k = 0; k < s.length; k++) {
      const c = s[k];
      if (!ins) {
        if (c === '"') { const pv = o.replace(/\s+$/, '').slice(-1); key = st[st.length - 1] === 'o' && (pv === '{' || pv === ','); ins = true; }
        else if (c === '{') st.push('o'); else if (c === '[') st.push('a'); else if (c === '}' || c === ']') st.pop();
        o += c; continue;
      }
      if (c === '\\') { o += c + (s[k + 1] || ''); k++; continue; }
      if (c === '"') { const rest = s.slice(k + 1), top = st[st.length - 1]; const end = !rest.trim() || (key ? /^\s*:/.test(rest) : top === 'o' ? /^\s*(\}|,\s*(\}|"[^"\n]{1,40}"\s*:))/.test(rest) : /^\s*(\]|,\s*["{\[\]])/.test(rest)); if (end) { ins = false; o += c; } else o += '\\"'; continue; }
      if (c === '\n') { o += '\\n'; continue; } if (c === '\r') continue; if (c === '\t') { o += ' '; continue; }
      o += c;
    }
    return o.replace(/,\s*([}\]])/g, '$1');
  },
  parseJson(t) {
    const m = String(t).match(/[\[{][\s\S]*[\]}]/); if (!m) throw new Error('Model nie zwrócił JSON: ' + String(t).slice(0, 140).replace(/\s+/g, ' '));
    try { return JSON.parse(m[0]); } catch { /* próbuję naprawić */ }
    try { return JSON.parse(this.fixJson(t)); } catch (e) { throw new Error('Niepoprawny JSON od modelu (' + errText(e) + '): ' + String(t).slice(0, 100).replace(/\s+/g, ' ')); }
  },
  async json(system, user, max = 2800) {
    const ins = '\nOdpowiadaj WYŁĄCZNIE poprawnym JSON, bez komentarzy i bez bloków markdown. Cudzysłowy wewnątrz tekstów zapisuj jako „…”, nigdy jako ".';
    let last = null;
    for (let n = 0; n < 2; n++) { // jedna automatyczna powtórka, gdy odpowiedź nie jest JSON-em
      const t = await this.text(system + ins, user + '\n\nPAMIĘTAJ: odpowiedz WYŁĄCZNIE jednym obiektem JSON, bez tekstu przed i po.' + (n ? '\nPoprzednia odpowiedź nie była poprawnym JSON. Zwróć sam obiekt JSON.' : ''), max);
      try { return this.parseJson(t); } catch (e) { last = e; try { Term.warn('AI', 'odpowiedź bez poprawnego JSON' + (n ? '' : ', ponawiam') + ': ' + errText(e).slice(0, 90)); } catch { /* terminal opcjonalny */ } }
    }
    throw last;
  },
  async vision(system, images, user, max = 1800) { // Claude (gdy jest klucz), inaczej Mistral Small 3.1 na Workers AI
    const st = await this.status(); if (!st.ckey && !(st.ai && st.ai.vision)) throw new Error('Analiza obrazów jest niedostępna: Worker nie zgłasza ani klucza Claude, ani Workers AI.');
    const content = images.map((b64) => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } })); content.push({ type: 'text', text: user });
    const j = await this.post('api/n/claude', { model: 'claude-sonnet-5-5', max_tokens: max, system, messages: [{ role: 'user', content }] });
    return ((j.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') || '').trim();
  },
  async translate(s) { try { return await this.text('Przetłumacz opis obrazu na angielski. Zwróć tylko tłumaczenie, bez cudzysłowów.', s, 400, 'claude-haiku-5-5'); } catch { return s; } },
  async image(prompt, o) { // {w,h,steps,seed} → Blob. FLUX schnell zwraca 1024×1024; proporcje ustawiamy kadrowaniem (bez skalowania w górę)
    o = o || {}; const j = await this.post('api/s/img', { prompt, steps: o.steps || 4, provider: 'flux' });
    const bin = atob(j.image), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); const raw = new Blob([u8], { type: j.mime || 'image/jpeg' });
    if (!o.w || !o.h || Math.abs(o.w / o.h - 1) < 0.02) return raw; const im = await Assets.imgFromBlob(raw), ar = o.w / o.h; let cw = im.naturalWidth, ch = im.naturalHeight; if (cw / ch > ar) cw = Math.round(ch * ar); else ch = Math.round(cw / ar);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch; c.getContext('2d').drawImage(im, (im.naturalWidth - cw) / 2, (im.naturalHeight - ch) / 2, cw, ch, 0, 0, cw, ch); return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Nie udało się przyciąć obrazu'))), 'image/jpeg', 0.93));
  },
  async stt(blob) { const fd = new FormData(); fd.append('file', blob, 'glos.wav'); return (await this.post('api/n/stt', fd, true)).segments || []; },
};
const BRAND_CTX = () => { const b = P.cur.brand; return `Marka: kolory ${b.colors.primary} / ${b.colors.background} / ${b.colors.accent}; styl: ${b.style}.` + (b.rules ? ' Zasady wizualne z referencji: ' + b.rules.slice(0, 600) : ''); };
// Asystent treści: temat → koncepcja, hook, sceny, lektor, CTA, opis, karuzela, stories
async function assistantPlan(brief, opts) {
  const sys = 'Jesteś strategiem treści social media dla polskiego trenera personalnego i twórcy stron WWW (marka: zdrowie, trening, konkret, bez waty i bez marketingowego żargonu). Piszesz po polsku, zwięźle, naturalnie, bez myślników jako ozdobników i bez fraz „w dzisiejszym świecie”. ' + BRAND_CTX();
  const usr = `Brief: ${brief}\nCzas rolki: ok. ${opts.dur || 30} s. Zwróć JSON o strukturze:\n{"concept":"1 zdanie","hook":"pierwsze 2 sekundy, max 9 słów","scenes":[{"dur":sekundy,"kind":"cover|point|list|quote|stat|photo|cta","title":"tekst na ekranie (max 10 słów)","text":"opcjonalny dopisek","items":["dla list"],"num":"dla stat","voice":"tekst lektora do tej sceny","visual":"propozycja ujęcia/grafiki","anim":"propozycja animacji"}],"music":"sugestia muzyki (nastrój, tempo)","cta":"końcowe wezwanie","caption":"opis publikacji, pierwsza linia zatrzymuje, max 600 znaków","hashtags":["max 8"],"carousel":[{"kind":"cover|point|list|quote|stat|steps|flow|chips|meter|recap|cta","title":"","text":"","key":"","items":[],"nodes":[]}],"stories":[{"title":"","text":""}]}\nSceny: 4–7, suma dur ≈ ${opts.dur || 30}. Karuzela: 6–8 slajdów, pierwszy = hook, ostatni = cta lub recap; różnicuj rodzaje slajdów do treści (liczby → stat/meter, kroki → steps, mechanizm → flow). Stories: 3.`;
  return AI.json(sys, usr, 3000);
}
