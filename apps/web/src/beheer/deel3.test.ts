import type { ConceptAntwoord, SeizoenOverzicht } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import {
  gekozenStaf,
  iedereenBlijft,
  inTeDelen,
  kanDoorschuiven,
  keuzeTelling,
  korteDatum,
  langeDatum,
  naamZonderVolgnummer,
  nieuweTeams,
  plaatsingen,
  startTekst,
  statusTelling,
  teamgroepen,
  teamkeuzes,
  teamtelling,
  teOud,
  tijdlijnSeizoenen,
  vandaagPositie,
  vrijVolgnummer,
  wisselStaf,
} from "./seizoenen/regels";

type Team = ConceptAntwoord["teams"][number];

const seizoen = (naam: string, status: SeizoenOverzicht["status"]): SeizoenOverzicht =>
  ({ id: naam, naam, status, startdatum: `${naam.slice(0, 4)}-07-01`, einddatum: `${naam.slice(5)}-06-30`, versie: "1", aantallen: null }) as SeizoenOverzicht;

const team = (t: Partial<Team> & Pick<Team, "sleutel" | "naam">): Team =>
  ({
    bronTeamId: t.sleutel,
    huidigeNaam: t.naam,
    categorie: "JO",
    leeftijdsklasse: 12,
    veteranencategorieId: null,
    volgnummer: 1,
    keuze: "doorschuiven",
    aantalSpelers: 10,
    letOp: [],
    ...t,
  }) as Team;

describe("Seizoenen (S09)", () => {
  it("tijdlijn: hoogstens drie, oud naar nieuw, niets bij één seizoen", () => {
    const a = seizoen("2024-2025", "afgesloten");
    const b = seizoen("2025-2026", "afgesloten");
    const c = seizoen("2026-2027", "actief");
    const d = seizoen("2027-2028", "in_voorbereiding");
    expect(tijdlijnSeizoenen([d, a, c, b]).map((s) => s.naam)).toEqual(["2025-2026", "2026-2027", "2027-2028"]);
    expect(tijdlijnSeizoenen([c])).toEqual([]);
  });

  it("vandaag op de tijdlijn: even brede delen, binnen een seizoen naar rato", () => {
    const lijst = [seizoen("2025-2026", "afgesloten"), seizoen("2026-2027", "actief")];
    expect(vandaagPositie(lijst, "2026-07-01")).toBe(50);
    expect(vandaagPositie(lijst, "2025-07-01")).toBe(0);
    expect(vandaagPositie(lijst, "2026-12-31")!).toBeGreaterThan(70);
    expect(vandaagPositie(lijst, "2028-01-01")).toBeNull();
  });

  it("statustelling en teksten", () => {
    expect(statusTelling([seizoen("2026-2027", "actief"), seizoen("2025-2026", "afgesloten")])).toBe("1 actief · 1 afgesloten");
    expect(startTekst(17)).toBe("Start over 17 dagen");
    expect(startTekst(1)).toBe("Start morgen");
    expect(startTekst(0)).toBe("Startdatum bereikt");
    expect(korteDatum("2027-07-01")).toBe("1 jul 2027");
    expect(langeDatum("2028-06-30")).toBe("30 juni 2028");
  });
});

