/**
 * De spelerskaart van de coach-app (LF-03): voorkeursposities en profielfoto. Een foto gaat alleen mee als
 * de club profielfoto's van spelers toestaat en de toestemming is vastgelegd (4.6).
 */
import type { POSITIE } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { Database } from "../db/verbinding.js";
import { linkOfNull, type Opslag } from "../opslag/opslag.js";
import { lijstParam } from "./sqlhulp.js";

export type Spelerskaart = { voorkeursposities: (typeof POSITIE)[number][]; profielfoto: string | null };

export async function leesSpelerskaarten(db: Database, opslag: Opslag, ids: string[]): Promise<(id: string) => Spelerskaart> {
  const kaarten = new Map<string, Spelerskaart>();
  if (ids.length) {
    const r = await db.execute<{ id: string; voorkeursposities: Spelerskaart["voorkeursposities"]; foto: string | null }>(sql`
      select sp.id, sp.voorkeursposities, case when c.profielfotos_spelers and sp.foto_toestemming then sp.profielfoto end as foto
      from speler sp join club c on c.id = sp.club_id
      where sp.id = any(${lijstParam([...new Set(ids)], "uuid")})`);
    for (const x of r.rows) kaarten.set(x.id, { voorkeursposities: x.voorkeursposities, profielfoto: await linkOfNull(opslag, x.foto) });
  }
  return (id) => kaarten.get(id) ?? { voorkeursposities: [], profielfoto: null };
}
