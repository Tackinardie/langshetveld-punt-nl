/**
 * Clubcontext (besluit A8g): de club staat in het pad, /v1/clubs/{clubId}/…. Bij elk verzoek
 * controleert de API dat het account daar een actief staflid heeft en zet de context voor de
 * database (alsClub). Zonder toegang antwoordt de API hetzelfde als bij een onbekende club (S35).
 */
import type { FastifyInstance, FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { staflidBijClub } from "./beveiliging.js";
import type { AuthOmgeving } from "./omgeving.js";

export type Clubverzoek = { clubId: string; staflidId: string; accountId: string; clubrol: string };

declare module "fastify" {
  interface FastifyRequest {
    /** Gezet voor routes onder /v1/clubs/:clubId; geef door aan alsClub. */
    club?: Clubverzoek;
  }
}

const params = z.object({ clubId: z.string().uuid() });

/**
 * Registreert de routes van een club onder /v1/clubs/:clubId. Stap 3 voegt hier de onderdelen toe
 * (Spelers, Teams, Seizoenen, ...); de rechten per rol en bereik komen daar bovenop.
 */
export function registreerClubroutes(
  app: FastifyInstance,
  omg: AuthOmgeving,
  routes: FastifyPluginAsync = async () => {},
): void {
  void app.register(
    async (club) => {
      club.addHook("preHandler", app.vereisSessie());
      club.addHook("preHandler", async (req, reply) => {
        if (reply.sent) return;
        const p = params.safeParse(req.params);
        const staflid = p.success ? await staflidBijClub(omg, req.sessie!.accountId, p.data.clubId) : null;
        if (!p.success || !staflid) return reply.code(404).send({ fout: "niet_gevonden" });
        req.club = { clubId: p.data.clubId, accountId: req.sessie!.accountId, ...staflid };
      });

      /** De context zelf: om in de front-end te controleren of er toegang is. */
      club.get("/context", async (req) => req.club);

      await club.register(routes);
    },
    { prefix: "/v1/clubs/:clubId" },
  );
}
