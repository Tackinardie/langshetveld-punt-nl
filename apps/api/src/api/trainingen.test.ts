/**
 * Trainingen uit de vaste trainingen (W6), losse trainingen, onderdelen, de oefeningenbibliotheek,
 * aanwezigheid (W3) en volledig verwijderen van een speler (W4). Tegen een echte PostgreSQL 16 met de
 * fictieve club v.v. De Waterkant: team JO11-2. De reeks loopt vanaf vandaag, dus de data in deze
 * tests worden berekend vanuit de datum van de database.
 */
import { randomUUID } from "node:crypto";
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

type Training = {
  id: string;
  datum: string;
  begintijd: string;
  eindtijd: string;
  status: string;
  thema: string | null;
  uitReeks: boolean;
  aangepast: boolean;
  versie: string;
  onderdelen: { volgorde: number; oefeningId: string | null; titel: string; duur: number; beschrijving: string | null }[];
  aanwezig: number;
};

/** ISO-weekdag (1 = maandag) van een datum als tekst. */
const weekdag = (d: string) => ((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
const plusDagen = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(!TEST_DATABASE_URL)("Trainingen en aanwezigheid (stap 4 deel 2)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let basis: string;
  let vandaag: string;
  const b: Record<string, Browser> = {};
  const sp: Record<string, string> = {};
  const db = () => tdb.beheerDb;

  const kalender = async (browser = b.coach!, q = "") => {
    const r = await browser.get(`${basis}/teams/${waterkant.teamId}/trainingskalender${q}`);
    expect(r.statusCode, r.body).toBe(200);
    return (r.json() as { items: Training[] }).items;
  };
  const vasteTrainingen = async (trainingen: Record<string, unknown>[]) => {
    const team = (await b.cb!.get(`${basis}/teams/${waterkant.teamId}`)).json() as { versie: string };
    const r = await b.cb!.put(`${basis}/teams/${waterkant.teamId}/trainingen`, { versie: team.versie, trainingen });
    expect(r.statusCode, r.body).toBe(200);
  };
  const losseTraining = async (browser: Browser, extra: Record<string, unknown> = {}) =>
    browser.post(`${basis}/teams/${waterkant.teamId}/trainingskalender`, {
      datum: plusDagen(vandaag, 3),
      begintijd: "10:00",
      eindtijd: "11:00",
      ...extra,
    });

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    vandaag = (await db().execute<{ d: string }>(sql`select current_date::text as d`)).rows[0]!.d;
    const c = waterkant.clubId;
    sp.daan = waterkant.spelerId;
    for (const [sleutel, voornaam] of [
      ["noor", "Noor"],
      ["sem", "Sem"],
    ] as const) {
      const [x] = await db().insert(s.speler).values({ clubId: c, voornaam, achternaam: "Visser", geboortejaar: 2016 }).returning();
      sp[sleutel] = x!.id;
      await db().insert(s.teamlidmaatschap).values({ clubId: c, teamId: waterkant.teamId, seizoenId: waterkant.seizoenId, spelerId: x!.id });
    }
    const team = waterkant.teamId;
    b.cb = (await ingelogdStaflid(app, db(), c, { clubrol: "clubbeheerder" })).browser;
    b.tc = (await ingelogdStaflid(app, db(), c, { clubrol: "technisch_coordinator", lichtingIds: [waterkant.lichtingId] })).browser;
    b.coach = (await ingelogdStaflid(app, db(), c, { clubrol: "geen", teamId: team, teamrol: "coach" })).browser;
    b.assistent = (await ingelogdStaflid(app, db(), c, { clubrol: "geen", teamId: team, teamrol: "assistent" })).browser;
    b.trainer = (await ingelogdStaflid(app, db(), c, { clubrol: "geen", teamId: team, teamrol: "trainer" })).browser;
    b.teammanager = (await ingelogdStaflid(app, db(), c, { clubrol: "geen", teamId: team, teamrol: "teammanager" })).browser;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  describe("reeks uit de vaste trainingen (W6)", () => {
    it("maakt de trainingen tot het einde van het seizoen en past alleen onaangeroerde aan", async () => {
      await vasteTrainingen([
        { dag: 2, begintijd: "17:30", eindtijd: "18:45", veldId: waterkant.veldId },
        { dag: 4, begintijd: "17:30", eindtijd: "18:45" },
      ]);
      const reeks = (await kalender()).filter((t) => t.uitReeks);
      expect(reeks.length).toBeGreaterThan(20);
      expect(reeks.every((t) => t.datum >= vandaag && t.datum <= "2027-06-30")).toBe(true);
      expect(new Set(reeks.map((t) => weekdag(t.datum)))).toEqual(new Set([2, 4]));
      // Nogmaals opslaan geeft geen dubbele trainingen.
      await vasteTrainingen([
        { dag: 2, begintijd: "17:30", eindtijd: "18:45", veldId: waterkant.veldId },
        { dag: 4, begintijd: "17:30", eindtijd: "18:45" },
      ]);
      expect((await kalender()).filter((t) => t.uitReeks)).toHaveLength(reeks.length);

      // Drie trainingen raakt iemand aan: een andere tijd, afgelast en met aanwezigheid.
      const dinsdagen = reeks.filter((t) => weekdag(t.datum) === 2);
      const donderdag = reeks.find((t) => weekdag(t.datum) === 4)!;
      const [gewijzigd, afgelast] = [dinsdagen[0]!, dinsdagen[1]!];
      const p = await b.trainer!.patch(`${basis}/trainingen/${gewijzigd.id}`, { versie: gewijzigd.versie, begintijd: "18:00", eindtijd: "19:00" });
      expect(p.statusCode, p.body).toBe(200);
      expect(p.json()).toMatchObject({ aangepast: true, begintijd: "18:00" });
      expect((await b.coach!.post(`${basis}/trainingen/${afgelast.id}/afgelasten`)).json().status).toBe("afgelast");
      const a = await b.assistent!.put(`${basis}/trainingen/${donderdag.id}/aanwezigheid`, { spelers: [{ spelerId: sp.daan, status: "aanwezig" }] });
      expect(a.statusCode, a.body).toBe(200);

      // Nieuwe vaste trainingen: dinsdag een kwartier langer, donderdag vervalt, vrijdag komt erbij.
      await vasteTrainingen([
        { dag: 2, begintijd: "17:30", eindtijd: "19:00", veldId: waterkant.veldId },
        { dag: 5, begintijd: "18:00", eindtijd: "19:00" },
      ]);
      const na = (await kalender()).filter((t) => t.uitReeks);
      const per = new Map(na.map((t) => [t.id, t]));
      expect(per.get(gewijzigd.id)).toMatchObject({ begintijd: "18:00", eindtijd: "19:00", aangepast: true });
      expect(per.get(afgelast.id)).toMatchObject({ status: "afgelast", eindtijd: "18:45" });
      expect(per.get(donderdag.id)).toMatchObject({ eindtijd: "18:45", aanwezig: 1 });
      // Onaangeroerde dinsdagen blijven dezelfde training en lopen langer door.
      expect(per.get(dinsdagen[2]!.id)).toMatchObject({ eindtijd: "19:00" });
      // Op de beschermde dinsdagen komt geen tweede training.
      expect(na.filter((t) => t.datum === gewijzigd.datum || t.datum === afgelast.datum)).toHaveLength(2);
      // Van de donderdagen blijft alleen die met aanwezigheid; de vrijdagen staan erin.
      expect(na.filter((t) => weekdag(t.datum) === 4).map((t) => t.id)).toEqual([donderdag.id]);
      expect(na.filter((t) => weekdag(t.datum) === 5).length).toBeGreaterThan(10);
    });

    it("een verplaatste training telt voor de dag waar zij vandaan komt: die dag wordt niet opnieuw gevuld", async () => {
      const vast = [{ dag: 2, begintijd: "17:30", eindtijd: "18:45", veldId: waterkant.veldId }];
      await vasteTrainingen(vast);
      const t = (await kalender()).filter((x) => x.uitReeks && !x.aangepast && x.status === "gepland" && weekdag(x.datum) === 2)[3]!;
      const p = await b.trainer!.patch(`${basis}/trainingen/${t.id}`, { versie: t.versie, datum: plusDagen(t.datum, 1) });
      expect(p.json()).toMatchObject({ datum: plusDagen(t.datum, 1), aangepast: true });
      await vasteTrainingen([{ ...vast[0]!, eindtijd: "19:00" }]);
      const na = await kalender();
      expect(na.filter((x) => x.datum === t.datum)).toEqual([]);
      expect(na.filter((x) => x.id === t.id)).toHaveLength(1);
    });

    it("archiveren van het team haalt de onaangeroerde toekomstige trainingen weg", async () => {
      const [team] = await db()
        .insert(s.team)
        .values({
          clubId: waterkant.clubId,
          seizoenId: waterkant.seizoenId,
          categorie: "JO",
          leeftijdsklasse: 9,
          volgnummer: 4,
          spelvorm: 6,
          periodes: 2,
          minutenPerPeriode: 25,
          timeOut: true,
          wisselregel: "doorlopend",
          veldafmeting: "kwart",
        })
        .returning();
      const detail = (await b.cb!.get(`${basis}/teams/${team!.id}`)).json() as { versie: string };
      const v = await b.cb!.put(`${basis}/teams/${team!.id}/trainingen`, {
        versie: detail.versie,
        trainingen: [{ dag: 3, begintijd: "17:00", eindtijd: "18:00" }],
      });
      expect(v.statusCode, v.body).toBe(200);
      const aantal = async () =>
        (await db().execute<{ n: number }>(sql`select count(*)::int as n from training where team_id = ${team!.id}::uuid`)).rows[0]!.n;
      expect(await aantal()).toBeGreaterThan(20);
      const na = (await b.cb!.get(`${basis}/teams/${team!.id}`)).json() as { versie: string };
      const r = await b.cb!.post(`${basis}/teams/${team!.id}/archiveren`, { versie: na.versie });
      expect(r.statusCode, r.body).toBe(200);
      expect(await aantal()).toBe(0);
    });
  });

  describe("losse trainingen en rechten (W2)", () => {
    it("trainer, coach en clubbeheerder plannen; assistent, teammanager en tc niet", async () => {
      for (const x of ["trainer", "coach", "cb"]) expect((await losseTraining(b[x]!)).statusCode, x).toBe(201);
      for (const x of ["assistent", "teammanager"]) expect((await losseTraining(b[x]!)).statusCode, x).toBe(403);
      expect((await losseTraining(b.tc!)).json().fout).toBe("geen_recht");
      for (const x of ["assistent", "teammanager", "tc"]) expect((await b[x]!.get(`${basis}/teams/${waterkant.teamId}/trainingskalender`)).statusCode, x).toBe(200);
    });

    it("controleert datum, tijden en veld, en is idempotent met een eigen id", async () => {
      expect((await losseTraining(b.coach!, { datum: "2027-08-01" })).json().velden[0].veld).toBe("datum");
      expect((await losseTraining(b.coach!, { eindtijd: "09:00" })).json().velden[0].veld).toBe("eindtijd");
      expect((await losseTraining(b.coach!, { veldId: randomUUID() })).json().velden[0].veld).toBe("veldId");
      const id = randomUUID();
      const eerste = await losseTraining(b.coach!, { id, thema: "Afronden" });
      expect(eerste.statusCode).toBe(201);
      expect(eerste.json()).toMatchObject({ id, thema: "Afronden", uitReeks: false, aangepast: false });
      const nogmaals = await losseTraining(b.coach!, { id, thema: "Afronden" });
      expect([nogmaals.statusCode, nogmaals.json().id]).toEqual([200, id]);
    });

    it("elke week tot een einddatum geeft losse trainingen, ook bij opnieuw versturen maar één keer (US-15.02)", async () => {
      const id = randomUUID();
      const begin = plusDagen(vandaag, 5);
      const extra = { id, datum: begin, thema: "Extra keeperstraining", wekelijksTot: plusDagen(begin, 20) };
      expect((await losseTraining(b.trainer!, extra)).statusCode).toBe(201);
      expect((await losseTraining(b.trainer!, extra)).statusCode).toBe(200);
      const gemaakt = (await kalender()).filter((t) => (t as unknown as { thema: string }).thema === extra.thema);
      expect(gemaakt.map((t) => [t.datum, t.uitReeks])).toEqual([0, 7, 14].map((n) => [plusDagen(begin, n), false]));
      for (const wekelijksTot of ["2027-08-01", vandaag]) {
        expect((await losseTraining(b.trainer!, { datum: begin, wekelijksTot })).json().velden[0].veld).toBe("wekelijksTot");
      }
    });

    it("de opties voor het formulier: velden, vaste trainingen en seizoen, alleen voor wie plant (C09)", async () => {
      const pad = `${basis}/teams/${waterkant.teamId}/trainingsopties`;
      const o = (await b.trainer!.get(pad)).json();
      expect(o.velden.map((v: { id: string }) => v.id)).toContain(waterkant.veldId);
      expect(o.seizoen.einddatum).toBe("2027-06-30");
      expect(Array.isArray(o.vasteTrainingen)).toBe(true);
      expect((await b.assistent!.get(pad)).statusCode).toBe(403);
    });

    it("een training uit de reeks kan niet weg, alleen worden afgelast; een losse wel", async () => {
      const reeks = (await kalender()).find((t) => t.uitReeks && t.status === "gepland")!;
      const r = await b.coach!.delete(`${basis}/trainingen/${reeks.id}`);
      expect([r.statusCode, r.json().fout]).toEqual([409, "training_uit_reeks"]);
      const los = (await losseTraining(b.coach!)).json() as Training;
      expect((await b.coach!.delete(`${basis}/trainingen/${los.id}`)).statusCode).toBe(204);
      expect((await b.coach!.get(`${basis}/trainingen/${los.id}`)).statusCode).toBe(404);
      // Afgelasten en terugzetten.
      expect((await b.assistent!.post(`${basis}/trainingen/${reeks.id}/afgelasten`)).statusCode).toBe(403);
      expect((await b.trainer!.post(`${basis}/trainingen/${reeks.id}/afgelasten`)).json().status).toBe("afgelast");
      expect((await b.coach!.post(`${basis}/trainingen/${reeks.id}/herstellen`)).json().status).toBe("gepland");
    });

    it("Aftrap: zonder de functie trainingen wel afgelasten en aanwezigheid, niet plannen", async () => {
      await db().execute(sql`update abonnement set versie = 'aftrap', status = 'actief' where club_id = ${waterkant.clubId}::uuid`);
      try {
        expect((await losseTraining(b.coach!)).json().fout).toBe("functie_niet_in_versie");
        const reeks = (await kalender()).find((t) => t.uitReeks && t.status === "gepland")!;
        expect((await b.coach!.post(`${basis}/trainingen/${reeks.id}/afgelasten`)).statusCode).toBe(200);
        await b.coach!.post(`${basis}/trainingen/${reeks.id}/herstellen`);
        const a = await b.teammanager!.put(`${basis}/trainingen/${reeks.id}/aanwezigheid`, { spelers: [{ spelerId: sp.noor, status: "aanwezig" }] });
        expect(a.statusCode, a.body).toBe(200);
        expect((await b.coach!.post(`${basis}/oefeningen`, { naam: "Pionnenslalom" })).json().fout).toBe("functie_niet_in_versie");
      } finally {
        await db().execute(sql`update abonnement set versie = 'topklasse', status = 'pilot' where club_id = ${waterkant.clubId}::uuid`);
      }
    });
  });

  describe("onderdelen en oefeningenbibliotheek", () => {
    it("coach en trainer beheren de bibliotheek; namen zijn uniek", async () => {
      const o = await b.trainer!.post(`${basis}/oefeningen`, { naam: "Vier tegen twee", thema: "Positiespel", duur: 12, beschrijving: "Kleine rondo" });
      expect(o.statusCode, o.body).toBe(201);
      expect((await b.assistent!.post(`${basis}/oefeningen`, { naam: "Iets" })).statusCode).toBe(403);
      expect((await b.tc!.post(`${basis}/oefeningen`, { naam: "Iets" })).statusCode).toBe(403);
      const dubbel = await b.coach!.post(`${basis}/oefeningen`, { naam: "vier TEGEN twee" });
      expect(dubbel.json().velden[0]).toMatchObject({ veld: "naam", code: "bestaat_al" });
      const oef = o.json() as { id: string; versie: string };
      const w = await b.cb!.patch(`${basis}/oefeningen/${oef.id}`, { versie: oef.versie, status: "gearchiveerd" });
      expect([w.statusCode, w.json().status]).toEqual([200, "gearchiveerd"]);
      const lijst = (await b.assistent!.get(`${basis}/oefeningen`)).json() as { items: { naam: string }[] };
      expect(lijst.items.map((x) => x.naam)).toContain("Vier tegen twee");
    });

    it("slaat de onderdelen in één keer op, met titel en beschrijving uit de oefening", async () => {
      const oef = (await b.coach!.post(`${basis}/oefeningen`, { naam: "Positiespel 5 tegen 3", duur: 15, beschrijving: "Twee kleuren" })).json() as { id: string };
      const t = (await losseTraining(b.coach!)).json() as Training;
      const r = await b.trainer!.put(`${basis}/trainingen/${t.id}/onderdelen`, {
        versie: t.versie,
        onderdelen: [
          { titel: "Warming-up", duur: 10 },
          { oefeningId: oef.id, duur: 20 },
        ],
      });
      expect(r.statusCode, r.body).toBe(200);
      const na = r.json() as Training;
      expect(na.onderdelen).toEqual([
        { volgorde: 1, oefeningId: null, titel: "Warming-up", duur: 10, thema: null, beschrijving: null },
        { volgorde: 2, oefeningId: oef.id, titel: "Positiespel 5 tegen 3", duur: 20, thema: null, beschrijving: "Twee kleuren" },
      ]);
      // Met de oude versie: iemand anders was eerder.
      const oud = await b.coach!.put(`${basis}/trainingen/${t.id}/onderdelen`, { versie: t.versie, onderdelen: [] });
      expect(oud.statusCode).toBe(409);
      const leeg = await b.coach!.put(`${basis}/trainingen/${t.id}/onderdelen`, { versie: na.versie, onderdelen: [{ duur: 10 }] });
      expect(leeg.json().velden[0].veld).toBe("onderdelen.0.titel");
      expect((await b.assistent!.put(`${basis}/trainingen/${t.id}/onderdelen`, { versie: na.versie, onderdelen: [] })).statusCode).toBe(403);
    });
  });

  describe("aanwezigheid", () => {
    it("legt aanwezigheid vast; bij een blessure geen reden (W3)", async () => {
      const speeltijd = async () => {
        const sz = (await b.coach!.get(`${basis}/teams/${waterkant.teamId}/speeltijd`)).json() as {
          trainingen: number;
          spelers: { spelerId: string; aanwezigTrainingen: number; vastgelegdTrainingen: number }[];
        };
        const per = new Map(sz.spelers.map((x) => [x.spelerId, x.aanwezigTrainingen]));
        const noorVastgelegd = sz.spelers.find((x) => x.spelerId === sp.noor)!.vastgelegdTrainingen;
        return { trainingen: sz.trainingen, daan: per.get(sp.daan!)!, noor: per.get(sp.noor!)!, noorVastgelegd };
      };
      const voor = await speeltijd();
      const t = (await losseTraining(b.coach!, { datum: plusDagen(vandaag, -1) })).json() as Training;
      const pad = `${basis}/trainingen/${t.id}/aanwezigheid`;
      const leeg = (await b.assistent!.get(pad)).json() as { spelers: { spelerId: string; status: string | null }[] };
      expect(leeg.spelers.map((x) => x.spelerId).sort()).toEqual([sp.daan, sp.noor, sp.sem].sort());
      expect(leeg.spelers.every((x) => x.status === null)).toBe(true);
      const metReden = await b.assistent!.put(pad, {
        spelers: [{ spelerId: sp.sem, status: "geblesseerd", reden: "Enkel" }],
      });
      expect(metReden.json().velden[0].veld).toBe("spelers.0.reden");
      const r = await b.assistent!.put(pad, {
        spelers: [
          { spelerId: sp.daan, status: "aanwezig" },
          { spelerId: sp.noor, status: "afgemeld", reden: "Verjaardag" },
          { spelerId: sp.sem, status: "geblesseerd" },
        ],
      });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json().spelers).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ spelerId: sp.noor, status: "afgemeld", reden: "Verjaardag" }),
          expect.objectContaining({ spelerId: sp.sem, status: "geblesseerd", reden: null }),
        ]),
      );
      expect((await b.tc!.put(pad, { spelers: [{ spelerId: sp.daan, status: null }] })).statusCode).toBe(403);
      // Leeg maken haalt de registratie weg.
      const weg = await b.trainer!.put(pad, { spelers: [{ spelerId: sp.sem, status: null }] });
      expect(weg.json().spelers.find((x: { spelerId: string }) => x.spelerId === sp.sem).status).toBeNull();

      // De speeltijd telt de gehouden training en de aanwezigheid mee; afgemeld telt niet.
      expect(await speeltijd()).toEqual({ trainingen: voor.trainingen + 1, daan: voor.daan + 1, noor: voor.noor, noorVastgelegd: voor.noorVastgelegd + 1 });
    });

    it("ook bij een wedstrijd; een afgelaste training niet", async () => {
      const w = await b.coach!.post(`${basis}/teams/${waterkant.teamId}/wedstrijden`, {
        aanvang: "2027-03-13T09:00:00.000Z",
        tegenstander: "SV Oostkade JO11-1",
        thuisUit: "thuis",
        soort: "competitie",
      });
      expect(w.statusCode, w.body).toBe(201);
      const pad = `${basis}/wedstrijden/${w.json().id}/aanwezigheid`;
      const r = await b.teammanager!.put(pad, { spelers: [{ spelerId: sp.noor, status: "afwezig_zonder_bericht" }] });
      expect(r.statusCode, r.body).toBe(200);
      expect((await b.tc!.get(pad)).json().spelers).toEqual(
        expect.arrayContaining([expect.objectContaining({ spelerId: sp.noor, status: "afwezig_zonder_bericht" })]),
      );
      const t = (await losseTraining(b.coach!)).json() as Training;
      await b.coach!.post(`${basis}/trainingen/${t.id}/afgelasten`);
      const a = await b.coach!.put(`${basis}/trainingen/${t.id}/aanwezigheid`, { spelers: [{ spelerId: sp.daan, status: "aanwezig" }] });
      expect(a.statusCode).toBe(422);
    });
  });

  describe("volledig verwijderen van een speler (W4)", () => {
    it("kaarten, blessure en aanwezigheid gaan weg; doelpunt en wissel blijven zonder naam", async () => {
      const [bram] = await db()
        .insert(s.speler)
        .values({ clubId: waterkant.clubId, voornaam: "Bram", achternaam: "Kok", geboortejaar: 2016 })
        .returning();
      await db()
        .insert(s.teamlidmaatschap)
        .values({ clubId: waterkant.clubId, teamId: waterkant.teamId, seizoenId: waterkant.seizoenId, spelerId: bram!.id });
      const w = (
        await b.coach!.post(`${basis}/teams/${waterkant.teamId}/wedstrijden`, {
          aanvang: "2027-03-20T09:00:00.000Z",
          tegenstander: "VV Rietlanden JO11-3",
          thuisUit: "uit",
          soort: "competitie",
        })
      ).json() as { id: string };
      const sel = (await b.coach!.get(`${basis}/wedstrijden/${w.id}/selectie`)).json();
      await b.coach!.put(`${basis}/wedstrijden/${w.id}/selectie`, {
        versie: sel.versie,
        spelers: [
          { spelerId: bram!.id, basis: true, vak: 1, rugnummer: 9 },
          { spelerId: sp.noor, basis: false, vak: null, rugnummer: null },
        ],
      });
      const tijd = (sec: number) => new Date(Date.parse("2027-03-20T09:00:00Z") + sec * 1000).toISOString();
      const g = (soort: string, seconde: number, extra: Record<string, unknown> = {}) => ({ id: randomUUID(), soort, periode: 1, seconde, tijdstip: tijd(seconde), ...extra });
      const s1 = await b.coach!.post(`${basis}/wedstrijden/${w.id}/gebeurtenissen`, {
        toestel: "A",
        sinds: 0,
        gebeurtenissen: [
          g("periode_begonnen", 0),
          g("doelpunt_voor", 120, { spelerId: bram!.id }),
          g("gele_kaart", 300, { spelerId: bram!.id }),
          g("blessure", 400, { spelerId: bram!.id }),
          g("wissel", 500, { spelerId: bram!.id, tweedeSpelerId: sp.noor }),
        ],
      });
      expect(s1.statusCode, s1.body).toBe(200);
      await b.coach!.put(`${basis}/wedstrijden/${w.id}/aanwezigheid`, { spelers: [{ spelerId: bram!.id, status: "aanwezig" }] });

      const v = await b.cb!.post(`${basis}/privacyverzoeken`, {
        persoonsoort: "speler",
        persoonId: bram!.id,
        soort: "verwijderen",
        ingediendDoor: "persoon",
        ontvangenOp: vandaag,
      });
      expect(v.statusCode, v.body).toBe(201);
      const r = await b.cb!.post(`${basis}/privacyverzoeken/${v.json().id}/verwijderen`, { bevestiging: "Bram Kok" });
      expect(r.statusCode, r.body).toBe(200);

      const over = await db().execute<{ soort: string; speler_id: string | null; tweede_speler_id: string | null }>(sql`
        select soort, speler_id, tweede_speler_id from gebeurtenis where wedstrijd_id = ${w.id}::uuid order by seconde`);
      expect(over.rows).toEqual([
        { soort: "periode_begonnen", speler_id: null, tweede_speler_id: null },
        { soort: "doelpunt_voor", speler_id: null, tweede_speler_id: null },
        { soort: "wissel", speler_id: null, tweede_speler_id: sp.noor },
      ]);
      const sel2 = (await b.coach!.get(`${basis}/wedstrijden/${w.id}/selectie`)).json() as { spelers: { spelerId: string }[] };
      expect(sel2.spelers.map((x) => x.spelerId)).toEqual([sp.noor]);
      expect((await db().execute(sql`select 1 from aanwezigheid where speler_id = ${bram!.id}::uuid`)).rows).toHaveLength(0);
      const verslag = (await b.coach!.get(`${basis}/wedstrijden/${w.id}/verslag`)).json();
      expect(verslag.stand).toMatchObject({ voor: 1, tegen: 0 });
    });
  });

  describe("activeren van een nieuw seizoen (W6)", () => {
    it("maakt de trainingen van de teams uit hun vaste trainingen", async () => {
      const [nieuw] = await db()
        .insert(s.seizoen)
        .values({ clubId: waterkant.clubId, naam: "2027-2028", startdatum: "2027-07-01", einddatum: "2028-06-30", status: "in_voorbereiding" })
        .returning();
      const [team] = await db()
        .insert(s.team)
        .values({
          clubId: waterkant.clubId,
          seizoenId: nieuw!.id,
          categorie: "JO",
          leeftijdsklasse: 12,
          volgnummer: 1,
          spelvorm: 8,
          periodes: 2,
          minutenPerPeriode: 30,
          timeOut: false,
          wisselregel: "doorlopend",
          veldafmeting: "half",
        })
        .returning();
      await db().insert(s.vasteTraining).values({ clubId: waterkant.clubId, teamId: team!.id, dag: 1, begintijd: "18:00", eindtijd: "19:15" });
      const r = await b.cb!.post(`${basis}/seizoenen/${nieuw!.id}/activeren`, { voorStartdatumBevestigd: true });
      expect(r.statusCode, r.body).toBe(200);
      const t = await db().execute<{ n: number; eerste: string; laatste: string }>(sql`
        select count(*)::int as n, min(datum)::text as eerste, max(datum)::text as laatste
        from training where team_id = ${team!.id}::uuid and uit_reeks`);
      expect(t.rows[0]).toEqual({ n: 52, eerste: "2027-07-05", laatste: "2028-06-26" });
    });
  });
});
