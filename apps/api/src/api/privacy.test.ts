/**
 * Privacy en logboek (S22, S23, S32) en de nachtelijke taak (API-04), tegen een echte PostgreSQL 16.
 * Fictieve clubs v.v. De Waterkant en SV Oostkade: speler Daan van der Berg met een contactpersoon,
 * coach Sanne de Vries (niet geactiveerd) en een open inzageverzoek uit de testclub.
 */
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../db/schema/index.js";
import { maakPool } from "../db/verbinding.js";
import { geheugenOpslag, type Geheugenopslag } from "../opslag/opslag.js";
import { nachtelijkeTaak } from "../taken/nachtelijk.js";
import { maakTestapp, type Browser } from "../test/auth.js";
import { ingelogdStaflid } from "../test/beheer.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";

type Logrij = {
  id: string;
  wie: { naam: string };
  actie: string;
  objecttype: string;
  objectnaam: string | null;
  persoon: { soort: string; id: string; naam: string } | null;
  kanaal: string;
  wijzigingen: { veld: string; oud: unknown; nieuw: unknown }[] | null;
};
type Verzoek = { id: string; persoon: { naam: string }; soort: string; status: string; signaal: boolean; uitersteDatum: string; uitgevoerdDoor: string | null; uitkomst: string | null };

const SPELVORM = { spelvorm: 8, periodes: 2, minutenPerPeriode: 30, timeOut: true, wisselregel: "doorlopend", veldafmeting: "half" };

const vandaag = () => new Date().toISOString().slice(0, 10);
/** Datum in Nederlandse tijd, zoals de database rekent (bewaartermijn.ts); rond middernacht UTC scheelt dat een dag. */
const datumNL = (ms: number) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
const dagenGeleden = (n: number) => datumNL(Date.now() - n * 86_400_000);

