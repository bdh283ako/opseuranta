import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  schemaFilter: ["public", "wellbeing"],
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      process.env.SCALINGO_POSTGRESQL_URL ??
      "postgresql://opseuranta:opseuranta_local@127.0.0.1:5433/opseuranta",
  },
});
