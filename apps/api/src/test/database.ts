/**
 * Testdatabase: maakt per testbestand een lege database aan en voert de migraties uit.
 * Nodig: TEST_DATABASE_URL naar een PostgreSQL 16-server met een gebruiker die databases mag maken
 * (lokaal bijvoorbeeld via docker compose, in CI de servicecontainer). Zonder die variabele
 * worden de databasetests overgeslagen.
 */
import { randomBytes } from "node:crypto";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { migreer } from "../db/migreer.js";
import * as schema from "../db/schema/index.js";
import type { Database } from "../db/verbinding.js";

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

if (!TEST_DATABASE_URL && process.env.TEST_DATABASE_VERPLICHT === "true") {
  throw new Error("TEST_DATABASE_URL ontbreekt, terwijl de databasetests verplicht zijn (CI)");
}

export type Testdatabase = {
  url: string;
  /** Verbinding als de gebruiker uit TEST_DATABASE_URL (eigenaar; voor het klaarzetten van testgegevens). */
  beheer: pg.Pool;
  beheerDb: Database;
  opruimen: () => Promise<void>;
};

export async function maakTestdatabase(): Promise<Testdatabase> {
  if (!TEST_DATABASE_URL) throw new Error("TEST_DATABASE_URL ontbreekt");
  const naam = `langshetveld_test_${randomBytes(4).toString("hex")}`;
  const hoofd = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await hoofd.connect();
  await hoofd.query(`CREATE DATABASE ${naam}`);
  await hoofd.end();

  const url = new URL(TEST_DATABASE_URL);
  url.pathname = `/${naam}`;
  await migreer(url.toString());

  const beheer = new pg.Pool({ connectionString: url.toString() });
  return {
    url: url.toString(),
    beheer,
    beheerDb: drizzle(beheer, { schema }),
    opruimen: async () => {
      await beheer.end();
      const c = new pg.Client({ connectionString: TEST_DATABASE_URL });
      await c.connect();
      await c.query(`DROP DATABASE IF EXISTS ${naam} WITH (FORCE)`);
      await c.end();
    },
  };
}
