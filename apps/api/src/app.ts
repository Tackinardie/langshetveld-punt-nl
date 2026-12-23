import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import swagger from "@fastify/swagger";
import Fastify, { type FastifyInstance } from "fastify";
import { jsonSchemaTransform, serializerCompiler, validatorCompiler } from "fastify-type-provider-zod";
import type pg from "pg";
import { clubroutes } from "./api/club/index.js";
import { registreerFoutafhandeling } from "./api/fout.js";
import { MCP_PAD, registreerMcp } from "./mcp/server.js";
import { registreerPlatformroutes } from "./api/platform/index.js";
import { registreerClubroutes } from "./auth/clubcontext.js";
import { maakAuthOmgeving, type AuthOmgeving } from "./auth/omgeving.js";
import { registreerAuthRoutes } from "./auth/routes.js";
import type { Config } from "./config.js";
import { logserializers } from "./logging.js";
import { geheugenOpslag, s3Opslag, type Opslag } from "./opslag/opslag.js";

export type Afhankelijkheden = {
  /** Databaseverbinding; zonder verbinding draait alleen /health (bijv. in de rooktest). */
  pool?: pg.Pool;
  /** Wordt aangeroepen nadat een mail in de wachtrij is gezet (de verzender kijkt dan direct). */
  naMail?: () => void;
  /** Wordt aangeroepen nadat een import is gestart (de achtergrondtaak kijkt dan direct, B7). */
  naImport?: () => void;
  /** De privé bucket; zonder opgave volgens de configuratie (in tests: in het geheugen). */
  opslag?: Opslag;
  /** Alleen voor tests: vangt de logregels op. */
  logstroom?: { write(regel: string): void };
};

/** T5, B6: Object Storage van Scaleway (lokaal MinIO), of in het geheugen zonder S3_BUCKET (alleen lokaal). */
export function maakOpslag(config: Config): Opslag {
  // Zonder bucket (lokaal en in tests zonder MinIO) alles in het geheugen, met data-links voor de browser.
  if (!config.S3_BUCKET) return geheugenOpslag({ dataLinks: true });
  return s3Opslag({
    bucket: config.S3_BUCKET,
    regio: config.S3_REGIO,
    endpoint: config.S3_ENDPOINT,
    toegangssleutel: config.S3_TOEGANGSSLEUTEL!,
    geheim: config.S3_GEHEIM!,
  });
}

const VEILIGE_METHODES = new Set(["GET", "HEAD", "OPTIONS"]);

export function bouwApp(config: Config, afh: Afhankelijkheden = {}) {
  const logger =
    config.NODE_ENV !== "test" || afh.logstroom
      ? { serializers: logserializers, ...(afh.logstroom ? { stream: afh.logstroom } : {}) }
      : false;
  const app = Fastify({ logger, trustProxy: config.TRUST_PROXY });
  const frontend = new URL(config.APP_URL).origin;

  // B3: invoer en antwoorden als zod-schema's; daaruit ook de OpenAPI-specificatie (API-06).
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  registreerFoutafhandeling(app);
  void app.register(swagger, {
    openapi: {
      info: {
        title: "langshetveld.nl API",
        version: "1",
        description:
          "API van langshetveld.nl. Clubroutes vallen onder /v1/clubs/{clubId}; fouten volgen { fout, melding, velden } (API-05).",
      },
    },
    transform: jsonSchemaTransform,
  });

  // A8f: alleen JSON; geen text/plain, zodat een formulier van een andere site niets kan versturen.
  app.removeContentTypeParser("text/plain");

  // A8f: CORS met cookie alleen voor de eigen front-end.
  // De standaard van @fastify/cors staat alleen GET, HEAD en POST toe; bewerken en verwijderen hebben ook
  // PATCH, PUT en DELETE nodig zodra front-end en API op verschillende adressen staan (test, productie).
  void app.register(cors, { origin: frontend, credentials: true, methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"] });
  void app.register(cookie);

  // A8f: een wijzigend verzoek moet een Origin van de eigen front-end hebben.
  app.addHook("onRequest", async (req, reply) => {
    // De MCP-server heeft geen cookies, maar een sleutel in een header, en controleert Origin zelf (src/mcp).
    if (VEILIGE_METHODES.has(req.method) || req.routeOptions.url === MCP_PAD) return;
    if (req.headers.origin !== frontend) {
      return reply.code(403).send({ fout: "origin", melding: "Dit verzoek komt niet van langshetveld.nl." });
    }
  });

  // API-06: de specificatie, bij elke build opnieuw opgebouwd uit de schema's van de routes.
  app.get("/v1/openapi.json", { schema: { hide: true } }, async () => app.swagger());

  // Rookproef na de uitrol (docs/uitrol.md, B5): met database ook een eenvoudige vraag aan de database.
  app.get("/health", async (_req, reply) => {
    if (!afh.pool) return { status: "ok", omgeving: config.OMGEVING };
    try {
      await afh.pool.query("select 1");
      return { status: "ok", omgeving: config.OMGEVING, database: "ok" };
    } catch (fout) {
      app.log.error(fout, "Database onbereikbaar");
      return reply.code(503).send({ status: "fout", omgeving: config.OMGEVING, database: "fout" });
    }
  });

  let omg: AuthOmgeving | undefined;
  if (afh.pool) {
    omg = { ...maakAuthOmgeving(afh.pool, config, afh.opslag ?? maakOpslag(config), afh.naMail), naImport: afh.naImport };
    const o = omg;
    // Als plugin ná swagger, zodat de inlogroutes in de specificatie komen; skip-override: vereisSessie blijft
    // beschikbaar voor de clubroutes en platformroutes hieronder.
    const inlogroutes = async (a: FastifyInstance) => registreerAuthRoutes(a, o, config);
    void app.register(Object.assign(inlogroutes, { [Symbol.for("skip-override")]: true }));
    registreerClubroutes(app, omg, clubroutes(omg));
    registreerPlatformroutes(app, omg);
    registreerMcp(app, omg, frontend);
  }

  return app;
}
