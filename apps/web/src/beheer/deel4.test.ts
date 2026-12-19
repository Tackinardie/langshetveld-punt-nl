import type { TeamDetail } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { gevolgregels } from "./teams/Archiveren";
import { aantalWijzigingen, afwijkingen, speeltijdOpties, STANDAARD, teamWijzigingen, volgendeRol, type Teamvelden } from "./teams/formulierregels";
import {
  conflictTekst,
  dagenTekst,
  dubbeleRugnummers,
  filterTeams,
  geborenIn,
  gevolgTekst,
  huidigTekst,
  kandidatenlijst,
  kopregel,
  opRugnummer,
  pastTekst,
  rugnummerBezet,
  teamgroepen,
  tekortTekst,
  veldTekst,
  verhuizers,
  volledigeNaam,
  type Kandidaat,
  type Selectiespeler,
  type TeamRij,
} from "./teams/regels";

const rij = (t: Partial<TeamRij> & Pick<TeamRij, "naam" | "groep">): TeamRij =>
  ({
    id: t.naam,
    categorie: "JO",
    leeftijdsklasse: 11,
    veteranencategorieId: null,
    volgnummer: 1,
    spelvormAfwijkend: false,
    niveau: null,
    status: "actief",
    aantalVast: 10,
    aantalInvallers: 0,
    coaches: [],
    overigeStaf: 0,
    trainingdagen: [],
    signalen: [],
    versie: "1",
    ...STANDAARD,
    spelvorm: 8,
    periodes: 2,
    minutenPerPeriode: 30,
    veldafmeting: "half",
    ...t,
  }) as TeamRij;

const speler = (id: string, rugnummer: number | null, naam = id): Selectiespeler =>
  ({ spelerId: id, voornaam: naam, tussenvoegsel: null, achternaam: null, rugnummer, type: "vast", versie: "1" }) as Selectiespeler;

const kandidaat = (id: string, groep: Kandidaat["groep"], huidig: string | null = null, past = true): Kandidaat =>
  ({ spelerId: id, voornaam: id, tussenvoegsel: null, achternaam: null, geboortejaar: 2016, geslacht: "jongen_man", groep, huidigTeam: huidig ? { id: huidig, naam: huidig } : null, past }) as Kandidaat;

describe("S11 Teamoverzicht", () => {
  const teams = [
    rij({ naam: "JO11-1", groep: "JO", signalen: ["geen_coach"], trainingdagen: [4, 2, 2] }),
    rij({ naam: "JO11-2", groep: "JO", aantalVast: 12, aantalInvallers: 1 }),
    rij({ naam: "Heren 1", groep: "Heren", categorie: "heren", leeftijdsklasse: null }),
  ];
  it("zoekt zonder op hoofdletters en spaties te letten, filtert op groep en signaal", () => {
    expect(filterTeams(teams, { zoek: "heren1", categorie: null, signaal: null }).map((t) => t.naam)).toEqual(["Heren 1"]);
    expect(filterTeams(teams, { zoek: "", categorie: "JO", signaal: "geen_coach" }).map((t) => t.naam)).toEqual(["JO11-1"]);
  });
  it("groepeert in de volgorde van de API en telt spelers met invallers", () => {
    expect(teamgroepen(teams).map((g) => [g.naam, g.teams.length, g.spelers])).toEqual([
      ["JO", 2, 23],
      ["Heren", 1, 10],
    ]);
  });
  it("toont trainingsdagen kort, uniek en op volgorde", () => {
    expect(dagenTekst([4, 2, 2])).toBe("di, do");
    expect(dagenTekst([])).toBe("—");
  });
});

