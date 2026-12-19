import { describe, expect, it } from "vitest";
import { contrast, tekstOpKleur, TEKST_DONKER, TEKST_LICHT } from "./kleur.js";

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
