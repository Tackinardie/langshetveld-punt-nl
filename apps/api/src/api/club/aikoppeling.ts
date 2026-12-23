/** Club › MCP-koppeling (S36): aanzetten, de clubsleutel, de instellingen, uitzetten en voorstellen beoordelen (S37). */
import { aiKoppeling, aiKoppelingWijzigen, aiSleutelGemaakt, aiSleutelMaken, aiVoorstel, uuid } from "@langshetveld/shared";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { controleerTweestapcode } from "../../auth/beveiliging.js";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { controleerSleutelMaken, leesKoppeling, maakClubsleutel, wijzigKoppeling, zetKoppelingUit } from "../aikoppeling.js";
import { inClub } from "../beheer.js";
import { keurGoed, leesVoorstel, wijsAf } from "../../mcp/voorstellen.js";
import { ApiFout } from "../fout.js";
import { clubParams } from "./params.js";

export async function aikoppelingroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, aiKoppeling: ai } = omg;
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["MCP-koppeling"];
  const config = { actie: "aikoppeling.beheren" } as const;

  r.get(
    "/ai-koppeling",
    { config, schema: { tags, summary: "Stand van de MCP-koppeling, zonder de sleutel (S36)", params: clubParams, response: { 200: aiKoppeling } } },
    async (req) => inClub(pool, req, (db) => leesKoppeling(db, ai, req.params.clubId)),
  );

  r.post(
    "/ai-koppeling/sleutel",
    {
      config: { ...config, geheimAntwoord: true },
      schema: {
        tags,
        summary: "Clubsleutel maken of vervangen, met een tweestapscode; zet de koppeling zo nodig aan (S36). De sleutel staat alleen in dit antwoord",
        params: clubParams,
        body: aiSleutelMaken,
        response: { 201: aiSleutelGemaakt },
      },
    },
    async (req, reply) => {
      const { code, ...keuze } = req.body;
      const { clubId } = req.params;
      // Eerst alles wat zonder code te controleren is: een code werkt maar één keer.
      await inClub(pool, req, (db) => controleerSleutelMaken(db, ai, clubId, keuze.akkoord));
      const c = await controleerTweestapcode(omg, { accountId: req.beheer!.accountId, code, ip: req.ip || null });
      if (c.soort === "geblokkeerd") {
        const wachtSeconden = Math.max(1, Math.ceil((c.tot.getTime() - Date.now()) / 1000));
        void reply.header("retry-after", String(wachtSeconden));
        throw new ApiFout(429, "geblokkeerd", { tot: c.tot.toISOString(), wachtSeconden });
      }
      if (c.soort === "onjuist") throw new ApiFout(422, "code_onjuist", c.resterend <= 2 ? { resterend: c.resterend } : {});
      const nieuw = await inClub(pool, req, (db) => maakClubsleutel(db, ai, clubId, keuze));
      omg.naMail?.();
      return reply.code(201).header("cache-control", "no-store").send(nieuw);
    },
  );

  r.patch(
    "/ai-koppeling",
    {
      config,
      schema: { tags, summary: "Niveau of geldigheid wijzigen; lager en korter gelden direct (S36)", params: clubParams, body: aiKoppelingWijzigen, response: { 200: aiKoppeling } },
    },
    async (req) => inClub(pool, req, (db) => wijzigKoppeling(db, ai, req.params.clubId, req.body)),
  );

  r.post(
    "/ai-koppeling/uitzetten",
    { config, schema: { tags, summary: "Koppeling uitzetten; de sleutel vervalt direct (S36)", params: clubParams, response: { 200: aiKoppeling } } },
    async (req) => inClub(pool, req, (db) => zetKoppelingUit(db, ai, req.params.clubId)),
  );

  // --- S37 Voorstel beoordelen (MCP-VST) ---

  const voorstelParams = clubParams.extend({ voorstelId: uuid() });

  r.get(
    "/ai-koppeling/voorstellen/:voorstelId",
    { config, schema: { tags, summary: "Voorstel bekijken, vergeleken met de gegevens van nu (S37)", params: voorstelParams, response: { 200: aiVoorstel } } },
    async (req) => inClub(pool, req, (db) => leesVoorstel(db, req.beheer!, req.params.voorstelId)),
  );

  r.post(
    "/ai-koppeling/voorstellen/:voorstelId/goedkeuren",
    { config, schema: { tags, summary: "Voorstel in één keer uitvoeren, of helemaal niet (S37)", params: voorstelParams, response: { 200: aiVoorstel } } },
    async (req) => {
      // MCP-BEH-08: met de noodknop voert de koppeling ook geen voorstellen meer uit.
      if (!ai.beschikbaar(req.params.clubId)) throw new ApiFout(409, "ai_koppeling_niet_beschikbaar");
      return inClub(pool, req, (db) => keurGoed(db, req.beheer!, req.params.voorstelId));
    },
  );

  r.post(
    "/ai-koppeling/voorstellen/:voorstelId/afwijzen",
    { config, schema: { tags, summary: "Voorstel afwijzen of een verouderd voorstel sluiten (S37)", params: voorstelParams, response: { 200: aiVoorstel } } },
    async (req) => inClub(pool, req, (db) => wijsAf(db, req.beheer!, req.params.voorstelId)),
  );
}
