/**
 * Seizoenen (S09) en Nieuw seizoen voorbereiden (S10), flow 6.4.
 *
 * Per club is er hoogstens één seizoen actief en één in voorbereiding, en seizoenen overlappen niet.
 * Activeren sluit het actieve seizoen af (alleen-lezen) en verstuurt de geplande uitnodigingen.
 * Een afgesloten seizoen kan alleen via support worden heropend.
 */
import {
  activerenGevolgen,
  conceptAntwoord,
  conceptWijzigen,
  seizoenActiveren,
  seizoenActiverenAntwoord,
  seizoenenAntwoord,
  seizoenOverzicht,
  seizoenWijzigen,
  type SeizoenKort,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import type { Database } from "../../db/verbinding.js";
import { inClub } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { ruimUitgenodigdeStafledenOp, verstuurGeplandeUitnodigingen } from "../uitnodigingen.js";
import { controleerVersie, versieVan } from "../versie.js";
import { kiesSeizoen } from "../seizoen.js";
import { planSeizoen } from "../trainingreeks.js";
import { kernVan } from "./overzicht.js";
import { clubParams } from "./params.js";
import { bereken, controleerKeuzes, leesConcept, maakSeizoenAan, vereisActiefSeizoen, type Opgeslagen } from "./seizoenconcept.js";

const tags = ["Seizoenen"];
const beheren = { actie: "seizoen.beheren" } as const;
const seizoenParams = clubParams.extend({ seizoenId: z.uuid() });

type Rij = SeizoenKort & { versie: string };

export async function leesSeizoenen(db: Database, filter = sql`true`, voorWijzigen = false): Promise<Rij[]> {
  const r = await db.execute<Rij>(sql`
    select id, naam, startdatum::text, einddatum::text, status, ${versieVan(sql`gewijzigd_op`)} as versie
    from seizoen where ${filter} order by startdatum desc ${voorWijzigen ? sql`for update` : sql``}`);
  return r.rows;
}

async function eenSeizoen(db: Database, id: string, voorWijzigen = false): Promise<Rij> {
  const [s] = await leesSeizoenen(db, sql`id = ${id}::uuid`, voorWijzigen);
  if (!s) throw nietGevonden();
  return s;
}

/** Aantallen per seizoen: actieve teams, spelers met een lopend lidmaatschap en staf met een lopende rol. */
async function aantallen(db: Database, seizoenId?: string) {
  const r = await db.execute<{ seizoen_id: string; teams: number; spelers: number; staf: number }>(sql`
    select s.id as seizoen_id,
      (select count(*)::int from team t where t.seizoen_id = s.id and t.status = 'actief') as teams,
      (select count(distinct m.speler_id)::int from teamlidmaatschap m join speler sp on sp.id = m.speler_id
        where m.seizoen_id = s.id and m.beeindigd_op is null and sp.status = 'actief') as spelers,
      (select count(distinct r.staflid_id)::int from stafrol r join team t on t.id = r.team_id
        where t.seizoen_id = s.id and t.status = 'actief' and r.beeindigd_op is null) as staf
    from seizoen s ${seizoenId ? sql`where s.id = ${seizoenId}::uuid` : sql``}`);
  return new Map(r.rows.map((x) => [x.seizoen_id, { teams: x.teams, spelers: x.spelers, staf: x.staf }]));
}

const kort = ({ versie: _, ...s }: Rij): SeizoenKort => s;

async function overzicht(db: Database, s: Rij, metAantallen: boolean) {
  return { ...s, aantallen: metAantallen ? ((await aantallen(db, s.id)).get(s.id) ?? null) : null };
}

async function conceptOpvragen(db: Database) {
  const c = await leesConcept(db);
  if (!c) throw new ApiFout(404, "niet_gevonden", { melding: "Er is geen seizoen in voorbereiding in de wizard" });
  return (await bereken(db, c.gegevens, c.stap, c.versie)).antwoord;
}

export async function seizoenroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const pool = omg.pool;

  // --- S09 ---------------------------------------------------------------------------------------

  r.get(
    "/seizoenen",
    {
      config: { actie: "seizoen.inzien" },
      schema: { tags, summary: "Seizoenen van de club, nieuwste eerst (S09, seizoenkiezer)", params: clubParams, response: { 200: seizoenenAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const heleClub = req.beheer!.heleClub;
        const items = await leesSeizoenen(db);
        const tellingen = heleClub ? await aantallen(db) : new Map();
        const c = req.beheer!.rol === "clubbeheerder" ? await leesConcept(db) : null;
        return {
          items: items.map((s) => ({ ...s, aantallen: heleClub ? (tellingen.get(s.id) ?? null) : null })),
          concept: c ? { stap: c.stap, bijgewerktOp: c.bijgewerktOp } : null,
        };
      }),
  );

  r.patch(
    "/seizoenen/:seizoenId",
    {
      config: beheren,
      schema: { tags, summary: "Einddatum wijzigen (S09; alleen In voorbereiding en Actief)", params: seizoenParams, body: seizoenWijzigen, response: { 200: seizoenOverzicht } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const s = await eenSeizoen(db, req.params.seizoenId, true);
        controleerVersie(s, req.body.versie, await overzicht(db, s, true));
        if (s.status === "afgesloten") throw new ApiFout(409, "seizoen_afgesloten");
        const einddatum = req.body.einddatum;
        if (einddatum === s.einddatum) return overzicht(db, s, true);
        if (einddatum <= s.startdatum) throw veldFout("einddatum", "ongeldig", "De einddatum ligt na de startdatum");
        const o = await db.execute<{ naam: string }>(sql`
          select naam from seizoen where id <> ${s.id}::uuid
            and daterange(startdatum, einddatum, '[]') && daterange(${s.startdatum}::date, ${einddatum}::date, '[]')`);
        if (o.rows[0]) throw veldFout("einddatum", "overlap", `Deze periode overlapt met seizoen ${o.rows[0].naam}`);
        await db.execute(sql`update seizoen set einddatum = ${einddatum}::date where id = ${s.id}::uuid`);
        await log(db, {
          actie: "gewijzigd",
          objecttype: "seizoen",
          objectId: s.id,
          objectnaam: s.naam,
          wijzigingen: [{ veld: "einddatum", oud: s.einddatum, nieuw: einddatum }],
        });
        return overzicht(db, await eenSeizoen(db, s.id), true);
      }),
  );

  r.get(
    "/seizoenen/:seizoenId/activeren",
    {
      config: beheren,
      schema: { tags, summary: "Gevolgen van activeren, voor het bevestigingsvenster (S09)", params: seizoenParams, response: { 200: activerenGevolgen } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const s = await eenSeizoen(db, req.params.seizoenId);
        if (s.status !== "in_voorbereiding") throw new ApiFout(409, "niet_in_voorbereiding", { melding: "Alleen een seizoen in voorbereiding kan worden geactiveerd" });
        const [vorig] = await leesSeizoenen(db, sql`status = 'actief'`);
        const u = await db.execute<{ n: number; dagen: number }>(sql`
          select (select count(*)::int from uitnodiging where seizoen_id = ${s.id}::uuid and status = 'gepland') as n,
            (${s.startdatum}::date - current_date)::int as dagen`);
        return {
          seizoen: kort(s),
          vorig: vorig ? kort(vorig) : null,
          aantallen: (await aantallen(db, s.id)).get(s.id)!,
          uitnodigingen: u.rows[0]!.n,
          dagenTotStart: u.rows[0]!.dagen,
          signalen: (await kernVan(db, req.beheer!, await kiesSeizoen(db, s.id))).signalen,
        };
      }),
  );

  r.post(
    "/seizoenen/:seizoenId/activeren",
    {
      config: beheren,
      schema: { tags, summary: "Seizoen activeren (S09); het actieve seizoen wordt afgesloten", params: seizoenParams, body: seizoenActiveren, response: { 200: seizoenActiverenAntwoord } },
    },
    async (req) => {
      const antwoord = await inClub(pool, req, async (db) => {
        const s = await eenSeizoen(db, req.params.seizoenId, true);
        if (s.status !== "in_voorbereiding") throw new ApiFout(409, "niet_in_voorbereiding", { melding: "Alleen een seizoen in voorbereiding kan worden geactiveerd" });
        const d = await db.execute<{ dagen: number }>(sql`select (${s.startdatum}::date - current_date)::int as dagen`);
        const dagen = d.rows[0]!.dagen;
        if (dagen > 0 && !req.body.voorStartdatumBevestigd) {
          throw new ApiFout(422, "voor_startdatum", {
            melding: `De startdatum is ${s.startdatum}, over ${dagen} ${dagen === 1 ? "dag" : "dagen"}`,
            startdatum: s.startdatum,
            dagenTotStart: dagen,
          });
        }
        const [vorig] = await leesSeizoenen(db, sql`status = 'actief'`, true);
        if (vorig) {
          await db.execute(sql`update seizoen set status = 'afgesloten' where id = ${vorig.id}::uuid`);
          await log(db, {
            actie: "gewijzigd",
            objecttype: "seizoen",
            objectId: vorig.id,
            objectnaam: vorig.naam,
            wijzigingen: [{ veld: "status", oud: "actief", nieuw: "afgesloten" }],
          });
        }
        await db.execute(sql`update seizoen set status = 'actief' where id = ${s.id}::uuid`);
        // W6: de trainingen van het nieuwe seizoen uit de vaste trainingen van de teams.
        await planSeizoen(db, s.id);
        await log(db, {
          actie: "gewijzigd",
          objecttype: "seizoen",
          objectId: s.id,
          objectnaam: s.naam,
          wijzigingen: [{ veld: "status", oud: "in_voorbereiding", nieuw: "actief" }],
        });
        const verstuurd = await verstuurGeplandeUitnodigingen(db, { appUrl: omg.appUrl, clubId: req.beheer!.clubId, seizoenId: s.id });
        return {
          seizoen: kort(await eenSeizoen(db, s.id)),
          vorig: vorig ? kort(await eenSeizoen(db, vorig.id)) : null,
          uitnodigingenVerstuurd: verstuurd,
        };
      });
      if (antwoord.uitnodigingenVerstuurd > 0) omg.naMail?.();
      return antwoord;
    },
  );

  r.delete(
    "/seizoenen/:seizoenId",
    {
      config: beheren,
      schema: { tags, summary: "Seizoen in voorbereiding verwijderen, met teams, indeling en geplande uitnodigingen (S09)", params: seizoenParams },
    },
    async (req, reply) => {
      await inClub(pool, req, async (db) => {
        const s = await eenSeizoen(db, req.params.seizoenId, true);
        if (s.status !== "in_voorbereiding") throw new ApiFout(409, "niet_in_voorbereiding", { melding: "Alleen een seizoen in voorbereiding kan worden verwijderd" });
        // D2: stafleden die alleen voor dit seizoen zijn uitgenodigd, gaan mee weg.
        const uitgenodigd = await db.execute<{ staflidId: string; accountId: string }>(sql`
          select u.staflid_id as "staflidId", s.account_id as "accountId"
          from uitnodiging u join staflid s on s.id = u.staflid_id
          where u.seizoen_id = ${s.id}::uuid and u.status = 'gepland' and u.soort = 'activatie'`);
        await db.execute(sql`delete from seizoen where id = ${s.id}::uuid`);
        await ruimUitgenodigdeStafledenOp(db, uitgenodigd.rows);
        await log(db, { actie: "verwijderd", objecttype: "seizoen", objectId: s.id, objectnaam: s.naam });
      });
      void reply.code(204);
      return null;
    },
  );

  // --- S10 ---------------------------------------------------------------------------------------

  r.post(
    "/seizoenen/concept",
    {
      config: beheren,
      schema: { tags, summary: "Nieuw seizoen voorbereiden: de wizard starten (S10)", params: clubParams, response: { 201: conceptAntwoord } },
    },
    async (req, reply) => {
      const antwoord = await inClub(pool, req, async (db) => {
        await vereisActiefSeizoen(db);
        const v = await db.execute(sql`select 1 from seizoen where status = 'in_voorbereiding'`);
        if (v.rows.length) {
          throw new ApiFout(409, "seizoen_in_voorbereiding", { melding: "Er is al een seizoen in voorbereiding; werk dat bij met de seizoenkiezer" });
        }
        const n = await db.execute(sql`
          insert into seizoen_concept (club_id) values (huidige_club()) on conflict do nothing returning club_id`);
        if (!n.rows.length) throw new ApiFout(409, "concept_bestaat", { melding: "De wizard is al gestart; ga verder met voorbereiden" });
        return conceptOpvragen(db);
      });
      void reply.code(201);
      return antwoord;
    },
  );

  r.get(
    "/seizoenen/concept",
    { config: beheren, schema: { tags, summary: "De wizard met keuzes en voorstellen per stap (S10)", params: clubParams, response: { 200: conceptAntwoord } } },
    async (req) => inClub(pool, req, conceptOpvragen),
  );

  r.patch(
    "/seizoenen/concept",
    {
      config: beheren,
      schema: { tags, summary: "Een stap van de wizard bewaren (S10)", params: clubParams, body: conceptWijzigen, response: { 200: conceptAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const c = await leesConcept(db, true);
        if (!c) throw nietGevonden();
        controleerVersie(c, req.body.versie, (await bereken(db, c.gegevens, c.stap, c.versie)).antwoord);
        const { versie: _, stap, ...delen } = req.body;
        const gegevens: Opgeslagen = { ...c.gegevens, ...Object.fromEntries(Object.entries(delen).filter(([, w]) => w !== undefined)) };
        await controleerKeuzes(db, gegevens);
        await db.execute(sql`
          update seizoen_concept set stap = ${stap ?? c.stap}, gegevens = ${JSON.stringify(gegevens)}::jsonb
          where club_id = huidige_club()`);
        return conceptOpvragen(db);
      }),
  );

  r.delete(
    "/seizoenen/concept",
    { config: beheren, schema: { tags, summary: "De wizard stoppen zonder seizoen aan te maken (S10)", params: clubParams } },
    async (req, reply) => {
      await inClub(pool, req, async (db) => {
        const n = await db.execute(sql`delete from seizoen_concept where club_id = huidige_club() returning club_id`);
        if (!n.rows.length) throw nietGevonden();
      });
      void reply.code(204);
      return null;
    },
  );

  r.post(
    "/seizoenen/concept/aanmaken",
    {
      config: beheren,
      schema: { tags, summary: "Seizoen aanmaken met status In voorbereiding (S10 stap 05)", params: clubParams, response: { 201: seizoenOverzicht } },
    },
    async (req, reply) => {
      const antwoord = await inClub(pool, req, async (db) => {
        const c = await leesConcept(db, true);
        if (!c) throw nietGevonden();
        const id = await maakSeizoenAan(db, await bereken(db, c.gegevens, c.stap, c.versie));
        return overzicht(db, await eenSeizoen(db, id), true);
      });
      void reply.code(201);
      return antwoord;
    },
  );
}
