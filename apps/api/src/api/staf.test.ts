/**
 * Staf (S18, S19, S20, S29) met besluit B11, tegen een echte PostgreSQL 16. Gegevens van de fictieve
 * club v.v. De Waterkant: coach Sanne bij JO11-2 (uitgenodigd, nog niet geactiveerd, clubbeheerder),
 * aangevuld met een trainer bij Heren 1 (buiten het bereik van de coördinator van de Onderbouw) en een
 * seizoen in voorbereiding.
 */
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashSleutel } from "../auth/geheimen.js";
import * as s from "../db/schema/index.js";
import { maakPool } from "../db/verbinding.js";
import { geheugenOpslag } from "../opslag/opslag.js";
import { mailsAan, maakTestapp, sleutelUitMail, type Browser } from "../test/auth.js";
import { ingelogdStaflid } from "../test/beheer.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";

const spelvorm11 = { spelvorm: 11, periodes: 2, minutenPerPeriode: 45, timeOut: false, wisselregel: "doorlopend", veldafmeting: "heel" } as const;

type Rol = { stafrolId: string; teamId: string; teamnaam: string; rol: string; seizoen: { naam: string } };
type Rij = {
  id: string;
  voornaam: string;
  email: string;
  accountStatus: string;
  profielfoto: string | null;
  clubrol: { clubrol: string; heleClub: boolean; lichtingen: { naam: string }[] };
  rollen: Rol[];
  geenRolInSeizoen: boolean;
  uitnodiging: { id: string; status: string } | null;
};
type Detail = Rij & { diplomas: string[]; diplomaToelichting: string | null; eerdereRollen: (Rol & { eindeReden: string | null })[]; versie: string };

