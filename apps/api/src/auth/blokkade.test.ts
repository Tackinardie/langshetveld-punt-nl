import { describe, expect, it } from "vitest";
import { berekenStand, ipGeblokkeerdTot, type Poging } from "./blokkade.js";

const T0 = new Date("2026-12-14T10:00:00Z").getTime();
const min = (m: number) => new Date(T0 + m * 60_000);
const fout = (m: number): Poging => ({ tijd: min(m), gelukt: false });
const goed = (m: number): Poging => ({ tijd: min(m), gelukt: true });

describe("inlogblokkade (S01, besluit A4)", () => {
  it("telt de resterende pogingen in de reeks van 15 minuten", () => {
    expect(berekenStand([], min(0))).toEqual({ geblokkeerdTot: null, resterend: 5 });
    expect(berekenStand([fout(0), fout(1), fout(2)], min(3))).toEqual({ geblokkeerdTot: null, resterend: 2 });
    // Na 15 minuten tellen oude fouten niet meer mee.
    expect(berekenStand([fout(0), fout(1), fout(2)], min(20)).resterend).toBe(5);
  });

  it("blokkeert na 5 fouten binnen 15 minuten, oplopend 1, 5, 15 en 60 minuten", () => {
    const reeks = (start: number) => [0, 1, 2, 3, 4].map((i) => fout(start + i * 0.1));
    expect(berekenStand(reeks(0), min(0.5)).geblokkeerdTot).toEqual(min(0.4 + 1));
    const twee = [...reeks(0), ...reeks(2)];
    expect(berekenStand(twee, min(2.5)).geblokkeerdTot).toEqual(min(2.4 + 5));
    const drie = [...twee, ...reeks(8)];
    expect(berekenStand(drie, min(8.5)).geblokkeerdTot).toEqual(min(8.4 + 15));
    const vier = [...drie, ...reeks(30)];
    expect(berekenStand(vier, min(30.5)).geblokkeerdTot).toEqual(min(30.4 + 60));
    const vijf = [...vier, ...reeks(100)];
    expect(berekenStand(vijf, min(100.5)).geblokkeerdTot).toEqual(min(100.4 + 60));
  });

  it("5 fouten verspreid over meer dan 15 minuten blokkeren niet", () => {
    const pogingen = [0, 4, 8, 12, 16].map(fout);
    expect(berekenStand(pogingen, min(16.1)).geblokkeerdTot).toBeNull();
  });

  it("een geslaagde poging zet alles terug", () => {
    const pogingen = [...[0, 1, 2, 3, 4].map((i) => fout(i * 0.1)), goed(2), fout(3), fout(3.1)];
    expect(berekenStand(pogingen, min(3.2))).toEqual({ geblokkeerdTot: null, resterend: 3 });
  });

  it("na 24 uur zonder fouten begint de wachttijd weer bij 1 minuut", () => {
    const reeks = (start: number) => [0, 1, 2, 3, 4].map((i) => fout(start + i * 0.1));
    const pogingen = [...reeks(0), ...reeks(2), ...reeks(3 + 24 * 60)];
    expect(berekenStand(pogingen, min(3 + 24 * 60 + 0.5)).geblokkeerdTot).toEqual(min(3 + 24 * 60 + 0.4 + 1));
  });

  it("blokkeert een IP-adres na 50 fouten in een uur (A4 punt 5)", () => {
    const fouten = Array.from({ length: 49 }, (_, i) => min(i));
    expect(ipGeblokkeerdTot(fouten, min(50))).toBeNull();
    fouten.push(min(49.5));
    expect(ipGeblokkeerdTot(fouten, min(50))).toEqual(min(49.5 + 60));
  });
});
