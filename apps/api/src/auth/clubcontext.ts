/**
 * Clubcontext (besluit A8g): de club staat in het pad, /v1/clubs/{clubId}/…. Bij elk verzoek
 * controleert de API dat het account daar een actief staflid heeft en zet de context voor de
 * database (alsClub). Zonder toegang antwoordt de API hetzelfde als bij een onbekende club (S35).
 *
 * Daarna toetst de rechtencontrole (src/api/beheer.ts, besluit B2) de actie van de route.
 */
import { clubcontextAntwoord, rechtenVoor, type Beheerrol } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { controleerBeheer, inClub, laadFuncties } from "../api/beheer.js";
import { ApiFout } from "../api/fout.js";
import { bewaarIdempotentie, controleerIdempotentie } from "../api/idempotentie.js";
import { actiefSeizoen, seizoenKort } from "../api/seizoen.js";
import { staflidBijClub } from "./beveiliging.js";
import type { AuthOmgeving } from "./omgeving.js";

export type Clubverzoek = { clubId: string; staflidId: string; accountId: string; clubrol: string };

declare module "fastify" {
  interface FastifyRequest {
    /** Gezet voor routes onder /v1/clubs/:clubId; geef door aan alsClub. */
    club?: Clubverzoek;
  }
}

const params = z.object({ clubId: z.uuid() });

/**
 * Registreert de routes van een club onder /v1/clubs/:clubId: eerst de sessie, dan het staflid in
 * de club, dan de actie van de route (rol, versie en bereik), dan de sleutel tegen dubbele invoer.
 */
export function registreerClubroutes(
  app: FastifyInstance,
  omg: AuthOmgeving,
  routes: FastifyPluginAsync = async () => {},
): void {
  void app.register(
    async (club) => {
      club.addHook("preValidation", app.vereisSessie());
      club.addHook("preValidation", async (req, reply) => {
        if (reply.sent) return;
        const p = params.safeParse(req.params);
        const staflid = p.success ? await staflidBijClub(omg, req.sessie!.accountId, p.data.clubId) : null;
        if (!p.success || !staflid) throw new ApiFout(404, "niet_gevonden");
        req.club = { clubId: p.data.clubId, accountId: req.sessie!.accountId, ...staflid };
      });
      club.addHook("preValidation", async (req, reply) => {
        if (reply.sent) return;
        await controleerBeheer(omg.pool, req, reply);
      });
      club.addHook("preHandler", async (req, reply) => {
        if (reply.sent) return;
        await controleerIdempotentie(omg.pool, req, reply);
      });
      club.addHook("onSend", async (req, reply, payload) => bewaarIdempotentie(omg.pool, req, reply, payload));

      /** De context: club, actief seizoen, functies in de versie en de rechten van deze gebruiker (API-08). */
      club.withTypeProvider<ZodTypeProvider>().get(
        "/context",
        {
          config: { actie: "context" },
          schema: {
            tags: ["Club"],
            summary: "Clubcontext met functies en rechten",
            params,
            response: { 200: clubcontextAntwoord },
          },
        },
        async (req) =>
          inClub(omg.pool, req, async (db) => {
            const c = req.club!;
            const r = await db.execute<{
              naam: string;
              korte_naam: string | null;
              logo: string | null;
              kleur_1: string | null;
              kleur_2: string | null;
              kleur_3: string | null;
            }>(sql`select naam, korte_naam, logo, kleur_1, kleur_2, kleur_3 from club where id = huidige_club()`);
            const k = r.rows[0]!;
            const functies = await laadFuncties(db);
            const seizoen = await actiefSeizoen(db);
            const beheerrol = c.clubrol === "clubbeheerder" || c.clubrol === "technisch_coordinator";
            return {
              clubId: c.clubId,
              staflidId: c.staflidId,
              clubrol: c.clubrol as "geen" | Beheerrol,
              club: {
                naam: k.naam,
                korteNaam: k.korte_naam,
                // Het logo komt via een tijdelijke link (B6); die volgt met de bestandsmodule.
                logo: null,
                kleur1: k.kleur_1,
                kleur2: k.kleur_2,
                kleur3: k.kleur_3,
              },
              actiefSeizoen: seizoen ? seizoenKort(seizoen) : null,
              functies: [...functies].sort(),
              rechten: beheerrol ? rechtenVoor(c.clubrol as Beheerrol, functies) : {},
            };
          }),
      );

      await club.register(routes);
    },
    { prefix: "/v1/clubs/:clubId" },
  );
}
