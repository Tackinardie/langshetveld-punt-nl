import type { AanwezigheidAntwoord, TrainingAntwoord, Trainingsopties, WedstrijdAntwoord } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import * as r from "./regels";

const tr = (datum: string, p: Partial<TrainingAntwoord> = {}) =>
  ({ id: datum, datum, begintijd: "17:30", eindtijd: "18:45", status: "gepland", veld: null, deelveld: null, thema: null, aanwezig: 0, vastgelegd: 0, ...p }) as TrainingAntwoord;
const w = (aanvang: string) => ({ id: aanvang, aanvang, tegenstander: "SV Oostkade", status: "gepland" }) as WedstrijdAntwoord;

describe("trainingskalender (C08)", () => {
  it("toont hele weken, ook als de maand op maandag begint of op zondag eindigt", () => {
    const okt = r.maandrooster("2026-10");
    expect([okt[0], okt.at(-1), okt.length]).toEqual(["2026-09-28", "2026-11-01", 35]);
    const feb = r.maandrooster("2027-02"); // Maandag 1 tot en met zondag 28.
    expect([feb[0], feb.at(-1), feb.length]).toEqual(["2027-02-01", "2027-02-28", 28]);
    expect(r.maandrooster("2026-08")).toHaveLength(42);
    expect(r.maandrooster("2026-12").at(-1)).toBe("2027-01-03");
  });
  it("bladert over de jaarwisseling", () => {
    expect([r.schuifMaand("2026-12", 1), r.schuifMaand("2027-01", -1)]).toEqual(["2027-01", "2026-12"]);
  });
  it("zet een wedstrijd op de Nederlandse dag", () => {
    expect([...r.agenda([tr("2026-10-12")], [w("2026-10-10T22:30:00Z")]).keys()]).toEqual(["2026-10-12", "2026-10-11"]);
  });
  it("kiest vandaag, of de eerstvolgende training die doorgaat", () => {
    const dagen = r.agenda([tr("2026-10-07"), tr("2026-10-12", { status: "afgelast" }), tr("2026-10-14")], []);
    expect(r.standaarddag(dagen, "2026-10-07")).toBe("2026-10-07");
    expect(r.standaarddag(dagen, "2026-10-08")).toBe("2026-10-14");
    expect(r.standaarddag(dagen, "2026-10-20")).toBe("2026-10-20");
    expect([r.dagInMaand(dagen, "2026-10"), r.dagInMaand(dagen, "2026-11")]).toEqual(["2026-10-07", "2026-11-01"]);
  });
  it("kort de tegenstander en het veld in", () => {
    expect(["VV Rietveld", "v.v. De Waterkant", "SV Oostkade", "FC VV Haven", "Duinzicht", "Kring"].map(r.kortTegenstander)).toEqual(["Rietveld", "De Waterkant", "Oostkade", "Haven", "Duinzicht", "Kring"]);
    expect(r.veldVan({ veld: { id: "v", naam: "Sportpark De Kade – Veld 2" }, deelveld: "A" })).toBe("Veld 2A");
    expect(r.veldVan({ veld: { id: "v", naam: "Hoofdveld" }, deelveld: "B" })).toBe("Hoofdveld B");
    expect(r.veldVan({ veld: null, deelveld: null })).toBeNull();
  });
  it("vraagt om de aanwezigheid zolang er niemand op aanwezig staat", () => {
    const nu = Date.parse("2026-10-07T18:00:00Z");
    expect(r.nogInvullen(tr("2026-10-07"), nu)).toBe(true);
    expect(r.nogInvullen(tr("2026-10-07", { vastgelegd: 2 }), nu)).toBe(true); // Alleen vooraf afgemeld.
    expect(r.nogInvullen(tr("2026-10-07", { aanwezig: 9, vastgelegd: 11 }), nu)).toBe(false);
    expect(r.nogInvullen(tr("2026-10-08"), nu)).toBe(false);
    expect(r.nogInvullen(tr("2026-10-07", { status: "afgelast" }), nu)).toBe(false);
  });
});

