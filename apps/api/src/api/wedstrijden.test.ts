/**
 * Wedstrijden, selectie, synchroniseren, verslag en speeltijd (stap 4), met de rechten per teamrol (W2)
 * en de regels voor samen registreren (W5). Tegen een echte PostgreSQL 16 met de fictieve club
 * v.v. De Waterkant: team JO11-2 (8-tegen-8, 2 × 30 minuten).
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

const AANVANG = "2027-03-13T09:00:00.000Z";
const t = (seconden: number, periode = 1) =>
  new Date(Date.parse(AANVANG) + (periode - 1) * 35 * 60_000 + seconden * 1000).toISOString();

type Gebeurtenis = Record<string, unknown> & { id: string; soort: string };
const g = (soort: string, periode: number | null, seconde: number | null, extra: Record<string, unknown> = {}): Gebeurtenis => ({
  id: randomUUID(),
  soort,
  periode,
  seconde,
  tijdstip: t(seconde ?? 0, periode ?? 1),
  ...extra,
});

describe.skipIf(!TEST_DATABASE_URL)("Wedstrijden (stap 4)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let basis: string;
  const b: Record<string, Browser> = {};
  const sp: Record<string, string> = {};
  let anderTeamId: string;
  const db = () => tdb.beheerDb;

  const nieuweWedstrijd = async (browser = b.coach!, extra: Record<string, unknown> = {}) => {
    const r = await browser.post(`${basis}/teams/${waterkant.teamId}/wedstrijden`, {
      aanvang: AANVANG,
      tegenstander: "SV Oostkade JO11-1",
      thuisUit: "thuis",
      soort: "competitie",
      veldId: waterkant.veldId,
      ...extra,
    });
    expect(r.statusCode, r.body).toBe(201);
    return r.json() as { id: string; versie: string; status: string; spelvorm: number; periodes: number; minutenPerPeriode: number };
  };
  const sync = (browser: Browser, wedstrijdId: string, toestel: string, gebeurtenissen: Gebeurtenis[], sinds = 0) =>
    browser.post(`${basis}/wedstrijden/${wedstrijdId}/gebeurtenissen`, { toestel, sinds, gebeurtenissen });

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    const c = waterkant.clubId;
    sp.daan = waterkant.spelerId;
    for (const [sleutel, voornaam, achternaam] of [
      ["noor", "Noor", "Jansen"],
      ["sem", "Sem", "Visser"],
      ["lars", "Lars", "de Boer"],
      ["fenna", "Fenna", "Smit"],
    ] as const) {
      const [x] = await db().insert(s.speler).values({ clubId: c, voornaam, achternaam, geboortejaar: 2016 }).returning();
      sp[sleutel] = x!.id;
      await db().insert(s.teamlidmaatschap).values({ clubId: c, teamId: waterkant.teamId, seizoenId: waterkant.seizoenId, spelerId: x!.id });
    }
    // Lars is geblesseerd op de dag van de wedstrijd.
    await db().insert(s.beschikbaarheid).values({ clubId: c, spelerId: sp.lars!, soort: "geblesseerd", van: "2027-03-01", tot: "2027-03-20" });
    const [ander] = await db()
      .insert(s.team)
      .values({
        clubId: c,
        seizoenId: waterkant.seizoenId,
        categorie: "JO",
        leeftijdsklasse: 9,
        volgnummer: 1,
        spelvorm: 6,
        periodes: 2,
        minutenPerPeriode: 25,
        timeOut: true,
        wisselregel: "doorlopend",
        veldafmeting: "kwart",
      })
      .returning();
    anderTeamId = ander!.id;
    const team = waterkant.teamId;
    b.cb = (await ingelogdStaflid(app, db(), c, { clubrol: "clubbeheerder" })).browser;
    b.tc = (await ingelogdStaflid(app, db(), c, { clubrol: "technisch_coordinator", lichtingIds: [waterkant.lichtingId] })).browser;
    b.coach = (await ingelogdStaflid(app, db(), c, { clubrol: "geen", teamId: team, teamrol: "coach" })).browser;
    b.assistent = (await ingelogdStaflid(app, db(), c, { clubrol: "geen", teamId: team, teamrol: "assistent" })).browser;
    b.trainer = (await ingelogdStaflid(app, db(), c, { clubrol: "geen", teamId: team, teamrol: "trainer" })).browser;
    b.teammanager = (await ingelogdStaflid(app, db(), c, { clubrol: "geen", teamId: team, teamrol: "teammanager" })).browser;
    b.andereCoach = (await ingelogdStaflid(app, db(), c, { clubrol: "geen", teamId: anderTeamId, teamrol: "coach" })).browser;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  describe("rechten per teamrol (W2)", () => {
    it("wedstrijdprogramma: coach, teammanager en clubbeheerder; de rest niet", async () => {
      await nieuweWedstrijd(b.teammanager);
      await nieuweWedstrijd(b.cb);
      const body = { aanvang: AANVANG, tegenstander: "VV Rietlanden", thuisUit: "uit", soort: "oefen" };
      const pad = `${basis}/teams/${waterkant.teamId}/wedstrijden`;
      expect([(await b.trainer!.post(pad, body)).statusCode, (await b.assistent!.post(pad, body)).statusCode]).toEqual([403, 403]);
      expect((await b.tc!.post(pad, body)).json().fout).toBe("geen_recht");
      // Een coach van een ander team ziet dit team niet.
      expect((await b.andereCoach!.post(pad, body)).statusCode).toBe(404);
      expect((await b.andereCoach!.get(pad)).statusCode).toBe(404);
      for (const x of ["coach", "assistent", "trainer", "teammanager", "tc", "cb"]) {
        expect((await b[x]!.get(pad)).statusCode, x).toBe(200);
      }
    });

    it("spelers van het team: elke teamrol van dit team, met alleen de soort onbeschikbaarheid (W3)", async () => {
      const pad = `${basis}/teams/${waterkant.teamId}/spelers`;
      await db().insert(s.beschikbaarheid).values({ clubId: waterkant.clubId, spelerId: sp.sem!, soort: "geblesseerd", van: "2020-01-01" });
      for (const x of ["coach", "assistent", "trainer", "teammanager", "tc", "cb"]) {
        expect((await b[x]!.get(pad)).statusCode, x).toBe(200);
      }
      expect((await b.andereCoach!.get(pad)).statusCode).toBe(404);
      const r = await b.trainer!.get(pad);
      const lijst = (r.json() as { spelers: { spelerId: string; onbeschikbaar: string | null }[] }).spelers;
      expect(lijst).toHaveLength(5);
      expect(lijst.find((x) => x.spelerId === sp.sem)?.onbeschikbaar).toBe("geblesseerd");
      expect(lijst.find((x) => x.spelerId === sp.noor)?.onbeschikbaar).toBeNull();
      await db().delete(s.beschikbaarheid).where(sql`speler_id = ${sp.sem}`);
    });

    it("selectie alleen door de coach; registreren door coach, assistent en teammanager", async () => {
      const w = await nieuweWedstrijd();
      const sel = (await b.coach!.get(`${basis}/wedstrijden/${w.id}/selectie`)).json();
      const body = { versie: sel.versie, spelers: [{ spelerId: sp.noor, basis: true, vak: 1, rugnummer: 1 }] };
      expect((await b.assistent!.put(`${basis}/wedstrijden/${w.id}/selectie`, body)).statusCode).toBe(403);
      expect((await b.teammanager!.put(`${basis}/wedstrijden/${w.id}/selectie`, body)).statusCode).toBe(403);
      expect((await b.coach!.put(`${basis}/wedstrijden/${w.id}/selectie`, body)).statusCode).toBe(200);
      expect((await sync(b.trainer!, w.id, "T", [g("periode_begonnen", 1, 0)])).statusCode).toBe(403);
      expect((await sync(b.tc!, w.id, "T", [g("periode_begonnen", 1, 0)])).statusCode).toBe(403);
      expect((await sync(b.assistent!, w.id, "A", [g("periode_begonnen", 1, 0)])).statusCode).toBe(200);
      expect((await b.tc!.get(`${basis}/wedstrijden/${w.id}/verslag`)).statusCode).toBe(200);
    });

    it("wijzigingen via een teamrol komen in het logboek met kanaal coach-app", async () => {
      const w = await nieuweWedstrijd();
      const r = await db().execute<{ kanaal: string }>(sql`select kanaal from logboek where object_id = ${w.id}::uuid`);
      expect(r.rows.map((x) => x.kanaal)).toEqual(["coach_app"]);
      const w2 = await nieuweWedstrijd(b.cb);
      const r2 = await db().execute<{ kanaal: string }>(sql`select kanaal from logboek where object_id = ${w2.id}::uuid`);
      expect(r2.rows.map((x) => x.kanaal)).toEqual(["beheermodule"]);
    });
  });

  describe("wedstrijden (BE-EVT-01)", () => {
    it("neemt de wedstrijdduur van het team over; een eigen sleutel geeft geen dubbeling", async () => {
      const id = randomUUID();
      const w = await nieuweWedstrijd(b.coach, { id });
      expect(w).toMatchObject({ id, spelvorm: 8, periodes: 2, minutenPerPeriode: 30, status: "gepland" });
      const nogmaals = await b.coach!.post(`${basis}/teams/${waterkant.teamId}/wedstrijden`, {
        id,
        aanvang: AANVANG,
        tegenstander: "SV Oostkade JO11-1",
        thuisUit: "thuis",
        soort: "competitie",
      });
      expect([nogmaals.statusCode, nogmaals.json().id]).toEqual([200, id]);
    });

    it("controleert de datum, wijzigt met versie, afgelasten en verwijderen", async () => {
      const pad = `${basis}/teams/${waterkant.teamId}/wedstrijden`;
      const buiten = await b.coach!.post(pad, { aanvang: "2027-08-01T09:00:00Z", tegenstander: "X", thuisUit: "uit", soort: "oefen" });
      expect([buiten.statusCode, buiten.json().velden?.[0]?.veld]).toEqual([422, "aanvang"]);
      const w = await nieuweWedstrijd();
      const p = await b.coach!.patch(`${basis}/wedstrijden/${w.id}`, { versie: w.versie, periodes: 4, minutenPerPeriode: 15 });
      expect(p.json()).toMatchObject({ periodes: 4, minutenPerPeriode: 15 });
      const oud = await b.coach!.patch(`${basis}/wedstrijden/${w.id}`, { versie: w.versie, status: "afgelast" });
      expect([oud.statusCode, oud.json().fout]).toEqual([409, "gewijzigd_door_ander"]);
      const af = await b.coach!.patch(`${basis}/wedstrijden/${w.id}`, { versie: p.json().versie, status: "afgelast" });
      expect(af.json().status).toBe("afgelast");
      expect((await b.coach!.delete(`${basis}/wedstrijden/${w.id}`)).statusCode).toBe(204);
      const metGebeurtenis = await nieuweWedstrijd();
      await sync(b.coach!, metGebeurtenis.id, "A", [g("periode_begonnen", 1, 0)]);
      const d = await b.coach!.delete(`${basis}/wedstrijden/${metGebeurtenis.id}`);
      expect([d.statusCode, d.json().fout]).toEqual([409, "wedstrijd_heeft_gebeurtenissen"]);
    });
  });

  describe("voor de coach-app (C04, C05, C06)", () => {
    it("wedstrijdopties: velden en spelvorm van het team, alleen voor wie het programma beheert", async () => {
      const pad = `${basis}/teams/${waterkant.teamId}/wedstrijdopties`;
      const r = await b.teammanager!.get(pad);
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ team: { spelvorm: 8, periodes: 2, minutenPerPeriode: 30 }, seizoen: { startdatum: "2026-07-01" } });
      expect(r.json().velden.length).toBeGreaterThan(0);
      expect((await b.trainer!.get(pad)).statusCode).toBe(403);
      expect((await b.andereCoach!.get(pad)).statusCode).toBe(404);
    });

    it("de lijst toont hoe ver de selectie en opstelling zijn; de selectie toont wie haar opsloeg", async () => {
      const w = await nieuweWedstrijd();
      const pad = `${basis}/wedstrijden/${w.id}/selectie`;
      const sel = (await b.coach!.get(pad)).json();
      expect(sel.opgeslagen).toBeNull();
      const na = await b.coach!.put(pad, {
        versie: sel.versie,
        spelers: [
          { spelerId: sp.noor, basis: true, vak: 1, rugnummer: 1 },
          { spelerId: sp.sem, basis: false, vak: null, rugnummer: 12 },
        ],
      });
      expect(na.json().opgeslagen.door).toEqual(expect.any(String));
      const lijst = (await b.trainer!.get(`${basis}/teams/${waterkant.teamId}/wedstrijden`)).json().items as { id: string; selectie: unknown }[];
      expect(lijst.find((x) => x.id === w.id)?.selectie).toEqual({ gekozen: 2, opgesteld: 1 });
    });

    it("het logboek toont de selectie per speler, zonder ruwe gegevens; ongewijzigd opslaan geeft geen regel", async () => {
      const w = await nieuweWedstrijd();
      const pad = `${basis}/wedstrijden/${w.id}/selectie`;
      const bewaar = async (formatie: string, spelers: Record<string, unknown>[]) => {
        const { versie } = (await b.coach!.get(pad)).json();
        const r = await b.coach!.put(pad, { versie, formatie, spelers });
        expect(r.statusCode, r.body).toBe(200);
      };
      const noor = { spelerId: sp.noor, basis: false, vak: null, rugnummer: 7 };
      const sem = { spelerId: sp.sem, basis: false, vak: null, rugnummer: null };
      await bewaar("1-3-2-2", [noor, sem]);
      await bewaar("1-3-1-3", [{ ...noor, basis: true, vak: 1 }, sem]);
      await bewaar("1-3-1-3", [sem, { ...noor, basis: true, vak: 1 }]);
      await bewaar("1-3-1-3", [{ ...noor, basis: true, vak: 2 }]);

      const { items } = (await b.cb!.get(`${basis}/logboek`)).json() as { items: { objectId: string; objecttype: string; wijzigingen: unknown }[] };
      const regels = items.filter((x) => x.objectId === w.id && x.objecttype === "wedstrijdselectie").map((x) => x.wijzigingen);
      expect(regels).toEqual([
        [
          { veld: "inDeSelectie", oud: 2, nieuw: 1 },
          { veld: "Noor Jansen", oud: "Basis, plek 1, nr. 7", nieuw: "Basis, plek 2, nr. 7" },
          { veld: "Sem Visser", oud: "Wissel", nieuw: "Niet in de selectie" },
        ],
        [
          { veld: "inDeBasis", oud: 0, nieuw: 1 },
          { veld: "Noor Jansen", oud: "Wissel, nr. 7", nieuw: "Basis, keeper, nr. 7" },
          { veld: "formatie", oud: "1-3-2-2", nieuw: "1-3-1-3" },
        ],
        [
          { veld: "inDeSelectie", oud: 0, nieuw: 2 },
          { veld: "Noor Jansen", oud: "Niet in de selectie", nieuw: "Wissel, nr. 7" },
          { veld: "Sem Visser", oud: "Niet in de selectie", nieuw: "Wissel" },
          { veld: "formatie", oud: null, nieuw: "1-3-2-2" },
        ],
      ]);
      // In het logboek zelf staan nooit namen (D6).
      const ruw = await db().execute(sql`select wijzigingen from logboek where object_id = ${w.id}::uuid`);
      expect(JSON.stringify(ruw.rows)).not.toContain("Jansen");
      const csv = (await b.cb!.post(`${basis}/logboek/export`, {})).body;
      expect(csv).toContain("Noor Jansen: Wissel, nr. 7 → Basis, keeper, nr. 7");
      expect(csv).not.toContain("spelerId");
    });

    it("een andere spelvorm maakt de opstelling leeg en houdt de selectie; met een verloop kan het niet", async () => {
      const w = await nieuweWedstrijd();
      const pad = `${basis}/wedstrijden/${w.id}`;
      const sel = (await b.coach!.get(`${pad}/selectie`)).json();
      await b.coach!.put(`${pad}/selectie`, { versie: sel.versie, formatie: "1-3-2-2", spelers: [{ spelerId: sp.noor, basis: true, vak: 8, rugnummer: 1 }] });
      const huidig = (await b.coach!.get(pad)).json();
      const p = await b.coach!.patch(pad, { versie: huidig.versie, spelvorm: 6 });
      expect(p.json()).toMatchObject({ spelvorm: 6, formatie: null, selectie: { gekozen: 1, opgesteld: 0 } });
      await sync(b.coach!, w.id, "A", [g("periode_begonnen", 1, 0)]);
      const na = (await b.coach!.get(pad)).json();
      const fout = await b.coach!.patch(pad, { versie: na.versie, spelvorm: 8 });
      expect([fout.statusCode, fout.json().velden[0].veld]).toEqual([422, "spelvorm"]);
    });

    it("een formatie die niet bij de spelvorm past, wordt geweigerd; een onvolledige opstelling mag", async () => {
      const w = await nieuweWedstrijd();
      const pad = `${basis}/wedstrijden/${w.id}`;
      const { versie } = (await b.coach!.get(`${pad}/selectie`)).json();
      const spelers = [{ spelerId: sp.noor, basis: true, vak: 1, rugnummer: 1 }];
      const fout = await b.coach!.put(`${pad}/selectie`, { versie, formatie: "1-3-2-3", spelers });
      expect([fout.statusCode, fout.json().velden[0].veld]).toEqual([422, "formatie"]);
      const goed = await b.coach!.put(`${pad}/selectie`, { versie, formatie: "1-3-1-3", spelers });
      expect(goed.json()).toMatchObject({ formatie: "1-3-1-3", spelers: [{ vak: 1, basis: true }] });
      const huidig = (await b.coach!.get(pad)).json();
      expect(huidig.selectie).toEqual({ gekozen: 1, opgesteld: 1 });
      expect((await b.coach!.patch(pad, { versie: huidig.versie, formatie: "1-4-3-3" })).statusCode).toBe(422);
    });

    it("positie altijd, een foto alleen als de club die toestaat en er toestemming is", async () => {
      const c = waterkant.clubId;
      await db().execute(sql`update speler set voorkeursposities = '{keeper}', foto_toestemming = true, foto_toestemming_datum = current_date, profielfoto = 'spelers/noor.jpg' where id = ${sp.noor}`);
      const w = await nieuweWedstrijd();
      const lees = async () => {
        const zoek = (l: { spelerId: string }[]) => l.find((x) => x.spelerId === sp.noor) as unknown as { voorkeursposities: string[]; profielfoto: string | null };
        return [
          zoek((await b.trainer!.get(`${basis}/teams/${waterkant.teamId}/spelers`)).json().spelers),
          zoek((await b.coach!.get(`${basis}/wedstrijden/${w.id}/selectie`)).json().kandidaten),
        ];
      };
      await db().execute(sql`update club set profielfotos_spelers = false where id = ${c}`);
      for (const x of await lees()) expect(x).toMatchObject({ voorkeursposities: ["keeper"], profielfoto: null });
      await db().execute(sql`update club set profielfotos_spelers = true where id = ${c}`);
      for (const x of await lees()) expect(x.profielfoto).toContain("spelers/noor.jpg");
      await db().execute(sql`update speler set foto_toestemming = false, profielfoto = null where id = ${sp.noor}`);
      for (const x of await lees()) expect(x.profielfoto).toBeNull();
      await db().execute(sql`update club set profielfotos_spelers = false where id = ${c}`);
    });
  });

  describe("selectie en opstelling (TAB-WVB-02, 03)", () => {
    it("toont de spelers van het team met beschikbaarheid en bewaakt de opstelling", async () => {
      const w = await nieuweWedstrijd();
      const pad = `${basis}/wedstrijden/${w.id}/selectie`;
      const sel = (await b.coach!.get(pad)).json();
      expect(sel.kandidaten).toHaveLength(5);
      expect(sel.kandidaten.find((k: { spelerId: string }) => k.spelerId === sp.lars).onbeschikbaar).toBe("geblesseerd");
      const negen = Array.from({ length: 9 }, () => ({ spelerId: randomUUID(), basis: true, vak: null, rugnummer: null }));
      expect((await b.coach!.put(pad, { versie: sel.versie, spelers: negen })).json().velden[0].code).toBe("te_groot");
      const dubbelVak = [
        { spelerId: sp.noor, basis: true, vak: 1, rugnummer: null },
        { spelerId: sp.sem, basis: true, vak: 1, rugnummer: null },
      ];
      expect((await b.coach!.put(pad, { versie: sel.versie, spelers: dubbelVak })).statusCode).toBe(422);
      const goed = await b.coach!.put(pad, {
        versie: sel.versie,
        formatie: "1-3-3-1",
        spelers: [
          { spelerId: sp.noor, basis: true, vak: 1, rugnummer: 1 },
          { spelerId: sp.daan, basis: true, vak: 2, rugnummer: 7 },
          { spelerId: sp.sem, basis: false, vak: null, rugnummer: 12 },
        ],
      });
      expect(goed.statusCode, goed.body).toBe(200);
      expect(goed.json()).toMatchObject({ formatie: "1-3-3-1" });
      expect(goed.json().spelers.map((x: { spelerId: string }) => x.spelerId)).toEqual([sp.noor, sp.daan, sp.sem]);
      expect(goed.json().spelers[0].naam).toBe("Noor Jansen");
      const oud = await b.coach!.put(pad, { versie: sel.versie, spelers: [] });
      expect(oud.json().fout).toBe("gewijzigd_door_ander");
    });
  });

  describe("synchroniseren, verslag en speeltijd", () => {
    it("twee toestellen, samengevoegd doelpunt, intrekken, opnieuw versturen en verslag", async () => {
      const w = await nieuweWedstrijd();
      const sel = (await b.coach!.get(`${basis}/wedstrijden/${w.id}/selectie`)).json();
      await b.coach!.put(`${basis}/wedstrijden/${w.id}/selectie`, {
        versie: sel.versie,
        spelers: [
          { spelerId: sp.noor, basis: true, vak: 1, rugnummer: null },
          { spelerId: sp.daan, basis: true, vak: 2, rugnummer: null },
          { spelerId: sp.sem, basis: false, vak: null, rugnummer: null },
        ],
      });
      const start = g("periode_begonnen", 1, 0);
      const doelA = g("doelpunt_voor", 1, 300, { spelerId: sp.noor, tweedeSpelerId: sp.daan });
      const geel = g("gele_kaart", 1, 400, { spelerId: sp.daan });
      const a1 = await sync(b.coach!, w.id, "toestel-A", [start, doelA, geel]);
      expect(a1.statusCode, a1.body).toBe(200);
      expect(a1.json()).toMatchObject({ status: "bezig", stand: { voor: 1, tegen: 0 } });
      // Toestel B legt hetzelfde doelpunt vast, zonder scorer: telt één keer (W5).
      const doelB = g("doelpunt_voor", 1, 312);
      const b1 = await sync(b.assistent!, w.id, "toestel-B", [doelB]);
      expect(b1.json().stand).toEqual({ voor: 1, tegen: 0 });
      // B krijgt alles wat A al had, plus zijn eigen gebeurtenis.
      expect(b1.json().gebeurtenissen).toHaveLength(4);
      // Opnieuw versturen geeft geen dubbeling.
      const herhaal = await sync(b.coach!, w.id, "toestel-A", [start, doelA, geel], a1.json().tot);
      expect(herhaal.json().gebeurtenissen).toEqual([expect.objectContaining({ id: doelB.id })]);
      // De gele kaart was een vergissing: intrekken.
      const eind1 = g("periode_beeindigd", 1, 1800);
      const tweede = [
        g("ingetrokken", 1, 410, { verwijstNaar: geel.id }),
        eind1,
        g("periode_begonnen", 2, 0),
        g("wissel", 2, 600, { spelerId: sp.daan, tweedeSpelerId: sp.sem }),
        g("doelpunt_tegen", 2, 900),
        g("periode_beeindigd", 2, 1800),
      ];
      const a2 = await sync(b.coach!, w.id, "toestel-A", tweede, herhaal.json().tot);
      expect(a2.json()).toMatchObject({ status: "gespeeld", stand: { voor: 1, tegen: 1 } });

      const verslag = (await b.coach!.get(`${basis}/wedstrijden/${w.id}/verslag`)).json();
      expect(verslag.stand.perPeriode).toEqual([
        { periode: 1, voor: 1, tegen: 0 },
        { periode: 2, voor: 0, tegen: 1 },
      ]);
      const doel = verslag.tijdlijn.find((x: { soort: string }) => x.soort === "doelpunt_voor");
      expect(doel).toMatchObject({ speler: { id: sp.noor }, tweedeSpeler: { id: sp.daan }, samengevoegd: [doelB.id] });
      expect(verslag.tijdlijn.some((x: { soort: string }) => x.soort === "gele_kaart")).toBe(false);
      const per = Object.fromEntries(verslag.spelers.map((x: { spelerId: string; seconden: number }) => [x.spelerId, x.seconden]));
      expect(per).toEqual({ [sp.noor!]: 3600, [sp.daan!]: 2400, [sp.sem!]: 1200 });
      expect(verslag.spelers.find((x: { spelerId: string }) => x.spelerId === sp.noor)).toMatchObject({ doelpunten: 1, basis: true });

      // Speeltijd over het seizoen, met de spelers die nog niet speelden (TAB-WVB-05).
      const sz = (await b.trainer!.get(`${basis}/teams/${waterkant.teamId}/speeltijd`)).json();
      expect(sz).toMatchObject({ wedstrijden: 1, metOpstelling: 1, speelduur: 3600 });
      expect(sz.spelers.find((x: { spelerId: string }) => x.spelerId === sp.fenna)).toMatchObject({ seconden: 0, inSelectie: 0, type: "vast" });
      expect(sz.spelers.find((x: { spelerId: string }) => x.spelerId === sp.daan)).toMatchObject({ seconden: 2400, basisplaatsen: 1, assists: 1 });

      // W4: volledig verwijderen van de scorer laat het doelpunt staan, zonder naam.
      await db().execute(sql`delete from wedstrijdspeler where speler_id = ${sp.noor}::uuid`);
      await db().execute(sql`delete from teamlidmaatschap where speler_id = ${sp.noor}::uuid`);
      await db().execute(sql`delete from beschikbaarheid where speler_id = ${sp.noor}::uuid`);
      await db().execute(sql`delete from speler where id = ${sp.noor}::uuid`);
      const na = (await b.coach!.get(`${basis}/wedstrijden/${w.id}/verslag`)).json();
      expect(na.stand).toMatchObject({ voor: 1, tegen: 1 });
      expect(na.tijdlijn.find((x: { soort: string }) => x.soort === "doelpunt_voor").speler).toBeNull();
    });

    it("controleert de invoer: verplichte speler, geen omschrijving bij een blessure (W3), onbekende verwijzing", async () => {
      const w = await nieuweWedstrijd();
      const fout = async (x: Gebeurtenis) => (await sync(b.coach!, w.id, "A", [x])).json().velden?.[0]?.veld;
      expect(await fout(g("gele_kaart", 1, 10))).toBe("gebeurtenissen.0.spelerId");
      expect(await fout(g("blessure", 1, 10, { spelerId: sp.sem, toelichting: "enkel" }))).toBe("gebeurtenissen.0.toelichting");
      expect(await fout(g("ingetrokken", 1, 10, { verwijstNaar: randomUUID() }))).toBe("gebeurtenissen");
      expect(await fout(g("doelpunt_voor", 3, 10))).toBe("gebeurtenissen.0.periode");
      const ok = await sync(b.coach!, w.id, "A", [g("blessure", 1, 10, { spelerId: sp.sem })]);
      expect(ok.statusCode).toBe(200);
    });

    it("Aftrap: zonder samen registreren registreert alleen het eerste toestel (W5)", async () => {
      await db().execute(sql`update abonnement set versie = 'aftrap', status = 'actief' where club_id = ${waterkant.clubId}::uuid`);
      try {
        const w = await nieuweWedstrijd();
        await db().execute(sql`update wedstrijd set aanvang = now() where id = ${w.id}::uuid`);
        expect((await sync(b.coach!, w.id, "A", [g("periode_begonnen", 1, 0)])).statusCode).toBe(200);
        const tweede = await sync(b.assistent!, w.id, "B", [g("doelpunt_voor", 1, 60)]);
        expect([tweede.statusCode, tweede.json().fout]).toEqual([409, "ander_toestel"]);
        // Meekijken kan wel.
        expect((await sync(b.assistent!, w.id, "B", [])).json().gebeurtenissen).toHaveLength(1);
        // Na het geplande einde mag elk toestel het verloop invullen, en na afloop corrigeren.
        await db().execute(sql`update wedstrijd set aanvang = now() - interval '2 hours' where id = ${w.id}::uuid`);
        expect((await sync(b.assistent!, w.id, "B", [g("doelpunt_voor", 1, 60)])).json()).toMatchObject({ status: "bezig", stand: { voor: 1, tegen: 0 } });
        const eind = await sync(b.coach!, w.id, "A", [g("periode_beeindigd", 1, 1800), g("periode_begonnen", 2, 0), g("periode_beeindigd", 2, 1800)]);
        expect(eind.json().status).toBe("gespeeld");
        await db().execute(sql`update wedstrijd set aanvang = now() where id = ${w.id}::uuid`);
        expect((await sync(b.assistent!, w.id, "B", [g("doelpunt_tegen", 2, 120)])).json().stand).toEqual({ voor: 1, tegen: 1 });
        // De correctie na afloop staat in het logboek, het invullen zelf niet (TAB-ANA-03).
        const logregels = await db().execute(sql`select 1 from logboek where object_id = ${w.id}::uuid and objecttype = 'gebeurtenis'`);
        expect(logregels.rows).toHaveLength(1);
        // Eigen soorten zitten niet in Aftrap.
        const soort = await b.cb!.post(`${basis}/gebeurtenissoorten`, { naam: "Balverovering" });
        expect(soort.json().fout).toBe("functie_niet_in_versie");
      } finally {
        await db().execute(sql`update abonnement set versie = 'topklasse', status = 'pilot' where club_id = ${waterkant.clubId}::uuid`);
      }
    });
  });

  describe("het seizoen van een speler (C14, TAB-ONT-01)", () => {
    type Seizoen = {
      naam: string;
      teams: { id: string; naam: string; type: string | null }[];
      wedstrijden: { wedstrijdId: string; teamId: string; basis: boolean; opstelling: boolean; vak: number | null; seconden: number; speelduur: number }[];
      trainingen: { trainingId: string; status: string }[];
    };
    const pad = (teamId = waterkant.teamId, spelerId = sp.fenna!) => `${basis}/teams/${teamId}/spelers/${spelerId}/seizoen`;
    const haal = async (browser: Browser, teamId?: string, spelerId?: string) => {
      const r = await browser.get(pad(teamId, spelerId));
      expect(r.statusCode, r.body).toBe(200);
      return r.json() as Seizoen;
    };
    let eigen: string;
    let ander: string;

    beforeAll(async () => {
      const c = waterkant.clubId;
      // Fenna valt ook in bij JO9-1 en speelt daar een wedstrijd.
      await db().insert(s.teamlidmaatschap).values({ clubId: c, teamId: anderTeamId, seizoenId: waterkant.seizoenId, spelerId: sp.fenna!, type: "invaller", rugnummer: 14 });
      const speel = async (teamId: string, spelers: Record<string, unknown>[], extra: Gebeurtenis[]) => {
        const w = (await b.cb!.post(`${basis}/teams/${teamId}/wedstrijden`, { aanvang: AANVANG, tegenstander: "FC Westerdijk", thuisUit: "uit", soort: "competitie", periodes: 2 })).json();
        const sel = (await b.cb!.get(`${basis}/wedstrijden/${w.id}/selectie`)).json();
        const opgeslagen = await b.cb!.put(`${basis}/wedstrijden/${w.id}/selectie`, { versie: sel.versie, spelers });
        expect(opgeslagen.statusCode, opgeslagen.body).toBe(200);
        const r = await sync(b.cb!, w.id, "A", [
          g("periode_begonnen", 1, 0),
          g("periode_beeindigd", 1, 1500),
          g("periode_begonnen", 2, 0),
          ...extra,
          g("periode_beeindigd", 2, 1500),
        ]);
        expect(r.json().status, r.body).toBe("gespeeld");
        return w.id as string;
      };
      eigen = await speel(
        waterkant.teamId,
        [
          { spelerId: sp.sem, basis: true, vak: 1, rugnummer: null },
          { spelerId: sp.fenna, basis: false, vak: null, rugnummer: null },
        ],
        [g("wissel", 2, 500, { spelerId: sp.sem, tweedeSpelerId: sp.fenna }), g("doelpunt_voor", 2, 900, { spelerId: sp.fenna })],
      );
      ander = await speel(anderTeamId, [{ spelerId: sp.fenna, basis: true, vak: 1, rugnummer: null }], []);
      const [tr] = await db().insert(s.training).values({ clubId: c, teamId: waterkant.teamId, datum: "2026-01-06", begintijd: "17:30", eindtijd: "18:45" }).returning();
      await db().insert(s.aanwezigheid).values({ clubId: c, trainingId: tr!.id, spelerId: sp.fenna!, status: "afgemeld", reden: "verjaardag" });
    });

    it("per wedstrijd de minuten, basis of wissel en doelpunten; per training de aanwezigheid zonder reden (W3)", async () => {
      const x = await haal(b.trainer!);
      expect(x.naam).toBe("Fenna Smit");
      expect(x.wedstrijden).toHaveLength(1);
      expect(x.wedstrijden[0]).toMatchObject({ wedstrijdId: eigen, opstelling: true, basis: false, vak: null, seconden: 1000, speelduur: 3000, doelpunten: 1 });
      expect(x.trainingen).toEqual([{ trainingId: expect.any(String), teamId: waterkant.teamId, datum: "2026-01-06", status: "afgemeld" }]);
      expect(JSON.stringify(x)).not.toContain("verjaardag");
    });

    it("alleen cijfers uit teams waar de gebruiker een rol heeft; de clubbeheerder ziet ze allemaal", async () => {
      expect((await haal(b.coach!)).teams.map((x) => x.id)).toEqual([waterkant.teamId]);
      const vanAnder = await haal(b.andereCoach!, anderTeamId);
      expect(vanAnder.teams).toEqual([expect.objectContaining({ id: anderTeamId, type: "invaller", rugnummer: 14 })]);
      expect(vanAnder.wedstrijden.map((x) => x.wedstrijdId)).toEqual([ander]);
      expect(vanAnder.trainingen).toEqual([]);
      const alles = await haal(b.cb!, anderTeamId);
      expect(alles.teams.map((x) => x.id)).toEqual([anderTeamId, waterkant.teamId]);
      expect(alles.wedstrijden.map((x) => x.wedstrijdId).sort()).toEqual([eigen, ander].sort());
      // De technisch coördinator ziet alleen JO11: JO9 valt buiten zijn lichting.
      expect((await haal(b.tc!)).teams.map((x) => x.id)).toEqual([waterkant.teamId]);
      expect((await b.tc!.get(pad(anderTeamId))).statusCode).toBe(404);
    });

    it("een team zonder rol, of een speler die niet bij het team hoort, is niet gevonden", async () => {
      expect((await b.andereCoach!.get(pad())).statusCode).toBe(404);
      expect((await b.coach!.get(pad(anderTeamId))).statusCode).toBe(404);
      expect((await b.andereCoach!.get(pad(anderTeamId, sp.sem))).statusCode).toBe(404);
      expect((await b.cb!.get(pad(waterkant.teamId, randomUUID()))).statusCode).toBe(404);
    });
  });

  describe("teamdashboard (C16, TAB-ANA-01)", () => {
    const pad = (teamId: string) => `${basis}/teams/${teamId}/dashboard`;

    it("resultaten, doelpunten per helft en opkomst over het seizoen; afgelast en niet ingevuld tellen niet", async () => {
      const c = waterkant.clubId;
      const [team] = await db()
        .insert(s.team)
        .values({ clubId: c, seizoenId: waterkant.seizoenId, categorie: "JO", leeftijdsklasse: 11, volgnummer: 7, spelvorm: 8, periodes: 2, minutenPerPeriode: 30, timeOut: true, wisselregel: "doorlopend", veldafmeting: "half" })
        .returning();
      const teamId = team!.id;
      const leeg = (await b.cb!.get(pad(teamId))).json();
      expect(leeg).toMatchObject({ gespeeld: 0, gewonnen: 0, voor: 0, perPeriode: [], trainingen: [] });

      const speel = async (doelpunten: Gebeurtenis[], klaar = true) => {
        const w = (await b.cb!.post(`${basis}/teams/${teamId}/wedstrijden`, { aanvang: AANVANG, tegenstander: "FC Westerdijk", thuisUit: "uit", soort: "competitie" })).json();
        const r = await sync(b.cb!, w.id, "A", [
          g("periode_begonnen", 1, 0),
          ...doelpunten,
          ...(klaar ? [g("periode_beeindigd", 1, 1800), g("periode_begonnen", 2, 0), g("periode_beeindigd", 2, 1800)] : []),
        ]);
        expect(r.statusCode, r.body).toBe(200);
      };
      const weg = g("doelpunt_voor", 1, 700);
      await speel([g("doelpunt_voor", 1, 60), g("doelpunt_voor", 2, 60), g("doelpunt_tegen", 2, 300), weg, g("ingetrokken", 1, 710, { verwijstNaar: weg.id })]);
      await speel([g("doelpunt_tegen", 1, 100)]);
      await speel([]);
      await speel([g("doelpunt_voor", 1, 60)], false);

      const training = async (datum: string, status: "gepland" | "afgelast", aanwezig: ("aanwezig" | "afgemeld")[]) => {
        const [t] = await db().insert(s.training).values({ clubId: c, teamId, datum, begintijd: "17:30", eindtijd: "18:45", status }).returning();
        const wie = [sp.sem!, sp.lars!, sp.fenna!];
        if (aanwezig.length) await db().insert(s.aanwezigheid).values(aanwezig.map((x, i) => ({ clubId: c, trainingId: t!.id, spelerId: wie[i]!, status: x })));
      };
      await training("2026-01-13", "gepland", ["aanwezig", "aanwezig", "afgemeld"]);
      await training("2026-01-06", "gepland", ["aanwezig", "afgemeld"]);
      await training("2026-01-20", "gepland", []);
      await training("2026-01-21", "gepland", ["afgemeld"]);
      await training("2026-01-27", "afgelast", ["aanwezig"]);

      const d = (await b.tc!.get(pad(teamId))).json();
      expect(d).toMatchObject({ gespeeld: 3, gewonnen: 1, gelijk: 1, verloren: 1, voor: 2, tegen: 2 });
      expect(d.perPeriode).toEqual([
        { periode: 1, voor: 1, tegen: 1 },
        { periode: 2, voor: 1, tegen: 1 },
      ]);
      expect(d.trainingen).toEqual([
        { trainingId: expect.any(String), datum: "2026-01-06", aanwezig: 1, vastgelegd: 2 },
        { trainingId: expect.any(String), datum: "2026-01-13", aanwezig: 2, vastgelegd: 3 },
      ]);
    });

    it("elke rol van het team; een ander team is niet gevonden", async () => {
      for (const x of ["coach", "assistent", "trainer", "teammanager", "tc", "cb"]) {
        expect((await b[x]!.get(pad(waterkant.teamId))).statusCode, x).toBe(200);
      }
      expect((await b.andereCoach!.get(pad(waterkant.teamId))).statusCode).toBe(404);
      expect((await b.tc!.get(pad(anderTeamId))).statusCode).toBe(404);
    });
  });

  describe("eigen soorten gebeurtenis (BE-EVT-06)", () => {
    it("de clubbeheerder beheert ze, iedereen ziet ze en registreert ermee", async () => {
      const n = await b.cb!.post(`${basis}/gebeurtenissoorten`, { naam: "Druk vooruit" });
      expect(n.statusCode, n.body).toBe(201);
      expect((await b.cb!.post(`${basis}/gebeurtenissoorten`, { naam: "druk vooruit" })).statusCode).toBe(422);
      expect((await b.coach!.post(`${basis}/gebeurtenissoorten`, { naam: "Iets" })).json().fout).toBe("geen_toegang_beheer");
      const lijst = (await b.coach!.get(`${basis}/gebeurtenissoorten`)).json();
      expect(lijst.items.map((x: { naam: string }) => x.naam)).toContain("Druk vooruit");
      const w = await nieuweWedstrijd();
      const r = await sync(b.coach!, w.id, "A", [g("eigen", 1, 30, { gebeurtenissoortId: n.json().id })]);
      expect(r.statusCode, r.body).toBe(200);
      const verslag = (await b.coach!.get(`${basis}/wedstrijden/${w.id}/verslag`)).json();
      expect(verslag.tijdlijn[0]).toMatchObject({ soort: "eigen", soortnaam: "Druk vooruit" });
      const archief = await b.cb!.patch(`${basis}/gebeurtenissoorten/${n.json().id}`, { versie: n.json().versie, status: "gearchiveerd" });
      expect(archief.json().status).toBe("gearchiveerd");
      const na = await sync(b.coach!, w.id, "A", [g("eigen", 1, 40, { gebeurtenissoortId: n.json().id })]);
      expect(na.statusCode).toBe(422);
    });
  });
});
