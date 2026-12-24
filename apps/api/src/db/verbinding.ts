/**
 * Databaseverbinding met clubcontext (T9, D10e).
 *
 * Elk verzoek draait in één transactie onder een vaste databaserol, met de club, het account en
 * het staflid als instellingen van die transactie. Row-level security leest die instellingen;
 * zonder club ziet de api-rol niets. Na de transactie zijn rol en instellingen weer weg.
 */
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema/index.js";

export type Database = NodePgDatabase<typeof schema>;

export type Context = {
  clubId?: string | null;
  accountId?: string | null;
  staflidId?: string | null;
};

export type Rol = "langshetveld_api" | "langshetveld_platform" | "langshetveld_auth";

/**
 * TLS naar de database. Met het certificaat van de Scaleway-instantie (DATABASE_CA, PEM) controleert de
 * verbinding dat de server dat certificaat heeft; de hostnaam controleren kan niet, want de verbinding
 * loopt via het IP-adres. Het certificaat hoort bij precies deze instantie, dus dat is even sterk.
 * Zonder certificaat (lokaal, tests) gelden de instellingen uit de URL.
 */
export function sslInstellingen(ca?: string): pg.PoolConfig["ssl"] {
  return ca ? { ca, rejectUnauthorized: true, checkServerIdentity: () => undefined } : undefined;
}

/**
 * Vangnetten voor de API (niet voor migraties en de nachtelijke taak): één vraag duurt hoogstens 30 seconden,
 * op een slot wachten hoogstens 10 seconden, en een transactie die 5 minuten stilstaat wordt afgebroken.
 * Zo houdt één vastgelopen verzoek geen rij op slot voor alle volgende.
 */
export const API_TIJDSLIMIETEN = {
  statement_timeout: 30_000,
  lock_timeout: 10_000,
  idle_in_transaction_session_timeout: 300_000,
} satisfies Partial<pg.PoolConfig>;

/**
 * Valt een verbinding weg (herstart of onderhoud van de database, een tijdslimiet), dan meldt pg dat als
 * gebeurtenis "error". Zonder luisteraar stopt Node dan het hele proces. De luisteraar op de verbinding zelf
 * geldt ook terwijl een verzoek haar gebruikt; de pool ruimt haar op en maakt bij het volgende verzoek een
 * nieuwe. In het logboek komt alleen de foutcode, geen adres of gebruiker.
 */
export function maakPool(databaseUrl: string, ca?: string, max?: number, extra: Partial<pg.PoolConfig> = {}): pg.Pool {
  const pool = new pg.Pool({ connectionString: databaseUrl, ssl: sslInstellingen(ca), max, ...extra });
  pool.on("connect", (client) => {
    client.on("error", (fout: Error & { code?: string }) => console.error(`Databaseverbinding verbroken (${fout.code ?? "zonder code"})`));
  });
  pool.on("error", () => undefined); // Al gemeld door de verbinding zelf.
  return pool;
}

async function inTransactie<T>(
  pool: pg.Pool,
  rol: Rol,
  context: Context,
  werk: (db: Database) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let kapot = false;
  try {
    await client.query("BEGIN");
    await client.query(`SET LOCAL ROLE ${rol}`);
    await client.query(
      "SELECT set_config('app.club_id', $1, true), set_config('app.account_id', $2, true), set_config('app.staflid_id', $3, true)",
      [context.clubId ?? "", context.accountId ?? "", context.staflidId ?? ""],
    );
    const resultaat = await werk(drizzle(client, { schema }));
    await client.query("COMMIT");
    return resultaat;
  } catch (fout) {
    // Lukt terugdraaien niet, dan is de verbinding weg of onbetrouwbaar: niet hergebruiken, en de eerste fout telt.
    await client.query("ROLLBACK").catch(() => (kapot = true));
    throw fout;
  } finally {
    client.release(kapot);
  }
}

/** Werk binnen één club, als de api-rol. */
export function alsClub<T>(pool: pg.Pool, context: Context, werk: (db: Database) => Promise<T>): Promise<T> {
  return inTransactie(pool, "langshetveld_api", context, werk);
}

/** Werk als platformbeheer (D7): alleen platformgegevens en aantallen. */
export function alsPlatform<T>(
  pool: pg.Pool,
  context: Pick<Context, "accountId">,
  werk: (db: Database) => Promise<T>,
): Promise<T> {
  return inTransactie(pool, "langshetveld_platform", { accountId: context.accountId }, werk);
}

/**
 * Besluit B12: club aanmaken (P02) en de uitnodiging van de clubbeheerder opnieuw versturen (P01) werken
 * binnen een platformtransactie verder als de api-rol in de context van die ene club, zodat ze dezelfde
 * code gebruiken als Seizoenen en Staf. Daarna geldt de clubscheiding van de database. Alleen te gebruiken
 * in src/api/platform; een test bewaakt dat.
 */
export async function wisselNaarClub(db: Database, clubId: string): Promise<void> {
  await db.execute(sql`set local role langshetveld_api`);
  await db.execute(sql`select set_config('app.club_id', ${clubId}, true), set_config('app.staflid_id', '', true),
    set_config('app.kanaal', 'platformbeheer', true)`);
}

/**
 * Werk als de inlogmodule (besluit A8e): leest wachtwoord-hash en tweestapsgeheim en beheert de
 * inlogtabellen. Alleen te gebruiken in src/auth; een test bewaakt dat.
 */
export function alsAuth<T>(
  pool: pg.Pool,
  accountId: string | null,
  werk: (db: Database) => Promise<T>,
): Promise<T> {
  return inTransactie(pool, "langshetveld_auth", { accountId }, werk);
}

/** Zet binnen een lopende transactie een ander account in de context (bijv. na het vinden via e-mailadres). */
export async function zetAccount(db: Database, accountId: string | null): Promise<void> {
  await db.execute(sql`select set_config('app.account_id', ${accountId ?? ""}, true)`);
}

/**
 * De nachtelijke taak (API-04) buiten een club: als api-rol zonder club, voor de lijst met clubs
 * (`nachtelijke_clubs()`). De databasegebruiker heeft zelf geen rechten (D10d), dus de rol is nodig.
 */
export function alsTaak<T>(pool: pg.Pool, werk: (db: Database) => Promise<T>): Promise<T> {
  return inTransactie(pool, "langshetveld_api", {}, werk);
}

/** De verzender van de mailwachtrij (besluit A7) draait onder de rol van de inlogmodule, zonder account. */
export function alsAuthVoorMail<T>(pool: pg.Pool, werk: (db: Database) => Promise<T>): Promise<T> {
  return inTransactie(pool, "langshetveld_auth", {}, werk);
}
