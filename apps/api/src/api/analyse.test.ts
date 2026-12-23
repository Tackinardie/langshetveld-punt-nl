/**
 * Analyse (S28): Bezetting, Doorstroom, doorklikken, filters onthouden en exporteren, tegen een echte
 * PostgreSQL 16. Fictieve club v.v. De Waterkant met een vorig seizoen 2025-2026 en de lichtingen
 * Middenbouw (JO en MO 10 t/m 12) en Bovenbouw (JO en MO 13 t/m 15).
 */
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../db/schema/index.js";
import { maakPool } from "../db/verbinding.js";
import type { Browser } from "../test/auth.js";
import { maakTestapp } from "../test/auth.js";
import { ingelogdStaflid } from "../test/beheer.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";

const spelvorm6 = { spelvorm: 6, periodes: 2, minutenPerPeriode: 25, timeOut: true, wisselregel: "doorlopend", veldafmeting: "kwart" } as const;
const spelvorm8 = { spelvorm: 8, periodes: 2, minutenPerPeriode: 30, timeOut: true, wisselregel: "doorlopend", veldafmeting: "half" } as const;
const vorigJaar = new Date("2025-08-01T10:00:00Z");

type Getallen = { vorigSeizoen: number; behouden: number; nieuw: number; vanAndereLichting: number; vertrokken: number; naarAndereLichting: number; ditSeizoen: number; percentageBehouden: number | null };

