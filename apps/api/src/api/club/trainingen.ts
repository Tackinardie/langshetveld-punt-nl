/**
 * Trainingen, onderdelen, de oefeningenbibliotheek en aanwezigheid (stap 4 deel 2,
 * `docs/requirements/07-wedstrijden-en-trainingen.md`). Rechten per teamrol volgens W2 (TEAMRECHTEN);
 * de reeks uit de vaste trainingen volgens W6 (trainingreeks.ts); geen reden bij geblesseerd (W3).
 */
import {
  aanwezigheidAntwoord,
  aanwezigheidOpslaan,
  deelveldPast,
  lijst,
  oefeningAanmaken,
  oefeningAntwoord,
  oefeningWijzigen,
  onderdelenOpslaan,
  trainingAanmaken,
  trainingAntwoord,
  trainingenlijst,
  trainingQuery,
  trainingsopties,
  trainingWijzigen,
  teamrolMag,
  type Teamactie,
  type Teamrol,
  type Trainingsopties,
  weekdata,
  type TrainingAntwoord,
} from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type pg from "pg";
import { z } from "zod";
import type { Database } from "../../db/verbinding.js";
import { inClub, teamToegang } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { spelernaam } from "../privacy.js";
import { kiesSeizoen, seizoenKort, vereisOpenSeizoen } from "../seizoen.js";
import { lijstParam } from "../sqlhulp.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "../teamnaam.js";
import { controleerVersie, verschillen, versieVan } from "../versie.js";
import { clubParams } from "./params.js";

type Trainingrij = Teamnaamrij & {
  id: string;
  team_id: string;
  team_status: string;
  seizoen_id: string;
  seizoen_status: "in_voorbereiding" | "actief" | "afgesloten";
  startdatum: string;
  einddatum: string;
  datum: string;
  begintijd: string;
  eindtijd: string;
  veld_id: string | null;
  veld_naam: string | null;
  deelveld: "A" | "B" | "C" | "D" | null;
  thema: string | null;
  status: "gepland" | "afgelast";
  uit_reeks: boolean;
  aangepast: boolean;
  aanwezig: number;
  vastgelegd: number;
  versie: string;
};

async function leesTrainingen(db: Database, filter: SQL, voorWijzigen = false): Promise<Trainingrij[]> {
  const r = await db.execute<Trainingrij>(sql`
    select tr.id, tr.team_id, t.status as team_status, t.seizoen_id, se.status as seizoen_status,
      se.startdatum::text as startdatum, se.einddatum::text as einddatum, ${teamnaamKolommen},
      tr.datum::text as datum, to_char(tr.begintijd, 'HH24:MI') as begintijd, to_char(tr.eindtijd, 'HH24:MI') as eindtijd,
      tr.veld_id, case when vd.id is null then null else concat_ws(' – ', ac.naam, vd.naam) end as veld_naam,
      tr.deelveld, tr.thema, tr.status, tr.uit_reeks, tr.aangepast,
      (select count(*)::int from aanwezigheid a where a.training_id = tr.id and a.status = 'aanwezig') as aanwezig,
      (select count(*)::int from aanwezigheid a where a.training_id = tr.id) as vastgelegd,
      ${versieVan(sql`tr.gewijzigd_op`)} as versie
    from training tr
    join team t on t.club_id = tr.club_id and t.id = tr.team_id
    join seizoen se on se.club_id = t.club_id and se.id = t.seizoen_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    left join veld vd on vd.club_id = tr.club_id and vd.id = tr.veld_id
    left join accommodatie ac on ac.club_id = vd.club_id and ac.id = vd.accommodatie_id
    where ${filter}
    order by tr.datum, tr.begintijd, tr.id ${voorWijzigen ? sql`for update of tr` : sql``}`);
  return r.rows;
}

type Onderdeelrij = {
  training_id: string;
  volgorde: number;
  oefening_id: string | null;
  titel: string;
  duur: number;
  thema: string | null;
  beschrijving: string | null;
};

