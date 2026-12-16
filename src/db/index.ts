import { drizzle } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";
import * as schema from "./schema";

const DEFAULT_LOCAL_URL =
  "postgresql://opseuranta:opseuranta_local@127.0.0.1:5432/opseuranta";

function buildPoolConfig(connectionString: string): PoolConfig {
  let ssl: PoolConfig["ssl"] = undefined;

  try {
    const url = new URL(connectionString);
    const sslmode = url.searchParams.get("sslmode")?.toLowerCase();
    const forceSsl = process.env.DATABASE_SSL?.toLowerCase() === "true";

    if (
      forceSsl ||
      sslmode === "require" ||
      sslmode === "verify-full" ||
      sslmode === "verify-ca" ||
      sslmode === "prefer" ||
      sslmode === "no-verify"
    ) {
      ssl = {
        rejectUnauthorized: sslmode === "verify-full" || sslmode === "verify-ca",
      };
    }
  } catch {
    if (process.env.DATABASE_SSL?.toLowerCase() === "true") {
      ssl = { rejectUnauthorized: true };
    }
  }

  return {
    connectionString,
    max: 10,
    ssl,
  };
}

export function createPool(connectionString?: string): Pool {
  const url =
    connectionString ??
    process.env.DATABASE_URL ??
    process.env.SCALINGO_POSTGRESQL_URL ??
    DEFAULT_LOCAL_URL;
  return new Pool(buildPoolConfig(url));
}

const globalForDb = globalThis as unknown as {
  pgPool: Pool | undefined;
};

export const pool = globalForDb.pgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.pgPool = pool;
}

export const db = drizzle(pool, { schema });
export * from "./schema";