describe.skipIf(!TEST_DATABASE_URL)("Privacy en logboek (S22, S23, S32)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let opslag: Geheugenopslag;
  let waterkant: Testclub;
  let oostkade: Testclub;
  let cb: Browser;
  let tc: Browser;
  let basis: string;
  const ids: Record<string, string> = {};

  const db = () => tdb.beheerDb;
  const logboek = async (q = "") => (await cb.get(`${basis}/logboek${q}`)).json() as { items: Logrij[]; volgende: string | null };
  const verzoeken = async () => ((await cb.get(`${basis}/privacyverzoeken`)).json() as { items: Verzoek[] }).items;
  const nieuwVerzoek = async (persoonsoort: string, persoonId: string, soort: string, ontvangenOp = vandaag()) => {
    const r = await cb.post(`${basis}/privacyverzoeken`, { persoonsoort, persoonId, soort, ingediendDoor: "persoon", ontvangenOp });
    expect(r.statusCode, r.body).toBe(201);
    return r.json() as Verzoek;
  };
  const nieuweSpeler = async (voornaam: string, extra: Partial<typeof s.speler.$inferInsert> = {}) => {
    const [sp] = await db()
      .insert(s.speler)
      .values({ clubId: waterkant.clubId, voornaam, achternaam: "Jansen", geboortejaar: 2015, ...extra })
      .returning();
    return sp!.id;
  };

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    oostkade = await maakTestclub(db(), "SV Oostkade", "Oostkade", "Oostkade");
    pool = maakPool(tdb.url);
    opslag = geheugenOpslag();
    app = maakTestapp(pool, opslag);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    const beheerder = await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" });
    cb = beheerder.browser;
    ids.cb = beheerder.staflidId;
    tc = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "technisch_coordinator", heleClub: true })).browser;
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  describe("rechten en clubscheiding", () => {
    it("is alleen voor de clubbeheerder", async () => {
      expect((await tc.get(`${basis}/logboek`)).statusCode).toBe(403);
      expect((await tc.get(`${basis}/privacyverzoeken`)).statusCode).toBe(403);
      expect((await tc.get(`${basis}/bewaartermijnen`)).statusCode).toBe(403);
    });

    it("toont alleen gegevens van de eigen club", async () => {
      const l = await logboek();
      expect(l.items.every((x) => x.persoon?.id !== oostkade.spelerId)).toBe(true);
      const andere = await db().execute<{ id: string }>(sql`select id from privacyverzoek where club_id = ${oostkade.clubId}::uuid`);
      expect((await cb.get(`${basis}/privacyverzoeken/${andere.rows[0]!.id}/gegevens`)).statusCode).toBe(404);
      const r = await cb.post(`${basis}/privacyverzoeken`, { persoonsoort: "speler", persoonId: oostkade.spelerId, soort: "inzage", ingediendDoor: "persoon", ontvangenOp: vandaag() });
      expect(r.statusCode).toBe(422);
    });
  });

  describe("S22 Logboek", () => {
    it("toont wie, actie, object en persoon met namen die bij het tonen worden opgezocht", async () => {
      const l = await logboek();
      const regel = l.items.find((x) => x.objecttype === "teamlidmaatschap")!;
      expect(regel.wie.naam).toBe("Sanne de Vries Waterkant");
      expect(regel.persoon).toEqual({ soort: "speler", id: waterkant.spelerId, naam: "Daan van der Berg Waterkant" });
      expect(regel.kanaal).toBe("beheermodule");
    });

    it("geeft 50 regels per keer met een cursor, nieuwste bovenaan", async () => {
      await db().execute(sql`
        insert into logboek (club_id, tijd, kanaal, actie, objecttype, objectnaam)
        select ${waterkant.clubId}::uuid, now() - make_interval(mins => g), 'systeem', 'gewijzigd', 'team', 'JO11-2'
        from generate_series(1, 60) g`);
      const een = await logboek("?soort=team");
      expect(een.items).toHaveLength(50);
      expect(een.volgende).not.toBeNull();
      expect(een.items[0]!.wie.naam).toBe("Systeem");
      const twee = await logboek(`?soort=team&na=${een.volgende}`);
      expect(twee.items.length).toBeGreaterThanOrEqual(10);
      expect(twee.volgende).toBeNull();
      expect(new Set([...een.items, ...twee.items].map((x) => x.id)).size).toBe(een.items.length + twee.items.length);
      expect((await cb.get(`${basis}/logboek?na=onzin`)).statusCode).toBe(422);
    });

    it("filtert op persoon, actie, kanaal, periode en zoekt op naam", async () => {
      expect((await logboek(`?speler=${waterkant.spelerId}`)).items.every((x) => x.persoon?.id === waterkant.spelerId)).toBe(true);
      expect((await logboek("?kanaal=systeem&actie=gewijzigd")).items.every((x) => x.kanaal === "systeem")).toBe(true);
      expect((await logboek("?zoek=daan")).items.some((x) => x.persoon?.id === waterkant.spelerId)).toBe(true);
      expect((await logboek("?zoek=100%25")).items).toHaveLength(0);
      expect((await logboek(`?van=${vandaag()}&tot=${vandaag()}`)).items.length).toBeGreaterThan(0);
      expect((await logboek("?tot=2020-01-01")).items).toHaveLength(0);
    });

    it("exporteert als CSV met de filters en legt de export vast", async () => {
      const r = await cb.post(`${basis}/logboek/export`, { speler: waterkant.spelerId });
      expect(r.statusCode).toBe(200);
      expect(r.headers["content-type"]).toContain("text/csv");
      const regels = r.body.replace(/^﻿/, "").trim().split("\r\n");
      expect(regels[0]).toBe("Tijd;Wie;Actie;Soort object;Object;Persoon;Kanaal;Wijzigingen;Referentie");
      expect(regels[1]).toContain("Daan van der Berg Waterkant");
      expect(regels[1]).toContain("achternaam: Berg → Berg Waterkant");
      const l = await logboek("?actie=geexporteerd");
      expect(l.items[0]).toMatchObject({ objecttype: "club", objectnaam: "Logboek" });
    });
  });

  describe("S23 Privacyverzoeken", () => {
    it("zoekt personen, ook vertrokken spelers, en legt een verzoek vast", async () => {
      const weg = await nieuweSpeler("Femke", { status: "vertrokken", vertrekdatum: dagenGeleden(10) });
      const gevonden = (await cb.get(`${basis}/privacyverzoeken/personen?zoek=femke`)).json() as { items: { id: string; toelichting: string }[] };
      expect(gevonden.items).toEqual([{ soort: "speler", id: weg, naam: "Femke Jansen", toelichting: "2015 · vertrokken" }]);
      const staf = (await cb.get(`${basis}/privacyverzoeken/personen?zoek=sanne`)).json() as { items: { soort: string; toelichting: string }[] };
      expect(staf.items[0]).toMatchObject({ soort: "staflid", toelichting: "Staflid · sanne.waterkant@voorbeeld.nl" });

      const v = await nieuwVerzoek("speler", weg, "export", dagenGeleden(25));
      expect(v).toMatchObject({ status: "open", signaal: true, persoon: { naam: "Femke Jansen" } });
      const l = await logboek(`?speler=${weg}`);
      expect(l.items[0]).toMatchObject({ actie: "aangemaakt", objecttype: "privacyverzoek" });
      // Open bovenaan, met de eerstvolgende uiterste datum eerst.
      const lijst = await verzoeken();
      expect(lijst[0]!.id).toBe(v.id);
      const morgen = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
      expect((await cb.post(`${basis}/privacyverzoeken`, { persoonsoort: "speler", persoonId: weg, soort: "inzage", ingediendDoor: "persoon", ontvangenOp: morgen })).statusCode).toBe(400);
    });

    it("geeft alle gegevens als JSON en als PDF en legt dat vast", async () => {
      const v = await nieuwVerzoek("speler", waterkant.spelerId, "inzage");
      const j = await cb.get(`${basis}/privacyverzoeken/${v.id}/gegevens`);
      expect(j.statusCode, j.body).toBe(200);
      const o = j.json() as { club: string; onderdelen: { titel: string; items: Record<string, unknown>[] }[] };
      expect(o.club).toBe("v.v. De Waterkant");
      expect(o.onderdelen.map((x) => x.titel)).toEqual(["Persoonsgegevens", "Teams", "Contactpersonen", "Beschikbaarheid", "Wedstrijdselecties", "Gebeurtenissen in wedstrijden", "Aanwezigheid", "Privacyverzoeken", "Voorstellen via de MCP-koppeling", "Logboek"]);
      expect(o.onderdelen.find((x) => x.titel === "Privacyverzoeken")!.items[0]).toMatchObject({ Soort: "inzage", Status: "open" });
      expect(o.onderdelen[0]!.items[0]).toMatchObject({ Voornaam: "Daan", Achternaam: "Berg Waterkant", Geboortejaar: 2016 });
      expect(o.onderdelen[1]!.items[0]).toMatchObject({ Seizoen: "2026-2027", Team: "JO11-2", Rugnummer: 7 });
      expect(o.onderdelen[2]!.items[0]).toMatchObject({ Naam: "Ouder Waterkant" });
      const pdf = await cb.get(`${basis}/privacyverzoeken/${v.id}/gegevens?formaat=pdf`);
      expect(pdf.statusCode).toBe(200);
      expect(pdf.headers["content-type"]).toBe("application/pdf");
      expect(pdf.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");
      const l = await logboek(`?speler=${waterkant.spelerId}&actie=ingezien`);
      expect(l.items).toHaveLength(2);

      const a = await cb.post(`${basis}/privacyverzoeken/${v.id}/afhandelen`, { uitkomst: "Overzicht aan de ouder gemaild" });
      expect(a.statusCode, a.body).toBe(200);
      expect(a.json()).toMatchObject({ status: "afgehandeld", uitkomst: "Overzicht aan de ouder gemaild", signaal: false });
      expect((await cb.post(`${basis}/privacyverzoeken/${v.id}/afhandelen`, {})).statusCode).toBe(409);
      const p = await logboek(`?speler=${waterkant.spelerId}&actie=privacyverzoek`);
      expect(p.items[0]!.wijzigingen).toContainEqual({ veld: "uitkomst", oud: null, nieuw: "Overzicht aan de ouder gemaild" });
    });

    it("geeft een staflid zijn account, rollen en logboek, zonder gegevens van anderen", async () => {
      const v = await nieuwVerzoek("staflid", waterkant.staflidId, "export");
      const o = (await cb.get(`${basis}/privacyverzoeken/${v.id}/gegevens`)).json() as { onderdelen: { titel: string; items: Record<string, unknown>[] }[] };
      const deel = (t: string) => o.onderdelen.find((x) => x.titel === t)!.items;
      expect(deel("Account")[0]).toMatchObject({ "E-mailadres": "sanne.waterkant@voorbeeld.nl" });
      expect(deel("Clubrol")[0]).toMatchObject({ Clubrol: "Clubbeheerder" });
      expect(deel("Teamrollen")[0]).toMatchObject({ Team: "JO11-2", Rol: "Coach" });
      expect(deel("Uitnodigingen")).toHaveLength(1);
      // De regel die Sanne schreef, gaat over Daan: zonder wijzigingen.
      expect(deel("Logboek: handelingen van deze persoon")[0]).not.toHaveProperty("Wijzigingen");
    });

    it("anonimiseert een speler pas na het overtypen van de naam", async () => {
      const id = await nieuweSpeler("Lotte", { profielfoto: "clubs/x/spelers/lotte.jpg", fotoToestemming: true, fotoToestemmingDatum: "2026-09-01" });
      await opslag.schrijf("clubs/x/spelers/lotte.jpg", Buffer.from("foto"), "image/jpeg");
      await db().insert(s.contactpersoon).values({ clubId: waterkant.clubId, spelerId: id, volgorde: 1, naam: "Moeder Jansen", telefoon: "0612345678" });
      await db().insert(s.teamlidmaatschap).values({ clubId: waterkant.clubId, teamId: waterkant.teamId, seizoenId: waterkant.seizoenId, spelerId: id, rugnummer: 9 });
      await db().insert(s.logboek).values({ clubId: waterkant.clubId, kanaal: "beheermodule", actie: "gewijzigd", objecttype: "speler", objectId: id, spelerId: id, wijzigingen: [{ veld: "voornaam", oud: "Lot", nieuw: "Lotte" }] });
      const v = await nieuwVerzoek("speler", id, "anonimiseren");
      expect((await cb.post(`${basis}/privacyverzoeken/${v.id}/verwijderen`, { bevestiging: "Lotte Jansen" })).statusCode).toBe(409);
      const fout = await cb.post(`${basis}/privacyverzoeken/${v.id}/anonimiseren`, { bevestiging: "Lotte" });
      expect(fout.statusCode).toBe(422);
      expect(fout.json()).toMatchObject({ velden: [{ veld: "bevestiging" }] });

      const r = await cb.post(`${basis}/privacyverzoeken/${v.id}/anonimiseren`, { bevestiging: "  lotte   JANSEN ", uitkomst: "Op verzoek van de ouder" });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ status: "afgehandeld", persoon: { naam: "Geanonimiseerde speler" } });
      const sp = await db().execute<{ voornaam: string | null; status: string; geboortejaar: number }>(sql`select voornaam, status, geboortejaar from speler where id = ${id}::uuid`);
      expect(sp.rows[0]).toEqual({ voornaam: null, status: "geanonimiseerd", geboortejaar: 2015 });
      const c = await db().execute(sql`select 1 from contactpersoon where speler_id = ${id}::uuid`);
      expect(c.rows).toHaveLength(0);
      const team = await db().execute<{ beeindigd_op: string | null }>(sql`select beeindigd_op::text from teamlidmaatschap where speler_id = ${id}::uuid`);
      expect(team.rows[0]!.beeindigd_op).not.toBeNull();
      expect(opslag.bestanden.has("clubs/x/spelers/lotte.jpg")).toBe(false);
      // Logboek: de naam is weg, ook in de oude en nieuwe waarden (D6).
      const l = await logboek(`?speler=${id}`);
      expect(l.items.every((x) => x.persoon!.naam === "Geanonimiseerde speler")).toBe(true);
      expect(l.items.find((x) => x.actie === "gewijzigd")!.wijzigingen).toEqual([{ veld: "voornaam", oud: "gewist", nieuw: "gewist" }]);
      expect((await logboek("?zoek=lotte")).items).toHaveLength(0);
      expect(((await cb.get(`${basis}/privacyverzoeken/personen?zoek=lotte`)).json() as { items: unknown[] }).items).toHaveLength(0);
      expect((await cb.post(`${basis}/privacyverzoeken`, { persoonsoort: "speler", persoonId: id, soort: "inzage", ingediendDoor: "persoon", ontvangenOp: vandaag() })).statusCode).toBe(409);
    });

    it("toont wedstrijden en aanwezigheid bij inzage en wist blessures en vrije tekst bij anonimiseren (V4, V5)", async () => {
      const id = await nieuweSpeler("Femke");
      const ander = await nieuweSpeler("Joris");
      const club = { clubId: waterkant.clubId };
      const [w] = await db()
        .insert(s.wedstrijd)
        .values({ ...club, teamId: waterkant.teamId, aanvang: new Date("2026-10-03T09:00:00Z"), tegenstander: "VV Rietlanden JO11-3", thuisUit: "thuis", soort: "competitie", ...SPELVORM })
        .returning();
      const [t] = await db()
        .insert(s.training)
        .values({ ...club, teamId: waterkant.teamId, datum: "2026-10-06", begintijd: "18:00", eindtijd: "19:00" })
        .returning();
      await db().insert(s.wedstrijdspeler).values({ ...club, wedstrijdId: w!.id, spelerId: id, basis: true, vak: 4, rugnummer: 11 });
      const g = (soort: string, seconde: number, extra: Partial<typeof s.gebeurtenis.$inferInsert> = {}) => ({
        ...club, wedstrijdId: w!.id, soort, periode: 1, seconde, tijdstip: new Date("2026-10-03T09:10:00Z"), toestel: "A", spelerId: id, ...extra,
      });
      await db()
        .insert(s.gebeurtenis)
        .values([
          g("doelpunt_voor", 125, { toelichting: "Mooie goal van Femke" }),
          g("blessure", 300),
          g("notitie", 360, { toelichting: "Femke had last van haar enkel" }),
          g("wissel", 420, { tweedeSpelerId: ander }),
          g("notitie", 500, { spelerId: ander, toelichting: "Joris speelt sterk" }),
        ]);
      await db()
        .insert(s.aanwezigheid)
        .values([
          { ...club, trainingId: t!.id, spelerId: id, status: "afgemeld", reden: "Naar de fysio" },
          { ...club, wedstrijdId: w!.id, spelerId: id, status: "geblesseerd" },
        ]);

      const inzage = await nieuwVerzoek("speler", id, "inzage");
      const o = (await cb.get(`${basis}/privacyverzoeken/${inzage.id}/gegevens`)).json() as { onderdelen: { titel: string; items: Record<string, unknown>[] }[] };
      const deel = (titel: string) => o.onderdelen.find((x) => x.titel === titel)!.items;
      expect(deel("Wedstrijdselecties")).toEqual([{ Wedstrijd: "2026-10-03 11:00", Team: "JO11-2", Tegenstander: "VV Rietlanden JO11-3", Opstelling: "basis", Vak: 4, Rugnummer: 11 }]);
      expect(deel("Gebeurtenissen in wedstrijden").map((x) => [x.Gebeurtenis, x.Rol, x.Minuut, x.Toelichting])).toEqual([
        ["doelpunt voor", null, 3, "Mooie goal van Femke"],
        ["blessure", null, 6, null],
        ["notitie", null, 7, "Femke had last van haar enkel"],
        ["wissel", "eruit", 8, null],
      ]);
      expect(deel("Aanwezigheid").map((x) => [x.Soort, x.Status, x.Reden])).toEqual([
        ["wedstrijd", "geblesseerd", null],
        ["training", "afgemeld", "Naar de fysio"],
      ]);
      expect(JSON.stringify(o)).not.toContain("Joris");

      const v = await nieuwVerzoek("speler", id, "anonimiseren");
      const r = await cb.post(`${basis}/privacyverzoeken/${v.id}/anonimiseren`, { bevestiging: "Femke Jansen" });
      expect(r.statusCode, r.body).toBe(200);
      const na = await db().execute<{ soort: string; speler_id: string; toelichting: string | null }>(sql`
        select soort, speler_id, toelichting from gebeurtenis where wedstrijd_id = ${w!.id}::uuid order by seconde`);
      expect(na.rows).toEqual([
        { soort: "doelpunt_voor", speler_id: id, toelichting: null },
        { soort: "wissel", speler_id: id, toelichting: null },
        { soort: "notitie", speler_id: ander, toelichting: "Joris speelt sterk" },
      ]);
      const a = await db().execute<{ status: string; reden: string | null }>(sql`select status, reden from aanwezigheid where speler_id = ${id}::uuid`);
      expect(a.rows).toEqual([{ status: "afgemeld", reden: null }, { status: "afgemeld", reden: null }]);
    });

    it("verwijdert een speler volledig; het verzoek blijft met Verwijderde speler", async () => {
      const id = await nieuweSpeler("Bram");
      const v = await nieuwVerzoek("speler", id, "verwijderen");
      const r = await cb.post(`${basis}/privacyverzoeken/${v.id}/verwijderen`, { bevestiging: "Bram Jansen" });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ persoon: { naam: "Verwijderde speler" }, status: "afgehandeld" });
      expect((await db().execute(sql`select 1 from speler where id = ${id}::uuid`)).rows).toHaveLength(0);
      expect((await logboek(`?speler=${id}`)).items.map((x) => x.actie)).toContain("verwijderd");
    });

    it("anonimiseert een staflid; het account gaat alleen weg als het nergens anders hoort (D1)", async () => {
      // Willem: alleen bij De Waterkant. Ilse: ook staflid bij SV Oostkade.
      const willem = await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "geen", teamId: waterkant.teamId });
      await db().execute(sql`update account set voornaam = 'Willem', achternaam = 'Bos' where id = ${willem.accountId}::uuid`);
      const ilse = await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "geen" });
      await db().execute(sql`update account set voornaam = 'Ilse', achternaam = 'Visser' where id = ${ilse.accountId}::uuid`);
      await db().insert(s.staflid).values({ clubId: oostkade.clubId, accountId: ilse.accountId });

      const v1 = await nieuwVerzoek("staflid", willem.staflidId, "anonimiseren");
      const r1 = await cb.post(`${basis}/privacyverzoeken/${v1.id}/anonimiseren`, { bevestiging: "Willem Bos" });
      expect(r1.statusCode, r1.body).toBe(200);
      expect(r1.json()).toMatchObject({ persoon: { naam: "Voormalig staflid" } });
      const st = await db().execute<{ status: string; account_id: string | null }>(sql`select status, account_id from staflid where id = ${willem.staflidId}::uuid`);
      expect(st.rows[0]).toEqual({ status: "voormalig", account_id: null });
      expect((await db().execute(sql`select 1 from account where id = ${willem.accountId}::uuid`)).rows).toHaveLength(0);
      expect((await db().execute(sql`select 1 from stafrol where staflid_id = ${willem.staflidId}::uuid and beeindigd_op is null`)).rows).toHaveLength(0);

      const v2 = await nieuwVerzoek("staflid", ilse.staflidId, "verwijderen");
      expect((await cb.post(`${basis}/privacyverzoeken/${v2.id}/verwijderen`, { bevestiging: "Ilse Visser" })).statusCode).toBe(200);
      expect((await db().execute(sql`select 1 from staflid where id = ${ilse.staflidId}::uuid`)).rows).toHaveLength(0);
      expect((await db().execute(sql`select 1 from account where id = ${ilse.accountId}::uuid`)).rows).toHaveLength(1);

      // Niet de eigen gegevens.
      const v3 = await nieuwVerzoek("staflid", ids.cb!, "anonimiseren");
      const eigen = await db().execute<{ naam: string }>(sql`select voornaam || ' ' || achternaam as naam from account a join staflid s on s.account_id = a.id where s.id = ${ids.cb!}::uuid`);
      expect((await cb.post(`${basis}/privacyverzoeken/${v3.id}/anonimiseren`, { bevestiging: eigen.rows[0]!.naam })).statusCode).toBe(409);
    });
  });

  describe("S32 Bewaartermijnen en de nachtelijke taak", () => {
    it("rekent met de termijn, maar nooit binnen 30 dagen na op vertrokken zetten", async () => {
      // Vertrokken in 2023 (termijn 2 seizoenen: voorbij), al 40 dagen in de lijst.
      ids.oud = await nieuweSpeler("Joris", { status: "vertrokken", vertrekdatum: "2023-06-30", vertrokkenOp: new Date(Date.now() - 40 * 86_400_000) });
      // Vandaag op vertrokken gezet met een vertrekdatum in 2023: pas over 30 dagen.
      ids.net = await nieuweSpeler("Mees", { status: "vertrokken", vertrekdatum: "2023-06-30", vertrokkenOp: new Date() });
      const b = (await cb.get(`${basis}/bewaartermijnen`)).json() as { bewaartermijnSeizoenen: number; items: { spelerId: string; anonimiseerOp: string; binnen30Dagen: boolean }[]; binnen30Dagen: number };
      const joris = b.items.find((x) => x.spelerId === ids.oud)!;
      const mees = b.items.find((x) => x.spelerId === ids.net)!;
      expect(joris.anonimiseerOp).toBe(dagenGeleden(10));
      expect(mees.anonimiseerOp).toBe(datumNL(Date.now() + 30 * 86_400_000));
      expect(b.items[0]!.spelerId).toBe(ids.oud);
      expect(mees.binnen30Dagen).toBe(true);
    });

    it("de nachtelijke taak anonimiseert alleen wie aan de beurt is en ruimt op", async () => {
      const c = waterkant.clubId;
      await db().insert(s.beschikbaarheid).values({ clubId: c, spelerId: waterkant.spelerId, soort: "afwezig", van: "2026-01-01", tot: "2026-02-01" });
      await db().insert(s.idempotentie).values({ clubId: c, staflidId: waterkant.staflidId, sleutel: "oude-sleutel", route: "POST /test", aangemaaktOp: new Date(Date.now() - 2 * 86_400_000) });
      // aangemaakt_op is na aanmaken niet meer te wijzigen: een oud concept met bestand, en de import uit de testclub is van vandaag.
      await db().insert(s.spelerimport).values({ clubId: c, bestandsnaam: "oud.csv", bestand: "clubs/x/import/oud.csv", aangemaaktOp: new Date(Date.now() - 2 * 86_400_000) });
      await opslag.schrijf("clubs/x/import/oud.csv", Buffer.from("a;b"), "text/csv");
      const fotoSpeler = await nieuweSpeler("Noor", { profielfoto: "clubs/x/spelers/noor.jpg", fotoToestemming: true });
      await opslag.schrijf("clubs/x/spelers/noor.jpg", Buffer.from("foto"), "image/jpeg");
      await db().execute(sql`update club set profielfotos_uit_sinds = now() - interval '31 days' where id = ${c}::uuid`);

      const verslag = await nachtelijkeTaak(pool, opslag);
      expect(verslag.fouten).toEqual([]);
      expect(verslag.tellers.geanonimiseerd).toBe(1);
      const status = await db().execute<{ id: string; status: string }>(sql`select id, status from speler where id in (${ids.oud!}::uuid, ${ids.net!}::uuid)`);
      expect(Object.fromEntries(status.rows.map((r) => [r.id, r.status]))).toEqual({ [ids.oud!]: "geanonimiseerd", [ids.net!]: "vertrokken" });
      const l = await logboek(`?speler=${ids.oud}&actie=geanonimiseerd`);
      expect(l.items[0]).toMatchObject({ kanaal: "systeem", wie: { naam: "Systeem" } });

      const tel = async (q: ReturnType<typeof sql>) => (await db().execute<{ n: number }>(q)).rows[0]!.n;
      expect(await tel(sql`select count(*)::int as n from beschikbaarheid where club_id = ${c}::uuid and tot is not null`)).toBe(0);
      expect(await tel(sql`select count(*)::int as n from beschikbaarheid where club_id = ${c}::uuid`)).toBe(1);
      expect(await tel(sql`select count(*)::int as n from idempotentie where club_id = ${c}::uuid and sleutel = 'oude-sleutel'`)).toBe(0);
      expect(await tel(sql`select count(*)::int as n from idempotentie where club_id = ${c}::uuid`)).toBe(1);
      expect(await tel(sql`select count(*)::int as n from spelerimport where club_id = ${c}::uuid`)).toBe(1);
      expect(opslag.bestanden.has("clubs/x/import/oud.csv")).toBe(false);
      expect(await tel(sql`select count(*)::int as n from speler where id = ${fotoSpeler}::uuid and profielfoto is null`)).toBe(1);
      expect(opslag.bestanden.has("clubs/x/spelers/noor.jpg")).toBe(false);
      // De andere club heeft geen oude gegevens: daar blijft alles staan.
      expect(await tel(sql`select count(*)::int as n from idempotentie where club_id = ${oostkade.clubId}::uuid`)).toBe(1);
    });

    it("Nu anonimiseren vraagt om de naam en kan alleen bij een vertrokken speler", async () => {
      expect((await cb.post(`${basis}/bewaartermijnen/${ids.net}/anonimiseren`, { bevestiging: "Mees" })).statusCode).toBe(422);
      expect((await cb.post(`${basis}/bewaartermijnen/${ids.net}/anonimiseren`, { bevestiging: "Mees Jansen" })).statusCode).toBe(204);
      expect((await cb.post(`${basis}/bewaartermijnen/${waterkant.spelerId}/anonimiseren`, { bevestiging: "Daan van der Berg Waterkant" })).statusCode).toBe(409);
      const b = (await cb.get(`${basis}/bewaartermijnen`)).json() as { items: { spelerId: string }[] };
      expect(b.items.map((x) => x.spelerId)).not.toContain(ids.net);
    });
  });
});
