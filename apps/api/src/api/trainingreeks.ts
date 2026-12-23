/**
 * Besluit W6: de trainingen van een team uit zijn vaste trainingen, van vandaag (of de start van het
 * seizoen) tot het einde van het seizoen, alleen voor een actief team in het actieve seizoen.
 *
 * Vaste trainingen worden bij elke wijziging in hun geheel vervangen (S12), dus de reeks koppelt op
 * datum en begintijd, niet op de vaste training zelf. Per datum:
 * - een onaangeroerde training uit de reeks met dezelfde begintijd blijft en krijgt de nieuwe eindtijd en het veld;
 * - een training die iemand zelf heeft gewijzigd of afgelast, of met aanwezigheid of onderdelen, blijft altijd
 *   staan en telt voor een plek in de reeks (zodat er geen tweede training bij komt). Is zij naar een andere dag
 *   verplaatst, dan telt zij voor de dag waar zij vandaan komt (reeksdatum);
 * - wat over is van de onaangeroerde trainingen verdwijnt; wat ontbreekt komt erbij.
 * Losse trainingen (niet uit de reeks) blijven buiten beschouwing.
 */
import { sql } from "drizzle-orm";
import type { Database } from "../db/verbinding.js";
import { lijstParam } from "./sqlhulp.js";

type Plek = { datum: string; begintijd: string; eindtijd: string; veld_id: string | null; deelveld: string | null };
type Bestaand = Plek & { id: string; beschermd: boolean };

export async function planReeks(db: Database, teamId: string): Promise<{ toegevoegd: number; verwijderd: number; bijgewerkt: number }> {
  const gewenst = (
    await db.execute<Plek>(sql`
      select d::date::text as datum, to_char(vt.begintijd, 'HH24:MI') as begintijd, to_char(vt.eindtijd, 'HH24:MI') as eindtijd,
        vt.veld_id, vt.deelveld
      from vaste_training vt
      join team t on t.club_id = vt.club_id and t.id = vt.team_id and t.status = 'actief'
      join seizoen se on se.club_id = t.club_id and se.id = t.seizoen_id and se.status = 'actief'
      cross join lateral generate_series(greatest(current_date, se.startdatum), se.einddatum, interval '1 day') d
      where vt.team_id = ${teamId}::uuid and extract(isodow from d) = vt.dag
      order by 1, 2`)
  ).rows;
  const bestaand = (
    await db.execute<Bestaand>(sql`
      select tr.id, coalesce(tr.reeksdatum, tr.datum)::text as datum, to_char(tr.begintijd, 'HH24:MI') as begintijd, to_char(tr.eindtijd, 'HH24:MI') as eindtijd,
        tr.veld_id, tr.deelveld,
        (tr.aangepast or tr.status <> 'gepland'
          or exists (select 1 from aanwezigheid a where a.training_id = tr.id)
          or exists (select 1 from trainingsonderdeel o where o.training_id = tr.id)) as beschermd
      from training tr
      where tr.team_id = ${teamId}::uuid and tr.uit_reeks and coalesce(tr.reeksdatum, tr.datum) >= current_date
      order by 2, tr.begintijd`)
  ).rows;

  const perDatum = new Map<string, { gewenst: Plek[]; vrij: Bestaand[]; beschermd: Bestaand[] }>();
  const dag = (d: string) => {
    let x = perDatum.get(d);
    if (!x) perDatum.set(d, (x = { gewenst: [], vrij: [], beschermd: [] }));
    return x;
  };
  for (const p of gewenst) dag(p.datum).gewenst.push(p);
  for (const b of bestaand) (b.beschermd ? dag(b.datum).beschermd : dag(b.datum).vrij).push(b);

  const toevoegen: Plek[] = [];
  const verwijderen: string[] = [];
  const bijwerken: (Plek & { id: string })[] = [];
  for (const { gewenst: g, vrij, beschermd } of perDatum.values()) {
    const over: Plek[] = [];
    // Eerst op begintijd koppelen, dan pas beschermde trainingen als plek laten tellen.
    for (const p of g) {
      const i = vrij.findIndex((b) => b.begintijd === p.begintijd);
      if (i >= 0) {
        const b = vrij.splice(i, 1)[0]!;
        if (b.eindtijd !== p.eindtijd || b.veld_id !== p.veld_id || b.deelveld !== p.deelveld) bijwerken.push({ ...p, id: b.id });
        continue;
      }
      const j = beschermd.findIndex((b) => b.begintijd === p.begintijd);
      if (j >= 0) {
        beschermd.splice(j, 1);
        continue;
      }
      over.push(p);
    }
    for (const p of over) {
      if (beschermd.length) beschermd.shift();
      else toevoegen.push(p);
    }
    verwijderen.push(...vrij.map((b) => b.id));
  }

  if (verwijderen.length) {
    await db.execute(sql`delete from training where id = any(${lijstParam(verwijderen, "uuid")})`);
  }
  for (const b of bijwerken) {
    await db.execute(sql`
      update training set eindtijd = ${b.eindtijd}::time, veld_id = ${b.veld_id}::uuid, deelveld = ${b.deelveld}
      where id = ${b.id}::uuid`);
  }
  if (toevoegen.length) {
    await db.execute(sql`
      insert into training (club_id, team_id, datum, begintijd, eindtijd, veld_id, deelveld, uit_reeks)
      select huidige_club(), ${teamId}::uuid, x.datum, x.begintijd, x.eindtijd, x.veld_id, x.deelveld, true
      from jsonb_to_recordset(${JSON.stringify(toevoegen)}::jsonb)
        as x(datum date, begintijd time, eindtijd time, veld_id uuid, deelveld text)`);
  }
  return { toegevoegd: toevoegen.length, verwijderd: verwijderen.length, bijgewerkt: bijwerken.length };
}

/** W6 bij activeren van een seizoen: de reeks voor elk actief team van dat seizoen. */
export async function planSeizoen(db: Database, seizoenId: string): Promise<number> {
  const teams = await db.execute<{ id: string }>(sql`
    select id from team where seizoen_id = ${seizoenId}::uuid and status = 'actief'`);
  let n = 0;
  for (const t of teams.rows) n += (await planReeks(db, t.id)).toegevoegd;
  return n;
}
