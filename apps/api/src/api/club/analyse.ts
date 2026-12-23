/**
 * Analyse (S28): de filters, Bezetting en Doorstroom, doorklikken naar spelers en exporteren.
 *
 * Wie hoort bij een groep (lichting, categorie, team) in een seizoen, op een peildatum:
 * - een speler die op de peildatum lid is: aangemaakt op of vóór de peildatum en niet vertrokken;
 * - en met een vaste selectie in een team van de groep, of zonder vaste selectie en met een leeftijd
 *   die in de groep valt (dezelfde regel als B8, maar invallers tellen alleen bij hun eigen team).
 * De peildatum is vandaag, of de einddatum als het seizoen al voorbij is.
 */
import {
  LEEFTIJDSKLASSE_MAX,
  analyseExport,
  analyseFilterkeuzes,
  analyseFilters,
  analyseQuery,
  analyseSpelersAntwoord,
  analyseSpelersQuery,
  bezettingAntwoord,
  categorieSleutel,
  categorienaam,
  doorstroomAntwoord,
  leeftijdscategorie,
  leesCategorieSleutel,
  lichtingomschrijving,
  type AnalyseQuery,
  type BezettingAntwoord,
  type CategorieFilter,
  type DoorstroomAntwoord,
  type DoorstroomKolom,
  type Teamcategorie,
} from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type pg from "pg";
import { z } from "zod";
import type { Database } from "../../db/verbinding.js";
import { inClub, type Beheercontext } from "../beheer.js";
import { ApiFout, nietGevonden } from "../fout.js";
import { log } from "../logboek.js";
import { spelernaam } from "../privacy.js";
import { kiesSeizoen, seizoenKort, type Seizoen } from "../seizoen.js";
import { lijstParam } from "../sqlhulp.js";
import { naamVan, type Teamnaamrij } from "../teamnaam.js";
import { analyseCsv, analysePdf } from "../analyserapport.js";
import { clubParams } from "./params.js";
import { leesTeams, overzichtVan } from "./teamdetail.js";

type B = Pick<Beheercontext, "heleClub">;

type Lichtingkeuze = { id: string; naam: string; omschrijving: string; categorieen: Categorierij[] };
type Categorierij = { categorie: Teamcategorie; leeftijdsklasse: number | null; veteranencategorie_id: string | null; veteranencategorie_naam: string | null };

/** De gekozen groep: lichtingen (leeg = hele club), categorie en team. */
export type Groep = {
  lichtingIds: string[] | null;
  lichting: Lichtingkeuze | null;
  categorie: CategorieFilter | null;
  categorieNaam: string | null;
  teamId: string | null;
  teamNaam: string | null;
  /** Leeftijdsklassen van JO en MO in de gekozen lichtingen of categorie, voor de rijen per geboortejaar. */
  jeugdklassen: number[];
};

type Peil = {
  id: string;
  naam: string;
  start: string;
  peil: string;
  /** Het vorige seizoen in Doorstroom: ook wie tijdens of per eind van dat seizoen is vertrokken, hoort erbij. */
  metVertrekkers?: boolean;
};

/** Vandaag in Nederland, als datum. */
export const vandaag = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());
const peilVan = (s: Seizoen): Peil => {
  const v = vandaag();
  return { id: s.id, naam: s.naam, start: s.startdatum, peil: s.einddatum < v ? s.einddatum : v };
};
const eindjaar = (s: { naam: string }) => Number(s.naam.slice(5, 9));

// --- Groepen in SQL --------------------------------------------------------------------------------

/** Voorwaarde op een team (alias) binnen de groep. */
function teamInGroep(g: Groep, alias: string): SQL {
  const t = sql.raw(alias);
  const delen: SQL[] = [sql`true`];
  if (g.lichtingIds) {
    delen.push(sql`exists (select 1 from lichting_categorie lc where lc.lichting_id = any(${lijstParam(g.lichtingIds, "uuid")})
      and lc.categorie = ${t}.categorie and lc.leeftijdsklasse is not distinct from ${t}.leeftijdsklasse
      and lc.veteranencategorie_id is not distinct from ${t}.veteranencategorie_id)`);
  }
  if (g.categorie) {
    delen.push(sql`(${t}.categorie = ${g.categorie.categorie} and ${t}.leeftijdsklasse is not distinct from ${g.categorie.leeftijdsklasse}::smallint
      and ${t}.veteranencategorie_id is not distinct from ${g.categorie.veteranencategorieId}::uuid)`);
  }
  if (g.teamId) delen.push(sql`${t}.id = ${g.teamId}::uuid`);
  return sql.join(delen, sql` and `);
}

