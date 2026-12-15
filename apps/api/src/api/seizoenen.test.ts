/**
 * Seizoenen (S09) en Nieuw seizoen voorbereiden (S10, flow 6.4), tegen een echte PostgreSQL 16.
 * Gegevens van de fictieve club v.v. De Waterkant, aangevuld met teams en spelers voor de wizard.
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

const spelvorm11 = { spelvorm: 11, periodes: 2, minutenPerPeriode: 45, timeOut: false, wisselregel: "doorlopend", veldafmeting: "heel" } as const;

type Conceptteam = { sleutel: string; bronTeamId: string | null; naam: string; keuze: string; letOp: string[] };

describe.skipIf(!TEST_DATABASE_URL)("Seizoenen (S09) en Nieuw seizoen (S10)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let oostkade: Testclub;
  let cb: Browser;
  let tc: Browser;
  let tcStaflidId: string;
  let cbOostkade: Browser;
  let basis: string;
  const ids: Record<string, string> = {};

  const db = () => tdb.beheerDb;
  const een = async <T>(q: ReturnType<typeof sql>) => (await db().execute<T & Record<string, unknown>>(q)).rows[0] as T;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    oostkade = await maakTestclub(db(), "SV Oostkade", "Oostkade", "Oostkade");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    cb = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" })).browser;
    const t = await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "technisch_coordinator", lichtingIds: [waterkant.lichtingId] });
    tc = t.browser;
    tcStaflidId = t.staflidId;
    cbOostkade = (await ingelogdStaflid(app, db(), oostkade.clubId, { clubrol: "clubbeheerder" })).browser;

    // Extra teams in 2026-2027: MO13-1 (behouden), JO19-1 (niet mee), Heren 1 (behouden).
    const c = waterkant.clubId;
    const z = waterkant.seizoenId;
    await db().insert(s.spelvorm).values([
      { clubId: c, seizoenId: z, categorie: "O12", ...spelvorm11, spelvorm: 8, minutenPerPeriode: 30, veldafmeting: "half" },
      { clubId: c, seizoenId: z, categorie: "O13", ...spelvorm11 },
      { clubId: c, seizoenId: z, categorie: "heren", ...spelvorm11 },
    ]);
    const [mo13] = await db().insert(s.team).values({ clubId: c, seizoenId: z, categorie: "MO", leeftijdsklasse: 13, volgnummer: 1, ...spelvorm11, niveau: "2e klasse" }).returning();
    const [jo19] = await db().insert(s.team).values({ clubId: c, seizoenId: z, categorie: "JO", leeftijdsklasse: 19, volgnummer: 1, ...spelvorm11 }).returning();
    const [heren] = await db().insert(s.team).values({ clubId: c, seizoenId: z, categorie: "heren", volgnummer: 1, ...spelvorm11 }).returning();
    ids.mo13 = mo13!.id;
    ids.jo19 = jo19!.id;
    ids.heren = heren!.id;
    const speler = async (voornaam: string, geboortejaar: number, teamId?: string, status = "actief") => {
      const [sp] = await db().insert(s.speler).values({ clubId: c, voornaam, achternaam: "Waterkant", geboortejaar, status, vertrekdatum: status === "vertrokken" ? "2026-11-01" : null }).returning();
      if (teamId) await db().insert(s.teamlidmaatschap).values({ clubId: c, teamId, seizoenId: z, spelerId: sp!.id });
      return sp!.id;
    };
    ids.lotte = await speler("Lotte", 2014, mo13!.id); // O14 in 2027-2028: te oud voor MO13
    ids.emma = await speler("Emma", 2015, mo13!.id); // O13: past
    ids.sem = await speler("Sem", 2008, jo19!.id); // team gaat niet mee
    ids.tim = await speler("Tim", 1995, heren!.id);
    ids.noor = await speler("Noor", 2016); // zonder team
    ids.weg = await speler("Bram", 2016, undefined, "vertrokken");
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  const teamVan = (antwoord: { teams: Conceptteam[] }, bronTeamId: string) => antwoord.teams.find((t) => t.bronTeamId === bronTeamId)!;

  describe("de wizard (S10)", () => {
    it("start met voorstellen: seizoen, teams, spelers en staf", async () => {
      // De testclub heeft al een concept; eerst stoppen.
      expect((await cb.delete(`${basis}/seizoenen/concept`)).statusCode).toBe(204);
      expect((await cb.get(`${basis}/seizoenen/concept`)).statusCode).toBe(404);
      const r = await cb.post(`${basis}/seizoenen/concept`);
      expect(r.statusCode, r.body).toBe(201);
      const c = r.json();
      expect(c.seizoen).toEqual({ naam: "2027-2028", startdatum: "2027-07-01", einddatum: "2028-06-30", spelvormen: "overnemen" });
      expect(teamVan(c, waterkant.teamId)).toMatchObject({ naam: "JO12-2", keuze: "doorschuiven", letOp: [] });
      expect(teamVan(c, ids.mo13!)).toMatchObject({ naam: "MO13-1", keuze: "behouden" });
      expect(teamVan(c, ids.jo19!)).toMatchObject({ naam: "JO19-1", keuze: "niet_meenemen" });
      expect(teamVan(c, ids.heren!)).toMatchObject({ naam: "Heren 1", keuze: "behouden" });

      const perTeam = (id: string) => c.spelers.perTeam.find((p: { team: string }) => p.team === id)?.spelers.map((x: { spelerId: string }) => x.spelerId);
      expect(perTeam(waterkant.teamId)).toEqual([waterkant.spelerId]);
      expect(perTeam(ids.mo13!)).toEqual([ids.emma]);
      const reden = Object.fromEntries(c.spelers.nogInTeDelen.map((x: { spelerId: string; reden: string }) => [x.spelerId, x.reden]));
      expect(reden).toEqual({ [ids.lotte!]: "te_oud", [ids.sem!]: "team_niet_mee", [ids.noor!]: "zonder_team" });

      const staf = c.staf.find((x: { team: string }) => x.team === waterkant.teamId);
      expect(staf).toMatchObject({ zonderCoach: true, rollen: [{ staflidId: waterkant.staflidId, rol: "coach", huidig: true, blijft: false }] });
      expect(c.samenvatting).toMatchObject({
        teams: { doorgeschoven: 1, behouden: 2, nieuw: 0, nietMeegenomen: 1 },
        spelers: { meegenomen: 3, nogInTeDelen: 3 },
        teamsZonderCoach: 3,
      });
      expect((await cb.post(`${basis}/seizoenen/concept`)).json().fout).toBe("concept_bestaat");
    });

    it("bewaart keuzes per stap; een naamconflict blokkeert aanmaken", async () => {
      let c = (await cb.get(`${basis}/seizoenen/concept`)).json();
      const nieuw = randomUUID();
      const r = await cb.patch(`${basis}/seizoenen/concept`, {
        versie: c.versie,
        stap: 2,
        nieuweTeams: [{ sleutel: nieuw, categorie: "JO", leeftijdsklasse: 12, volgnummer: 2 }],
      });
      expect(r.statusCode, r.body).toBe(200);
      c = r.json();
      expect(c.stap).toBe(2);
      expect(c.teams.filter((t: Conceptteam) => t.naam === "JO12-2").map((t: Conceptteam) => t.letOp)).toEqual([["naamconflict"], ["naamconflict"]]);
      const geblokkeerd = await cb.post(`${basis}/seizoenen/concept/aanmaken`);
      expect(geblokkeerd.statusCode).toBe(422);
      expect(geblokkeerd.json()).toMatchObject({ fout: "naamconflict", teams: ["JO12-2", "JO12-2"] });

      // Een oude versie geeft 409; O19 doorschuiven kan niet.
      expect((await cb.patch(`${basis}/seizoenen/concept`, { versie: "1", stap: 3 })).json().fout).toBe("gewijzigd_door_ander");
      const o19 = await cb.patch(`${basis}/seizoenen/concept`, { versie: c.versie, teams: [{ teamId: ids.jo19, keuze: "doorschuiven" }] });
      expect(o19.statusCode).toBe(422);
      expect(o19.json().velden[0]).toMatchObject({ veld: "teams", melding: "Een O19-team kan niet worden doorgeschoven" });

      // Opgelost met volgnummer 3 voor het nieuwe team; Lotte gaat toch mee naar MO13-1, Noor naar het nieuwe team.
      c = (
        await cb.patch(`${basis}/seizoenen/concept`, {
          versie: c.versie,
          stap: 4,
          nieuweTeams: [{ sleutel: nieuw, categorie: "JO", leeftijdsklasse: 12, volgnummer: 3 }],
          plaatsingen: [
            { spelerId: ids.lotte, team: ids.mo13 },
            { spelerId: ids.noor, team: nieuw },
          ],
          staf: [
            { team: waterkant.teamId, staflidId: waterkant.staflidId, rol: "coach" },
            { team: nieuw, staflidId: tcStaflidId, rol: "trainer" },
          ],
        })
      ).json();
      expect(c.samenvatting).toMatchObject({ naamconflicten: 0, spelers: { meegenomen: 5, nogInTeDelen: 1 }, staf: { rollen: 2, stafleden: 2 }, teamsZonderCoach: 3 });
      ids.nieuweSleutel = nieuw;

      const ongeldig = await cb.patch(`${basis}/seizoenen/concept`, { versie: c.versie, plaatsingen: [{ spelerId: ids.weg, team: null }] });
      expect(ongeldig.json().velden[0]).toMatchObject({ veld: "plaatsingen", code: "onbekend" });
      const overlap = await cb.patch(`${basis}/seizoenen/concept`, {
        versie: c.versie,
        seizoen: { naam: "2027-2028", startdatum: "2027-06-01", einddatum: "2028-06-30", spelvormen: "overnemen" },
      });
      expect(overlap.json().velden[0]).toMatchObject({ veld: "startdatum", code: "overlap" });
    });

    it("maakt het seizoen aan zonder het actieve seizoen te veranderen", async () => {
      const voor = await een<{ teams: number; leden: number }>(sql`
        select (select count(*)::int from team where seizoen_id = ${waterkant.seizoenId}) as teams,
          (select count(*)::int from teamlidmaatschap where seizoen_id = ${waterkant.seizoenId} and beeindigd_op is null) as leden`);
      const r = await cb.post(`${basis}/seizoenen/concept/aanmaken`);
      expect(r.statusCode, r.body).toBe(201);
      expect(r.json()).toMatchObject({ naam: "2027-2028", status: "in_voorbereiding", aantallen: { teams: 4, spelers: 5, staf: 2 } });
      ids.nieuwSeizoen = r.json().id;
      const na = await een<{ teams: number; leden: number }>(sql`
        select (select count(*)::int from team where seizoen_id = ${waterkant.seizoenId}) as teams,
          (select count(*)::int from teamlidmaatschap where seizoen_id = ${waterkant.seizoenId} and beeindigd_op is null) as leden`);
      expect(na).toEqual(voor);

      const jo12 = await een<{ id: string; spelvorm: number; niveau: string | null; trainingen: number }>(sql`
        select t.id, t.spelvorm, t.niveau, (select count(*)::int from vaste_training v where v.team_id = t.id) as trainingen
        from team t where t.seizoen_id = ${ids.nieuwSeizoen} and t.categorie = 'JO' and t.leeftijdsklasse = 12 and t.volgnummer = 2`);
      // Doorschuiven neemt de spelvorm van O12 over; de vaste training gaat mee.
      expect(jo12).toMatchObject({ spelvorm: 8, trainingen: 1 });
      const mo13 = await een<{ niveau: string }>(sql`select niveau from team where seizoen_id = ${ids.nieuwSeizoen} and categorie = 'MO'`);
      expect(mo13.niveau).toBe("2e klasse");
      const daan = await een<{ rugnummer: number }>(sql`
        select rugnummer from teamlidmaatschap where seizoen_id = ${ids.nieuwSeizoen} and speler_id = ${waterkant.spelerId}`);
      expect(daan.rugnummer).toBe(7);
      // De technisch coördinator krijgt een nieuwe rol: E02 staat gepland tot activeren (D2).
      const u = await db().execute<{ soort: string; status: string }>(sql`
        select soort, status from uitnodiging where seizoen_id = ${ids.nieuwSeizoen}`);
      expect(u.rows).toEqual([{ soort: "melding", status: "gepland" }]);
      expect((await db().execute(sql`select 1 from seizoen_concept where club_id = ${waterkant.clubId}`)).rows).toHaveLength(0);
      const log = await een<{ objectnaam: string }>(sql`select objectnaam from logboek where objecttype = 'seizoen' and actie = 'aangemaakt'`);
      expect(log.objectnaam).toBe("2027-2028");

      expect((await cb.post(`${basis}/seizoenen/concept`)).json().fout).toBe("seizoen_in_voorbereiding");
    });
  });

  describe("seizoenen (S09)", () => {
    it("toont seizoenen met aantallen; een technisch coördinator zonder hele club ziet geen aantallen", async () => {
      const r = (await cb.get(`${basis}/seizoenen`)).json();
      expect(r.items.map((x: { naam: string; status: string }) => `${x.naam} ${x.status}`)).toEqual(["2027-2028 in_voorbereiding", "2026-2027 actief"]);
      expect(r.items[1].aantallen).toMatchObject({ teams: 4 });
      expect(r.concept).toBeNull();
      const t = (await tc.get(`${basis}/seizoenen`)).json();
      expect(t.items[0].aantallen).toBeNull();
      expect((await tc.get(`${basis}/seizoenen/${ids.nieuwSeizoen}/activeren`)).statusCode).toBe(403);
    });

    it("wijzigt de einddatum zonder overlap", async () => {
      const [, actief] = (await cb.get(`${basis}/seizoenen`)).json().items;
      const overlap = await cb.patch(`${basis}/seizoenen/${actief.id}`, { versie: actief.versie, einddatum: "2027-07-15" });
      expect(overlap.statusCode).toBe(422);
      expect(overlap.json().velden[0]).toMatchObject({ veld: "einddatum", code: "overlap", melding: "Deze periode overlapt met seizoen 2027-2028" });
      const ok = await cb.patch(`${basis}/seizoenen/${actief.id}`, { versie: actief.versie, einddatum: "2027-06-29" });
      expect(ok.json()).toMatchObject({ einddatum: "2027-06-29" });
      expect((await cb.patch(`${basis}/seizoenen/${actief.id}`, { versie: actief.versie, einddatum: "2027-06-28" })).statusCode).toBe(409);
    });

    it("activeren vóór de startdatum vraagt bevestiging; daarna wordt het oude seizoen afgesloten en gaan de uitnodigingen weg", async () => {
      // Een nieuw uitgenodigd staflid voor het nieuwe seizoen: E01 bij activeren.
      const [account] = await db().insert(s.account).values({ email: "joost.jansen@voorbeeld.nl", voornaam: "Joost", achternaam: "Jansen" }).returning();
      const [st] = await db().insert(s.staflid).values({ clubId: waterkant.clubId, accountId: account!.id }).returning();
      const team = await een<{ id: string }>(sql`select id from team where seizoen_id = ${ids.nieuwSeizoen} and categorie = 'heren'`);
      await db().insert(s.stafrol).values({ clubId: waterkant.clubId, staflidId: st!.id, teamId: team.id, rol: "coach" });
      await db().insert(s.uitnodiging).values({ clubId: waterkant.clubId, staflidId: st!.id, email: account!.email, status: "gepland", seizoenId: ids.nieuwSeizoen });

      const g = await cb.get(`${basis}/seizoenen/${ids.nieuwSeizoen}/activeren`);
      expect(g.json()).toMatchObject({ seizoen: { naam: "2027-2028" }, vorig: { naam: "2026-2027" }, uitnodigingen: 2, aantallen: { teams: 4, staf: 3 } });
      expect(g.json().dagenTotStart).toBeGreaterThan(0);

      const vroeg = await cb.post(`${basis}/seizoenen/${ids.nieuwSeizoen}/activeren`, {});
      expect(vroeg.statusCode).toBe(422);
      expect(vroeg.json()).toMatchObject({ fout: "voor_startdatum", startdatum: "2027-07-01" });

      const r = await cb.post(`${basis}/seizoenen/${ids.nieuwSeizoen}/activeren`, { voorStartdatumBevestigd: true });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json()).toMatchObject({ seizoen: { status: "actief" }, vorig: { naam: "2026-2027", status: "afgesloten" }, uitnodigingenVerstuurd: 2 });

      const mails = await db().execute<{ soort: string; ontvanger: string; tekst: string }>(sql`
        select soort, ontvanger, tekst from uitgaande_mail where club_id = ${waterkant.clubId} order by soort`);
      expect(mails.rows.map((m) => `${m.soort} ${m.ontvanger}`)).toEqual([
        "E01 joost.jansen@voorbeeld.nl",
        expect.stringMatching(/^E02 technisch_coordinator\./),
      ]);
      expect(mails.rows[0]!.tekst).toContain("Heren 1");
      expect(mails.rows[1]!.tekst).toContain("JO12-3");
      const u = await db().execute<{ status: string; heeft_token: boolean }>(sql`
        select status, token_hash is not null as heeft_token from uitnodiging where staflid_id = ${st!.id}`);
      expect(u.rows).toEqual([{ status: "verstuurd", heeft_token: true }]);

      // Na activeren tonen schermen standaard het nieuwe seizoen; het oude is alleen-lezen.
      expect((await cb.get(`${basis}/spelvormen`)).json().seizoen.naam).toBe("2027-2028");
      expect((await cb.post(`${basis}/seizoenen/${ids.nieuwSeizoen}/activeren`, {})).json().fout).toBe("niet_in_voorbereiding");
      expect((await cb.delete(`${basis}/seizoenen/${ids.nieuwSeizoen}`)).statusCode).toBe(409);
    });

    it("verwijdert een seizoen in voorbereiding met teams en uitgenodigde stafleden", async () => {
      const o = `/v1/clubs/${oostkade.clubId}`;
      await cbOostkade.delete(`${o}/seizoenen/concept`);
      expect((await cbOostkade.post(`${o}/seizoenen/concept`)).statusCode).toBe(201);
      const r = await cbOostkade.post(`${o}/seizoenen/concept/aanmaken`);
      expect(r.statusCode, r.body).toBe(201);
      const seizoenId = r.json().id;
      const [account] = await db().insert(s.account).values({ email: "fleur.oostkade@voorbeeld.nl", voornaam: "Fleur", achternaam: "Oostkade" }).returning();
      const [st] = await db().insert(s.staflid).values({ clubId: oostkade.clubId, accountId: account!.id }).returning();
      const team = await een<{ id: string }>(sql`select id from team where seizoen_id = ${seizoenId} limit 1`);
      await db().insert(s.stafrol).values({ clubId: oostkade.clubId, staflidId: st!.id, teamId: team.id, rol: "trainer" });
      await db().insert(s.uitnodiging).values({ clubId: oostkade.clubId, staflidId: st!.id, email: account!.email, status: "gepland", seizoenId });

      expect((await cbOostkade.delete(`${o}/seizoenen/${seizoenId}`)).statusCode).toBe(204);
      const over = await een<{ seizoen: number; team: number; staflid: number; account: number }>(sql`
        select (select count(*)::int from seizoen where id = ${seizoenId}) as seizoen,
          (select count(*)::int from team where seizoen_id = ${seizoenId}) as team,
          (select count(*)::int from staflid where id = ${st!.id}) as staflid,
          (select count(*)::int from account where id = ${account!.id}) as account`);
      expect(over).toEqual({ seizoen: 0, team: 0, staflid: 0, account: 0 });
      // Een andere club kan het seizoen van De Waterkant niet zien.
      expect((await cbOostkade.delete(`${o}/seizoenen/${ids.nieuwSeizoen}`)).statusCode).toBe(404);
    });
  });
});
