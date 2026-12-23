/**
 * De spelers van een team voor de coach-app (fase 2, C01 en C13). Rechten per teamrol (W2). Alleen de
 * soort onbeschikbaarheid gaat mee, nooit een toelichting (W3).
 */
import { teamspelersAntwoord } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { inClub, teamToegang } from "../beheer.js";
import { nietGevonden } from "../fout.js";
import { spelernaam } from "../privacy.js";
import { leesSpelerskaarten } from "../spelerskaart.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "../teamnaam.js";
import { clubParams } from "./params.js";

export async function teamspelerroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  app.withTypeProvider<ZodTypeProvider>().get(
    "/teams/:teamId/spelers",
    {
      config: { actie: "team", teamactie: "team.spelers" },
      schema: {
        tags: ["Teams"],
        summary: "Spelers van een team met hun beschikbaarheid vandaag, voor de coach-app",
        params: clubParams.extend({ teamId: z.uuid() }),
        response: { 200: teamspelersAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const t = await db.execute<Teamnaamrij & { id: string }>(sql`
          select t.id, ${teamnaamKolommen} from team t
          left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
          where t.id = ${req.params.teamId}::uuid`);
        if (!t.rows[0]) throw nietGevonden();
        await teamToegang(db, req, req.params.teamId);
        const r = await db.execute<{
          speler_id: string;
          naam: string;
          type: "vast" | "invaller";
          rugnummer: number | null;
          onbeschikbaar: "geblesseerd" | "geschorst" | "afwezig" | null;
        }>(sql`
          select tl.speler_id, ${spelernaam("sp")} as naam, tl.type, tl.rugnummer,
            (select b.soort from beschikbaarheid b where b.speler_id = sp.id
              and (now() at time zone 'Europe/Amsterdam')::date between b.van and coalesce(b.tot, 'infinity'::date)
              order by b.van desc limit 1) as onbeschikbaar
          from teamlidmaatschap tl join speler sp on sp.club_id = tl.club_id and sp.id = tl.speler_id
          where tl.team_id = ${req.params.teamId}::uuid and tl.beeindigd_op is null and sp.status = 'actief'
          order by tl.type desc, tl.rugnummer nulls last, naam`);
        const kaart = await leesSpelerskaarten(db, opslag, r.rows.map((x) => x.speler_id));
        return {
          team: { id: t.rows[0].id, naam: naamVan(t.rows[0]) },
          spelers: r.rows.map((x) => ({ spelerId: x.speler_id, naam: x.naam, type: x.type, rugnummer: x.rugnummer, onbeschikbaar: x.onbeschikbaar, ...kaart(x.speler_id) })),
        };
      }),
  );
}
