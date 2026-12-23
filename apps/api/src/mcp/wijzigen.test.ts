/**
 * MCP-koppeling, deel 2: bewerken (MCP-GEB) en voorstellen (MCP-VST, S37) tegen een echte PostgreSQL 16.
 * Fictieve clubs v.v. De Waterkant en SV Oostkade.
 */
import { AI_AKKOORD_VERSIE, AI_VOORSTEL_MAX, AI_VOORSTEL_MAX_OPEN, type AiKoppeling, type AiVoorstel } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { gegevensSpeler } from "../api/gegevensoverzicht.js";
import { anonimiseerSpeler, verwijderSpeler } from "../api/privacy.js";
import { bouwApp } from "../app.js";
import { versleutel } from "../auth/geheimen.js";
import { maakAuthOmgeving } from "../auth/omgeving.js";
import { codeVoor, maakTweestapGeheim } from "../auth/tweestap.js";
import { leesConfig } from "../config.js";
import * as s from "../db/schema/index.js";
import { alsClub, maakPool } from "../db/verbinding.js";
import { geheugenOpslag } from "../opslag/opslag.js";
import { nachtelijkeTaak } from "../taken/nachtelijk.js";
import { APP_URL, type Browser } from "../test/auth.js";
import { ingelogdStaflid } from "../test/beheer.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";
import { HANDELINGEN } from "./handelingen/index.js";
import { WIJZIGINGEN } from "./handelingen/wijzigen.js";

const MODERN = "2026-07-28";
const ONBEKEND = "00000000-0000-7000-8000-000000000000";

describe("wijzigende handelingen zonder database", () => {
  it("er is geen handeling voor wat de koppeling nooit mag (5.2)", () => {
    const namen = WIJZIGINGEN.map((h) => h.naam);
    expect(namen).toEqual([
      "speler_toevoegen",
      "speler_wijzigen",
      "speler_in_team_zetten",
      "speler_in_team_wijzigen",
      "speler_uit_team_halen",
      "team_toevoegen",
      "team_wijzigen",
      "team_trainingen_wijzigen",
      "accommodatie_toevoegen",
      "accommodatie_wijzigen",
      "veld_toevoegen",
      "veld_wijzigen",
      "voorstel_teamindeling",
      "voorstel_team_archiveren",
      "voorstel_team_herstellen",
      "voorstel_spelers_vertrokken",
      "voorstel_spelers_terugzetten",
    ]);
    for (const h of WIJZIGINGEN) expect(h.werking, h.naam).toBe(h.naam.startsWith("voorstel_") ? "voorstel" : "direct");
  });

  it("geen enkele handeling neemt gegevens aan buiten tabel 5.3", () => {
    const velden = WIJZIGINGEN.flatMap((h) => Object.keys(h.invoer.shape));
    expect(velden.filter((v) => /knvb|foto|contact|telefoon|email|beschikbaar|staf/i.test(v))).toEqual([]);
  });
});