async function leesOnderdelen(db: Database, trainingIds: string[]): Promise<Onderdeelrij[]> {
  if (!trainingIds.length) return [];
  const r = await db.execute<Onderdeelrij>(sql`
    select o.training_id, o.volgorde, o.oefening_id, coalesce(o.titel, oe.naam) as titel, o.duur,
      coalesce(o.thema, oe.thema) as thema, coalesce(o.beschrijving, oe.beschrijving) as beschrijving
    from trainingsonderdeel o left join oefening oe on oe.club_id = o.club_id and oe.id = o.oefening_id
    where o.training_id = any(${lijstParam(trainingIds, "uuid")})
    order by o.training_id, o.volgorde`);
  return r.rows;
}

function naarAntwoord(t: Trainingrij, onderdelen: Onderdeelrij[]): TrainingAntwoord {
  return {
    id: t.id,
    team: { id: t.team_id, naam: naamVan(t) },
    datum: t.datum,
    begintijd: t.begintijd,
    eindtijd: t.eindtijd,
    veld: t.veld_id ? { id: t.veld_id, naam: t.veld_naam ?? "" } : null,
    deelveld: t.deelveld,
    thema: t.thema,
    status: t.status,
    uitReeks: t.uit_reeks,
    aangepast: t.aangepast,
    onderdelen: onderdelen
      .filter((o) => o.training_id === t.id)
      .map((o) => ({ volgorde: o.volgorde, oefeningId: o.oefening_id, titel: o.titel, duur: o.duur, thema: o.thema, beschrijving: o.beschrijving })),
    aanwezig: t.aanwezig,
    vastgelegd: t.vastgelegd,
    versie: t.versie,
  };
}

async function antwoordVan(db: Database, id: string): Promise<TrainingAntwoord> {
  const [t] = await leesTrainingen(db, sql`tr.id = ${id}::uuid`);
  if (!t) throw nietGevonden();
  return naarAntwoord(t, await leesOnderdelen(db, [id]));
}

async function trainingMetToegang(db: Database, req: FastifyRequest, id: string, voorWijzigen = false) {
  const [t] = await leesTrainingen(db, sql`tr.id = ${id}::uuid`, voorWijzigen);
  if (!t) throw nietGevonden();
  await teamToegang(db, req, t.team_id);
  return t;
}

function vereisWijzigbaar(t: { seizoen_status: "in_voorbereiding" | "actief" | "afgesloten"; team_status: string }) {
  vereisOpenSeizoen({ status: t.seizoen_status });
  if (t.team_status !== "actief") throw new ApiFout(409, "team_gearchiveerd");
}

/** Datum binnen het seizoen, eindtijd na begintijd, en een veld (met deelveld) van de eigen club. */
async function controleerPlanning(
  db: Database,
  p: { datum: string; begintijd: string; eindtijd: string; veldId: string | null; deelveld: "A" | "B" | "C" | "D" | null },
  seizoen: { startdatum: string; einddatum: string },
) {
  if (p.datum < seizoen.startdatum || p.datum > seizoen.einddatum) {
    throw veldFout("datum", "ongeldig", "Deze datum valt buiten het seizoen van het team");
  }
  if (p.eindtijd <= p.begintijd) throw veldFout("eindtijd", "ongeldig", "De eindtijd ligt na de begintijd");
  if (p.deelveld && !p.veldId) throw veldFout("deelveld", "ongeldig", "Kies eerst een veld");
  if (!p.veldId) return;
  const r = await db.execute<{ opdeling: "niet" | "helften" | "kwarten" }>(sql`
    select vd.opdeling from veld vd join accommodatie ac on ac.club_id = vd.club_id and ac.id = vd.accommodatie_id
    where vd.id = ${p.veldId}::uuid and ac.status = 'actief'`);
  if (!r.rows[0]) throw veldFout("veldId", "onbekend", "Dit veld bestaat niet (meer)");
  if (!deelveldPast(r.rows[0].opdeling, p.deelveld)) throw veldFout("deelveld", "ongeldige_keuze", "Dit veld heeft dit deelveld niet");
}

