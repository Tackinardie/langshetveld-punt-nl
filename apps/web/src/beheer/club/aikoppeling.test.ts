import { describe, expect, it } from "vitest";
import { samenvatting } from "../privacy/regels";
import { signaaldoel, signaaltekst } from "../overzicht/Overzicht";
import { datumVoluit, gebruiktTekst, vandaagNL } from "./teksten";

describe("MCP-koppeling (S36)", () => {
  const nu = new Date("2026-12-02T15:00:00Z");

  it("telt in Nederlandse dagen", () => {
    expect(vandaagNL(new Date("2026-12-01T23:30:00Z"))).toBe("2026-12-02");
    expect([datumVoluit("2027-03-02"), datumVoluit("2026-12-20", false)]).toEqual(["2 maart 2027", "20 december"]);
  });

  it("toont wanneer de sleutel is gemaakt en gebruikt", () => {
    expect(gebruiktTekst({ gemaaktDag: "2026-12-02", laatstGebruiktOp: null }, nu)).toBe("Vandaag · nog niet gebruikt");
    expect(gebruiktTekst({ gemaaktDag: "2026-11-30", laatstGebruiktOp: "2026-12-02T13:20:00Z" }, nu)).toBe("30 november 2026 · laatst gebruikt vandaag om 14:20");
    expect(gebruiktTekst({ gemaaktDag: "2026-11-30", laatstGebruiktOp: "2026-12-01T13:20:00Z" }, nu)).toBe("30 november 2026 · laatst gebruikt op 1 december 2026");
  });

  it("het signaal gaat naar het tabblad, en het logboek vat samen wat er is gelezen", () => {
    expect(signaaltekst({ soort: "ai_sleutel_vervangen", aantal: 1 })).toBe("Vervang de sleutel van de MCP-koppeling");
    expect(signaaldoel("ai_sleutel_verloopt", null).pad).toBe("/beheer/club/mcp-koppeling");
    const wijzigingen = [
      { veld: "onderdeel", oud: null, nieuw: "Spelers" },
      { veld: "filters", oud: null, nieuw: ["seizoen 2026-2027", "zoekterm"] },
      { veld: "aantalSpelers", oud: null, nieuw: 12 },
    ];
    expect(samenvatting({ actie: "ingezien", referentie: "Vraag 1a2b", wijzigingen })).toBe("seizoen 2026-2027, zoekterm · 12 spelers");
  });
});
