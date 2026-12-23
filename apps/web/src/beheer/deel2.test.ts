import { describe, expect, it } from "vitest";
import { blokkenVoor, bezettingskeuzes, kolommen } from "./club/Accommodaties";
import { binnenBeeld, middenvak } from "../componenten/bijsnijden";
import { categoriesleutel, categorieVanSleutel, lichtingenMetHeren, lichtingenVan, omschrijvingVan } from "./club/Lichtingen";
import { binnenVlak, maat, plekkenVoor, VLAK } from "./club/plattegrond";
import { opdelingTekst } from "./club/teksten";
import { wijzigingenVan } from "./gegevens";
import { MAX_GROEPEN, menustippen, relatieveTijd, signaaldoel, signaaltekst, tegels } from "./overzicht/Overzicht";

describe("Overzicht (S06)", () => {
  it("relatieve tijd: nu, minuten, uren, gisteren, dagen", () => {
    const nu = new Date("2026-12-19T15:00:00");
    expect(relatieveTijd("2026-12-19T14:59:40", nu)).toBe("nu");
    expect(relatieveTijd("2026-12-19T14:50:00", nu)).toBe("10 min");
    expect(relatieveTijd("2026-12-19T14:00:00", nu)).toBe("1 uur");
    expect(relatieveTijd("2026-12-19T09:00:00", nu)).toBe("6 uur");
    expect(relatieveTijd("2026-12-18T23:00:00", nu)).toBe("gisteren");
    expect(relatieveTijd("2026-12-16T12:00:00", nu)).toBe("3 dagen");
  });

  it("kerncijfers met subregel en aandacht", () => {
    const [spelers, teams, staf, uitnodigingen] = tegels({
      spelers: { metTeam: 320, zonderTeam: 14 },
      teams: { actief: 18, zonderCoach: 0 },
      staf: { stafleden: 45, zonderRol: 3 },
      uitnodigingen: { totaal: 5, verlopen: 2 },
    });
    expect(spelers).toMatchObject({ getal: 320, sub: "14 zonder team", aandacht: true, pad: "/beheer/spelers?filter=zonder_team" });
    expect(teams).toMatchObject({ sub: "Elk team heeft een coach", aandacht: false });
    expect(staf).toMatchObject({ sub: "3 zonder rol in een team", aandacht: false });
    expect(uitnodigingen).toMatchObject({ sub: "2 verlopen", aandacht: true });
  });

  it("nieuwe club: nog geen spelers en teams, alleen jij", () => {
    const t = tegels({
      spelers: { metTeam: 0, zonderTeam: 0 },
      teams: { actief: 0, zonderCoach: 0 },
      staf: { stafleden: 1, zonderRol: 1 },
      uitnodigingen: { totaal: 0, verlopen: 0 },
    });
    expect(t.map((x) => x.sub)).toEqual(["Nog geen spelers", "Nog geen teams", "Alleen jij", "Geen openstaande"]);
  });

  it("signaaltekst enkelvoud en meervoud", () => {
    expect(signaaltekst({ soort: "team_zonder_coach", aantal: 1 })).toBe("team zonder coach");
    expect(signaaltekst({ soort: "team_zonder_coach", aantal: 2 })).toBe("teams zonder coach");
    expect(signaaltekst({ soort: "speler_past_niet", aantal: 3 })).toBe("spelers passen niet in leeftijdsklasse");
  });

  it("signalen gaan naar het juiste scherm", () => {
    expect(signaaldoel("team_zonder_coach", "t1").pad).toBe("/beheer/teams/t1/staf");
    expect(signaaldoel("speler_zonder_team", null).pad).toBe("/beheer/spelers?filter=zonder_team");
    expect(signaaldoel("clubprofiel_onvolledig", null).pad).toBe("/beheer/club/huisstijl");
    expect(signaaldoel("uitnodiging_verlopen", "u1").pad).toBe("/beheer/staf/uitnodigingen");
    expect(MAX_GROEPEN).toBe(8);
  });

  it("stip in de menubalk alleen bij Aandacht", () => {
    const s = menustippen([
      { soort: "speler_zonder_team", ernst: "aandacht" },
      { soort: "mogelijk_dubbel", ernst: "info" },
      { soort: "clubprofiel_onvolledig", ernst: "info" },
      { soort: "uitnodiging_verlopen", ernst: "aandacht" },
    ]);
    expect([...s].sort()).toEqual(["/beheer/spelers", "/beheer/staf"]);
  });
});

describe("Formulier met versie (B5)", () => {
  it("telt alleen echte wijzigingen", () => {
    const bron = { naam: "v.v. De Waterkant", korteNaam: null as string | null, rollen: ["coach", "trainer"] };
    expect(wijzigingenVan(bron, {})).toEqual({});
    expect(wijzigingenVan(bron, { naam: "v.v. De Waterkant" })).toEqual({});
    expect(wijzigingenVan(bron, { korteNaam: "Waterkant" })).toEqual({ korteNaam: "Waterkant" });
    expect(wijzigingenVan(bron, { rollen: ["coach", "trainer"] })).toEqual({});
    expect(wijzigingenVan(bron, { rollen: ["coach"] })).toEqual({ rollen: ["coach"] });
  });
});

describe("Logo bijsnijden (S30)", () => {
  it("begint met het grootste vierkant in het midden", () => {
    expect(middenvak(300, 200)).toEqual({ x: 50, y: 0, grootte: 200 });
    expect(middenvak(200, 500)).toEqual({ x: 0, y: 150, grootte: 200 });
  });
  it("houdt het vak binnen het beeld", () => {
    expect(binnenBeeld({ x: 250, y: -5, grootte: 100 }, 300, 200)).toEqual({ x: 200, y: 0, grootte: 100 });
    expect(binnenBeeld({ x: 0, y: 0, grootte: 999 }, 300, 200)).toEqual({ x: 0, y: 0, grootte: 200 });
  });
});

