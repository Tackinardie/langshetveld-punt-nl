import { geldigeGebeurtenissen, stand, type GebeurtenisInvoer, type Gebeurtenisregel } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import {
  controleer,
  gebeurtenisVan,
  intrekking,
  invoerVan,
  kanVerloop,
  kiesWat,
  laatsteMinuut,
  LEEG,
  losVan,
  momenten,
  periodeklok,
  periodenaam,
  tekstVan,
  tijdlijn,
  tijdVan,
  wisselkeuzes,
  type Invoer,
  type Tijdlijnregel,
} from "./regels";

const w = { periodes: 2, minutenPerPeriode: 30 };
const NU = "2026-10-03T12:00:00.000Z";
let teller = 0;
const id = () => `n${++teller}`;
const g = (soort: Gebeurtenisregel["soort"], periode: number | null, seconde: number | null, extra: Partial<Gebeurtenisregel> = {}): Gebeurtenisregel => ({
  id: id(),
  soort,
  periode,
  seconde,
  tijdstip: NU,
  toestel: "A",
  spelerId: null,
  tweedeSpelerId: null,
  verwijstNaar: null,
  ...extra,
});
/** Zoals de server de bundel bewaart. */
const bewaard = (bundel: GebeurtenisInvoer[], toestel: string) =>
  bundel.map((x) => ({ periode: null, seconde: null, spelerId: null, tweedeSpelerId: null, verwijstNaar: null, ...x, toestel }) as Gebeurtenisregel);
const invoer = (deel: Partial<Invoer>): Invoer => ({ ...LEEG, ...deel });

describe("verloop invullen (C11)", () => {
  it("kan vanaf de aanvang en niet bij een afgelaste wedstrijd", () => {
    const nu = Date.parse(NU);
    expect(kanVerloop({ aanvang: "2026-10-03T08:30:00Z", status: "gepland" }, nu)).toBe(true);
    expect(kanVerloop({ aanvang: "2026-10-03T12:30:00Z", status: "gepland" }, nu)).toBe(false);
    expect(kanVerloop({ aanvang: "2026-10-03T08:30:00Z", status: "afgelast" }, nu)).toBe(false);
  });

  it("momenten: de rust alleen bij een wissel, ook met vier kwarten", () => {
    expect(momenten(2, false).map((m) => m.label)).toEqual(["1e", "2e"]);
    expect(momenten(2, true).map((m) => m.label)).toEqual(["1e", "Rust", "2e"]);
    expect(momenten(4, true)).toHaveLength(7);
    expect([periodenaam(2, 2), periodenaam(3, 4), periodenaam(1, 1)]).toEqual(["Tweede helft", "Derde kwart", "Wedstrijd"]);
    expect(kiesWat(invoer({ wat: "wissel", moment: "rust2", speler: "a", minuut: "" }), "kaart")).toMatchObject({ moment: "2", speler: "" });
  });

  it("de minuut wordt een plek op de wedstrijdklok, binnen de periode", () => {
    expect(tijdVan(invoer({ moment: "2", minuut: "14" }), [], w)).toEqual({ periode: 2, seconde: 840 });
    expect(tijdVan(invoer({ wat: "wissel", moment: "rust2" }), [], w)).toEqual({ periode: 2, seconde: 0 });
    for (const minuut of ["", "0", "31", "1,5"]) expect(tijdVan(invoer({ minuut }), [], w), minuut).toBeNull();
    // Live gespeeld: de eerste helft duurde langer, de tweede korter.
    const live = [g("periode_beeindigd", 1, 1870), g("periode_beeindigd", 2, 1750)];
    expect([laatsteMinuut(live, 1, w), laatsteMinuut(live, 2, w)]).toEqual([32, 30]);
    expect(tijdVan(invoer({ minuut: "32" }), live, w)).toEqual({ periode: 1, seconde: 1870 });
    expect(tijdVan(invoer({ moment: "2", minuut: "30" }), live, w)).toEqual({ periode: 2, seconde: 1750 });
  });

  it("een doelpunt mag zonder scorer; een kaart, blessure en wissel niet zonder speler", () => {
    const t = { periode: 1, seconde: 60 };
    expect(controleer(invoer({}), t, 30, null)).toEqual({});
    expect(controleer(invoer({}), null, 30, null).minuut).toContain("30");
    expect(controleer(invoer({ wat: "kaart" }), t, 30, null).speler).toBeTruthy();
    expect(controleer(invoer({ wat: "blessure" }), t, 30, null).speler).toBeTruthy();
    // Een keuze die op dit moment niet kan, telt als niet gekozen.
    expect(Object.keys(controleer(invoer({ wat: "wissel", speler: "c", tweede: "a" }), t, 30, { eruit: ["a", "b"], erin: ["c"] }))).toEqual(["speler", "tweede"]);
    expect(controleer(invoer({ wat: "wissel", speler: "a", tweede: "c" }), t, 30, { eruit: ["a", "b"], erin: ["c"] })).toEqual({});
  });

  it("heen en terug tussen formulier en gebeurtenis; nooit een toelichting bij een blessure (W3)", () => {
    const sleutel = { id: "x", tijdstip: NU };
    for (const i of [
      invoer({ moment: "2", minuut: "14", speler: "a", tweede: "b" }),
      invoer({ kant: "tegen", minuut: "8" }),
      invoer({ wat: "wissel", moment: "rust2", speler: "a", tweede: "b" }),
      invoer({ wat: "kaart", kleur: "rood", minuut: "3", speler: "a" }),
      invoer({ wat: "blessure", minuut: "3", speler: "a" }),
    ]) {
      const x = gebeurtenisVan(i, tijdVan(i, [], w)!, sleutel);
      expect(x).not.toHaveProperty("toelichting");
      expect(invoerVan(bewaard([x], "A")[0]!)).toEqual(i);
    }
    expect(invoerVan(g("notitie", 1, 60))).toBeNull();
  });

  it("de app legt het begin zelf vast, en bij Klaar het einde; wat er is blijft", () => {
    const begin = periodeklok([], w, false, id, NU);
    expect(begin.map((x) => [x.soort, x.periode])).toEqual([["periode_begonnen", 1], ["periode_begonnen", 2]]);
    const eind = periodeklok(bewaard(begin, "A"), w, true, id, NU);
    expect(eind.map((x) => [x.soort, x.periode, x.seconde])).toEqual([["periode_beeindigd", 1, 1800], ["periode_beeindigd", 2, 1800]]);
    expect(periodeklok([...bewaard(begin, "A"), ...bewaard(eind, "A")], w, true, id, NU)).toEqual([]);
  });

  it("intrekken neemt samengevoegde gebeurtenissen mee, zodat de stand klopt", () => {
    const a = g("doelpunt_voor", 1, 300);
    const b = g("doelpunt_voor", 1, 310, { toestel: "B", tijdstip: "2026-10-03T12:00:10.000Z" });
    const weg = bewaard(intrekking([a, b], a.id, id, NU), "A");
    expect(weg).toHaveLength(2);
    expect(stand(geldigeGebeurtenissen([a, b, ...weg]).geldig, 2).voor).toBe(0);
  });

  it("een tweede doelpunt in dezelfde minuut vanaf een ander toestel telt mee", () => {
    const a = g("doelpunt_voor", 1, 480);
    const nieuw = gebeurtenisVan(invoer({ minuut: "8" }), { periode: 1, seconde: 480 }, { id: "nieuw", tijdstip: "2026-10-03T13:00:00.000Z" });
    const zelfde = losVan([a], [nieuw], "A", id, NU);
    expect(zelfde).toHaveLength(1);
    const ander = losVan([a], [nieuw], "B", id, NU);
    expect(ander.at(-1)).toMatchObject({ soort: "niet_samenvoegen", verwijstNaar: "nieuw" });
    expect(stand(geldigeGebeurtenissen([a, ...bewaard(ander, "B")]).geldig, 2).voor).toBe(2);
  });

  it("wisselen kan alleen met het veld en de bank van dat moment", () => {
    const lijst = [g("wissel", 1, 900, { spelerId: "a", tweedeSpelerId: "c" }), g("rode_kaart", 2, 60, { spelerId: "b" })];
    const op = (periode: number, seconde: number) => wisselkeuzes(["a", "b"], ["a", "b", "c", "d"], lijst, { id: "", periode, seconde, tijdstip: "9999-12-31T00:00:00Z" });
    expect(op(1, 600)).toEqual({ eruit: ["a", "b"], erin: ["c", "d"] });
    expect(op(1, 900)).toEqual({ eruit: ["b", "c"], erin: ["a", "d"] });
    expect(op(2, 120)).toEqual({ eruit: ["c"], erin: ["a", "d"] });
  });
});