describe("Nieuw seizoen (S10) stap 02: teams", () => {
  const teams = [
    team({ sleutel: "a", naam: "JO13-1", huidigeNaam: "JO12-1", leeftijdsklasse: 13 }),
    team({ sleutel: "b", naam: "JO19-1", huidigeNaam: "JO19-1", leeftijdsklasse: 19, keuze: "niet_meenemen" }),
    team({ sleutel: "c", naam: "MO13-1", huidigeNaam: "MO13-1", categorie: "MO", leeftijdsklasse: 13, keuze: "behouden" }),
    team({ sleutel: "d", naam: "Heren 1", huidigeNaam: "Heren 1", categorie: "heren", leeftijdsklasse: null, keuze: "behouden" }),
    team({ sleutel: "e", naam: "JO13-2", huidigeNaam: null, bronTeamId: null, leeftijdsklasse: 13, volgnummer: 2, keuze: "nieuw" }),
  ];

  it("groepen JO, MO, Senioren en Nieuw", () => {
    expect(teamgroepen(teams).map((g) => [g.naam, g.teams.length])).toEqual([
      ["JO", 2],
      ["MO", 1],
      ["Senioren", 1],
      ["Nieuw", 1],
    ]);
  });

  it("doorschuiven kan niet bij O19 en senioren", () => {
    expect(kanDoorschuiven(teams[0]!)).toBe(true);
    expect(kanDoorschuiven(teams[1]!)).toBe(false);
    expect(kanDoorschuiven(teams[2]!)).toBe(true);
    expect(kanDoorschuiven(teams[3]!)).toBe(false);
    // Doorgeschoven naar O19: het huidige team is O18, dat kan wel.
    expect(kanDoorschuiven(team({ sleutel: "x", naam: "JO19-1", leeftijdsklasse: 19 }))).toBe(true);
  });

  it("volgnummer: naam zonder nummer en het eerste vrije nummer", () => {
    expect(naamZonderVolgnummer(teams[0]!)).toBe("JO13-");
    expect(naamZonderVolgnummer(teams[3]!)).toBe("Heren ");
    expect(vrijVolgnummer(team({ sleutel: "z", naam: "JO13-1", leeftijdsklasse: 13 }), teams)).toBe(3);
  });

  it("teamkeuzes vervangen de lijst; nieuwe teams apart; telling", () => {
    expect(teamkeuzes(teams, { sleutel: "a", keuze: "behouden" })).toEqual([
      { teamId: "a", keuze: "behouden", volgnummer: 1 },
      { teamId: "b", keuze: "niet_meenemen", volgnummer: 1 },
      { teamId: "c", keuze: "behouden", volgnummer: 1 },
      { teamId: "d", keuze: "behouden", volgnummer: 1 },
    ]);
    expect(nieuweTeams(teams)).toEqual([{ sleutel: "e", categorie: "JO", leeftijdsklasse: 13, veteranencategorieId: null, volgnummer: 2 }]);
    expect(keuzeTelling(teams)).toBe("1 doorschuiven · 2 behouden · 1 niet meenemen · 1 nieuw");
  });

  it("te oud: spelers van het huidige team in de lijst nog in te delen", () => {
    const spelers = [
      { spelerId: "1", naam: "A", geboortejaar: 2013, vanTeam: "MO13-1", reden: "te_oud" },
      { spelerId: "2", naam: "B", geboortejaar: 2013, vanTeam: "MO13-1", reden: "niet_ingedeeld" },
    ] as ConceptAntwoord["spelers"]["nogInTeDelen"];
    expect(teOud(teams[2]!, spelers)).toBe(1);
  });
});

describe("Nieuw seizoen (S10) stap 03 en 04", () => {
  const concept = {
    teams: [
      team({ sleutel: "n1", naam: "JO13-1", huidigeNaam: "JO12-1" }),
      team({ sleutel: "n2", naam: "JO19-1", huidigeNaam: "JO19-1", keuze: "niet_meenemen" }),
    ],
    spelers: {
      perTeam: [
        {
          team: "n1",
          spelers: [
            { spelerId: "s1", naam: "Mee", geboortejaar: 2014, vanTeam: "JO12-1" },
            { spelerId: "s2", naam: "Erbij", geboortejaar: 2008, vanTeam: "JO19-1" },
          ],
        },
      ],
      nogInTeDelen: [{ spelerId: "s3", naam: "Los", geboortejaar: 2015, vanTeam: null, reden: "zonder_team" }],
    },
    staf: [
      {
        team: "n1",
        zonderCoach: false,
        rollen: [
          { staflidId: "p1", naam: "Coach", rol: "coach", huidig: true, blijft: true },
          { staflidId: "p2", naam: "Trainer", rol: "trainer", huidig: true, blijft: false },
        ],
      },
    ],
  } as unknown as ConceptAntwoord;

  it("in te delen: wie geen plek heeft plus wie al handmatig is ingedeeld", () => {
    const lijst = inTeDelen(concept);
    expect(lijst.map((s) => [s.spelerId, s.team, s.reden])).toEqual([
      ["s3", null, "zonder_team"],
      ["s2", "n1", "team_niet_mee"],
    ]);
    expect(plaatsingen(lijst, { spelerId: "s3", team: "n1" })).toEqual([
      { spelerId: "s3", team: "n1" },
      { spelerId: "s2", team: "n1" },
    ]);
    expect(plaatsingen(lijst, { spelerId: "s2", team: null })).toEqual([{ spelerId: "s2", team: null }]);
    expect(teamtelling(concept).get("n1")).toEqual({ mee: 1, erbij: 1 });
  });

  it("staf: blijft aan en uit, en iedereen blijft", () => {
    expect(gekozenStaf(concept)).toEqual([{ team: "n1", staflidId: "p1", rol: "coach" }]);
    const trainer = { team: "n1", staflidId: "p2", rol: "trainer" } as const;
    expect(wisselStaf(gekozenStaf(concept), trainer, true)).toHaveLength(2);
    expect(wisselStaf(gekozenStaf(concept), { team: "n1", staflidId: "p1", rol: "coach" }, false)).toEqual([]);
    expect(iedereenBlijft(concept)).toEqual([{ team: "n1", staflidId: "p1", rol: "coach" }, trainer]);
  });
});
