import { describe, expect, it } from "vitest";
import { jaarUitDatum, leesImportregel, stelKoppelingVoor, stelVeldVoor } from "./importregels.js";

describe("importregels (S17)", () => {
  it("herkent gangbare kolomnamen, ook met hoofdletters, spaties en leestekens", () => {
    expect(stelVeldVoor("Roepnaam")).toBe("voornaam");
    expect(stelVeldVoor("Geb. datum")).toBe("geboortedatum");
    expect(stelVeldVoor("KNVB relatienummer")).toBe("knvbRelatienummer");
    expect(stelVeldVoor("BSN")).toBeNull();
    expect(stelVeldVoor("Adres")).toBeNull();
    // Elk veld hoogstens één keer; de exacte naam gaat voor een variant.
    expect(stelKoppelingVoor(["Roepnaam", "Voornaam", "Voornamen"])).toEqual([null, "voornaam", null]);
  });

  it("haalt alleen het jaar uit een geboortedatum en controleert de datum", () => {
    expect(jaarUitDatum("15-03-2016")).toBe(2016);
    expect(jaarUitDatum("5/3/2016")).toBe(2016);
    expect(jaarUitDatum("2016-03-15")).toBe(2016);
    expect(jaarUitDatum("42444")).toBe(2016);
    expect(jaarUitDatum("31-02-2016")).toBeNull();
    expect(jaarUitDatum("maart 2016")).toBeNull();
  });

  it("leest een regel met Nederlandse meldingen", () => {
    expect(leesImportregel({ voornaam: " Daan ", achternaam: "Berg", tussenvoegsel: "van der", geboortedatum: "15-03-2016", geslacht: "M", voorkeursvoet: "R" }, 2026)).toEqual({
      ok: true,
      waarden: { voornaam: "Daan", tussenvoegsel: "van der", achternaam: "Berg", geboortejaar: 2016, geslacht: "jongen_man", knvbRelatienummer: null, voorkeursvoet: "rechts", team: null, rugnummer: null },
    });
    expect(leesImportregel({ voornaam: "Daan", achternaam: "Berg" }, 2026)).toEqual({ ok: false, reden: "Geboortejaar of geboortedatum ontbreekt" });
    expect(leesImportregel({ voornaam: "Daan", achternaam: "Berg", geboortejaar: "1939" }, 2026)).toMatchObject({ ok: false });
    expect(leesImportregel({ voornaam: "Daan", achternaam: "Berg", geboortejaar: "2016", geslacht: "?" }, 2026)).toMatchObject({ ok: false });
    expect(leesImportregel({ voornaam: "Daan", achternaam: "Berg", geboortejaar: "2016", rugnummer: "100" }, 2026)).toMatchObject({ ok: false });
  });
});
