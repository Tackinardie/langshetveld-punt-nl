/**
 * Wedstrijden, selectie, gebeurtenissen en verslag (stap 4, `docs/requirements/07-wedstrijden-en-trainingen.md`).
 * Rechten per teamrol volgens besluit W2 (TEAMRECHTEN, teamToegang). Uitslag, speeltijd en statistieken
 * worden berekend met de rekenregels uit packages/shared en nooit opgeslagen (TECH-03, BE-EVT-05).
 */
import {
  formatiePast,
  gebeurtenissenAntwoord,
  gebeurtenissenQuery,
  gebeurtenissenSync,
  gebeurtenissoortAanmaken,
  gebeurtenissoortAntwoord,
  gebeurtenissoortWijzigen,
  GEBEURTENIS_MET_SPELER,
  geldigeGebeurtenissen,
  geplandEinde,
  lijst,
  seizoenSpeeltijd,
  speelduur,
  speeltijd,
  spelerstatistiek,
  stand,
  wedstrijdAanmaken,
  wedstrijdAntwoord,
  wedstrijdlijst,
  wedstrijdopties,
  wedstrijdQuery,
  wedstrijdselectieAntwoord,
  wedstrijdselectieOpslaan,
  wedstrijdverslag,
  wedstrijdWijzigen,
  type GebeurtenisInvoer,
  type Gebeurtenisregel,
  type Teamactie,
  type WedstrijdAntwoord,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import type { Database } from "../../db/verbinding.js";
import { inClub, teamToegang, type Teamtoegang } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { spelernaam, staflidnaam } from "../privacy.js";
import { kiesSeizoen, seizoenKort, vereisOpenSeizoen } from "../seizoen.js";
import { leesSpelerskaarten } from "../spelerskaart.js";
import { lijstParam } from "../sqlhulp.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "../teamnaam.js";
import { controleerVersie, verschillen, versieVan } from "../versie.js";
import { clubParams } from "./params.js";

const iso = (d: Date | string) => new Date(d).toISOString();

/** TAB-WVB-03: een formatie telt de keeper mee en is samen gelijk aan de spelvorm. */
function controleerFormatie(formatie: string | null | undefined, spelvorm: number) {
  if (formatie && !formatiePast(formatie, spelvorm)) throw veldFout("formatie", "ongeldig", `Deze formatie past niet bij ${spelvorm}-tegen-${spelvorm}`);
}

type WedstrijdoptiesTeam = z.infer<typeof wedstrijdopties>["team"];

type Wedstrijdrij = Teamnaamrij & {
  id: string;
  team_id: string;
  team_status: string;
  seizoen_id: string;
  seizoen_status: "in_voorbereiding" | "actief" | "afgesloten";
  aanvang: string;
  tegenstander: string;
  thuis_uit: "thuis" | "uit";
  soort: "competitie" | "beker" | "oefen";
  veld_id: string | null;
  veld_naam: string | null;
  locatie: string | null;
  status: "gepland" | "bezig" | "gespeeld" | "afgelast";
  formatie: string | null;
  spelvorm: number;
  periodes: number;
  minuten_per_periode: number;
  time_out: boolean;
  wisselregel: "doorlopend" | "maximaal";
  max_wissels: number | null;
  veldafmeting: "kwart" | "half" | "heel";
  gekozen: number;
  opgesteld: number;
  versie: string;
};

export async function leesWedstrijden(db: Database, filter: ReturnType<typeof sql>, voorWijzigen = false): Promise<Wedstrijdrij[]> {
  const r = await db.execute<Wedstrijdrij>(sql`
    select w.id, w.team_id, t.status as team_status, t.seizoen_id, se.status as seizoen_status, ${teamnaamKolommen},
      w.aanvang, w.tegenstander, w.thuis_uit, w.soort, w.veld_id,
      case when vd.id is null then null else concat_ws(' – ', ac.naam, vd.naam) end as veld_naam,
      w.locatie, w.status, w.formatie, w.spelvorm, w.periodes, w.minuten_per_periode, w.time_out,
      w.wisselregel, w.max_wissels, w.veldafmeting,
      (select count(*)::int from wedstrijdspeler ws where ws.wedstrijd_id = w.id) as gekozen,
      (select count(*)::int from wedstrijdspeler ws where ws.wedstrijd_id = w.id and ws.basis and ws.vak is not null) as opgesteld,
      ${versieVan(sql`w.gewijzigd_op`)} as versie
    from wedstrijd w
    join team t on t.club_id = w.club_id and t.id = w.team_id
    join seizoen se on se.club_id = t.club_id and se.id = t.seizoen_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    left join veld vd on vd.club_id = w.club_id and vd.id = w.veld_id
    left join accommodatie ac on ac.club_id = vd.club_id and ac.id = vd.accommodatie_id
    where ${filter}
    order by w.aanvang, w.id ${voorWijzigen ? sql`for update of w` : sql``}`);
  return r.rows;
}

/** De gebeurtenissen van wedstrijden als regels voor de rekenregels. */
export async function leesGebeurtenissen(db: Database, wedstrijdIds: string[], sinds = 0) {
  if (!wedstrijdIds.length) return [];
  const r = await db.execute<{
    id: string;
    wedstrijd_id: string;
    volgnummer: string | number;
    soort: Gebeurtenisregel["soort"];
    gebeurtenissoort_id: string | null;
    periode: number | null;
    seconde: number | null;
    tijdstip: string;
    toestel: string;
    speler_id: string | null;
    tweede_speler_id: string | null;
    toelichting: string | null;
    verwijst_naar: string | null;
  }>(sql`
    select id, wedstrijd_id, volgnummer, soort, gebeurtenissoort_id, periode, seconde, tijdstip, toestel,
      speler_id, tweede_speler_id, toelichting, verwijst_naar
    from gebeurtenis where wedstrijd_id = any(${lijstParam(wedstrijdIds, "uuid")}) and volgnummer > ${sinds}
    order by volgnummer`);
  return r.rows.map((g) => ({
    wedstrijdId: g.wedstrijd_id,
    volgnummer: Number(g.volgnummer),
    id: g.id,
    soort: g.soort,
    gebeurtenissoortId: g.gebeurtenissoort_id,
    periode: g.periode,
    seconde: g.seconde,
    tijdstip: iso(g.tijdstip),
    toestel: g.toestel,
    spelerId: g.speler_id,
    tweedeSpelerId: g.tweede_speler_id,
    toelichting: g.toelichting,
    verwijstNaar: g.verwijst_naar,
  }));
}

function naarAntwoord(w: Wedstrijdrij, gebeurtenissen: Gebeurtenisregel[]): WedstrijdAntwoord {
  const geldig = geldigeGebeurtenissen(gebeurtenissen).geldig;
  const s = stand(geldig, w.periodes);
  return {
    id: w.id,
    team: { id: w.team_id, naam: naamVan(w) },
    aanvang: iso(w.aanvang),
    tegenstander: w.tegenstander,
    thuisUit: w.thuis_uit,
    soort: w.soort,
    veld: w.veld_id ? { id: w.veld_id, naam: w.veld_naam ?? "" } : null,
    locatie: w.locatie,
    formatie: w.formatie,
    status: w.status,
    stand: gebeurtenissen.length ? { voor: s.voor, tegen: s.tegen } : null,
    selectie: { gekozen: w.gekozen, opgesteld: w.opgesteld },
    spelvorm: w.spelvorm,
    periodes: w.periodes,
    minutenPerPeriode: w.minuten_per_periode,
    timeOut: w.time_out,
    wisselregel: w.wisselregel,
    maxWissels: w.max_wissels,
    veldafmeting: w.veldafmeting,
    versie: w.versie,
  };
}

/** Eén wedstrijd met de toegang van het staflid tot het team (W2). Onbekend of buiten bereik: 404. */
async function wedstrijdMetToegang(
  db: Database,
  req: FastifyRequest,
  id: string,
  voorWijzigen = false,
): Promise<{ w: Wedstrijdrij; toegang: Teamtoegang }> {
  const [w] = await leesWedstrijden(db, sql`w.id = ${id}::uuid`, voorWijzigen);
  if (!w) throw nietGevonden();
  const toegang = await teamToegang(db, req, w.team_id);
  return { w, toegang };
}

/** Wijzigen kan niet in een afgesloten seizoen of bij een gearchiveerd team. */
function vereisWijzigbaar(w: Pick<Wedstrijdrij, "seizoen_status" | "team_status">) {
  vereisOpenSeizoen({ status: w.seizoen_status });
  if (w.team_status !== "actief") throw new ApiFout(409, "team_gearchiveerd");
}

async function antwoordVan(db: Database, id: string): Promise<WedstrijdAntwoord> {
  const [w] = await leesWedstrijden(db, sql`w.id = ${id}::uuid`);
  if (!w) throw nietGevonden();
  return naarAntwoord(w, await leesGebeurtenissen(db, [id]));
}

/** Een veld moet van de eigen club zijn en niet gearchiveerd. */
async function controleerVeld(db: Database, veldId: string | null | undefined) {
  if (!veldId) return;
  const r = await db.execute(sql`
    select 1 from veld vd join accommodatie ac on ac.club_id = vd.club_id and ac.id = vd.accommodatie_id
    where vd.id = ${veldId}::uuid and ac.status = 'actief'`);
  if (!r.rows.length) throw veldFout("veldId", "onbekend");
}

/** De aanvang ligt binnen het seizoen van het team (in Nederlandse tijd). */
async function controleerAanvang(db: Database, seizoenId: string, aanvang: string) {
  const r = await db.execute(sql`
    select 1 from seizoen where id = ${seizoenId}::uuid
      and (${aanvang}::timestamptz at time zone 'Europe/Amsterdam')::date between startdatum and einddatum`);
  if (!r.rows.length) throw veldFout("aanvang", "ongeldig", "Deze datum valt buiten het seizoen van het team");
}

/** Spelers van de club die (nog) bestaan; anders een veldfout op het genoemde veld. */
async function controleerSpelers(db: Database, ids: string[], veld: string) {
  const uniek = [...new Set(ids)];
  if (!uniek.length) return;
  const r = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from speler where id = any(${lijstParam(uniek, "uuid")})`);
  if (r.rows[0]!.n !== uniek.length) throw veldFout(veld, "onbekend", "Deze speler bestaat niet (meer)");
}

const teamParams = clubParams.extend({ teamId: z.uuid() });
const wedstrijdParams = clubParams.extend({ wedstrijdId: z.uuid() });
const soortParams = clubParams.extend({ soortId: z.uuid() });

const SELECTIE_VERSIE_LEEG = "0";

export async function wedstrijdroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["Wedstrijden"];
  const team = (teamactie: Teamactie) => ({ actie: "team", teamactie }) as const;

  r.get(
    "/teams/:teamId/wedstrijden",
    {
      config: team("wedstrijd.inzien"),
      schema: { tags, summary: "Wedstrijdprogramma van een team (TAB-WVB-01, TEL-OVR-02)", params: teamParams, querystring: wedstrijdQuery, response: { 200: wedstrijdlijst } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await db.execute<{ seizoen_id: string }>(sql`select seizoen_id from team where id = ${req.params.teamId}::uuid`);
        if (!t.rows[0]) throw nietGevonden();
        await teamToegang(db, req, req.params.teamId);
        const seizoen = await kiesSeizoen(db, t.rows[0].seizoen_id);
        const rijen = await leesWedstrijden(
          db,
          sql`w.team_id = ${req.params.teamId}::uuid
            and (${req.query.van ?? null}::timestamptz is null or w.aanvang >= ${req.query.van ?? null}::timestamptz)
            and (${req.query.tot ?? null}::timestamptz is null or w.aanvang < ${req.query.tot ?? null}::timestamptz)`,
        );
        const gebeurtenissen = await leesGebeurtenissen(db, rijen.map((w) => w.id));
        return {
          seizoen: seizoenKort(seizoen),
          items: rijen.map((w) => naarAntwoord(w, gebeurtenissen.filter((g) => g.wedstrijdId === w.id))),
        };
      }),
  );

  r.post(
    "/teams/:teamId/wedstrijden",
    {
      config: team("wedstrijd.beheren"),
      schema: { tags, summary: "Wedstrijd aanmaken (TAB-WVB-01); ook met een eigen sleutel van de app", params: teamParams, body: wedstrijdAanmaken, response: { 200: wedstrijdAntwoord, 201: wedstrijdAntwoord } },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const t = await db.execute<{
          seizoen_id: string;
          status: string;
          seizoen_status: "in_voorbereiding" | "actief" | "afgesloten";
          spelvorm: number;
          periodes: number;
          minuten_per_periode: number;
          time_out: boolean;
          wisselregel: string;
          max_wissels: number | null;
          veldafmeting: string;
        }>(sql`
          select t.seizoen_id, t.status, se.status as seizoen_status, t.spelvorm, t.periodes, t.minuten_per_periode,
            t.time_out, t.wisselregel, t.max_wissels, t.veldafmeting
          from team t join seizoen se on se.club_id = t.club_id and se.id = t.seizoen_id
          where t.id = ${req.params.teamId}::uuid`);
        const tm = t.rows[0];
        if (!tm) throw nietGevonden();
        await teamToegang(db, req, req.params.teamId);
        const b = req.body;
        // Een herhaald verzoek van de app met dezelfde sleutel geeft de bestaande wedstrijd (BE-EVT-04).
        if (b.id) {
          const bestaand = await db.execute<{ team_id: string }>(sql`select team_id from wedstrijd where id = ${b.id}::uuid`);
          if (bestaand.rows[0]) {
            if (bestaand.rows[0].team_id !== req.params.teamId) throw new ApiFout(409, "bestaat_al");
            reply.code(200);
            return antwoordVan(db, b.id);
          }
        }
        vereisWijzigbaar({ seizoen_status: tm.seizoen_status, team_status: tm.status });
        await controleerAanvang(db, tm.seizoen_id, b.aanvang);
        await controleerVeld(db, b.veldId);
        controleerFormatie(b.formatie, b.spelvorm ?? tm.spelvorm);
        const wisselregel = b.wisselregel ?? tm.wisselregel;
        const maxWissels = wisselregel === "maximaal" ? (b.maxWissels ?? tm.max_wissels) : null;
        if (wisselregel === "maximaal" && maxWissels === null) throw veldFout("maxWissels", "verplicht");
        const n = await db.execute<{ id: string }>(sql`
          insert into wedstrijd (id, club_id, team_id, aanvang, tegenstander, thuis_uit, soort, veld_id, locatie, formatie,
            spelvorm, periodes, minuten_per_periode, time_out, wisselregel, max_wissels, veldafmeting)
          values (coalesce(${b.id ?? null}::uuid, uuid_v7()), huidige_club(), ${req.params.teamId}::uuid, ${b.aanvang}::timestamptz,
            ${b.tegenstander}, ${b.thuisUit}, ${b.soort}, ${b.veldId ?? null}::uuid, ${b.locatie ?? null}, ${b.formatie ?? null},
            ${b.spelvorm ?? tm.spelvorm}, ${b.periodes ?? tm.periodes}, ${b.minutenPerPeriode ?? tm.minuten_per_periode},
            ${b.timeOut ?? tm.time_out}, ${wisselregel}, ${maxWissels}, ${b.veldafmeting ?? tm.veldafmeting})
          returning id`);
        const id = n.rows[0]!.id;
        await log(db, { actie: "aangemaakt", objecttype: "wedstrijd", objectId: id, objectnaam: b.tegenstander });
        reply.code(201);
        return antwoordVan(db, id);
      }),
  );

  r.get(
    "/teams/:teamId/wedstrijdopties",
    {
      config: team("wedstrijd.beheren"),
      schema: { tags, summary: "Voor het toevoegen van een wedstrijd: velden, seizoen en de spelvorm van het team (C05)", params: teamParams, response: { 200: wedstrijdopties } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await db.execute<{ seizoen_id: string } & WedstrijdoptiesTeam>(sql`
          select seizoen_id, spelvorm, periodes, minuten_per_periode as "minutenPerPeriode", time_out as "timeOut", wisselregel,
            max_wissels as "maxWissels", veldafmeting
          from team where id = ${req.params.teamId}::uuid`);
        if (!t.rows[0]) throw nietGevonden();
        await teamToegang(db, req, req.params.teamId);
        const { seizoen_id, ...waarden } = t.rows[0];
        const velden = await db.execute<{ id: string; naam: string; accommodatie: string }>(sql`
          select vd.id, vd.naam, ac.naam as accommodatie
          from veld vd join accommodatie ac on ac.club_id = vd.club_id and ac.id = vd.accommodatie_id
          where ac.status = 'actief' order by ac.naam, vd.naam`);
        return { seizoen: seizoenKort(await kiesSeizoen(db, seizoen_id)), team: waarden, velden: velden.rows };
      }),
  );

  r.get(
    "/wedstrijden/:wedstrijdId",
    {
      config: team("wedstrijd.inzien"),
      schema: { tags, summary: "Wedstrijd", params: wedstrijdParams, response: { 200: wedstrijdAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { w } = await wedstrijdMetToegang(db, req, req.params.wedstrijdId);
        return naarAntwoord(w, await leesGebeurtenissen(db, [w.id]));
      }),
  );

  r.patch(
    "/wedstrijden/:wedstrijdId",
    {
      config: team("wedstrijd.beheren"),
      schema: { tags, summary: "Wedstrijd wijzigen of afgelasten (B5)", params: wedstrijdParams, body: wedstrijdWijzigen, response: { 200: wedstrijdAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { w } = await wedstrijdMetToegang(db, req, req.params.wedstrijdId, true);
        const gebeurtenissen = await leesGebeurtenissen(db, [w.id]);
        controleerVersie(w, req.body.versie, naarAntwoord(w, gebeurtenissen));
        vereisWijzigbaar(w);
        const { versie: _v, ...b } = req.body;
        void _v;
        if (b.aanvang) await controleerAanvang(db, w.seizoen_id, b.aanvang);
        if (b.veldId) await controleerVeld(db, b.veldId);
        if (b.status === "gepland" && w.status !== "afgelast" && w.status !== "gepland") {
          throw veldFout("status", "ongeldig", "Een wedstrijd waarvoor al iets is geregistreerd, kan niet terug naar gepland");
        }
        // Een opstelling past alleen bij haar eigen spelvorm; met een ingevuld verloop kan de spelvorm niet meer anders.
        const andereSpelvorm = b.spelvorm !== undefined && b.spelvorm !== w.spelvorm;
        if (andereSpelvorm && gebeurtenissen.length) {
          throw veldFout("spelvorm", "ongeldig", "Van deze wedstrijd is het verloop al ingevuld; de spelvorm ligt vast");
        }
        if (andereSpelvorm && b.formatie === undefined) b.formatie = null;
        controleerFormatie(b.formatie, b.spelvorm ?? w.spelvorm);
        const wisselregel = b.wisselregel ?? w.wisselregel;
        const maxWissels = wisselregel === "maximaal" ? (b.maxWissels !== undefined ? b.maxWissels : w.max_wissels) : null;
        if (wisselregel === "maximaal" && maxWissels === null) throw veldFout("maxWissels", "verplicht");
        const oud = {
          aanvang: iso(w.aanvang),
          tegenstander: w.tegenstander,
          thuisUit: w.thuis_uit,
          soort: w.soort,
          veldId: w.veld_id,
          locatie: w.locatie,
          formatie: w.formatie,
          status: w.status,
          spelvorm: w.spelvorm,
          periodes: w.periodes,
          minutenPerPeriode: w.minuten_per_periode,
          timeOut: w.time_out,
          wisselregel: w.wisselregel,
          maxWissels: w.max_wissels,
          veldafmeting: w.veldafmeting,
        };
        const nieuw = { ...b, ...(b.aanvang ? { aanvang: iso(b.aanvang) } : {}), wisselregel, maxWissels };
        const wijzigingen = verschillen(oud, nieuw as Partial<typeof oud>);
        if (wijzigingen.length) {
          const m = { ...oud, ...Object.fromEntries(wijzigingen.map((x) => [x.veld, x.nieuw])) } as typeof oud;
          await db.execute(sql`
            update wedstrijd set aanvang = ${m.aanvang}::timestamptz, tegenstander = ${m.tegenstander}, thuis_uit = ${m.thuisUit},
              soort = ${m.soort}, veld_id = ${m.veldId}::uuid, locatie = ${m.locatie}, formatie = ${m.formatie}, status = ${m.status},
              spelvorm = ${m.spelvorm}, periodes = ${m.periodes}, minuten_per_periode = ${m.minutenPerPeriode},
              time_out = ${m.timeOut}, wisselregel = ${m.wisselregel}, max_wissels = ${m.maxWissels}, veldafmeting = ${m.veldafmeting}
            where id = ${w.id}::uuid`);
          if (andereSpelvorm) {
            await db.execute(sql`update wedstrijdspeler set basis = false, vak = null where wedstrijd_id = ${w.id}::uuid and basis`);
          }
          await log(db, { actie: "gewijzigd", objecttype: "wedstrijd", objectId: w.id, objectnaam: m.tegenstander, wijzigingen });
        }
        return antwoordVan(db, w.id);
      }),
  );

  r.delete(
    "/wedstrijden/:wedstrijdId",
    {
      config: team("wedstrijd.beheren"),
      schema: { tags, summary: "Wedstrijd verwijderen, alleen zolang er niets is geregistreerd", params: wedstrijdParams, response: { 204: z.null() } },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const { w } = await wedstrijdMetToegang(db, req, req.params.wedstrijdId, true);
        vereisWijzigbaar(w);
        const g = await db.execute(sql`select 1 from gebeurtenis where wedstrijd_id = ${w.id}::uuid limit 1`);
        if (g.rows.length) throw new ApiFout(409, "wedstrijd_heeft_gebeurtenissen");
        await db.execute(sql`delete from wedstrijd where id = ${w.id}::uuid`);
        await log(db, { actie: "verwijderd", objecttype: "wedstrijd", objectId: w.id, objectnaam: w.tegenstander });
        reply.code(204);
        return null;
      }),
  );

  // --- Selectie en opstelling (TAB-WVB-02, 03) ---------------------------------------------------

  async function leesSelectie(db: Database, w: Wedstrijdrij) {
    const s = await db.execute<{ speler_id: string; naam: string; basis: boolean; vak: number | null; rugnummer: number | null }>(sql`
      select ws.speler_id, ${spelernaam("sp")} as naam, ws.basis, ws.vak, ws.rugnummer
      from wedstrijdspeler ws left join speler sp on sp.club_id = ws.club_id and sp.id = ws.speler_id
      where ws.wedstrijd_id = ${w.id}::uuid
      order by ws.basis desc, ws.vak nulls last, naam`);
    const v = await db.execute<{ versie: string | null }>(sql`
      select ${versieVan(sql`max(gewijzigd_op)`)} as versie from wedstrijdspeler where wedstrijd_id = ${w.id}::uuid`);
    const k = await db.execute<{
      speler_id: string;
      naam: string;
      type: "vast" | "invaller";
      rugnummer: number | null;
      onbeschikbaar: "geblesseerd" | "geschorst" | "afwezig" | null;
    }>(sql`
      select tl.speler_id, ${spelernaam("sp")} as naam, tl.type, tl.rugnummer,
        (select b.soort from beschikbaarheid b where b.speler_id = sp.id
          and (${w.aanvang}::timestamptz at time zone 'Europe/Amsterdam')::date between b.van and coalesce(b.tot, 'infinity'::date)
          order by b.van desc limit 1) as onbeschikbaar
      from teamlidmaatschap tl join speler sp on sp.club_id = tl.club_id and sp.id = tl.speler_id
      where tl.team_id = ${w.team_id}::uuid and tl.beeindigd_op is null and sp.status = 'actief'
      order by tl.type desc, naam`);
    const op = await db.execute<{ op: string; door: string | null }>(sql`
      select ws.gewijzigd_op as op, case when ws.gewijzigd_door is null then null else ${staflidnaam("st", "ac")} end as door
      from wedstrijdspeler ws
      left join staflid st on st.club_id = ws.club_id and st.id = ws.gewijzigd_door
      left join account ac on ac.id = st.account_id
      where ws.wedstrijd_id = ${w.id}::uuid order by ws.gewijzigd_op desc limit 1`);
    const kaart = await leesSpelerskaarten(db, opslag, [...s.rows, ...k.rows].map((x) => x.speler_id));
    return {
      wedstrijdId: w.id,
      formatie: w.formatie,
      spelvorm: w.spelvorm,
      spelers: s.rows.map((x) => ({ spelerId: x.speler_id, naam: x.naam, basis: x.basis, vak: x.vak, rugnummer: x.rugnummer, ...kaart(x.speler_id) })),
      kandidaten: k.rows.map((x) => ({
        spelerId: x.speler_id,
        naam: x.naam,
        type: x.type,
        rugnummer: x.rugnummer,
        onbeschikbaar: x.onbeschikbaar,
        ...kaart(x.speler_id),
      })),
      opgeslagen: op.rows[0] ? { door: op.rows[0].door, op: iso(op.rows[0].op) } : null,
      versie: v.rows[0]?.versie ?? SELECTIE_VERSIE_LEEG,
    };
  }

  r.get(
    "/wedstrijden/:wedstrijdId/selectie",
    {
      config: team("wedstrijd.inzien"),
      schema: { tags, summary: "Selectie en opstelling, met de spelers van het team als voorstel", params: wedstrijdParams, response: { 200: wedstrijdselectieAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { w } = await wedstrijdMetToegang(db, req, req.params.wedstrijdId);
        return leesSelectie(db, w);
      }),
  );

  r.put(
    "/wedstrijden/:wedstrijdId/selectie",
    {
      config: team("wedstrijd.selectie"),
      schema: { tags, summary: "Selectie en opstelling in één keer opslaan", params: wedstrijdParams, body: wedstrijdselectieOpslaan, response: { 200: wedstrijdselectieAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { w } = await wedstrijdMetToegang(db, req, req.params.wedstrijdId, true);
        const huidig = await leesSelectie(db, w);
        controleerVersie(huidig, req.body.versie, huidig);
        vereisWijzigbaar(w);
        controleerFormatie(req.body.formatie, w.spelvorm);
        const spelers = req.body.spelers;
        const ids = spelers.map((s) => s.spelerId);
        if (new Set(ids).size !== ids.length) throw veldFout("spelers", "ongeldig", "Een speler staat er twee keer in");
        if (spelers.filter((s) => s.basis).length > w.spelvorm) {
          throw veldFout("spelers", "te_groot", `In de basis staan bij ${w.spelvorm}-tegen-${w.spelvorm} ten hoogste ${w.spelvorm} spelers`);
        }
        for (const s of spelers) {
          if (s.vak !== null && (!s.basis || s.vak > w.spelvorm)) throw veldFout("spelers", "ongeldig", "Een vak in de formatie hoort bij een basisspeler");
        }
        const vakken = spelers.flatMap((s) => (s.vak !== null ? [s.vak] : []));
        if (new Set(vakken).size !== vakken.length) throw veldFout("spelers", "bestaat_al", "Dit vak is al bezet");
        const actief = ids.length
          ? await db.execute<{ n: number }>(sql`
              select count(*)::int as n from speler where id = any(${lijstParam(ids, "uuid")}) and status = 'actief'`)
          : { rows: [{ n: 0 }] };
        if (actief.rows[0]!.n !== ids.length) throw veldFout("spelers", "onbekend", "Deze speler bestaat niet of is niet actief");
        await db.execute(sql`delete from wedstrijdspeler where wedstrijd_id = ${w.id}::uuid`);
        for (const s of spelers) {
          await db.execute(sql`
            insert into wedstrijdspeler (club_id, wedstrijd_id, speler_id, basis, vak, rugnummer)
            values (huidige_club(), ${w.id}::uuid, ${s.spelerId}::uuid, ${s.basis}, ${s.vak}, ${s.rugnummer})`);
        }
        const formatie = req.body.formatie !== undefined ? req.body.formatie : w.formatie;
        if (formatie !== w.formatie) await db.execute(sql`update wedstrijd set formatie = ${formatie} where id = ${w.id}::uuid`);
        // Op volgorde van speler, zodat een andere volgorde in de lijst geen wijziging is.
        const opSpeler = (l: typeof spelers) =>
          l.map(({ spelerId, basis, vak, rugnummer }) => ({ spelerId, basis, vak, rugnummer })).sort((a, b) => a.spelerId.localeCompare(b.spelerId));
        const wijzigingen = verschillen({ spelers: opSpeler(huidig.spelers), formatie: w.formatie }, { spelers: opSpeler(spelers), formatie });
        await log(db, { actie: "gewijzigd", objecttype: "wedstrijdselectie", objectId: w.id, objectnaam: w.tegenstander, wijzigingen });
        const [na] = await leesWedstrijden(db, sql`w.id = ${w.id}::uuid`);
        return leesSelectie(db, na!);
      }),
  );

  // --- Gebeurtenissen en synchroniseren (BE-EVT-03, 04, TEL-SYN-01, 02) ---------------------------

  async function syncAntwoord(db: Database, w: Wedstrijdrij, sinds: number) {
    const alle = await leesGebeurtenissen(db, [w.id]);
    const nieuw = alle.filter((g) => g.volgnummer > sinds);
    const [na] = await leesWedstrijden(db, sql`w.id = ${w.id}::uuid`);
    const s = stand(geldigeGebeurtenissen(alle).geldig, w.periodes);
    return {
      gebeurtenissen: nieuw.map(({ wedstrijdId: _w, ...g }) => {
        void _w;
        return { ...g, gebeurtenissoortId: g.gebeurtenissoortId ?? null, toelichting: g.toelichting ?? null };
      }),
      tot: alle.reduce((m, g) => Math.max(m, g.volgnummer), sinds),
      status: na!.status,
      stand: { voor: s.voor, tegen: s.tegen },
    };
  }

  r.get(
    "/wedstrijden/:wedstrijdId/gebeurtenissen",
    {
      config: team("wedstrijd.inzien"),
      schema: { tags, summary: "Gebeurtenissen sinds een volgnummer (meekijken)", params: wedstrijdParams, querystring: gebeurtenissenQuery, response: { 200: gebeurtenissenAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { w } = await wedstrijdMetToegang(db, req, req.params.wedstrijdId);
        return syncAntwoord(db, w, req.query.sinds);
      }),
  );

  r.post(
    "/wedstrijden/:wedstrijdId/gebeurtenissen",
    {
      config: team("wedstrijd.registreren"),
      schema: {
        tags,
        summary: "Synchroniseren: nieuwe gebeurtenissen afleveren en ophalen wat er sinds is bijgekomen",
        description:
          "Een bekende sleutel wordt overgeslagen, zodat opnieuw versturen nooit een dubbeling geeft. Zonder de functie live.samen-registreren registreert tijdens de wedstrijd alleen het eerste toestel (W5).",
        params: wedstrijdParams,
        body: gebeurtenissenSync,
        response: { 200: gebeurtenissenAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { w } = await wedstrijdMetToegang(db, req, req.params.wedstrijdId, true);
        const { toestel, sinds } = req.body;
        const invoer = req.body.gebeurtenissen;
        if (invoer.length) {
          vereisWijzigbaar(w);
          if (w.status === "afgelast") throw veldFout("status", "ongeldig", "Deze wedstrijd is afgelast");
          const functies = req.teamverzoek!.functies;
          // W5 gaat over live registreren. Na afloop kan elk toestel het verloop invullen en corrigeren.
          const live =
            w.status !== "gespeeld" &&
            Date.now() < geplandEinde({ aanvang: iso(w.aanvang), periodes: w.periodes, minutenPerPeriode: w.minuten_per_periode });
          if (live && !functies.has("live.samen-registreren")) {
            const ander = await db.execute(sql`
              select 1 from gebeurtenis where wedstrijd_id = ${w.id}::uuid and toestel <> ${toestel} limit 1`);
            if (ander.rows.length) throw new ApiFout(409, "ander_toestel");
          }
          const bestaand = new Map(
            (
              await db.execute<{ id: string; wedstrijd_id: string }>(sql`
                select id, wedstrijd_id from gebeurtenis where id = any(${lijstParam(invoer.map((g) => g.id), "uuid")})`)
            ).rows.map((x) => [x.id, x.wedstrijd_id]),
          );
          const nieuw = invoer.filter((g) => !bestaand.has(g.id));
          await controleerInvoer(db, w, nieuw, functies);
          // Verwijzende gebeurtenissen na de gebeurtenis waar ze naar verwijzen.
          const volgorde = [...nieuw].sort((a, b) => Number(!!a.verwijstNaar) - Number(!!b.verwijstNaar));
          for (const g of volgorde) {
            await db.execute(sql`
              insert into gebeurtenis (id, club_id, wedstrijd_id, soort, gebeurtenissoort_id, periode, seconde, tijdstip, toestel,
                speler_id, tweede_speler_id, toelichting, verwijst_naar)
              values (${g.id}::uuid, huidige_club(), ${w.id}::uuid, ${g.soort}, ${g.gebeurtenissoortId ?? null}::uuid,
                ${g.periode ?? null}, ${g.seconde ?? null}, ${g.tijdstip}::timestamptz, ${toestel},
                ${g.spelerId ?? null}::uuid, ${g.tweedeSpelerId ?? null}::uuid, ${g.toelichting ?? null}, ${g.verwijstNaar ?? null}::uuid)
              on conflict (id) do nothing`);
          }
          if (nieuw.length) {
            await werkStatusBij(db, w);
            // TAB-ANA-03: correcties na afloop komen in het logboek; live registreren niet per gebeurtenis.
            if (w.status === "gespeeld") {
              await log(db, {
                actie: "gewijzigd",
                objecttype: "gebeurtenis",
                objectId: w.id,
                objectnaam: w.tegenstander,
                wijzigingen: [{ veld: "gebeurtenissen", oud: null, nieuw: nieuw.length }],
              });
            }
          }
        }
        return syncAntwoord(db, w, sinds);
      }),
  );

  /** Bezig zodra er iets is geregistreerd; gespeeld zodra de laatste periode is beëindigd. */
  async function werkStatusBij(db: Database, w: Wedstrijdrij) {
    const geldig = geldigeGebeurtenissen(await leesGebeurtenissen(db, [w.id])).geldig;
    const klaar = geldig.some((g) => g.soort === "periode_beeindigd" && g.periode === w.periodes);
    const status = klaar ? "gespeeld" : "bezig";
    if (status !== w.status) await db.execute(sql`update wedstrijd set status = ${status} where id = ${w.id}::uuid`);
  }

  /** Controles op nieuwe gebeurtenissen (de database controleert de rest). */
  async function controleerInvoer(db: Database, w: Wedstrijdrij, nieuw: GebeurtenisInvoer[], functies: Set<string>) {
    const metSpeler = GEBEURTENIS_MET_SPELER as readonly string[];
    for (const [i, g] of nieuw.entries()) {
      const veld = `gebeurtenissen.${i}`;
      if (metSpeler.includes(g.soort) && !g.spelerId) throw veldFout(`${veld}.spelerId`, "verplicht");
      if (g.soort === "wissel" && !g.tweedeSpelerId) throw veldFout(`${veld}.tweedeSpelerId`, "verplicht");
      if ((g.soort === "periode_begonnen" || g.soort === "periode_beeindigd") && (g.periode == null || g.seconde == null)) {
        throw veldFout(`${veld}.periode`, "verplicht");
      }
      if (g.periode != null && g.periode > w.periodes) throw veldFout(`${veld}.periode`, "te_groot");
      if (g.soort === "blessure" && g.toelichting) {
        throw veldFout(`${veld}.toelichting`, "ongeldig", "Bij een blessure leggen we geen omschrijving vast (W3)");
      }
      if ((g.soort === "ingetrokken" || g.soort === "niet_samenvoegen") !== !!g.verwijstNaar) {
        throw veldFout(`${veld}.verwijstNaar`, g.verwijstNaar ? "ongeldig" : "verplicht");
      }
      if ((g.soort === "eigen") !== !!g.gebeurtenissoortId) {
        throw veldFout(`${veld}.gebeurtenissoortId`, g.gebeurtenissoortId ? "ongeldig" : "verplicht");
      }
    }
    if (nieuw.some((g) => g.soort === "eigen")) {
      if (!functies.has("live.eigen-gebeurtenissen")) throw new ApiFout(403, "functie_niet_in_versie");
      const soorten = [...new Set(nieuw.flatMap((g) => (g.gebeurtenissoortId ? [g.gebeurtenissoortId] : [])))];
      const r = await db.execute<{ n: number }>(sql`
        select count(*)::int as n from gebeurtenissoort where id = any(${lijstParam(soorten, "uuid")}) and status = 'actief'`);
      if (r.rows[0]!.n !== soorten.length) throw veldFout("gebeurtenissen", "onbekend", "Deze soort bestaat niet (meer)");
    }
    await controleerSpelers(
      db,
      nieuw.flatMap((g) => [g.spelerId, g.tweedeSpelerId].filter((x): x is string => !!x)),
      "gebeurtenissen",
    );
    const verwijzingen = [...new Set(nieuw.flatMap((g) => (g.verwijstNaar ? [g.verwijstNaar] : [])))];
    const inBundel = new Set(nieuw.map((g) => g.id));
    const elders = verwijzingen.filter((v) => !inBundel.has(v));
    if (elders.length) {
      const r = await db.execute<{ n: number }>(sql`
        select count(*)::int as n from gebeurtenis where id = any(${lijstParam(elders, "uuid")}) and wedstrijd_id = ${w.id}::uuid`);
      if (r.rows[0]!.n !== elders.length) throw veldFout("gebeurtenissen", "onbekend", "Deze gebeurtenis bestaat niet in deze wedstrijd");
    }
  }

  // --- Verslag en speeltijd (TAB-ANA-02, TAB-WVB-05, TAB-ONT-01) ---------------------------------

  r.get(
    "/wedstrijden/:wedstrijdId/verslag",
    {
      config: team("wedstrijd.verslag"),
      schema: { tags, summary: "Wedstrijdverslag: stand, tijdlijn, opstelling en speeltijd (TAB-ANA-02)", params: wedstrijdParams, response: { 200: wedstrijdverslag } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { w } = await wedstrijdMetToegang(db, req, req.params.wedstrijdId);
        const alle = await leesGebeurtenissen(db, [w.id]);
        const { geldig, samengevoegd } = geldigeGebeurtenissen(alle);
        const selectie = await leesSelectie(db, w);
        const tijd = speeltijd(
          selectie.spelers.filter((s) => s.basis).map((s) => s.spelerId),
          geldig,
          w.periodes,
        );
        const stat = spelerstatistiek(geldig);
        const spelerIds = [
          ...new Set([
            ...selectie.spelers.map((s) => s.spelerId),
            ...geldig.flatMap((g) => [g.spelerId, g.tweedeSpelerId].filter((x): x is string => !!x)),
          ]),
        ];
        const namen = new Map(
          spelerIds.length
            ? (
                await db.execute<{ id: string; naam: string }>(sql`
                  select sp.id, ${spelernaam("sp")} as naam from speler sp where sp.id = any(${lijstParam(spelerIds, "uuid")})`)
              ).rows.map((x) => [x.id, x.naam])
            : [],
        );
        const soortnamen = new Map(
          (await db.execute<{ id: string; naam: string }>(sql`select id, naam from gebeurtenissoort`)).rows.map((x) => [x.id, x.naam]),
        );
        const persoon = (id: string | null) => (id ? { id, naam: namen.get(id) ?? "Verwijderde speler" } : null);
        const s = stand(geldig, w.periodes);
        const inSelectie = new Map(selectie.spelers.map((x) => [x.spelerId, x]));
        return {
          wedstrijd: naarAntwoord(w, alle),
          stand: s,
          tijdlijn: geldig.map((g) => ({
            id: g.id,
            soort: g.soort,
            soortnaam: g.gebeurtenissoortId ? (soortnamen.get(g.gebeurtenissoortId) ?? null) : null,
            periode: g.periode,
            seconde: g.seconde,
            speler: persoon(g.spelerId),
            tweedeSpeler: persoon(g.tweedeSpelerId),
            toelichting: g.toelichting ?? null,
            samengevoegd: [...samengevoegd].filter(([, naar]) => naar === g.id).map(([van]) => van),
          })),
          spelers: spelerIds
            .filter((id) => inSelectie.has(id) || tijd.seconden.has(id))
            .map((id) => {
              const sel = inSelectie.get(id);
              const st = stat.get(id);
              return {
                spelerId: id,
                naam: namen.get(id) ?? "Verwijderde speler",
                basis: sel?.basis ?? false,
                vak: sel?.vak ?? null,
                rugnummer: sel?.rugnummer ?? null,
                seconden: tijd.seconden.get(id) ?? 0,
                doelpunten: st?.doelpunten ?? 0,
                assists: st?.assists ?? 0,
                eigenDoelpunten: st?.eigenDoelpunten ?? 0,
                geleKaarten: st?.geleKaarten ?? 0,
                rodeKaarten: st?.rodeKaarten ?? 0,
              };
            }),
        };
      }),
  );

  r.get(
    "/teams/:teamId/speeltijd",
    {
      config: team("seizoen.speeltijd"),
      schema: { tags, summary: "Speeltijd, basisplaatsen en statistieken per speler over het seizoen (TAB-WVB-05)", params: teamParams, response: { 200: seizoenSpeeltijd } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await db.execute<{ seizoen_id: string }>(sql`select seizoen_id from team where id = ${req.params.teamId}::uuid`);
        if (!t.rows[0]) throw nietGevonden();
        await teamToegang(db, req, req.params.teamId);
        const seizoen = await kiesSeizoen(db, t.rows[0].seizoen_id);
        const wedstrijden = await leesWedstrijden(db, sql`w.team_id = ${req.params.teamId}::uuid and w.status = 'gespeeld'`);
        const ids = wedstrijden.map((w) => w.id);
        const alle = await leesGebeurtenissen(db, ids);
        const sel = ids.length
          ? (
              await db.execute<{ wedstrijd_id: string; speler_id: string; basis: boolean }>(sql`
                select wedstrijd_id, speler_id, basis from wedstrijdspeler where wedstrijd_id = any(${lijstParam(ids, "uuid")})`)
            ).rows
          : [];
        type Totaal = {
          inSelectie: number;
          basisplaatsen: number;
          seconden: number;
          doelpunten: number;
          assists: number;
          geleKaarten: number;
          rodeKaarten: number;
          aanwezigTrainingen: number;
          vastgelegdTrainingen: number;
        };
        const totaal = new Map<string, Totaal>();
        let metOpstelling = 0;
        let duur = 0;
        const van = (id: string) => {
          let x = totaal.get(id);
          if (!x) {
            x = { inSelectie: 0, basisplaatsen: 0, seconden: 0, doelpunten: 0, assists: 0, geleKaarten: 0, rodeKaarten: 0, aanwezigTrainingen: 0, vastgelegdTrainingen: 0 };
            totaal.set(id, x);
          }
          return x;
        };
        for (const w of wedstrijden) {
          const s = sel.filter((x) => x.wedstrijd_id === w.id);
          for (const x of s) {
            van(x.speler_id).inSelectie++;
            if (x.basis) van(x.speler_id).basisplaatsen++;
          }
          const geldig = geldigeGebeurtenissen(alle.filter((g) => g.wedstrijdId === w.id)).geldig;
          const basis = s.filter((x) => x.basis).map((x) => x.speler_id);
          for (const [id, sec] of speeltijd(basis, geldig, w.periodes).seconden) van(id).seconden += sec;
          if (basis.length) {
            metOpstelling++;
            duur += speelduur(geldig, w.periodes);
          }
          for (const [id, st] of spelerstatistiek(geldig)) {
            const x = van(id);
            x.doelpunten += st.doelpunten;
            x.assists += st.assists;
            x.geleKaarten += st.geleKaarten;
            x.rodeKaarten += st.rodeKaarten;
          }
        }
        // Ook de spelers van het team die nog niet hebben gespeeld (eerlijke verdeling, TAB-WVB-05).
        const leden = await db.execute<{ speler_id: string; type: "vast" | "invaller"; rugnummer: number | null }>(sql`
          select tl.speler_id, tl.type, tl.rugnummer from teamlidmaatschap tl join speler sp on sp.club_id = tl.club_id and sp.id = tl.speler_id
          where tl.team_id = ${req.params.teamId}::uuid and tl.beeindigd_op is null and sp.status = 'actief'`);
        for (const l of leden.rows) van(l.speler_id);
        const lid = new Map(leden.rows.map((l) => [l.speler_id, l]));
        // Aanwezigheid bij gehouden trainingen (tot en met vandaag, niet afgelast).
        const gehouden = sql`tr.team_id = ${req.params.teamId}::uuid and tr.status = 'gepland' and tr.datum <= current_date`;
        const trainingen = await db.execute<{ n: number }>(sql`select count(*)::int as n from training tr where ${gehouden}`);
        const aanwezig = await db.execute<{ speler_id: string; n: number; vastgelegd: number }>(sql`
          select a.speler_id, count(*) filter (where a.status = 'aanwezig')::int as n, count(*)::int as vastgelegd from aanwezigheid a join training tr on tr.club_id = a.club_id and tr.id = a.training_id
          where ${gehouden} group by a.speler_id`);
        for (const a of aanwezig.rows) {
          const x = van(a.speler_id);
          x.aanwezigTrainingen = a.n;
          x.vastgelegdTrainingen = a.vastgelegd;
        }
        const spelerIds = [...totaal.keys()];
        const namen = new Map(
          spelerIds.length
            ? (
                await db.execute<{ id: string; naam: string }>(sql`
                  select sp.id, ${spelernaam("sp")} as naam from speler sp where sp.id = any(${lijstParam(spelerIds, "uuid")})`)
              ).rows.map((x) => [x.id, x.naam])
            : [],
        );
        return {
          seizoen: seizoenKort(seizoen),
          wedstrijden: wedstrijden.length,
          metOpstelling,
          speelduur: duur,
          trainingen: trainingen.rows[0]!.n,
          spelers: spelerIds
            .map((id) => ({ spelerId: id, naam: namen.get(id) ?? "Verwijderde speler", type: lid.get(id)?.type ?? null, rugnummer: lid.get(id)?.rugnummer ?? null, ...totaal.get(id)! }))
            .sort((a, b) => a.seconden - b.seconden || a.naam.localeCompare(b.naam, "nl")),
        };
      }),
  );

  // --- Eigen soorten gebeurtenis (BE-EVT-06) -----------------------------------------------------

  const soortTags = ["Gebeurtenissoorten"];
  const leesSoorten = async (db: Database, filter = sql`true`, voorWijzigen = false) =>
    (
      await db.execute<{ id: string; naam: string; status: "actief" | "gearchiveerd"; versie: string }>(sql`
        select id, naam, status, ${versieVan(sql`gewijzigd_op`)} as versie from gebeurtenissoort
        where ${filter} order by status, lower(naam) ${voorWijzigen ? sql`for update` : sql``}`)
    ).rows;

  r.get(
    "/gebeurtenissoorten",
    {
      config: { actie: "context" },
      schema: { tags: soortTags, summary: "Eigen soorten gebeurtenis van de club (snelknoppen, TEL-LIVE-07)", params: clubParams, response: { 200: lijst(gebeurtenissoortAntwoord) } },
    },
    async (req) => inClub(pool, req, async (db) => ({ items: await leesSoorten(db) })),
  );

  r.post(
    "/gebeurtenissoorten",
    {
      config: { actie: "gebeurtenissoort.beheren" },
      schema: { tags: soortTags, summary: "Eigen soort toevoegen", params: clubParams, body: gebeurtenissoortAanmaken, response: { 201: gebeurtenissoortAntwoord } },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const n = await db.execute<{ id: string }>(sql`
          insert into gebeurtenissoort (club_id, naam) values (huidige_club(), ${req.body.naam}) returning id`);
        const id = n.rows[0]!.id;
        await log(db, { actie: "aangemaakt", objecttype: "gebeurtenissoort", objectId: id, objectnaam: req.body.naam });
        reply.code(201);
        return (await leesSoorten(db, sql`id = ${id}::uuid`))[0]!;
      }),
  );

  r.patch(
    "/gebeurtenissoorten/:soortId",
    {
      config: { actie: "gebeurtenissoort.beheren" },
      schema: { tags: soortTags, summary: "Eigen soort hernoemen, archiveren of herstellen", params: soortParams, body: gebeurtenissoortWijzigen, response: { 200: gebeurtenissoortAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const [s] = await leesSoorten(db, sql`id = ${req.params.soortId}::uuid`, true);
        if (!s) throw nietGevonden();
        controleerVersie(s, req.body.versie, s);
        const wijzigingen = verschillen({ naam: s.naam, status: s.status }, { naam: req.body.naam, status: req.body.status });
        if (wijzigingen.length) {
          await db.execute(sql`
            update gebeurtenissoort set naam = ${req.body.naam ?? s.naam}, status = ${req.body.status ?? s.status}
            where id = ${s.id}::uuid`);
          await log(db, { actie: "gewijzigd", objecttype: "gebeurtenissoort", objectId: s.id, objectnaam: req.body.naam ?? s.naam, wijzigingen });
        }
        return (await leesSoorten(db, sql`id = ${s.id}::uuid`))[0]!;
      }),
  );
}
