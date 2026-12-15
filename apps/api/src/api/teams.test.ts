/**
 * Teams (S11, S12, S13) en Spelers aan team toevoegen (S25), tegen een echte PostgreSQL 16.
 * Gegevens van de fictieve club v.v. De Waterkant: JO11-2 met Daan (rugnummer 7), coach Sanne en een
 * training op dinsdag op veld 2A, aangevuld met teams en spelers voor het bereik (B8).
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

const spelvorm11 = { spelvorm: 11, periodes: 2, minutenPerPeriode: 45, timeOut: false, wisselregel: "doorlopend", veldafmeting: "heel" } as const;

type Selectiespeler = { spelerId: string; type: string; rugnummer: number | null; versie: string; vastTeam: { naam: string } | null };
type Detail = {
  id: string;
  naam: string;
  versie: string;
  status: string;
  spelvormAfwijkend: boolean;
  minutenPerPeriode: number;
  signalen: string[];
  coaches: { staflidId: string }[];
  selectie: { vast: Selectiespeler[]; invallers: Selectiespeler[] };
  staf: { staflidId: string; rol: string; status: string }[];
  trainingen: { dag: number; deelveld: string | null; conflicten: { naam: string }[] }[];
};

describe.skipIf(!TEST_DATABASE_URL)("Teams (S11, S12, S13, S25)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let oostkade: Testclub;
  let cb: Browser;
  let tc: Browser;
  let cbOostkade: Browser;
  let basis: string;
  const ids: Record<string, string> = {};

  const db = () => tdb.beheerDb;
  const een = async <T>(q: ReturnType<typeof sql>) => (await db().execute<T & Record<string, unknown>>(q)).rows[0] as T;
  const detail = async (teamId: string, b = cb) => (await b.get(`${basis}/teams/${teamId}`)).json() as Detail;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    oostkade = await maakTestclub(db(), "SV Oostkade", "Oostkade", "Oostkade");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    cb = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" })).browser;
    // Technisch coördinator van de lichting Onderbouw (JO11).
    tc = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "technisch_coordinator", lichtingIds: [waterkant.lichtingId] })).browser;
    cbOostkade = (await ingelogdStaflid(app, db(), oostkade.clubId, { clubrol: "clubbeheerder" })).browser;
    // Een trainer met een actief account (krijgt E02) en een uitgenodigde assistent (account nog niet geactiveerd).
    ids.trainer = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "geen" })).staflidId;
    const [acc] = await db().insert(s.account).values({ email: "joost.jansen@voorbeeld.nl", voornaam: "Joost", achternaam: "Jansen" }).returning();
    const [assistent] = await db().insert(s.staflid).values({ clubId: waterkant.clubId, accountId: acc!.id }).returning();
    ids.assistent = assistent!.id;
    await db().insert(s.uitnodiging).values({
      clubId: waterkant.clubId,
      staflidId: assistent!.id,
      email: acc!.email,
      status: "verstuurd",
      tokenHash: "hash-joost",
      verstuurdOp: new Date(),
      verlooptOp: new Date(Date.now() + 14 * 86_400_000),
    });

    const c = waterkant.clubId;
    const z = waterkant.seizoenId;
    await db().insert(s.spelvorm).values([{ clubId: c, seizoenId: z, categorie: "heren", ...spelvorm11 }]);
    const [jo12] = await db().insert(s.team).values({ clubId: c, seizoenId: z, categorie: "JO", leeftijdsklasse: 12, volgnummer: 1, ...spelvorm11 }).returning();
    const [heren] = await db().insert(s.team).values({ clubId: c, seizoenId: z, categorie: "heren", volgnummer: 1, ...spelvorm11 }).returning();
    ids.jo12 = jo12!.id;
    ids.heren = heren!.id;
    const speler = async (voornaam: string, geboortejaar: number, geslacht: string | null, teams: { teamId: string; type?: "vast" | "invaller"; rugnummer?: number }[] = []) => {
      const [sp] = await db().insert(s.speler).values({ clubId: c, voornaam, achternaam: "Waterkant", geboortejaar, geslacht }).returning();
      for (const t of teams) await db().insert(s.teamlidmaatschap).values({ clubId: c, seizoenId: z, spelerId: sp!.id, ...t });
      return sp!.id;
    };
    ids.noor = await speler("Noor", 2016, "meisje_vrouw"); // zonder team, JO11: binnen bereik
    ids.mert = await speler("Mert", 2016, "jongen_man"); // zonder team, JO11
    ids.lieke = await speler("Lieke", 2015, "meisje_vrouw"); // zonder team, O12: buiten bereik
    ids.finn = await speler("Finn", 2016, "jongen_man", [{ teamId: jo12!.id, rugnummer: 4 }]); // speelt een jaar hoger, buiten bereik
    ids.sven = await speler("Sven", 2016, "jongen_man", [
      { teamId: jo12!.id },
      { teamId: waterkant.teamId, type: "invaller" },
    ]); // vast in JO12-1, invaller in JO11-2
    ids.tim = await speler("Tim", 1995, "jongen_man", [{ teamId: heren!.id }]);
    ids.sara = await speler("Sara", 2000, "meisje_vrouw");
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  describe("overzicht (S11) en bereik", () => {
    it("toont de teams per groep met aantallen, coach, trainingdagen en signalen", async () => {
      const r = await cb.get(`${basis}/teams`);
      expect(r.statusCode, r.body).toBe(200);
      const body = r.json();
      expect(body.items.map((t: { naam: string }) => t.naam)).toEqual(["JO11-2", "JO12-1", "Heren 1"]);
      expect(body.aantalActief).toBe(3);
      expect(body.vorigSeizoenHeeftTeams).toBe(false);
      expect(body.items[0]).toMatchObject({
        groep: "JO",
        spelvorm: 8,
        spelvormAfwijkend: false,
        aantalVast: 1,
        aantalInvallers: 1,
        coaches: [{ staflidId: waterkant.staflidId }],
        overigeStaf: 0,
        trainingdagen: [2],
        signalen: ["te_weinig_spelers"],
      });
      expect(body.items[2]).toMatchObject({ groep: "Heren", signalen: ["geen_coach", "te_weinig_spelers"] });
    });

    it("een technisch coördinator ziet alleen de teams binnen zijn bereik (B8c)", async () => {
      const r = await tc.get(`${basis}/teams`);
      expect(r.json().items.map((t: { naam: string }) => t.naam)).toEqual(["JO11-2"]);
      expect((await tc.get(`${basis}/teams/${ids.heren}`)).statusCode).toBe(404);
      expect((await tc.post(`${basis}/teams`, { categorie: "JO", leeftijdsklasse: 11, volgnummer: 3 })).statusCode).toBe(403);
      const d = await tc.get(`${basis}/teams/${waterkant.teamId}`);
      expect(d.statusCode).toBe(200);
      // De invaller Sven speelt vast in JO12-1: de teamnaam is zichtbaar.
      expect(d.json().selectie.invallers[0]).toMatchObject({ spelerId: ids.sven, vastTeam: { naam: "JO12-1" } });
    });

    it("een andere club ziet het team niet", async () => {
      expect((await cbOostkade.get(`/v1/clubs/${oostkade.clubId}/teams/${waterkant.teamId}`)).statusCode).toBe(404);
    });
  });

  describe("team toevoegen (S13)", () => {
    it("stelt het eerste vrije volgnummer en de spelvorm van de club voor", async () => {
      const r = await cb.get(`${basis}/teams/voorstel?categorie=JO&leeftijdsklasse=11`);
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ volgnummer: 1, naam: "JO11-1", spelvorm: { spelvorm: 8, minutenPerPeriode: 30 } });
    });

    it("geeft bij een bezette combinatie het eerstvolgende vrije nummer", async () => {
      const r = await cb.post(`${basis}/teams`, { categorie: "JO", leeftijdsklasse: 11, volgnummer: 2 });
      expect(r.statusCode).toBe(422);
      expect(r.json()).toMatchObject({
        vrijVolgnummer: 1,
        velden: [{ veld: "volgnummer", code: "bestaat_al", melding: "JO11-2 bestaat al; het eerstvolgende vrije nummer is 1" }],
      });
      const zonder = await cb.post(`${basis}/teams`, { categorie: "JO", volgnummer: 1 });
      expect(zonder.json().velden[0]).toMatchObject({ veld: "leeftijdsklasse", code: "verplicht" });
    });

    it("maakt een team met staf en spelers; een vaste speler verhuist en de trainer krijgt E02", async () => {
      const r = await cb.post(`${basis}/teams`, {
        categorie: "JO",
        leeftijdsklasse: 11,
        volgnummer: 1,
        minutenPerPeriode: 25,
        niveau: "1e klasse",
        staf: [
          { staflidId: ids.trainer, rol: "coach" },
          { staflidId: ids.assistent, rol: "assistent" },
        ],
        spelers: [
          { spelerId: ids.noor, rugnummer: 7 },
          { spelerId: waterkant.spelerId, rugnummer: 9 },
          { spelerId: ids.mert, type: "invaller" },
        ],
      });
      expect(r.statusCode, r.body).toBe(201);
      const t = r.json() as Detail;
      ids.jo11_1 = t.id;
      expect(t).toMatchObject({ naam: "JO11-1", spelvormAfwijkend: true, minutenPerPeriode: 25, signalen: ["te_weinig_spelers"] });
      expect(t.selectie.vast.map((x) => [x.spelerId, x.rugnummer])).toEqual([
        [ids.noor, 7],
        [waterkant.spelerId, 9],
      ]);
      expect(t.selectie.invallers.map((x) => x.spelerId)).toEqual([ids.mert]);
      expect(t.staf.map((x) => [x.staflidId, x.rol, x.status])).toEqual([
        [ids.trainer, "coach", "actief"],
        [ids.assistent, "assistent", "verstuurd"],
      ]);

      // Daan verhuisde uit JO11-2 (D3: beëindigd, niet verwijderd).
      const oud = await een<{ einde_reden: string }>(sql`
        select einde_reden from teamlidmaatschap where team_id = ${waterkant.teamId} and speler_id = ${waterkant.spelerId}`);
      expect(oud.einde_reden).toBe("verplaatst");
      expect((await detail(waterkant.teamId)).selectie.vast).toEqual([]);

      const mails = await db().execute<{ soort: string; tekst: string }>(sql`
        select soort, tekst from uitgaande_mail where club_id = ${waterkant.clubId}`);
      expect(mails.rows.map((m) => m.soort)).toEqual(["E02"]);
      expect(mails.rows[0]!.tekst).toContain("JO11-1");
    });

    it("wijzigt het team; terugzetten naar de clubwaarde haalt het label Afwijkend weg", async () => {
      const t = await detail(ids.jo11_1!);
      const bezet = await cb.patch(`${basis}/teams/${t.id}`, { versie: t.versie, volgnummer: 2 });
      expect(bezet.json()).toMatchObject({ vrijVolgnummer: 1 });
      const r = await cb.patch(`${basis}/teams/${t.id}`, { versie: t.versie, minutenPerPeriode: 30, volgnummer: 3 });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ naam: "JO11-3", spelvormAfwijkend: false, minutenPerPeriode: 30 });
      const oud = await cb.patch(`${basis}/teams/${t.id}`, { versie: t.versie, niveau: "2e klasse" });
      expect(oud.statusCode).toBe(409);
      expect(oud.json()).toMatchObject({ fout: "gewijzigd_door_ander", actueel: { naam: "JO11-3" } });
    });
  });

  describe("selectie (S12, S25)", () => {
    it("kandidaten: binnen het bereik, met het standaardfilter en de volgorde zonder team, invaller, vast", async () => {
      const cbLijst = (await cb.get(`${basis}/teams/kandidaten?team=${waterkant.teamId}`)).json().items as { spelerId: string; groep: string; past: boolean; huidigTeam: { naam: string } | null }[];
      const groep = (id: string) => cbLijst.find((k) => k.spelerId === id);
      expect(groep(ids.lieke!)).toMatchObject({ groep: "zonder_team", past: false });
      expect(groep(ids.finn!)).toMatchObject({ groep: "vast_elders", past: true, huidigTeam: { naam: "JO12-1" } });
      expect(groep(ids.sven!)).toBeUndefined(); // zit al in JO11-2
      expect(cbLijst.map((k) => k.groep)).toEqual([...cbLijst.map((k) => k.groep)].sort((a, b) => ["zonder_team", "invaller_elders", "vast_elders"].indexOf(a) - ["zonder_team", "invaller_elders", "vast_elders"].indexOf(b)));

      // B8: de coördinator van JO11 ziet Lieke (O12, zonder team), Finn (vast in JO12-1) en Tim niet.
      const tcLijst = (await tc.get(`${basis}/teams/kandidaten?team=${waterkant.teamId}`)).json().items as { spelerId: string }[];
      const zichtbaar = tcLijst.map((k) => k.spelerId);
      expect(zichtbaar).toEqual(expect.arrayContaining([ids.noor, ids.mert, waterkant.spelerId]));
      expect(zichtbaar).not.toContain(ids.lieke);
      expect(zichtbaar).not.toContain(ids.finn);
      expect(zichtbaar).not.toContain(ids.tim);

      // Zonder team (S13 stap 03): Heren past bij Tim en niet bij Sara.
      const heren = (await cb.get(`${basis}/teams/kandidaten?categorie=heren`)).json().items as { spelerId: string; past: boolean }[];
      expect(heren.find((k) => k.spelerId === ids.tim)?.past).toBe(true);
      expect(heren.find((k) => k.spelerId === ids.sara)?.past).toBe(false);
    });

    it("een coördinator verplaatst geen speler uit een team buiten zijn bereik (B8b)", async () => {
      const finn = await tc.post(`${basis}/teams/${waterkant.teamId}/spelers`, { spelers: [{ spelerId: ids.finn }] });
      expect(finn.statusCode).toBe(422);
      expect(finn.json().velden[0]).toMatchObject({ veld: "spelers.0.spelerId", code: "onbekend" });

      const sven = (await detail(waterkant.teamId, tc)).selectie.invallers.find((x) => x.spelerId === ids.sven)!;
      const r = await tc.patch(`${basis}/teams/${waterkant.teamId}/spelers/${ids.sven}`, { versie: sven.versie, type: "vast" });
      expect(r.statusCode).toBe(403);
      expect(r.json()).toMatchObject({ fout: "buiten_bereik" });

      // De clubbeheerder kan het wel: Sven verhuist uit JO12-1.
      const ok = await cb.patch(`${basis}/teams/${waterkant.teamId}/spelers/${ids.sven}`, { versie: sven.versie, type: "vast", rugnummer: 5 });
      expect(ok.statusCode, ok.body).toBe(200);
      expect(ok.json()).toMatchObject({ verhuisd: [{ spelerId: ids.sven, vanTeam: { naam: "JO12-1" } }] });
    });

    it("een coördinator voegt spelers zonder team uit zijn leeftijdsgroep toe; rugnummers zijn uniek", async () => {
      const dubbel = await tc.post(`${basis}/teams/${waterkant.teamId}/spelers`, { spelers: [{ spelerId: ids.mert, rugnummer: 5 }] });
      expect(dubbel.statusCode).toBe(422);
      expect(dubbel.json().velden[0]).toMatchObject({ veld: "spelers.0.rugnummer", code: "bestaat_al" });
      const r = await tc.post(`${basis}/teams/${waterkant.teamId}/spelers`, { spelers: [{ spelerId: ids.mert, type: "invaller", rugnummer: 11 }] });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json().team.selectie.invallers.map((x: Selectiespeler) => x.spelerId)).toContain(ids.mert);
    });

    it("verplaatst spelers met hun rugnummer en haalt spelers uit het team", async () => {
      const v = await cb.post(`${basis}/teams/${waterkant.teamId}/spelers/verplaatsen`, { spelerIds: [ids.sven], naarTeamId: ids.jo11_1 });
      expect(v.statusCode, v.body).toBe(200);
      const naar = await detail(ids.jo11_1!);
      expect(naar.selectie.vast.find((x) => x.spelerId === ids.sven)).toMatchObject({ type: "vast", rugnummer: 5 });

      const weg = await cb.post(`${basis}/teams/${waterkant.teamId}/spelers/uit-team`, { spelerIds: [ids.mert] });
      expect(weg.statusCode, weg.body).toBe(200);
      expect(weg.json().selectie.invallers.map((x: Selectiespeler) => x.spelerId)).not.toContain(ids.mert);
      // Mert blijft invaller in JO11-3 en speler van de club.
      expect((await detail(ids.jo11_1!)).selectie.invallers.map((x) => x.spelerId)).toContain(ids.mert);
      const nogEens = await cb.post(`${basis}/teams/${waterkant.teamId}/spelers/uit-team`, { spelerIds: [ids.mert] });
      expect(nogEens.json().velden[0]).toMatchObject({ veld: "spelerIds.0", code: "onbekend" });
    });
  });

  describe("trainingen (S12)", () => {
    it("bewaart maximaal 5 trainingen en waarschuwt bij een bezet veld", async () => {
      const t = await detail(ids.jo11_1!);
      const fout = await cb.put(`${basis}/teams/${t.id}/trainingen`, {
        versie: t.versie,
        trainingen: [{ dag: 2, begintijd: "18:00", eindtijd: "19:00", veldId: waterkant.veldId, deelveld: "C" }],
      });
      expect(fout.statusCode).toBe(422);
      expect(fout.json().velden[0]).toMatchObject({ veld: "trainingen.0.deelveld" });
      const teVeel = await cb.put(`${basis}/teams/${t.id}/trainingen`, {
        versie: t.versie,
        trainingen: Array.from({ length: 6 }, (_, i) => ({ dag: i + 1, begintijd: "18:00", eindtijd: "19:00" })),
      });
      expect(teVeel.statusCode).toBe(400);
      expect((await tc.put(`${basis}/teams/${waterkant.teamId}/trainingen`, { versie: "1", trainingen: [] })).statusCode).toBe(403);

      const r = await cb.put(`${basis}/teams/${t.id}/trainingen`, {
        versie: t.versie,
        trainingen: [
          { dag: 4, begintijd: "18:00", eindtijd: "19:00", veldId: waterkant.veldId },
          { dag: 2, begintijd: "18:00", eindtijd: "19:00", veldId: waterkant.veldId, deelveld: "A" },
        ],
      });
      expect(r.statusCode, r.body).toBe(200);
      const body = r.json() as Detail;
      expect(body.trainingen.map((x) => [x.dag, x.deelveld, x.conflicten.map((c) => c.naam)])).toEqual([
        [2, "A", ["JO11-2"]],
        [4, null, []],
      ]);
      expect(body.versie).not.toBe(t.versie);
    });
  });

  describe("archiveren en herstellen (S12, D3)", () => {
    it("archiveert: spelers Zonder team, staf zonder rol, trainingen vrij, uitnodiging vervalt", async () => {
      const t = await detail(ids.jo11_1!);
      const g = await cb.get(`${basis}/teams/${t.id}/archiveren`);
      expect(g.json()).toEqual({ spelersZonderTeam: 3, invallers: 1, stafrollen: 2, trainingen: 2, uitnodigingen: 1 });
      const r = await cb.post(`${basis}/teams/${t.id}/archiveren`, { versie: t.versie });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ status: "gearchiveerd", aantalVast: 0, signalen: [], trainingen: [], staf: [] });
      const u = await een<{ status: string }>(sql`select status from uitnodiging where staflid_id = ${ids.assistent}`);
      expect(u.status).toBe("ingetrokken");
      const lijst = (await cb.get(`${basis}/teams?status=gearchiveerd`)).json();
      expect(lijst.items.map((x: { naam: string }) => x.naam)).toEqual(["JO11-3"]);

      const p = await cb.post(`${basis}/teams/${t.id}/spelers`, { spelers: [{ spelerId: ids.lieke }] });
      expect(p.statusCode).toBe(409);
      expect(p.json()).toMatchObject({ fout: "team_gearchiveerd" });
    });

    it("herstelt spelers en staf, behalve wie intussen elders vast speelt", async () => {
      // Noor gaat intussen vast in JO11-2 spelen.
      expect((await cb.post(`${basis}/teams/${waterkant.teamId}/spelers`, { spelers: [{ spelerId: ids.noor }] })).statusCode).toBe(200);
      const t = await detail(ids.jo11_1!);
      const r = await cb.post(`${basis}/teams/${t.id}/herstellen`, { versie: t.versie });
      expect(r.statusCode, r.body).toBe(200);
      const body = r.json() as { team: Detail; nietTerug: { spelerId: string; reden: string }[] };
      expect(body.nietTerug).toEqual([{ spelerId: ids.noor, reden: "vast_elders" }]);
      expect(body.team.status).toBe("actief");
      expect(body.team.selectie.vast.map((x) => [x.spelerId, x.rugnummer]).sort()).toEqual(
        [
          [waterkant.spelerId, 9],
          [ids.sven, 5],
        ].sort(),
      );
      expect(body.team.selectie.invallers.map((x) => x.spelerId)).toEqual([ids.mert]);
      expect(body.team.staf.map((x) => x.staflidId).sort()).toEqual([ids.trainer, ids.assistent].sort());
      expect(body.team.trainingen).toEqual([]);
      const historie = await een<{ n: number }>(sql`
        select count(*)::int as n from teamlidmaatschap where team_id = ${t.id} and einde_reden = 'team_gearchiveerd'`);
      expect(historie.n).toBe(4);
    });
  });
});
