/**
 * Voert de databasemigraties uit (D10j). Draait met de eigenaarsrol, nooit met de api-gebruiker.
 * Gebruik: DATABASE_URL=postgres://… pnpm --filter @langshetveld/api db:migreer
 */
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { maakPool } from "./verbinding.js";

export const MIGRATIEMAP = fileURLToPath(new URL("../../drizzle", import.meta.url));

export async function migreer(databaseUrl: string, ca?: string): Promise<void> {
  const pool = maakPool(databaseUrl, ca, 1);
  try {
    await migrate(drizzle(pool), { migrationsFolder: MIGRATIEMAP });
  } finally {
    await pool.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL ontbreekt");
    process.exit(1);
  }
  await migreer(url, process.env.DATABASE_CA);
  console.log("Migraties uitgevoerd");
}