/** Voorwaarde op de leeftijd (en bij volwassenen het geslacht) van een speler zonder vaste selectie. */
function leeftijdInGroep(g: Groep, p: SQL, s: Peil): SQL {
  if (g.teamId) return sql`false`;
  const lk = sql`(${eindjaar(s)}::int - ${p}.geboortejaar)`;
  const heren = sql`(${lk} > ${LEEFTIJDSKLASSE_MAX} and ${p}.geslacht is distinct from 'meisje_vrouw')`;
  const vrouwen = sql`(${lk} > ${LEEFTIJDSKLASSE_MAX} and ${p}.geslacht is distinct from 'jongen_man')`;
  const delen: SQL[] = [sql`true`];
  if (g.lichtingIds) {
    delen.push(sql`exists (select 1 from lichting_categorie lc where lc.lichting_id = any(${lijstParam(g.lichtingIds, "uuid")}) and (
      (lc.categorie in ('JO', 'MO') and lc.leeftijdsklasse = ${lk})
      or (lc.categorie = 'heren' and ${heren}) or (lc.categorie = 'vrouwen' and ${vrouwen})))`);
  }
  const c = g.categorie;
  if (c) {
    if (c.categorie === "JO" || c.categorie === "MO") delen.push(sql`${lk} = ${c.leeftijdsklasse}::int`);
    else if (c.categorie === "heren") delen.push(heren);
    else if (c.categorie === "vrouwen") delen.push(vrouwen);
    else delen.push(sql`false`);
  }
  return sql.join(delen, sql` and `);
}

/**
 * Loopt een teamlidmaatschap (x) op de peildatum? Bij vertrek eindigt het op de dag van vastleggen, niet op
 * de vertrekdatum; voor het vorige seizoen in Doorstroom telt het team waaruit een speler vertrok daarom mee.
 */
const loopt = (p: SQL, s: Peil) => sql`(x.beeindigd_op is null or x.beeindigd_op > ${s.peil}::date
  ${s.metVertrekkers ? sql`or (x.einde_reden = 'vertrokken' and ${p}.vertrekdatum is not null)` : sql``})`;

const vastOpPeil = (p: SQL, s: Peil, extra: SQL = sql`true`) => sql`exists (
  select 1 from teamlidmaatschap x join team t on t.club_id = x.club_id and t.id = x.team_id
  where x.speler_id = ${p}.id and x.seizoen_id = ${s.id}::uuid and x.type = 'vast'
    and ${loopt(p, s)} and ${extra})`;

/**
 * Lid op de peildatum: aangemaakt op of vóór de peildatum, en niet vertrokken. In een seizoen dat nog moet
 * beginnen telt een al vastgelegd vertrek vóór de start mee. Met vertrekkers: lid op enig moment in het seizoen.
 */
const lidOp = (p: SQL, s: Peil) => sql`((${p}.aangemaakt_op at time zone 'Europe/Amsterdam')::date <= ${s.peil}::date
  and (${p}.vertrekdatum is null or ${p}.vertrekdatum > ${s.metVertrekkers ? sql`${s.start}::date` : sql`greatest(${s.peil}::date, ${s.start}::date)`}))`;

/** Vast in een team van de groep (na lidmaatschap op de peildatum). */
const vastInGroep = (g: Groep, p: SQL, s: Peil) => vastOpPeil(p, s, teamInGroep(g, "t"));
/** Zonder vaste selectie, met een leeftijd in de groep. */
const zonderTeamInGroep = (g: Groep, p: SQL, s: Peil) => sql`(not ${vastOpPeil(p, s)} and ${leeftijdInGroep(g, p, s)})`;
const inGroep = (g: Groep, p: SQL, s: Peil) => sql`(${lidOp(p, s)} and (${vastInGroep(g, p, s)} or ${zonderTeamInGroep(g, p, s)}))`;

