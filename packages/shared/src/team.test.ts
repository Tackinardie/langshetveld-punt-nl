import { describe, expect, it } from "vitest";
import { isVolwassen } from "./seizoen.js";
import { spelerPastBijTeam, teamnaam } from "./team.js";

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

describe("spelerPastBijTeam (S25 standaardfilter)", () => {
  const seizoen = "2026-2027";
  it("jeugd: dezelfde leeftijdsklasse; MO zonder jongens", () => {
    expect(spelerPastBijTeam({ geboortejaar: 2016, geslacht: "meisje_vrouw" }, { categorie: "JO", leeftijdsklasse: 11 }, seizoen)).toBe(true);
    expect(spelerPastBijTeam({ geboortejaar: 2015, geslacht: "jongen_man" }, { categorie: "JO", leeftijdsklasse: 11 }, seizoen)).toBe(false);
    expect(spelerPastBijTeam({ geboortejaar: 2016, geslacht: "jongen_man" }, { categorie: "MO", leeftijdsklasse: 11 }, seizoen)).toBe(false);
    expect(spelerPastBijTeam({ geboortejaar: 2016, geslacht: null }, { categorie: "MO", leeftijdsklasse: 11 }, seizoen)).toBe(true);
  });
  it("senioren: volwassen en niet het andere geslacht; G: iedereen", () => {
    expect(spelerPastBijTeam({ geboortejaar: 1995, geslacht: "jongen_man" }, { categorie: "heren", leeftijdsklasse: null }, seizoen)).toBe(true);
    expect(spelerPastBijTeam({ geboortejaar: 2008, geslacht: "jongen_man" }, { categorie: "heren", leeftijdsklasse: null }, seizoen)).toBe(false);
    expect(spelerPastBijTeam({ geboortejaar: 1995, geslacht: "anders" }, { categorie: "vrouwen", leeftijdsklasse: null }, seizoen)).toBe(true);
    expect(spelerPastBijTeam({ geboortejaar: 1995, geslacht: "jongen_man" }, { categorie: "vrouwen", leeftijdsklasse: null }, seizoen)).toBe(false);
    expect(spelerPastBijTeam({ geboortejaar: 2016, geslacht: null }, { categorie: "G", leeftijdsklasse: null }, seizoen)).toBe(true);
  });
});
