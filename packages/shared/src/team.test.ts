import { describe, expect, it } from "vitest";
import { isVolwassen } from "./seizoen.js";
import { teamnaam } from "./team.js";

describe("teamnaam (4.5)", () => {
  it("volgt de naamgeving per categorie", () => {
    expect(teamnaam({ categorie: "JO", leeftijdsklasse: 11, volgnummer: 2 })).toBe("JO11-2");
    expect(teamnaam({ categorie: "MO", leeftijdsklasse: 13, volgnummer: 1 })).toBe("MO13-1");
    expect(teamnaam({ categorie: "heren", volgnummer: 1 })).toBe("Heren 1");
    expect(teamnaam({ categorie: "vrouwen", volgnummer: 2 })).toBe("Vrouwen 2");
    expect(teamnaam({ categorie: "G", volgnummer: 1 })).toBe("G1");
    expect(teamnaam({ categorie: "veteranen", volgnummer: 1, veteranencategorieNaam: "Heren 35+" })).toBe(
      "Heren 35+ 1",
    );
  });
});

describe("isVolwassen (D5)", () => {
  it("rekent met het startjaar van het seizoen", () => {
    expect(isVolwassen(2008, "2026-2027")).toBe(true);
    expect(isVolwassen(2009, "2026-2027")).toBe(false);
  });
});
