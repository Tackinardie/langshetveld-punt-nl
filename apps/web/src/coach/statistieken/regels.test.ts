import type { WedstrijdAntwoord } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { doelpuntkolommen, laatsteWedstrijden, saldo, trainingkolommen } from "./regels";

describe("teamdashboard (C16)", () => {
  it("doelsaldo met teken", () => {
    expect([saldo(10, 7), saldo(3, 3), saldo(1, 3)]).toEqual(["+3", "0", "−2"]);
  });

  it("de hoogste kolom vult de hoogte; voor en tegen hebben dezelfde schaal", () => {
    const k = doelpuntkolommen([{ periode: 1, voor: 4, tegen: 0 }, { periode: 2, voor: 6, tegen: 3 }]);
    expect(k.map((x) => [x.hoogteVoor, x.hoogteTegen])).toEqual([[72, 0], [108, 54]]);
    expect(doelpuntkolommen([{ periode: 1, voor: 0, tegen: 0 }])[0]).toMatchObject({ hoogteVoor: 0, hoogteTegen: 0 });
    expect(doelpuntkolommen([])).toEqual([]);
  });

  it("trainingen: de laatste tien, met het gemiddelde daarvan; een volle kolom is iedereen aanwezig", () => {
    const t = (i: number, aanwezig: number, vastgelegd = 16) => ({ trainingId: `${i}`, datum: `2026-09-${String(i).padStart(2, "0")}`, aanwezig, vastgelegd });
    const alle = trainingkolommen([t(1, 1), t(2, 16), ...Array.from({ length: 9 }, (_, i) => t(3 + i, 8))]);
    expect(alle.kolommen).toHaveLength(10);
    expect(alle.kolommen[0]).toMatchObject({ dag: "2/9", hoogte: 108 });
    expect(alle).toMatchObject({ aanwezig: 9, van: 16, meer: true });
    expect(trainingkolommen([])).toEqual({ kolommen: [], aanwezig: 0, van: 0, meer: false });
  });

  it("de twee laatste wedstrijden met een uitslag", () => {
    const w = (id: string, aanvang: string, status = "gespeeld", stand: unknown = { voor: 1, tegen: 0 }) => ({ id, aanvang, status, stand }) as WedstrijdAntwoord;
    const lijst = [w("a", "2026-09-01"), w("b", "2026-09-08"), w("c", "2026-09-15"), w("d", "2026-09-22", "afgelast"), w("e", "2026-09-29", "gespeeld", null)];
    expect(laatsteWedstrijden(lijst).map((x) => x.id)).toEqual(["c", "b"]);
  });
});
