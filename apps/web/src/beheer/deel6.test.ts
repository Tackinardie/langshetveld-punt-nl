import { describe, expect, it } from "vitest";
import { bereikFout, naarClubrolInvoer } from "./staf/Bereik";
import {
  clubrolKort,
  clubrolTekst,
  filterStaf,
  GEEN_STAFILTERS,
  geledenTekst,
  heeftStafilters,
  legeRolregel,
  legeStafregel,
  plakStaf,
  rolregelFout,
  rolregelsNaarInvoer,
  rolUitTekst,
  samenvattingTekst,
  sorteerStaf,
  stafinitialen,
  stafMeta,
  stafnaam,
  stafregelFout,
  stafregelNaarInvoer,
  staftreffer,
  type StafRij,
} from "./staf/regels";

const TEAM_A = "00000000-0000-7000-8000-00000000000a";
const TEAM_B = "00000000-0000-7000-8000-00000000000b";
const ONDERBOUW = "00000000-0000-7000-8000-0000000000c1";

function staflid(w: Partial<StafRij> = {}): StafRij {
  return {
    id: crypto.randomUUID(),
    voornaam: "Daan",
    achternaam: "Visser",
    email: "daan.visser@voorbeeld.nl",
    telefoon: null,
    profielfoto: null,
    accountStatus: "actief",
    laatstIngelogdOp: null,
    clubrol: { clubrol: "geen", heleClub: false, lichtingen: [] },
    rollen: [],
    geenRolInSeizoen: false,
    uitnodiging: null,
    ...w,
  } as StafRij;
}
const rol = (teamId: string, teamnaam: string, r: "coach" | "trainer" | "assistent" | "teammanager" = "trainer") =>
  ({ stafrolId: crypto.randomUUID(), teamId, teamnaam, rol: r, seizoen: { id: "s", naam: "2026-2027" }, begonnenOp: "2026-07-01" }) as StafRij["rollen"][number];

describe("namen en clubrol", () => {
  it("naam, initialen en een geanonimiseerd staflid", () => {
    expect(stafnaam({ voornaam: "Ilse", achternaam: "Verbeek" })).toBe("Ilse Verbeek");
    expect(stafinitialen({ voornaam: "Ilse", achternaam: "Verbeek" })).toBe("IV");
    expect(stafnaam({ voornaam: null, achternaam: null })).toBe("Voormalig staflid");
    expect(stafinitialen({ voornaam: null, achternaam: null })).toBe("?");
  });

  it("clubrol voluit en kort", () => {
    const tc = { clubrol: "technisch_coordinator" as const, heleClub: false, lichtingen: [{ id: ONDERBOUW, naam: "Onderbouw" }] };
    expect(clubrolTekst(tc)).toBe("Technisch coördinator · Onderbouw");
    expect(clubrolKort(tc)).toBe("TC Onderbouw");
    expect(clubrolTekst({ ...tc, heleClub: true, lichtingen: [] })).toBe("Technisch coördinator · Hele club");
    expect(clubrolTekst({ clubrol: "geen", heleClub: false, lichtingen: [] })).toBeNull();
    expect(clubrolKort({ clubrol: "clubbeheerder", heleClub: false, lichtingen: [] })).toBe("Clubbeheerder");
  });

  it("regel onder de naam", () => {
    expect(stafMeta(staflid({ rollen: [rol(TEAM_A, "JO10-1", "coach")] }), "2026-2027")).toBe("Coach JO10-1");
    expect(stafMeta(staflid({ geenRolInSeizoen: true }), "2026-2027")).toBe("Geen rol in 2026-2027");
  });

  it("laatst ingelogd", () => {
    const nu = new Date("2026-12-19T12:00:00");
    expect(geledenTekst(null, nu)).toBe("—");
    expect(geledenTekst("2026-12-19T11:50:00", nu)).toBe("Nu");
    expect(geledenTekst("2026-12-19T08:00:00", nu)).toBe("Vandaag");
    expect(geledenTekst("2026-12-18T20:00:00", nu)).toBe("Gisteren");
    expect(geledenTekst("2026-12-15T20:00:00", nu)).toBe("4 dagen");
    expect(geledenTekst("2026-12-05T20:00:00", nu)).toBe("2 weken");
    expect(geledenTekst("2026-09-01T20:00:00", nu)).toBe("3 mnd");
  });
});

