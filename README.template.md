# <PROJECT_NAME>

Avoimen lähdekoodin opintojen seuranta-, ajankäyttö- ja ennustesovellus (<INSTITUTION> / <DEGREE_PROGRAM>, tavoite <TARGET_CREDITS> op).

> **Arkkitehtuuriperiaate:** Data pysyy standardissa PostgreSQL-kannassa (`public` + eristetty `wellbeing`-skeema), ja sovellus sekä liittimet ovat täysin portattavissa paikallisesta Dockerista EU-pilveen.

> **EHDOTON SÄÄNTÖ:** GitHubiin ei saa koskaan viedä henkilökohtaista **kirjausdataa** (opiskelutunnit, arvosanat, hyvinvointimerkinnät) eikä **esitysdataa** (`.pptx`/`.odp`/`.pdf`-esitykset tai henkilökohtaiset luvut).

## Ominaisuudet

- **Tilannekuva (`/`):** HOPS-edistyminen, arvosanakeskiarvo ja oman tahdin ennuste vs. virallinen mitoitus (`27 h/op`).
- **Ajankäyttö (`/ajankaytto`):** Kuukausi- ja viikkotunnit sekä opiskelupäiväkohtainen mediaani.
- **Kurssit & HOPS (`/kurssit`):** Suodatettava kurssisuunnitelma ja arvosanaseuranta.
- **Hyvinvointi (`/hyvinvointi`):** Oletuksena lukittu GDPR Art. 9 -suojattu näkymä (`wellbeing`-skeema).
- **Totuusvertailu (`/comparethetruth`):** Vain luku -vertailu paikallisen RAW-lähteen ja rajapintalähteiden välillä.
- **Tietolähteet (`/integraatiot`):** Lukkarikone iCal, Moodle iCal/REST, Peppi-suoritusote ja kanonisointi.

## Käyttöönotto

```bash
git clone https://github.com/<GITHUB_OWNER>/<REPO_NAME>.git
cd <REPO_NAME>
cp .env.example .env.local
npm install
docker compose up -d --wait
npm run db:migrate
npm run dev
```

## Ympäristömuuttujat (`.env.local`)

- `DATABASE_URL`: PostgreSQL-yhteysosoite (paikallinen Docker tai EU-pilvikanta `?sslmode=require`)
- `LUKKARIKONE_ICAL_URL`: `<LUKKARIKONE_ICS_URL>`
- `MOODLE_ICAL_URL`: `<MOODLE_ICS_URL>`
- `MOODLE_BASE_URL`: `<MOODLE_BASE_URL>`
- `MOODLE_WS_TOKEN`: `<MOODLE_WS_TOKEN>`

## Lisenssi

MIT
