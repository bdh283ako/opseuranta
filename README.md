# Opseuranta

**Opseuranta** on avoimen lähdekoodin AMK-opintojen seuranta-, ajankäyttö- ja ennustesovellus, joka kokoaa hajanaisista oppilaitoksen järjestelmistä (Lukkarikone, Moodle, Peppi) sekä paikallisesta Excel-seurannasta saatavan opintodatan yhteen siirrettävään PostgreSQL-tietokantaan.

Sovellus on rakennettu periaatteella **data on öljy, poraustorni on portattava**:
- **Yksi standardiajuri:** `pg.Pool` + `drizzle-orm/node-postgres` ilman vendor-spesifejä tietokanta-SDK:ita. Sama koodi toimii paikallisessa Docker-kontissa ja EU-pilvikannassa (`DATABASE_URL` + `sslmode`).
- **Tietosuoja oletuksena (GDPR Art. 9):** Henkilökohtainen hyvinvointi- ja vireysdata on eristetty omaan `wellbeing`-tietokantaskeemaan, lukittu oletuksena käyttöliittymässä (`Yksityisyystila`) eikä sitä koskaan välitetä ulkoisille rajapinnoille tai lokitiedostoihin.
- **Modulaariset liittimet & kanonisointi:** Ulkoiset lähteet (`ical-feed`, `moodle-rest`, `peppi-export`) kulkevat `privacy-guard.ts`-suodatuksen ja `event-canonicalizer.ts`-deduplikoinnin läpi.
- **Vain luku -vertailu (`/comparethetruth`):** Näyttää rinnakkain RAW-lähteen ja rajapintalähteiden erot ilman automaattisia ylikirjoituksia.

---

## Teknologiapino

- **Frontend & API:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4, Recharts
- **Tietokanta:** PostgreSQL 17 (`docker-compose.yml`, 256 Mt muistiraja), Drizzle ORM (`node-postgres`)
- **Migraatiot & haaroitus:** Versioidut `.sql`-migraatiot (`drizzle/`) + paikalliset `CREATE DATABASE ... TEMPLATE`-kloonit

---

## Paikallinen kehitys (Docker + PostgreSQL)

1. **Kopioi ympäristömuuttujat:**
   ```bash
   cp .env.example .env.local
   ```
2. **Asenna riippuvuudet ja käynnistä PostgreSQL:**
   ```bash
   npm install
   docker compose up -d --wait
   ```
3. **Aja versioidut SQL-migraatiot:**
   ```bash
   npm run db:migrate
   ```
4. **(Valinnainen) Tuo oma paikallinen Excel-seuranta:**
   Sijoita `.xlsx`-tiedosto `RAW/`-kansioon (rajattu pois gitistä) tai aseta `RAW_EXCEL_PATH` `.env.local`-tiedostoon ja aja:
   ```bash
   npm run import:raw
   ```
5. **Käynnistä kehityspalvelin:**
   ```bash
   npm run dev
   ```

---

## Tietokantahaaroitus ja migraatiot

```bash
# Generoi uusi versioitu SQL-migraatio skeemamuutoksesta
npm run db:generate

# Aja migraatiot
npm run db:migrate

# Luo paikallinen testihaara pääkannasta (TEMPLATE-klooni)
npm run db:branch:create -- test_branch

# Poista testihaara
npm run db:branch:drop -- test_branch
```

---

## Tietosuojaperiaatteet

> **EHDOTON SÄÄNTÖ:** GitHubiin ei saa koskaan viedä henkilökohtaista **kirjausdataa** (opiskelutunnit, arvosanat, suoritukset, mieliala-/hyvinvointimerkinnät) eikä edes **esitysdataa** (`.pptx`/`.odp`/`.pdf`-esitykset, kaaviokuvat tai niistä poimitut henkilökohtaiset luvut).

- `RAW/`, `.env*` (paitsi `.env.example`), `.xlsx`, `.pptx`, `.odp`, `.csv`, `.pdf`, `.ics` ja tietokantadumpit on rajattu pois `.gitignore`-tiedostolla.
- `wellbeing`-skeema on eristetty `public`-opintotauluista, eikä yksikään ulkoinen liitin (`touchesWellbeingSchema: false`) tai `/comparethetruth`-näkymä lue tai kirjoita sinne.
- `src/lib/privacy-guard.ts` poistaa henkilötunnukset (HETU), opiskelijanumerot, osoitteet, sähköpostit, osallistujalistat ja vapaat palautteet ennen tallennusta ja lokitusta.

---

## Suunnitteluperiaatteet & tietoturva

Katso täydellinen kooste: [docs/DESIGN-PRINCIPLES.md](docs/DESIGN-PRINCIPLES.md) (ja avoin pohja [docs/DESIGN-PRINCIPLES.template.md](docs/DESIGN-PRINCIPLES.template.md)).

- **4-kerroksinen suojaus:** Cloudflare Proxy (`Full (strict)` SSL) + valinnainen `BLOCK_SCALINGO_HOST=true`, Turnstile (24 h) + `isEmailAllowed` joka pyynnöllä + Origin/CSRF + `/robots.txt`, `requireAuth()` + rate limitit kaikissa API-reiteissä sekä HTTP-turvaotsikot (`next.config.ts`).
- **Totuus vs. skenaariot:** `/kurssit` ja `/comparethetruth` ovat `read-only`; uusintatenttien ja kurssivalintojen mallinnus tehdään selaimessa `/suunnittelu`-sivulla. Peppi-, iCal- ja Excel-tuonnit näyttävät esikatseludiffin ja varoituksen ennen lähteen datan korvaamista.
- **Modern Web Guidance v1:** Responsiivisuus (`360/768/1280 px`, mobiilikortit isoille taulukoille, `dvh`, `tabular-nums`, `≥ 44px` kosketuskohteet, `≥ 16px` syötekentät mobiilissa) ja saavutettavuus on koodattu myös sääntöön [modern-web-ui-standards.md](.agents/rules/modern-web-ui-standards.md).
- **Lighthouse CI & ajastus:** [`.github/workflows/lighthouse-ci.yml`](.github/workflows/lighthouse-ci.yml) ajaa automaattisesti `modern-web-guidance legacy-scan` -tarkistuksen ja Lighthouse CI -auditoinnin (`lighthouserc.json`) koodimuutoksissa sekä joka maanantai aamulla (`0 6 * * 1` UTC) ilman tuotantosalaisuuksia.

---

## Lisenssi

[MIT](LICENSE)