describe.skipIf(!TEST_DATABASE_URL)("MCP-koppeling: bewerken en voorstellen", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let w: Testclub;
  let o: Testclub;
  let cb: Browser;
  let cbId: { accountId: string; staflidId: string };
  let cb2: Browser;
  let cb2Id: { accountId: string; staflidId: string };
  let tc: Browser;
  let cbO: Browser;
  let basis: string;
  let sleutel: string;
  let teamB: string;
  let logregels = "";
  const geheim = maakTweestapGeheim();
  const db = () => tdb.beheerDb;

  const maakApp = (env: Record<string, string> = {}) =>
    bouwApp(leesConfig({ NODE_ENV: "test", OMGEVING: "lokaal", APP_URL, ...env }), {
      pool,
      opslag: geheugenOpslag(),
      logstroom: { write: (r: string) => void (logregels += r) },
    });

  const maakSleutel = async (niveau: "lezen" | "bewerken" = "bewerken") => {
    await db().execute(sql`update account set tweestap_laatste_tijdvak = null where id = ${cbId.accountId}::uuid`);
    const r = await cb.post(`${basis}/ai-koppeling/sleutel`, { akkoord: AI_AKKOORD_VERSIE, code: codeVoor(geheim), niveau });
    expect(r.statusCode, r.body).toBe(201);
    return r.json().sleutel as string;
  };
  const mcp = async (method: string, params: Record<string, unknown>, sl = sleutel, a = app) => {
    const r = await a.inject({
      method: "POST",
      url: "/mcp",
      remoteAddress: "192.0.2.10",
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": MODERN,
        "mcp-method": method,
        ...(typeof params.name === "string" ? { "mcp-name": params.name } : {}),
        authorization: `Bearer ${sl}`,
      },
      payload: {
        jsonrpc: "2.0",
        id: 1,
        method,
        params: {
          ...params,
          _meta: { "io.modelcontextprotocol/protocolVersion": MODERN, "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" } },
        },
      },
    });
    expect(r.statusCode, r.body).toBe(200);
    return r.json().result;
  };
  const roep = (name: string, args: Record<string, unknown> = {}, sl = sleutel, a = app) => mcp("tools/call", { name, arguments: args }, sl, a);
  const goed = async (name: string, args: Record<string, unknown> = {}, sl = sleutel, a = app) => {
    const u = await roep(name, args, sl, a);
    expect(u.isError, u.content[0]?.text).toBeFalsy();
    return u.structuredContent as any;
  };
  const fout = async (name: string, args: Record<string, unknown> = {}, sl = sleutel, a = app): Promise<string> => {
    const u = await roep(name, args, sl, a);
    expect(u.isError, JSON.stringify(u.structuredContent)).toBe(true);
    return u.content[0].text;
  };
  const voorstel = async (id: string, b = cb) => {
    const r = await b.get(`${basis}/ai-koppeling/voorstellen/${id}`);
    expect(r.statusCode, r.body).toBe(200);
    return r.json() as AiVoorstel;
  };
  const beoordeel = (id: string, wat: "goedkeuren" | "afwijzen", b = cb) => b.post(`${basis}/ai-koppeling/voorstellen/${id}/${wat}`);
  const stand = async () => (await cb.get(`${basis}/ai-koppeling`)).json() as AiKoppeling;
  const logboek = async () =>
    (
      await db().execute<{ actie: string; kanaal: string; objecttype: string; actor: string | null; speler_id: string | null; objectnaam: string | null; wijzigingen: { veld: string; oud: unknown; nieuw: unknown }[] | null }>(sql`
        select actie, kanaal, objecttype, actor_staflid_id as actor, speler_id, objectnaam, wijzigingen from logboek
        where club_id = ${w.clubId}::uuid order by tijd, id`)
    ).rows;
  const wisLogboek = () => db().execute(sql`delete from logboek`);
  const speler = async (naam: string, geboortejaar = 2016) => {
    const [x] = await db().insert(s.speler).values({ clubId: w.clubId, voornaam: naam, achternaam: "Proef", geboortejaar }).returning();
    return x!.id;
  };
  const teamsVan = async (id: string) => (await goed("speler_bekijken", { speler: id })).speler.teams.map((t: any) => [t.team.naam, t.type, t.rugnummer]);
  const versieVan = async (id: string) => (await goed("speler_bekijken", { speler: id })).speler.versie as string;
  const teamversie = async (id: string) => (await goed("team_bekijken", { team: id })).team.versie as string;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    pool = maakPool(tdb.url);
    app = maakApp();
    await app.ready();
    w = await maakTestclub(db(), "v.v. De Waterkant", "Waterkant", "W");
    o = await maakTestclub(db(), "SV Oostkade", "Oostkade", "O");
    basis = `/v1/clubs/${w.clubId}`;
    cbId = await ingelogdStaflid(app, db(), w.clubId, { clubrol: "clubbeheerder" }).then((x) => ((cb = x.browser), x));
    cb2Id = await ingelogdStaflid(app, db(), w.clubId, { clubrol: "clubbeheerder" }).then((x) => ((cb2 = x.browser), x));
    tc = (await ingelogdStaflid(app, db(), w.clubId, { clubrol: "technisch_coordinator", heleClub: true })).browser;
    cbO = (await ingelogdStaflid(app, db(), o.clubId, { clubrol: "clubbeheerder" })).browser;
    const ring = maakAuthOmgeving(pool, leesConfig({ NODE_ENV: "test", OMGEVING: "lokaal", APP_URL }), geheugenOpslag()).ring;
    await db().execute(sql`update account set tweestap_geheim = ${versleutel(ring, geheim)} where id = ${cbId.accountId}::uuid`);
    const [t] = await db()
      .insert(s.team)
      .values({ clubId: w.clubId, seizoenId: w.seizoenId, categorie: "JO", leeftijdsklasse: 11, volgnummer: 3, spelvorm: 8, periodes: 2, minutenPerPeriode: 30, timeOut: true, wisselregel: "doorlopend", veldafmeting: "half" })
      .returning();
    teamB = t!.id;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  beforeEach(async () => {
    await cb.post(`${basis}/ai-koppeling/uitzetten`);
    await db().execute(sql`delete from ai_voorstel`);
    await db().execute(sql`delete from ai_wijziging`);
    sleutel = await maakSleutel();
    await wisLogboek();
  });

  describe("rechten (MCP-GEB-02, MCP-TEC-06)", () => {
    /** Van elke handeling een aanroep die in club c iets zou wijzigen. */
    const aanroepen = async (c: Testclub): Promise<Record<string, Record<string, unknown>>> => {
      const v = async (tabel: "speler" | "team" | "accommodatie" | "veld", id: string) =>
        (await db().execute<{ v: string }>(sql`select to_char(gewijzigd_op at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as v from ${sql.raw(tabel)} where id = ${id}::uuid`)).rows[0]!.v;
      const [veld] = (await db().execute<{ id: string }>(sql`select id from veld where club_id = ${c.clubId}::uuid limit 1`)).rows;
      const sv = { speler: c.spelerId, versie: await v("speler", c.spelerId) };
      const tv = { team: c.teamId, versie: await v("team", c.teamId) };
      return {
        speler_wijzigen: { ...sv, voornaam: "Anders" },
        speler_in_team_zetten: { speler: c.spelerId, team: c.teamId, huidigVastTeam: null },
        speler_in_team_wijzigen: { speler: c.spelerId, team: c.teamId, versie: "x", rugnummer: 5 },
        speler_uit_team_halen: { speler: c.spelerId, team: c.teamId },
        team_wijzigen: { ...tv, volgnummer: 9 },
        team_trainingen_wijzigen: { ...tv, trainingen: [] },
        accommodatie_wijzigen: { accommodatie: c.accommodatieId, versie: await v("accommodatie", c.accommodatieId), naam: "Anders" },
        veld_toevoegen: { accommodatie: c.accommodatieId, naam: "Veld 9", ondergrond: "natuurgras", afmeting: "heel", verlichting: false },
        veld_wijzigen: { veld: veld!.id, versie: await v("veld", veld!.id), naam: "Anders" },
        voorstel_teamindeling: { wijzigingen: [{ actie: "eruit", speler: c.spelerId, team: c.teamId }] },
        voorstel_team_archiveren: tv,
        voorstel_team_herstellen: tv,
        voorstel_spelers_vertrokken: { spelers: [sv], vertrekdatum: "2026-12-20" },
        voorstel_spelers_terugzetten: { spelers: [sv] },
        voorstel_status: { voorstel: (await db().execute<{ id: string }>(sql`select uuid_v7() as id`)).rows[0]!.id },
      };
    };
    const alles = async () =>
      (await db().execute<{ x: string }>(sql`
        select md5(concat((select json_agg(x order by id) from speler x), (select json_agg(x order by id) from team x), (select json_agg(x order by id) from teamlidmaatschap x),
          (select json_agg(x order by id) from vaste_training x), (select json_agg(x order by id) from accommodatie x), (select json_agg(x order by id) from veld x),
          (select json_agg(x order by id) from ai_voorstel x))) as x`)).rows[0]!.x;

    it("de AI-app ziet bij Bewerken alles, met de aanduiding lezend of wijzigend", async () => {
      const { tools } = await mcp("tools/list", {});
      expect(tools.map((t: any) => t.name)).toEqual(HANDELINGEN.map((h) => h.naam));
      const van = (n: string) => tools.find((t: any) => t.name === n).annotations;
      expect(van("teams_lijst")).toMatchObject({ readOnlyHint: true });
      expect(van("speler_wijzigen")).toMatchObject({ readOnlyHint: false, destructiveHint: true });
      expect(van("voorstel_teamindeling")).toMatchObject({ readOnlyHint: false, destructiveHint: false });
      expect(van("voorstel_status")).toMatchObject({ readOnlyHint: true });
    });

    it("een sleutel met Lezen krijgt elke wijzigende handeling geweigerd, ook bij een directe aanroep", async () => {
      const lezen = await maakSleutel("lezen");
      const { tools } = await mcp("tools/list", {}, lezen);
      expect(tools.map((t: any) => t.name)).toEqual(HANDELINGEN.filter((h) => h.niveau === "lezen").map((h) => h.naam));
      const voor = await alles();
      const args = await aanroepen(w);
      for (const h of HANDELINGEN.filter((x) => x.niveau === "bewerken")) expect(await fout(h.naam, args[h.naam] ?? {}, lezen), h.naam).toContain("mag niet met deze clubsleutel");
      expect(await alles()).toBe(voor);
    });

    it("geen enkele handeling raakt een andere club, en de melding noemt niets van die club", async () => {
      const voor = await alles();
      const args = await aanroepen(o);
      const zonderId = ["speler_toevoegen", "team_toevoegen", "accommodatie_toevoegen"];
      expect([...Object.keys(args), ...zonderId].sort()).toEqual(HANDELINGEN.filter((x) => x.niveau === "bewerken").map((h) => h.naam).sort());
      for (const [naam, a] of Object.entries(args)) expect(await fout(naam, a), naam).not.toMatch(/Oostkade|Sportpark O|Berg O/);
      // Ook een eigen speler in een team van de andere club, en andersom, kan niet.
      const eigen = await speler("Club");
      await fout("speler_in_team_zetten", { speler: eigen, team: o.teamId, huidigVastTeam: null });
      await fout("speler_in_team_zetten", { speler: o.spelerId, team: teamB, huidigVastTeam: null });
      await fout("team_toevoegen", { seizoen: o.seizoenId, categorie: "JO", leeftijdsklasse: 12, volgnummer: 1 });
      await db().execute(sql`delete from speler where id = ${eigen}::uuid`);
      expect(await alles()).toBe(voor);
    });

    it("een voorstel is alleen voor de clubbeheerders van de eigen club (MCP-VST-02)", async () => {
      const v = (await goed("voorstel_teamindeling", { wijzigingen: [{ actie: "eruit", speler: w.spelerId, team: w.teamId }] })).voorstel.id as string;
      const pad = `${basis}/ai-koppeling/voorstellen/${v}`;
      expect((await tc.get(pad)).statusCode).toBe(403);
      expect((await tc.post(`${pad}/goedkeuren`)).statusCode).toBe(403);
      expect((await tc.post(`${pad}/afwijzen`)).statusCode).toBe(403);
      expect([403, 404]).toContain((await cbO.get(pad)).statusCode);
      expect((await cbO.post(`/v1/clubs/${o.clubId}/ai-koppeling/voorstellen/${v}/goedkeuren`)).statusCode).toBe(404);
      const metSleutel = await app.inject({ method: "POST", url: `${pad}/goedkeuren`, headers: { authorization: `Bearer ${sleutel}`, origin: APP_URL } });
      expect(metSleutel.statusCode).toBe(401);
      expect((await voorstel(v)).status).toBe("open");
    });
  });

  describe("direct wijzigen", () => {
    it("speler toevoegen, wijzigen, in een team zetten, verplaatsen en eruit halen, met oud, nieuw en een link (MCP-GEB-07)", async () => {
      const n = await goed("speler_toevoegen", { voornaam: "Milan", achternaam: "Kok", geboortejaar: 2016, posities: ["keeper"], voorkeursvoet: "links" });
      const id = n.wijzigingen[0].object.id as string;
      expect(n).toMatchObject({ uitgevoerd: true, seizoen: { naam: "2026-2027" }, voorstel: null, link: `${APP_URL}/beheer/spelers/${id}`, wijzigingen: [{ object: { soort: "speler", naam: "Milan Kok" }, oud: "Bestaat nog niet" }] });

      const g = await goed("speler_wijzigen", { speler: id, versie: n.versie, geboortejaar: 2017 });
      expect(g.wijzigingen).toMatchObject([{ veld: "Geboortejaar", oud: "2016", nieuw: "2017" }]);

      const t = await goed("speler_in_team_zetten", { speler: id, team: w.teamId, rugnummer: 4, huidigVastTeam: null });
      expect(t.wijzigingen).toMatchObject([{ veld: "Team", oud: "Zonder team", nieuw: "JO11-2 · Vaste selectie · nr. 4" }]);
      const r = await goed("speler_in_team_wijzigen", { speler: id, team: w.teamId, versie: t.versie, rugnummer: 9 });
      expect(r.wijzigingen).toMatchObject([{ oud: "JO11-2 · Vaste selectie · nr. 4", nieuw: "JO11-2 · Vaste selectie · nr. 9" }]);
      const v = await goed("speler_in_team_zetten", { speler: id, team: teamB, huidigVastTeam: w.teamId });
      expect(v.wijzigingen).toMatchObject([{ oud: "JO11-2 · Vaste selectie · nr. 9", nieuw: "JO11-3 · Vaste selectie" }]);
      expect(await teamsVan(id)).toEqual([["JO11-3", "vast", null]]);
      expect((await goed("speler_uit_team_halen", { speler: id, team: teamB })).wijzigingen[0].nieuw).toBe("Zonder team");
      expect(await teamsVan(id)).toEqual([]);

      const log = (await logboek()).filter((l) => l.speler_id === id && l.actie !== "ingezien");
      expect(log.length).toBeGreaterThanOrEqual(6);
      for (const l of log) expect([l.kanaal, l.actor]).toEqual(["ai_koppeling", null]);
    });

    it("team toevoegen en wijzigen, en vaste trainingen vervangen", async () => {
      const n = await goed("team_toevoegen", { categorie: "JO", leeftijdsklasse: 11, volgnummer: 7 });
      const id = n.wijzigingen[0].object.id as string;
      expect(n).toMatchObject({ uitgevoerd: true, link: `${APP_URL}/beheer/teams/${id}`, wijzigingen: [{ object: { naam: "JO11-7" }, nieuw: "Nieuw team · 8-tegen-8 · 2 × 30 min" }] });
      const g = await goed("team_wijzigen", { team: id, versie: n.versie, volgnummer: 8, niveau: "3e klasse" });
      expect(g.wijzigingen.map((x: any) => [x.veld, x.oud, x.nieuw])).toEqual([
        ["Naam", "JO11-7", "JO11-8"],
        ["Niveau", "Leeg", "3e klasse"],
      ]);
      const [veld] = (await goed("accommodaties_lijst")).items[0].velden;
      const t = await goed("team_trainingen_wijzigen", { team: id, versie: g.versie, trainingen: [{ dag: "dinsdag", begintijd: "18:00", eindtijd: "19:00", veld: veld.id, deelveld: "A" }] });
      expect(t.wijzigingen).toMatchObject([{ oud: "Geen vaste trainingen", nieuw: "dinsdag 18:00–19:00, Veld 2 (deel A)", letOp: "Overlap: Zelfde veld en tijd als JO11-2" }]);
      expect(await fout("team_trainingen_wijzigen", { team: id, versie: t.versie, trainingen: [{ dag: "dinsdag", begintijd: "19:00", eindtijd: "18:00" }] })).toMatch(/trainingen/);
      expect(await fout("team_toevoegen", { categorie: "JO", leeftijdsklasse: 11, volgnummer: 8 })).toContain("volgnummer");
      await db().execute(sql`delete from vaste_training where team_id = ${id}::uuid`);
      await db().execute(sql`delete from team where id = ${id}::uuid`);
    });

    it("accommodatie en veld toevoegen en wijzigen", async () => {
      const a = await goed("accommodatie_toevoegen", { naam: "Sportpark Noord", plaats: "Waterkant" });
      const id = a.wijzigingen[0].object.id as string;
      expect(a).toMatchObject({ uitgevoerd: true, seizoen: null, link: `${APP_URL}/beheer/club/accommodaties` });
      expect((await goed("accommodatie_wijzigen", { accommodatie: id, versie: a.versie, naam: "Sportpark Zuid" })).wijzigingen).toMatchObject([{ veld: "Naam", oud: "Sportpark Noord", nieuw: "Sportpark Zuid" }]);
      const v = await goed("veld_toevoegen", { accommodatie: id, naam: "Veld 1", ondergrond: "natuurgras", afmeting: "heel", verlichting: false });
      expect((await goed("veld_wijzigen", { veld: v.wijzigingen[0].object.id, versie: v.versie, verlichting: true })).wijzigingen).toMatchObject([{ veld: "Verlichting", oud: "Nee", nieuw: "Ja" }]);
      await db().execute(sql`delete from veld where accommodatie_id = ${id}::uuid`);
      await db().execute(sql`delete from accommodatie where id = ${id}::uuid`);
    });

    it("slaat niets op als iemand anders het object intussen wijzigde, zonder gegevens in de melding (MCP-GEB-06)", async () => {
      const id = await speler("Versie");
      const versie = await versieVan(id);
      await db().execute(sql`update speler set voornaam = 'Intussen' where id = ${id}::uuid`);
      const m = await fout("speler_wijzigen", { speler: id, versie, voornaam: "Oud" });
      expect(m).toContain("intussen");
      expect(m).not.toContain("Proef");
      expect((await goed("speler_bekijken", { speler: id })).speler.naam).toBe("Intussen Proef");
      // In een team zetten: het verwachte vaste team klopt niet meer.
      await goed("speler_in_team_zetten", { speler: id, team: teamB, huidigVastTeam: null });
      expect(await fout("speler_in_team_zetten", { speler: id, team: w.teamId, huidigVastTeam: null })).toMatch(/Regel 1: Zit sinds \d\d:\d\d in JO11-3/);
      expect(await teamsVan(id)).toEqual([["JO11-3", "vast", null]]);
    });

    it("volgt de regels van de API: dubbele speler, bezet rugnummer en een afgesloten seizoen (MCP-GEB-01, 04)", async () => {
      expect(await fout("speler_toevoegen", { voornaam: "Daan", tussenvoegsel: "van der", achternaam: "Berg W", geboortejaar: 2016 })).toContain("Er is al een speler");
      const id = await speler("Regels");
      expect(await fout("speler_in_team_zetten", { speler: id, team: w.teamId, rugnummer: 7, huidigVastTeam: null })).toContain("wijzigingen.0.rugnummer");
      await db().execute(sql`update seizoen set status = 'afgesloten' where id = ${w.seizoenId}::uuid`);
      try {
        await fout("speler_in_team_zetten", { speler: id, team: w.teamId, huidigVastTeam: null });
        await fout("team_toevoegen", { seizoen: w.seizoenId, categorie: "JO", leeftijdsklasse: 12, volgnummer: 1 });
      } finally {
        await db().execute(sql`update seizoen set status = 'actief' where id = ${w.seizoenId}::uuid`);
      }
      const { rows } = await db().execute(sql`select 1 from teamlidmaatschap where speler_id = ${id}::uuid`);
      expect(rows).toEqual([]);
    });

    it("weigert velden buiten 5.3 en noemt de invoer niet in het technische log (MCP-LOG-04)", async () => {
      const id = await speler("Velden");
      const versie = await versieVan(id);
      logregels = "";
      for (const extra of [{ knvbRelatienummer: "GEHEIM9" }, { fotoToestemming: true }, { contacten: [] }]) await fout("speler_wijzigen", { speler: id, versie, ...extra });
      await goed("speler_wijzigen", { speler: id, versie, achternaam: "Zeldzaamnaam" });
      expect(logregels).not.toMatch(/GEHEIM9|Zeldzaamnaam/);
      expect(logregels).not.toContain(sleutel);
    });

    it("voert dezelfde aanroep met hetzelfde herhaalkenmerk één keer uit (MCP-GEB-08)", async () => {
      const args = { voornaam: "Eenmaal", achternaam: "Proef", geboortejaar: 2015, dubbelBevestigd: true, herhaalkenmerk: "kenmerk-0001" };
      const [a, b] = await Promise.all([goed("speler_toevoegen", args), goed("speler_toevoegen", args)]);
      expect(a).toEqual(b);
      expect(await goed("speler_toevoegen", args)).toEqual(a);
      const n = await db().execute(sql`select 1 from speler where voornaam = 'Eenmaal'`);
      expect(n.rows).toHaveLength(1);
      expect(await fout("speler_toevoegen", { ...args, voornaam: "Anders" })).toContain("al gebruikt voor een andere wijziging");
    });

    it("meldt het als er niets verandert, en telt dat niet mee", async () => {
      const id = await speler("Zelfde");
      const u = await goed("speler_wijzigen", { speler: id, versie: await versieVan(id), voornaam: "Zelfde" });
      expect(u).toMatchObject({ uitgevoerd: false, wijzigingen: [], voorstel: null });
      expect((await db().execute(sql`select 1 from ai_wijziging`)).rows).toEqual([]);
    });

    it("maakt na de grens per uur van elke directe wijziging een voorstel (MCP-VST-06)", async () => {
      const klein = maakApp({ AI_DIRECT_PER_UUR: "2" });
      await klein.ready();
      const id = await speler("Grens");
      const zet = async (voornaam: string) => goed("speler_wijzigen", { speler: id, versie: await versieVan(id), voornaam }, sleutel, klein);
      expect((await zet("Een")).uitgevoerd).toBe(true);
      // Tegelijk: ook dan komt er hoogstens één direct bij.
      const versie = await versieVan(id);
      const twee = await Promise.all(["Twee", "Drie"].map((voornaam) => roep("speler_wijzigen", { speler: id, versie, voornaam }, sleutel, klein)));
      expect(twee.filter((u) => u.structuredContent?.uitgevoerd)).toHaveLength(1);
      const drie = await zet("Vier");
      expect(drie).toMatchObject({ uitgevoerd: false, voorstel: { id: expect.any(String) } });
      expect(drie.melding).toContain("al 2 wijzigingen direct gedaan");
      expect((await voorstel(drie.voorstel.id)).regels).toMatchObject([{ veld: "Voornaam", wordt: { tekst: "Vier" }, gewijzigd: null }]);
      expect((await beoordeel(drie.voorstel.id, "goedkeuren")).json()).toMatchObject({ status: "goedgekeurd" });
      // Na een uur mag het weer direct.
      await db().execute(sql`update ai_wijziging set aangemaakt_op = aangemaakt_op - interval '61 minutes'`);
      expect((await zet("Vijf")).uitgevoerd).toBe(true);
      await klein.close();
    });
  });

  describe("voorstellen (S37)", () => {
    const indeling = async (n = 3) => {
      const ids = await Promise.all(Array.from({ length: n }, (_, i) => speler(`Voorstel${i}`, i === 0 ? 2014 : 2016)));
      const u = await goed("voorstel_teamindeling", {
        wijzigingen: ids.map((id, i) => ({ actie: "zetten", speler: id, team: i % 2 ? teamB : w.teamId, rugnummer: 20 + i, huidigVastTeam: null })),
      });
      return { ids, u, id: u.voorstel.id as string };
    };
    const leeg = async () => {
      await db().execute(sql`delete from teamlidmaatschap where speler_id <> ${w.spelerId}::uuid and club_id = ${w.clubId}::uuid`);
    };
    beforeEach(leeg);

    it("wijzigt niets, toont wat er gebeurt en voert bij goedkeuren alles in één keer uit (MCP-VST-01, 03)", async () => {
      const { ids, u, id } = await indeling();
      expect(u).toMatchObject({ uitgevoerd: false, link: `${APP_URL}/beheer/club/mcp-koppeling/voorstel/${id}`, wijzigingen: [{ letOp: "Past niet: O13 in een O11-team" }, {}, {}] });
      expect(await teamsVan(ids[0]!)).toEqual([]);
      expect((await logboek()).filter((l) => l.actie !== "ingezien")).toEqual([]);

      const v = await voorstel(id);
      expect(v).toMatchObject({
        titel: "3 spelers in een team zetten",
        status: "open",
        verouderd: null,
        seizoen: "2026-2027",
        kenmerken: ["2 naar JO11-2 · 1 naar JO11-3"],
        regels: [{ object: { id: ids[0], naam: "Voorstel0 Proef" }, toelichting: "2014 · O13", nu: { tekst: "Zonder team" }, wordt: { tekst: "JO11-2", sub: "Vaste selectie · nr. 20" }, gewijzigd: null }, {}, {}],
      });
      expect((await stand()).openVoorstellen).toMatchObject([{ id, titel: v.titel }]);
      const signalen = (await cb.get(`${basis}/overzicht`)).json().signalen as { soort: string; aantal: number }[];
      expect(signalen).toContainEqual(expect.objectContaining({ soort: "ai_voorstel_open", aantal: 1, ernst: "aandacht" }));
      expect(JSON.stringify((await tc.get(`${basis}/overzicht`)).json().signalen)).not.toContain("ai_voorstel_open");
      expect(await goed("voorstel_status", { voorstel: id })).toMatchObject({ status: "open", verouderd: false });

      await wisLogboek();
      const r = await beoordeel(id, "goedkeuren", cb2);
      expect(r.json(), r.body).toMatchObject({ status: "goedgekeurd", afgehandeld: { door: expect.stringContaining("Test clubbeheerder") }, links: [{ naam: "JO11-2" }, { naam: "JO11-3" }] });
      expect(await teamsVan(ids[0]!)).toEqual([["JO11-2", "vast", 20]]);
      expect(await teamsVan(ids[1]!)).toEqual([["JO11-3", "vast", 21]]);
      const log = (await logboek()).filter((l) => l.actie !== "ingezien");
      // MCP-LOG-01 en 03: de wijzigingen via de koppeling, het besluit in de beheermodule; allebei met de beheerder.
      expect(new Set(log.map((l) => l.actor))).toEqual(new Set([cb2Id.staflidId]));
      expect(log.filter((l) => l.objecttype === "teamlidmaatschap").map((l) => l.kanaal)).toEqual(["ai_koppeling", "ai_koppeling", "ai_koppeling"]);
      expect(log.filter((l) => l.objecttype === "ai_koppeling")).toMatchObject([{ kanaal: "beheermodule", wijzigingen: [{ veld: "voorstel", oud: "open", nieuw: "goedgekeurd" }, { nieuw: v.titel }] }]);
      expect((await beoordeel(id, "goedkeuren")).json().fout).toBe("ai_voorstel_niet_open");
      expect((await stand()).openVoorstellen).toEqual([]);
      expect(await goed("voorstel_status", { voorstel: id })).toMatchObject({ status: "goedgekeurd" });
    });

    it("afwijzen wijzigt niets en staat in het logboek", async () => {
      const { ids, id } = await indeling(1);
      await wisLogboek();
      expect((await beoordeel(id, "afwijzen")).json()).toMatchObject({ status: "afgewezen", verouderd: null });
      expect(await teamsVan(ids[0]!)).toEqual([]);
      expect((await logboek()).filter((l) => l.objecttype === "ai_koppeling")).toMatchObject([{ actor: cbId.staflidId, wijzigingen: [{ nieuw: "afgewezen" }, {}] }]);
      expect((await beoordeel(id, "goedkeuren")).statusCode).toBe(409);
    });

    it("is verouderd als één speler intussen elders zit: dan gebeurt er niets (MCP-VST-03)", async () => {
      const { ids, id } = await indeling();
      await goed("speler_in_team_zetten", { speler: ids[2]!, team: teamB, huidigVastTeam: null });
      const v = await voorstel(id);
      expect(v.verouderd).toMatch(/^Voorstel2 Proef: zit sinds \d\d:\d\d in JO11-3\.$/);
      expect(v.regels!.map((r) => r.gewijzigd !== null)).toEqual([false, false, true]);
      expect(await goed("voorstel_status", { voorstel: id })).toMatchObject({ status: "open", verouderd: true });
      const r = await beoordeel(id, "goedkeuren");
      expect([r.statusCode, r.json().fout]).toEqual([409, "ai_voorstel_verouderd"]);
      expect(await teamsVan(ids[0]!)).toEqual([]);
      expect((await beoordeel(id, "afwijzen")).json().status).toBe("afgewezen");
    });

    it("wijzigen, verplaatsen en eruit halen in één voorstel; vrijgekomen rugnummers mogen direct over", async () => {
      const [a, b] = [await speler("Wissel1"), await speler("Wissel2")];
      await goed("speler_in_team_zetten", { speler: a, team: w.teamId, rugnummer: 30, huidigVastTeam: null });
      await goed("speler_in_team_zetten", { speler: b, team: teamB, huidigVastTeam: null });
      const u = await goed("voorstel_teamindeling", {
        wijzigingen: [
          { actie: "zetten", speler: b, team: w.teamId, rugnummer: 30, huidigVastTeam: teamB },
          { actie: "eruit", speler: a, team: w.teamId },
        ],
      });
      expect((await beoordeel(u.voorstel.id, "goedkeuren")).json().status).toBe("goedgekeurd");
      expect(await teamsVan(b)).toEqual([["JO11-2", "vast", 30]]);
      expect(await teamsVan(a)).toEqual([]);
    });

    it("team archiveren en herstellen, en spelers op vertrokken zetten en terugzetten (5.2)", async () => {
      const id = await speler("Vertrek");
      await goed("speler_in_team_zetten", { speler: id, team: teamB, huidigVastTeam: null });
      const doe = async (naam: string, args: Record<string, unknown>) => {
        const u = await goed(naam, args);
        expect(u.uitgevoerd).toBe(false);
        const r = await beoordeel(u.voorstel.id, "goedkeuren");
        expect(r.json(), r.body).toMatchObject({ status: "goedgekeurd" });
        return r.json() as AiVoorstel;
      };
      const arch = await doe("voorstel_team_archiveren", { team: teamB, versie: await teamversie(teamB) });
      expect(arch.regels).toMatchObject([{ veld: "Status", wordt: { tekst: "Gearchiveerd" } }, { veld: "Vaste spelers", nu: { tekst: "1 speler" } }]);
      expect(await teamsVan(id)).toEqual([]);
      await doe("voorstel_team_herstellen", { team: teamB, versie: await teamversie(teamB) });
      expect(await teamsVan(id)).toEqual([["JO11-3", "vast", null]]);
      const weg = await doe("voorstel_spelers_vertrokken", { spelers: [{ speler: id, versie: await versieVan(id) }], vertrekdatum: "2026-12-20" });
      expect(weg).toMatchObject({ titel: "1 speler op vertrokken zetten", kenmerken: ["Vertrekdatum 20 december 2026"], regels: [{ nu: { tekst: "Actief", sub: "JO11-3" }, wordt: { tekst: "Vertrokken" } }] });
      expect((await goed("speler_bekijken", { speler: id })).speler.status).toBe("vertrokken");
      await doe("voorstel_spelers_terugzetten", { spelers: [{ speler: id, versie: await versieVan(id) }] });
      expect((await goed("speler_bekijken", { speler: id })).speler.status).toBe("actief");
    });

    it("een voorstel voor iets nieuws noemt geen tijdelijk id, en krijgt het echte bij goedkeuren", async () => {
      const nul = maakApp({ AI_DIRECT_PER_UUR: "0" });
      await nul.ready();
      const u = await goed("speler_toevoegen", { voornaam: "Nieuw", achternaam: "Viavoorstel", geboortejaar: 2016 }, sleutel, nul);
      expect(u).toMatchObject({ uitgevoerd: false, wijzigingen: [{ object: { id: null, naam: "Nieuw Viavoorstel" } }] });
      expect(await voorstel(u.voorstel.id)).toMatchObject({ verouderd: null, regels: [{ object: { id: null, naam: "Nieuw Viavoorstel" } }] });
      const na = (await beoordeel(u.voorstel.id, "goedkeuren")).json() as AiVoorstel;
      const id = na.regels![0]!.object.id!;
      expect(na).toMatchObject({ regels: [{ object: { naam: "Nieuw Viavoorstel" } }], links: [{ pad: `/beheer/spelers/${id}` }] });
      expect((await goed("speler_bekijken", { speler: id })).speler.naam).toBe("Nieuw Viavoorstel");
      await nul.close();
    });

    it("bevat hoogstens 100 wijzigingen, elke speler één keer, en er staan er hoogstens 50 open (MCP-VST-04)", async () => {
      const regel = { actie: "eruit", speler: w.spelerId, team: w.teamId };
      expect(await fout("voorstel_teamindeling", { wijzigingen: Array(AI_VOORSTEL_MAX + 1).fill(regel) })).toContain("hoogstens 100");
      expect(await fout("voorstel_teamindeling", { wijzigingen: [regel, regel] })).toContain("twee keer");
      await db().execute(sql`
        insert into ai_voorstel (club_id, handeling, titel, invoer, inhoud, vervalt_op)
        select ${w.clubId}::uuid, 'voorstel_teamindeling', 'Vol', '{}', '{"regels":[]}', now() + interval '1 day' from generate_series(1, ${AI_VOORSTEL_MAX_OPEN}::int)`);
      expect(await fout("voorstel_teamindeling", { wijzigingen: [regel] })).toContain("te veel voorstellen");
    });

    it("een voorstel met 100 spelers is binnen enkele seconden te maken en goed te keuren", async () => {
      const ids = (await db().insert(s.speler).values(Array.from({ length: 100 }, (_, i) => ({ clubId: w.clubId, voornaam: "Groot", achternaam: `Nr ${i}`, geboortejaar: 2016 }))).returning()).map((x) => x.id);
      const t0 = Date.now();
      const u = await goed("voorstel_teamindeling", { wijzigingen: ids.map((id, i) => ({ actie: "zetten", speler: id, team: i % 2 ? teamB : w.teamId, huidigVastTeam: null })) });
      const r = await beoordeel(u.voorstel.id, "goedkeuren");
      expect(r.json().status).toBe("goedgekeurd");
      expect(Date.now() - t0).toBeLessThan(15_000);
    }, 30_000);

    it("vervalt bij vervangen, uitzetten en een lager niveau, met het aantal in het logboek (MCP-BEH-05, 06)", async () => {
      const maak = async () => (await goed("voorstel_teamindeling", { wijzigingen: [{ actie: "eruit", speler: w.spelerId, team: w.teamId }] })).voorstel.id as string;
      const vervalt = async (reden: string, doe: () => Promise<unknown>) => {
        const id = await maak();
        await wisLogboek();
        await doe();
        expect(await voorstel(id)).toMatchObject({ status: "vervallen", vervalreden: reden });
        expect((await beoordeel(id, "goedkeuren")).json().fout).toBe("ai_voorstel_niet_open");
        expect((await logboek()).flatMap((l) => l.wijzigingen ?? [])).toContainEqual({ veld: "openVoorstellen", oud: 1, nieuw: 0 });
      };
      await vervalt("sleutel_vervangen", async () => void (sleutel = await maakSleutel()));
      await vervalt("niveau_lager", async () => expect((await cb.patch(`${basis}/ai-koppeling`, { versie: (await stand()).versie, niveau: "lezen" })).statusCode).toBe(200));
      expect(await fout("speler_uit_team_halen", { speler: w.spelerId, team: w.teamId })).toContain("mag niet met deze clubsleutel");
      sleutel = await maakSleutel();
      const id = await maak();
      await cb.post(`${basis}/ai-koppeling/uitzetten`);
      const r = await cb.get(`${basis}/ai-koppeling/voorstellen/${id}`);
      expect(r.json()).toMatchObject({ status: "vervallen", vervalreden: "uitgezet" });
    });

    it("de noodknop houdt ook goedkeuren tegen (MCP-BEH-08)", async () => {
      const { id } = await indeling(1);
      const uit = maakApp({ AI_KOPPELING: "uit" });
      await uit.ready();
      const r = await uit.inject({ method: "POST", url: `${basis}/ai-koppeling/voorstellen/${id}/goedkeuren`, headers: { origin: APP_URL, cookie: [...cb.cookies].map(([k, v]) => `${k}=${v}`).join("; ") } });
      expect([r.statusCode, r.json().fout]).toEqual([409, "ai_koppeling_niet_beschikbaar"]);
      await uit.close();
    });

    it("vervalt na 7 dagen, en de inhoud gaat 30 dagen later weg (MCP-VST-04)", async () => {
      const { id } = await indeling(1);
      const taak = () => nachtelijkeTaak(pool, geheugenOpslag());
      await db().execute(sql`update ai_voorstel set vervalt_op = now() - interval '1 minute'`);
      // Ook voordat de nachtelijke taak langskomt.
      expect(await voorstel(id)).toMatchObject({ status: "vervallen", vervalreden: "verlopen" });
      expect((await beoordeel(id, "goedkeuren")).statusCode).toBe(409);
      expect((await stand()).openVoorstellen).toEqual([]);
      await db().execute(sql`update ai_wijziging set aangemaakt_op = now() - interval '25 hours'`);
      await taak();
      expect(await voorstel(id)).toMatchObject({ status: "vervallen", vervalreden: "verlopen", regels: [{}] });
      expect((await db().execute(sql`select 1 from ai_wijziging`)).rows).toEqual([]);
      await db().execute(sql`update ai_voorstel set afgehandeld_op = now() - interval '31 days'`);
      await taak();
      expect(await voorstel(id)).toMatchObject({ status: "vervallen", regels: null, titel: "1 speler in een team zetten" });
      const rij = (await db().execute(sql`select invoer, inhoud, speler_ids from ai_voorstel where id = ${id}::uuid`)).rows[0];
      expect(rij).toEqual({ invoer: null, inhoud: null, speler_ids: [] });
    });

    it("telt mee bij inzage, en verdwijnt bij anonimiseren en verwijderen (MCP-PRV-02)", async () => {
      const { ids, id } = await indeling(2);
      const rij = async () => JSON.stringify((await db().execute(sql`select * from ai_voorstel where id = ${id}::uuid`)).rows[0]);
      expect(await rij()).not.toContain("Voorstel0");
      const over = await alsClub(pool, { clubId: w.clubId }, (d) => gegevensSpeler(d, ids[0]!));
      expect(over.onderdelen.find((x) => x.titel.startsWith("Voorstellen"))?.items).toEqual([{ Gevraagd: expect.any(String), Voorstel: "2 spelers in een team zetten", Status: "open", Wijziging: "Team: Zonder team → JO11-2 · Vaste selectie · nr. 20" }]);
      await alsClub(pool, { clubId: w.clubId }, (d) => anonimiseerSpeler(d, ids[0]!));
      expect(await voorstel(id)).toMatchObject({ status: "vervallen", vervalreden: "privacy", regels: null });
      const tweede = await goed("voorstel_teamindeling", { wijzigingen: [{ actie: "zetten", speler: ids[1], team: teamB, huidigVastTeam: null }], herhaalkenmerk: "privacy-1" });
      await alsClub(pool, { clubId: w.clubId }, (d) => verwijderSpeler(d, ids[1]!));
      expect(await voorstel(tweede.voorstel.id)).toMatchObject({ status: "vervallen", vervalreden: "privacy", regels: null });
      expect(JSON.stringify((await db().execute(sql`select antwoord from ai_wijziging`)).rows)).not.toContain("Voorstel1");
    });

    it("legt namen in een voorstel vast als gelezen gegevens (MCP-LOG-02)", async () => {
      await indeling(2);
      expect((await logboek()).filter((l) => l.actie === "ingezien")).toMatchObject([
        { kanaal: "ai_koppeling", objectnaam: "Voorstel", wijzigingen: [{ veld: "onderdeel" }, { veld: "filters", nieuw: ["2 spelers in een team zetten"] }, { veld: "aantalSpelers", nieuw: 2 }] },
      ]);
    });

    it("een onbekend voorstel bestaat niet", async () => {
      expect((await cb.get(`${basis}/ai-koppeling/voorstellen/${ONBEKEND}`)).statusCode).toBe(404);
      await fout("voorstel_status", { voorstel: ONBEKEND });
    });
  });
});
