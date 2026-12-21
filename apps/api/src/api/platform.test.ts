/**
 * Platformbeheer (P01, P02, P03) met besluiten D7 en B12, tegen een echte PostgreSQL 16. Fictieve clubs
 * v.v. De Waterkant en SV Oostkade; nieuwe club SV De Dijk met eerste clubbeheerder Femke Vos.
 */
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hashSleutel } from "../auth/geheimen.js";
import * as s from "../db/schema/index.js";
import { maakPool } from "../db/verbinding.js";
import { geheugenOpslag } from "../opslag/opslag.js";
import { Browser, mailsAan, maakTestapp } from "../test/auth.js";
import { ingelogdStaflid } from "../test/beheer.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";
import { lopendSeizoen } from "./platform/index.js";

type Clubrij = {
  id: string;
  naam: string;
  status: string;
  abonnement: { versie: string; status: string; einddatum: string | null };
  actieveTeams: number;
  actieveGebruikers: number;
  openUitnodigingen: number;
  clubbeheerders: { accountId: string; naam: string; email: string; status: string }[];
};
type Detail = Clubrij & { objectversie: string; abonnement: Clubrij["abonnement"] & { notitie: string | null }; functies: { code: string; inVersie: boolean; uitzondering: string; aan: boolean }[] };
type Standaard = { id: string; seizoen: string; status: string; regels: number; versie: string; items: { id: string; categorie: string; spelvorm: number; versie: string; maxWissels: number | null; bronUrl: string | null }[] };

const o11 = { categorie: "O11", spelvorm: 8, periodes: 2, minutenPerPeriode: 30, timeOut: true, wisselregel: "doorlopend", veldafmeting: "half", bronUrl: "https://www.knvb.nl/downloads/bestand/14647/infographic-8-tegen-8" };

describe("wisselNaarClub wordt alleen in platformbeheer gebruikt (B12)", () => {
  it("geen ander bestand gebruikt wisselNaarClub", () => {
    const src = join(import.meta.dirname, "..");
    const bestanden: string[] = [];
    const loop = (map: string) => {
      for (const naam of readdirSync(map)) {
        const pad = join(map, naam);
        if (statSync(pad).isDirectory()) loop(pad);
        else if (pad.endsWith(".ts") && !pad.endsWith(".test.ts")) bestanden.push(pad);
      }
    };
    loop(src);
    const gebruikers = bestanden
      .filter((b) => /\bwisselNaarClub\b/.test(readFileSync(b, "utf8")))
      .map((b) => relative(src, b).replaceAll("\\", "/"))
      .filter((b) => b !== "api/platform/index.ts" && b !== "db/verbinding.ts");
    expect(gebruikers).toEqual([]);
  });

  it("rekent het lopende seizoen van 1 juli tot en met 30 juni", () => {
    expect(lopendSeizoen(new Date("2026-12-15T12:00:00Z"))).toEqual({ naam: "2026-2027", startdatum: "2026-07-01", einddatum: "2027-06-30" });
    // 30 juni 23:30 in Amsterdam is nog het oude seizoen, 1 juli 00:30 het nieuwe.
    expect(lopendSeizoen(new Date("2027-06-30T21:30:00Z")).naam).toBe("2026-2027");
    expect(lopendSeizoen(new Date("2027-06-30T22:30:00Z"))).toEqual({ naam: "2027-2028", startdatum: "2027-07-01", einddatum: "2028-06-30" });
    expect(lopendSeizoen(new Date("2027-03-01T12:00:00Z")).naam).toBe("2026-2027");
  });
});