/** Aanwezigheid bij een training of wedstrijd: de spelers van het team, plus wie er van buiten bij is. */
async function leesAanwezigheid(db: Database, teamId: string, waar: SQL) {
  const r = await db.execute<{
    speler_id: string;
    naam: string;
    type: "vast" | "invaller" | null;
    rugnummer: number | null;
    status: "aanwezig" | "afgemeld" | "afwezig_zonder_bericht" | "geblesseerd" | null;
    reden: string | null;
  }>(sql`
    with leden as (
      select tl.speler_id, tl.type, tl.rugnummer from teamlidmaatschap tl join speler sp on sp.club_id = tl.club_id and sp.id = tl.speler_id
      where tl.team_id = ${teamId}::uuid and tl.beeindigd_op is null and sp.status = 'actief'
    ), vastgelegd as (select a.speler_id, a.status, a.reden from aanwezigheid a where ${waar})
    select coalesce(l.speler_id, v.speler_id) as speler_id, ${spelernaam("sp")} as naam, l.type, l.rugnummer, v.status, v.reden
    from leden l full join vastgelegd v on v.speler_id = l.speler_id
    left join speler sp on sp.id = coalesce(l.speler_id, v.speler_id)
    order by l.type desc nulls last, naam`);
  return {
    spelers: r.rows.map((x) => ({ spelerId: x.speler_id, naam: x.naam, type: x.type, rugnummer: x.rugnummer, status: x.status, reden: x.reden })),
  };
}

