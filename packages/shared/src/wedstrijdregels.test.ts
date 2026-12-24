import { describe, expect, it } from "vitest";
import { geldigeGebeurtenissen, geplandEinde, onmogelijkeWissels, opHetVeld, seizoensresultaat, speelduur, speeltijd, spelerstatistiek, stand, wedstrijdminuut, type Gebeurtenisregel } from "./wedstrijdregels.js";

let teller = 0;
const BEGIN = Date.parse("2027-03-13T09:00:00Z");

/** Een gebeurtenis op toestel A, met het tijdstip afgeleid van periode en seconde (30 min per periode). */
function g(
  soort: Gebeurtenisregel["soort"],
  periode: number | null,
  seconde: number | null,
  extra: Partial<Gebeurtenisregel> = {},
): Gebeurtenisregel {
  teller++;
  const t = BEGIN + ((periode ?? 1) - 1) * 35 * 60_000 + (seconde ?? 0) * 1000;
  return {
    id: `g${String(teller).padStart(3, "0")}`,
    soort,
    periode,
    seconde,
    tijdstip: new Date(t).toISOString(),
    toestel: "A",
    spelerId: null,
    tweedeSpelerId: null,
    verwijstNaar: null,
    ...extra,
  };
}

describe("geldige gebeurtenissen", () => {
  it("een intrekking haalt de gebeurtenis weg; een ingetrokken intrekking niet", () => {
    const doel = g("doelpunt_voor", 1, 100);
    const uit = g("ingetrokken", 1, 105, { verwijstNaar: doel.id });
    expect(geldigeGebeurtenissen([doel, uit]).geldig).toEqual([]);
    const terug = g("ingetrokken", 1, 110, { verwijstNaar: uit.id });
    expect(geldigeGebeurtenissen([doel, uit, terug]).geldig.map((x) => x.id)).toEqual([doel.id]);
  });

  it("W5: hetzelfde doelpunt van twee toestellen binnen 20 seconden telt één keer, met de scorer", () => {
    const a = g("doelpunt_voor", 1, 300);
    const b = g("doelpunt_voor", 1, 312, { toestel: "B", spelerId: "noor" });
    const r = geldigeGebeurtenissen([a, b]);
    expect(r.geldig).toHaveLength(1);
    expect(r.geldig[0]).toMatchObject({ id: a.id, spelerId: "noor" });
    expect(r.samengevoegd.get(b.id)).toBe(a.id);
  });

  it("W5: niet samenvoegen bij hetzelfde toestel, na 20 seconden, of als de coach het terugdraait", () => {
    const a = g("doelpunt_voor", 1, 300);
    const zelfdeToestel = g("doelpunt_voor", 1, 305);
    const laat = g("doelpunt_voor", 1, 330, { toestel: "B" });
    expect(geldigeGebeurtenissen([a, zelfdeToestel, laat]).geldig).toHaveLength(3);
    const b = g("doelpunt_voor", 1, 310, { toestel: "B" });
    const splits = g("niet_samenvoegen", 2, 0, { verwijstNaar: b.id });
    expect(geldigeGebeurtenissen([a, b, splits]).geldig).toHaveLength(2);
  });

  it("W5: dezelfde wissel of kaart binnen 60 seconden telt één keer; een andere speler niet", () => {
    const w1 = g("wissel", 1, 600, { spelerId: "daan", tweedeSpelerId: "sem" });
    const w2 = g("wissel", 1, 640, { toestel: "B", spelerId: "daan", tweedeSpelerId: "sem" });
    const k1 = g("gele_kaart", 1, 700, { spelerId: "lars" });
    const k2 = g("gele_kaart", 1, 710, { toestel: "B", spelerId: "noor" });
    expect(geldigeGebeurtenissen([w1, w2, k1, k2]).geldig.map((x) => x.id)).toEqual([w1.id, k1.id, k2.id]);
  });

  it("van de start van een periode telt de vroegste", () => {
    const a = g("periode_begonnen", 1, 0, { tijdstip: "2027-03-13T09:00:05Z", toestel: "B" });
    const b = g("periode_begonnen", 1, 0, { tijdstip: "2027-03-13T09:00:00Z" });
    expect(geldigeGebeurtenissen([a, b]).geldig.map((x) => x.id)).toEqual([b.id]);
  });
});

