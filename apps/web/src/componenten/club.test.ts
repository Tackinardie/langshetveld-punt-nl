import { STANDAARDKLEUREN } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { clubkleuren, initialen } from "./club";

describe("clublogo zonder afbeelding", () => {
  it("maakt twee letters van de clubnaam", () => {
    expect(initialen("v.v. De Waterkant", "Waterkant")).toBe("WK");
    expect(initialen("VV Rietveld")).toBe("RV");
    expect(initialen("SV Noorder Haven")).toBe("NH");
    expect(initialen("Ajax")).toBe("AJ");
  });
});

describe("clubkleuren (2.2)", () => {
  it("zet kleur en tekstkleur per kleur", () => {
    const s = clubkleuren({ kleur1: "#1E4FA0", kleur2: "#0E2350", kleur3: "#F2C230" }) as Record<string, string>;
    expect(s["--kleur-1"]).toBe("#1E4FA0");
    expect(s["--op-kleur-1"]).toBe("#EDEEF1");
    expect(s["--op-kleur-3"]).toBe("#161618");
  });
  it("een kleur zonder genoeg contrast wordt de standaardkleur", () => {
    const s = clubkleuren({ kleur1: "#777777", kleur2: null, kleur3: null }) as Record<string, string>;
    expect(s["--kleur-1"]).toBe(STANDAARDKLEUREN.kleur1);
    expect(s["--kleur-2"]).toBeUndefined();
  });
});
