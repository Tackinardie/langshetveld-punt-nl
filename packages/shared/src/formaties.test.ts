import { describe, expect, it } from "vitest";
import { FORMATIES, formatiePast, plekken, verschuif } from "./formaties.js";
import { SPELVORM } from "./keuzelijsten.js";

const alle = SPELVORM.flatMap((s) => FORMATIES[s].map((f) => [s, f] as const));

describe("formaties (TAB-WVB-03)", () => {
  it("elke spelvorm heeft formaties en het aantal spelers klopt altijd", () => {
    for (const [spelvorm, f] of alle) {
      expect(formatiePast(f, spelvorm), f).toBe(true);
      expect(plekken(f).map((p) => p.vak), f).toEqual(Array.from({ length: spelvorm }, (_, i) => i + 1));
    }
  });
  it("herkent een formatie die niet past", () => {
    expect(formatiePast("1-3-2-3", 8)).toBe(false);
    for (const f of ["", "8", "1-3-2-2-", "2-3-3", "1-7-0", "onzin"]) expect(formatiePast(f, 8), f).toBe(false);
  });
  it("alle plekken liggen op het veld, van achter naar voren, en houden afstand", () => {
    for (const [, f] of alle) {
      const p = plekken(f);
      for (const a of p) {
        expect(a.diepte > 5 && a.diepte < 90 && a.breedte > 5 && a.breedte < 95, f).toBe(true);
        for (const b of p) if (a !== b) expect(Math.abs(a.diepte - b.diepte) > 12 || Math.abs(a.breedte - b.breedte) > 20, `${f} ${a.vak} ${b.vak}`).toBe(true);
      }
      expect(new Set(p.map((x) => x.naam)).size, f).toBeGreaterThan(p.length - 4);
    }
  });
});

describe("andere formatie, zo min mogelijk verschuiven (US-14.02)", () => {
  it("dezelfde formatie verandert niets, en niemand raakt zijn plek kwijt", () => {
    for (const [s, f] of alle) {
      const bezet = plekken(f).map((p) => p.vak);
      expect([...verschuif(f, f, bezet)].every(([a, b]) => a === b), f).toBe(true);
      for (const g of FORMATIES[s]) {
        const na = verschuif(f, g, bezet);
        expect(new Set(na.values()).size, `${f} ${g}`).toBe(s);
        expect(na.get(1)).toBe(1);
      }
    }
  });
  it("van 1-3-2-2 naar 1-3-1-3 blijft de verdediging staan en schuift er één naar voren", () => {
    const na = verschuif("1-3-2-2", "1-3-1-3", [1, 2, 3, 4, 5, 6, 7, 8]);
    expect([1, 2, 3, 4].map((v) => na.get(v))).toEqual([1, 2, 3, 4]);
    expect([7, 8].map((v) => na.get(v)! >= 6)).toEqual([true, true]);
  });
  it("werkt ook met een onvolledige opstelling", () => {
    expect([...verschuif("1-3-2-2", "1-3-3-1", [2, 4])]).toEqual([[2, 2], [4, 4]]);
    expect(verschuif("1-3-2-2", "1-3-3-1", []).size).toBe(0);
  });
});
