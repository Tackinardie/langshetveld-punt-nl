import { describe, expect, it } from "vitest";
import { bovenaanzicht, standVan, VELD, zichtVan } from "./veldmaat";
import { begin, bekijk, PERIODE_SECONDEN, verder, type Demo } from "./demo";

const tik = (d: Demo, n: number) => Array.from({ length: n }).reduce<Demo>((x) => verder(x, { doe: "tik" }), d);

describe("Proefwedstrijd op de website", () => {
  it("rekent stand en speeltijd uit de gebeurtenissen", () => {
    const v = bekijk(begin());
    expect([v.stand.voor, v.stand.tegen]).toEqual([1, 0]);
    expect(v.seconden.get("s11")).toBe(11 * 60);
    expect(v.seconden.get("s10")).toBe(3 * 60);
    expect(v.opVeld.size).toBe(8);
  });

  it("wisselt en draait de laatste registratie terug", () => {
    const d = verder(begin(), { doe: "wissel", eruit: "s9", erin: "s8" });
    expect(bekijk(d).opVeld.has("s8")).toBe(true);
    const terug = bekijk(verder(d, { doe: "terug" }));
    expect(terug.opVeld.has("s9")).toBe(true);
    expect(terug.opVeld.has("s8")).toBe(false);
  });

  it("weigert een wissel met iemand die al op het veld staat", () => {
    const d = begin();
    expect(verder(d, { doe: "wissel", eruit: "s9", erin: "s1" })).toBe(d);
  });

  it("stopt in de rust, gaat door in de tweede helft en is dan afgelopen", () => {
    let d = tik(begin(), 200);
    expect(bekijk(d).rust).toBe(true);
    expect(verder(d, { doe: "tegen" })).toBe(d);
    d = tik(verder(d, { doe: "helft" }), 200);
    const v = bekijk(d);
    expect(v.afgelopen).toBe(true);
    expect(v.seconden.get("s1")).toBe(2 * PERIODE_SECONDEN);
  });
});

describe("Opening", () => {
  it("begint in het gras en eindigt boven het veld", () => {
    expect(standVan(0)).toBe(0);
    expect(standVan(1)).toBe(2);
    expect(zichtVan(0)).toEqual([1, 0, 0]);
    expect(zichtVan(1)).toEqual([0, 1, 0]);
    expect(zichtVan(2)).toEqual([0, 0, 1]);
  });

  it("toont van boven het hele veld, op een breed en op een staand scherm", () => {
    for (const [b, h] of [[1440, 900], [390, 844]] as const) {
      const o = bovenaanzicht(b, h, h * 1.32);
      const [breed, hoog] = o.staand ? [VELD.breedte, VELD.lengte] : [VELD.lengte, VELD.breedte];
      expect(o.x - (breed / 2) * o.perMeter).toBeGreaterThan(0);
      expect(o.x + (breed / 2) * o.perMeter).toBeLessThan(b);
      expect(o.y - (hoog / 2) * o.perMeter).toBeGreaterThan(72);
      expect(o.y + (hoog / 2) * o.perMeter).toBeLessThan(h);
    }
  });
});
