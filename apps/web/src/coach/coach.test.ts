import type { TrainingAntwoord, WedstrijdAntwoord } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { startbestand } from "../sessie/versie";
import { isApple } from "./Installeren";
import { coachkleuren, teamrecht, teamsVan } from "./omgeving";
import { eersteWedstrijd, lokaal, resultaten, stappen, trainingenVoorop, uitslag, veldKort, volgendeActie } from "./start/regels";

const w = (id: string, aanvang: string, p: Partial<WedstrijdAntwoord> = {}): WedstrijdAntwoord =>
  ({ id, aanvang, tegenstander: "SV Oostkade", thuisUit: "thuis", soort: "competitie", status: "gepland", stand: null, periodes: 2, minutenPerPeriode: 30, spelvorm: 8, ...p }) as WedstrijdAntwoord;
const tr = (id: string, datum: string, p: Partial<TrainingAntwoord> = {}): TrainingAntwoord =>
  ({ id, datum, begintijd: "17:30", eindtijd: "18:45", status: "gepland", vastgelegd: 0, ...p }) as TrainingAntwoord;
const nu = Date.parse("2026-10-08T10:00:00Z");

describe("startscherm: eerste wedstrijd (C01)", () => {
  it("de eerstvolgende wedstrijd; afgelast telt niet", () => {
    const items = [w("b", "2026-10-17T07:00:00Z"), w("x", "2026-10-09T07:00:00Z", { status: "afgelast" }), w("a", "2026-10-10T08:30:00Z")];
    expect(eersteWedstrijd(items, nu)).toMatchObject({ wedstrijd: { id: "a" }, naAfloop: false });
  });
  it("een wedstrijd die nu bezig is, blijft staan tot het einde", () => {
    const bezig = w("a", "2026-10-08T09:30:00Z");
    expect(eersteWedstrijd([bezig], nu)?.naAfloop).toBe(false);
    expect(eersteWedstrijd([bezig], nu + 60 * 60_000)?.naAfloop).toBe(true);
  });
  it("na afloop gaat het verloop voor, tot een dag voor de volgende of een week na afloop", () => {
    const vorige = w("v", "2026-10-03T08:30:00Z");
    expect(eersteWedstrijd([vorige, w("a", "2026-10-10T08:30:00Z")], nu)?.wedstrijd.id).toBe("v");
    expect(eersteWedstrijd([vorige, w("a", "2026-10-09T08:30:00Z")], nu)?.wedstrijd.id).toBe("a");
    expect(eersteWedstrijd([w("oud", "2026-09-20T08:30:00Z")], nu)).toBeNull();
    expect(eersteWedstrijd([{ ...vorige, status: "gespeeld" }], nu)).toBeNull();
  });
});

describe("startscherm: volgende stap", () => {
  const sp = (n: number, vakken: number) =>
    Array.from({ length: n }, (_, i) => ({ spelerId: `${i}`, naam: "", basis: i < vakken, vak: i < vakken ? i + 1 : null, rugnummer: null }));
  const actie = (n: number, vakken: number, magSelectie = true) =>
    volgendeActie({ id: "1", naAfloop: false, stappen: stappen({ spelvorm: 8, spelers: sp(n, vakken) }), magSelectie, magRegistreren: true }).label;
  it("selectie, dan opstelling, dan bekijken", () => {
    expect([actie(0, 0), actie(13, 0), actie(13, 6), actie(13, 8)]).toEqual(["Selectie kiezen", "Opstelling maken", "Opstelling maken", "Opstelling bekijken"]);
  });
  it("wie de selectie niet mag maken, krijgt alleen bekijken", () => {
    expect(actie(0, 0, false)).toBe("Wedstrijd bekijken");
  });
  it("de tekst bij een halve opstelling", () => {
    expect(stappen({ spelvorm: 8, spelers: sp(13, 6) }).map((s) => s.tekst)).toEqual(["13 spelers gekozen", "6 van 8 op het veld"]);
  });
  it("na afloop het verloop, als dat mag", () => {
    const p = { id: "1", naAfloop: true, stappen: [], magSelectie: true };
    expect(volgendeActie({ ...p, magRegistreren: true }).pad).toBe("/coach/wedstrijden/1/verloop");
    expect(volgendeActie({ ...p, magRegistreren: false }).label).toBe("Wedstrijd bekijken");
  });
});

