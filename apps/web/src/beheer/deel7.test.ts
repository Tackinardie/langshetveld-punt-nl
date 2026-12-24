import { naamKomtOvereen, type Logboekrij } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import {
  dagenTot,
  dagkop,
  gevolgen,
  isUitvoeren,
  logboekQuery,
  objectpad,
  perDag,
  periodeFilter,
  samenvatting,
  termijnTekst,
  urenOngedaanMaken,
  veldnaam,
  waardeTekst,
} from "./privacy/regels";

const rij = (r: Partial<Logboekrij>): Logboekrij => ({
  id: "00000000-0000-7000-8000-000000000001",
  tijd: "2026-12-14T09:12:00.000Z",
  wie: { staflidId: "00000000-0000-7000-8000-0000000000aa", naam: "Kees Bakker", profielfoto: null },
  actie: "gewijzigd",
  objecttype: "speler",
  objectId: "00000000-0000-7000-8000-0000000000bb",
  objectnaam: "Owen Dekker",
  persoon: { soort: "speler", id: "00000000-0000-7000-8000-0000000000bb", naam: "Owen Dekker" },
  kanaal: "beheermodule",
  wijzigingen: [{ veld: "rugnummer", oud: 11, nieuw: 2 }],
  referentie: null,
  importId: null,
  ...r,
});

describe("S22 Logboek", () => {
  it("periode naar van-datum", () => {
    expect(periodeFilter("vandaag", "2026-12-14")).toEqual({ van: "2026-12-14" });
    expect(periodeFilter("7", "2026-12-14")).toEqual({ van: "2026-12-08" });
    expect(periodeFilter("30", "2026-12-14")).toEqual({ van: "2026-11-15" });
    expect(periodeFilter("seizoen", "2026-12-14", "2026-07-01")).toEqual({ van: "2026-07-01" });
    expect(periodeFilter("alles", "2026-12-14")).toEqual({});
  });

  it("querystring zonder lege waarden, met cursor", () => {
    expect(logboekQuery({ van: "2026-12-08", zoek: "Owen" }, "abc")).toBe("?van=2026-12-08&zoek=Owen&na=abc");
    expect(logboekQuery({})).toBe("");
  });

  it("regels per dag, in volgorde", () => {
    const g = perDag([rij({ tijd: "2026-12-14T15:00:00" }), rij({ tijd: "2026-12-14T09:00:00" }), rij({ tijd: "2026-12-13T20:00:00" })]);
    expect(g.map((x) => [x.dag, x.rijen.length])).toEqual([
      ["2026-12-14", 2],
      ["2026-12-13", 1],
    ]);
  });

  it("dagkop: vandaag, gisteren, weekdag", () => {
    expect(dagkop("2026-12-14", "2026-12-14")[0]).toBe("Vandaag");
    expect(dagkop("2026-12-13", "2026-12-14")[0]).toBe("Gisteren");
    expect(dagkop("2026-12-10", "2026-12-14")[0]).toBe("Donderdag");
  });

  it("veldnamen en waarden leesbaar", () => {
    expect(veldnaam("rugnummer")).toBe("Rugnummer");
    expect(veldnaam("knvbRelatienummer")).toBe("KNVB-relatienummer");
    expect(veldnaam("vertrekdatum_reden")).toBe("Vertrekdatum reden");
    expect(waardeTekst(null)).toBe("—");
    expect(waardeTekst(true)).toBe("Ja");
    expect(waardeTekst(["links", "rechts"])).toBe("links, rechts");
    expect(waardeTekst("2026-06-30")).toBe("30 jun 2026");
  });

  it("namen van spelers blijven heel en er komt geen ruwe JSON in beeld", () => {
    expect(veldnaam("Noor Jansen")).toBe("Noor Jansen");
    expect(veldnaam("inDeBasis")).toBe("In de basis");
    expect(waardeTekst({ minutenPerPeriode: 30, timeOut: true })).toBe("Minuten per periode: 30, Time out: Ja");
  });

  it("een lange waarde staat alleen in het paneel", () => {
    const lang = Array.from({ length: 12 }, (_, i) => `Oefening ${i + 1} (10 min)`);
    expect(samenvatting(rij({ wijzigingen: [{ veld: "onderdelen", oud: [], nieuw: lang }] }))).toBe("Onderdelen");
  });

  it("samenvatting: eerste wijziging en het aantal extra", () => {
    expect(samenvatting(rij({}))).toBe("Rugnummer 11 → 2");
    expect(samenvatting(rij({ wijzigingen: [{ veld: "rugnummer", oud: 11, nieuw: 2 }, { veld: "geboortejaar", oud: 2015, nieuw: 2016 }] }))).toBe("Rugnummer 11 → 2 (+1)");
    expect(samenvatting(rij({ actie: "ingelogd", wijzigingen: null, referentie: "Met tweestapsverificatie" }))).toBe("Met tweestapsverificatie");
  });

  it("link naar het object", () => {
    expect(objectpad(rij({}))).toBe("/beheer/spelers/00000000-0000-7000-8000-0000000000bb");
    expect(objectpad(rij({ persoon: { soort: "staflid", id: "x", naam: "Ilse" } }))).toBe("/beheer/staf/x");
    expect(objectpad(rij({ persoon: null, objecttype: "team", objectId: "t" }))).toBe("/beheer/teams/t");
    expect(objectpad(rij({ persoon: null, objecttype: "veld", objectId: "v" }))).toBeNull();
  });

  it("import alleen binnen 24 uur ongedaan te maken", () => {
    const r = rij({ actie: "geimporteerd", importId: "i", tijd: "2026-12-14T10:00:00Z" });
    expect(urenOngedaanMaken(r, new Date("2026-12-14T21:00:00Z"))).toBe(13);
    expect(urenOngedaanMaken(r, new Date("2026-12-15T11:00:00Z"))).toBeNull();
    expect(urenOngedaanMaken({ ...r, importId: null }, new Date("2026-12-14T11:00:00Z"))).toBeNull();
  });
});

describe("S23 Privacyverzoeken", () => {
  it("termijn tot de uiterste datum", () => {
    expect(dagenTot("2026-12-18", "2026-12-14")).toBe(4);
    expect(termijnTekst("2026-12-18", "2026-12-14")).toBe("Nog 4 dagen");
    expect(termijnTekst("2026-12-15", "2026-12-14")).toBe("Nog 1 dag");
    expect(termijnTekst("2026-12-14", "2026-12-14")).toBe("Vandaag");
    expect(termijnTekst("2026-12-12", "2026-12-14")).toBe("2 dagen te laat");
  });

  it("anonimiseren en verwijderen voer je uit, de rest handel je af", () => {
    expect(isUitvoeren("anonimiseren")).toBe(true);
    expect(isUitvoeren("verwijderen")).toBe(true);
    expect(isUitvoeren("inzage")).toBe(false);
  });

  it("gevolgen per soort en persoon", () => {
    expect(gevolgen("anonimiseren", "speler").weg[0]).toContain("Geanonimiseerde speler");
    expect(gevolgen("anonimiseren", "staflid").weg[0]).toContain("Voormalig staflid");
    expect(gevolgen("verwijderen", "speler").blijft[0]).toContain("Verwijderde speler");
  });

  it("naam overtypen: hoofdletters en spaties tellen niet", () => {
    expect(naamKomtOvereen("Jelle Vos", "jelle  vos ")).toBe(true);
    expect(naamKomtOvereen("Jelle Vos", "JELLE VOS")).toBe(true);
    expect(naamKomtOvereen("Jelle Vos", "Jelle")).toBe(false);
  });
});
