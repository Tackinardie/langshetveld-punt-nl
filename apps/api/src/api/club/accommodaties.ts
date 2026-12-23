/** Club › Accommodaties en velden (S08): accommodaties, velden, plattegrond en bezetting. */
import {
  accommodatie,
  accommodatieAanmaken,
  accommodatieWijzigen,
  bezetting,
  deelveldletters,
  deelveldnaam,
  lijst,
  MAX_BESTAND,
  plattegrondOpslaan,
  seizoenQuery,
  veld,
  veldAanmaken,
  veldWijzigen,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Database } from "../../db/verbinding.js";
import { inClub } from "../beheer.js";
import { ApiFout, nietGevonden } from "../fout.js";
import { log } from "../logboek.js";
import { kiesSeizoen, seizoenKort, type Seizoen } from "../seizoen.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "../teamnaam.js";
import { alleenGewijzigd, controleerVersie, verschillen } from "../versie.js";
import { lijstParam } from "../sqlhulp.js";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { verwerkPlattegrond } from "../../opslag/beeld.js";
import { linkOfNull, type Opslag } from "../../opslag/opslag.js";
import { bestandssleutel, ruweInhoud, vervangBestand } from "../../opslag/upload.js";
import { clubParams } from "./params.js";

type Opdeling = "niet" | "helften" | "kwarten";
type Veldrij = {
  id: string;
  accommodatieId: string;
  naam: string;
  ondergrond: "kunstgras" | "natuurgras";
  afmeting: "kwart" | "half" | "heel";
  verlichting: boolean;
  opdeling: Opdeling;
  positieX: number | null;
  positieY: number | null;
  draaiing: number | null;
  versie: string;
};
type Accommodatierij = {
  id: string;
  naam: string;
  straat: string | null;
  huisnummer: string | null;
  postcode: string | null;
  plaats: string | null;
  plattegrondAchtergrond: string | null;
  status: "actief" | "gearchiveerd";
  versie: string;
};

const VERSIE = sql.raw(`((extract(epoch from gewijzigd_op) * 1000000)::bigint)::text as versie`);

const veldVan = (v: Veldrij) => ({
  ...v,
  deelvelden: deelveldletters(v.opdeling).map((letter) => ({ letter, naam: deelveldnaam(v.naam, letter) })),
});

export async function leesVelden(db: Database, filter = sql`true`, voorWijzigen = false): Promise<Veldrij[]> {
  const r = await db.execute<Veldrij>(sql`
    select id, accommodatie_id as "accommodatieId", naam, ondergrond, afmeting, verlichting, opdeling,
      positie_x as "positieX", positie_y as "positieY", draaiing, ${VERSIE}
    from veld where ${filter} order by naam ${voorWijzigen ? sql`for update` : sql``}`);
  return r.rows;
}

export async function leesAccommodaties(db: Database, filter = sql`true`, voorWijzigen = false) {
  const r = await db.execute<Accommodatierij>(sql`
    select id, naam, straat, huisnummer, postcode, plaats, plattegrond_achtergrond as "plattegrondAchtergrond",
      status, ${VERSIE}
    from accommodatie where ${filter} order by naam ${voorWijzigen ? sql`for update` : sql``}`);
  return r.rows;
}

async function metVelden(opslag: Opslag, db: Database, filter = sql`true`) {
  const accommodaties = await leesAccommodaties(db, filter);
  const velden = await leesVelden(db);
  return Promise.all(
    accommodaties.map(async (a) => ({
      ...a,
      plattegrondAchtergrond: await linkOfNull(opslag, a.plattegrondAchtergrond),
      velden: velden.filter((v) => v.accommodatieId === a.id).map(veldVan),
    })),
  );
}

async function eenAccommodatie(opslag: Opslag, db: Database, id: string) {
  const [a] = await metVelden(opslag, db, sql`id = ${id}::uuid`);
  if (!a) throw nietGevonden();
  return a;
}

/**
 * Teams met vaste trainingen op deze velden, in seizoenen die niet zijn afgesloten.
 * Optioneel alleen trainingen op deelvelden die niet in de lijst `toegestaan` staan.
 */
