import { describe, expect, it } from "vitest";
import { contrast, lijktOpStatuskleur, STANDAARDKLEUREN, tekstOpKleur, TEKST_DONKER, TEKST_LICHT } from "./kleur.js";

describe("clubkleuren (2.2)", () => {
  it("kiest de tekstkleur met het meeste contrast", () => {
    expect(tekstOpKleur("#1E4FA0").tekst).toBe(TEKST_LICHT); // blauw van De Waterkant
    expect(tekstOpKleur("#F2C230").tekst).toBe(TEKST_DONKER); // geel van De Waterkant
    expect(tekstOpKleur("#C8F03C").tekst).toBe(TEKST_DONKER); // limoen
  });
  it("meldt een kleur zonder voldoende contrast", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
    expect(tekstOpKleur("#1E4FA0").voldoende).toBe(true);
    expect(tekstOpKleur("#777777").voldoende).toBe(false);
  });
});

describe("lijktOpStatuskleur (S30)", () => {
  it("geel-oranje van De Waterkant lijkt op de aandachtskleur", () => {
    expect(lijktOpStatuskleur("#F2C230")).toBe(true);
  });
  it("felrood en felgroen lijken op fout en succes", () => {
    expect(lijktOpStatuskleur("#D93025")).toBe(true);
    expect(lijktOpStatuskleur("#22C55E")).toBe(true);
  });
  it("blauw, donkergroen en het standaardpalet niet", () => {
    expect(lijktOpStatuskleur("#1E4FA0")).toBe(false);
    expect(lijktOpStatuskleur(STANDAARDKLEUREN.kleur1)).toBe(false);
    expect(lijktOpStatuskleur(STANDAARDKLEUREN.kleur2)).toBe(false);
    expect(lijktOpStatuskleur(STANDAARDKLEUREN.kleur3)).toBe(false);
  });
});