describe("zoeken, filteren en sorteren (S18)", () => {
  const daan = staflid({ rollen: [rol(TEAM_A, "JO10-1")] });
  const ilse = staflid({
    voornaam: "Ilse",
    achternaam: "Verbeek",
    email: "ilse.verbeek@voorbeeld.nl",
    clubrol: { clubrol: "technisch_coordinator", heleClub: false, lichtingen: [{ id: ONDERBOUW, naam: "Onderbouw" }] },
    laatstIngelogdOp: "2026-12-18T10:00:00Z",
  });
  const zonder = staflid({ voornaam: "Noor", achternaam: "Bos", email: "noor@voorbeeld.nl", geenRolInSeizoen: true, accountStatus: "niet_geactiveerd" });
  const alle = [daan, ilse, zonder];

  it("zoeken op naam in elke volgorde of e-mailadres, vanaf 2 tekens", () => {
    expect(staftreffer(ilse, "verbeek ilse")).toBe(true);
    expect(staftreffer(ilse, "ilse.verb")).toBe(true);
    expect(staftreffer(ilse, "daan")).toBe(false);
    expect(staftreffer(ilse, "x")).toBe(true);
  });

  it("filters", () => {
    expect(heeftStafilters(GEEN_STAFILTERS)).toBe(false);
    expect(filterStaf(alle, { ...GEEN_STAFILTERS, geenRol: true })).toEqual([zonder]);
    expect(filterStaf(alle, { ...GEEN_STAFILTERS, team: TEAM_A })).toEqual([daan]);
    expect(filterStaf(alle, { ...GEEN_STAFILTERS, clubrol: "technisch_coordinator" })).toEqual([ilse]);
    // Lichting: een rol bij een team in de lichting, of TC met die lichting.
    const lichting = new Map([[ONDERBOUW, new Set([TEAM_A])]]);
    expect(filterStaf(alle, { ...GEEN_STAFILTERS, lichting: ONDERBOUW }, lichting)).toEqual([daan, ilse]);
    expect(filterStaf(alle, { ...GEEN_STAFILTERS, lichting: TEAM_B }, lichting)).toEqual([]);
  });

  it("sorteren op naam, ingelogd en account", () => {
    expect(sorteerStaf(alle, { kolom: "naam", oplopend: true }).map((s) => s.achternaam)).toEqual(["Bos", "Verbeek", "Visser"]);
    expect(sorteerStaf(alle, { kolom: "ingelogd", oplopend: true })[0]).toBe(ilse);
    expect(sorteerStaf(alle, { kolom: "account", oplopend: true }).at(-1)).toBe(zonder);
  });
});

describe("uitnodigen (S20) en bereik", () => {
  it("rolregels", () => {
    const a = { ...legeRolregel(), teamId: TEAM_A, rol: "trainer" as const };
    const b = { ...legeRolregel(), teamId: TEAM_A, rol: "trainer" as const };
    const half = { ...legeRolregel(), teamId: TEAM_B };
    const leeg = legeRolregel();
    const alle = [a, b, half, leeg];
    expect(rolregelFout(a, alle)).toBeNull();
    expect(rolregelFout(b, alle)).toBe("Deze rol bij dit team staat er al");
    expect(rolregelFout(half, alle)).toBe("Kies een rol");
    expect(rolregelFout(leeg, alle)).toBeNull();
    expect(rolregelsNaarInvoer(alle)).toHaveLength(2);
  });

  it("technisch coördinator vraagt om bereik", () => {
    expect(bereikFout({ clubrol: "technisch_coordinator", heleClub: false, lichtingIds: [] })).toMatch(/hele club/);
    expect(bereikFout({ clubrol: "technisch_coordinator", heleClub: false, lichtingIds: [ONDERBOUW] })).toBeNull();
    expect(bereikFout({ clubrol: "geen", heleClub: false, lichtingIds: [] })).toBeNull();
    expect(naarClubrolInvoer({ clubrol: "technisch_coordinator", heleClub: true, lichtingIds: [ONDERBOUW] })).toEqual({
      clubrol: "technisch_coordinator",
      bereik: { heleClub: true, lichtingIds: [] },
    });
    expect(naarClubrolInvoer({ clubrol: "clubbeheerder", heleClub: false, lichtingIds: [] })).toEqual({ clubrol: "clubbeheerder" });
  });
});