async function teamsMetTrainingen(db: Database, veldIds: string[], toegestaan?: string[]): Promise<string[]> {
  if (veldIds.length === 0) return [];
  const r = await db.execute<Teamnaamrij>(sql`
    select distinct ${teamnaamKolommen}
    from vaste_training vt
    join team t on t.club_id = vt.club_id and t.id = vt.team_id
    join seizoen s on s.club_id = t.club_id and s.id = t.seizoen_id and s.status <> 'afgesloten'
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where vt.veld_id = any(${lijstParam(veldIds, "uuid")})
      ${toegestaan ? sql`and vt.deelveld is not null and not (vt.deelveld = any(${lijstParam(toegestaan, "text")}))` : sql``}`);
  return r.rows.map(naamVan).sort((a, b) => a.localeCompare(b, "nl"));
}

function inGebruik(teams: string[], wat: string): ApiFout {
  return new ApiFout(409, "in_gebruik", {
    melding: `${wat} is in gebruik bij de vaste trainingen van ${teams.join(", ")}`,
    teams,
  });
}

/** S08: het weekrooster per (deel)veld uit de vaste trainingen van een seizoen. */
export async function bezettingVan(db: Database, accommodatieId: string, seizoen: Seizoen): Promise<z.infer<typeof bezetting>> {
  const velden = await leesVelden(db, sql`accommodatie_id = ${accommodatieId}::uuid`);
  if (!(await leesAccommodaties(db, sql`id = ${accommodatieId}::uuid`)).length) throw nietGevonden();
  const r = await db.execute<
    Teamnaamrij & {
      trainingId: string;
      teamId: string;
      veldId: string;
      deelveld: "A" | "B" | "C" | "D" | null;
      dag: number;
      begintijd: string;
      eindtijd: string;
      conflict: boolean;
    }
  >(sql`
    with blok as (
      select vt.id, vt.team_id, vt.veld_id, vt.deelveld, vt.dag, vt.begintijd, vt.eindtijd
      from vaste_training vt
      join team t on t.club_id = vt.club_id and t.id = vt.team_id
      where t.seizoen_id = ${seizoen.id}::uuid and t.status = 'actief'
        and vt.veld_id = any(${lijstParam(velden.map((v) => v.id), "uuid")}))
    select b.id as "trainingId", b.team_id as "teamId", b.veld_id as "veldId", b.deelveld, b.dag,
      to_char(b.begintijd, 'HH24:MI') as begintijd, to_char(b.eindtijd, 'HH24:MI') as eindtijd,
      exists (
        select 1 from blok o
        where o.id <> b.id and o.veld_id = b.veld_id and o.dag = b.dag
          and o.begintijd < b.eindtijd and b.begintijd < o.eindtijd
          and (o.deelveld is null or b.deelveld is null or o.deelveld = b.deelveld)) as conflict,
      ${teamnaamKolommen}
    from blok b
    join team t on t.id = b.team_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    order by b.dag, b.begintijd`);
  return {
    seizoen: seizoenKort(seizoen),
    velden: velden.map((v) => ({ id: v.id, naam: v.naam, opdeling: v.opdeling })),
    blokken: r.rows.map((b) => ({
      trainingId: b.trainingId,
      teamId: b.teamId,
      teamnaam: naamVan(b),
      veldId: b.veldId,
      deelveld: b.deelveld,
      dag: b.dag,
      begintijd: b.begintijd,
      eindtijd: b.eindtijd,
      conflict: b.conflict,
    })),
  };
}

// --- Wijzigen: gedeeld door de routes en de MCP-koppeling (MCP-GEB-01) ------------------------------

/** Accommodatie toevoegen (S08). */
export async function maakAccommodatie(db: Database, b: z.output<typeof accommodatieAanmaken>): Promise<string> {
  const n = await db.execute<{ id: string }>(sql`
    insert into accommodatie (club_id, naam, straat, huisnummer, postcode, plaats)
    values (huidige_club(), ${b.naam}, ${b.straat ?? null}, ${b.huisnummer ?? null}, ${b.postcode ?? null}, ${b.plaats ?? null})
    returning id`);
  const id = n.rows[0]!.id;
  await log(db, { actie: "aangemaakt", objecttype: "accommodatie", objectId: id, objectnaam: b.naam });
  return id;
}