describe("startscherm: trainingen en uitslagen", () => {
  it("de laatste training zonder aanwezigheid staat voorop, hoogstens drie regels", () => {
    const items = [tr("1", "2026-10-05", { vastgelegd: 17 }), tr("2", "2026-10-07"), tr("3", "2026-10-12"), tr("4", "2026-10-14"), tr("5", "2026-10-19")];
    expect(trainingenVoorop(items, nu).map((t) => [t.training.id, t.invullen])).toEqual([["2", true], ["3", false], ["4", false]]);
  });
  it("ingevuld of afgelast vraagt niets", () => {
    expect(trainingenVoorop([tr("1", "2026-10-07", { vastgelegd: 17 })], nu)).toEqual([]);
    expect(trainingenVoorop([tr("1", "2026-10-07", { status: "afgelast" })], nu)).toEqual([]);
  });
  it("vergelijkt in Nederlandse tijd", () => {
    expect(lokaal(Date.parse("2026-10-07T22:30:00Z"))).toBe("2026-10-08 00:30");
  });
  it("telt resultaten en toont de uitslag als thuis – uit", () => {
    const items = [
      w("1", "2026-09-12T08:30:00Z", { status: "gespeeld", stand: { voor: 3, tegen: 2 } }),
      w("2", "2026-09-26T07:30:00Z", { status: "gespeeld", stand: { voor: 4, tegen: 1 }, thuisUit: "uit" }),
      w("3", "2026-09-19T08:00:00Z", { status: "gespeeld", stand: { voor: 1, tegen: 1 } }),
    ];
    const r = resultaten(items);
    expect([r.gewonnen, r.gelijk, r.verloren, r.laatste?.id]).toEqual([2, 1, 0, "2"]);
    expect(uitslag(r.laatste!)).toBe("1 – 4");
  });
  it("kort de naam van het veld in", () => expect(veldKort("Sportpark De Kade – veld 2A")).toBe("veld 2A"));
});

describe("coach-omgeving", () => {
  const rol = (teamId: string, rol: "coach" | "trainer") => ({ teamId, team: teamId, rol, label: rol });
  it("een team met twee rollen staat er één keer", () => {
    expect(teamsVan({ teamrollen: [rol("a", "coach"), rol("a", "trainer"), rol("b", "trainer")] }).map((t) => t.rollen)).toEqual([["coach", "trainer"], ["trainer"]]);
  });
  it("rechten: teamrol, clubbeheerder, technisch coördinator en de versie (W2)", () => {
    expect(teamrecht("wedstrijd.selectie", ["trainer"], "geen", [])).toBe("nee");
    expect(teamrecht("wedstrijd.selectie", ["trainer"], "clubbeheerder", [])).toBe("ja");
    expect(teamrecht("wedstrijd.inzien", [], "technisch_coordinator", [])).toBe("ja");
    expect(teamrecht("wedstrijd.beheren", [], "technisch_coordinator", [])).toBe("nee");
    expect(teamrecht("training.beheren", ["coach"], "geen", [])).toBe("niet_in_versie");
    expect(teamrecht("training.beheren", ["coach"], "geen", ["trainingen"])).toBe("ja");
  });
  it("een donkere kleur 3 wordt papier; een accent dat niet leesbaar is op kleur 2 ook", () => {
    const waterkant = coachkleuren({ kleur1: "#1E4FA0", kleur2: "#0E2350", kleur3: "#F2C230" }) as Record<string, string>;
    expect(waterkant["--accent-op-2"]).toBe("#F2C230");
    const donker = coachkleuren({ kleur1: null, kleur2: null, kleur3: "#0E2350" }) as Record<string, string>;
    expect(donker["--kleur-3"]).toBe("#EDEEF1");
    const geel = coachkleuren({ kleur1: null, kleur2: "#F2E030", kleur3: "#F2C230" }) as Record<string, string>;
    expect(geel["--accent-op-2"]).toBe("#161618");
  });
});

describe("installeren en nieuwe versies (C03)", () => {
  it("herkent een iPad die zich als Mac voordoet", () => {
    const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605";
    expect([isApple({ userAgent: mac, maxTouchPoints: 5 }), isApple({ userAgent: mac, maxTouchPoints: 0 })]).toEqual([true, false]);
  });
  it("leest het startbestand uit de pagina", () => {
    expect(startbestand('<script type="module" src="/assets/index-DGWUU0W8.js">')).toBe("/assets/index-DGWUU0W8.js");
    expect(startbestand("<html>")).toBeNull();
  });
});
