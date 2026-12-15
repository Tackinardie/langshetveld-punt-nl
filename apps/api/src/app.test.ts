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
