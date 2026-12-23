import { describe, expect, it } from "vitest";
import { samenvatting } from "../privacy/regels";
import { signaaldoel, signaaltekst } from "../overzicht/Overzicht";
import { datumVoluit, gebruiktTekst, letOpTekst, momentTekst, regelSub, vandaagNL, voorstelTekst } from "./teksten";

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

  it("toont wanneer een voorstel is gevraagd en vervalt (S36, S37)", () => {
    const later = new Date("2026-12-24T09:00:00Z");
    expect(momentTekst("2026-12-24T08:20:00Z", "", later)).toBe("vandaag 09:20");
    expect(momentTekst("2026-12-23T19:05:00Z", "om ", later)).toBe("gisteren om 20:05");
    expect(voorstelTekst({ gemaaktOp: "2026-12-20T13:20:00Z", vervaltOp: "2026-12-27T23:30:00Z" }, later)).toBe("20 december 14:20 · vervalt 28 december");
  });

  it("waarschuwt bij spelers die niet passen, en noemt het veld als dat niet vanzelf blijkt (S37)", () => {
    const regel = (naam: string, label: string | null) => ({
      object: { soort: "speler" as const, id: null, naam },
      toelichting: "2017 · O10",
      veld: "Team",
      wordt: { tekst: "JO9-3", sub: null },
      letOp: label ? { label, tekst: "O10 in een O9-team" } : null,
    });
    expect(letOpTekst([regel("Bram Willems", null)])).toBeNull();
    expect(letOpTekst([regel("Bram Willems", null), regel("Finn Kok", "Past niet")])).toEqual({
      titel: "1 speler past niet bij het nieuwe team.",
      tekst: "Finn Kok: O10 in een O9-team. Je kunt het voorstel wel goedkeuren.",
    });
    expect(letOpTekst([regel("A", "Past niet"), regel("B", "Overlap")])!.titel).toBe("Let op bij 2 wijzigingen.");
    expect(regelSub(regel("Finn Kok", null))).toBe("2017 · O10");
    expect(regelSub({ ...regel("Finn Kok", null), veld: "Geboortejaar" })).toBe("2017 · O10 · Geboortejaar");
  });

  it("het signaal gaat naar het tabblad, en het logboek vat samen wat er is gelezen", () => {
    expect(signaaltekst({ soort: "ai_sleutel_vervangen", aantal: 1 })).toBe("Vervang de sleutel van de MCP-koppeling");
    expect(signaaldoel("ai_sleutel_verloopt", null).pad).toBe("/beheer/club/mcp-koppeling");
    expect(signaaldoel("ai_voorstel_open", "x").pad).toBe("/beheer/club/mcp-koppeling/voorstel/x");
    const wijzigingen = [
      { veld: "onderdeel", oud: null, nieuw: "Spelers" },
      { veld: "filters", oud: null, nieuw: ["seizoen 2026-2027", "zoekterm"] },
      { veld: "aantalSpelers", oud: null, nieuw: 12 },
    ];
    expect(samenvatting({ actie: "ingezien", referentie: "Vraag 1a2b", wijzigingen })).toBe("seizoen 2026-2027, zoekterm · 12 spelers");
  });
});
