import fs from "node:fs";
import path from "node:path";
import { importRawExcel } from "../src/lib/importers/excel-raw-importer";
import { pool } from "../src/db";

const envPath = path.join(process.cwd(), ".env.local");
if (!process.env.DATABASE_URL && fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(envPath);
}

async function main() {
  console.log("Käynnistetään RAW Excel -tuonti...");
  const result = await importRawExcel();
  console.log("Tuonti valmis:", JSON.stringify(result, null, 2));
  await pool.end();
}

main().catch(async (err) => {
  console.error("Tuonti epäonnistui:", err);
  await pool.end();
  process.exit(1);
});