describe("S12 Teamdetail", () => {
  it("bouwt de kopregel met leeftijdsklasse alleen bij JO en MO", () => {
    expect(kopregel(rij({ naam: "JO11-2", groep: "JO", niveau: "3e klasse" }))).toEqual(["JO", "O11", "8-tegen-8", "2 × 30 min", "Halve veld 64 × 42 m", "Niveau 3e klasse"]);
    expect(kopregel(rij({ naam: "Heren 1", groep: "Heren", categorie: "heren", leeftijdsklasse: null }))[0]).toBe("8-tegen-8");
  });
  it("sorteert op rugnummer, zonder nummer achteraan", () => {
    expect(opRugnummer([speler("c", null), speler("b", 9), speler("a", 1)]).map((s) => s.spelerId)).toEqual(["a", "b", "c"]);
  });
  it("vindt een bezet rugnummer, maar niet bij de speler zelf", () => {
    const s = [speler("a", 7), speler("b", 9)];
    expect(rugnummerBezet(7, s, "b")?.spelerId).toBe("a");
    expect(rugnummerBezet(7, s, "a")).toBeUndefined();
  });
  it("meldt een tekort alleen bij het signaal", () => {
    expect(tekortTekst({ spelvorm: 8, aantalVast: 6, signalen: ["te_weinig_spelers"] })).toBe("Te weinig spelers voor 8-tegen-8 (6 van 8)");
    expect(tekortTekst({ spelvorm: 8, aantalVast: 6, signalen: [] })).toBeNull();
  });
  it("beschrijft een trainingsconflict niet-blokkerend", () => {
    const t = { dag: 3, begintijd: "17:30:00", eindtijd: "18:30:00", conflicten: [{ id: "1", naam: "MO11-1" }] };
    expect(conflictTekst(t, "Veld 2A")).toBe("Op woensdag 17:30–18:30 traint MO11-1 ook op Veld 2A. Je kunt dit zo laten.");
    expect(conflictTekst({ ...t, conflicten: [] }, "Veld 2A")).toBeNull();
  });
  it("noemt een deelveld zoals op de plattegrond", () => {
    expect(veldTekst("Veld 2", "A")).toBe("Veld 2A");
    expect(veldTekst("Hoofdveld", "B")).toBe("Hoofdveld B");
    expect(veldTekst(null, null)).toBe("Geen veld");
  });
  it("noemt een geanonimiseerde speler Onbekend", () => {
    expect(volledigeNaam({ voornaam: "Daan", tussenvoegsel: "van der", achternaam: "Berg" })).toBe("Daan van der Berg");
    expect(volledigeNaam({ voornaam: null, achternaam: null })).toBe("Onbekend");
  });
  it("noemt bij archiveren de staf en de vrijkomende training", () => {
    const team = {
      staf: [
        { voornaam: "Jens", achternaam: "Hendriks", rol: "coach", status: "actief" },
        { voornaam: "Lotte", achternaam: "Kramer", rol: "trainer", status: "verstuurd" },
      ],
      trainingen: [{ dag: 2, veldnaam: "Veld 2" }],
    } as unknown as TeamDetail;
    const r = gevolgregels({ spelersZonderTeam: 14, invallers: 0, stafrollen: 2, trainingen: 1, uitnodigingen: 1 }, team);
    expect(r.map((x) => x.tekst)).toEqual([
      "14 spelers worden Zonder team. Ze blijven speler van de club.",
      "De staf verliest de rol bij dit team: Jens Hendriks (coach). De uitnodiging voor Lotte Kramer vervalt.",
      "De vaste training op dinsdag komt vrij op Veld 2.",
      "Alle historie blijft bewaard. Herstellen kan via Teams › Gearchiveerd.",
    ]);
  });
});

