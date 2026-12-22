import SwaggerParser from "@apidevtools/swagger-parser";
import type pg from "pg";
import { describe, expect, it } from "vitest";
import { bouwApp } from "./app.js";
import { leesConfig } from "./config.js";

describe("api", () => {
  it("geeft status ok op /health", async () => {
    const app = bouwApp(leesConfig({ NODE_ENV: "test" }));
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok", omgeving: "lokaal" });
  });

  it("staat bewerken en verwijderen toe vanaf de eigen front-end op een ander adres (CORS)", async () => {
    const app = bouwApp(leesConfig({ NODE_ENV: "test", APP_URL: "https://test.langshetveld.nl" }));
    for (const methode of ["PATCH", "PUT", "DELETE"]) {
      const res = await app.inject({
        method: "OPTIONS",
        url: "/v1/platform/knvb-standaarden",
        headers: { origin: "https://test.langshetveld.nl", "access-control-request-method": methode },
      });
      expect(res.headers["access-control-allow-origin"]).toBe("https://test.langshetveld.nl");
      expect(String(res.headers["access-control-allow-methods"]).split(/,\s*/)).toContain(methode);
    }
  });
});

describe("OpenAPI (API-06)", () => {
  it("beschrijft ook alle inlogroutes, met invoer en antwoorden", async () => {
    // De specificatie ontstaat uit de routes; de database wordt daarvoor niet gebruikt.
    const app = bouwApp(leesConfig({ NODE_ENV: "test" }), { pool: {} as pg.Pool });
    const spec = (await app.inject({ method: "GET", url: "/v1/openapi.json" })).json();
    await SwaggerParser.validate(structuredClone(spec));
    const inlog = Object.entries(spec.paths as Record<string, Record<string, { summary?: string; requestBody?: unknown; responses: object }>>).filter(([pad]) =>
      pad.startsWith("/v1/auth/"),
    );
    const routes = inlog.flatMap(([pad, m]) => Object.entries(m).map(([methode, r]) => ({ route: `${methode} ${pad}`, ...r })));
    expect(routes).toHaveLength(25);
    expect(routes.filter((r) => !r.summary).map((r) => r.route)).toEqual([]);
    expect(spec.paths["/v1/auth/inloggen"].post.requestBody.content["application/json"].schema.required).toEqual(["email", "wachtwoord"]);
    expect(Object.keys(spec.paths["/v1/auth/inloggen"].post.responses)).toEqual(["200", "400", "401", "429"]);
    await app.close();
  });
});

describe("configuratie", () => {
  it("buiten lokaal zijn eigen sleutels en de bucket verplicht; in productie ook SMTP (A7, A8, B6)", () => {
    expect(() => leesConfig({ OMGEVING: "test" })).toThrow(/TWEESTAP_SLEUTELS/);
    expect(() => leesConfig({ OMGEVING: "test" })).toThrow(/S3_BUCKET/);
    expect(() => leesConfig({ S3_BUCKET: "bestanden" })).toThrow(/S3_TOEGANGSSLEUTEL/);
    const sleutels = {
      TWEESTAP_SLEUTELS: `1:${Buffer.alloc(32, 9).toString("base64")}`,
      HERSTELCODE_SLEUTEL: Buffer.alloc(32, 8).toString("base64"),
      S3_BUCKET: "langshetveld-test-bestanden",
      S3_TOEGANGSSLEUTEL: "SCWVOORBEELD",
      S3_GEHEIM: "voorbeeld",
    };
    expect(leesConfig({ OMGEVING: "test", ...sleutels })).toMatchObject({ COOKIE_SECURE: true, SMTP_URL: undefined, S3_REGIO: "nl-ams" });
    expect(() => leesConfig({ OMGEVING: "prod", ...sleutels })).toThrow(/SMTP_URL/);
  });

  it("lokaal werkt zonder instellingen, met Mailpit en cookies over http", () => {
    expect(leesConfig({})).toMatchObject({ COOKIE_SECURE: false, SMTP_URL: "smtp://localhost:1025" });
  });
});