describe("stand", () => {
  it("telt doelpunten voor en tegen, ook per periode", () => {
    const lijst = [g("doelpunt_voor", 1, 60), g("doelpunt_tegen", 2, 90), g("doelpunt_voor", 2, 120)];
    expect(stand(lijst, 2)).toEqual({
      voor: 2,
      tegen: 1,
      perPeriode: [
        { periode: 1, voor: 1, tegen: 0 },
        { periode: 2, voor: 1, tegen: 1 },
      ],
    });
  });
});

describe("resultaten over het seizoen (TAB-ANA-01)", () => {
  const s = (...perPeriode: [number, number][]) => ({
    voor: perPeriode.reduce((n, [v]) => n + v, 0),
    tegen: perPeriode.reduce((n, [, t]) => n + t, 0),
    perPeriode: perPeriode.map(([voor, tegen], i) => ({ periode: i + 1, voor, tegen })),
  });

  it("telt gewonnen, gelijk, verloren en de doelpunten per helft", () => {
    expect(seizoensresultaat([s([1, 1], [2, 1]), s([0, 0], [1, 1]), s([1, 2], [1, 1])])).toEqual({
      gespeeld: 3, gewonnen: 1, gelijk: 1, verloren: 1, voor: 6, tegen: 6,
      perPeriode: [{ periode: 1, voor: 2, tegen: 3 }, { periode: 2, voor: 4, tegen: 3 }],
    });
  });

  it("alleen kwarten blijven kwarten; samen met helften worden het helften", () => {
    const kwarten = s([1, 0], [2, 0], [3, 0], [4, 1]);
    expect(seizoensresultaat([kwarten]).perPeriode.map((p) => p.voor)).toEqual([1, 2, 3, 4]);
    expect(seizoensresultaat([kwarten, s([1, 1], [0, 0])]).perPeriode).toEqual([{ periode: 1, voor: 4, tegen: 1 }, { periode: 2, voor: 7, tegen: 1 }]);
  });

  it("een wedstrijd zonder helften telt wel in de stand; zonder wedstrijden is alles nul", () => {
    expect(seizoensresultaat([s([3, 1]), s([1, 0], [0, 0])])).toMatchObject({ gewonnen: 2, voor: 4, perPeriode: [{ voor: 1 }, { voor: 0 }] });
    expect(seizoensresultaat([s([3, 1])]).perPeriode).toEqual([]);
    expect(seizoensresultaat([])).toMatchObject({ gespeeld: 0, voor: 0, perPeriode: [] });
  });
});

describe("speeltijd", () => {
  const basis = ["daan", "lars"];

  it("rekent uit opstelling en wissels, over de periodes heen", () => {
    const lijst = geldigeGebeurtenissen([
      g("periode_begonnen", 1, 0),
      g("wissel", 1, 600, { spelerId: "lars", tweedeSpelerId: "sem" }),
      g("periode_beeindigd", 1, 1800),
      g("wissel", 2, 0, { spelerId: "daan", tweedeSpelerId: "lars" }),
      g("periode_begonnen", 2, 0),
      g("rode_kaart", 2, 900, { spelerId: "sem" }),
      g("periode_beeindigd", 2, 1800),
    ]).geldig;
    const r = speeltijd(basis, lijst, 2);
    expect(Object.fromEntries(r.seconden)).toEqual({ daan: 1800, lars: 600 + 1800, sem: 1200 + 900 });
    expect(r.opVeld).toEqual(["lars"]);
    expect([r.periode, r.periodeBeeindigd]).toEqual([2, true]);
  });

  it("een periode die nog loopt telt tot nu", () => {
    const lijst = geldigeGebeurtenissen([g("periode_begonnen", 1, 0)]).geldig;
    const r = speeltijd(basis, lijst, 2, { periode: 1, seconde: 420 });
    expect(Object.fromEntries(r.seconden)).toEqual({ daan: 420, lars: 420 });
    expect(r.periodeBeeindigd).toBe(false);
  });

  it("de speelduur telt wat echt gespeeld is, ook met extra tijd en een rode kaart", () => {
    const lijst = [g("periode_begonnen", 1, 0), g("rode_kaart", 1, 300, { spelerId: "daan" }), g("periode_beeindigd", 1, 1860), g("periode_begonnen", 2, 0), g("periode_beeindigd", 2, 1800)];
    expect(speelduur(lijst, 2)).toBe(3660);
    expect(speelduur([], 2)).toBe(0);
  });

  it("zonder start van de wedstrijd is er nog geen speeltijd", () => {
    expect(Object.fromEntries(speeltijd(basis, [], 2).seconden)).toEqual({ daan: 0, lars: 0 });
  });
});

