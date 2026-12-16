# Julkaisua edeltävä tietosuoja- ja salaisuustarkistuslistan pohja

Käytä tätä tarkistuslistaa ennen jokaista julkista `git push` -komentoa:

- [ ] `.gitignore` estää `.env*` (paitsi `.env.example`), `RAW/`, `*.xlsx`, `*.csv`, `*.pdf`, `*.ics`, `*.dump`, `*.log`.
- [ ] Koodissa tai dokumentaatiossa ei ole kovakoodattuja `wstoken`-, `ICAL_FEED_URL`- tai `DATABASE_URL`-salaisuuksia.
- [ ] Koodissa tai dokumentaatiossa ei ole henkilötunnuksia (HETU), opiskelijanumeroita, kotiosoitteita, sähköposteja tai henkilönimiä.
- [ ] `wellbeing`-skeemaan ei viitata ulkoisissa liittimissä (`touchesWellbeingSchema: false`) eikä `/comparethetruth`-näkymässä.
- [ ] `npx tsc --noEmit` menee läpi ilman virheitä.
- [ ] `git status` ja `git diff --cached` tarkistettu ennen pushia.
