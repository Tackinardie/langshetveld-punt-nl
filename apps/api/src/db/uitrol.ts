/**
 * Database klaarzetten bij een uitrol (docs/uitrol.md, B3 en B4). Draait in GitHub Actions met de
 * beheergebruiker, vóór de nieuwe API-versie live gaat:
 *
 * 0. de database aanmaken als die nog niet bestaat (zorgVoorDatabase). De beheergebruiker is daardoor
 *    eigenaar en regelt alle rechten zelf: alleen de API-gebruiker mag verbinden, en schema public is
 *    bruikbaar zoals in een standaard PostgreSQL;
 * 1. de migraties uitvoeren (D10j: altijd met de eigenaarsrol, nooit met de api-gebruiker). Vooraf wordt
 *    de beheergebruiker lid van langshetveld_functies (zie zorgVoorFunctierol);
 * 2. de databasegebruiker van de API lid maken van langshetveld_api, langshetveld_platform en
 *    langshetveld_auth (D10d), zonder overerving: de gebruiker heeft zelf geen rechten op tabellen
 *    of schema en krijgt die alleen per transactie met SET LOCAL ROLE. Zo blijft de row-level
 *    security ook bij een fout in de API van kracht;
 * 3. eenmalig de eerste platformbeheerder aanmaken als die er nog niet is.
 *
 * De eerste platformbeheerder krijgt een actief account met een willekeurig wachtwoord dat niemand
 * kent. Hij kiest zijn eigen wachtwoord via Wachtwoord vergeten (S03, E03) en stelt daarna
 * tweestapsverificatie in (A5: verplicht voor de platformbeheerder). Een uitnodiging (E01) kan
 * niet, want die hoort bij een staflid van een club.
 *
 * Alles is veilig om bij elke uitrol opnieuw te draaien.
 *
 * Gebruik: DATABASE_URL=… DATABASE_CA=… API_DB_GEBRUIKER=… EERSTE_BEHEERDER=… pnpm --filter @langshetveld/api db:uitrol
 */
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { hashWachtwoord } from "../auth/geheimen.js";
import { migreer } from "./migreer.js";
import { maakPool } from "./verbinding.js";

export const API_ROLLEN = ["langshetveld_api", "langshetveld_platform", "langshetveld_auth"] as const;

export type Uitrolopties = {
  /** Verbinding als de beheergebruiker (eigenaar). */
  databaseUrl: string;
  ca?: string;
  /** Naam van de databasegebruiker waarmee de API en de nachtelijke taak inloggen. */
  apiGebruiker?: string;
  /** Verbinding als die gebruiker: na afloop controleren dat hij kan inloggen en de rollen kan aannemen. */
  apiDatabaseUrl?: string;
  /** E-mailadres van de eerste platformbeheerder; leeg = overslaan. */
  eersteBeheerder?: string;
};

export type Uitrolverslag = {
  apiGebruiker: string | null;
  eersteBeheerder: "aangemaakt" | "bestond_al" | "overgeslagen";
};

/**
 * Bij Scaleway mag de beheergebruiker in een door Scaleway beheerde database geen CONNECT verlenen en geen
 * rechten op schema public doorgeven (die database en dat schema zijn van _rdb_superadmin). Daarom maakt
 * hij de database zelf aan met SQL: dan is hij eigenaar. Verbinden kan alleen via een bestaande database
 * op dezelfde server (bij Scaleway rdb). Daarna: CONNECT alleen voor wie het nodig heeft, en USAGE op
 * schema public voor iedereen, zoals PostgreSQL standaard doet en waar de migraties van uitgaan.
 */
