import { describe, expect, it } from "vitest";
import { z } from "zod";
import { categorienaam, spelvormcategorieVan } from "./categorie.js";
import { veldfoutenUitZod } from "./fouten.js";
import { beschikbareFuncties } from "./functies.js";
import { ACTIES, RECHTEN, rechtenVoor, rechtMetVersie } from "./rechten.js";
import { deelveldnaam, deelveldPast } from "./veld.js";

const CATALOGUS = [
  { code: "beheer", aftrap: true, selectie: true, topklasse: true },
  { code: "huisstijl.kleuren", aftrap: false, selectie: true, topklasse: true },
  { code: "rol.technisch-coordinator", aftrap: false, selectie: false, topklasse: true },
  { code: "analyse", aftrap: false, selectie: false, topklasse: true },
  { code: "export", aftrap: false, selectie: true, topklasse: true },
];

describe("rechtenmatrix (hoofdstuk 5, B2)", () => {
  it("de clubbeheerder mag alles in de beheermodule; de coördinator nooit club, staf beheren of importeren", () => {
    for (const a of ACTIES) expect(RECHTEN[a].clubbeheerder, a).toBe("ja");
    for (const a of ["club.wijzigen", "staf.beheren", "speler.importeren", "speler.vertrekken", "logboek.inzien", "team.beheren"] as const) {
      expect(RECHTEN[a].technisch_coordinator, a).toBe("nee");
    }
    expect(RECHTEN["speler.wijzigen"].technisch_coordinator).toBe("bereik");
    expect(RECHTEN["spelvorm.inzien"].technisch_coordinator).toBe("ja");
  });

  it("houdt rekening met de versie van de club (API-08)", () => {
    const aftrap = beschikbareFuncties({ versie: "aftrap", status: "actief" }, CATALOGUS);
    expect(rechtMetVersie("club.kleuren", "clubbeheerder", aftrap)).toBe("niet_in_versie");
    expect(rechtMetVersie("club.wijzigen", "clubbeheerder", aftrap)).toBe("ja");
    // Zonder de rol in de versie heeft een technisch coördinator nergens recht op.
    expect(rechtMetVersie("lichting.inzien", "technisch_coordinator", aftrap)).toBe("niet_in_versie");
    const top = beschikbareFuncties({ versie: "topklasse", status: "actief" }, CATALOGUS);
    expect(rechtenVoor("technisch_coordinator", top)).toMatchObject({ "analyse.inzien": "bereik", "club.wijzigen": "nee" });
  });

  it("pilot en proef geven alles van Topklasse; uitzonderingen gaan voor", () => {
    const pilot = beschikbareFuncties({ versie: "aftrap", status: "pilot" }, CATALOGUS, [{ functieCode: "analyse", stand: "uit" }]);
    expect(pilot.has("rol.technisch-coordinator")).toBe(true);
    expect(pilot.has("analyse")).toBe(false);
    const met = beschikbareFuncties({ versie: "aftrap", status: "actief" }, CATALOGUS, [{ functieCode: "analyse", stand: "aan" }]);
    expect(met.has("analyse")).toBe(true);
  });
});

describe("veldfouten (API-05)", () => {
  it("vertaalt zod-fouten naar Nederlandse meldingen per veld", () => {
    const r = z.object({ naam: z.string().min(1).max(3), aantal: z.number() }).strict().safeParse({ naam: "lang", x: 1 });
    expect(veldfoutenUitZod(r.error!.issues)).toEqual(
      expect.arrayContaining([
        { veld: "naam", code: "te_lang", melding: "Dit is te lang" },
        { veld: "aantal", code: "verplicht", melding: "Vul dit veld in" },
        expect.objectContaining({ veld: "x", code: "onbekend_veld" }),
      ]),
    );
    const eigen = z.object({ s: z.string().regex(/^\d{4}$/, "Gebruik vier cijfers") }).safeParse({ s: "a" });
    expect(veldfoutenUitZod(eigen.error!.issues)[0]!.melding).toBe("Gebruik vier cijfers");
  });
});

describe("velden en categorieën", () => {
  it("geeft deelvelden een letter achter het veldnummer (4.3)", () => {
    expect(deelveldnaam("Veld 2", "A")).toBe("2A");
    expect(deelveldnaam("Hoofdveld", "B")).toBe("Hoofdveld B");
    expect(deelveldPast("helften", "C")).toBe(false);
    expect(deelveldPast("kwarten", "D")).toBe(true);
    expect(deelveldPast("niet", null)).toBe(true);
  });

  it("noemt categorieën zoals in de schermen", () => {
    expect(categorienaam({ categorie: "MO", leeftijdsklasse: 13 })).toBe("MO13");
    expect(categorienaam({ categorie: "veteranen", veteranencategorieNaam: "Heren 35+" })).toBe("Heren 35+");
    expect(spelvormcategorieVan("JO", 11)).toBe("O11");
    expect(spelvormcategorieVan("veteranen", null)).toBeNull();
  });
});
