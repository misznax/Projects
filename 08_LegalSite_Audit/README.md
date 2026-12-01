# 08 · LegalSite Audit (PL)

Audyt zgodności strony WWW z prawem PL/UE: skan URL → profil działalności → weryfikacja ustaleń (5 odpowiedzi) → raport „Braki” z podziałem na **warstwę klienta** (co dostarczyć) i **warstwę wykonawcy** (gdzie / jak / kroki / linki) → plan naprawczy, PDF/CSV, szkice dokumentów (PROJEKT).

Nie wystawia „100% zgodna”, nie liczy jednego % zgodności. Każde ustalenie ma: rodzaj (obowiązek / zależny od warunków / dobra praktyka / rekomendacja techniczna), podstawę prawną, stopień weryfikacji podstawy (`verified`/`partial`/`unverified` + data `verifiedOn`), pewność wykrycia, CO / DLACZEGO / JAK.

## Architektura (zero nowych usług)
- Frontend: `src/` (vanilla JS, bez bundlera) → `python3 build.py` → `index.html` (składany do `00_Worker/dist/08/`).
- Backend: moduły `api/*.mjs` importowane przez `00_Worker/worker.js` → `/api/lsa/*` (za Cloudflare Access, nagłówek `Cf-Access-Authenticated-User-Email`).
- Dane: D1 `projects-stats` (binding `DB`), tabele `lsa_*` tworzone leniwie przy pierwszym żądaniu.
- Deploy: push na `main` → GitHub Actions (`deploy.yml`). **Gałąź ≠ prod** – merge do `main` tylko za zgodą.

## Pliki
| plik | rola |
|---|---|
| `api/ssrf.mjs` | ochrona SSRF (http/https, porty 80/443, DoH A+AAAA, prywatne IPv4/IPv6, ręczne redirecty ≤5, limit 1,5 MB, timeout 8 s), robots.txt |
| `api/catalog.mjs` | katalog dostawców (~55), CMP, platformy, linki DPA |
| `api/parse.mjs` | parser HTML bez DOM: skrypty, formularze, tożsamość (NIP z sumą kontrolną), dokumenty, elementy polityki art. 13 |
| `api/scanner.mjs` | skan krokowy (`/scans/:id/step`, 2 URL/krok, max 12 stron) |
| `api/rules.mjs` | silnik reguł (38 reguł), statusy, `collectDeliverables` |
| `api/deliverables.mjs` | lista „co dostarcza klient” + instrukcje dla wykonawcy |
| `api/report.mjs` | raport, CSV (odporny na formula injection), szkice dokumentów |
| `api/index.mjs` | router `lsaHandle` |
| `tools/consent-test.mjs` | test przeglądarkowy zgód (Playwright) – lokalnie lub workflow |
| `.github/workflows/legalsite-consent.yml` | uruchomienie testu zgód z GitHuba (ręcznie, `workflow_dispatch`) |

## Endpointy (`/api/lsa/…`, zapisy wymagają nagłówka `x-lsa: 1`)
`GET /meta` · `GET|POST /audits` · `GET|PUT|DELETE /audits/:id` · `POST /audits/:id/scan` · `POST /scans/:id/step` · `GET /audits/:id/report[.csv]` · `POST /draft/(clause|policy|rcp)` · `PUT /confirm` · `PUT|DELETE /vendors` · `PUT /behavior` · `GET /log`

Skan wymaga `authorized: true` (oświadczenie, że użytkownik jest właścicielem lub ma zlecenie). Limity: skan 20/h, krok 900/h na użytkownika.

## Ograniczenia (uczciwie)
1. Skan jest **statyczny** (bez JS). Test zachowania cookies/skryptów przed zgodą = `tools/consent-test.mjs` (wynik JSON wklejany w zakładce Skan). Bez niego reguły `cookies.prior`/`cookies.reject` mają status „niewykonany test”.
2. Treść strony = dane niezaufane (UI wstawia tylko przez `textContent`).
3. Podstawy prawne ze stopniem `partial`/`unverified` (RODO art. 8/9/44–49, DSA, numery PAD, AI Act art. 50, UPK art. 7a, przycisk odstąpienia) – oznaczone w raporcie; wymagają przeglądu prawnika.
4. Dokumenty generowane = PROJEKTY z `[UZUPEŁNIJ: …]`, nie porada prawna.
5. Dowody: na razie linki (np. Google Drive). Upload plików wymaga R2.
6. Weryfikacja JWT Access działa w pełni po ustawieniu `ACCESS_TEAM` (+ `ACCESS_AUD`) w Workerze.

## Testy
```
node --test 08_LegalSite_Audit/tests/*.test.mjs   # 23 testy: SSRF, parser, reguły, API, podpięcie w Workerze
node 08_LegalSite_Audit/tests/ui.mjs              # przepływ w Chrome (Playwright)
python3 08_LegalSite_Audit/build.py               # przebudowa index.html
python3 00_Worker/build.py                        # dist/ z aplikacją 08
```
Aktualizacja reguł prawa: edytuj `RULES` w `api/rules.mjs`, podbij `RULES_VERSION` i `verifiedOn`.