describe("Plattegrond (S08)", () => {
  it("een gedraaid veld wisselt breedte en hoogte", () => {
    const recht = maat("heel", 0);
    const gedraaid = maat("heel", 90);
    expect(recht.b).toBeCloseTo(270);
    expect(gedraaid.b).toBeCloseTo(recht.h);
  });
  it("een veld blijft op het vlak", () => {
    const p = binnenVlak({ x: 0, y: 1, draaiing: 0 }, "heel");
    const { b, h } = maat("heel", 0);
    expect(p.x * VLAK.breedte - b / 2).toBeGreaterThanOrEqual(0);
    expect(p.y * VLAK.hoogte + h / 2).toBeLessThanOrEqual(VLAK.hoogte);
  });
  it("velden zonder plek komen naast elkaar linksboven, opgeslagen plekken blijven", () => {
    const m = plekkenVoor([
      { id: "a", afmeting: "heel", positieX: null, positieY: null, draaiing: null },
      { id: "b", afmeting: "kwart", positieX: null, positieY: null, draaiing: null },
      { id: "c", afmeting: "half", positieX: 0.5, positieY: 0.8, draaiing: 90 },
    ]);
    expect(m.get("a")!.x).toBeLessThan(m.get("b")!.x);
    expect(m.get("a")!.y).toBeLessThan(0.5);
    expect(m.get("c")).toMatchObject({ x: 0.5, draaiing: 90 });
  });
  it("opdeling als tekst", () => {
    expect(opdelingTekst("niet", [])).toBe("Niet opgedeeld");
    expect(opdelingTekst("helften", [{ naam: "2A" }, { naam: "2B" }])).toBe("2 helften: 2A, 2B");
    expect(opdelingTekst("kwarten", [{ naam: "3A" }, { naam: "3B" }, { naam: "3C" }, { naam: "3D" }])).toBe("4 kwarten: 3A t/m 3D");
  });
});

describe("Bezetting (S08)", () => {
  const velden = [
    { id: "v1", naam: "Veld 1", opdeling: "niet" as const, deelvelden: [] },
    { id: "v2", naam: "Veld 2", opdeling: "helften" as const, deelvelden: [{ letter: "A" as const, naam: "2A" }, { letter: "B" as const, naam: "2B" }] },
  ];
  it("keuzes per veld of deelveld", () => {
    expect(bezettingskeuzes(velden).map((k) => k.naam)).toEqual(["Veld 1", "2A", "2B"]);
  });
  it("een blok op het hele veld telt voor elk deelveld", () => {
    const blokken = [
      { veldId: "v2", deelveld: null, id: 1 },
      { veldId: "v2", deelveld: "A", id: 2 },
      { veldId: "v2", deelveld: "B", id: 3 },
      { veldId: "v1", deelveld: null, id: 4 },
    ];
    expect(blokkenVoor(blokken, { veldId: "v2", deelveld: "A" }).map((b) => b.id)).toEqual([1, 2]);
  });
  it("overlappende blokken naast elkaar", () => {
    const a = { begintijd: "17:30", eindtijd: "18:45" };
    const b = { begintijd: "17:30", eindtijd: "18:30" };
    const c = { begintijd: "20:00", eindtijd: "21:30" };
    const k = kolommen([a, b, c]);
    expect(k.get(a)).toEqual({ kolom: 0, van: 2 });
    expect(k.get(b)).toEqual({ kolom: 1, van: 2 });
    expect(k.get(c)).toEqual({ kolom: 0, van: 1 });
  });
});

describe("Lichtingen (S27)", () => {
  it("categorie heen en terug", () => {
    for (const c of [
      { categorie: "JO" as const, leeftijdsklasse: 11 },
      { categorie: "heren" as const },
      { categorie: "veteranen" as const, veteranencategorieId: "0f8fad5b-d9cb-469f-a165-70867728950e" },
    ]) {
      expect(categorieVanSleutel(categoriesleutel(c))).toEqual(c);
    }
  });
  it("omschrijving zoals in het ontwerp", () => {
    const jeugd = [7, 8, 9, 10, 11, 12].flatMap((n) => [
      { categorie: "JO", leeftijdsklasse: n, veteranencategorieId: null, naam: `JO${n}` },
      { categorie: "MO", leeftijdsklasse: n, veteranencategorieId: null, naam: `MO${n}` },
    ]);
    expect(omschrijvingVan({ categorieen: jeugd })).toBe("JO en MO 7 t/m 12");
  });
});

describe("Eigen veteranencategorie in een lichting (S26)", () => {
  const cat = (categorie: string, veteranencategorieId: string | null = null) => ({ categorie, leeftijdsklasse: null, veteranencategorieId, naam: categorie });
  const lijst = [
    { id: "s", naam: "Senioren", status: "actief" as const, categorieen: [cat("heren"), cat("veteranen", "v35")] },
    { id: "g", naam: "G-voetbal", status: "actief" as const, categorieen: [cat("G")] },
    { id: "o", naam: "Oud", status: "gearchiveerd" as const, categorieen: [cat("heren"), cat("veteranen", "v45")] },
  ];
  it("stelt de actieve lichtingen met Heren voor", () => {
    expect(lichtingenMetHeren(lijst)).toEqual(["s"]);
  });
  it("noemt de actieve lichtingen van een categorie", () => {
    expect(lichtingenVan(lijst, "v35")).toEqual(["Senioren"]);
    expect(lichtingenVan(lijst, "v45")).toEqual([]);
  });
});
