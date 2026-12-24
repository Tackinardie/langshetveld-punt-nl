/**
 * Het teamdashboard van de coach-app (fase 2, C16, TAB-ANA-01): resultaten, doelpunten per helft of kwart en de
 * opkomst per training. Alles berekend met de regels uit packages/shared, niets opgeslagen.
 */
import { geldigeGebeurtenissen, seizoensresultaat, stand, teamdashboard } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { inClub, teamToegang } from "../beheer.js";
import { nietGevonden } from "../fout.js";
import { kiesSeizoen, seizoenKort } from "../seizoen.js";
import { clubParams } from "./params.js";
import { leesGebeurtenissen, leesWedstrijden } from "./wedstrijden.js";

export async function teamdashboardroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool } = omg;
  app.withTypeProvider<ZodTypeProvider>().get(
    "/teams/:teamId/dashboard",
    {
      config: { actie: "team", teamactie: "team.dashboard" },
      schema: {
        tags: ["Teams"],
        summary: "Teamdashboard: resultaten en opkomst over het seizoen (TAB-ANA-01)",
        params: clubParams.extend({ teamId: z.uuid() }),
        response: { 200: teamdashboard },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { teamId } = req.params;
        const t = await db.execute<{ seizoen_id: string }>(sql`select seizoen_id from team where id = ${teamId}::uuid`);
        if (!t.rows[0]) throw nietGevonden();
        await teamToegang(db, req, teamId);
        const wedstrijden = await leesWedstrijden(db, sql`w.team_id = ${teamId}::uuid and w.status = 'gespeeld'`);
        const gebeurtenissen = await leesGebeurtenissen(db, wedstrijden.map((w) => w.id));
        // Zonder gebeurtenissen is er geen uitslag, net als in het programma.
        const standen = wedstrijden.flatMap((w) => {
          const eigen = gebeurtenissen.filter((g) => g.wedstrijdId === w.id);
          return eigen.length ? [stand(geldigeGebeurtenissen(eigen).geldig, w.periodes)] : [];
        });
        // Alleen vooraf ingevulde afmeldingen telt nog niet als ingevuld (stap A5).
        const trainingen = req.teamverzoek!.functies.has("seizoen.speeltijd")
          ? (
              await db.execute<{ id: string; datum: string; aanwezig: number; vastgelegd: number }>(sql`
                select tr.id, tr.datum::text as datum, count(*) filter (where a.status = 'aanwezig')::int as aanwezig, count(*)::int as vastgelegd
                from training tr join aanwezigheid a on a.club_id = tr.club_id and a.training_id = tr.id
                where tr.team_id = ${teamId}::uuid and tr.status = 'gepland' and tr.datum <= current_date
                group by tr.id having count(*) filter (where a.status = 'aanwezig') > 0
                order by tr.datum, tr.begintijd`)
            ).rows.map((x) => ({ trainingId: x.id, datum: x.datum, aanwezig: x.aanwezig, vastgelegd: x.vastgelegd }))
          : null;
        return { seizoen: seizoenKort(await kiesSeizoen(db, t.rows[0].seizoen_id)), ...seizoensresultaat(standen), trainingen };
      }),
  );
}
