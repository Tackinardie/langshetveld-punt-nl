import { describe, expect, it } from "vitest";
import {
  aantalGewijzigd,
  einddatumVerplicht,
  lopendSeizoen,
  nieuweRegelinvoer,
  nietActief,
  openBeheerders,
  regelsTekst,
  verschillen,
  volgendSeizoen,
  vorigeStandaard,
  type Clubrij,
  type Regel,
  type Standaard,
} from "./regels";

const regel = (categorie: Regel["categorie"], r: Partial<Regel> = {}): Regel => ({
  id: categorie,
  categorie,
  spelvorm: 6,
  periodes: 2,
  minutenPerPeriode: 25,
  timeOut: true,
  wisselregel: "doorlopend",
  maxWissels: null,
  veldafmeting: "kwart",
  bronUrl: null,
  versie: "1",
  ...r,
});

const club = (status: Clubrij["status"], beheerders: Clubrij["clubbeheerders"][number]["status"][] = []): Clubrij =>
  ({
    id: status,
    naam: "v.v. De Waterkant",
    plaats: "Riverdam",
    status,
    clubbeheerders: beheerders.map((s, i) => ({ accountId: String(i), naam: "Kees Bakker", email: "kees.bakker@voorbeeld.nl", status: s, laatstIngelogdOp: null })),
  }) as unknown as Clubrij;

const standaard = (seizoen: string, status: Standaard["status"] = "gepubliceerd"): Standaard => ({ id: seizoen, seizoen, status, gepubliceerdOp: null, regels: 16 });

describe("Platform: seizoenen", () => {
  it("bepaalt het lopende seizoen vanaf 1 juli", () => {
    expect(lopendSeizoen("2026-06-30")).toBe("2025-2026");
    expect(lopendSeizoen("2026-07-01")).toBe("2026-2027");
    expect(lopendSeizoen("2026-12-19")).toBe("2026-2027");
  });
  it("geeft het volgende seizoen", () => {
    expect(volgendSeizoen("2026-2027")).toBe("2027-2028");
  });
});

describe("Platform: clubs", () => {
  it("einddatum verplicht bij Proef en Opgezegd", () => {
    expect(einddatumVerplicht("proef")).toBe(true);
    expect(einddatumVerplicht("opgezegd")).toBe(true);
    expect(einddatumVerplicht("pilot")).toBe(false);
    expect(einddatumVerplicht("actief")).toBe(false);
  });
  it("telt clubs met een clubbeheerder die nog niet actief is", () => {
    expect(nietActief([club("actief"), club("uitgenodigd"), club("uitgenodigd")])).toBe(2);
  });
  it("vindt clubbeheerders voor opnieuw versturen", () => {
    expect(openBeheerders(club("actief", ["actief", "niet_geactiveerd"]))).toHaveLength(1);
  });
});

describe("Platform: KNVB-standaarden", () => {
  const lijst = [standaard("2027-2028", "concept"), standaard("2026-2027"), standaard("2025-2026")];
  it("vergelijkt met de laatste eerdere standaard", () => {
    expect(vorigeStandaard(lijst, lijst[0]!)?.seizoen).toBe("2026-2027");
    expect(vorigeStandaard(lijst, lijst[2]!)).toBeNull();
  });
  it("geeft per kolom de oude tekst bij een wijziging", () => {
    const v = verschillen(regel("O10", { minutenPerPeriode: 30 }), [regel("O10")]);
    expect(v.nieuw).toBe(false);
    expect(v.oud).toEqual({ speeltijd: "2 × 25 min · time-out" });
  });
  it("markeert een nieuwe categorie en geen verschil zonder vorige", () => {
    expect(verschillen(regel("G"), [regel("O10")]).nieuw).toBe(true);
    expect(verschillen(regel("G"), null)).toEqual({ nieuw: false, oud: {} });
  });
  it("telt gewijzigde, nieuwe en weggehaalde regels", () => {
    const vorige = [regel("O7"), regel("O8"), regel("O9")];
    const nu = [regel("O7"), regel("O8", { wisselregel: "maximaal", maxWissels: 5 }), regel("O10")];
    expect(aantalGewijzigd(nu, vorige)).toBe(3);
    expect(aantalGewijzigd(nu, null)).toBe(0);
  });
  it("schrijft regels enkelvoud en meervoud", () => {
    expect(regelsTekst(1)).toBe("1 regel");
    expect(regelsTekst(2)).toBe("2 regels");
  });
});

describe("beginwaarden van een nieuwe regel (P03)", () => {
  it("zonder regels: de eerste categorie met vaste waarden", () => {
    expect(nieuweRegelinvoer([], null)).toMatchObject({ categorie: "O7", spelvorm: 11, minutenPerPeriode: 45, veldafmeting: "heel" });
  });

  it("de volgende vrije categorie met de instellingen van de categorie ervoor", () => {
    const items = [regel("O7", { spelvorm: 4, minutenPerPeriode: 20, veldafmeting: "kwart", timeOut: true, bronUrl: "https://knvb.nl/o7" })];
    expect(nieuweRegelinvoer(items, null)).toEqual({
      categorie: "O8",
      spelvorm: 4,
      periodes: 2,
      minutenPerPeriode: 20,
      timeOut: true,
      wisselregel: "doorlopend",
      maxWissels: null,
      veldafmeting: "kwart",
      bronUrl: "https://knvb.nl/o7",
    });
  });

  it("de laatst toegevoegde regel gaat voor, maar niet de categorie daarvan", () => {
    const items = [regel("O7"), regel("O9")];
    const laatst = { ...nieuweRegelinvoer([], null), categorie: "O9" as const, spelvorm: 6 as const, minutenPerPeriode: 25 };
    expect(nieuweRegelinvoer(items, laatst)).toMatchObject({ categorie: "O8", spelvorm: 6, minutenPerPeriode: 25 });
  });
});
