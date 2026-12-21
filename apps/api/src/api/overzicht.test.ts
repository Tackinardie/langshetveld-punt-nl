/**
 * Overzicht (S06): kerncijfers, signalen, welkomstchecklist, recente activiteit en het bereik van een
 * technisch coördinator, plus de signalen in het bevestigingsvenster van Seizoen activeren (S09).
 * Tegen een echte PostgreSQL 16 met de fictieve club v.v. De Waterkant. Datums zijn relatief aan vandaag.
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
const DAG = 86_400_000;
const datum = (dagen: number) => new Date(Date.now() + dagen * DAG).toISOString().slice(0, 10);

type Signaal = { soort: string; ernst: string; aantal: number; regels: { id: string | null; naam: string; toelichting: string | null }[] };
type Overzicht = {
  seizoen: { naam: string };
  kanWordenGeactiveerd: boolean;
  checklist: { stappen: { stap: string; klaar: boolean }[]; klaar: number } | null;
  kerncijfers: Record<string, Record<string, number>>;
  signalen: Signaal[];
  recenteActiviteit: { actie: string; omschrijving: string }[];
  bereik: { lichtingen: { naam: string }[]; teams: { naam: string }[] } | null;
};

describe.skipIf(!TEST_DATABASE_URL)("Overzicht (S06)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let cb: Browser;
  let tc: Browser;
  let basis: string;
  const ids: Record<string, string> = {};
  const db = () => tdb.beheerDb;
  const overzicht = async (b: Browser = cb, query = "") => {
    const r = await b.get(`${basis}/overzicht${query}`);
    expect(r.statusCode, r.body).toBe(200);
    return r.json() as Overzicht;
  };
  const soort = (o: Overzicht, x: string) => o.signalen.find((y) => y.soort === x);

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    const c = waterkant.clubId;
    const z = waterkant.seizoenId;
    cb = (await ingelogdStaflid(app, db(), c, { clubrol: "clubbeheerder" })).browser;
    // Technisch coördinator van de lichting Onderbouw (JO11).
    tc = (await ingelogdStaflid(app, db(), c, { clubrol: "technisch_coordinator", lichtingIds: [waterkant.lichtingId] })).browser;

    // Teams: JO9-1 zonder coach en zonder spelers; MO13-1 waarvan de coach is gestopt. JO11-2 (fixture) heeft
    // een coach en 1 van de 8 spelers.
    const team = async (categorie: "JO" | "MO", leeftijdsklasse: number) =>
      (await db().insert(s.team).values({ clubId: c, seizoenId: z, categorie, leeftijdsklasse, volgnummer: 1, ...spelvorm6 }).returning())[0]!.id;
    ids.jo9 = await team("JO", 9);
    ids.mo13 = await team("MO", 13);
    await db().insert(s.stafrol).values({
      clubId: c,
      staflidId: waterkant.staflidId,
      teamId: ids.mo13,
      rol: "coach",
      begonnenOp: "2026-07-01",
      beeindigdOp: "2026-12-02",
      eindeReden: "ingetrokken",
    });

    // Spelers: zonder team, te oud voor zijn team, en twee mogelijke dubbele.
    const speler = async (voornaam: string, achternaam: string, geboortejaar: number, extra: Partial<typeof s.speler.$inferInsert> = {}) =>
      (await db().insert(s.speler).values({ clubId: c, voornaam, achternaam, geboortejaar, ...extra }).returning())[0]!.id;
    ids.noor = await speler("Noor", "Jansen", 2016);
    ids.sem1 = await speler("Sem", "Visser", 2015);
    ids.sem2 = await speler("sem ", "visser", 2015);
    ids.oud = await speler("Lars", "de Boer", 2014);
    await db().insert(s.teamlidmaatschap).values({ clubId: c, seizoenId: z, teamId: waterkant.teamId, spelerId: ids.oud });
    // Vertrokken speler die binnen 30 dagen wordt geanonimiseerd (standaardbewaartermijn 2 seizoenen).
    ids.weg = await speler("Fenna", "Smit", 2012, {
      status: "vertrokken",
      vertrekdatum: new Date(Date.now() - 730 * DAG + 10 * DAG).toISOString().slice(0, 10),
      vertrokkenOp: new Date(Date.now() - 300 * DAG),
    });

    // Uitnodigingen: één verlopen (met aanvraag voor een nieuwe), één die over 2 dagen verloopt.
    const uitgenodigd = async (voornaam: string, verlooptOp: Date, nieuweAanvraagOp: Date | null = null) => {
      const [a] = await db().insert(s.account).values({ email: `${voornaam.toLowerCase()}@voorbeeld.nl`, voornaam, achternaam: "Waterkant" }).returning();
      const [st] = await db().insert(s.staflid).values({ clubId: c, accountId: a!.id }).returning();
      await db().insert(s.stafrol).values({ clubId: c, staflidId: st!.id, teamId: waterkant.teamId, rol: "trainer" });
      await db().insert(s.uitnodiging).values({
        clubId: c,
        staflidId: st!.id,
        email: a!.email,
        status: "verstuurd",
        tokenHash: `hash-${voornaam}`,
        verstuurdOp: new Date(verlooptOp.getTime() - 14 * DAG),
        verlooptOp,
        nieuweAanvraagOp,
      });
    };
    await uitgenodigd("Joost", new Date(Date.now() - 3 * DAG), new Date());
    await uitgenodigd("Ilse", new Date(Date.now() + 2 * DAG - 3_600_000));

    // Privacyverzoek met nog 3 dagen tot de uiterste datum; het verzoek uit de fixture is afgehandeld.
    await db().execute(sql`update privacyverzoek set status = 'afgehandeld', afgehandeld_op = now() where club_id = ${c}`);
    await db().insert(s.privacyverzoek).values({
      clubId: c,
      persoonsoort: "speler",
      persoonId: ids.noor,
      soort: "inzage",
      ingediendDoor: "ouder_verzorger",
      ontvangenOp: new Date(Date.now() - 28 * DAG).toISOString().slice(0, 10),
    });

    // Logboek: een wijziging en een inzage (die niet bij Recente activiteit hoort).
    await db().insert(s.logboek).values([
      { clubId: c, actorStaflidId: waterkant.staflidId, kanaal: "beheermodule", actie: "aangemaakt", objecttype: "team", objectId: ids.jo9, objectnaam: "JO9-1" },
      { clubId: c, actorStaflidId: waterkant.staflidId, kanaal: "beheermodule", actie: "ingezien", objecttype: "speler", spelerId: ids.noor },
    ]);
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  it("toont de kerncijfers met dezelfde aantallen als de lijsten", async () => {
    const o = await overzicht();
    expect(o.seizoen.naam).toBe("2026-2027");
    // Spelers: Daan en Lars in JO11-2; Noor en beide Sems zonder team.
    expect(o.kerncijfers.spelers).toEqual({ metTeam: 2, zonderTeam: 3 });
    expect(o.kerncijfers.teams).toEqual({ actief: 3, zonderCoach: 2 });
    expect(o.kerncijfers.uitnodigingen).toEqual({ totaal: 3, verlopen: 1 });
    const spelers = (await cb.get(`${basis}/spelers?tabblad=zonder_team`)).json();
    expect(spelers.tellers.zonderTeam).toBe(o.kerncijfers.spelers!.zonderTeam);
    expect(spelers.tellers.actief).toBe(o.kerncijfers.spelers!.metTeam! + o.kerncijfers.spelers!.zonderTeam!);
    const staf = (await cb.get(`${basis}/staf`)).json();
    expect(o.kerncijfers.staf!.stafleden).toBe(staf.tellers.stafleden);
    expect(o.kerncijfers.uitnodigingen!.totaal).toBe(staf.tellers.uitnodigingen);
    expect(o.kerncijfers.staf!.zonderRol).toBe(staf.items.filter((x: { rollen: unknown[] }) => x.rollen.length === 0).length);
  });

  it("toont de signalen, eerst Aandacht en dan Info, met een toelichting per regel", async () => {
    const o = await overzicht();
    const ernst = o.signalen.map((x) => x.ernst);
    expect(ernst).toEqual([...ernst].sort((a, b) => Number(a === "info") - Number(b === "info")));
    expect(soort(o, "team_zonder_coach")!.regels).toEqual([
      { id: ids.jo9, naam: "JO9-1", toelichting: "nog geen coach" },
      { id: ids.mo13, naam: "MO13-1", toelichting: "coach gestopt op 2 december" },
    ]);
    expect(soort(o, "team_zonder_spelers")!.aantal).toBe(2);
    expect(soort(o, "team_te_weinig_spelers")!.regels).toEqual([
      { id: waterkant.teamId, naam: "JO11-2", toelichting: "2 van 8 spelers voor 8-tegen-8" },
    ]);
    expect(soort(o, "speler_zonder_team")).toMatchObject({ ernst: "aandacht", aantal: 3 });
    expect(soort(o, "speler_past_niet")!.regels).toEqual([{ id: ids.oud, naam: "Lars de Boer", toelichting: "O13 in JO11-2" }]);
    expect(soort(o, "mogelijk_dubbel")).toMatchObject({ ernst: "info", aantal: 2 });
    expect(soort(o, "uitnodiging_verlopen")!.regels[0]!.toelichting).toMatch(/^vraagt om een nieuwe uitnodiging/);
    expect(soort(o, "uitnodiging_verloopt_binnenkort")!.regels).toEqual([expect.objectContaining({ naam: "Ilse Waterkant", toelichting: "verloopt over 2 dagen" })]);
    expect(soort(o, "bewaartermijn_verloopt")!.regels).toEqual([expect.objectContaining({ id: ids.weg, naam: "Fenna Smit" })]);
    expect(soort(o, "privacyverzoek_verloopt")).toMatchObject({ ernst: "aandacht", aantal: 1, regels: [expect.objectContaining({ naam: "Noor Jansen" })] });
    expect(soort(o, "clubprofiel_onvolledig")!.regels.map((x) => x.naam)).toEqual(["Logo", "Clubkleuren"]);
  });

  it("toont de laatste wijzigingen zonder inzage", async () => {
    const o = await overzicht();
    expect(o.recenteActiviteit.map((x) => x.actie)).not.toContain("ingezien");
    expect(o.recenteActiviteit[0]).toMatchObject({ actie: "aangemaakt", omschrijving: "Team JO9-1 aangemaakt" });
  });

  it("toont de welkomstchecklist tot hij klaar of verborgen is", async () => {
    const o = await overzicht();
    expect(o.checklist).toEqual({
      stappen: [
        { stap: "huisstijl", klaar: false },
        { stap: "teams", klaar: true },
        { stap: "spelers", klaar: true },
        { stap: "staf", klaar: true },
      ],
      klaar: 3,
    });
    expect((await tc.put(`${basis}/overzicht/checklist`, { verborgen: true })).statusCode).toBe(403);
    expect((await cb.put(`${basis}/overzicht/checklist`, { verborgen: true })).statusCode).toBe(200);
    expect((await overzicht()).checklist).toBeNull();

    // Alleen clubkleur 2 instellen is genoeg; kleur 1 blijft standaard (S30). Met een logo erbij is de
    // stap Huisstijl klaar: geen signaal meer, en met alle stappen klaar verdwijnt de checklist.
    await db().execute(sql`update club set welkomstchecklist_verborgen = false, kleur_2 = '#1B4D8C' where id = ${waterkant.clubId}::uuid`);
    const k = await overzicht();
    expect(soort(k, "clubprofiel_onvolledig")!.regels.map((x) => x.naam)).toEqual(["Logo"]);
    expect(k.checklist!.stappen[0]).toEqual({ stap: "huisstijl", klaar: false });
    await db().execute(sql`update club set logo = 'test/logo.png' where id = ${waterkant.clubId}::uuid`);
    const af = await overzicht();
    expect(soort(af, "clubprofiel_onvolledig")).toBeUndefined();
    expect(af.checklist).toBeNull();
    await db().execute(sql`update club set welkomstchecklist_verborgen = true, kleur_2 = null, logo = null where id = ${waterkant.clubId}::uuid`);
  });

  it("laat een technisch coördinator alleen zijn bereik zien, zonder privacy- en clubsignalen", async () => {
    const o = await overzicht(tc);
    expect(o.kerncijfers.teams).toEqual({ actief: 1, zonderCoach: 0 });
    // Binnen JO11: Daan en Lars in JO11-2, Noor (2016, O11) zonder team.
    expect(o.kerncijfers.spelers).toEqual({ metTeam: 2, zonderTeam: 1 });
    const soorten = o.signalen.map((x) => x.soort);
    for (const x of ["bewaartermijn_verloopt", "privacyverzoek_verloopt", "clubprofiel_onvolledig", "volgend_seizoen_niet_voorbereid", "team_zonder_coach"]) {
      expect(soorten).not.toContain(x);
    }
    expect(o.checklist).toBeNull();
    expect(o.recenteActiviteit).toEqual([]);
    expect(o.bereik).toEqual({ lichtingen: [expect.objectContaining({ naam: "Onderbouw", omschrijving: "JO 11" })], teams: [expect.objectContaining({ naam: "JO11-2" })] });
    expect((await overzicht(cb)).bereik).toBeNull();
  });

  it("toont geen signalen bij een afgesloten seizoen", async () => {
    const [vorig] = await db()
      .insert(s.seizoen)
      .values({ clubId: waterkant.clubId, naam: "2025-2026", startdatum: "2025-07-01", einddatum: "2026-06-30", status: "afgesloten" })
      .returning();
    const o = await overzicht(cb, `?seizoen=${vorig!.id}`);
    expect(o.signalen).toEqual([]);
    expect(o.kanWordenGeactiveerd).toBe(false);
  });

  it("toont de signalen van het nieuwe seizoen in het bevestigingsvenster van activeren (S09)", async () => {
    const [nieuw] = await db()
      .insert(s.seizoen)
      .values({ clubId: waterkant.clubId, naam: "2027-2028", startdatum: "2027-07-01", einddatum: "2028-06-30", status: "in_voorbereiding" })
      .returning();
    await db().insert(s.team).values({ clubId: waterkant.clubId, seizoenId: nieuw!.id, categorie: "JO", leeftijdsklasse: 12, volgnummer: 1, ...spelvorm6 });
    const r = await cb.get(`${basis}/seizoenen/${nieuw!.id}/activeren`);
    expect(r.statusCode, r.body).toBe(200);
    const signalen = r.json().signalen as Signaal[];
    expect(signalen.find((x) => x.soort === "team_zonder_coach")).toMatchObject({ aantal: 1, regels: [expect.objectContaining({ naam: "JO12-1" })] });
    // Alle actieve spelers hebben in 2027-2028 nog geen team.
    expect(signalen.find((x) => x.soort === "speler_zonder_team")!.aantal).toBe(5);
    const o = await overzicht(cb, `?seizoen=${nieuw!.id}`);
    expect(o.kanWordenGeactiveerd).toBe(datum(0) >= "2027-07-01");
  });
});
