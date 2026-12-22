import { describe, expect, it } from "vitest";
import { camera, projectie, standVan, VELD } from "./camera";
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

describe("Camera", () => {
  it("begint langs de lijn en eindigt met het hele veld in beeld", () => {
    expect(standVan(0)).toBe(0);
    expect(standVan(1)).toBe(2);
    for (const [b, h] of [[1440, 900], [390, 844]] as const) {
      const p = projectie(camera(1, b, h, h * 0.6));
      for (const x of [-VELD.lengte / 2, VELD.lengte / 2])
        for (const y of [0, VELD.breedte]) {
          const [sx, sy] = p.punt([x, y, 0])!;
          expect(sx).toBeGreaterThan(0);
          expect(sx).toBeLessThan(b);
          expect(sy).toBeGreaterThan(0);
          expect(sy).toBeLessThan(h);
        }
    }
  });

  it("snijdt een vlak af dat achter de camera doorloopt", () => {
    const p = projectie(camera(0, 1440, 900, 500));
    expect(p.punt([0, -20, 0])).toBeNull();
    const v = p.vlak([[-9, -20, 0], [9, -20, 0], [9, 20, 0], [-9, 20, 0]]);
    expect(v.length).toBeGreaterThanOrEqual(4);
    expect(v.flat().every(Number.isFinite)).toBe(true);
  });
});
