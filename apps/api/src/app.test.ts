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
