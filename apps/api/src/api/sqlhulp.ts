/** Hulp voor SQL met Drizzle. */
import { sql, type SQL } from "drizzle-orm";

/**
 * Een lijst als één parameter (een PostgreSQL-array). Drizzle zet een lijst in een sql-sjabloon
 * anders om naar ($1, $2, …), wat niet werkt met any(...) of ::uuid[].
 */
export function lijstParam(lijst: readonly string[], type: "uuid" | "text"): SQL {
  return sql`${sql.param([...lijst])}::${sql.raw(type)}[]`;
}
