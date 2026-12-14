/**
 * Databaseverbinding met clubcontext (T9, D10e).
 *
 * Elk verzoek draait in één transactie onder een vaste databaserol, met de club, het account en
 * het staflid als instellingen van die transactie. Row-level security leest die instellingen;
 * zonder club ziet de api-rol niets. Na de transactie zijn rol en instellingen weer weg.
 */
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema/index.js";

export type Database = NodePgDatabase<typeof schema>;

export type Context = {
  clubId?: string | null;
  accountId?: string | null;
  staflidId?: string | null;
};

export type Rol = "langshetveld_api" | "langshetveld_platform";

export function maakPool(databaseUrl: string): pg.Pool {
  return new pg.Pool({ connectionString: databaseUrl });
}

async function inTransactie<T>(
  pool: pg.Pool,
  rol: Rol,
  context: Context,
  werk: (db: Database) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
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
    await client.query("ROLLBACK");
    throw fout;
  } finally {
    client.release();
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