export async function zorgVoorDatabase(databaseUrl: string, ca?: string, onderhoudsdatabase = "rdb"): Promise<boolean> {
  const doel = new URL(databaseUrl);
  const naam = decodeURIComponent(doel.pathname.replace(/^\//, ""));
  const onderhoud = new URL(databaseUrl);
  onderhoud.pathname = `/${onderhoudsdatabase}`;
  const pool = maakPool(onderhoud.toString(), ca, 1);
  let aangemaakt = false;
  try {
    const r = await pool.query("select 1 from pg_database where datname = $1", [naam]);
    if (!r.rowCount) {
      const opdracht = await pool.query<{ sql: string }>("select format('CREATE DATABASE %I', $1::text) as sql", [naam]);
      await pool.query(opdracht.rows[0]!.sql);
      aangemaakt = true;
    }
  } finally {
    await pool.end();
  }

  const db = maakPool(databaseUrl, ca, 1);
  try {
    await db.query(`
      DO $$
      BEGIN
        EXECUTE format('REVOKE CONNECT, TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
        GRANT USAGE ON SCHEMA public TO PUBLIC;
      END
      $$`);
  } finally {
    await db.end();
  }
  return aangemaakt;
}

/**
 * De beheergebruiker moet lid zijn van langshetveld_functies, met INHERIT: het toevoegen van de eerste
 * platformbeheerder valt dan onder het beleid van die rol. Met SET kan hij de eigendom van de vaste
 * functies aan die rol overdragen (migraties 0002 en verder). In PostgreSQL 16 krijgt
 * een niet-superuser die een rol aanmaakt alleen ADMIN, en migratie 0000 ziet dat als lidmaatschap.
 * Daarom hier, vóór de migraties: de rol aanmaken zoals 0000 doet (als hij nog niet bestaat) en hem
 * met INHERIT en SET aan de beheergebruiker geven.
 */
async function zorgVoorFunctierol(databaseUrl: string, ca?: string): Promise<void> {
  const pool = maakPool(databaseUrl, ca, 1);
  try {
    await pool.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'langshetveld_functies') THEN
          CREATE ROLE langshetveld_functies NOLOGIN NOBYPASSRLS;
        END IF;
        EXECUTE format('GRANT langshetveld_functies TO %I WITH INHERIT TRUE, SET TRUE', current_user);
      END
      $$`);
  } finally {
    await pool.end();
  }
}

export async function bereidDatabaseVoor(opties: Uitrolopties): Promise<Uitrolverslag> {
  await zorgVoorFunctierol(opties.databaseUrl, opties.ca);
  await migreer(opties.databaseUrl, opties.ca);

  const pool = maakPool(opties.databaseUrl, opties.ca, 1);
  try {
    if (opties.apiGebruiker) {
      for (const rol of API_ROLLEN) {
        // INHERIT FALSE: zonder SET LOCAL ROLE heeft de gebruiker geen enkel recht van de rol, ook niet
        // de som van alle drie (bijv. wachtwoordhashes via langshetveld_auth). SET TRUE: wel wisselen.
        const opdracht = await pool.query<{ sql: string }>(
          "select format('GRANT %I TO %I WITH INHERIT FALSE, SET TRUE', $1::text, $2::text) as sql",
          [rol, opties.apiGebruiker],
        );
        await pool.query(opdracht.rows[0]!.sql);
      }
      const connect = await pool.query<{ sql: string }>(
        "select format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), $1::text) as sql",
        [opties.apiGebruiker],
      );
      await pool.query(connect.rows[0]!.sql);
    }

    let eersteBeheerder: Uitrolverslag["eersteBeheerder"] = "overgeslagen";
    const email = opties.eersteBeheerder?.trim().toLowerCase();
    if (email) {
      // De beheergebruiker is lid van langshetveld_functies (migratie 0000), die accounts mag toevoegen.
      // Zonder RETURNING en met DO NOTHING: lezen mag deze rol niet, en dat is ook niet nodig.
      const hash = await hashWachtwoord(randomBytes(32).toString("base64url"));
      const r = await pool.query(
        `insert into account (email, voornaam, achternaam, status, wachtwoord_hash, wachtwoord_gewijzigd_op, is_platformbeheerder)
         values ($1, 'Platform', 'beheer', 'actief', $2, now(), true)
         on conflict do nothing`,
        [email, hash],
      );
      eersteBeheerder = r.rowCount ? "aangemaakt" : "bestond_al";
    }

    if (opties.apiDatabaseUrl) await controleerApiGebruiker(opties.apiDatabaseUrl, opties.ca);
    return { apiGebruiker: opties.apiGebruiker ?? null, eersteBeheerder };
  } finally {
    await pool.end();
  }
}

/** Vóór de nieuwe API-versie live gaat: kan de API-gebruiker verbinden en elke rol aannemen? */
async function controleerApiGebruiker(url: string, ca?: string): Promise<void> {
  const api = maakPool(url, ca, 1);
  try {
    for (const rol of API_ROLLEN) {
      const c = await api.connect();
      try {
        await c.query("BEGIN");
        await c.query(`SET LOCAL ROLE ${rol}`);
        await c.query("ROLLBACK");
      } finally {
        c.release();
      }
    }
  } catch (fout) {
    throw new Error(`De API-gebruiker kan niet verbinden of geen rol aannemen: ${String(fout)}`);
  } finally {
    await api.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL ontbreekt");
    process.exit(1);
  }
  const ca = process.env.DATABASE_CA || undefined;
  const nieuw = await zorgVoorDatabase(url, ca);
  console.log(nieuw ? "Database aangemaakt" : "Database bestond al");
  const verslag = await bereidDatabaseVoor({
    databaseUrl: url,
    ca,
    apiGebruiker: process.env.API_DB_GEBRUIKER || undefined,
    apiDatabaseUrl: process.env.API_DATABASE_URL || undefined,
    eersteBeheerder: process.env.EERSTE_BEHEERDER || undefined,
  });
  console.log("Migraties uitgevoerd");
  console.log(verslag.apiGebruiker ? `Rollen toegekend aan ${verslag.apiGebruiker}` : "Geen API_DB_GEBRUIKER: rollen niet toegekend");
  console.log(
    {
      aangemaakt: "Eerste platformbeheerder aangemaakt: kies het wachtwoord via Wachtwoord vergeten",
      bestond_al: "Account van de eerste platformbeheerder bestond al: niets gewijzigd",
      overgeslagen: "Geen EERSTE_BEHEERDER: geen platformbeheerder aangemaakt",
    }[verslag.eersteBeheerder],
  );
}