describe("spelerstatistiek", () => {
  it("doelpunten, assists, eigen doelpunten en kaarten", () => {
    const r = spelerstatistiek([
      g("doelpunt_voor", 1, 10, { spelerId: "noor", tweedeSpelerId: "daan" }),
      g("doelpunt_tegen", 1, 20, { spelerId: "lars" }),
      g("gele_kaart", 1, 30, { spelerId: "noor" }),
    ]);
    expect(r.get("noor")).toEqual({ doelpunten: 1, assists: 0, eigenDoelpunten: 0, geleKaarten: 1, rodeKaarten: 0 });
    expect(r.get("daan")?.assists).toBe(1);
    expect(r.get("lars")?.eigenDoelpunten).toBe(1);
  });
});

describe("achteraf invullen (C11)", () => {
  const wissel = (periode: number, seconde: number, eruit: string, erin: string) => g("wissel", periode, seconde, { spelerId: eruit, tweedeSpelerId: erin });
  const moment = (periode: number, seconde: number) => ({ id: "nieuw", periode, seconde, tijdstip: "2027-04-01T00:00:00Z" });
  const op = (x: { veld: Set<string> }) => [...x.veld].sort().join("");

  it("de doorlopende minuut, met de rust en de extra tijd", () => {
    const m = (soort: Gebeurtenisregel["soort"], periode: number | null, seconde: number | null) => wedstrijdminuut({ soort, periode, seconde }, 30);
    expect([m("doelpunt_voor", 1, 480), m("doelpunt_voor", 1, 481), m("doelpunt_voor", 2, 840), m("wissel", 2, 0)]).toEqual(["8'", "9'", "44'", "Rust"]);
    expect([m("doelpunt_voor", 2, 0), m("wissel", 1, 0), m("doelpunt_voor", 1, 1860), m("notitie", null, null)]).toEqual(["31'", "1'", "30+1'", ""]);
  });

  it("wie er op het veld staat vlak voor een moment", () => {
    const lijst = [wissel(1, 900, "a", "c"), wissel(2, 0, "c", "a"), g("rode_kaart", 2, 600, { spelerId: "b" })];
    expect(op(opHetVeld(["a", "b"], lijst, moment(1, 600)))).toBe("ab");
    expect(op(opHetVeld(["a", "b"], lijst, moment(1, 900)))).toBe("bc");
    expect(op(opHetVeld(["a", "b"], lijst, moment(2, 0)))).toBe("ab");
    const na = opHetVeld(["a", "b"], lijst, moment(2, 900));
    expect([op(na), [...na.eraf]]).toEqual(["a", ["b"]]);
    // Bij het wijzigen telt de gebeurtenis zelf niet mee.
    expect(op(opHetVeld(["a", "b"], lijst, lijst[0]!))).toBe("ab");
  });

  it("een wissel die door het weghalen van een eerdere niet meer kan, valt op", () => {
    const eerste = wissel(1, 900, "a", "c");
    const tweede = wissel(2, 0, "c", "a");
    expect(onmogelijkeWissels(["a", "b"], [eerste, tweede]).size).toBe(0);
    expect([...onmogelijkeWissels(["a", "b"], [tweede])]).toEqual([tweede.id]);
    expect(onmogelijkeWissels([], [tweede]).size).toBe(0);
    const rood = g("rode_kaart", 1, 60, { spelerId: "b" });
    const terug = wissel(1, 120, "a", "b");
    expect([...onmogelijkeWissels(["a", "b"], [rood, terug])]).toEqual([terug.id]);
  });

  it("het geplande einde telt de rust mee", () => {
    expect(new Date(geplandEinde({ aanvang: "2027-03-13T09:00:00Z", periodes: 2, minutenPerPeriode: 30 })).toISOString()).toBe("2027-03-13T10:15:00.000Z");
  });
});
