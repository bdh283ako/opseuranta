# Opseuranta – Suunnitteluperiaatteet (Design Principles)

Tämä dokumentti kokoaa Opseurannan arkkitehtuuri-, tietosuoja-, tietoturva-, käyttöliittymä- ja tekoälyperiaatteet. Periaatteet ohjaavat sekä ihmis- että agenttikehitystä (`.agents/rules/`).

---

## 1. Arkkitehtuuri ja portattavuus
- **Yksi standardiajuri:** Tietokantakerros käyttää yksinomaan `pg` + `drizzle-orm/node-postgres` (`DATABASE_URL` / `SCALINGO_POSTGRESQL_URL`) ilman vendor-spesifejä SDK-kirjastoja.
- **Versioidut `.sql`-migraatiot:** Skeemamuutokset hallitaan aina `drizzle/`-kansion SQL-migraatioilla (`npm run db:generate` + `npm run db:migrate`).
- **GitHub-first-julkaisu:** Kaikki tuotantokoodi kulkee `origin/main`-haaran kautta (Scalingo Auto-Deploy). Suora `git push scalingo` CLI:stä on kielletty (`.agents/rules/github-first-deploy.md`).
- **EU-siirrettävyys:** Paikallinen Docker PostgreSQL 17, Scalingo `osc-fr1` (Ranska) ja sama migraatioputki toimivat ilman toimittajalukkoa.

## 2. Tietosuoja ja skeemaeristys (Privacy by Design)
- **Skeematason eristys:** Arkaluontoinen hyvinvointi- ja mielialadata (GDPR 9 art.) sijaitsee erillisessä `wellbeing`-skeemassa. Ulkoiset liittimet, `/comparethetruth`, `/suunnittelu` ja `/apuri` eivät koskaan lue tai kirjoita `wellbeing`-skeemaan (`touchesWellbeingSchema: false`).
- **Ei kirjaus- eikä esitysdataa GitHubiin:** `RAW/`, `.xlsx`, `.xlsm`, `.xls`, `.ods`, `.pptx`, `.ppt`, `.odp`, `.csv`, `.tsv`, `.pdf`, `.ics` ja `.env*` (paitsi `.env.example`) on pysyvästi rajattu pois versionhallinnasta (`.gitignore` + `.agents/rules/no-personal-or-presentation-data.md`).
- **Muistipohjainen tiedostokäsittely:** Selaimen kautta ladatut `.xlsx`- ja `.pdf`-tiedostot puretaan vain RAM-muistissa eikä raakatiedostoja tallenneta levylle tai lokiteta.
- **PII-suodatus ja salaisuuksien peitto:** `src/lib/privacy-guard.ts` (`stripFinnishPii`, `redactSecrets`, `sanitizeExternalText`, `sanitizeLogSummary`) ajetaan ennen tallennusta, lokitusta ja tekoälykutsuja.

## 3. Totuusrekisteri vs. Skenaariot
- **Virallinen data on lukittua (`read-only`):** `/kurssit`-näkymä näyttää kurssien tilan ja arvosanan vain luku -tilassa (myös `PATCH /api/courses` estää `status`- ja arvosanamuutokset).
- **Ristiriitavertailu (`read-only`):** `/comparethetruth` näyttää erot RAW-datan ja ulkoisten lähteiden välillä ilman korjaus- tai ylikirjoituspainikkeita.
- **Lähdehierarkia:**
  1. **Peppi** (`mynet.haaga-helia.fi`) — viralliset suoritukset, arvosanat ja ilmoittautumistilat (`Hyväksytty`, `Odottaa`, `Hylätty`).
  2. **Moodle** — meneillään olevien kurssien tilanne ja määräajat (arkistoituu historiaksi, jos kurssi on suoritettu Pepissä).
  3. **Lukkarikone** — vain tulevat opetuskerrat (menneet suodatetaan).
- **Skenaariomallinnus selaimessa:** `/suunnittelu`-sivu mahdollistaa uusintatenttien, arvosanakorotusten, kurssivalintojen ja suuntautumisen (`Ohjelmistokehitys` vs. `Digitaaliset palvelut`) mallintamisen 100 % selaimessa koskematta tietokantaan.
- **Kaksivaiheinen tuonti (Esikatselu → Vahvistus):** Peppi-, iCal- ja Excel-tuonnit tarkistavat ensin kannan nykytilan ja näyttävät tarkan muutosyhteenvedon (`+uutta`, `~muuttuu ennen→jälkeen`, `-poistuu`, `ennallaan`) ennen lähteen datan korvaamista.

