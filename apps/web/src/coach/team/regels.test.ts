import type { SeizoenSpeeltijd, Spelerseizoen } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { bijzonderheden, plekInTeams, posities, speeltijdtabel, totalen, trainingtekst } from "./regels";

type W = Spelerseizoen["wedstrijden"][number];
const w = (p: Partial<W> = {}): W => ({
  wedstrijdId: "w", teamId: "t", aanvang: "2026-10-03T08:30:00Z", tegenstander: "VV Rietveld", opstelling: true, basis: true, vak: 6, formatie: "1-3-2-2", spelvorm: 8,
  seconden: 2700, speelduur: 3600, doelpunten: 0, assists: 0, geleKaarten: 0, rodeKaarten: 0, ...p,
});

describe("spelersprofiel (C14)", () => {
  const seizoen = [w({ seconden: 2400, doelpunten: 1 }), w({ basis: false, vak: null, seconden: 1800, assists: 1 }), w({ vak: 5, geleKaarten: 1 }), w({ vak: 5, rodeKaarten: 1 })];

  it("telt het seizoen op; geel en rood zijn samen de kaarten", () => {
    expect(totalen(seizoen)).toEqual({ minuten: 160, basis: 3, doelpunten: 1, assists: 1, kaarten: 2 });
    expect(totalen([])).toEqual({ minuten: 0, basis: 0, doelpunten: 0, assists: 0, kaarten: 0 });
  });

  it("de regel achter een wedstrijd", () => {
    expect(bijzonderheden(seizoen[0]!)).toBe("Basis, 1 doelpunt");
    expect(bijzonderheden(seizoen[1]!)).toBe("Wissel, 1 assist");
    expect(bijzonderheden(w({ basis: false, vak: null, seconden: 0 }))).toBe("Niet ingevallen");
    expect(bijzonderheden(w({ opstelling: false, basis: false, vak: null, seconden: 0, doelpunten: 2, geleKaarten: 1 }))).toBe("Zonder opstelling, 2 doelpunten, 1 gele kaart");
  });

  it("posities: de meeste keren bovenaan, invallen onderaan; niet ingevallen telt niet", () => {
    expect(posities([...seizoen, w({ basis: false, vak: null, seconden: 0 }), w({ vak: null })])).toEqual([
      { naam: "Middenvelder links", keer: 2 },
      { naam: "Basis, plek niet vastgelegd", keer: 1 },
      { naam: "Middenvelder rechts", keer: 1 },
      { naam: "Ingevallen als wissel", keer: 1 },
    ]);
  });

  it("trainingen: één keer met de datum, vaker met het aantal", () => {
    const t = (datum: string, status: Spelerseizoen["trainingen"][number]["status"]) => ({ trainingId: datum, teamId: "t", datum, status });
    expect(trainingtekst([t("2026-09-14", "aanwezig"), t("2026-09-21", "afgemeld"), t("2026-09-28", "geblesseerd"), t("2026-10-05", "geblesseerd")])).toEqual({
      aanwezig: 1,
      totaal: 4,
      uitleg: ["Eén keer afgemeld, op 21 september", "2 keer geblesseerd"],
    });
  });

  it("de plek in de teams", () => {
    const team = (naam: string, type: "vast" | "invaller" | null) => ({ id: naam, naam, type, rugnummer: null });
    expect(plekInTeams([team("JO11-1", "vast"), team("JO13-1", "invaller")])).toBe("Vaste speler van JO11-1, invaller bij JO13-1");
    expect(plekInTeams([team("JO11-1", null)])).toBe("Nu niet in JO11-1");
  });
});

describe("speeltijd van het team (C15)", () => {
  const sp = (naam: string, rugnummer: number | null, seconden: number, type: "vast" | "invaller" | null = "vast") =>
    ({ spelerId: naam, naam, rugnummer, seconden, type }) as SeizoenSpeeltijd["spelers"][number];

  it("op rugnummer en niet op speeltijd (LF-10); wie niet in het team zit, onderaan en buiten het gemiddelde", () => {
    const t = speeltijdtabel({ speelduur: 7200, spelers: [sp("Milan", 16, 0, "invaller"), sp("Gast", null, 7200, null), sp("Noor", 9, 3600), sp("Fenna", 1, 7200)] });
    expect(t.team.map((r) => [r.speler.naam, r.minuten, r.deel])).toEqual([["Fenna", 120, 100], ["Noor", 60, 50], ["Milan", 0, 0]]);
    expect(t.overig.map((r) => r.speler.naam)).toEqual(["Gast"]);
    expect([t.gemiddeld, t.streep]).toEqual([60, 50]);
  });

  it("zonder gespeelde tijd geen deling door nul", () => {
    expect(speeltijdtabel({ speelduur: 0, spelers: [sp("Noor", 9, 0)] })).toMatchObject({ gemiddeld: 0, streep: 0 });
    expect(speeltijdtabel({ speelduur: 0, spelers: [] })).toMatchObject({ team: [], gemiddeld: 0 });
  });
});