describe.skipIf(!TEST_DATABASE_URL)("Analyse (S28)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let cb: Browser;
  let tc: Browser;
  let tcZonder: Browser;
  let basis: string;
  const ids: Record<string, string> = {};
  const db = () => tdb.beheerDb;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    const c = waterkant.clubId;
    const nu = waterkant.seizoenId;

    const lichting = async (naam: string, van: number, tot: number) => {
      const [l] = await db().insert(s.lichting).values({ clubId: c, naam }).returning();
      for (let lk = van; lk <= tot; lk++) {
        await db().insert(s.lichtingCategorie).values([
          { clubId: c, lichtingId: l!.id, categorie: "JO", leeftijdsklasse: lk },
          { clubId: c, lichtingId: l!.id, categorie: "MO", leeftijdsklasse: lk },
        ]);
      }
      return l!.id;
    };
    ids.middenbouw = await lichting("Middenbouw", 10, 12);
    ids.bovenbouw = await lichting("Bovenbouw", 13, 15);

    cb = (await ingelogdStaflid(app, db(), c, { clubrol: "clubbeheerder" })).browser;
    tc = (await ingelogdStaflid(app, db(), c, { clubrol: "technisch_coordinator", lichtingIds: [ids.middenbouw] })).browser;
    tcZonder = (await ingelogdStaflid(app, db(), c, { clubrol: "technisch_coordinator" })).browser;

    const [vorig] = await db()
      .insert(s.seizoen)
      .values({ clubId: c, naam: "2025-2026", startdatum: "2025-07-01", einddatum: "2026-06-30", status: "afgesloten" })
      .returning();
    ids.vorig = vorig!.id;
    const team = async (seizoenId: string, leeftijdsklasse: number, volgnummer: number, w: typeof spelvorm6 | typeof spelvorm8) =>
      (await db().insert(s.team).values({ clubId: c, seizoenId, categorie: "JO", leeftijdsklasse, volgnummer, ...w }).returning())[0]!.id;
    ids.jo10vorig = await team(vorig!.id, 10, 1, spelvorm6);
    ids.jo12vorig = await team(vorig!.id, 12, 1, spelvorm8);
    ids.jo10 = await team(nu, 10, 1, spelvorm6);
    ids.jo11 = waterkant.teamId; // JO11-2, met Daan (2016) en een coach

    const speler = async (
      voornaam: string,
      geboortejaar: number,
      geslacht: string | null,
      teams: { teamId: string; seizoenId: string }[],
      extra: Partial<typeof s.speler.$inferInsert> = { aangemaaktOp: vorigJaar },
    ) => {
      const [sp] = await db().insert(s.speler).values({ clubId: c, voornaam, achternaam: "Waterkant", geboortejaar, geslacht, ...extra }).returning();
      for (const t of teams) await db().insert(s.teamlidmaatschap).values({ clubId: c, spelerId: sp!.id, ...t });
      return sp!.id;
    };
    // Behouden: vorig seizoen JO10-1, nu JO11-2.
    ids.anouk = await speler("Bram", 2016, "jongen_man", [
      { teamId: ids.jo10vorig, seizoenId: vorig!.id },
      { teamId: ids.jo11, seizoenId: nu },
    ]);
    // Vertrokken: speelde vorig seizoen, vertrok in september.
    ids.bo = await speler("Bo", 2016, "meisje_vrouw", [{ teamId: ids.jo10vorig, seizoenId: vorig!.id }], {
      aangemaaktOp: vorigJaar,
      status: "vertrokken",
      vertrekdatum: "2026-09-01",
    });
    // Naar Bovenbouw: vorig seizoen JO12-1, nu O13 zonder team.
    ids.cas = await speler("Cas", 2014, "jongen_man", [{ teamId: ids.jo12vorig, seizoenId: vorig!.id }]);
    // Nieuw dit seizoen, zonder team (O10).
    ids.dirk = await speler("Dirk", 2017, "jongen_man", [], {});
    // Vorig seizoen zonder team (O10), nu JO11-2: behouden.
    ids.eva = await speler("Eva", 2016, "meisje_vrouw", [{ teamId: ids.jo11, seizoenId: nu }]);
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  it("toont de bezetting van een lichting: kerncijfers, teams en leeftijdsopbouw", async () => {
    const r = await cb.get(`${basis}/analyse/bezetting?lichting=${ids.middenbouw}`);
    expect(r.statusCode, r.body).toBe(200);
    const b = r.json();
    expect(b.lichting).toMatchObject({ naam: "Middenbouw", omschrijving: "JO en MO 10 t/m 12" });
    expect(b.kerncijfers).toEqual({ teams: 2, spelers: 4, spelersVast: 3, spelersZonderTeam: 1, teamsZonderCoach: 1, teamsZonderCoachNamen: ["JO10-1"] });
    expect(b.teams).toEqual([
      expect.objectContaining({ naam: "JO10-1", spelvorm: 6, vast: 0, invallers: 0, verschil: -6, coach: false }),
      expect.objectContaining({ naam: "JO11-2", spelvorm: 8, vast: 3, verschil: -5, coach: true }),
    ]);
    expect(b.leeftijdsopbouw).toEqual([
      { geboortejaar: 2015, leeftijdscategorie: "O12", jongens: 0, meisjes: 0, onbekend: 0, totaal: 0 },
      { geboortejaar: 2016, leeftijdscategorie: "O11", jongens: 1, meisjes: 1, onbekend: 1, totaal: 3 },
      { geboortejaar: 2017, leeftijdscategorie: "O10", jongens: 1, meisjes: 0, onbekend: 0, totaal: 1 },
    ]);
  });

  it("filtert op categorie en team; aantallen per team kloppen met het teamdetail (S12)", async () => {
    const cat = (await cb.get(`${basis}/analyse/bezetting?lichting=${ids.middenbouw}&categorie=JO11`)).json();
    expect(cat.kerncijfers).toMatchObject({ teams: 1, spelers: 3, spelersZonderTeam: 0 });
    expect(cat.categorie).toEqual({ id: "JO11", naam: "JO11" });
    const team = (await cb.get(`${basis}/analyse/bezetting?team=${ids.jo10}`)).json();
    expect(team.kerncijfers).toMatchObject({ teams: 1, spelers: 0 });
    const detail = (await cb.get(`${basis}/teams/${ids.jo11}`)).json();
    expect(detail.selectie.vast).toHaveLength(3);
    expect((await cb.get(`${basis}/analyse/bezetting?categorie=onzin`)).statusCode).toBe(400);
  });

  it("berekent de doorstroom per geboortejaar ten opzichte van het vorige seizoen", async () => {
    const r = await cb.get(`${basis}/analyse/doorstroom?lichting=${ids.middenbouw}`);
    expect(r.statusCode, r.body).toBe(200);
    const d = r.json();
    expect(d.vorigSeizoen.naam).toBe("2025-2026");
    const rij = (jaar: number) => d.rijen.find((x: { geboortejaar: number }) => x.geboortejaar === jaar) as Getallen;
    expect(d.rijen.map((x: { geboortejaar: number }) => x.geboortejaar)).toEqual([2014, 2015, 2016, 2017]);
    expect(rij(2014)).toMatchObject({ vorigSeizoen: 1, naarAndereLichting: 1, ditSeizoen: 0, percentageBehouden: null });
    expect(rij(2016)).toMatchObject({ vorigSeizoen: 3, behouden: 2, vertrokken: 1, nieuw: 1, ditSeizoen: 3, percentageBehouden: 67 });
    expect(rij(2017)).toMatchObject({ vorigSeizoen: 0, nieuw: 1, ditSeizoen: 1 });
    expect(d.totaal).toEqual({ vorigSeizoen: 4, behouden: 2, nieuw: 2, vanAndereLichting: 0, vertrokken: 1, naarAndereLichting: 1, ditSeizoen: 4, percentageBehouden: 67 });
    // Vorig − vertrokken − naar andere lichting + nieuw = dit seizoen.
    const t = d.totaal as Getallen;
    expect(t.vorigSeizoen - t.vertrokken - t.naarAndereLichting + t.nieuw).toBe(t.ditSeizoen);

    // In de Bovenbouw komt Cas binnen als nieuw, uit een andere lichting.
    const boven = (await cb.get(`${basis}/analyse/doorstroom?lichting=${ids.bovenbouw}`)).json();
    expect(boven.totaal).toMatchObject({ vorigSeizoen: 0, nieuw: 1, vanAndereLichting: 1, ditSeizoen: 1 });

    // Zonder vorig seizoen: leeg, met de melding in de front-end.
    const eerste = (await cb.get(`${basis}/analyse/doorstroom?seizoen=${ids.vorig}`)).json();
    expect(eerste).toMatchObject({ vorigSeizoen: null, rijen: [] });
  });

  it("toont de spelers achter een staaf of een getal", async () => {
    const staaf = (await cb.get(`${basis}/analyse/spelers?lichting=${ids.middenbouw}&geboortejaar=2016`)).json();
    expect(staaf.items.map((x: { naam: string }) => x.naam).sort()).toEqual(["Bram Waterkant", "Daan van der Berg Waterkant", "Eva Waterkant"]);
    const weg = (await cb.get(`${basis}/analyse/spelers?lichting=${ids.middenbouw}&geboortejaar=2016&doorstroom=vertrokken`)).json();
    expect(weg.items).toEqual([expect.objectContaining({ naam: "Bo Waterkant", team: "JO10-1", status: "vertrokken" })]);
    const door = (await cb.get(`${basis}/analyse/spelers?lichting=${ids.middenbouw}&geboortejaar=2014&doorstroom=naar_andere_lichting`)).json();
    expect(door.items).toEqual([expect.objectContaining({ naam: "Cas Waterkant", team: "JO12-1" })]);
  });

  it("houdt een technisch coördinator binnen zijn lichtingen", async () => {
    const eigen = (await tc.get(`${basis}/analyse/bezetting`)).json();
    expect(eigen.lichting).toMatchObject({ naam: "Middenbouw" });
    expect(eigen.kerncijfers.spelers).toBe(4);
    expect((await tc.get(`${basis}/analyse/bezetting?lichting=${ids.bovenbouw}`)).statusCode).toBe(404);
    expect((await tc.get(`${basis}/analyse/spelers?lichting=${ids.bovenbouw}&geboortejaar=2014`)).statusCode).toBe(404);
    expect((await tc.post(`${basis}/analyse/export`, { lichting: ids.bovenbouw, tabblad: "bezetting", formaat: "csv" })).statusCode).toBe(404);
    // Een team uit een ander seizoen dan het gekozen bestaat hier niet.
    expect((await tc.get(`${basis}/analyse/bezetting?team=${ids.jo12vorig}`)).statusCode).toBe(404);
    const keuzes = (await tc.get(`${basis}/analyse/filters`)).json();
    expect(keuzes).toMatchObject({ heleClub: false, geenBereik: false });
    expect(keuzes.lichtingen.map((l: { naam: string }) => l.naam)).toEqual(["Middenbouw"]);
    expect(keuzes.teams.map((t: { naam: string }) => t.naam)).toEqual(["JO10-1", "JO11-2"]);

    // Zonder lichting als bereik: melding.
    expect((await tcZonder.get(`${basis}/analyse/filters`)).json()).toMatchObject({ geenBereik: true, lichtingen: [] });
    const geen = await tcZonder.get(`${basis}/analyse/bezetting`);
    expect(geen.statusCode).toBe(409);
    expect(geen.json()).toMatchObject({ fout: "geen_bereik" });
  });

  it("onthoudt de filters per gebruiker", async () => {
    const f = { seizoen: waterkant.seizoenId, lichting: ids.middenbouw, categorie: "JO11", team: null };
    const r = await cb.put(`${basis}/analyse/filters`, f);
    expect(r.statusCode, r.body).toBe(200);
    expect((await cb.get(`${basis}/analyse/filters`)).json().onthouden).toEqual(f);
    expect((await tc.get(`${basis}/analyse/filters`)).json().onthouden).toEqual({ seizoen: null, lichting: null, categorie: null, team: null });
  });

  it("exporteert het tabblad als CSV of PDF en legt dat vast in het logboek", async () => {
    const csv = await cb.post(`${basis}/analyse/export`, { lichting: ids.middenbouw, tabblad: "bezetting", formaat: "csv" });
    expect(csv.statusCode, csv.body).toBe(200);
    expect(csv.headers["content-type"]).toContain("text/csv");
    expect(csv.body).toContain("JO10-1;6-tegen-6;0;0;6;-6;Nee;0");
    expect(csv.body).not.toContain("Waterkant;"); // geen namen van spelers
    const stroom = await cb.post(`${basis}/analyse/export`, { lichting: ids.middenbouw, tabblad: "doorstroom", formaat: "csv" });
    expect(stroom.body).toContain("Totaal;;4;2;2;1;1;4;67%");
    const pdf = await cb.post(`${basis}/analyse/export`, { lichting: ids.middenbouw, tabblad: "bezetting", formaat: "pdf" });
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.rawPayload.subarray(0, 4).toString()).toBe("%PDF");
    const l = await db().execute<{ objectnaam: string }>(sql`
      select objectnaam from logboek where club_id = ${waterkant.clubId} and actie = 'geexporteerd' order by tijd`);
    expect(l.rows.map((x) => x.objectnaam)).toEqual(["Analyse bezetting", "Analyse doorstroom", "Analyse bezetting"]);
  });

  it("telt wie tijdens of per eind van het vorige seizoen stopte als vertrokken", async () => {
    const c = waterkant.clubId;
    const pad = `${basis}/analyse/doorstroom?lichting=${ids.middenbouw}`;
    const voor = (await cb.get(pad)).json().totaal as Getallen;
    const vertrokken = async (voornaam: string, vertrekdatum: string, beeindigdOp?: string) => {
      const [sp] = await db()
        .insert(s.speler)
        .values({ clubId: c, voornaam, achternaam: "Waterkant", geboortejaar: 2016, aangemaaktOp: new Date("2025-06-01T10:00:00Z"), status: "vertrokken", vertrekdatum })
        .returning();
      if (beeindigdOp)
        await db().insert(s.teamlidmaatschap).values({
          clubId: c, spelerId: sp!.id, teamId: ids.jo10vorig!, seizoenId: ids.vorig!, begonnenOp: "2025-07-01", beeindigdOp, eindeReden: "vertrokken",
        });
    };
    await vertrokken("Fleur", "2026-03-15", "2026-03-10");
    await vertrokken("Gijs", "2026-06-30", "2026-05-20");
    // Al weg op de eerste dag van het vorige seizoen: telt nergens.
    await vertrokken("Hugo", "2025-07-01");
    const na = (await cb.get(pad)).json().totaal as Getallen;
    expect(na).toMatchObject({ vorigSeizoen: voor.vorigSeizoen + 2, vertrokken: voor.vertrokken + 2, behouden: voor.behouden, nieuw: voor.nieuw, ditSeizoen: voor.ditSeizoen });
    expect(na.percentageBehouden).toBe(40);
    const weg = (await cb.get(`${basis}/analyse/spelers?lichting=${ids.middenbouw}&geboortejaar=2016&doorstroom=vertrokken`)).json();
    expect(weg.items.map((x: { naam: string; team: string | null }) => [x.naam, x.team])).toEqual([
      ["Bo Waterkant", "JO10-1"],
      ["Fleur Waterkant", "JO10-1"],
      ["Gijs Waterkant", "JO10-1"],
    ]);
  });

  it("telt een vastgelegd vertrek vóór de start van een komend seizoen als vertrokken", async () => {
    const c = waterkant.clubId;
    // Ver in de toekomst, zodat de test niet van de datum van vandaag afhangt.
    const seizoen = async (naam: string, startdatum: string, einddatum: string) =>
      (await db().insert(s.seizoen).values({ clubId: c, naam, startdatum, einddatum, status: "afgesloten" }).returning())[0]!.id;
    await seizoen("2097-2098", "2097-07-01", "2098-06-30");
    const komend = await seizoen("2098-2099", "2098-07-01", "2099-06-30");
    const pad = `${basis}/analyse/doorstroom?seizoen=${komend}`;
    const voor = (await cb.get(pad)).json().totaal as Getallen;
    await db().insert(s.speler).values({
      clubId: c, voornaam: "Ida", achternaam: "Waterkant", geboortejaar: 2016, aangemaaktOp: vorigJaar, status: "vertrokken", vertrekdatum: "2098-06-30",
    });
    const na = (await cb.get(pad)).json().totaal as Getallen;
    expect(na).toMatchObject({ vorigSeizoen: voor.vorigSeizoen + 1, vertrokken: voor.vertrokken + 1, ditSeizoen: voor.ditSeizoen });
  });

  it("is er niet voor een club zonder Analyse in de versie", async () => {
    await db().execute(sql`delete from abonnement_uitzondering where club_id = ${waterkant.clubId}`);
    await db().execute(sql`update abonnement set versie = 'selectie', status = 'actief', einddatum = '2027-06-30' where club_id = ${waterkant.clubId}`);
    const r = await cb.get(`${basis}/analyse/bezetting`);
    expect(r.statusCode).toBe(403);
    expect(r.json()).toMatchObject({ fout: "functie_niet_in_versie" });
  });
});
