import { describe, expect, it } from "vitest";
import { formatiekeuzes, formatieVan, kiesFormatie, korteNamen, lijstnamen, plaats, tik } from "./plaatsen";
import type { Concept } from "./regels";

const c = (vakken: Record<string, number | null>, formatie: string | null = "1-3-2-2"): Concept => ({
  versie: "1",
  formatie,
  spelers: Object.entries(vakken).map(([spelerId, vak]) => ({ spelerId, basis: vak !== null, vak, rugnummer: null })),
});
const vakken = (x: Concept) => Object.fromEntries(x.spelers.map((s) => [s.spelerId, s.vak]));

describe("opstelling (C07)", () => {
  it("plaatsen op een lege plek legt ook de standaardformatie vast", () => {
    const na = plaats(c({ a: null }, null), "a", 5, 8);
    expect([na.formatie, na.spelers[0]]).toEqual(["1-3-2-2", { spelerId: "a", basis: true, vak: 5, rugnummer: null }]);
  });
  it("een bezette plek ruilt beide spelers, ook met een wissel", () => {
    expect(vakken(plaats(c({ a: 2, b: 7 }), "a", 7, 8))).toEqual({ a: 7, b: 2 });
    const na = plaats(c({ a: null, b: 7 }), "a", 7, 8);
    expect(vakken(na)).toEqual({ a: 7, b: null });
    expect(na.spelers[1]!.basis).toBe(false);
  });
  it("naar de wissels, en niets doen op de eigen plek", () => {
    expect(vakken(plaats(c({ a: 2 }), "a", null, 8))).toEqual({ a: null });
    const x = c({ a: 2 });
    expect(plaats(x, "a", 2, 8)).toBe(x);
  });
  it("tikken: speler en dan plek, plek en dan speler, en twee keer tikken laat los", () => {
    const x = c({ a: 2, b: null, d: null });
    const a = { spelerId: "a", vak: 2 };
    const b = { spelerId: "b", vak: null };
    const leeg = { spelerId: null, vak: 5 };
    expect(tik(x, null, a, 8)).toEqual({ concept: x, keuze: a });
    expect(vakken(tik(x, b, leeg, 8).concept)).toMatchObject({ b: 5 });
    expect(vakken(tik(x, leeg, b, 8).concept)).toMatchObject({ b: 5 });
    expect(vakken(tik(x, a, b, 8).concept)).toMatchObject({ a: null, b: 2 });
    expect(vakken(tik(x, a, leeg, 8).concept)).toMatchObject({ a: 5 });
    expect(tik(x, a, a, 8).keuze).toBeNull();
    expect(tik(x, b, { spelerId: "d", vak: null }, 8)).toEqual({ concept: x, keuze: { spelerId: "d", vak: null } });
    expect(tik(x, leeg, { spelerId: null, vak: 6 }, 8)).toEqual({ concept: x, keuze: { spelerId: null, vak: 6 } });
  });
  it("een andere formatie houdt iedereen op het veld", () => {
    const vol = c({ a: 1, b: 2, d: 3, e: 4, f: 5, g: 6, h: 7, i: 8, wissel: null });
    const na = kiesFormatie(vol, "1-3-3-1", 8);
    expect(na.formatie).toBe("1-3-3-1");
    expect(na.spelers.filter((s) => s.basis).map((s) => s.vak).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(vakken(na)).toMatchObject({ a: 1, b: 2, d: 3, e: 4, wissel: null });
    expect(kiesFormatie(vol, "1-3-2-2", 8)).toBe(vol);
  });
  it("de formatie valt terug op de standaard en een onbekende keuze blijft zichtbaar", () => {
    expect(formatieVan({ formatie: "1-4-3-3" }, 8)).toBe("1-3-2-2");
    expect(formatiekeuzes("1-4-2-1", 8)[0]).toBe("1-4-2-1");
  });
  it("korte namen, met een letter erbij als de voornaam dubbel is", () => {
    const n = korteNamen([{ spelerId: "1", naam: "Teun van den Heuvel" }, { spelerId: "2", naam: "Teun Meijer" }, { spelerId: "3", naam: "Noor Jansen" }]);
    expect([...n.values()]).toEqual(["Teun H.", "Teun M.", "Noor"]);
    // In een lijst staat de hele naam als ook de letter niet genoeg is.
    const l = lijstnamen([{ spelerId: "1", naam: "Teun van den Heuvel" }, { spelerId: "2", naam: "Teun Hendriks" }, { spelerId: "3", naam: "Noor Jansen" }]);
    expect([...l.values()]).toEqual(["Teun van den Heuvel", "Teun Hendriks", "Noor"]);
  });
});