## 4. Nelikerroksinen syvyyspuolustus (Security)
1. **Reunasuojaus (Cloudflare 1A + 1C):** Proxy (`proxied: true`) + `Full (strict)` SSL + valinnainen `BLOCK_SCALINGO_HOST=true` (`403` suorille `*.scalingo.io`-kutsuille).
2. **Sovelluksen portinvartija (`src/middleware.ts`):** Cloudflare Turnstile (`opseuranta_human`, 24 h), `isEmailAllowed(session.email)` **joka pyynnöllä**, Origin/CSRF-suoja mutatoiville pyynnöille ja `/robots.txt` (`Disallow: /`).
3. **API-kerros (`src/lib/auth/guard.ts`):** Jokainen suojattu `/api/*`-reitti kutsuu itse `requireAuth()`-suojaa (Defense-in-Depth) + kevyt rate limit (`429`) kalliille reiteille (`/api/ai/chat`, `/api/import/raw`, `/api/sync/*`, `/api/turnstile/verify`).
4. **HTTP-turvaotsikot (`next.config.ts`):** `Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` ja `X-Robots-Tag: noindex, nofollow`.

## 5. Modern Web Guidance v1 (Responsiivisuus & saavutettavuus)
Sääntö: `.agents/rules/modern-web-ui-standards.md` (`trigger: always_on`).
- **Baseline-first:** `dvh`, `viewportFit: "cover"`, `scrollbar-gutter: stable`, `text-wrap: balance/pretty`, `tabular-nums`, `overscroll-contain`, `Array.prototype.toSorted()`.
- **Näyttökoot (360 px → 768 px → 1280 px):**
  - Täysi vaakavalikko `xl:flex`; kapeammilla näytöillä vieritettävä mobiilinavigaatio (`min-h-11`).
  - `min-w-0` kaikille CSS Grid -kaaviokorteille ja responsiiviset akselileveydet.
  - Yli 4 sarakkeen taulukoille (`/kurssit`, `/suunnittelu`, `/comparethetruth`) mobiilikorttinäkymä (`md:hidden`).
- **Kosketus & iOS:** Kosketuskohteet ≥ `44×44 px` mobiilissa ja syötekentät ≥ `16px` (`text-base sm:text-sm` / `text-base sm:text-xs`).
- **Saavutettavuus:** *"Siirry sisältöön"* -hyppylinkki, `:focus-visible`, `aria-current="page"`, `aria-live="polite"`, `aria-expanded`, `aria-pressed` ja `prefers-reduced-motion: reduce`.

## 6. Tekoälyapuri (`/apuri`)
- **Kuunteleva ensin:** Ensisijainen rooli on rauhallinen kuuntelu; ei eskalointiehdotuksia heti alussa.
- **Selainkohtainen muisti:** Keskustelu pysyy vain selaimen `sessionStorage`-muistissa (`Cache-Control: no-store`).
- **Valinnainen opintoyhteenveto (opt-in):** Käyttäjä voi itse klikata *"Liitä oma opintoyhteenveto (ei wellbeing)"* (`GET /api/ai/study-context`), ja `stripFinnishPii()` ajetaan myös jokaiselle yksittäiselle chat-viestille ennen Gemini API -kutsua.
- **Otsikkotasoinen moderoijajatko:** Mahdollinen jatkoyhteys varmistettuun moderoijaan lähettää vain käyttäjän hyväksymän henkilötiedottoman tiivistelmän.

## 7. Automaattinen auditointi (Lighthouse CI & ajastus)
- **Takaportiton CI-auditointi (`.github/workflows/lighthouse-ci.yml`, `lighthouserc.json`):** GitHub Actions ajaa sovelluksen tyhjällä PostgreSQL 17 -testikannalla ja kirjautuu sisään kertakäyttöisellä HS256 CI-istuntotokenilla (`scripts/lhci-session-header.mjs`) ilman ohitusreittejä tuotantokoodissa.
- **Mobiilibudjetit:** Accessibility ≥ `0.90` (`error`), CLS ≤ `0.1` (`error`), Best Practices ≥ `0.90` (`warn`), Performance ≥ `0.75` (`warn`), LCP ≤ `3000 ms` (`warn`).
- **Ajastus:** Pyörii koodimuutosten (`push` / `pull_request`), viikoittaisen ajastuksen (`cron: "0 6 * * 1"`) sekä manuaalisen käynnistyksen (`workflow_dispatch`) yhteydessä. Ajastettu ja manuaalinen ajo auditoi lisäksi tuotannon ulkoreunan (`https://opseuranta.anakana.fi/login`) sekä ajaa `modern-web-guidance legacy-scan`.
