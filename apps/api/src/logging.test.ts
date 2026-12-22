/** Technische logs bevatten geen namen, e-mailadressen of ingevoerde waarden (V3). */
import { DrizzleQueryError } from "drizzle-orm/errors";
import { describe, expect, it } from "vitest";
import { bouwApp } from "./app.js";
import { leesConfig } from "./config.js";
import { foutregel, veiligeFout } from "./logging.js";

const pgFout = (code: string, message: string) =>
  Object.assign(new Error(message), { code, severity: "ERROR", table: "speler", constraint: "speler_uniek", detail: "Key (achternaam)=(Berg) already exists." });

describe("technische logs", () => {
  it("een verzoek zonder zoekdeel en een onverwachte fout zonder waarden", async () => {
    const regels: string[] = [];
    const app = bouwApp(leesConfig({ NODE_ENV: "test" }), { logstroom: { write: (r) => void regels.push(r) } });
    app.get("/kapot", async () => {
      throw new DrizzleQueryError("select 1 from speler where achternaam = $1", ["Berg"], pgFout("XX000", "kapot bij Berg"));
    });
    const r = await app.inject({ method: "GET", url: "/kapot?zoek=Berg" });
    expect(r.statusCode).toBe(500);
    const log = regels.join("");
    expect(log).toContain('"url":"/kapot"');
    expect(log).toContain("onverwachte fout");
    expect(log).toContain("achternaam = $1");
    expect(log).toContain("XX000");
    expect(log).not.toContain("Berg");
  });

  it("houdt van een databasefout code, tabel en regel over", () => {
    const v = veiligeFout(pgFout("23505", 'dubbele waarde "Berg"'));
    expect(v).toMatchObject({ code: "23505", table: "speler", constraint: "speler_uniek", message: "Databasefout 23505" });
    expect(JSON.stringify(v)).not.toContain("Berg");
    expect(veiligeFout(pgFout("42703", 'column "x" does not exist')).message).toBe('column "x" does not exist');
  });

  it("maskeert e-mailadressen in een melding van de mailserver", () => {
    expect(foutregel(new Error("550 5.1.1 <kees@voorbeeld.nl>: onbekend"))).toBe("550 5.1.1 <[e-mailadres]>: onbekend");
  });

  it("neemt een fout die geen Error is niet letterlijk over", () => {
    expect(foutregel("Daan Berg")).toBe("Onbekende fout");
  });
});