describe.skipIf(!TEST_DATABASE_URL)("Platformbeheer (P01, P02, P03)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let oostkade: Testclub;
  let pb: Browser;
  let cb: Browser;
  const ids: Record<string, string> = {};

  const db = () => tdb.beheerDb;
  const clubs = async (q = "") => (await pb.get(`/v1/platform/clubs${q}`)).json() as { kerncijfers: Record<string, number>; items: Clubrij[]; tellers: { actief: number; gearchiveerd: number } };
  const detail = async (id: string) => (await pb.get(`/v1/platform/clubs/${id}`)).json() as Detail;
  const logregels = async (clubId: string, objecttype: string) =>
    (await db().execute<{ actie: string; kanaal: string; actor_staflid_id: string | null; wijzigingen: { veld: string; oud: unknown; nieuw: unknown }[] }>(sql`
      select actie, kanaal, actor_staflid_id, wijzigingen from logboek where club_id = ${clubId}::uuid and objecttype = ${objecttype} order by tijd, id`)).rows;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    oostkade = await maakTestclub(db(), "SV Oostkade", "Oostkade", "Oostkade");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool, geheugenOpslag());
    await app.ready();
    // De platformbeheerder: actief account met tweestapsverificatie, zonder staflid.
    const [account] = await db()
      .insert(s.account)
      .values({ email: "platform@voorbeeld.nl", voornaam: "Pim", achternaam: "Platform", status: "actief", wachtwoordHash: "x", tweestapGeheim: "x", tweestapActiefSinds: new Date(), isPlatformbeheerder: true })
      .returning();
    const sleutel = `test-${randomUUID()}-${randomUUID()}`;
    await db().execute(sql`
      insert into sessie (account_id, token_hash, fase, verloopt_op) values (${account!.id}, ${hashSleutel(sleutel)}, 'actief', now() + interval '1 day')`);
    pb = new Browser(app);
    pb.cookies.set("sessie", sleutel);
    cb = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" })).browser;
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  it("is alleen voor een platformbeheerder", async () => {
    expect((await cb.get("/v1/platform/clubs")).statusCode).toBe(403);
    expect((await new Browser(app).get("/v1/platform/clubs")).statusCode).toBe(401);
    expect((await pb.get(`/v1/clubs/${waterkant.clubId}/club`)).statusCode).toBe(404);
  });

  describe("P03 KNVB-standaarden", () => {
    it("maakt een concept, wijzigt regels en publiceert", async () => {
      const n = await pb.post("/v1/platform/knvb-standaarden", { seizoen: lopendSeizoen().naam });
      expect(n.statusCode, n.body).toBe(201);
      const std = n.json() as Standaard;
      expect(std).toMatchObject({ status: "concept", items: [] });
      ids.standaard = std.id;
      expect((await pb.post(`/v1/platform/knvb-standaarden/${std.id}/publiceren`)).statusCode).toBe(422);

      const t = await pb.post(`/v1/platform/knvb-standaarden/${std.id}/regels`, o11);
      expect(t.statusCode, t.body).toBe(201);
      expect((await pb.post(`/v1/platform/knvb-standaarden/${std.id}/regels`, o11)).statusCode).toBe(422);
      const zonder = await pb.post(`/v1/platform/knvb-standaarden/${std.id}/regels`, { ...o11, categorie: "O12", wisselregel: "maximaal" });
      expect(zonder.json()).toMatchObject({ velden: [{ veld: "maxWissels" }] });
      const r = (await pb.post(`/v1/platform/knvb-standaarden/${std.id}/regels`, { ...o11, categorie: "O9", spelvorm: 6, minutenPerPeriode: 20, veldafmeting: "kwart", bronUrl: null })).json() as Standaard;
      expect(r.items.map((x) => x.categorie)).toEqual(["O9", "O11"]);
      const o9 = r.items[0]!;
      const w = await pb.patch(`/v1/platform/knvb-standaarden/${std.id}/regels/${o9.id}`, { versie: o9.versie, wisselregel: "maximaal", maxWissels: 3 });
      expect(w.statusCode, w.body).toBe(200);
      expect((w.json() as Standaard).items[0]).toMatchObject({ maxWissels: 3 });
      expect((await pb.patch(`/v1/platform/knvb-standaarden/${std.id}/regels/${o9.id}`, { versie: o9.versie, periodes: 4 })).statusCode).toBe(409);

      const p = await pb.post(`/v1/platform/knvb-standaarden/${std.id}/publiceren`);
      expect(p.json()).toMatchObject({ status: "gepubliceerd", regels: 2 });
      expect((await pb.delete(`/v1/platform/knvb-standaarden/${std.id}/regels/${o9.id}`)).statusCode).toBe(409);
    });

    it("een nieuwe seizoensversie is een kopie van de vorige", async () => {
      const [j] = lopendSeizoen().naam.split("-").map(Number) as [number];
      const n = (await pb.post("/v1/platform/knvb-standaarden", { seizoen: `${j + 1}-${j + 2}` })).json() as Standaard;
      expect(n).toMatchObject({ status: "concept", regels: 2 });
      expect(n.items.find((x) => x.categorie === "O11")!.bronUrl).toBe(o11.bronUrl);
      expect((await pb.post("/v1/platform/knvb-standaarden", { seizoen: `${j + 1}-${j + 2}` })).statusCode).toBe(422);
      expect((await pb.post("/v1/platform/knvb-standaarden", { seizoen: "2030-2032" })).statusCode).toBe(400);
      const lijst = (await pb.get("/v1/platform/knvb-standaarden")).json() as { items: { seizoen: string }[] };
      expect(lijst.items[0]!.seizoen).toBe(`${j + 1}-${j + 2}`);
      expect((await pb.delete(`/v1/platform/knvb-standaarden/${n.id}`)).statusCode).toBe(204);
    });
  });

  describe("P02 Club aanmaken", () => {
    it("maakt de club met het lopende seizoen, de spelvormen van de standaard en de eerste clubbeheerder", async () => {
      const r = await pb.post("/v1/platform/clubs", {
        naam: "SV De Dijk",
        plaats: "Dijkhuizen",
        clubbeheerder: { voornaam: "Femke", achternaam: "Vos", email: "femke.vos@voorbeeld.nl" },
      });
      expect(r.statusCode, r.body).toBe(201);
      const a = r.json() as { club: Clubrij; seizoen: { id: string; naam: string; knvbStandaard: string; spelvormen: number } };
      ids.dijk = a.club.id;
      expect(a.club).toMatchObject({ naam: "SV De Dijk", status: "uitgenodigd", abonnement: { versie: "topklasse", status: "pilot" }, openUitnodigingen: 1 });
      expect(a.club.clubbeheerders).toEqual([expect.objectContaining({ naam: "Femke Vos", status: "niet_geactiveerd" })]);
      expect(a.seizoen).toMatchObject({ naam: lopendSeizoen().naam, knvbStandaard: lopendSeizoen().naam, spelvormen: 2 });
      const z = await db().execute<{ status: string; knvb_standaard_id: string }>(sql`select status, knvb_standaard_id from seizoen where club_id = ${ids.dijk}::uuid`);
      expect(z.rows).toEqual([{ status: "actief", knvb_standaard_id: ids.standaard }]);
      const mails = await mailsAan(db(), "femke.vos@voorbeeld.nl");
      expect(mails).toHaveLength(1);
      expect(mails[0]).toMatchObject({ soort: "E01", onderwerp: "langshetveld.nl nodigt je uit voor SV De Dijk" });
      // Logboek van de nieuwe club: kanaal platformbeheer, zonder staflid.
      const l = await db().execute<{ objecttype: string; kanaal: string; actor_staflid_id: string | null }>(sql`
        select objecttype, kanaal, actor_staflid_id from logboek where club_id = ${ids.dijk}::uuid`);
      expect(l.rows.every((x) => x.kanaal === "platformbeheer" && x.actor_staflid_id === null)).toBe(true);
      expect(l.rows.map((x) => x.objecttype)).toEqual(expect.arrayContaining(["club", "abonnement", "seizoen", "staflid", "uitnodiging"]));
    });

    it("weigert een clubnaam die al bestaat en een proef zonder einddatum", async () => {
      const dubbel = await pb.post("/v1/platform/clubs", { naam: "sv de dijk", plaats: "X", clubbeheerder: { voornaam: "A", achternaam: "B", email: "a.b@voorbeeld.nl" } });
      expect(dubbel.statusCode).toBe(422);
      expect(dubbel.json()).toMatchObject({ velden: [{ veld: "naam", code: "bestaat_al" }] });
      const proef = await pb.post("/v1/platform/clubs", { naam: "VV Polder", plaats: "X", status: "proef", clubbeheerder: { voornaam: "A", achternaam: "B", email: "a.b@voorbeeld.nl" } });
      expect(proef.statusCode).toBe(400);
      expect((await db().execute(sql`select 1 from account where email = 'a.b@voorbeeld.nl'`)).rows).toHaveLength(0);
    });

    it("verstuurt de uitnodiging opnieuw, zolang de clubbeheerder niet heeft geactiveerd", async () => {
      const r = await pb.post(`/v1/platform/clubs/${ids.dijk}/uitnodiging-opnieuw`);
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toEqual({ verstuurd: 1 });
      expect(await mailsAan(db(), "femke.vos@voorbeeld.nl")).toHaveLength(2);
      expect((await db().execute(sql`select 1 from uitnodiging where club_id = ${ids.dijk}::uuid`)).rows).toHaveLength(1);
      await db().execute(sql`update account set status = 'actief', wachtwoord_hash = 'x' where email = 'femke.vos@voorbeeld.nl'`);
      expect((await pb.post(`/v1/platform/clubs/${ids.dijk}/uitnodiging-opnieuw`)).statusCode).toBe(409);
      expect((await detail(ids.dijk!)).status).toBe("actief");
    });
  });

  describe("P01 Clubs", () => {
    it("toont kerncijfers en clubs met alleen aantallen", async () => {
      await db().insert(s.speler).values({ clubId: waterkant.clubId, voornaam: "Geheim", achternaam: "Speler", geboortejaar: 2015 });
      const l = await clubs();
      expect(l.tellers).toEqual({ actief: 3, gearchiveerd: 0 });
      expect(l.items.map((c) => c.naam)).toEqual(["SV De Dijk", "SV Oostkade", "v.v. De Waterkant"]);
      const w = l.items.find((c) => c.id === waterkant.clubId)!;
      // De Waterkant heeft een clubbeheerder met een actief account.
      expect(w).toMatchObject({ actieveTeams: 1, status: "actief" });
      expect(l.kerncijfers.clubs).toBe(3);
      // Geen spelersgegevens, ook niet ergens in het antwoord.
      expect(JSON.stringify(l)).not.toContain("Geheim");
    });

    it("de platformrol kan geen clubgegevens lezen (D7)", async () => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        await client.query("set local role langshetveld_platform");
        await expect(client.query("select * from speler")).rejects.toThrow(/permission denied/);
      } finally {
        await client.query("rollback");
        client.release();
      }
    });

    it("wijzigt abonnement en uitzonderingen met reden; dat komt in het logboek van de club", async () => {
      const d = await detail(oostkade.clubId);
      expect(d.functies.find((f) => f.code === "analyse")).toMatchObject({ uitzondering: "aan", aan: true });
      const zonderReden = await pb.patch(`/v1/platform/clubs/${oostkade.clubId}/abonnement`, { objectversie: d.objectversie, versie: "aftrap" });
      expect(zonderReden.statusCode).toBe(400);
      const r = await pb.patch(`/v1/platform/clubs/${oostkade.clubId}/abonnement`, {
        objectversie: d.objectversie,
        versie: "selectie",
        status: "proef",
        einddatum: "2027-03-31",
        notitie: "Afspraak met de voorzitter",
        uitzonderingen: [{ functieCode: "analyse", stand: "volgens_versie" }],
        reden: "Overstap naar proefperiode Selectie",
      });
      expect(r.statusCode, r.body).toBe(200);
      const n = r.json() as Detail;
      expect(n.abonnement).toMatchObject({ versie: "selectie", status: "proef", einddatum: "2027-03-31", notitie: "Afspraak met de voorzitter" });
      expect(n.functies.find((f) => f.code === "analyse")!.uitzondering).toBe("volgens_versie");
      const l = await logregels(oostkade.clubId, "abonnement");
      const regel = l.at(-1)!;
      expect(regel).toMatchObject({ actie: "gewijzigd", kanaal: "platformbeheer", actor_staflid_id: null });
      expect(regel.wijzigingen).toContainEqual({ veld: "reden", oud: null, nieuw: "Overstap naar proefperiode Selectie" });
      expect(regel.wijzigingen).toContainEqual({ veld: "versie", oud: "topklasse", nieuw: "selectie" });
      expect(JSON.stringify(regel.wijzigingen)).not.toContain("voorzitter");
      // De club ziet de nieuwe versie direct.
      expect((await pb.patch(`/v1/platform/clubs/${oostkade.clubId}/abonnement`, { objectversie: d.objectversie, versie: "aftrap", reden: "x" })).statusCode).toBe(409);
      const zonderEind = await pb.patch(`/v1/platform/clubs/${oostkade.clubId}/abonnement`, { objectversie: n.objectversie, einddatum: null, reden: "x" });
      expect(zonderEind.json()).toMatchObject({ velden: [{ veld: "einddatum" }] });
    });

    it("toont platformbeheer in het logboek van de club als Platformbeheer", async () => {
      const d = (await pb.get(`/v1/platform/clubs/${waterkant.clubId}`)).json() as Detail;
      const r = await pb.patch(`/v1/platform/clubs/${waterkant.clubId}/abonnement`, { objectversie: d.objectversie, versie: "selectie", reden: "Overstap naar Selectie" });
      expect(r.statusCode, r.body).toBe(200);
      const lb = await cb.get(`/v1/clubs/${waterkant.clubId}/logboek?kanaal=platformbeheer`);
      expect(lb.statusCode, lb.body).toBe(200);
      const items = (lb.json() as { items: { wie: { naam: string; staflidId: string | null }; objecttype: string }[] }).items;
      expect(items.length).toBeGreaterThan(0);
      expect(items.every((i) => i.wie.naam === "Platformbeheer" && i.wie.staflidId === null)).toBe(true);
    });

    it("archiveert en heractiveert een club; zolang hij is gearchiveerd kan de club er niet in", async () => {
      expect((await pb.post(`/v1/platform/clubs/${waterkant.clubId}/archiveren`, {})).statusCode).toBe(400);
      const a = await pb.post(`/v1/platform/clubs/${waterkant.clubId}/archiveren`, { reden: "Club gestopt" });
      expect(a.statusCode, a.body).toBe(200);
      expect(a.json()).toMatchObject({ status: "gearchiveerd" });
      expect((await cb.get(`/v1/clubs/${waterkant.clubId}/club`)).statusCode).toBe(404);
      expect((await clubs("?status=gearchiveerd")).items.map((c) => c.id)).toEqual([waterkant.clubId]);
      expect((await pb.post(`/v1/platform/clubs/${waterkant.clubId}/archiveren`, { reden: "nog eens" })).statusCode).toBe(409);
      expect((await pb.post(`/v1/platform/clubs/${waterkant.clubId}/uitnodiging-opnieuw`)).statusCode).toBe(409);
      expect((await pb.post(`/v1/platform/clubs/${waterkant.clubId}/heractiveren`, { reden: "Toch door" })).statusCode).toBe(200);
      expect((await cb.get(`/v1/clubs/${waterkant.clubId}/club`)).statusCode).toBe(200);
      expect((await logregels(waterkant.clubId, "club")).map((x) => x.actie)).toEqual(["gearchiveerd", "hersteld"]);
      expect((await pb.get(`/v1/platform/clubs/${randomUUID()}`)).statusCode).toBe(404);
    });
  });

  // Aan het eind: deze test maakt een club extra, en de tests hierboven tellen clubs.
  describe("P01 E-mailadres van een clubbeheerder (B13)", () => {
    it("wijzigt het adres van een clubbeheerder die nog niet is geactiveerd: nieuwe link, oude vervalt", async () => {
      const r = await pb.post("/v1/platform/clubs", {
        naam: "VV Polderzicht",
        plaats: "Polderdam",
        clubbeheerder: { voornaam: "Piet", achternaam: "Typo", email: "piet.typo@voorbeeld.nl" },
      });
      const club = (r.json() as { club: Clubrij }).club;
      const oudAccount = club.clubbeheerders[0]!.accountId;
      const oudeMail = (await mailsAan(db(), "piet.typo@voorbeeld.nl"))[0]!;
      const oudeSleutel = oudeMail.tekst.match(/uitnodiging\/([A-Za-z0-9_-]+)/)![1]!;
      const pad = `/v1/platform/clubs/${club.id}/clubbeheerders/${oudAccount}/email`;

      expect((await pb.post(pad, { email: "piet.goed@voorbeeld.nl" })).statusCode).toBe(400);
      const w = await pb.post(pad, { email: "Piet.Goed@voorbeeld.nl", reden: "Typfout in het adres" });
      expect(w.statusCode, w.body).toBe(200);
      expect(w.json()).toEqual({ verstuurd: "uitnodiging" });
      expect(await mailsAan(db(), "piet.goed@voorbeeld.nl")).toEqual([expect.objectContaining({ soort: "E01" })]);
      // Het oude account is weg en de oude link werkt niet meer.
      expect((await db().execute(sql`select 1 from account where id = ${oudAccount}::uuid`)).rows).toHaveLength(0);
      expect((await db().execute(sql`select 1 from uitnodiging where token_hash = ${hashSleutel(oudeSleutel)}`)).rows).toHaveLength(0);
      const u = await db().execute<{ email: string; status: string }>(sql`select email, status from uitnodiging where club_id = ${club.id}::uuid`);
      expect(u.rows).toEqual([{ email: "piet.goed@voorbeeld.nl", status: "verstuurd" }]);
      const na = await detail(club.id);
      expect(na.clubbeheerders).toEqual([expect.objectContaining({ naam: "Piet Typo", email: "piet.goed@voorbeeld.nl", status: "niet_geactiveerd" })]);
      const log = (await logregels(club.id, "staflid")).at(-1)!;
      expect(log).toMatchObject({ actie: "gewijzigd", kanaal: "platformbeheer", actor_staflid_id: null });
      expect(log.wijzigingen).toEqual([
        { veld: "email", oud: "piet.typo@voorbeeld.nl", nieuw: "piet.goed@voorbeeld.nl" },
        { veld: "reden", oud: null, nieuw: "Typfout in het adres" },
      ]);

      const nieuwAccount = na.clubbeheerders[0]!.accountId;
      const pad2 = `/v1/platform/clubs/${club.id}/clubbeheerders/${nieuwAccount}/email`;
      expect((await pb.post(pad2, { email: "piet.goed@voorbeeld.nl", reden: "x" })).json()).toMatchObject({ velden: [{ veld: "email" }] });
      expect((await pb.post(`/v1/platform/clubs/${club.id}/clubbeheerders/${randomUUID()}/email`, { email: "a@voorbeeld.nl", reden: "x" })).statusCode).toBe(404);

      // Een adres met een actief account (staf bij een andere club): geen activatie, wel E02; de link vervalt.
      const actief = await db().execute<{ email: string }>(sql`
        select a.email from staflid s join account a on a.id = s.account_id where s.club_id = ${waterkant.clubId}::uuid and a.status = 'actief' limit 1`);
      const bestaand = actief.rows[0]!.email;
      const m = await pb.post(pad2, { email: bestaand, reden: "Andere beheerder" });
      expect(m.statusCode, m.body).toBe(200);
      expect(m.json()).toEqual({ verstuurd: "melding" });
      expect((await mailsAan(db(), bestaand)).at(-1)).toMatchObject({ soort: "E02" });
      const u2 = await db().execute<{ status: string }>(sql`select status from uitnodiging where club_id = ${club.id}::uuid and soort = 'activatie'`);
      expect(u2.rows).toEqual([{ status: "ingetrokken" }]);
      const actiefNu = (await detail(club.id)).clubbeheerders[0]!;
      expect(actiefNu.status).toBe("actief");
      // Een geactiveerd account wijzigt zijn adres zelf.
      const geweigerd = await pb.post(`/v1/platform/clubs/${club.id}/clubbeheerders/${actiefNu.accountId}/email`, { email: "c@voorbeeld.nl", reden: "x" });
      expect(geweigerd.statusCode).toBe(409);
      expect(geweigerd.json()).toMatchObject({ fout: "account_al_actief" });
    });
  });
});