/** Zet de aanwezigheid van de genoemde spelers; leeg haalt de registratie weg (W3: geen reden bij geblesseerd). */
async function zetAanwezigheid(
  db: Database,
  doel: { trainingId: string | null; wedstrijdId: string | null },
  spelers: { spelerId: string; status: string | null; reden?: string | null }[],
) {
  const ids = spelers.map((s) => s.spelerId);
  if (new Set(ids).size !== ids.length) throw veldFout("spelers", "ongeldig", "Een speler staat er twee keer in");
  const r = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from speler where id = any(${lijstParam(ids, "uuid")}) and status = 'actief'`);
  if (r.rows[0]!.n !== ids.length) throw veldFout("spelers", "onbekend", "Deze speler bestaat niet of is niet actief");
  spelers.forEach((s, i) => {
    if (s.reden && s.status !== "afgemeld") {
      throw veldFout(`spelers.${i}.reden`, "ongeldig", "Een reden hoort alleen bij afgemeld; bij een blessure leggen we geen reden vast (W3)");
    }
  });
  const kolom = doel.trainingId ? sql`training_id` : sql`wedstrijd_id`;
  const id = doel.trainingId ?? doel.wedstrijdId;
  for (const s of spelers) {
    if (s.status === null) {
      await db.execute(sql`delete from aanwezigheid where ${kolom} = ${id}::uuid and speler_id = ${s.spelerId}::uuid`);
      continue;
    }
    const bijgewerkt = await db.execute(sql`
      update aanwezigheid set status = ${s.status}, reden = ${s.reden ?? null}
      where ${kolom} = ${id}::uuid and speler_id = ${s.spelerId}::uuid returning id`);
    if (!bijgewerkt.rows.length) {
      await db.execute(sql`
        insert into aanwezigheid (club_id, training_id, wedstrijd_id, speler_id, status, reden)
        values (huidige_club(), ${doel.trainingId}::uuid, ${doel.wedstrijdId}::uuid, ${s.spelerId}::uuid, ${s.status}, ${s.reden ?? null})`);
    }
  }
}

const teamParams = clubParams.extend({ teamId: z.uuid() });
const trainingParams = clubParams.extend({ trainingId: z.uuid() });
const wedstrijdParams = clubParams.extend({ wedstrijdId: z.uuid() });
const oefeningParams = clubParams.extend({ oefeningId: z.uuid() });

export async function trainingroutes(app: FastifyInstance, pool: pg.Pool) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["Trainingen"];
  const team = (teamactie: Teamactie) => ({ actie: "team", teamactie }) as const;

  r.get(
    "/teams/:teamId/trainingskalender",
    {
      config: team("training.inzien"),
      schema: { tags, summary: "Trainingen van een team, met de reeks uit de vaste trainingen (TAB-TRN-01)", params: teamParams, querystring: trainingQuery, response: { 200: trainingenlijst } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await db.execute<{ seizoen_id: string }>(sql`select seizoen_id from team where id = ${req.params.teamId}::uuid`);
        if (!t.rows[0]) throw nietGevonden();
        await teamToegang(db, req, req.params.teamId);
        const rijen = await leesTrainingen(
          db,
          sql`tr.team_id = ${req.params.teamId}::uuid
            and (${req.query.van ?? null}::date is null or tr.datum >= ${req.query.van ?? null}::date)
            and (${req.query.tot ?? null}::date is null or tr.datum <= ${req.query.tot ?? null}::date)`,
        );
        const onderdelen = await leesOnderdelen(db, rijen.map((x) => x.id));
        return { seizoen: seizoenKort(await kiesSeizoen(db, t.rows[0].seizoen_id)), items: rijen.map((x) => naarAntwoord(x, onderdelen)) };
      }),
  );

  r.post(
    "/teams/:teamId/trainingskalender",
    {
      config: team("training.beheren"),
      schema: { tags, summary: "Losse training plannen, eenmalig of elke week tot een einddatum (TAB-TRN-01)", params: teamParams, body: trainingAanmaken, response: { 200: trainingAntwoord, 201: trainingAntwoord } },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const t = await db.execute<{
          status: string;
          seizoen_status: "in_voorbereiding" | "actief" | "afgesloten";
          startdatum: string;
          einddatum: string;
        }>(sql`
          select t.status, se.status as seizoen_status, se.startdatum::text as startdatum, se.einddatum::text as einddatum
          from team t join seizoen se on se.club_id = t.club_id and se.id = t.seizoen_id where t.id = ${req.params.teamId}::uuid`);
        const tm = t.rows[0];
        if (!tm) throw nietGevonden();
        await teamToegang(db, req, req.params.teamId);
        const b = req.body;
        if (b.id) {
          const bestaand = await db.execute<{ team_id: string }>(sql`select team_id from training where id = ${b.id}::uuid`);
          if (bestaand.rows[0]) {
            if (bestaand.rows[0].team_id !== req.params.teamId) throw new ApiFout(409, "bestaat_al");
            reply.code(200);
            return antwoordVan(db, b.id);
          }
        }
        vereisWijzigbaar({ seizoen_status: tm.seizoen_status, team_status: tm.status });
        await controleerPlanning(db, { ...b, veldId: b.veldId ?? null, deelveld: b.deelveld ?? null }, tm);
        if (b.wekelijksTot && b.wekelijksTot < b.datum) throw veldFout("wekelijksTot", "ongeldig", "De einddatum ligt voor de eerste training");
        if (b.wekelijksTot && b.wekelijksTot > tm.einddatum) throw veldFout("wekelijksTot", "ongeldig", "Deze datum valt buiten het seizoen van het team");
        // Elke week geeft losse trainingen. De eigen sleutel hoort bij de eerste; alles gaat in één transactie.
        const ids: string[] = [];
        for (const datum of weekdata(b.datum, b.wekelijksTot ?? b.datum)) {
          const n = await db.execute<{ id: string }>(sql`
            insert into training (id, club_id, team_id, datum, begintijd, eindtijd, veld_id, deelveld, thema)
            values (coalesce(${ids.length ? null : (b.id ?? null)}::uuid, uuid_v7()), huidige_club(), ${req.params.teamId}::uuid, ${datum}::date,
              ${b.begintijd}::time, ${b.eindtijd}::time, ${b.veldId ?? null}::uuid, ${b.deelveld ?? null}, ${b.thema ?? null})
            returning id`);
          ids.push(n.rows[0]!.id);
          await log(db, { actie: "aangemaakt", objecttype: "training", objectId: n.rows[0]!.id, objectnaam: datum });
        }
        reply.code(201);
        return antwoordVan(db, ids[0]!);
      }),
  );

  r.get(
    "/teams/:teamId/trainingsopties",
    {
      config: team("training.beheren"),
      schema: { tags, summary: "Voor het plannen van een training: seizoen, velden met deelvelden en de vaste trainingen (C09)", params: teamParams, response: { 200: trainingsopties } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await db.execute<{ seizoen_id: string }>(sql`select seizoen_id from team where id = ${req.params.teamId}::uuid`);
        if (!t.rows[0]) throw nietGevonden();
        await teamToegang(db, req, req.params.teamId);
        const velden = await db.execute<Trainingsopties["velden"][number]>(sql`
          select vd.id, vd.naam, ac.naam as accommodatie, vd.opdeling
          from veld vd join accommodatie ac on ac.club_id = vd.club_id and ac.id = vd.accommodatie_id
          where ac.status = 'actief' order by ac.naam, vd.naam`);
        const vast = await db.execute<Trainingsopties["vasteTrainingen"][number]>(sql`
          select dag, to_char(begintijd, 'HH24:MI') as begintijd, to_char(eindtijd, 'HH24:MI') as eindtijd, veld_id as "veldId", deelveld
          from vaste_training where team_id = ${req.params.teamId}::uuid order by dag, begintijd`);
        return { seizoen: seizoenKort(await kiesSeizoen(db, t.rows[0].seizoen_id)), velden: velden.rows, vasteTrainingen: vast.rows };
      }),
  );

  r.get(
    "/trainingen/:trainingId",
    {
      config: team("training.inzien"),
      schema: { tags, summary: "Training met onderdelen", params: trainingParams, response: { 200: trainingAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await trainingMetToegang(db, req, req.params.trainingId);
        return naarAntwoord(t, await leesOnderdelen(db, [t.id]));
      }),
  );

  r.patch(
    "/trainingen/:trainingId",
    {
      config: team("training.beheren"),
      schema: { tags, summary: "Training wijzigen; een training uit de reeks heet daarna aangepast (W6)", params: trainingParams, body: trainingWijzigen, response: { 200: trainingAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await trainingMetToegang(db, req, req.params.trainingId, true);
        controleerVersie(t, req.body.versie, naarAntwoord(t, await leesOnderdelen(db, [t.id])));
        vereisWijzigbaar(t);
        const oud = { datum: t.datum, begintijd: t.begintijd, eindtijd: t.eindtijd, veldId: t.veld_id, deelveld: t.deelveld, thema: t.thema };
        const { versie: _v, ...b } = req.body;
        void _v;
        const wijzigingen = verschillen(oud, b as Partial<typeof oud>);
        if (wijzigingen.length) {
          const m = { ...oud, ...Object.fromEntries(wijzigingen.map((w) => [w.veld, w.nieuw])) } as typeof oud;
          if (b.veldId === null) m.deelveld = b.deelveld ?? null;
          await controleerPlanning(db, m, t);
          await db.execute(sql`
            update training set datum = ${m.datum}::date, begintijd = ${m.begintijd}::time, eindtijd = ${m.eindtijd}::time,
              veld_id = ${m.veldId}::uuid, deelveld = ${m.deelveld}, thema = ${m.thema}, aangepast = uit_reeks,
              reeksdatum = case when uit_reeks and ${m.datum}::date <> datum then coalesce(reeksdatum, datum) else reeksdatum end
            where id = ${t.id}::uuid`);
          await log(db, { actie: "gewijzigd", objecttype: "training", objectId: t.id, objectnaam: m.datum, wijzigingen });
        }
        return antwoordVan(db, t.id);
      }),
  );

  for (const [pad, status] of [
    ["afgelasten", "afgelast"],
    ["herstellen", "gepland"],
  ] as const) {
    r.post(
      `/trainingen/:trainingId/${pad}`,
      {
        config: team("training.afgelasten"),
        schema: { tags, summary: status === "afgelast" ? "Training afgelasten" : "Afgelaste training terugzetten", params: trainingParams, response: { 200: trainingAntwoord } },
      },
      async (req) =>
        inClub(pool, req, async (db) => {
          const t = await trainingMetToegang(db, req, req.params.trainingId, true);
          vereisWijzigbaar(t);
          if (t.status !== status) {
            await db.execute(sql`update training set status = ${status} where id = ${t.id}::uuid`);
            await log(db, {
              actie: "gewijzigd",
              objecttype: "training",
              objectId: t.id,
              objectnaam: t.datum,
              wijzigingen: [{ veld: "status", oud: t.status, nieuw: status }],
            });
          }
          return antwoordVan(db, t.id);
        }),
    );
  }

  r.delete(
    "/trainingen/:trainingId",
    {
      config: team("training.beheren"),
      schema: { tags, summary: "Losse training verwijderen; een training uit de reeks kan alleen worden afgelast", params: trainingParams, response: { 204: z.null() } },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const t = await trainingMetToegang(db, req, req.params.trainingId, true);
        vereisWijzigbaar(t);
        if (t.uit_reeks) throw new ApiFout(409, "training_uit_reeks");
        if (t.vastgelegd) throw new ApiFout(409, "in_gebruik");
        await db.execute(sql`delete from training where id = ${t.id}::uuid`);
        await log(db, { actie: "verwijderd", objecttype: "training", objectId: t.id, objectnaam: t.datum });
        reply.code(204);
        return null;
      }),
  );

  r.put(
    "/trainingen/:trainingId/onderdelen",
    {
      config: team("training.beheren"),
      schema: { tags, summary: "Onderdelen van een training in één keer opslaan (TAB-TRN-03)", params: trainingParams, body: onderdelenOpslaan, response: { 200: trainingAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await trainingMetToegang(db, req, req.params.trainingId, true);
        const huidig = await leesOnderdelen(db, [t.id]);
        controleerVersie(t, req.body.versie, naarAntwoord(t, huidig));
        vereisWijzigbaar(t);
        const onderdelen = req.body.onderdelen;
        const oefeningen = [...new Set(onderdelen.flatMap((o) => (o.oefeningId ? [o.oefeningId] : [])))];
        if (oefeningen.length) {
          const x = await db.execute<{ n: number }>(sql`
            select count(*)::int as n from oefening where id = any(${lijstParam(oefeningen, "uuid")})`);
          if (x.rows[0]!.n !== oefeningen.length) throw veldFout("onderdelen", "onbekend", "Deze oefening bestaat niet (meer)");
        }
        onderdelen.forEach((o, i) => {
          if (!o.oefeningId && !o.titel) throw veldFout(`onderdelen.${i}.titel`, "verplicht");
        });
        await db.execute(sql`delete from trainingsonderdeel where training_id = ${t.id}::uuid`);
        for (const [i, o] of onderdelen.entries()) {
          await db.execute(sql`
            insert into trainingsonderdeel (club_id, training_id, volgorde, oefening_id, titel, duur, thema, beschrijving)
            values (huidige_club(), ${t.id}::uuid, ${i + 1}, ${o.oefeningId ?? null}::uuid, ${o.titel ?? null}, ${o.duur},
              ${o.thema ?? null}, ${o.beschrijving ?? null})`);
        }
        // De versie van de training verandert mee, zodat twee trainers elkaar niet overschrijven.
        await db.execute(sql`update training set gewijzigd_op = now() where id = ${t.id}::uuid`);
        const oud = huidig.map((o) => ({ oefeningId: o.oefening_id, titel: o.titel as string | null, duur: o.duur }));
        const nieuw = onderdelen.map((o) => ({ oefeningId: o.oefeningId ?? null, titel: o.titel ?? null, duur: o.duur }));
        await log(db, {
          actie: "gewijzigd",
          objecttype: "trainingsonderdeel",
          objectId: t.id,
          objectnaam: t.datum,
          wijzigingen: verschillen({ onderdelen: oud }, { onderdelen: nieuw }),
        });
        return antwoordVan(db, t.id);
      }),
  );

  // --- Aanwezigheid (TAB-TRN-02, TEL-OVR-01) ----------------------------------------------------

  r.get(
    "/trainingen/:trainingId/aanwezigheid",
    {
      config: team("training.inzien"),
      schema: { tags, summary: "Aanwezigheid bij een training", params: trainingParams, response: { 200: aanwezigheidAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await trainingMetToegang(db, req, req.params.trainingId);
        return leesAanwezigheid(db, t.team_id, sql`a.training_id = ${t.id}::uuid`);
      }),
  );

  r.put(
    "/trainingen/:trainingId/aanwezigheid",
    {
      config: team("aanwezigheid.registreren"),
      schema: { tags, summary: "Aanwezigheid vastleggen voor de genoemde spelers", params: trainingParams, body: aanwezigheidOpslaan, response: { 200: aanwezigheidAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await trainingMetToegang(db, req, req.params.trainingId, true);
        vereisWijzigbaar(t);
        if (t.status === "afgelast") throw veldFout("status", "ongeldig", "Deze training is afgelast");
        await zetAanwezigheid(db, { trainingId: t.id, wedstrijdId: null }, req.body.spelers);
        await log(db, {
          actie: "gewijzigd",
          objecttype: "aanwezigheid",
          objectId: t.id,
          objectnaam: `Training ${t.datum}`,
          wijzigingen: [{ veld: "spelers", oud: null, nieuw: req.body.spelers.length }],
        });
        return leesAanwezigheid(db, t.team_id, sql`a.training_id = ${t.id}::uuid`);
      }),
  );

  const wedstrijdTeam = async (db: Database, req: FastifyRequest, id: string) => {
    const w = await db.execute<{ team_id: string; seizoen_status: "in_voorbereiding" | "actief" | "afgesloten"; team_status: string; tegenstander: string }>(sql`
      select w.team_id, se.status as seizoen_status, t.status as team_status, w.tegenstander from wedstrijd w
      join team t on t.club_id = w.club_id and t.id = w.team_id
      join seizoen se on se.club_id = t.club_id and se.id = t.seizoen_id
      where w.id = ${id}::uuid`);
    if (!w.rows[0]) throw nietGevonden();
    await teamToegang(db, req, w.rows[0].team_id);
    return w.rows[0];
  };

  r.get(
    "/wedstrijden/:wedstrijdId/aanwezigheid",
    {
      config: team("wedstrijd.inzien"),
      schema: { tags: ["Wedstrijden"], summary: "Aanwezigheid bij een wedstrijd", params: wedstrijdParams, response: { 200: aanwezigheidAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const w = await wedstrijdTeam(db, req, req.params.wedstrijdId);
        return leesAanwezigheid(db, w.team_id, sql`a.wedstrijd_id = ${req.params.wedstrijdId}::uuid`);
      }),
  );

  r.put(
    "/wedstrijden/:wedstrijdId/aanwezigheid",
    {
      config: team("aanwezigheid.registreren"),
      schema: { tags: ["Wedstrijden"], summary: "Aanwezigheid bij een wedstrijd vastleggen", params: wedstrijdParams, body: aanwezigheidOpslaan, response: { 200: aanwezigheidAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const w = await wedstrijdTeam(db, req, req.params.wedstrijdId);
        vereisWijzigbaar(w);
        await zetAanwezigheid(db, { trainingId: null, wedstrijdId: req.params.wedstrijdId }, req.body.spelers);
        await log(db, {
          actie: "gewijzigd",
          objecttype: "aanwezigheid",
          objectId: req.params.wedstrijdId,
          objectnaam: w.tegenstander,
          wijzigingen: [{ veld: "spelers", oud: null, nieuw: req.body.spelers.length }],
        });
        return leesAanwezigheid(db, w.team_id, sql`a.wedstrijd_id = ${req.params.wedstrijdId}::uuid`);
      }),
  );

  // --- Oefeningenbibliotheek (TAB-TRN-04) --------------------------------------------------------

  const otags = ["Oefeningen"];
  const leesOefeningen = async (db: Database, filter: SQL = sql`true`, voorWijzigen = false) =>
    (
      await db.execute<{
        id: string;
        naam: string;
        thema: string | null;
        duur: number | null;
        beschrijving: string | null;
        status: "actief" | "gearchiveerd";
        versie: string;
      }>(sql`
        select id, naam, thema, duur, beschrijving, status, ${versieVan(sql`gewijzigd_op`)} as versie
        from oefening where ${filter} order by status, lower(naam) ${voorWijzigen ? sql`for update` : sql``}`)
    ).rows;

  /**
   * De bibliotheek is van de hele club: de clubbeheerder, of een coach of trainer van een team van de
   * club. De functie trainingen controleert de routeguard (teamactie oefening.beheren).
   */
  const vereisBibliotheekbeheer = async (db: Database, req: FastifyRequest) => {
    if (req.club!.clubrol === "clubbeheerder") return;
    const r = await db.execute<{ rol: Teamrol }>(sql`
      select distinct rol from stafrol where staflid_id = huidig_staflid() and beeindigd_op is null`);
    if (!teamrolMag("oefening.beheren", r.rows.map((x) => x.rol))) throw new ApiFout(403, "geen_recht");
    await db.execute(sql`select set_config('app.kanaal', 'coach_app', true)`);
  };

  r.get(
    "/oefeningen",
    {
      config: { actie: "context" },
      schema: { tags: otags, summary: "Oefeningenbibliotheek van de club", params: clubParams, response: { 200: lijst(oefeningAntwoord) } },
    },
    async (req) => inClub(pool, req, async (db) => ({ items: await leesOefeningen(db) })),
  );

  r.post(
    "/oefeningen",
    {
      config: team("oefening.beheren"),
      schema: { tags: otags, summary: "Oefening toevoegen aan de bibliotheek", params: clubParams, body: oefeningAanmaken, response: { 201: oefeningAntwoord } },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        await vereisBibliotheekbeheer(db, req);
        const b = req.body;
        const n = await db.execute<{ id: string }>(sql`
          insert into oefening (club_id, naam, thema, duur, beschrijving)
          values (huidige_club(), ${b.naam}, ${b.thema ?? null}, ${b.duur ?? null}, ${b.beschrijving ?? null}) returning id`);
        const id = n.rows[0]!.id;
        await log(db, { actie: "aangemaakt", objecttype: "oefening", objectId: id, objectnaam: b.naam });
        reply.code(201);
        return (await leesOefeningen(db, sql`id = ${id}::uuid`))[0]!;
      }),
  );

  r.patch(
    "/oefeningen/:oefeningId",
    {
      config: team("oefening.beheren"),
      schema: { tags: otags, summary: "Oefening wijzigen, archiveren of herstellen", params: oefeningParams, body: oefeningWijzigen, response: { 200: oefeningAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        await vereisBibliotheekbeheer(db, req);
        const [o] = await leesOefeningen(db, sql`id = ${req.params.oefeningId}::uuid`, true);
        if (!o) throw nietGevonden();
        controleerVersie(o, req.body.versie, o);
        const { versie: _v, ...b } = req.body;
        void _v;
        const oud = { naam: o.naam, thema: o.thema, duur: o.duur, beschrijving: o.beschrijving, status: o.status };
        const wijzigingen = verschillen(oud, b as Partial<typeof oud>);
        if (wijzigingen.length) {
          const m = { ...oud, ...Object.fromEntries(wijzigingen.map((w) => [w.veld, w.nieuw])) } as typeof oud;
          await db.execute(sql`
            update oefening set naam = ${m.naam}, thema = ${m.thema}, duur = ${m.duur}, beschrijving = ${m.beschrijving}, status = ${m.status}
            where id = ${o.id}::uuid`);
          await log(db, { actie: "gewijzigd", objecttype: "oefening", objectId: o.id, objectnaam: m.naam, wijzigingen });
        }
        return (await leesOefeningen(db, sql`id = ${o.id}::uuid`))[0]!;
      }),
  );
}