/** Accommodatie wijzigen (S08); `actueel` geeft de gegevens bij een wijziging door iemand anders (B5). */
export async function wijzigAccommodatie(db: Database, id: string, body: z.output<typeof accommodatieWijzigen>, actueel: () => Promise<unknown>) {
  const { versie, ...nieuw } = body;
  const [huidig] = await leesAccommodaties(db, sql`id = ${id}::uuid`, true);
  if (!huidig) throw nietGevonden();
  controleerVersie(huidig, versie, await actueel());
  const w = alleenGewijzigd(huidig, nieuw);
  if (Object.keys(w).length) {
    await db.execute(sql`
      update accommodatie set
        naam = ${w.naam ?? huidig.naam}, straat = ${"straat" in w ? w.straat : huidig.straat},
        huisnummer = ${"huisnummer" in w ? w.huisnummer : huidig.huisnummer},
        postcode = ${"postcode" in w ? w.postcode : huidig.postcode}, plaats = ${"plaats" in w ? w.plaats : huidig.plaats}
      where id = ${id}::uuid`);
    await log(db, { actie: "gewijzigd", objecttype: "accommodatie", objectId: id, objectnaam: w.naam ?? huidig.naam, wijzigingen: verschillen(huidig, nieuw) });
  }
  return { oud: huidig, wijzigingen: verschillen(huidig, nieuw) };
}

/** Veld toevoegen (S08); het verschijnt linksboven op de plattegrond. */
export async function maakVeld(db: Database, accommodatieId: string, b: z.output<typeof veldAanmaken>): Promise<string> {
  const [a] = await leesAccommodaties(db, sql`id = ${accommodatieId}::uuid`);
  if (!a) throw nietGevonden();
  const n = await db.execute<{ id: string }>(sql`
    insert into veld (club_id, accommodatie_id, naam, ondergrond, afmeting, verlichting, opdeling, positie_x, positie_y, draaiing)
    values (huidige_club(), ${a.id}::uuid, ${b.naam}, ${b.ondergrond}, ${b.afmeting}, ${b.verlichting}, ${b.opdeling ?? "niet"}, 0, 0, 0)
    returning id`);
  const id = n.rows[0]!.id;
  await log(db, { actie: "aangemaakt", objecttype: "veld", objectId: id, objectnaam: `${a.naam} · ${b.naam}` });
  return id;
}

/** Veld wijzigen (S08). */
export async function wijzigVeld(db: Database, accommodatieId: string, veldId: string, body: z.output<typeof veldWijzigen>) {
  const { versie, ...nieuw } = body;
  const [huidig] = await leesVelden(db, sql`id = ${veldId}::uuid and accommodatie_id = ${accommodatieId}::uuid`, true);
  if (!huidig) throw nietGevonden();
  controleerVersie(huidig, versie, veldVan(huidig));
  const w = alleenGewijzigd(huidig, nieuw);
  // S08: een opdeling met vaste trainingen kan niet weg; alleen deelvelden die blijven bestaan.
  if (w.opdeling) {
    const teams = await teamsMetTrainingen(db, [veldId], deelveldletters(w.opdeling));
    if (teams.length) throw inGebruik(teams, "Een deelveld van dit veld");
  }
  if (Object.keys(w).length) {
    const v = { ...huidig, ...w };
    await db.execute(sql`
      update veld set naam = ${v.naam}, ondergrond = ${v.ondergrond}, afmeting = ${v.afmeting},
        verlichting = ${v.verlichting}, opdeling = ${v.opdeling}
      where id = ${veldId}::uuid`);
    await log(db, { actie: "gewijzigd", objecttype: "veld", objectId: veldId, objectnaam: v.naam, wijzigingen: verschillen(huidig, nieuw) });
  }
  return { oud: huidig, wijzigingen: verschillen(huidig, nieuw) };
}

const accParams = clubParams.extend({ accommodatieId: z.uuid() });
const veldParams = accParams.extend({ veldId: z.uuid() });

