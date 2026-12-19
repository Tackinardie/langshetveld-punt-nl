import { geslachtUitTekst } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { koppelingCompleet, kolomstatus } from "./spelers/Import";
import { formfouten, LEEG, tabIngevuld } from "./spelers/SpelerFormulier";
import {
  beschikbaarheidHint,
  filterSpelers,
  GEEN_FILTERS,
  heeftFilters,
  hoofdteam,
  legeRij,
  lijstnaam,
  naarInvoer,
  plakken,
  rijfouten,
  rijmelding,
  sorteerSpelers,
  spelerinitialen,
  spelernaam,
  tabVanVeld,
  zoektreffer,
  type SpelerRij,
} from "./spelers/regels";

/** Een speler van v.v. De Waterkant met alleen de velden die de regels gebruiken. */
function speler(deel: Partial<SpelerRij>): SpelerRij {
  return {
    id: crypto.randomUUID(),
    voornaam: "Daan",
    tussenvoegsel: null,
    achternaam: "Aksoy",
    geboortejaar: 2016,
    leeftijdscategorie: "O11",
    geslacht: "jongen_man",
    knvbRelatienummer: null,
    voorkeursposities: [],
    onbeschikbaar: null,
    signalen: [],
    teams: [],
    ...deel,
  } as SpelerRij;
}

const team = (teamId: string, naam: string, type: "vast" | "invaller", rugnummer: number | null = null) => ({ teamId, naam, type, rugnummer });

describe("namen", () => {
  it("toont de naam voluit, in de lijstvorm en als initialen", () => {
    const s = { voornaam: "Fenna", tussenvoegsel: "van", achternaam: "Dijk" };
    expect(spelernaam(s)).toBe("Fenna van Dijk");
    expect(lijstnaam(s)).toBe("Dijk, Fenna van");
    expect(spelerinitialen(s)).toBe("FD");
  });
  it("noemt een geanonimiseerde speler zonder naam", () => {
    const s = { voornaam: null, tussenvoegsel: null, achternaam: null };
    expect(spelernaam(s)).toBe("Geanonimiseerde speler");
    expect(lijstnaam(s)).toBe("Geanonimiseerde speler");
    expect(spelerinitialen(s)).toBe("?");
  });
  it("kiest het vaste team als hoofdteam", () => {
    expect(hoofdteam({ teams: [team("a", "JO11-2", "invaller"), team("b", "JO11-1", "vast", 7)] })?.naam).toBe("JO11-1");
    expect(hoofdteam({ teams: [] })).toBeNull();
  });
});

describe("zoeken en filteren (S14)", () => {
  const lijst = [
    speler({ voornaam: "Daan", achternaam: "Aksoy", knvbRelatienummer: "ABCD123", teams: [team("t1", "JO11-1", "vast")], voorkeursposities: ["keeper"] }),
    speler({ voornaam: "Lotte", tussenvoegsel: "de", achternaam: "Wit", geboortejaar: 2017, geslacht: "meisje_vrouw", signalen: ["past_niet"] }),
    speler({ voornaam: "Jesse", achternaam: "Leeuwen", tussenvoegsel: "van", teams: [team("t1", "JO11-1", "invaller")], onbeschikbaar: { soort: "geblesseerd" } as SpelerRij["onbeschikbaar"] }),
  ];
  it("zoekt pas vanaf 2 tekens, op naam in elke volgorde en op KNVB-relatienummer", () => {
    expect(zoektreffer(lijst[0]!, "x")).toBe(true);
    expect(zoektreffer(lijst[0]!, "aksoy daan")).toBe(true);
    expect(zoektreffer(lijst[0]!, "abcd")).toBe(true);
    expect(zoektreffer(lijst[1]!, "wit lot")).toBe(true);
    expect(zoektreffer(lijst[1]!, "aksoy")).toBe(false);
  });
  it("filtert op team, geen team, jaar, geslacht, beschikbaarheid, positie en signaal", () => {
    const met = (f: Partial<typeof GEEN_FILTERS>) => filterSpelers(lijst, { ...GEEN_FILTERS, ...f }).map((s) => s.voornaam);
    expect(met({ team: "t1" })).toEqual(["Daan", "Jesse"]);
    expect(met({ team: "geen" })).toEqual(["Lotte", "Jesse"]);
    expect(met({ geboortejaar: 2017 })).toEqual(["Lotte"]);
    expect(met({ geslacht: "meisje_vrouw" })).toEqual(["Lotte"]);
    expect(met({ beschikbaarheid: "geblesseerd" })).toEqual(["Jesse"]);
    expect(met({ positie: "keeper" })).toEqual(["Daan"]);
    expect(met({ signaal: "past_niet" })).toEqual(["Lotte"]);
  });
  it("telt een zoekterm van 1 teken niet als filter", () => {
    expect(heeftFilters({ ...GEEN_FILTERS, zoek: "a" })).toBe(false);
    expect(heeftFilters({ ...GEEN_FILTERS, zoek: "ak" })).toBe(true);
  });
  it("sorteert op een kolom en bij gelijke waarden op naam", () => {
    expect(sorteerSpelers(lijst, { kolom: "naam", oplopend: true }).map((s) => s.achternaam)).toEqual(["Aksoy", "Leeuwen", "Wit"]);
    expect(sorteerSpelers(lijst, { kolom: "jaar", oplopend: false }).map((s) => s.achternaam)).toEqual(["Wit", "Aksoy", "Leeuwen"]);
  });
});

