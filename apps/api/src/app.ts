import Fastify from "fastify";
import { WACHTWOORD_MIN_LENGTE } from "@langshetveld/shared";
import type { Config } from "./config.js";

export function bouwApp(config: Config) {
  const app = Fastify({ logger: config.NODE_ENV !== "test" });

  app.get("/health", async () => ({
    status: "ok",
    omgeving: config.OMGEVING,
  }));

  // Tijdelijk: laat zien dat gedeelde regels uit packages/shared bruikbaar zijn.
  app.get("/v1/regels", async () => ({
    wachtwoordMinLengte: WACHTWOORD_MIN_LENGTE,
  }));

  return app;
}
