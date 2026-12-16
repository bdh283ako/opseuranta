import fs from "node:fs";
import path from "node:path";
import { createPool } from "../src/db";

const envPath = path.join(process.cwd(), ".env.local");
if (!process.env.DATABASE_URL && fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

const VALID_DB_NAME = /^[a-zA-Z_][a-zA-Z0-9_]{0,62}$/;
const PROTECTED_DBS = new Set(["postgres", "template0", "template1"]);

function assertValidDbName(name: string, label: string): void {
  if (!VALID_DB_NAME.test(name)) {
    throw new Error(`Virheellinen ${label}: "${name}". Sallitut merkit: a-z, A-Z, 0-9, _.`);
  }
}

function getMaintenanceUrl(baseUrl: string): { maintenanceUrl: string; defaultDb: string; host: string; port: string } {
  const parsed = new URL(baseUrl);
  const defaultDb = parsed.pathname.replace(/^\//, "") || "opseuranta";
  parsed.pathname = "/postgres";
  return {
    maintenanceUrl: parsed.toString(),
    defaultDb,
    host: parsed.hostname,
    port: parsed.port || "5432",
  };
}

async function createBranch(branchName: string, sourceDbArg?: string) {
  assertValidDbName(branchName, "haaranimi");
  const baseUrl =
    process.env.DATABASE_URL ??
    "postgresql://opseuranta:opseuranta_local@127.0.0.1:5433/opseuranta";
  const { maintenanceUrl, defaultDb, host, port } = getMaintenanceUrl(baseUrl);
  const sourceDb = sourceDbArg ?? defaultDb;
  assertValidDbName(sourceDb, "lähdekanta");

  if (branchName === sourceDb || PROTECTED_DBS.has(branchName)) {
    throw new Error(`Haaran nimi "${branchName}" ei voi olla suojattu tai lähdekanta.`);
  }

  const maintPool = createPool(maintenanceUrl);
  try {
    // Terminate active sessions on sourceDb so TEMPLATE clone can proceed
    await maintPool.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [sourceDb]
    );

    await maintPool.query(`CREATE DATABASE "${branchName}" TEMPLATE "${sourceDb}"`);

    // Verify wellbeing schema exists in the cloned branch
    const branchUrl = new URL(baseUrl);
    branchUrl.pathname = `/${branchName}`;
    const branchPool = createPool(branchUrl.toString());
    try {
      const res = await branchPool.query(
        `SELECT schema_name FROM information_schema.schemata WHERE schema_name = 'wellbeing'`
      );
      const hasWellbeing = res.rows.length > 0;
      console.log(
        `Haara "${branchName}" luotu kannasta "${sourceDb}" (${host}:${port}). wellbeing-skeema: ${
          hasWellbeing ? "OK" : "PUUTTUU"
        }`
      );
    } finally {
      await branchPool.end();
    }
  } finally {
    await maintPool.end();
  }
}

async function dropBranch(branchName: string) {
  assertValidDbName(branchName, "haaranimi");
  const baseUrl =
    process.env.DATABASE_URL ??
    "postgresql://opseuranta:opseuranta_local@127.0.0.1:5433/opseuranta";
  const { maintenanceUrl, defaultDb, host, port } = getMaintenanceUrl(baseUrl);

  if (PROTECTED_DBS.has(branchName) || branchName === defaultDb) {
    throw new Error(`Suojattua tai pääkantaa "${branchName}" ei voi poistaa.`);
  }

  const maintPool = createPool(maintenanceUrl);
  try {
    await maintPool.query(
      `SELECT pg_terminate_backend(pid)
       FROM pg_stat_activity
       WHERE datname = $1 AND pid <> pg_backend_pid()`,
      [branchName]
    );
    await maintPool.query(`DROP DATABASE IF EXISTS "${branchName}"`);
    console.log(`Haara "${branchName}" poistettu (${host}:${port}).`);
  } finally {
    await maintPool.end();
  }
}

async function main() {
  const [command, branchName, sourceDb] = process.argv.slice(2);
  if (!command || !branchName) {
    console.error("Käyttö: tsx scripts/db-branch.ts <create|drop> <haaranimi> [lähdekanta]");
    process.exit(1);
  }
  if (command === "create") {
    await createBranch(branchName, sourceDb);
  } else if (command === "drop") {
    await dropBranch(branchName);
  } else {
    console.error(`Tuntematon komento: ${command}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Haaraoperaatio epäonnistui:", err instanceof Error ? err.message : err);
  process.exit(1);
});