export async function accommodatieroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["Accommodaties"];
  const inzien = { actie: "accommodatie.inzien" } as const;
  const beheren = { actie: "accommodatie.beheren" } as const;

  r.get(
    "/accommodaties",
    { config: inzien, schema: { tags, summary: "Accommodaties met velden (S08)", params: clubParams, response: { 200: lijst(accommodatie) } } },
    async (req) => inClub(pool, req, async (db) => ({ items: await metVelden(opslag, db) })),
  );

  r.post(
    "/accommodaties",
    {
      config: beheren,
      schema: { tags, summary: "Accommodatie toevoegen (S08)", params: clubParams, body: accommodatieAanmaken, response: { 201: accommodatie } },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const id = await maakAccommodatie(db, req.body);
        void reply.code(201);
        return await eenAccommodatie(opslag, db, id);
      }),
  );

  r.patch(
    "/accommodaties/:accommodatieId",
    {
      config: beheren,
      schema: { tags, summary: "Accommodatie wijzigen (S08)", params: accParams, body: accommodatieWijzigen, response: { 200: accommodatie } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const id = req.params.accommodatieId;
        await wijzigAccommodatie(db, id, req.body, () => eenAccommodatie(opslag, db, id));
        return eenAccommodatie(opslag, db, id);
      }),
  );

  for (const [pad, status, actie] of [
    ["archiveren", "gearchiveerd", "gearchiveerd"],
    ["herstellen", "actief", "hersteld"],
  ] as const) {
    r.post(
      `/accommodaties/:accommodatieId/${pad}`,
      {
        config: beheren,
        schema: {
          tags,
          summary: pad === "archiveren" ? "Accommodatie archiveren (S08)" : "Gearchiveerde accommodatie herstellen (S08)",
          params: accParams,
          response: { 200: accommodatie },
        },
      },
      async (req) =>
        inClub(pool, req, async (db) => {
          const id = req.params.accommodatieId;
          const [a] = await leesAccommodaties(db, sql`id = ${id}::uuid`, true);
          if (!a) throw nietGevonden();
          if (a.status === status) throw new ApiFout(409, pad === "archiveren" ? "al_gearchiveerd" : "niet_gearchiveerd", {
            melding: pad === "archiveren" ? "Deze accommodatie is al gearchiveerd" : "Deze accommodatie is niet gearchiveerd",
          });
          if (pad === "archiveren") {
            const velden = await leesVelden(db, sql`accommodatie_id = ${id}::uuid`);
            const teams = await teamsMetTrainingen(db, velden.map((v) => v.id));
            if (teams.length) throw inGebruik(teams, "Een veld van deze accommodatie");
          }
          await db.execute(sql`update accommodatie set status = ${status} where id = ${id}::uuid`);
          await log(db, { actie, objecttype: "accommodatie", objectId: id, objectnaam: a.naam });
          return eenAccommodatie(opslag, db, id);
        }),
    );
  }

  // --- Velden -----------------------------------------------------------------------------------
  r.post(
    "/accommodaties/:accommodatieId/velden",
    {
      config: beheren,
      schema: { tags, summary: "Veld toevoegen (S08); verschijnt linksboven op de plattegrond", params: accParams, body: veldAanmaken, response: { 201: veld } },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const id = await maakVeld(db, req.params.accommodatieId, req.body);
        const [v] = await leesVelden(db, sql`id = ${id}::uuid`);
        void reply.code(201);
        return veldVan(v!);
      }),
  );

  r.patch(
    "/accommodaties/:accommodatieId/velden/:veldId",
    {
      config: beheren,
      schema: { tags, summary: "Veld wijzigen (S08)", params: veldParams, body: veldWijzigen, response: { 200: veld } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { accommodatieId, veldId } = req.params;
        await wijzigVeld(db, accommodatieId, veldId, req.body);
        const [v] = await leesVelden(db, sql`id = ${veldId}::uuid`);
        return veldVan(v!);
      }),
  );

  r.delete(
    "/accommodaties/:accommodatieId/velden/:veldId",
    { config: beheren, schema: { tags, summary: "Veld verwijderen (S08); niet bij vaste trainingen", params: veldParams } },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const { accommodatieId, veldId } = req.params;
        const [v] = await leesVelden(db, sql`id = ${veldId}::uuid and accommodatie_id = ${accommodatieId}::uuid`, true);
        if (!v) throw nietGevonden();
        const teams = await teamsMetTrainingen(db, [veldId]);
        if (teams.length) throw inGebruik(teams, "Dit veld");
        // Trainingen in afgesloten seizoenen houden de verwijzing; de database weigert dan (409 in_gebruik).
        await db.execute(sql`delete from veld where id = ${veldId}::uuid`);
        await log(db, { actie: "verwijderd", objecttype: "veld", objectId: veldId, objectnaam: v.naam });
        void reply.code(204);
        return null;
      }),
  );

  r.put(
    "/accommodaties/:accommodatieId/plattegrond",
    {
      config: beheren,
      schema: {
        tags,
        summary: "Plattegrond opslaan: plek en draaiing van de velden (S08)",
        params: accParams,
        body: plattegrondOpslaan,
        response: { 200: accommodatie },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const id = req.params.accommodatieId;
        const velden = await leesVelden(db, sql`accommodatie_id = ${id}::uuid`, true);
        if (!(await leesAccommodaties(db, sql`id = ${id}::uuid`)).length) throw nietGevonden();
        const bekend = new Set(velden.map((v) => v.id));
        for (const v of req.body.velden) {
          if (!bekend.has(v.id)) throw nietGevonden();
          await db.execute(sql`
            update veld set positie_x = ${v.positieX}, positie_y = ${v.positieY}, draaiing = ${v.draaiing}
            where id = ${v.id}::uuid`);
        }
        return eenAccommodatie(opslag, db, id);
      }),
  );

  // --- Achtergrond van de plattegrond (S08, B6): PNG of JPG tot 5 MB, max. 2.400 px breed ----------
  const achtergrond = async (req: FastifyRequest<{ Params: { clubId: string; accommodatieId: string } }>, sleutel: string | null) =>
    inClub(pool, req, async (db) => {
      const id = req.params.accommodatieId;
      const [a] = await leesAccommodaties(db, sql`id = ${id}::uuid`, true);
      if (!a) throw nietGevonden();
      if (a.plattegrondAchtergrond !== sleutel) {
        await db.execute(sql`update accommodatie set plattegrond_achtergrond = ${sleutel} where id = ${id}::uuid`);
        await log(db, {
          actie: "gewijzigd",
          objecttype: "accommodatie",
          objectId: id,
          objectnaam: a.naam,
          wijzigingen: [{ veld: "plattegrondAchtergrond", oud: a.plattegrondAchtergrond ? "afbeelding" : null, nieuw: sleutel ? "nieuwe afbeelding" : null }],
        });
      }
      return { antwoord: await eenAccommodatie(opslag, db, id), oud: a.plattegrondAchtergrond };
    });

  r.put(
    "/accommodaties/:accommodatieId/plattegrond/achtergrond",
    {
      config: beheren,
      bodyLimit: MAX_BESTAND.plattegrond,
      schema: {
        tags,
        summary: "Achtergrond van de plattegrond uploaden (S08): ruwe inhoud als image/png of image/jpeg",
        params: accParams,
        response: { 200: accommodatie },
      },
    },
    async (req) => {
      const beeld = await verwerkPlattegrond(ruweInhoud(req));
      const sleutel = bestandssleutel(req.params.clubId, `plattegronden/${req.params.accommodatieId}`, beeld.extensie);
      return vervangBestand(opslag, req, { sleutel, beeld }, () => achtergrond(req, sleutel));
    },
  );

  r.delete(
    "/accommodaties/:accommodatieId/plattegrond/achtergrond",
    {
      config: beheren,
      schema: { tags, summary: "Achtergrond van de plattegrond verwijderen (S08)", params: accParams, response: { 200: accommodatie } },
    },
    async (req) => vervangBestand(opslag, req, null, () => achtergrond(req, null)),
  );

  // --- Bezetting --------------------------------------------------------------------------------
  r.get(
    "/accommodaties/:accommodatieId/bezetting",
    {
      config: inzien,
      schema: {
        tags,
        summary: "Weekrooster per (deel)veld uit de vaste trainingen van het seizoen (S08)",
        params: accParams,
        querystring: seizoenQuery,
        response: { 200: bezetting },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => bezettingVan(db, req.params.accommodatieId, await kiesSeizoen(db, req.query.seizoen))),
  );
}