describe("detail en formulier (S15, S16)", () => {
  it("geeft een hint bij beschikbaarheid zonder voornaamwoord", () => {
    expect(beschikbaarheidHint("geschorst", "Daan", "2027-01-31")).toBe("Na 31 januari 2027 staat Daan automatisch weer op beschikbaar.");
    expect(beschikbaarheidHint("geblesseerd", "Daan", null)).toMatch(/Zonder einddatum/);
  });
  it("koppelt een foutveld van de API aan het juiste tabblad", () => {
    expect(tabVanVeld("achternaam")).toBe("basis");
    expect(tabVanVeld("team.rugnummer")).toBe("team");
    expect(tabVanVeld("contacten.0.email")).toBe("contact");
    expect(tabVanVeld("fotoToestemming")).toBe("toestemming");
    expect(tabVanVeld("voorkeursvoet")).toBe("kenmerken");
  });
  it("meldt verplichte velden, rugnummer en e-mail van een contact", () => {
    expect(Object.keys(formfouten(LEEG))).toEqual(["voornaam", "achternaam", "geboortejaar"]);
    const f = formfouten({
      ...LEEG,
      voornaam: "Daan",
      achternaam: "Aksoy",
      geboortejaar: "2016",
      rugnummer: "100",
      contacten: [{ naam: "", relatie: "", email: "fout@", telefoon: "" }],
    });
    expect(Object.keys(f)).toEqual(["team.rugnummer", "contacten.0.naam", "contacten.0.email"]);
  });
  it("zet een vinkje bij tabbladen die iets bevatten", () => {
    expect(tabIngevuld("basis", LEEG)).toBe(false);
    expect(tabIngevuld("team", LEEG, true)).toBe(true);
    expect(tabIngevuld("kenmerken", { ...LEEG, voorkeursposities: ["keeper"] })).toBe(true);
    expect(tabIngevuld("toestemming", { ...LEEG, fotoToestemming: false })).toBe(true);
  });
});

describe("meerdere spelers (S24)", () => {
  it("meldt wat in een rij ontbreekt; een lege rij telt niet", () => {
    expect(rijfouten(legeRij())).toEqual([]);
    const fouten = rijfouten({ ...legeRij(), voornaam: "Fenna", geboortejaar: "1930" }, 2026);
    expect(fouten.map((f) => f.veld)).toEqual(["achternaam", "geboortejaar"]);
    expect(rijmelding(fouten)).toBe("Achternaam ontbreekt, kies een geboortejaar tussen 1940 en 2026; deze rij wordt niet opgeslagen");
    expect(rijmelding([])).toBeNull();
  });
  it("plakt kolommen uit een spreadsheet en herkent geslacht en team", () => {
    const teams = [{ id: "t1", naam: "JO11-1" }];
    const uit = plakken([legeRij()], { rij: 0, kolom: "voornaam" }, "Lotte\t\tde Wit\t2017\tV\t\tjo11-1\nDaan\t\tAksoy\t2016\tjongen\r\n", teams, 50);
    expect(uit).toHaveLength(2);
    expect(uit[0]).toMatchObject({ voornaam: "Lotte", achternaam: "de Wit", geboortejaar: "2017", geslacht: "meisje_vrouw", teamId: "t1" });
    expect(uit[1]).toMatchObject({ voornaam: "Daan", geslacht: "jongen_man", teamId: "" });
    expect(naarInvoer(uit[1]!)).toEqual({
      voornaam: "Daan",
      tussenvoegsel: null,
      achternaam: "Aksoy",
      geboortejaar: 2016,
      geslacht: "jongen_man",
      knvbRelatienummer: null,
      teamId: null,
    });
  });
  it("plakt nooit meer dan het maximum aantal rijen", () => {
    expect(plakken([], { rij: 0, kolom: "voornaam" }, "a\nb\nc\n", [], 2)).toHaveLength(2);
  });
});

describe("importeren (S17)", () => {
  it("vraagt voornaam, achternaam en een geboortejaar of -datum", () => {
    expect(koppelingCompleet(["voornaam", "achternaam", "geboortedatum"])).toBe(true);
    expect(koppelingCompleet(["voornaam", "achternaam", null])).toBe(false);
  });
  it("toont per kolom of die herkend is", () => {
    const kolom = { index: 0, naam: "Geboortedatum", voorstel: "geboortedatum" as const, voorbeelden: ["14-03-2016"] };
    expect(kolomstatus(kolom, "geboortedatum").tekst).toBe("Alleen het jaar (2016)");
    expect(kolomstatus({ ...kolom, voorstel: null, voorbeelden: [] }, null).soort).toBe("let");
    expect(kolomstatus(kolom, null).tekst).toBe("Wordt niet ingelezen");
  });
  it("herkent geslacht in de vormen uit ledenlijsten", () => {
    expect(geslachtUitTekst("V")).toBe("meisje_vrouw");
    expect(geslachtUitTekst("Man")).toBe("jongen_man");
    expect(geslachtUitTekst("")).toBeNull();
  });
});
