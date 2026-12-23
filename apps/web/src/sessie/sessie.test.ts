import type { Clubcontext, IkAntwoord } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { bestemming, geldigeKeuze, stijlclub } from "./sessie";

const club = (id: string, clubrol: Clubcontext["clubrol"], teamrollen: Clubcontext["teamrollen"] = []): Clubcontext => ({
  staflidId: id,
  club: { id: `club-${id}`, naam: "v.v. De Waterkant", korteNaam: "Waterkant", logo: null, kleur1: null, kleur2: null, kleur3: null },
  clubrol,
  tcHeleClub: false,
  tcLichtingen: [],
  teamrollen,
  tweestapVerplichtStaf: false,
});

const ik = (p: Partial<IkAntwoord> & { platform?: boolean } = {}): IkAntwoord => ({
  account: {
    id: "a",
    email: "kees.bakker@voorbeeld.nl",
    voornaam: "Kees",
    achternaam: "Bakker",
    telefoon: null,
    diplomas: [],
    diplomaToelichting: null,
    profielfoto: null,
    wachtwoordGewijzigdOp: null,
    isPlatformbeheerder: p.platform ?? false,
  },
  tweestap: { actief: true, verplicht: true, herstelcodesOver: 10 },
  tweestapInstellenVereist: false,
  emailInBehandeling: null,
  contexten: [],
  laatsteKeuze: null,
  ...p,
});

const coach = { teamId: "t", team: "JO10-1", rol: "coach" as const, label: "Coach JO10-1" };

describe("bestemming na inloggen (BEH-ID-08, S05, S33)", () => {
  it("eerst tweestap instellen als dat moet", () => {
    expect(bestemming(ik({ tweestapInstellenVereist: true, contexten: [club("1", "clubbeheerder")] }), null)).toBe("/tweestap-instellen");
  });
  it("één club met een beheerrol: direct naar beheer", () => {
    expect(bestemming(ik({ contexten: [club("1", "clubbeheerder")] }), null)).toBe("/beheer");
  });
  it("alleen een teamrol: de coach-app", () => {
    expect(bestemming(ik({ contexten: [club("1", "geen", [coach])] }), null)).toBe("/coach");
  });
  it("geen rol bij een club: het wachtscherm", () => {
    expect(bestemming(ik(), null)).toBe("/wachten");
  });
  it("meer clubs zonder keuze: kiezen; met een onthouden keuze: die club", () => {
    const twee = ik({ contexten: [club("1", "clubbeheerder"), club("2", "geen", [coach])] });
    expect(bestemming(twee, null)).toBe("/kiezen");
    expect(bestemming({ ...twee, laatsteKeuze: { staflidId: "2" } }, null)).toBe("/coach");
  });
  it("de keuze van het tabblad gaat voor de laatste keuze van het account (V4)", () => {
    const twee = ik({ contexten: [club("1", "clubbeheerder"), club("2", "geen", [coach])], laatsteKeuze: { staflidId: "2" } });
    expect(bestemming(twee, { staflidId: "1" })).toBe("/beheer");
    // Zonder teamrol bij die club is er geen coach-app.
    expect(bestemming(twee, { staflidId: "1", werkplek: "coach_app" })).toBe("/beheer");
  });
  it("beheerrol en teamrol bij dezelfde club: de gekozen werkplek, standaard beheer (BEH-ID-08)", () => {
    const beide = ik({ contexten: [club("1", "clubbeheerder", [coach])] });
    expect(bestemming(beide, null)).toBe("/beheer");
    expect(bestemming(beide, { staflidId: "1", werkplek: "coach_app" })).toBe("/coach");
  });
  it("een rol zonder team en zonder beheer: het wachtscherm", () => {
    expect(bestemming(ik({ contexten: [club("1", "geen")] }), null)).toBe("/wachten");
  });
  it("een keuze die niet meer bestaat telt niet", () => {
    const een = ik({ contexten: [club("1", "clubbeheerder")] });
    expect(geldigeKeuze(een, { staflidId: "weg" })).toEqual({ staflidId: "1" });
    expect(geldigeKeuze(een, { platform: true })).toEqual({ staflidId: "1" });
  });
  it("platformbeheerder zonder club gaat naar platformbeheer", () => {
    expect(bestemming(ik({ platform: true }), null)).toBe("/platform");
    expect(bestemming(ik({ platform: true, contexten: [club("1", "clubbeheerder")] }), null)).toBe("/kiezen");
  });
});

describe("clubkleuren op Mijn profiel (S21)", () => {
  it("volgt de gekozen club, anders de eerste", () => {
    const twee = ik({ contexten: [club("1", "geen", [coach]), club("2", "clubbeheerder")] });
    expect(stijlclub(twee, null)?.staflidId).toBe("1");
    expect(stijlclub(twee, { staflidId: "2" })?.staflidId).toBe("2");
  });

  it("geen clubkleuren in platformbeheer of zonder club", () => {
    expect(stijlclub(ik({ platform: true, contexten: [club("1", "clubbeheerder")] }), { platform: true })).toBeNull();
    expect(stijlclub(ik({ platform: true }), null)).toBeNull();
  });
});
