/**
 * Het seizoen van één speler voor de coach-app (fase 2, C14, TAB-ONT-01): per wedstrijd de speeltijd, de plek
 * en de cijfers, en per training de aanwezigheid. Ook uit andere teams van hetzelfde seizoen, maar alleen als
 * de gebruiker daar de speeltijd mag zien (W2). Een reden of toelichting gaat nooit mee (W3).
 */
import { geldigeGebeurtenissen, speelduur, spelerseizoen, spelerstatistiek, speeltijd, type Aanwezigheid } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { inClub, teamMetToegang, teamToegang } from "../beheer.js";
import { nietGevonden } from "../fout.js";
import { spelernaam } from "../privacy.js";
import { kiesSeizoen, seizoenKort } from "../seizoen.js";
import { leesSpelerskaarten } from "../spelerskaart.js";
import { lijstParam } from "../sqlhulp.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "../teamnaam.js";
import { clubParams } from "./params.js";
import { leesGebeurtenissen, leesWedstrijden } from "./wedstrijden.js";

export async function spelerseizoenroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  app.withTypeProvider<ZodTypeProvider>().get(
    "/teams/:teamId/spelers/:spelerId/seizoen",
    {
      config: { actie: "team", teamactie: "seizoen.speeltijd" },
      schema: {
        tags: ["Wedstrijden"],
        summary: "Het seizoen van één speler, per wedstrijd en training (TAB-ONT-01)",
        params: clubParams.extend({ teamId: z.uuid(), spelerId: z.uuid() }),
        response: { 200: spelerseizoen },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { teamId, spelerId } = req.params;
        const t = await db.execute<{ seizoen_id: string }>(sql`select seizoen_id from team where id = ${teamId}::uuid`);
        if (!t.rows[0]) throw nietGevonden();
        await teamToegang(db, req, teamId);
        const seizoenId = t.rows[0].seizoen_id;

        // De teams van dit seizoen waar de speler in zit, in zat of voor meedeed, en die de gebruiker mag zien.
        const teams = await db.execute<Teamnaamrij & { id: string; type: "vast" | "invaller" | null; rugnummer: number | null }>(sql`
          select t.id, ${teamnaamKolommen}, tl.type, tl.rugnummer from team t
          left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
          left join teamlidmaatschap tl on tl.club_id = t.club_id and tl.team_id = t.id and tl.speler_id = ${spelerId}::uuid and tl.beeindigd_op is null
          where t.seizoen_id = ${seizoenId}::uuid and ${teamMetToegang(req)} and (
            exists (select 1 from teamlidmaatschap o where o.team_id = t.id and o.speler_id = ${spelerId}::uuid)
            or exists (select 1 from wedstrijdspeler ws join wedstrijd w on w.club_id = ws.club_id and w.id = ws.wedstrijd_id
              where w.team_id = t.id and ws.speler_id = ${spelerId}::uuid)
            or exists (select 1 from aanwezigheid a join training tr on tr.club_id = a.club_id and tr.id = a.training_id
              where tr.team_id = t.id and a.speler_id = ${spelerId}::uuid))
          order by (t.id = ${teamId}::uuid) desc, tl.type desc nulls last, t.categorie, t.leeftijdsklasse, t.volgnummer`);
        if (teams.rows[0]?.id !== teamId) throw nietGevonden();
        const teamIds = lijstParam(teams.rows.map((x) => x.id), "uuid");

        const sp = await db.execute<{ naam: string; onbeschikbaar: "geblesseerd" | "geschorst" | "afwezig" | null }>(sql`
          select ${spelernaam("sp")} as naam,
            (select b.soort from beschikbaarheid b where b.speler_id = sp.id
              and (now() at time zone 'Europe/Amsterdam')::date between b.van and coalesce(b.tot, 'infinity'::date)
              order by b.van desc limit 1) as onbeschikbaar
          from speler sp where sp.id = ${spelerId}::uuid`);
        if (!sp.rows[0]) throw nietGevonden();

        const wedstrijden = await leesWedstrijden(
          db,
          sql`w.team_id = any(${teamIds}) and w.status = 'gespeeld' and (
            exists (select 1 from wedstrijdspeler ws where ws.wedstrijd_id = w.id and ws.speler_id = ${spelerId}::uuid)
            or exists (select 1 from gebeurtenis g where g.wedstrijd_id = w.id and ${spelerId}::uuid in (g.speler_id, g.tweede_speler_id)))`,
        );
        const ids = wedstrijden.map((w) => w.id);
        const gebeurtenissen = await leesGebeurtenissen(db, ids);
        const selectie = ids.length
          ? (
              await db.execute<{ wedstrijd_id: string; speler_id: string; basis: boolean; vak: number | null }>(sql`
                select wedstrijd_id, speler_id, basis, vak from wedstrijdspeler where wedstrijd_id = any(${lijstParam(ids, "uuid")})`)
            ).rows
          : [];
        const trainingen = await db.execute<{ id: string; team_id: string; datum: string; status: Aanwezigheid }>(sql`
          select tr.id, tr.team_id, tr.datum::text as datum, a.status
          from aanwezigheid a join training tr on tr.club_id = a.club_id and tr.id = a.training_id
          where a.speler_id = ${spelerId}::uuid and tr.team_id = any(${teamIds}) and tr.status = 'gepland' and tr.datum <= current_date
          order by tr.datum, tr.begintijd`);
        const kaart = await leesSpelerskaarten(db, opslag, [spelerId]);
        return {
          spelerId,
          naam: sp.rows[0].naam,
          ...kaart(spelerId),
          onbeschikbaar: sp.rows[0].onbeschikbaar,
          seizoen: seizoenKort(await kiesSeizoen(db, seizoenId)),
          teams: teams.rows.map((x) => ({ id: x.id, naam: naamVan(x), type: x.type, rugnummer: x.rugnummer })),
          wedstrijden: wedstrijden.flatMap((w) => {
            const opgesteld = selectie.filter((x) => x.wedstrijd_id === w.id);
            const eigen = opgesteld.find((x) => x.speler_id === spelerId);
            const basis = opgesteld.filter((x) => x.basis).map((x) => x.speler_id);
            const geldig = geldigeGebeurtenissen(gebeurtenissen.filter((g) => g.wedstrijdId === w.id)).geldig;
            const seconden = speeltijd(basis, geldig, w.periodes).seconden.get(spelerId);
            const st = spelerstatistiek(geldig).get(spelerId);
            // Alleen genoemd in een ingetrokken gebeurtenis: dan deed de speler niet mee.
            if (!eigen && seconden === undefined && !st) return [];
            return {
              wedstrijdId: w.id,
              teamId: w.team_id,
              aanvang: new Date(w.aanvang).toISOString(),
              tegenstander: w.tegenstander,
              opstelling: basis.length > 0,
              basis: eigen?.basis ?? false,
              vak: eigen?.vak ?? null,
              formatie: w.formatie,
              spelvorm: w.spelvorm,
              seconden: seconden ?? 0,
              speelduur: speelduur(geldig, w.periodes),
              doelpunten: st?.doelpunten ?? 0,
              assists: st?.assists ?? 0,
              geleKaarten: st?.geleKaarten ?? 0,
              rodeKaarten: st?.rodeKaarten ?? 0,
            };
          }),
          trainingen: trainingen.rows.map((x) => ({ trainingId: x.id, teamId: x.team_id, datum: x.datum, status: x.status })),
        };
      }),
  );
}
