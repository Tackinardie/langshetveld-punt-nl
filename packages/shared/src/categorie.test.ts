import { describe, expect, it } from "vitest";
import { categorieSleutel, leesCategorieSleutel } from "./api/analyse.js";
import { lichtingomschrijving } from "./categorie.js";

describe("lichtingomschrijving (S28)", () => {
  it("vat JO en MO met dezelfde leeftijdsklassen samen", () => {
    const jeugd = [7, 8, 9, 10, 11, 12].flatMap((leeftijdsklasse) => [
      { categorie: "JO" as const, leeftijdsklasse },
      { categorie: "MO" as const, leeftijdsklasse },
    ]);
    expect(lichtingomschrijving(jeugd)).toBe("JO en MO 7 t/m 12");
  });

  it("noemt de rest apart", () => {
    expect(
      lichtingomschrijving([
        { categorie: "JO", leeftijdsklasse: 13 },
        { categorie: "JO", leeftijdsklasse: 14 },
        { categorie: "MO", leeftijdsklasse: 13 },
        { categorie: "heren" },
        { categorie: "veteranen", veteranencategorieNaam: "Heren 35+" },
      ]),
    ).toBe("JO 13, 14 · MO 13 · Heren · Heren 35+");
  });
});

describe("categoriesleutel (S28)", () => {
  it("leest en schrijft JO9, heren en veteranen:<id>", () => {
    expect(leesCategorieSleutel("JO9")).toEqual({ categorie: "JO", leeftijdsklasse: 9, veteranencategorieId: null });
    expect(leesCategorieSleutel("JO6")).toBeNull();
    expect(leesCategorieSleutel("onzin")).toBeNull();
    const id = "0192f0a0-0000-7000-8000-000000000001";
    expect(categorieSleutel(leesCategorieSleutel(`veteranen:${id}`)!)).toBe(`veteranen:${id}`);
    expect(categorieSleutel(leesCategorieSleutel("heren")!)).toBe("heren");
  });
});