/** De naam van het vaste team op de peildatum, als json voor naamVan. */
const vastTeam = (p: SQL, s: Peil) => sql`(
  select json_build_object('categorie', t.categorie, 'leeftijdsklasse', t.leeftijdsklasse, 'volgnummer', t.volgnummer,
    'veteranencategorie_naam', v.naam)
  from teamlidmaatschap x join team t on t.club_id = x.club_id and t.id = x.team_id
  left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
  where x.speler_id = ${p}.id and x.seizoen_id = ${s.id}::uuid and x.type = 'vast'
    and ${loopt(p, s)}
  order by x.begonnen_op desc limit 1)`;

// --- De groep uit de filters -------------------------------------------------------------------------

export async function leesLichtingkeuzes(db: Database, filter: SQL): Promise<Lichtingkeuze[]> {
  const l = await db.execute<{ id: string; naam: string }>(sql`select l.id, l.naam from lichting l where ${filter} order by l.naam`);
  if (l.rows.length === 0) return [];
  const c = await db.execute<Categorierij & { lichting_id: string }>(sql`
    select lc.lichting_id, lc.categorie, lc.leeftijdsklasse, lc.veteranencategorie_id, v.naam as veteranencategorie_naam
    from lichting_categorie lc left join veteranencategorie v on v.club_id = lc.club_id and v.id = lc.veteranencategorie_id
    where lc.lichting_id = any(${lijstParam(l.rows.map((x) => x.id), "uuid")})
    order by lc.leeftijdsklasse, lc.categorie, v.naam`);
  return l.rows.map((x) => {
    const categorieen = c.rows.filter((r) => r.lichting_id === x.id);
    return {
      ...x,
      categorieen,
      omschrijving: lichtingomschrijving(categorieen.map((r) => ({ ...r, veteranencategorieNaam: r.veteranencategorie_naam }))),
    };
  });
}

/** De lichtingen die de gebruiker mag kiezen: alle (hele club) of de eigen actieve lichtingen. */
export const eigenLichtingen = (b: B) =>
  b.heleClub
    ? sql`true`
    : sql`l.status = 'actief' and exists (select 1 from staflid_lichting sl where sl.lichting_id = l.id and sl.staflid_id = huidig_staflid())`;

export async function groepVan(db: Database, b: B, seizoen: Seizoen, q: Omit<AnalyseQuery, "seizoen">): Promise<Groep> {
  let lichting: Lichtingkeuze | null = null;
  let lichtingIds: string[] | null = null;
  if (q.lichting) {
    lichting = (await leesLichtingkeuzes(db, sql`l.id = ${q.lichting}::uuid and ${eigenLichtingen(b)}`))[0] ?? null;
    if (!lichting) throw nietGevonden();
    lichtingIds = [lichting.id];
  } else if (!b.heleClub) {
    const eigen = await leesLichtingkeuzes(db, eigenLichtingen(b));
    if (eigen.length === 0) throw new ApiFout(409, "geen_bereik");
    lichtingIds = eigen.map((l) => l.id);
    if (eigen.length === 1) lichting = eigen[0]!;
  }
  const categorie = q.categorie ? leesCategorieSleutel(q.categorie) : null;
  let categorieNaam: string | null = null;
  if (categorie) {
    const v = categorie.veteranencategorieId
      ? await db.execute<{ naam: string }>(sql`select naam from veteranencategorie where id = ${categorie.veteranencategorieId}::uuid`)
      : null;
    if (v && !v.rows[0]) throw nietGevonden();
    categorieNaam = categorienaam({ ...categorie, veteranencategorieNaam: v?.rows[0]?.naam ?? null });
  }
  const g: Groep = { lichtingIds, lichting, categorie, categorieNaam, teamId: null, teamNaam: null, jeugdklassen: [] };
  if (q.team) {
    const t = await db.execute<Teamnaamrij>(sql`
      select t.categorie, t.leeftijdsklasse, t.volgnummer, v.naam as veteranencategorie_naam
      from team t left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
      where t.id = ${q.team}::uuid and t.seizoen_id = ${seizoen.id}::uuid and ${teamInGroep(g, "t")}`);
    if (!t.rows[0]) throw nietGevonden();
    g.teamId = q.team;
    g.teamNaam = naamVan(t.rows[0]);
  }
  if (g.teamId) g.jeugdklassen = [];
  else if (categorie) g.jeugdklassen = categorie.leeftijdsklasse ? [categorie.leeftijdsklasse] : [];
  else if (lichtingIds) {
    const alle = lichting ? [lichting] : await leesLichtingkeuzes(db, sql`l.id = any(${lijstParam(lichtingIds, "uuid")})`);
    g.jeugdklassen = alle.flatMap((l) => l.categorieen.flatMap((c) => (c.leeftijdsklasse ? [c.leeftijdsklasse] : [])));
  }
  return g;
}

