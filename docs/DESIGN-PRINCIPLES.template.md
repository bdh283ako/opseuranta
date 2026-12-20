# `<PROJECT_NAME>` – Suunnitteluperiaatteet (Design Principles Template)

Tämä mallidokumentti kuvaa avoimen, tietosuojakeskeisen verkkosovelluksen suunnitteluperiaatteet ilman henkilökohtaista dataa tai salaisuuksia. Korvaa `<PLACEHOLDER>`-kentät omassa projektissasi.

## 1. Arkkitehtuuri ja portattavuus
- Standardi tietokanta-ajuri (`pg` + Drizzle `node-postgres`) ja `DATABASE_URL`.
- Versioidut `.sql`-migraatiot ja GitHub-first-julkaisuputki.

## 2. Tietosuoja ja skeemaeristys
- Arkaluontoinen data (esim. GDPR 9 art.) erillisessä `<SENSITIVE_SCHEMA>`-skeemassa (`touchesWellbeingSchema: false` ulkoisille liittimille).
- `RAW/` ja kaikki taulukko-/esitys-/PDF-tiedostot `.gitignore`-säännöissä.
- Muistipohjainen tiedostopurku + PII-suodatus ennen tallennusta ja AI-kutsuja.

## 3. Totuusrekisteri vs. Skenaariot
- Ulkoisista lähteistä tuodut viralliset rivit ovat `read-only`.
- Ennen lähteen datan korvaamista näytetään esikatseludiff (`+uutta`, `~muuttuu`, `-poistuu`, `ennallaan`).
- Skenaario- ja "entä jos?" -mallinnus ajetaan selaimessa koskematta tietokantaan.

## 4. Syvyyspuolustus (Security)
1. Reuna: `<PRIMARY_DOMAIN>` Cloudflare Proxy + `Full (strict)` SSL + suoran PaaS-hostin esto env-muuttujalla.
2. Middleware: Turnstile + sallittujen käyttäjien tarkistus joka pyynnöllä + Origin/CSRF + `/robots.txt`.
3. API: `requireAuth()` jokaisen suojatun reitin alussa + rate limit kalliille reiteille.
4. Otsikot: HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Robots-Tag`.

## 5. Modern Web Guidance v1 (Responsiivisuus & saavutettavuus)
- Baseline-first: `dvh`, `viewportFit: "cover"`, `tabular-nums`, `text-wrap`, `overscroll-contain`, `toSorted()`.
- `360 px → 768 px → 1280 px`: ei vaakaylivuotoa, `min-w-0` kaaviokorteissa, mobiilikortit > 4 sarakkeen taulukoille.
- Kosketuskohteet ≥ `44×44 px`, syötekentät ≥ `16px` mobiilissa, `:focus-visible`, `aria-live`, `prefers-reduced-motion`.

## 6. Tekoälyavustaja (opt-in)
- Kuunteleva ja tilaton, selainmuistissa säilyvä keskustelu.
- Konteksti liitetään vain käyttäjän valinnalla ja PII-suodatuksen läpi.
