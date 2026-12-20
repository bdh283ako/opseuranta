# Repository Rules for AI Agents and Contributors

## Ehdoton tietosuoja- ja julkaisusääntö (Zero-Tolerance Rule)

1. **Ei koskaan kirjausdataa GitHubiin:** Älä koskaan commitoi tai pushaa henkilökohtaista opiskelu-, tunti-, arvosana-, kurssi- tai hyvinvointi-/mielialadataa (`RAW/`, `.xlsx`, `.csv`, tietokantadumpit, kuvakaappaukset tai kovakoodatut esimerkit oikeasta datasta).
2. **Ei koskaan esitysdataa GitHubiin:** Älä koskaan commitoi tai pushaa `.pptx`-, `.odp`- tai `.pdf`-esityksiä, niistä purettuja dioja/kaavioita tai niissä esiintyviä henkilökohtaisia lukuja.
3. **Ei koskaan salaisuuksia tai PII-tietoja:** `.env*` (paitsi `.env.example`), iCal-URL-osoitteet, Moodle-tokenit, HETU:t, opiskelijanumerot ja henkilönimet pysyvät aina pois versionhallinnasta ja lokeista.
4. **Skeemaeristys:** Ulkoiset liittimet, `/comparethetruth`, `/suunnittelu` ja `/apuri` eivät koskaan lue tai kirjoita `wellbeing`-skeemaan (`touchesWellbeingSchema: false`).
5. **Kaikki koodi GitHub-putken kautta:** Tuotantodeployt Scalingoon tehdään yksinomaan GitHubin kautta (`origin/main` → Scalingo GitHub Auto-Deploy). Suora `git push scalingo` CLI:stä on kielletty.
6. **Syvyyspuolustus ja suunnitteluperiaatteet:** Noudata [docs/DESIGN-PRINCIPLES.md](docs/DESIGN-PRINCIPLES.md) -dokumenttia ja `.agents/rules/modern-web-ui-standards.md` -sääntöä: jokainen suojattu `/api/*`-reitti kutsuu `requireAuth()`, ja käyttöliittymämuutoksissa tarkistetaan mobiili- ja saavutettavuusvaatimukset (Modern Web Guidance v1).
