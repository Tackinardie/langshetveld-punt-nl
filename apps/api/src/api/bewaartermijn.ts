/**
 * De datum van anonimiseren (S32, API-04): vertrekdatum plus de bewaartermijn, één seizoen = 12 maanden.
 * Nooit eerder dan 30 dagen na het moment dat de speler op vertrokken is gezet: geen speler wordt
 * automatisch geanonimiseerd zonder dat hij minimaal 30 dagen in de lijst Bewaartermijnen heeft gestaan
 * (S32), ook niet na een kortere termijn (S31) of een vertrekdatum in het verleden. Het anonimiseren
 * gebeurt in de nacht na die datum.
 */
import { sql, type SQL } from "drizzle-orm";

export const MINIMAAL_IN_LIJST_DAGEN = 30;

/** Vandaag in Nederlandse tijd, zoals anonimiseerDatum rekent; current_date volgt de klok van de database (UTC). */
export const vandaagNL = sql`(now() at time zone 'Europe/Amsterdam')::date`;

export function anonimiseerDatum(alias = "sp", termijnSeizoenen: SQL | number = sql`(select bewaartermijn_seizoenen from club where id = huidige_club())`): SQL {
  const p = sql.raw(alias);
  const termijn = typeof termijnSeizoenen === "number" ? sql`${termijnSeizoenen}::int` : termijnSeizoenen;
  return sql`greatest(
    (${p}.vertrekdatum + make_interval(months => ${termijn} * 12))::date,
    coalesce((${p}.vertrokken_op at time zone 'Europe/Amsterdam')::date + ${MINIMAAL_IN_LIJST_DAGEN}::int, ${p}.vertrekdatum))`;
}
