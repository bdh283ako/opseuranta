# Arkkitehtuuri (<PROJECT_NAME>)

## 1. Tietokantakerros (Standardi PostgreSQL)

- **Ajuri:** `pg.Pool` + `drizzle-orm/node-postgres` (`src/db/index.ts`), ei vendor-lukkoja.
- **Skeemaeristys:**
  - `public`: Opintojaksot (`courses`), periodit (`academic_periods`), suoritukset/tapahtumat (`course_assessments`), opiskelusessiot (`study_sessions`), tavoitteet (`study_goals`), synkronointilokit (`external_sync_runs`).
  - `wellbeing`: Arkaluontoinen hyvinvointidata (`daily_checkins`, `mood_entries`), johon ulkoisilla liittimillä ei ole pääsyä (`touchesWellbeingSchema: false`).
- **Migraatiot & haaroitus:** Versioidut `.sql`-tiedostot (`drizzle/`) ja paikalliset `CREATE DATABASE <haara> TEMPLATE <lähdekanta>` -kloonit (`scripts/db-branch.ts`).

## 2. Liitin- ja tietosuojaputki

```text
Ulkoinen lähde (iCal / Moodle / Peppi-vienti / RAW .xlsx)
   │
   ▼
privacy-guard.ts (stripFinnishPii, sanitizeExternalText, redactSecrets)
   │
   ▼
event-canonicalizer.ts (SHA-256 canonical_key + prioriteetti + confirmed_sources)
   │
   ▼
PostgreSQL `public` (idempotentti upsert)
   │
   ▼
/comparethetruth (vain luku -vertailu RAW vs. rajapinnat)
```

## 3. EU-pilviportattavuus

Sovellus toimii sellaisenaan missä tahansa EU-alueen hallinnoidussa PostgreSQL-palvelussa asettamalla `DATABASE_URL` ja tarvittaessa `?sslmode=require`.