describe.skipIf(!TEST_DATABASE_URL)("Staf (S18, S19, S20, S29, B11)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let oostkade: Testclub;
  let cb: Browser;
  let tc: Browser;
  let basis: string;
  const ids: Record<string, string> = {};

  const db = () => tdb.beheerDb;
  const lijst = async (b = cb, q = "") => (await b.get(`${basis}/staf${q}`)).json() as { items: Rij[]; tellers: { stafleden: number; uitnodigingen: number } };
  const detail = async (id: string | undefined, b = cb) => (await b.get(`${basis}/staf/${id!}`)).json() as Detail;
  const uitnodigen = (body: Record<string, unknown>) => cb.post(`${basis}/staf/uitnodigen`, body);

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    oostkade = await maakTestclub(db(), "SV Oostkade", "Oostkade", "Oostkade");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool, geheugenOpslag());
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    const c = waterkant.clubId;
    const beheerder = await ingelogdStaflid(app, db(), c, { clubrol: "clubbeheerder" });
    cb = beheerder.browser;
    ids.cb = beheerder.staflidId;
    const coordinator = await ingelogdStaflid(app, db(), c, { clubrol: "technisch_coordinator", lichtingIds: [waterkant.lichtingId] });
    tc = coordinator.browser;
    ids.tc = coordinator.staflidId;

    await db().insert(s.spelvorm).values([{ clubId: c, seizoenId: waterkant.seizoenId, categorie: "heren", ...spelvorm11 }]);
    const [heren] = await db().insert(s.team).values({ clubId: c, seizoenId: waterkant.seizoenId, categorie: "heren", volgnummer: 1, ...spelvorm11 }).returning();
    ids.heren = heren!.id;
    // Pieter: trainer bij Heren 1, actief account, buiten het bereik van de coördinator.
    const pieter = await ingelogdStaflid(app, db(), c, { clubrol: "geen" });
    ids.pieter = pieter.staflidId;
    await db().execute(sql`update account set voornaam = 'Pieter', email = 'pieter.bakker@voorbeeld.nl' where id = ${pieter.accountId}::uuid`);
    await db().insert(s.stafrol).values({ clubId: c, staflidId: pieter.staflidId, teamId: heren!.id, rol: "trainer" });
    // Kim: actief account bij SV Oostkade, nog geen staflid bij De Waterkant.
    const kim = await ingelogdStaflid(app, db(), oostkade.clubId, { clubrol: "geen" });
    await db().execute(sql`update account set voornaam = 'Kim', email = 'kim.smit@voorbeeld.nl' where id = ${kim.accountId}::uuid`);
    // Seizoen in voorbereiding met JO11-2.
    const [volgend] = await db()
      .insert(s.seizoen)
      .values({ clubId: c, naam: "2027-2028", startdatum: "2027-07-01", einddatum: "2028-06-30", status: "in_voorbereiding" })
      .returning();
    const [jo11volgend] = await db()
      .insert(s.team)
      .values({ clubId: c, seizoenId: volgend!.id, categorie: "JO", leeftijdsklasse: 11, volgnummer: 2, ...spelvorm11 })
      .returning();
    ids.volgend = volgend!.id;
    ids.jo11volgend = jo11volgend!.id;
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  describe("S18 Stafoverzicht", () => {
    it("toont de clubbeheerder alle staf met rollen, clubrol, accountstatus en uitnodiging", async () => {
      const l = await lijst();
      const sanne = l.items.find((x) => x.voornaam === "Sanne")!;
      expect(sanne.accountStatus).toBe("niet_geactiveerd");
      expect(sanne.clubrol.clubrol).toBe("clubbeheerder");
      expect(sanne.rollen.map((r) => `${r.rol} ${r.teamnaam}`)).toEqual(["coach JO11-2"]);
      expect(sanne.uitnodiging?.status).toBe("verstuurd");
      const tcRij = l.items.find((x) => x.id === ids.tc)!;
      expect(tcRij.clubrol).toEqual({ clubrol: "technisch_coordinator", heleClub: false, lichtingen: [{ id: waterkant.lichtingId, naam: "Onderbouw" }] });
      expect(l.items.find((x) => x.id === ids.pieter)!.rollen[0]!.teamnaam).toBe("Heren 1");
      expect(l.tellers).toEqual({ stafleden: 4, uitnodigingen: 1 });
    });

    it("geeft het label Geen rol in een seizoen zonder rollen", async () => {
      const l = await lijst(cb, `?seizoen=${ids.volgend}`);
      expect(l.items.find((x) => x.id === ids.pieter)!.geenRolInSeizoen).toBe(true);
      expect(l.items.find((x) => x.voornaam === "Sanne")!.geenRolInSeizoen).toBe(false); // clubrol
    });

    it("B11: een technisch coördinator ziet alleen staf binnen zijn bereik en stafleden met een clubrol", async () => {
      const l = await lijst(tc);
      expect(l.items.map((x) => x.id)).not.toContain(ids.pieter);
      expect(l.items.some((x) => x.voornaam === "Sanne")).toBe(true);
      expect(l.items.some((x) => x.id === ids.cb)).toBe(true);
      expect(l.tellers.stafleden).toBe(3);
      expect((await tc.get(`${basis}/staf/${ids.pieter}`)).statusCode).toBe(404);
      // Alleen lezen.
      expect((await tc.post(`${basis}/staf/uitnodigen`, { email: "x@voorbeeld.nl", voornaam: "X", achternaam: "Y", clubrol: "clubbeheerder" })).statusCode).toBe(403);
      expect((await tc.patch(`${basis}/staf/${ids.cb}`, { versie: "1" })).statusCode).toBe(403);
    });

    it("exporteert gekozen stafleden als CSV en legt dat vast in het logboek", async () => {
      const res = await cb.post(`${basis}/staf/export`, { staflidIds: [ids.pieter] });
      expect(res.statusCode).toBe(200);
      expect(res.body).toContain("Achternaam;Voornaam;E-mailadres");
      expect(res.body).toContain("pieter.bakker@voorbeeld.nl");
      const n = await db().execute<{ n: number }>(sql`
        select count(*)::int as n from logboek where actie = 'geexporteerd' and staflid_id = ${ids.pieter}::uuid`);
      expect(n.rows[0]!.n).toBe(1);
      // Een technisch coördinator kan niet exporteren wat hij niet ziet.
      expect((await tc.post(`${basis}/staf/export`, { staflidIds: [ids.pieter] })).statusCode).toBe(422);
    });
  });

  describe("S20 Staf uitnodigen", () => {
    it("meldt per e-mailadres wat er gebeurt", async () => {
      const controle = async (email: string) => (await cb.post(`${basis}/staf/uitnodigen/controle`, { email })).json() as { situatie: string };
      expect((await controle("nieuw.adres@voorbeeld.nl")).situatie).toBe("nieuw_account");
      expect((await controle("Kim.Smit@voorbeeld.nl")).situatie).toBe("bestaand_account");
      expect((await controle("sanne.waterkant@voorbeeld.nl")).situatie).toBe("openstaande_uitnodiging");
      expect((await controle("pieter.bakker@voorbeeld.nl")).situatie).toBe("bestaand_staflid");
    });

    it("toont een voorbeeld van E01 zonder iets vast te leggen", async () => {
      const res = await cb.post(`${basis}/staf/uitnodigen/voorbeeld`, {
        email: "lotte.visser@voorbeeld.nl",
        voornaam: "Lotte",
        achternaam: "Visser",
        rollen: [{ teamId: waterkant.teamId, rol: "trainer" }],
        clubrol: "technisch_coordinator",
        bereik: { heleClub: false, lichtingIds: [waterkant.lichtingId] },
        boodschap: "Welkom bij de Onderbouw!",
      });
      expect(res.statusCode).toBe(200);
      const v = res.json() as { onderwerp: string; tekst: string };
      expect(v.tekst).toContain("Trainer");
      expect(v.tekst).toContain("Onderbouw");
      expect(v.tekst).toContain("Welkom bij de Onderbouw!");
      expect(await mailsAan(db(), "lotte.visser@voorbeeld.nl")).toEqual([]);
    });

    it("controleert de invoer", async () => {
      const geen = await uitnodigen({ email: "a@voorbeeld.nl", voornaam: "A", achternaam: "B" });
      expect(geen.statusCode).toBe(400);
      const dubbel = await uitnodigen({
        email: "a@voorbeeld.nl",
        voornaam: "A",
        achternaam: "B",
        rollen: [{ teamId: waterkant.teamId, rol: "trainer" }, { teamId: waterkant.teamId, rol: "trainer" }],
      });
      expect(dubbel.statusCode).toBe(400);
      const zonderBereik = await uitnodigen({ email: "a@voorbeeld.nl", voornaam: "A", achternaam: "B", clubrol: "technisch_coordinator" });
      expect(zonderBereik.statusCode).toBe(400);
      const onbekendTeam = await uitnodigen({ email: "a@voorbeeld.nl", voornaam: "A", achternaam: "B", rollen: [{ teamId: oostkade.teamId, rol: "coach" }] });
      expect(onbekendTeam.statusCode).toBe(422);
      expect(await mailsAan(db(), "a@voorbeeld.nl")).toEqual([]);
    });

    it("nodigt een nieuw account uit met E01 en een link van 14 dagen", async () => {
      const res = await uitnodigen({
        email: "Lotte.Visser@voorbeeld.nl",
        voornaam: "Lotte",
        achternaam: "Visser",
        telefoon: "0612345678",
        rollen: [{ teamId: waterkant.teamId, rol: "trainer" }],
        boodschap: "Fijn dat je erbij komt!",
      });
      expect(res.statusCode).toBe(201);
      const a = res.json() as { situatie: string; verstuurd: string; staflid: Detail & { telefoon: string } };
      expect(a.situatie).toBe("nieuw_account");
      expect(a.verstuurd).toBe("activatie");
      expect(a.staflid.accountStatus).toBe("niet_geactiveerd");
      expect(a.staflid.telefoon).toBe("0612345678");
      expect(a.staflid.rollen.map((r) => r.rol)).toEqual(["trainer"]);
      ids.lotte = a.staflid.id;
      const [mail] = await mailsAan(db(), "lotte.visser@voorbeeld.nl");
      expect(mail!.soort).toBe("E01");
      expect(mail!.tekst).toContain("Fijn dat je erbij komt!");
      const sleutel = sleutelUitMail(mail!.tekst, "uitnodiging");
      const u = await db().execute<{ token_hash: string; dagen: number }>(sql`
        select token_hash, round(extract(epoch from verloopt_op - verstuurd_op) / 86400)::int as dagen
        from uitnodiging where staflid_id = ${ids.lotte}::uuid`);
      expect(u.rows[0]).toEqual({ token_hash: hashSleutel(sleutel), dagen: 14 });
    });

    it("voegt bij een openstaande uitnodiging alleen de rollen toe, zonder nieuwe mail", async () => {
      const res = await uitnodigen({ email: "lotte.visser@voorbeeld.nl", voornaam: "Lotte", achternaam: "Visser", rollen: [{ teamId: waterkant.teamId, rol: "assistent" }] });
      const a = res.json() as { situatie: string; verstuurd: string; staflid: Detail };
      expect(a).toMatchObject({ situatie: "openstaande_uitnodiging", verstuurd: "niets" });
      expect(a.staflid.rollen.map((r) => r.rol).sort()).toEqual(["assistent", "trainer"]);
      expect(await mailsAan(db(), "lotte.visser@voorbeeld.nl")).toHaveLength(1);
    });

    it("geeft een bestaand account de rollen direct, met E02 in plaats van een activatielink", async () => {
      const res = await uitnodigen({ email: "kim.smit@voorbeeld.nl", voornaam: "Kimberley", achternaam: "Smit", rollen: [{ teamId: waterkant.teamId, rol: "teammanager" }] });
      const a = res.json() as { situatie: string; verstuurd: string; staflid: Detail };
      expect(a).toMatchObject({ situatie: "bestaand_account", verstuurd: "melding" });
      expect(a.staflid.voornaam).toBe("Kim"); // het account houdt zijn naam
      expect(a.staflid.accountStatus).toBe("actief");
      const mails = await mailsAan(db(), "kim.smit@voorbeeld.nl");
      expect(mails.map((m) => m.soort)).toEqual(["E02"]);
      expect(mails[0]!.tekst).toContain("Teammanager");
      ids.kim = a.staflid.id;
    });

    it("plant de uitnodiging bij rollen in een seizoen in voorbereiding", async () => {
      const res = await uitnodigen({ email: "bram.kok@voorbeeld.nl", voornaam: "Bram", achternaam: "Kok", rollen: [{ teamId: ids.jo11volgend, rol: "coach" }] });
      const a = res.json() as { verstuurd: string; staflid: Detail };
      expect(a.verstuurd).toBe("gepland");
      expect(await mailsAan(db(), "bram.kok@voorbeeld.nl")).toEqual([]);
      const tab = (await cb.get(`${basis}/staf/uitnodigingen`)).json() as { items: { email: string; status: string; seizoen: { naam: string } | null; rollen: Rol[] }[] };
      const bram = tab.items.find((x) => x.email === "bram.kok@voorbeeld.nl")!;
      expect(bram.status).toBe("gepland");
      expect(bram.seizoen?.naam).toBe("2027-2028");
      expect(bram.rollen.map((r) => `${r.rol} ${r.teamnaam} ${r.seizoen.naam}`)).toEqual(["coach JO11-2 2027-2028"]);
      ids.bram = a.staflid.id;
    });

    it("zet verlopen uitnodigingen bovenaan en telt ze apart", async () => {
      await db().execute(sql`update uitnodiging set verloopt_op = now() - interval '1 day' where staflid_id = ${ids.lotte}::uuid`);
      const tab = (await cb.get(`${basis}/staf/uitnodigingen`)).json() as { items: { email: string; status: string }[]; tellers: { open: number; verlopen: number } };
      expect(tab.items[0]).toMatchObject({ email: "lotte.visser@voorbeeld.nl", status: "verlopen" });
      expect(tab.tellers.verlopen).toBe(1);
      // B11: de coördinator ziet de uitnodiging van Lotte (JO11-2), niet die van een staflid buiten zijn bereik.
      const tcTab = (await tc.get(`${basis}/staf/uitnodigingen`)).json() as { items: { email: string }[] };
      expect(tcTab.items.map((x) => x.email)).toContain("lotte.visser@voorbeeld.nl");
      expect(tcTab.items.map((x) => x.email)).not.toContain("bram.kok@voorbeeld.nl");
    });

    it("verstuurt opnieuw met een nieuwe link; de oude werkt niet meer", async () => {
      const voor = await db().execute<{ id: string; token_hash: string }>(sql`
        select id, token_hash from uitnodiging where staflid_id = ${ids.lotte}::uuid`);
      const res = await cb.post(`${basis}/staf/uitnodigingen/${voor.rows[0]!.id}/opnieuw-versturen`);
      expect(res.statusCode).toBe(200);
      expect((res.json() as Detail).uitnodiging?.status).toBe("verstuurd");
      const mails = await mailsAan(db(), "lotte.visser@voorbeeld.nl");
      expect(mails.map((m) => m.soort)).toEqual(["E01", "E01"]);
      const na = await db().execute<{ token_hash: string }>(sql`select token_hash from uitnodiging where id = ${voor.rows[0]!.id}::uuid`);
      expect(na.rows[0]!.token_hash).toBe(hashSleutel(sleutelUitMail(mails[1]!.tekst, "uitnodiging")));
      expect(na.rows[0]!.token_hash).not.toBe(voor.rows[0]!.token_hash);
    });

    it("trekt een uitnodiging in: rollen, staflid en het ongebruikte account gaan weg (D2)", async () => {
      const u = await db().execute<{ id: string; account_id: string }>(sql`
        select u.id, s.account_id from uitnodiging u join staflid s on s.id = u.staflid_id where u.staflid_id = ${ids.bram}::uuid`);
      const res = await cb.post(`${basis}/staf/uitnodigingen/${u.rows[0]!.id}/intrekken`);
      expect(res.json()).toEqual({ verwijderd: true });
      const over = await db().execute(sql`select 1 from account where id = ${u.rows[0]!.account_id}::uuid`);
      expect(over.rows).toHaveLength(0);
      expect((await cb.get(`${basis}/staf/${ids.bram}`)).statusCode).toBe(404);
      // Een melding (E02) aan een bestaand account is geen uitnodiging om in te trekken.
      const kim = await db().execute<{ id: string }>(sql`select id from uitnodiging where staflid_id = ${ids.kim}::uuid`);
      expect((await cb.post(`${basis}/staf/uitnodigingen/${kim.rows[0]!.id}/intrekken`)).statusCode).toBe(404);
      // Een uitnodiging waarvan het account intussen is geactiveerd, ook niet.
      const sanne = await db().execute<{ id: string }>(sql`select id from uitnodiging where staflid_id = ${waterkant.staflidId}::uuid`);
      await db().execute(sql`update account set status = 'actief', wachtwoord_hash = 'x' where id = ${waterkant.accountId}::uuid`);
      expect((await cb.post(`${basis}/staf/uitnodigingen/${sanne.rows[0]!.id}/intrekken`)).statusCode).toBe(409);
      await db().execute(sql`update account set status = 'niet_geactiveerd', wachtwoord_hash = null where id = ${waterkant.accountId}::uuid`);
    });
  });

  describe("S19 Staflid detail", () => {
    it("wijzigt kwalificaties met versiecontrole", async () => {
      const d = await detail(ids.pieter);
      const res = await cb.patch(`${basis}/staf/${ids.pieter}`, { versie: d.versie, diplomas: ["uefa_c", "pupillentrainer"], diplomaToelichting: "Keeperstraining bij de jeugd" });
      expect(res.statusCode).toBe(200);
      expect((res.json() as Detail).diplomas).toEqual(["pupillentrainer", "uefa_c"]);
      const oud = await cb.patch(`${basis}/staf/${ids.pieter}`, { versie: d.versie, diplomas: [] });
      expect(oud.statusCode).toBe(409);
    });

    it("voegt een rol toe met E02 en trekt hem weer in; de rol blijft in de historie", async () => {
      const res = await cb.post(`${basis}/staf/${ids.pieter}/rollen`, { teamId: waterkant.teamId, rol: "trainer" });
      expect(res.statusCode).toBe(200);
      const d = res.json() as Detail;
      const nieuw = d.rollen.find((r) => r.teamnaam === "JO11-2")!;
      expect((await mailsAan(db(), "pieter.bakker@voorbeeld.nl")).map((m) => m.soort)).toEqual(["E02"]);
      expect((await cb.post(`${basis}/staf/${ids.pieter}/rollen`, { teamId: waterkant.teamId, rol: "trainer" })).statusCode).toBe(422);
      // Binnen het bereik: nu ziet de coördinator Pieter, maar alleen zijn rol bij JO11-2.
      const tcZicht = await detail(ids.pieter, tc);
      expect(tcZicht.rollen.map((r) => r.teamnaam)).toEqual(["JO11-2"]);
      const weg = await cb.post(`${basis}/staf/${ids.pieter}/rollen/${nieuw.stafrolId}/intrekken`);
      expect(weg.statusCode).toBe(200);
      const na = weg.json() as Detail;
      expect(na.rollen.map((r) => r.teamnaam)).toEqual(["Heren 1"]);
      expect(na.eerdereRollen.map((r) => [r.teamnaam, r.eindeReden])).toEqual([["JO11-2", "ingetrokken"]]);
      expect((await cb.post(`${basis}/staf/${ids.pieter}/rollen/${nieuw.stafrolId}/intrekken`)).statusCode).toBe(404);
    });

    it("wijzigt de clubrol met bereik en meldt dat met E02", async () => {
      const res = await cb.put(`${basis}/staf/${ids.pieter}/clubrol`, { clubrol: "technisch_coordinator", bereik: { heleClub: false, lichtingIds: [waterkant.lichtingId] } });
      expect(res.statusCode).toBe(200);
      expect((res.json() as Detail).clubrol).toMatchObject({ clubrol: "technisch_coordinator", lichtingen: [{ naam: "Onderbouw" }] });
      const mails = await mailsAan(db(), "pieter.bakker@voorbeeld.nl");
      expect(mails.at(-1)!.tekst).toContain("Technisch coördinator");
      const terug = await cb.put(`${basis}/staf/${ids.pieter}/clubrol`, { clubrol: "geen" });
      expect((terug.json() as Detail).clubrol).toEqual({ clubrol: "geen", heleClub: false, lichtingen: [] });
    });

    it("laat een clubbeheerder zijn eigen clubrol niet wijzigen; intrekken werkt direct", async () => {
      const eigen = await cb.put(`${basis}/staf/${ids.cb}/clubrol`, { clubrol: "geen" });
      expect(eigen.statusCode).toBe(409);
      expect(eigen.json()).toMatchObject({ fout: "eigen_clubrol" });
      const tweede = await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" });
      expect((await tweede.browser.put(`${basis}/staf/${ids.cb}/clubrol`, { clubrol: "geen" })).statusCode).toBe(200);
      expect((await cb.get(`${basis}/staf`)).statusCode).toBe(403); // direct, ook in een lopende sessie
      expect((await tweede.browser.put(`${basis}/staf/${ids.cb}/clubrol`, { clubrol: "clubbeheerder" })).statusCode).toBe(200);
      expect((await cb.get(`${basis}/staf`)).statusCode).toBe(200);
    });

    it("uploadt en verwijdert een profielfoto op het account", async () => {
      const png = await sharp({ create: { width: 600, height: 500, channels: 3, background: { r: 30, g: 79, b: 160 } } }).png().toBuffer();
      // Zoals het scherm het stuurt: met het gekozen seizoen en een uitsnedevak.
      const seizoen = (await db().execute<{ id: string }>(sql`select id from seizoen where club_id = ${waterkant.clubId}::uuid and status = 'actief'`)).rows[0]!.id;
      const res = await cb.upload(`${basis}/staf/${ids.pieter}/profielfoto?x=50&y=0&grootte=500&seizoen=${seizoen}`, png, "image/png");
      expect(res.statusCode, res.body).toBe(200);
      expect((res.json() as Detail).profielfoto).toMatch(/^https:\/\/opslag\.test\/accounts\//);
      const weg = await cb.delete(`${basis}/staf/${ids.pieter}/profielfoto?seizoen=${seizoen}`);
      expect((weg.json() as Detail).profielfoto).toBeNull();
    });

    it("trekt de toegang tot de club in: alle rollen weg, het staflid en zijn account blijven", async () => {
      const res = await cb.post(`${basis}/staf/${ids.pieter}/toegang-intrekken`);
      expect(res.json()).toEqual({ verwijderd: false });
      const d = await detail(ids.pieter);
      expect(d.rollen).toEqual([]);
      expect(d.geenRolInSeizoen).toBe(true);
      expect(d.eerdereRollen.map((r) => r.eindeReden)).toContain("ingetrokken");
      expect((await cb.post(`${basis}/staf/${ids.cb}/toegang-intrekken`)).statusCode).toBe(409);
      // Een nooit geactiveerd staflid gaat helemaal weg.
      const lotte = await cb.post(`${basis}/staf/${ids.lotte}/toegang-intrekken`);
      expect(lotte.json()).toEqual({ verwijderd: true });
    });
  });

  describe("S29 Staf voor een team", () => {
    it("controleert, vat samen en voert in één keer uit", async () => {
      const team = (await cb.get(`${basis}/teams/${waterkant.teamId}`)).json() as { staf: { stafrolId: string; staflidId: string; rol: string }[] };
      const kimRol = team.staf.find((x) => x.staflidId === ids.kim)!;
      const invoer = {
        rijen: [
          { staflidId: ids.pieter, rol: "coach" },
          { email: "kim.smit@voorbeeld.nl", rol: "assistent" },
          { email: "eva.dekker@voorbeeld.nl", voornaam: "Eva", achternaam: "Dekker", rol: "trainer" },
          { email: "sanne.waterkant@voorbeeld.nl", rol: "coach" },
        ],
        intrekken: [kimRol.stafrolId],
      };
      const c = await cb.post(`${basis}/teams/${waterkant.teamId}/staf/controle`, invoer);
      expect(c.statusCode).toBe(200);
      expect(c.json()).toMatchObject({
        rijen: [
          { status: "bestaand_staflid" },
          { status: "bestaand_staflid", staflidId: ids.kim },
          { status: "nieuwe_uitnodiging", bestaandAccount: false },
          { status: "heeft_rol_al" },
        ],
        samenvatting: { rollen: 2, uitnodigingen: 1, ingetrokken: 1 },
        geenCoach: false,
      });
      expect(await mailsAan(db(), "eva.dekker@voorbeeld.nl")).toEqual([]); // niets zonder bevestiging

      const res = await cb.put(`${basis}/teams/${waterkant.teamId}/staf`, invoer);
      expect(res.statusCode).toBe(200);
      const a = res.json() as { samenvatting: unknown; team: { staf: { rol: string; voornaam: string }[] } };
      expect(a.samenvatting).toEqual({ rollen: 2, uitnodigingen: 1, ingetrokken: 1 });
      expect(a.team.staf.map((x) => `${x.rol} ${x.voornaam}`).sort()).toEqual(["assistent Kim", "coach Pieter", "coach Sanne", "trainer Eva"]);
      expect((await mailsAan(db(), "eva.dekker@voorbeeld.nl")).map((m) => m.soort)).toEqual(["E01"]);
    });

    it("weigert ontbrekende namen en dubbele rijen", async () => {
      const zonderNaam = await cb.post(`${basis}/teams/${waterkant.teamId}/staf/controle`, { rijen: [{ email: "nieuw@voorbeeld.nl", rol: "coach" }] });
      expect(zonderNaam.statusCode).toBe(422);
      const dubbel = await cb.post(`${basis}/teams/${waterkant.teamId}/staf/controle`, {
        rijen: [
          { staflidId: ids.pieter, rol: "trainer" },
          { email: "pieter.bakker@voorbeeld.nl", rol: "trainer" },
        ],
      });
      expect(dubbel.statusCode).toBe(422);
      expect((await tc.post(`${basis}/teams/${waterkant.teamId}/staf/controle`, { rijen: [{ staflidId: ids.pieter, rol: "trainer" }] })).statusCode).toBe(403);
    });

    it("geeft de hint Geen coach en plant mails in een seizoen in voorbereiding", async () => {
      const c = await cb.post(`${basis}/teams/${ids.jo11volgend}/staf/controle`, { rijen: [{ staflidId: ids.kim, rol: "trainer" }] });
      expect(c.json()).toMatchObject({ geenCoach: true, seizoenInVoorbereiding: true });
      const voor = (await mailsAan(db(), "kim.smit@voorbeeld.nl")).length;
      await cb.put(`${basis}/teams/${ids.jo11volgend}/staf`, { rijen: [{ staflidId: ids.kim, rol: "trainer" }] });
      expect(await mailsAan(db(), "kim.smit@voorbeeld.nl")).toHaveLength(voor);
      const gepland = await db().execute(sql`
        select 1 from uitnodiging where staflid_id = ${ids.kim}::uuid and status = 'gepland' and seizoen_id = ${ids.volgend}::uuid`);
      expect(gepland.rows).toHaveLength(1);
    });
  });
});
