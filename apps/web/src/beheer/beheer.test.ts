import type { SeizoenOverzicht } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { HOOFDMENU, menustand } from "./menu";
import { gekozenSeizoen } from "./omgeving";
import type { Recht } from "./omgeving";

const seizoen = (naam: string, status: SeizoenOverzicht["status"]): SeizoenOverzicht => ({
  id: naam,
  naam,
  startdatum: `${naam.slice(0, 4)}-07-01`,
  einddatum: `${naam.slice(5)}-06-30`,
  status,
  versie: "1",
  aantallen: null,
});

describe("seizoenkiezer (V5)", () => {
  const lijst = [seizoen("2025-2026", "afgesloten"), seizoen("2026-2027", "actief"), seizoen("2027-2028", "in_voorbereiding")];
  it("zonder seizoen in het adres: het actieve", () => {
    expect(gekozenSeizoen(lijst, null)?.naam).toBe("2026-2027");
  });
  it("met een seizoen in het adres: dat seizoen; onbekend: het actieve", () => {
    expect(gekozenSeizoen(lijst, "2025-2026")?.naam).toBe("2025-2026");
    expect(gekozenSeizoen(lijst, "1999-2000")?.naam).toBe("2026-2027");
  });
  it("een nieuwe club zonder actief seizoen: het nieuwste", () => {
    expect(gekozenSeizoen([seizoen("2027-2028", "in_voorbereiding")], null)?.naam).toBe("2027-2028");
    expect(gekozenSeizoen([], null)).toBeNull();
  });
});

describe("hoofdmenu per rol (hoofdstuk 3 en 5)", () => {
  const zichtbaar = (rechten: Record<string, Recht>) =>
    HOOFDMENU.map((m) => [m.label, menustand(m, (a) => rechten[a] ?? "nee")] as const).filter(([, s]) => s !== "verborgen");
  it("een technisch coördinator ziet geen Seizoenen en Privacy; Club via spelvormen", () => {
    const tc = zichtbaar({
      "overzicht.inzien": "bereik",
      "speler.inzien": "bereik",
      "team.inzien": "bereik",
      "analyse.inzien": "bereik",
      "seizoen.inzien": "ja",
      "seizoen.beheren": "nee",
      "staf.inzien": "bereik",
      "spelvorm.inzien": "ja",
    }).map(([l]) => l);
    expect(tc).toEqual(["Overzicht", "Spelers", "Teams", "Analyse", "Staf", "Club"]);
  });
  it("een functie buiten de versie krijgt een slot", () => {
    expect(zichtbaar({ "analyse.inzien": "niet_in_versie" })).toEqual([["Analyse", "slot"]]);
  });
});
