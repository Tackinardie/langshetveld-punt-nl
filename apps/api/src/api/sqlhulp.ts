/** Hulp voor SQL met Drizzle. */
import { sql, type SQL } from "drizzle-orm";
import type { Database } from "../db/verbinding.js";

/**
 * Een lijst als één parameter (een PostgreSQL-array). Drizzle zet een lijst in een sql-sjabloon
 * anders om naar ($1, $2, …), wat niet werkt met any(...) of ::uuid[].
 */
export function lijstParam(lijst: readonly string[], type: "uuid" | "text"): SQL {
  return sql`${sql.param([...lijst])}::${sql.raw(type)}[]`;
}

let savepointNummer = 0;

/**
 * Werk binnen een savepoint van de lopende transactie: bij een fout wordt alleen dit werk teruggedraaid
 * en gaat de fout door. (De transactie zelf start alsClub met de hand, dus db.transaction kan hier niet.)
 */
export async function metSavepoint<T>(db: Database, werk: () => Promise<T>): Promise<T> {
  const naam = sql.raw(`sp_${++savepointNummer}`);
  await db.execute(sql`savepoint ${naam}`);
  try {
    const r = await werk();
    await db.execute(sql`release savepoint ${naam}`);
    return r;
  } catch (fout) {
    await db.execute(sql`rollback to savepoint ${naam}`);
    throw fout;
  }
}
