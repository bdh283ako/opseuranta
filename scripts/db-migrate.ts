import fs from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createPool } from "../src/db";

const envPath = path.join(process.cwd(), ".env.local");
if (
  !process.env.DATABASE_URL &&
  !process.env.SCALINGO_POSTGRESQL_URL &&
  fs.existsSync(envPath) &&
  typeof process.loadEnvFile === "function"
) {
  process.loadEnvFile(envPath);
}

async function main() {
  const pool = createPool();
  try {
    const db = drizzle(pool);
    await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
    console.log("Versioidut SQL-migraatiot ajettu onnistuneesti.");
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Migraatio epäonnistui:", err instanceof Error ? err.message : err);
  process.exit(1);
});
