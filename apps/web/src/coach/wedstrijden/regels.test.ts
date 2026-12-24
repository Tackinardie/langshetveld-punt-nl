import type { WedstrijdAntwoord } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { conceptVan, controleer, invoerVan, isGewijzigd, kaartgroepen, leegFormulier, plaatsVan, programma, rijstatus, tijdstipVan, wissel, type Kaart } from "./regels";

const nu = Date.parse("2026-10-08T10:00:00Z");
const w = (id: string, aanvang: string, p: Partial<WedstrijdAntwoord> = {}) =>
  ({ id, aanvang, thuisUit: "thuis", soort: "competitie", status: "gepland", stand: null, periodes: 2, minutenPerPeriode: 30, spelvorm: 8, selectie: { gekozen: 0, opgesteld: 0 }, ...p }) as WedstrijdAntwoord;
const alles = { selectie: true, registreren: true, beheren: true, verslag: true };
const niets = { selectie: false, registreren: false, beheren: false, verslag: false };

describe("programma (C04)", () => {
  it("komend van vroeg naar laat, gespeeld de laatste bovenaan, ook zonder verloop", () => {
    const p = programma([w("c", "2026-10-17T07:00:00Z"), w("a", "2026-09-12T08:30:00Z", { status: "gespeeld" }), w("b", "2026-10-03T08:30:00Z"), w("d", "2026-10-10T08:30:00Z")], nu);
    expect([p.komend.map((x) => x.id), p.gespeeld.map((x) => x.id)]).toEqual([["d", "c"], ["b", "a"]]);
  });
  it("de volgende stap, alleen in de laatste twee weken en voor wie dat mag", () => {
    const komend = "2026-10-10T08:30:00Z";
    const t = (p: Partial<WedstrijdAntwoord>, mag = alles, aanvang = komend) => rijstatus(w("1", aanvang, p), nu, mag).tekst;
    expect(t({})).toBe("Selectie kiezen");
    expect(t({ selectie: { gekozen: 13, opgesteld: 7 } })).toBe("Opstelling maken");
    expect(t({ selectie: { gekozen: 13, opgesteld: 8 } }, niets)).toBe("Opstelling klaar");
    expect(t({}, niets)).toBe("Gepland");
    expect(t({}, alles, "2026-10-31T09:30:00Z")).toBe("Gepland");
  });
  it("uitslag, verloop en afgelast", () => {
    const gespeeld = rijstatus(w("1", "2026-10-03T08:30:00Z", { status: "gespeeld", thuisUit: "uit", stand: { voor: 4, tegen: 1 } }), nu, niets);
    expect(gespeeld).toMatchObject({ uitslag: "1 – 4", tekst: "Gewonnen", pad: "/coach/wedstrijden/1" });
    expect(rijstatus(w("1", "2026-10-03T08:30:00Z", { status: "gespeeld", stand: { voor: 4, tegen: 1 } }), nu, alles).pad).toBe("/coach/wedstrijden/1/verslag");
    expect(rijstatus(w("1", "2026-10-03T08:30:00Z"), nu, alles)).toMatchObject({ tekst: "Verloop invullen", pad: "/coach/wedstrijden/1/verloop" });
    expect(rijstatus(w("1", "2026-10-03T08:30:00Z"), nu, niets).tekst).toBe("Nog geen uitslag");
    expect(rijstatus(w("1", "2026-10-12T08:30:00Z", { status: "afgelast" }), nu, alles).pad).toBe("/coach/wedstrijden/1/wijzigen");
    expect(rijstatus(w("1", "2026-10-12T08:30:00Z", { status: "afgelast" }), nu, niets).pad).toBe("/coach/wedstrijden/1");
  });
  it("de plaats in de kop", () => {
    expect(plaatsVan({ thuisUit: "thuis", veld: { id: "1", naam: "Sportpark De Kade – Veld 2" }, locatie: null })).toBe("thuis op veld 2");
    expect(plaatsVan({ thuisUit: "uit", veld: null, locatie: null })).toBe("uit");
  });
});