/** Geboortejaren van de rijen: van de spelers en van de jeugdklassen, zonder gaten. */
function jarenVan(g: Groep, s: { naam: string }, spelerjaren: number[]): number[] {
  const alle = [...spelerjaren, ...g.jeugdklassen.map((lk) => eindjaar(s) - lk)];
  if (alle.length === 0) return [];
  const van = Math.min(...alle);
  const tot = Math.max(...alle);
  return Array.from({ length: tot - van + 1 }, (_, i) => van + i);
}

function filterkop(seizoen: Seizoen, g: Groep) {
  return {
    seizoen: seizoenKort(seizoen),
    lichting: g.lichting ? { id: g.lichting.id, naam: g.lichting.naam, omschrijving: g.lichting.omschrijving } : null,
    categorie: g.categorie ? { id: categorieSleutel(g.categorie), naam: g.categorieNaam! } : null,
    team: g.teamId ? { id: g.teamId, naam: g.teamNaam! } : null,
  };
}

// --- Bezetting ---------------------------------------------------------------------------------------

export async function bezetting(db: Database, b: B, seizoen: Seizoen, g: Groep): Promise<BezettingAntwoord> {
  const s = peilVan(seizoen);
  const teams = await overzichtVan(db, await leesTeams(db, b, sql`t.seizoen_id = ${seizoen.id}::uuid and t.status = 'actief' and ${teamInGroep(g, "t")}`));
  const sp = sql.raw("sp");
  const r = await db.execute<{ geboortejaar: number; geslacht: string | null; vast: boolean; n: number }>(sql`
    select sp.geboortejaar, sp.geslacht, ${vastInGroep(g, sp, s)} as vast, count(*)::int as n
    from speler sp where ${inGroep(g, sp, s)}
    group by 1, 2, 3`);
  const som = (f: (x: (typeof r.rows)[number]) => boolean) => r.rows.filter(f).reduce((a, x) => a + x.n, 0);
  const zonderCoach = teams.filter((t) => t.coaches.length === 0);
  return {
    ...filterkop(seizoen, g),
    kerncijfers: {
      teams: teams.length,
      spelers: som(() => true),
      spelersVast: som((x) => x.vast),
      spelersZonderTeam: som((x) => !x.vast),
      teamsZonderCoach: zonderCoach.length,
      teamsZonderCoachNamen: zonderCoach.map((t) => t.naam),
    },
    teams: teams.map((t) => ({
      id: t.id,
      naam: t.naam,
      spelvorm: t.spelvorm,
      vast: t.aantalVast,
      invallers: t.aantalInvallers,
      verschil: t.aantalVast - t.spelvorm,
      coach: t.coaches.length > 0,
      overigeStaf: t.overigeStaf,
    })),
    leeftijdsopbouw: jarenVan(g, seizoen, r.rows.map((x) => x.geboortejaar)).map((jaar) => {
      const jongens = som((x) => x.geboortejaar === jaar && x.geslacht === "jongen_man");
      const meisjes = som((x) => x.geboortejaar === jaar && x.geslacht === "meisje_vrouw");
      const totaal = som((x) => x.geboortejaar === jaar);
      return { geboortejaar: jaar, leeftijdscategorie: leeftijdscategorie(jaar, seizoen.naam), jongens, meisjes, onbekend: totaal - jongens - meisjes, totaal };
    }),
  };
}

// --- Doorstroom --------------------------------------------------------------------------------------

type Stroomrij = {
  id: string;
  geboortejaar: number;
  naam: string;
  status: string;
  lid_p: boolean;
  in_p: boolean;
  in_s: boolean;
  team_p: Teamnaamrij | null;
  team_s: Teamnaamrij | null;
};