describe("trainingsformulier (C09)", () => {
  const vast: Trainingsopties["vasteTrainingen"] = [
    { dag: 1, begintijd: "17:30", eindtijd: "18:45", veldId: "v2", deelveld: "A" },
    { dag: 3, begintijd: "17:30", eindtijd: "18:45", veldId: "v2", deelveld: "A" },
  ];
  it("neemt tijden en veld van de vaste training over", () => {
    const f = r.leegFormulier(vast, "2026-10-23");
    expect(f).toMatchObject({ datum: "2026-10-23", begintijd: "17:30", veld: "v2|A" });
    expect(r.leegFormulier([], "")).toMatchObject({ begintijd: "", veld: "" });
    expect(r.invoerVan(f, true)).toEqual({ datum: "2026-10-23", begintijd: "17:30", eindtijd: "18:45", veldId: "v2", deelveld: "A", thema: null });
  });
  it("noemt de vaste dagen", () => {
    expect([r.vasteDagen(vast), r.vasteDagen([vast[0]!]), r.vasteDagen([])]).toEqual(["maandag en woensdag", "maandag", ""]);
  });
  it("elke week alleen bij een nieuwe training, met een einddatum", () => {
    const f = { ...r.leegFormulier(vast, "2026-10-23"), herhalen: "wekelijks" as const };
    expect(r.controleer(f)).toEqual({ tot: "Kies tot wanneer" });
    expect(r.controleer({ ...f, tot: "2026-10-20" }).tot).toBeDefined();
    expect(r.aantalTrainingen({ ...f, tot: "2026-11-13" })).toBe(4);
    expect(r.invoerVan({ ...f, tot: "2026-11-13" }, true)).toHaveProperty("wekelijksTot", "2026-11-13");
    expect(r.invoerVan({ ...f, tot: "2026-11-13" }, false)).not.toHaveProperty("wekelijksTot");
  });
  it("controleert de tijden en toont de deelvelden", () => {
    expect(r.controleer({ ...r.leegFormulier(vast, "2026-10-23"), eindtijd: "17:00" })).toHaveProperty("eindtijd");
    const velden = [{ id: "v2", naam: "Veld 2", accommodatie: "De Kade", opdeling: "halve_velden" }] as unknown as Trainingsopties["velden"];
    expect(r.veldkeuzes(velden)[0]).toEqual({ waarde: "v2", label: "Veld 2" });
  });
});

describe("aanwezigheid (C10)", () => {
  const rij = (spelerId: string, status: AanwezigheidAntwoord["spelers"][number]["status"] = null, reden: string | null = null) => ({ spelerId, status, reden });
  const rijen = [rij("a"), rij("b", "afgemeld", "Verjaardag"), rij("c")];
  it("iedereen aanwezig laat een afmelding staan", () => {
    const x = r.restAanwezig(rijen, {});
    expect(r.tellers(rijen, x)).toEqual({ aanwezig: 2, afgemeld: 1, afwezig_zonder_bericht: 0, geblesseerd: 0, leeg: 0 });
    expect(r.teBewaren(rijen, x).map((s) => s.spelerId)).toEqual(["a", "c"]);
  });
  it("bij geblesseerd verdwijnt de reden (W3)", () => {
    expect(r.teBewaren(rijen, r.kies(rijen[1]!, {}, "geblesseerd"))).toEqual([{ spelerId: "b", status: "geblesseerd", reden: null }]);
  });
  it("nog eens tikken haalt de keuze weg; terug naar opgeslagen is geen wijziging", () => {
    const x = r.kies(rijen[0]!, {}, "aanwezig");
    expect(r.teBewaren(rijen, r.kies(rijen[0]!, x, "aanwezig"))).toEqual([]);
    expect(r.teBewaren(rijen, r.kies(rijen[1]!, {}, "afgemeld"))).toEqual([{ spelerId: "b", status: null, reden: null }]);
  });
});
