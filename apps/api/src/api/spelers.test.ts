/**
 * Spelers (S14, S15, S16, S24), beschikbaarheid (D4), vertrekken en exporteren, tegen een echte
 * PostgreSQL 16. Fictieve club v.v. De Waterkant: JO11-2 met Daan van der Berg (2016, rugnummer 7).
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

type Rij = { id: string; voornaam: string; signalen: string[]; teams: { naam: string; type: string }[]; leeftijdscategorie: string; versie: string };
type Detail = Rij & {
  status: string;
  contacten: { label: string; items: { naam: string }[] };
  beschikbaarheid: { soort: string; van: string; tot: string | null }[];
  onbeschikbaar: { soort: string } | null;
  historie: { actie: string }[] | null;
  teamhistorie: { naam: string; eindeReden: string | null }[];
  bewaartermijnTot: string | null;
};

const vandaag = () => new Date().toISOString().slice(0, 10);
const plus = (dagen: number) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + dagen);
  return d.toISOString().slice(0, 10);
};

describe.skipIf(!TEST_DATABASE_URL)("Spelers (S14, S15, S16, S24)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let cb: Browser;
  let tc: Browser;
  let basis: string;
  const ids: Record<string, string> = {};

  const db = () => tdb.beheerDb;
  const detail = async (id: string, b = cb) => (await b.get(`${basis}/spelers/${id}`)).json() as Detail;
  const lijst = async (tabblad = "actief", b = cb) => (await b.get(`${basis}/spelers?tabblad=${tabblad}`)).json() as { items: Rij[]; tellers: Record<string, number> };

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    await maakTestclub(db(), "SV Oostkade", "Oostkade", "Oostkade");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    cb = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" })).browser;
    tc = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "technisch_coordinator", lichtingIds: [waterkant.lichtingId] })).browser;
    const c = waterkant.clubId;
    const z = waterkant.seizoenId;
    const [heren] = await db().insert(s.team).values({ clubId: c, seizoenId: z, categorie: "heren", volgnummer: 1, ...spelvorm11 }).returning();
    ids.heren = heren!.id;
    const [lieke] = await db().insert(s.speler).values({ clubId: c, voornaam: "Lieke", achternaam: "Jansen", geboortejaar: 2015, geslacht: "meisje_vrouw" }).returning();
    ids.lieke = lieke!.id;
    // Een jeugdspeler in Heren 1: past niet in de leeftijdsklasse.
    const [ruben] = await db().insert(s.speler).values({ clubId: c, voornaam: "Ruben", achternaam: "Smit", geboortejaar: 2010, geslacht: "jongen_man" }).returning();
    ids.ruben = ruben!.id;
    await db().insert(s.teamlidmaatschap).values({ clubId: c, teamId: heren!.id, seizoenId: z, spelerId: ruben!.id });
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  describe("overzicht (S14)", () => {
    it("toont spelers met teams, leeftijdscategorie, beschikbaarheid en signalen", async () => {
      const r = await cb.get(`${basis}/spelers`);
      expect(r.statusCode, r.body).toBe(200);
      const { items, tellers } = r.json() as { items: Rij[]; tellers: Record<string, number> };
      expect(items.map((x) => x.voornaam)).toEqual(["Daan", "Lieke", "Ruben"]);
      const daan = items[0]! as Rij & { onbeschikbaar: { soort: string } | null };
      expect(daan).toMatchObject({ leeftijdscategorie: "O11", teams: [{ naam: "JO11-2", type: "vast", rugnummer: 7 }], signalen: [] });
      expect(daan.onbeschikbaar).toMatchObject({ soort: "geblesseerd" });
      expect(items[1]).toMatchObject({ leeftijdscategorie: "O12", signalen: ["geen_team"] });
      expect(items[2]).toMatchObject({ signalen: ["past_niet"] });
      expect(tellers).toEqual({ actief: 3, zonderTeam: 1, vertrokken: 0 });
      expect((await lijst("zonder_team")).items.map((x) => x.voornaam)).toEqual(["Lieke"]);
    });

    it("een technisch coördinator ziet alleen spelers binnen zijn bereik (B8)", async () => {
      const { items, tellers } = await lijst("actief", tc);
      expect(items.map((x) => x.voornaam)).toEqual(["Daan"]);
      expect(tellers).toEqual({ actief: 1, zonderTeam: 0, vertrokken: 0 });
      expect((await tc.get(`${basis}/spelers/${ids.lieke}`)).statusCode).toBe(404);
    });
  });

  describe("toevoegen en bewerken (S16, S24)", () => {
    it("voegt een speler toe met contactpersoon en team; een tweede met dezelfde naam vraagt bevestiging", async () => {
      const nieuw = {
        voornaam: "Noor",
        achternaam: "de Wit",
        geboortejaar: 2016,
        geslacht: "meisje_vrouw",
        voorkeursposities: ["keeper"],
        contacten: [{ naam: "Ouder van Noor", relatie: "Moeder", email: "ouder@voorbeeld.nl" }],
        team: { teamId: waterkant.teamId, rugnummer: 1 },
      };
      const r = await tc.post(`${basis}/spelers`, nieuw);
      expect(r.statusCode, r.body).toBe(201);
      const d = r.json() as Detail;
      ids.noor = d.id;
      expect(d).toMatchObject({ contacten: { label: "contactpersonen", items: [{ naam: "Ouder van Noor" }] }, teams: [{ naam: "JO11-2", type: "vast" }] });
      // De coördinator ziet geen historie uit het logboek (S15).
      expect(d.historie).toBeNull();

      const dubbel = await cb.post(`${basis}/spelers`, { voornaam: " noor", achternaam: "De Wit", geboortejaar: 2016 });
      expect(dubbel.statusCode).toBe(409);
      expect(dubbel.json()).toMatchObject({ fout: "mogelijk_dubbel", melding: "Er is al een speler Noor de Wit uit 2016", spelers: [{ id: d.id }] });
      const toch = await cb.post(`${basis}/spelers`, { voornaam: "Noor", achternaam: "de Wit", geboortejaar: 2016, dubbelBevestigd: true });
      expect(toch.statusCode).toBe(201);
      ids.noor2 = toch.json().id;
      expect((await detail(ids.noor2!)).signalen).toEqual(["geen_team", "mogelijk_dubbel"]);
    });

    it("een coördinator voegt geen speler buiten zijn lichtingen toe; foto-toestemming kan alleen als de club foto's toestaat", async () => {
      const buiten = await tc.post(`${basis}/spelers`, { voornaam: "Mila", achternaam: "Bakker", geboortejaar: 2014 });
      expect(buiten.statusCode).toBe(422);
      expect(buiten.json()).toMatchObject({ fout: "buiten_bereik", velden: [{ veld: "geboortejaar", code: "buiten_bereik" }] });
      const aantal = await db().execute<{ n: number }>(sql`select count(*)::int as n from speler where voornaam = 'Mila'`);
      expect(aantal.rows[0]!.n).toBe(0);
      const foto = await cb.post(`${basis}/spelers`, { voornaam: "Mila", achternaam: "Bakker", geboortejaar: 2014, fotoToestemming: true });
      expect(foto.json().velden[0]).toMatchObject({ veld: "fotoToestemming" });
      const team = await cb.post(`${basis}/spelers`, { voornaam: "Mila", achternaam: "Bakker", geboortejaar: 2014, team: { teamId: waterkant.teamId, rugnummer: 7 } });
      expect(team.json().velden[0]).toMatchObject({ veld: "team.rugnummer", code: "bestaat_al" });
    });

    it("controleert dubbele spelers per rij", async () => {
      const r = await cb.post(`${basis}/spelers/dubbel`, {
        rijen: [
          { voornaam: "Lieke", achternaam: "Jansen", geboortejaar: 2015 },
          { voornaam: "Lieke", achternaam: "Jansen", geboortejaar: 2014 },
        ],
      });
      expect(r.json()).toEqual({ rijen: [{ index: 0, spelers: [{ id: ids.lieke, naam: "Lieke Jansen", geboortejaar: 2015, status: "actief" }] }] });
    });

    it("voegt meerdere spelers toe; rijen met fouten blijven staan", async () => {
      await db().update(s.speler).set({ knvbRelatienummer: "ABC1234" }).where(sql`id = ${ids.lieke}`);
      const r = await tc.post(`${basis}/spelers/meerdere`, {
        teamId: waterkant.teamId,
        rijen: [
          { voornaam: "Sem", achternaam: "Visser", geboortejaar: 2016 },
          { voornaam: "Fenna", geboortejaar: 2016 },
          { voornaam: "Julia", achternaam: "Mulder", geboortejaar: 2016, knvbRelatienummer: "ABC1234" },
          { voornaam: "Ties", achternaam: "Bos", geboortejaar: 2016, geslacht: "jongen_man" },
        ],
      });
      expect(r.statusCode, r.body).toBe(200);
      const body = r.json() as { opgeslagen: { index: number }[]; fouten: { index: number; velden: { veld: string; code: string }[] }[] };
      expect(body.opgeslagen.map((x) => x.index)).toEqual([0, 3]);
      expect(body.fouten).toEqual([
        { index: 1, velden: [expect.objectContaining({ veld: "achternaam", code: "verplicht" })] },
        { index: 2, velden: [expect.objectContaining({ veld: "knvbRelatienummer", code: "bestaat_al" })] },
      ]);
      const team = (await cb.get(`${basis}/teams/${waterkant.teamId}`)).json() as { selectie: { vast: { spelerId: string }[] } };
      expect(team.selectie.vast).toHaveLength(4);
    });

    it("wijzigt gegevens en contacten; contactgegevens komen niet in het logboek", async () => {
      const d = await detail(ids.noor!);
      const r = await tc.patch(`${basis}/spelers/${d.id}`, {
        versie: d.versie,
        voorkeursvoet: "links",
        contacten: [
          { naam: "Ouder van Noor", relatie: "Moeder", email: "ouder@voorbeeld.nl" },
          { naam: "Tweede ouder", telefoon: "0612345678" },
        ],
      });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json().contacten.items).toHaveLength(2);
      const oud = await tc.patch(`${basis}/spelers/${d.id}`, { versie: d.versie, voorkeursvoet: "rechts" });
      expect(oud.statusCode).toBe(409);
      const regels = await db().execute<{ wijzigingen: unknown }>(sql`
        select wijzigingen from logboek where speler_id = ${d.id} and objecttype = 'speler' and actie = 'gewijzigd'`);
      expect(JSON.stringify(regels.rows)).not.toContain("0612345678");
      expect(regels.rows[0]!.wijzigingen).toEqual([
        { veld: "voorkeursvoet", oud: null, nieuw: "links" },
        { veld: "contacten", oud: 1, nieuw: 2 },
      ]);
      const cbDetail = await detail(d.id);
      expect(cbDetail.historie!.map((h) => h.actie)).toContain("gewijzigd");
    });
  });

  describe("beschikbaarheid (D4)", () => {
    it("zet, splitst en wist perioden zonder overlap", async () => {
      const id = ids.noor!;
      expect((await tc.post(`${basis}/spelers/${id}/beschikbaarheid`, { soort: "geblesseerd", van: vandaag() })).statusCode).toBe(200);
      const r = await tc.post(`${basis}/spelers/${id}/beschikbaarheid`, { soort: "geschorst", van: plus(10), tot: plus(12) });
      expect(r.statusCode, r.body).toBe(200);
      expect((r.json() as Detail).beschikbaarheid).toEqual([
        expect.objectContaining({ soort: "geblesseerd", van: vandaag(), tot: plus(9) }),
        expect.objectContaining({ soort: "geschorst", van: plus(10), tot: plus(12) }),
        expect.objectContaining({ soort: "geblesseerd", van: plus(13), tot: null }),
      ]);
      const weg = await tc.post(`${basis}/spelers/${id}/beschikbaarheid`, { soort: "beschikbaar", van: vandaag() });
      expect((weg.json() as Detail).beschikbaarheid).toEqual([]);
      expect((weg.json() as Detail).onbeschikbaar).toBeNull();
      const fout = await tc.post(`${basis}/spelers/${id}/beschikbaarheid`, { soort: "afwezig", van: plus(3), tot: plus(1) });
      expect(fout.statusCode).toBe(400);
      const meer = await tc.post(`${basis}/spelers/beschikbaarheid`, { spelerIds: [id, waterkant.spelerId], soort: "afwezig", van: vandaag(), tot: plus(2) });
      expect(meer.json()).toEqual({ aantal: 2 });
    });
  });

  describe("naar ander team, vertrekken en terugzetten (S15)", () => {
    it("verplaatst naar een ander team", async () => {
      const r = await cb.post(`${basis}/spelers/${ids.noor2}/team`, { teamId: ids.heren, type: "invaller" });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json().teams).toEqual([expect.objectContaining({ naam: "Heren 1", type: "invaller" })]);
    });

    it("zet op vertrokken: lidmaatschappen vervallen, de bewaartermijn start; terugzetten geeft Zonder team", async () => {
      const g = await cb.get(`${basis}/spelers/${ids.noor}/vertrekken?vertrekdatum=2026-12-31`);
      expect(g.json()).toEqual({ teams: [expect.objectContaining({ naam: "JO11-2", type: "vast" })], bewaartermijnTot: "2028-12-31" });
      const d = await detail(ids.noor!);
      expect((await tc.post(`${basis}/spelers/${d.id}/vertrekken`, { versie: d.versie, vertrekdatum: "2026-12-31" })).statusCode).toBe(403);
      const r = await cb.post(`${basis}/spelers/${d.id}/vertrekken`, { versie: d.versie, vertrekdatum: "2026-12-31" });
      expect(r.statusCode, r.body).toBe(200);
      const v = r.json() as Detail;
      expect(v).toMatchObject({ status: "vertrokken", teams: [], bewaartermijnTot: "2028-12-31" });
      expect(v.teamhistorie[0]).toMatchObject({ naam: "JO11-2", eindeReden: "vertrokken" });
      expect((await lijst("vertrokken")).items.map((x) => x.id)).toEqual([d.id]);

      const t = await cb.post(`${basis}/spelers/${d.id}/terugzetten`, { versie: v.versie });
      expect(t.statusCode, t.body).toBe(200);
      expect(t.json()).toMatchObject({ status: "actief", teams: [], signalen: expect.arrayContaining(["geen_team"]) });
    });
  });

  describe("exporteren (S14)", () => {
    it("geeft een CSV met de kolommen van de lijst, zonder contactgegevens, en logt de export", async () => {
      const r = await tc.post(`${basis}/spelers/export`, { spelerIds: [waterkant.spelerId, ids.noor] });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.headers["content-type"]).toContain("text/csv");
      const regels = r.body.replace(/^﻿/, "").trim().split("\r\n");
      expect(regels[0]).toBe("Achternaam;Tussenvoegsel;Voornaam;Geboortejaar;Leeftijdscategorie;Team(s);Rugnummer;Posities;Voorkeursvoet;Beschikbaarheid;KNVB-relatienummer");
      expect(regels).toHaveLength(3);
      expect(r.body).not.toContain("ouder@voorbeeld.nl");
      const log = await db().execute<{ n: number }>(sql`select count(*)::int as n from logboek where actie = 'geexporteerd'`);
      expect(log.rows[0]!.n).toBe(2);
      // Buiten het bereik: geen export.
      expect((await tc.post(`${basis}/spelers/export`, { spelerIds: [ids.lieke] })).statusCode).toBe(422);
    });
  });
});