describe("staf voor een team (S29)", () => {
  it("controles per rij", () => {
    const bestaand = { ...legeStafregel(), staflidId: "s1", naam: "Daan Visser", rol: "coach" as const };
    const dubbel = { ...legeStafregel(), staflidId: "s1", naam: "Daan Visser", rol: "coach" as const };
    const nieuw = { ...legeStafregel(), email: "sanne@voorbeeld.nl", voornaam: "Sanne", achternaam: "", rol: "trainer" as const };
    const fout = { ...legeStafregel(), email: "sanne@", rol: "trainer" as const };
    const zonderRol = { ...legeStafregel(), staflidId: "s2", naam: "Ilse" };
    const alle = [bestaand, dubbel, nieuw, fout, zonderRol, legeStafregel()];
    expect(stafregelFout(bestaand, alle)).toBeNull();
    expect(stafregelFout(dubbel, alle)).toBe("Deze persoon staat er al met deze rol");
    expect(stafregelFout(nieuw, alle)).toBe("Vul voornaam en achternaam in");
    expect(stafregelFout(fout, alle)).toBe("Vul een geldig e-mailadres in");
    expect(stafregelFout(zonderRol, alle)).toBe("Kies een rol");
    expect(stafregelFout(alle[5]!, alle)).toBeNull();
    expect(stafregelNaarInvoer(bestaand)).toEqual({ staflidId: "s1", rol: "coach" });
    expect(stafregelNaarInvoer({ ...nieuw, achternaam: " de Boer " })).toEqual({ email: "sanne@voorbeeld.nl", voornaam: "Sanne", achternaam: "de Boer", rol: "trainer" });
  });

  it("rol uit tekst", () => {
    expect(rolUitTekst("Coach")).toBe("coach");
    expect(rolUitTekst("TM")).toBe("teammanager");
    expect(rolUitTekst("assistent-trainer")).toBe("assistent");
    expect(rolUitTekst("keeper")).toBe("");
  });

  it("plakken uit een spreadsheet herkent bekende stafleden", () => {
    const bekend = [{ id: "s1", email: "daan.visser@voorbeeld.nl", naam: "Daan Visser" }];
    const uit = plakStaf([legeStafregel(), legeStafregel()], 1, "Daan.Visser@voorbeeld.nl\t\t\tTrainer\nsanne@voorbeeld.nl\tSanne\tde Boer\tCoach\n", bekend, 30);
    expect(uit).toHaveLength(3);
    expect(uit[1]).toMatchObject({ staflidId: "s1", naam: "Daan Visser", rol: "trainer" });
    expect(uit[2]).toMatchObject({ staflidId: null, email: "sanne@voorbeeld.nl", voornaam: "Sanne", achternaam: "de Boer", rol: "coach" });
    expect(plakStaf([legeStafregel()], 0, "a@b.nl\tA\tB\tCoach\nc@d.nl\tC\tD\tCoach", [], 1)).toHaveLength(1);
  });

  it("samenvatting", () => {
    expect(samenvattingTekst({ rollen: 2, uitnodigingen: 2, ingetrokken: 1 })).toEqual(["2 stafleden krijgen een rol", "2 nieuwe uitnodigingen", "1 rol wordt ingetrokken"]);
    expect(samenvattingTekst({ rollen: 1, uitnodigingen: 0, ingetrokken: 0 })).toEqual(["1 staflid krijgt een rol"]);
  });
});
