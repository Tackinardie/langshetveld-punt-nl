/**
 * Seizoenkeuze (besluit B3d): routes waarvoor het seizoen uitmaakt nemen ?seizoen={seizoenId};
 * zonder parameter geldt het actieve seizoen. Een afgesloten seizoen is alleen-lezen (6.4).
 */
import type { SeizoenKort } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { Database } from "../db/verbinding.js";
import { ApiFout, nietGevonden } from "./fout.js";

export type Seizoen = SeizoenKort & { knvbStandaardId: string | null };

type Rij = {
  id: string;
  naam: string;
  startdatum: string;
  einddatum: string;
  status: SeizoenKort["status"];
  knvb_standaard_id: string | null;
};

const naarSeizoen = (r: Rij): Seizoen => ({
  id: r.id,
  naam: r.naam,
  startdatum: r.startdatum,
  einddatum: r.einddatum,
  status: r.status,
  knvbStandaardId: r.knvb_standaard_id,
});

export function seizoenKort(s: Seizoen): SeizoenKort {
  return { id: s.id, naam: s.naam, startdatum: s.startdatum, einddatum: s.einddatum, status: s.status };
}

const kolommen = sql`id, naam, startdatum::text, einddatum::text, status, knvb_standaard_id`;

export async function actiefSeizoen(db: Database): Promise<Seizoen | null> {
  const r = await db.execute<Rij>(sql`select ${kolommen} from seizoen where status = 'actief'`);
  return r.rows[0] ? naarSeizoen(r.rows[0]) : null;
}

/** Het gekozen seizoen, of het actieve. Zonder actief seizoen: het laatst begonnen seizoen. */
export async function kiesSeizoen(db: Database, seizoenId?: string): Promise<Seizoen> {
  const r = seizoenId
    ? await db.execute<Rij>(sql`select ${kolommen} from seizoen where id = ${seizoenId}::uuid`)
    : await db.execute<Rij>(sql`
        select ${kolommen} from seizoen
        order by (status = 'actief') desc, startdatum desc limit 1`);
  if (!r.rows[0]) throw nietGevonden();
  return naarSeizoen(r.rows[0]);
}

export function vereisOpenSeizoen(s: Pick<SeizoenKort, "status">): void {
  if (s.status === "afgesloten") throw new ApiFout(409, "seizoen_afgesloten");
}