async function vorigSeizoenVan(db: Database, s: Seizoen): Promise<Seizoen | null> {
  const start = Number(s.naam.slice(0, 4));
  const r = await db.execute<{ id: string }>(sql`select id from seizoen where naam = ${`${start - 1}-${start}`}`);
  return r.rows[0] ? kiesSeizoen(db, r.rows[0].id) : null;
}

async function stroom(db: Database, g: Groep, seizoen: Seizoen, vorig: Seizoen, extra: SQL = sql`true`): Promise<Stroomrij[]> {
  const s = peilVan(seizoen);
  const p = { ...peilVan(vorig), metVertrekkers: true };
  const sp = sql.raw("sp");
  const r = await db.execute<Stroomrij>(sql`
    select * from (
      select sp.id, sp.geboortejaar, ${spelernaam("sp")} as naam, sp.status,
        ${lidOp(sp, p)} as lid_p, ${inGroep(g, sp, p)} as in_p, ${inGroep(g, sp, s)} as in_s,
        ${vastTeam(sp, p)} as team_p, ${vastTeam(sp, s)} as team_s
      from speler sp where ${extra}) x
    where x.in_p or x.in_s
    order by x.naam, x.id`);
  return r.rows;
}

/** In welke kolommen van Doorstroom een speler telt. */
function kolommenVan(x: Stroomrij & { lid_s: boolean }): Set<DoorstroomKolom> {
  const k = new Set<DoorstroomKolom>();
  if (x.in_p) k.add("vorig_seizoen");
  if (x.in_s) k.add("dit_seizoen");
  if (x.in_p && x.in_s) k.add("behouden");
  if (!x.in_p && x.in_s) k.add("nieuw");
  // Vertrokken: in de groep vorig seizoen, nu geen lid meer. Naar andere lichting: nog lid, buiten de groep.
  if (x.in_p && !x.in_s) k.add(x.lid_s ? "naar_andere_lichting" : "vertrokken");
  return k;
}

const tel = (rijen: (Stroomrij & { lid_s: boolean })[]) => {
  const vorigSeizoen = rijen.filter((x) => x.in_p).length;
  const behouden = rijen.filter((x) => x.in_p && x.in_s).length;
  const nieuwe = rijen.filter((x) => !x.in_p && x.in_s);
  const vertrokken = rijen.filter((x) => x.in_p && !x.in_s && !x.lid_s).length;
  const naarAndereLichting = rijen.filter((x) => x.in_p && !x.in_s && x.lid_s).length;
  const noemer = vorigSeizoen - naarAndereLichting;
  return {
    vorigSeizoen,
    behouden,
    nieuw: nieuwe.length,
    vanAndereLichting: nieuwe.filter((x) => x.lid_p).length,
    vertrokken,
    naarAndereLichting,
    ditSeizoen: rijen.filter((x) => x.in_s).length,
    percentageBehouden: noemer > 0 ? Math.round((behouden / noemer) * 100) : null,
  };
};

/** Lid in dit seizoen, los van de groep: nodig om vertrokken van naar andere lichting te onderscheiden. */
async function metLidS(db: Database, seizoen: Seizoen, rijen: Stroomrij[]) {
  if (rijen.length === 0) return [];
  const s = peilVan(seizoen);
  const r = await db.execute<{ id: string; lid_s: boolean }>(sql`
    select sp.id, ${lidOp(sql.raw("sp"), s)} as lid_s from speler sp where sp.id = any(${lijstParam(rijen.map((x) => x.id), "uuid")})`);
  const lid = new Map(r.rows.map((x) => [x.id, x.lid_s]));
  return rijen.map((x) => ({ ...x, lid_s: lid.get(x.id) ?? false }));
}