describe("tijdlijn (C11, C12)", () => {
  const r = (soort: Tijdlijnregel["soort"], periode: number | null, extra: Partial<Tijdlijnregel> = {}): Tijdlijnregel => ({
    id: id(),
    soort,
    periode,
    seconde: 60,
    speler: null,
    tweede: null,
    soortnaam: null,
    toelichting: null,
    ...extra,
  });

  it("de stand na elk doelpunt en per helft, als thuis – uit", () => {
    const regels = [r("periode_begonnen", 1), r("doelpunt_tegen", 1), r("doelpunt_voor", 1), r("wissel", 2), r("doelpunt_voor", 2)];
    const thuis = tijdlijn(regels, { ...w, thuisUit: "thuis" });
    expect(thuis.map((d) => [d.naam, d.stand, d.regels.map((x) => x.stand)])).toEqual([
      ["Eerste helft", "1 – 1", ["0 – 1", "1 – 1"]],
      ["Tweede helft", "1 – 0", [null, "2 – 1"]],
    ]);
    expect(tijdlijn(regels, { ...w, thuisUit: "uit" })[1]!.regels[1]!.stand).toBe("1 – 2");
  });

  it("teksten", () => {
    const t = (x: Tijdlijnregel) => tekstVan(x, "De Waterkant", "VV Rietveld");
    expect(t(r("doelpunt_voor", 1, { speler: "Noor", tweede: "Daan" }))).toEqual({ tekst: "Doelpunt Noor", klein: "Assist Daan" });
    expect(t(r("doelpunt_voor", 1)).tekst).toBe("Doelpunt De Waterkant");
    expect(t(r("doelpunt_tegen", 1, { speler: "Bram" }))).toEqual({ tekst: "Doelpunt VV Rietveld", klein: "Eigen doelpunt Bram" });
    expect(t(r("wissel", 1, { speler: "Daan", tweede: "Mees" }))).toEqual({ tekst: "Mees erin", klein: "Daan eruit" });
    expect(t(r("blessure", 1, { speler: "Sem", toelichting: "mag er niet staan" }))).toEqual({ tekst: "Blessure Sem", klein: null });
    expect(t(r("eigen", 1, { soortnaam: "Balverovering", speler: "Sem" })).tekst).toBe("Balverovering Sem");
  });
});
