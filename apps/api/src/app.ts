import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import Fastify from "fastify";
import type pg from "pg";
import { registreerClubroutes } from "./auth/clubcontext.js";
import { maakAuthOmgeving, type AuthOmgeving } from "./auth/omgeving.js";
import { registreerAuthRoutes } from "./auth/routes.js";
import type { Config } from "./config.js";

export type Afhankelijkheden = {
  /** Databaseverbinding; zonder verbinding draait alleen /health (bijv. in de rooktest). */
  pool?: pg.Pool;
  /** Wordt aangeroepen nadat een mail in de wachtrij is gezet (de verzender kijkt dan direct). */
  naMail?: () => void;
};

const VEILIGE_METHODES = new Set(["GET", "HEAD", "OPTIONS"]);

export function bouwApp(config: Config, afh: Afhankelijkheden = {}) {
  const app = Fastify({ logger: config.NODE_ENV !== "test", trustProxy: config.TRUST_PROXY });
  const frontend = new URL(config.APP_URL).origin;

  // A8f: alleen JSON; geen text/plain, zodat een formulier van een andere site niets kan versturen.
  app.removeContentTypeParser("text/plain");

  // A8f: CORS met cookie alleen voor de eigen front-end.
  void app.register(cors, { origin: frontend, credentials: true });
  void app.register(cookie);

  // A8f: een wijzigend verzoek moet een Origin van de eigen front-end hebben.
  app.addHook("onRequest", async (req, reply) => {
    if (VEILIGE_METHODES.has(req.method)) return;
    if (req.headers.origin !== frontend) {
      return reply.code(403).send({ fout: "origin" });
    }
  });

  app.get("/health", async () => ({
    status: "ok",
    omgeving: config.OMGEVING,
  }));

  let omg: AuthOmgeving | undefined;
  if (afh.pool) {
    omg = maakAuthOmgeving(afh.pool, config, afh.naMail);
    registreerAuthRoutes(app, omg, config);
    registreerClubroutes(app, omg);
  }

  return app;
}
