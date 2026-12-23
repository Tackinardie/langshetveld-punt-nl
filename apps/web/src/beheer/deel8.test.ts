import { describe, expect, it } from "vitest";
import { HOOFDMENU } from "./menu";
import {
  analyseQuery,
  geldigeFilters,
  labelstap,
  percentageTekst,
  schaal,
  DOORSTROOMKOLOMMEN,
  seizoenKeuzeTekst,
  TEAMKOLOMMEN,
  voorlopigTekst,
  sorteerTeams,
  spelvormTekst,
  TABBLADEN,
  tabVan,
  tooltipTekst,
  verschilTekst,
  type BezettingTeam,
} from "./analyse/regels";

const team = (naam: string, t: Partial<BezettingTeam> = {}): BezettingTeam => ({
  id: naam,
  naam,
  spelvorm: 6,
  vast: 10,
  invallers: 0,
  verschil: 4,
  coach: true,
  overigeStaf: 1,
  ...t,
});

describe("Analyse: tabbladen", () => {
  it("zeven tabbladen, de laatste vijf pas vanaf fase 2", () => {
    expect(TABBLADEN.map((t) => t.label)).toEqual(["Bezetting", "Doorstroom", "Ranglijst", "Speeltijd", "Aanwezigheid", "Resultaten", "Ontwikkeling"]);
    expect(TABBLADEN.filter((t) => t.fase2).map((t) => t.sleutel)).toEqual(["ranglijst", "speeltijd", "aanwezigheid", "resultaten", "ontwikkeling"]);
    expect(TABBLADEN.every((t) => !t.fase2 || t.fase2.titel === "Beschikbaar zodra de coach-app in gebruik is")).toBe(true);
  });

  it("zonder tabblad in het adres Bezetting; een onbekend tabblad bestaat niet", () => {
    expect(tabVan(undefined)?.sleutel).toBe("bezetting");
    expect(tabVan("doorstroom")?.sleutel).toBe("doorstroom");
    expect(tabVan("bestaat-niet")).toBeNull();
  });

  it("Analyse is een echt scherm vanaf deel 8", () => {
    expect(HOOFDMENU.find((m) => m.pad === "/beheer/analyse")?.deel).toBe(8);
  });
});

describe("Analyse: teksten", () => {
  it("verschil met plus of echt minteken", () => {
    expect(verschilTekst(6)).toBe("+6");
    expect(verschilTekst(0)).toBe("0");
    expect(verschilTekst(-2)).toBe("−2");
  });

  it("spelvorm en percentage", () => {
    expect(spelvormTekst(8)).toBe("8-tegen-8");
    expect(percentageTekst(95)).toBe("95%");
    expect(percentageTekst(null)).toBe("—");
  });

  it("tooltip van een staaf", () => {
    expect(tooltipTekst({ geboortejaar: 2016, leeftijdscategorie: "O11", jongens: 29, meisjes: 15, onbekend: 1, totaal: 45 })).toEqual({
      kop: "2016 · O11 · 45 spelers",
      verdeling: "Jongens 29 · Meisjes 15 · Onbekend 1",
    });
  });
});

describe("Analyse: teamtabel sorteren", () => {
  const teams = [team("JO10-1", { verschil: 7 }), team("JO9-3", { coach: false, verschil: 5 }), team("JO12-1", { verschil: -2, spelvorm: 8 })];

  it("op naam natuurlijk: JO9 vóór JO10", () => {
    expect(sorteerTeams(teams, { kolom: "naam", oplopend: true }).map((t) => t.naam)).toEqual(["JO9-3", "JO10-1", "JO12-1"]);
  });

  it("op verschil aflopend en op coach (zonder coach eerst bij oplopend)", () => {
    expect(sorteerTeams(teams, { kolom: "verschil", oplopend: false }).map((t) => t.naam)).toEqual(["JO10-1", "JO9-3", "JO12-1"]);
    expect(sorteerTeams(teams, { kolom: "coach", oplopend: true })[0]?.naam).toBe("JO9-3");
  });

  it("gelijke waarden op naam, en de invoer blijft ongewijzigd", () => {
    const kopie = [...teams];
    expect(sorteerTeams(teams, { kolom: "staf", oplopend: true }).map((t) => t.naam)).toEqual(["JO9-3", "JO10-1", "JO12-1"]);
    expect(teams).toEqual(kopie);
  });
});

describe("Analyse: grafiek", () => {
  it("nette bovengrens van de y-as", () => {
    expect(schaal(45)).toEqual({ top: 50, stap: 10 });
    expect(schaal(39)).toEqual({ top: 40, stap: 10 });
    expect(schaal(7)).toEqual({ top: 8, stap: 2 });
    expect(schaal(0)).toEqual({ top: 10, stap: 2 });
  });

  it("hooguit zestien jaartallen op de as", () => {
    expect(labelstap(6)).toBe(1);
    expect(labelstap(16)).toBe(1);
    expect(labelstap(30)).toBe(2);
    expect(labelstap(45)).toBe(5);
  });
});

describe("Analyse: filters", () => {
  const keuzes = {
    lichtingen: [{ id: "l1" }],
    categorieen: [{ id: "JO9" }, { id: "JO10" }],
    teams: [
      { id: "t1", categorie: "JO9" },
      { id: "t2", categorie: "JO10" },
    ],
  };

  it("query met alleen ingevulde filters en extra's", () => {
    expect(analyseQuery("s1", { lichting: "l1", categorie: null, team: null })).toBe("?seizoen=s1&lichting=l1");
    expect(analyseQuery(null, {}, { geboortejaar: 2016, doorstroom: undefined })).toBe("?geboortejaar=2016");
    expect(analyseQuery(null, {})).toBe("");
  });

  it("onthouden filters die niet meer bestaan vallen terug op Alle", () => {
    expect(geldigeFilters({ lichting: "weg", categorie: "JO9", team: "t1" }, keuzes)).toEqual({ lichting: null, categorie: "JO9", team: "t1" });
    expect(geldigeFilters({ lichting: "l1", categorie: "JO13", team: null }, keuzes)).toEqual({ lichting: "l1", categorie: null, team: null });
  });

  it("een team buiten de gekozen categorie valt weg", () => {
    expect(geldigeFilters({ lichting: null, categorie: "JO9", team: "t2" }, keuzes).team).toBeNull();
    expect(geldigeFilters({ lichting: null, categorie: null, team: "t2" }, keuzes).team).toBe("t2");
  });
});

describe("Analyse: uitleg en seizoen in voorbereiding", () => {
  it("elke kolom van de teamtabel en van Doorstroom heeft uitleg", () => {
    for (const k of [...TEAMKOLOMMEN, ...DOORSTROOMKOLOMMEN]) expect(k.uitleg.length, k.label).toBeGreaterThan(20);
  });
  it("de seizoenkeuze noemt de status, behalve bij het actieve seizoen", () => {
    expect(seizoenKeuzeTekst({ naam: "2027-2028", status: "in_voorbereiding" })).toBe("2027-2028 (in voorbereiding)");
    expect(seizoenKeuzeTekst({ naam: "2026-2027", status: "actief" })).toBe("2026-2027");
  });
  it("de voorlopige cijfers krijgen per tabblad een eigen uitleg", () => {
    expect(voorlopigTekst("doorstroom", "2027-2028")).toContain("telt nog niet als vertrokken");
    expect(voorlopigTekst("bezetting", "2027-2028")).toContain("Seizoen 2027-2028 is nog niet geactiveerd");
  });
});