export async function doorstroom(db: Database, seizoen: Seizoen, g: Groep): Promise<DoorstroomAntwoord> {
  const zonderTeam = { ...g, teamId: null, teamNaam: null };
  const vorig = await vorigSeizoenVan(db, seizoen);
  const kop = filterkop(seizoen, zonderTeam);
  if (!vorig) {
    return { ...kop, vorigSeizoen: null, rijen: [], totaal: tel([]) };
  }
  const rijen = await metLidS(db, seizoen, await stroom(db, zonderTeam, seizoen, vorig));
  return {
    ...kop,
    vorigSeizoen: seizoenKort(vorig),
    rijen: jarenVan(zonderTeam, seizoen, rijen.map((x) => x.geboortejaar)).map((jaar) => ({
      geboortejaar: jaar,
      leeftijdscategorie: leeftijdscategorie(jaar, seizoen.naam),
      ...tel(rijen.filter((x) => x.geboortejaar === jaar)),
    })),
    totaal: tel(rijen),
  };
}

// --- Routes ------------------------------------------------------------------------------------------

const opgeslagen = async (db: Database) => {
  const r = await db.execute<{ filters: z.infer<typeof analyseFilters> }>(sql`
    select filters from analysefilter where staflid_id = huidig_staflid()`);
  const f = analyseFilters.safeParse(r.rows[0]?.filters);
  return f.success ? f.data : { seizoen: null, lichting: null, categorie: null, team: null };
};

