/**
 * Achtergrondtaak voor imports (besluit B7), naast de mailwachtrij: kijkt elke 10 seconden en direct na
 * "importeren". Een import wordt in blokken van 100 regels verwerkt, elk blok in een eigen transactie,
 * zodat de voortgangsbalk meeloopt. De taak houdt de import vast met een claim van 2 minuten die elk blok
 * verlengt; stopt een container halverwege, dan neemt een andere het na die 2 minuten over vanaf het
 * laatste afgeronde blok.
 */
import type { ImportKeuzes } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type pg from "pg";
import { log } from "../api/logboek.js";
import { alsClub, type Database } from "../db/verbinding.js";
import { verwijderStil, type Opslag } from "../opslag/opslag.js";
import { leesTabel } from "../opslag/tabel.js";
import { pasToe, regelsVolgensKeuzes, selecties, Spelerindex, teamsInSeizoen } from "./spelerimport.js";

export const BLOK = 100;
const CLAIM = sql.raw(`interval '2 minutes'`);

type Wachtend = { import_id: string; club_id: string; door_staflid_id: string | null };

export async function verwerkImporten(pool: pg.Pool, opslag: Opslag, waarschuw?: (f: unknown) => void): Promise<number> {
  const wachtend = await alsClub(pool, {}, async (db) => (await db.execute<Wachtend>(sql`select * from te_verwerken_importen()`)).rows);
  for (const w of wachtend) {
    try {
      await verwerkImport(pool, opslag, w, waarschuw);
    } catch (fout) {
      waarschuw?.(fout);
    }
  }
  return wachtend.length;
}

type Import = { bestand: string | null; keuzes: ImportKeuzes; seizoen_id: string; verwerkt: number };

async function verwerkImport(pool: pg.Pool, opslag: Opslag, w: Wachtend, waarschuw?: (f: unknown) => void) {
  const ctx = { clubId: w.club_id, staflidId: w.door_staflid_id };
  const claim = await alsClub(pool, ctx, async (db) => {
    const r = await db.execute<Import>(sql`
      update spelerimport set geclaimd_tot = now() + ${CLAIM}
      where id = ${w.import_id}::uuid and status = 'bezig' and (geclaimd_tot is null or geclaimd_tot < now())
      returning bestand, keuzes, seizoen_id, verwerkt`);
    return r.rows[0];
  });
  if (!claim) return;

  const inhoud = claim.bestand ? await opslag.lees(claim.bestand) : null;
  if (!inhoud) return rond(pool, opslag, w, claim.bestand, "mislukt", "Het importbestand is niet meer beschikbaar", waarschuw);

  let regels;
  try {
    regels = regelsVolgensKeuzes(await leesTabel(inhoud), claim.keuzes);
  } catch {
    return rond(pool, opslag, w, claim.bestand, "mislukt", "Het importbestand kan niet meer worden gelezen", waarschuw);
  }

  // Herkennen over blokken heen: dubbele regels in het bestand worden ook na een overname gezien.
  const gezien = new Map<string, number>();
  try {
    for (let start = claim.verwerkt; start < regels.length; start += BLOK) {
      await alsClub(pool, ctx, async (db) => {
        const metTeam = claim.keuzes.kolommen.some((k) => k.veld === "team");
        const blokctx = {
          index: await Spelerindex.laad(db),
          gezien,
          keuzes: claim.keuzes,
          teams: metTeam ? await teamsInSeizoen(db, claim.seizoen_id) : null,
          sel: metTeam ? await selecties(db, claim.seizoen_id) : null,
          seizoenId: claim.seizoen_id,
        };
        const tel = { nieuw: 0, bijgewerkt: 0, ongewijzigd: 0, fout: 0 };
        const fouten: { regel: number; reden: string }[] = [];
        const blok = regels.slice(start, start + BLOK);
        for (const regel of blok) {
          const r = await pasToe(db, w.import_id, regel, blokctx);
          if (r.soort === "fout") {
            tel.fout++;
            fouten.push({ regel: r.regel, reden: r.reden });
          } else if (r.soort !== "overgeslagen") tel[r.soort]++;
        }
        await db.execute(sql`
          update spelerimport set verwerkt = ${start + blok.length}, geclaimd_tot = now() + ${CLAIM},
            aantal_nieuw = aantal_nieuw + ${tel.nieuw}, aantal_bijgewerkt = aantal_bijgewerkt + ${tel.bijgewerkt},
            aantal_ongewijzigd = aantal_ongewijzigd + ${tel.ongewijzigd}, aantal_fout = aantal_fout + ${tel.fout},
            fouten = coalesce(fouten, '[]'::jsonb) || ${JSON.stringify(fouten)}::jsonb
          where id = ${w.import_id}::uuid`);
      });
    }
  } catch (fout) {
    waarschuw?.(fout);
    // Wat al is verwerkt, blijft staan en kan ongedaan worden gemaakt.
    return rond(pool, opslag, w, claim.bestand, "mislukt", null, waarschuw);
  }
  return rond(pool, opslag, w, claim.bestand, "afgerond", null, waarschuw);
}

/** Klaar: status, logboek en het bestand direct weg uit de bucket (niet pas na 24 uur). */
async function rond(
  pool: pg.Pool,
  opslag: Opslag,
  w: Wachtend,
  bestand: string | null,
  status: "afgerond" | "mislukt",
  reden: string | null,
  waarschuw?: (f: unknown) => void,
) {
  await alsClub(pool, { clubId: w.club_id, staflidId: w.door_staflid_id }, async (db: Database) => {
    const r = await db.execute<{ bestandsnaam: string; aantal_nieuw: number; aantal_bijgewerkt: number; aantal_fout: number }>(sql`
      update spelerimport set status = ${status}, afgerond_op = now(), bestand = null, geclaimd_tot = null
        ${reden ? sql`, fouten = coalesce(fouten, '[]'::jsonb) || ${JSON.stringify([{ regel: 0, reden }])}::jsonb` : sql``}
      where id = ${w.import_id}::uuid
      returning bestandsnaam, aantal_nieuw, aantal_bijgewerkt, aantal_fout`);
    const i = r.rows[0]!;
    await log(db, {
      actie: "geimporteerd",
      objecttype: "import",
      objectId: w.import_id,
      objectnaam: i.bestandsnaam.slice(0, 120),
      importId: w.import_id,
      wijzigingen: [
        { veld: "status", oud: "bezig", nieuw: status },
        { veld: "nieuw", oud: null, nieuw: i.aantal_nieuw },
        { veld: "bijgewerkt", oud: null, nieuw: i.aantal_bijgewerkt },
        { veld: "fout", oud: null, nieuw: i.aantal_fout },
      ],
    });
  });
  await verwijderStil(opslag, bestand, waarschuw);
}