describe("wedstrijdformulier (C05)", () => {
  const f = leegFormulier({ spelvorm: 8, periodes: 2, minutenPerPeriode: 30 });
  it("Nederlandse tijd, in zomer en winter en rond het verzetten van de klok", () => {
    expect(tijdstipVan("2026-10-10", "10:30")).toBe("2026-10-10T08:30:00.000Z");
    expect(tijdstipVan("2026-11-14", "10:30")).toBe("2026-11-14T09:30:00.000Z");
    expect(tijdstipVan("2026-10-25", "09:00")).toBe("2026-10-25T08:00:00.000Z");
    expect(tijdstipVan("2027-03-28", "09:00")).toBe("2027-03-28T07:00:00.000Z");
    expect(tijdstipVan("2027-03-28", "01:00")).toBe("2027-03-28T00:00:00.000Z");
  });
  it("vraagt tegenstander, datum en aanvang, en een geldige duur", () => {
    expect(Object.keys(controleer(f))).toEqual(["tegenstander", "datum", "tijd"]);
    expect(Object.keys(controleer({ ...f, tegenstander: "A", datum: "2026-10-10", tijd: "10:30", minutenPerPeriode: "2" }))).toEqual(["minutenPerPeriode"]);
  });
  it("bij uit gaat geen veld mee en bij thuis geen locatie", () => {
    const vol = { ...f, tegenstander: " FC Havenrand ", datum: "2026-10-17", tijd: "09:00", veldId: "v", locatie: "Sportpark De Haven" };
    expect(invoerVan({ ...vol, thuisUit: "uit" })).toMatchObject({ tegenstander: "FC Havenrand", veldId: null, locatie: "Sportpark De Haven" });
    expect(invoerVan(vol)).toMatchObject({ veldId: "v", locatie: null });
  });
});

describe("selectie (C06)", () => {
  const speler = (spelerId: string, vak: number | null = null) => ({ spelerId, basis: vak !== null, vak, rugnummer: 1 });
  const k = (spelerId: string, rugnummer: number | null, p: Partial<Kaart> = {}): Kaart =>
    ({ spelerId, naam: spelerId, type: "vast", rugnummer, onbeschikbaar: null, voorkeursposities: [], profielfoto: null, ...p });
  const vol = (l: ReturnType<typeof speler>[]) => l.map((x) => ({ ...x, naam: "", voorkeursposities: [], profielfoto: null }));
  const op = (...spelers: ReturnType<typeof speler>[]) => ({ versie: "7", formatie: "1-3-2-2", spelvorm: 8, spelers });
  it("eraf en er weer bij: de plek in de opstelling komt terug en er is niets gewijzigd", () => {
    const opgeslagen = op(speler("a", 1), speler("b"));
    const zonder = wissel(conceptVan(opgeslagen), opgeslagen, { spelerId: "a", rugnummer: 1 });
    expect([zonder.spelers.length, zonder.versie, isGewijzigd(zonder, opgeslagen)]).toEqual([1, "7", true]);
    const terug = wissel(zonder, opgeslagen, { spelerId: "a", rugnummer: 1 });
    expect(isGewijzigd(terug, opgeslagen)).toBe(false);
    expect(isGewijzigd({ ...terug, formatie: "1-3-1-3" }, opgeslagen)).toBe(true);
  });
  it("is de plek bezet of de formatie anders, dan komt de speler er zonder plek bij", () => {
    const opgeslagen = op(speler("a", 1));
    const zonderPlek = { spelerId: "a", basis: false, vak: null, rugnummer: 1 };
    const a = { spelerId: "a", rugnummer: 9 };
    expect(wissel({ ...conceptVan(op(speler("b", 1))) }, opgeslagen, a).spelers[1]).toEqual(zonderPlek);
    expect(wissel({ versie: "7", formatie: "1-3-1-3", spelers: [] }, opgeslagen, a).spelers).toEqual([zonderPlek]);
  });
  it("een opgeslagen formatie die niet bij de spelvorm past, telt niet", () => {
    expect(conceptVan({ ...op(), formatie: "1-3-2-3" }).formatie).toBeNull();
  });
  it("kaarten op rugnummer (LF-10); niet beschikbaar en van buiten het team apart", () => {
    const g = kaartgroepen({ kandidaten: [k("c", null), k("b", 10), k("a", 2), k("d", 5, { onbeschikbaar: "geblesseerd" })], spelers: vol([speler("a"), speler("x")]) });
    expect([g.beschikbaar, g.nietBeschikbaar, g.buitenTeam].map((l) => l.map((x) => x.spelerId))).toEqual([["a", "b", "c"], ["d"], ["x"]]);
  });
});