export async function analyseroutes(app: FastifyInstance, pool: pg.Pool) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["Analyse"];
  const config = { actie: "analyse.inzien" } as const;

  r.get(
    "/analyse/filters",
    {
      config,
      schema: {
        tags,
        summary: "Keuzes voor de filterbalk en de onthouden filters (S28)",
        params: clubParams,
        querystring: analyseQuery.pick({ seizoen: true, lichting: true }),
        response: { 200: analyseFilterkeuzes },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const lichtingen = await leesLichtingkeuzes(db, eigenLichtingen(b));
        const seizoenen = await db.execute<{ id: string }>(sql`select id from seizoen order by startdatum desc`);
        const onthouden = await opgeslagen(db);
        const geenBereik = !b.heleClub && lichtingen.length === 0;
        let categorieen: { id: string; naam: string }[] = [];
        let teams: { id: string; naam: string; categorie: string }[] = [];
        if (seizoenen.rows.length > 0 && !geenBereik) {
          const seizoen = await kiesSeizoen(db, req.query.seizoen);
          const g = await groepVan(db, b, seizoen, { lichting: req.query.lichting });
          const rijen = await leesTeams(db, b, sql`t.seizoen_id = ${seizoen.id}::uuid and t.status = 'actief' and ${teamInGroep(g, "t")}`);
          const cats = new Map<string, string>();
          const lichtingcats = g.lichting ? [g.lichting] : g.lichtingIds ? lichtingen.filter((l) => g.lichtingIds!.includes(l.id)) : [];
          for (const c of [
            ...lichtingcats.flatMap((l) => l.categorieen),
            ...rijen.map((t) => ({ ...t, veteranencategorie_id: t.veteranencategorie_id })),
          ]) {
            const f = { categorie: c.categorie, leeftijdsklasse: c.leeftijdsklasse, veteranencategorieId: c.veteranencategorie_id };
            cats.set(categorieSleutel(f), categorienaam({ ...f, veteranencategorieNaam: c.veteranencategorie_naam }));
          }
          categorieen = [...cats].map(([id, naam]) => ({ id, naam }));
          teams = rijen.map((t) => ({
            id: t.id,
            naam: naamVan(t),
            categorie: categorieSleutel({ categorie: t.categorie, leeftijdsklasse: t.leeftijdsklasse, veteranencategorieId: t.veteranencategorie_id }),
          }));
        }
        return {
          lichtingen: lichtingen.map(({ id, naam, omschrijving }) => ({ id, naam, omschrijving })),
          heleClub: b.heleClub,
          geenBereik,
          seizoenen: await Promise.all(seizoenen.rows.map(async (s) => seizoenKort(await kiesSeizoen(db, s.id)))),
          categorieen,
          teams,
          onthouden,
        };
      }),
  );

  r.put(
    "/analyse/filters",
    {
      config,
      schema: { tags, summary: "De gekozen filters onthouden (S28)", params: clubParams, body: analyseFilters, response: { 200: analyseFilters } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        await db.execute(sql`
          insert into analysefilter (club_id, staflid_id, filters) values (huidige_club(), huidig_staflid(), ${JSON.stringify(req.body)}::jsonb)
          on conflict (club_id, staflid_id) do update set filters = excluded.filters`);
        return req.body;
      }),
  );

  r.get(
    "/analyse/bezetting",
    {
      config,
      schema: { tags, summary: "Bezetting: kerncijfers, teams en leeftijdsopbouw (S28)", params: clubParams, querystring: analyseQuery, response: { 200: bezettingAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        return bezetting(db, req.beheer!, seizoen, await groepVan(db, req.beheer!, seizoen, req.query));
      }),
  );

  r.get(
    "/analyse/doorstroom",
    {
      config,
      schema: {
        tags,
        summary: "Doorstroom per geboortejaar ten opzichte van het vorige seizoen (S28); het teamfilter telt hier niet",
        params: clubParams,
        querystring: analyseQuery,
        response: { 200: doorstroomAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        return doorstroom(db, seizoen, await groepVan(db, req.beheer!, seizoen, req.query));
      }),
  );

  r.get(
    "/analyse/spelers",
    {
      config,
      schema: {
        tags,
        summary: "De spelers achter een staaf van de leeftijdsopbouw of een getal in Doorstroom (S28)",
        params: clubParams,
        querystring: analyseSpelersQuery,
        response: { 200: analyseSpelersAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        const g = await groepVan(db, req.beheer!, seizoen, req.query);
        const jaar = sql`sp.geboortejaar = ${req.query.geboortejaar}::int`;
        const kolom = req.query.doorstroom;
        if (!kolom) {
          const s = peilVan(seizoen);
          const sp = sql.raw("sp");
          const rijen = await db.execute<{ id: string; naam: string; geboortejaar: number; status: string; team: Teamnaamrij | null }>(sql`
            select sp.id, ${spelernaam("sp")} as naam, sp.geboortejaar, sp.status, ${vastTeam(sp, s)} as team
            from speler sp where ${jaar} and ${inGroep(g, sp, s)} order by 2, sp.id`);
          return { items: rijen.rows.map((x) => ({ ...x, team: x.team ? naamVan(x.team) : null })) };
        }
        const vorig = await vorigSeizoenVan(db, seizoen);
        if (!vorig) return { items: [] };
        const zonderTeam = { ...g, teamId: null, teamNaam: null };
        const rijen = await metLidS(db, seizoen, await stroom(db, zonderTeam, seizoen, vorig, jaar));
        return {
          items: rijen
            .filter((x) => kolommenVan(x).has(kolom))
            .map((x) => {
              const t = kolom === "nieuw" || kolom === "behouden" || kolom === "dit_seizoen" ? x.team_s : x.team_p;
              return { id: x.id, naam: x.naam, geboortejaar: x.geboortejaar, status: x.status, team: t ? naamVan(t) : null };
            }),
        };
      }),
  );

  r.post(
    "/analyse/export",
    {
      config,
      schema: {
        tags,
        summary: "Het actieve tabblad als PDF-rapport of CSV, binnen het bereik (S28)",
        params: clubParams,
        body: analyseExport,
        response: { 200: z.union([z.string(), z.instanceof(Buffer)]) },
      },
    },
    async (req, reply) => {
      const { tabblad, formaat, ...q } = req.body;
      const uit = await inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db, q.seizoen);
        const g = await groepVan(db, b, seizoen, q);
        const club = (await db.execute<{ naam: string }>(sql`select naam from club where id = huidige_club()`)).rows[0]!.naam;
        const gegevens = tabblad === "bezetting" ? { tabblad, ...(await bezetting(db, b, seizoen, g)) } : { tabblad, ...(await doorstroom(db, seizoen, g)) };
        await log(db, {
          actie: "geexporteerd",
          objecttype: "club",
          objectId: b.clubId,
          objectnaam: `Analyse ${tabblad}`,
          wijzigingen: [{ veld: "formaat", oud: null, nieuw: formaat }],
        });
        return formaat === "csv" ? analyseCsv(gegevens) : await analysePdf(club, gegevens);
      });
      const naam = `analyse-${tabblad}.${formaat}`;
      void reply
        .header("content-type", formaat === "csv" ? "text/csv; charset=utf-8" : "application/pdf")
        .header("content-disposition", `attachment; filename="${naam}"`);
      return uit;
    },
  );
}