describe("S25 Spelers aan team toevoegen", () => {
  const lijst = [kandidaat("Zoë", "vast_elders", "JO12-1"), kandidaat("Bas", "zonder_team"), kandidaat("Ali", "invaller_elders", "JO10-1"), kandidaat("Cas", "zonder_team", null, false)];
  it("zet zonder team bovenaan en filtert standaard op wie past", () => {
    expect(kandidatenlijst(lijst, { zoek: "", alleenPassend: true }).map((k) => k.spelerId)).toEqual(["Bas", "Ali", "Zoë"]);
    expect(kandidatenlijst(lijst, { zoek: "ca", alleenPassend: false }).map((k) => k.spelerId)).toEqual(["Cas"]);
  });
  it("beschrijft het huidige team en het gevolg van de keuze", () => {
    expect(huidigTekst(lijst[0]!)).toBe("JO12-1 · vast");
    expect(huidigTekst(lijst[1]!)).toBe("Geen team");
    expect(gevolgTekst(lijst[0]!, "vast", "JO11-2")).toBe("Verhuist van JO12-1 naar JO11-2");
    expect(gevolgTekst(lijst[0]!, "invaller", "JO11-2")).toBe("Wordt invaller in JO11-2; blijft vast in JO12-1");
    expect(gevolgTekst(lijst[1]!, "vast", "JO11-2")).toBeNull();
  });
  it("vindt dubbele rugnummers onderling en met de selectie", () => {
    const keuzes = [
      { spelerId: "a", type: "vast" as const, rugnummer: 7 },
      { spelerId: "b", type: "vast" as const, rugnummer: 7 },
      { spelerId: "c", type: "vast" as const, rugnummer: 3 },
      { spelerId: "d", type: "vast" as const, rugnummer: null },
    ];
    expect([...dubbeleRugnummers(keuzes, [3])].sort()).toEqual(["a", "b", "c"]);
  });
  it("telt alleen vaste keuzes van vaste spelers elders als verhuizers", () => {
    const keuzes = [
      { spelerId: "Zoë", type: "vast" as const, rugnummer: null },
      { spelerId: "Ali", type: "vast" as const, rugnummer: null },
    ];
    expect(verhuizers(keuzes, lijst).map((k) => k.spelerId)).toEqual(["Zoë"]);
  });
  it("leidt het standaardfilter af van het team en het seizoen", () => {
    expect(geborenIn(11, "2026-2027")).toBe(2016);
    expect(pastTekst({ categorie: "MO", leeftijdsklasse: 13 }, "2026-2027")).toBe("Geboren 2014 · meisjes");
    expect(pastTekst({ categorie: "heren", leeftijdsklasse: null }, "2026-2027")).toBe("Volwassen · mannen");
    expect(pastTekst({ categorie: "G", leeftijdsklasse: null }, "2026-2027")).toBeNull();
  });
});

describe("S13 Team toevoegen en bewerken", () => {
  const club = { ...STANDAARD, spelvorm: 8, periodes: 2, minutenPerPeriode: 30, veldafmeting: "half" as const };
  const velden: Teamvelden = { categorie: "JO", leeftijdsklasse: 11, veteranencategorieId: null, volgnummer: 2, waarden: club, niveau: "" };
  it("stuurt alleen spelvormwaarden mee die afwijken van de club", () => {
    expect(afwijkingen(club, club)).toEqual({});
    expect(afwijkingen({ ...club, minutenPerPeriode: 25 }, club)).toEqual({ minutenPerPeriode: 25 });
    expect(afwijkingen(STANDAARD, null)).toEqual({});
  });
  it("biedt speeltijden op volgorde, met de huidige en de clubwaarde erbij", () => {
    const o = speeltijdOpties({ periodes: 2, minutenPerPeriode: 27 });
    expect(o).toContain("2x27");
    expect(o.indexOf("2x25")).toBeLessThan(o.indexOf("2x27"));
    expect(new Set(o).size).toBe(o.length);
  });
  it("geeft eerst een coach, daarna een trainer", () => {
    expect(volgendeRol([])).toBe("coach");
    expect(volgendeRol([{ rol: "coach" }])).toBe("trainer");
  });
  it("stuurt bij bewerken alleen de wijzigingen, met de categorie als geheel", () => {
    expect(teamWijzigingen(velden, velden)).toEqual({});
    const w = teamWijzigingen(velden, { ...velden, leeftijdsklasse: 12, waarden: { ...club, periodes: 4, minutenPerPeriode: 15 }, niveau: " 3e klasse " });
    expect(w).toEqual({ categorie: "JO", leeftijdsklasse: 12, veteranencategorieId: null, periodes: 4, minutenPerPeriode: 15, niveau: "3e klasse" });
    expect(aantalWijzigingen(w)).toBe(3);
    expect(teamWijzigingen({ ...velden, niveau: "3e klasse" }, velden)).toEqual({ niveau: null });
  });
});
