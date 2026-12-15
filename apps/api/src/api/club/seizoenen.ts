/** Seizoenen voor de seizoenkiezer (2.3, B3d). Beheren (S09, S10) volgt in de pull request Seizoenen. */
import { lijst, seizoenKort } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type pg from "pg";
import { inClub } from "../beheer.js";
import { clubParams } from "./params.js";

export async function seizoenroutes(app: FastifyInstance, pool: pg.Pool) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/seizoenen",
    {
      config: { actie: "seizoen.inzien" },
      schema: { tags: ["Seizoenen"], summary: "Seizoenen van de club, nieuwste eerst", params: clubParams, response: { 200: lijst(seizoenKort) } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const r = await db.execute<{ id: string; naam: string; startdatum: string; einddatum: string; status: "in_voorbereiding" | "actief" | "afgesloten" }>(
          sql`select id, naam, startdatum::text, einddatum::text, status from seizoen order by startdatum desc`,
        );
        return { items: r.rows };
      }),
  );
}
