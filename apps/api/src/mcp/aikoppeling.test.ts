/**
 * MCP-koppeling (S36, docs/requirements/10-ai-koppeling.md) tegen een echte PostgreSQL 16: aanzetten en de
 * clubsleutel, de MCP-server met beide protocolversies, de privacytabel 5.3, het logboek en de clubscheiding.
 * Fictieve clubs v.v. De Waterkant en SV Oostkade.
 */
import { AI_AKKOORD_VERSIE, aiGeldigTot, type AiKoppeling } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { bouwApp } from "../app.js";
import { hashSleutel, versleutel } from "../auth/geheimen.js";
import { maakAuthOmgeving } from "../auth/omgeving.js";
import { codeVoor, maakTweestapGeheim } from "../auth/tweestap.js";
import { leesConfig } from "../config.js";
import * as s from "../db/schema/index.js";
import { maakPool } from "../db/verbinding.js";
import { geheugenOpslag } from "../opslag/opslag.js";
import { nachtelijkeTaak } from "../taken/nachtelijk.js";
import { APP_URL, mailsAan, type Browser } from "../test/auth.js";
import { ingelogdStaflid } from "../test/beheer.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";
import type { Handeling } from "./handeling.js";
import { HANDELINGEN } from "./handelingen/index.js";
import { handelingenVoor } from "./server.js";
import { maakPogingenrem, niveauMag, sleutelUitHeader } from "./toegang.js";

/** Deel 1; bewerken en voorstellen staan in wijzigen.test.ts. */
const LEZEN = HANDELINGEN.filter((h) => h.niveau === "lezen");

const MODERN = "2026-07-28";
const vandaagNL = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });
const dagen = (n: number) => aiGeldigTot(vandaagNL(), n);
const VREEMD = `lhv_club_${"x".repeat(43)}`;

/** Alle veldnamen die ooit in een antwoord kunnen staan, uit de schema's. */
function veldnamen(schema: unknown, uit = new Set<string>()): Set<string> {
  if (Array.isArray(schema)) schema.forEach((x) => veldnamen(x, uit));
  else if (schema && typeof schema === "object") {
    const o = schema as Record<string, unknown>;
    if (o.properties) for (const k of Object.keys(o.properties)) uit.add(k);
    for (const [k, v] of Object.entries(o)) {
      if (k === "properties") for (const w of Object.values(v as object)) veldnamen(w, uit);
      else veldnamen(v, uit);
    }
  }
  return uit;
}

describe("MCP-koppeling zonder database", () => {
  it("elk antwoordschema is strikt en bevat alleen velden die bij tabel 5.3 passen (MCP-PRV-01)", () => {
    const alle = new Set<string>();
    for (const h of HANDELINGEN) {
      const schema = z.toJSONSchema(h.uitvoer);
      veldnamen(schema, alle);
      const controleer = (x: unknown): void => {
        if (Array.isArray(x)) return x.forEach(controleer);
        if (!x || typeof x !== "object") return;
        const o = x as Record<string, unknown>;
        if (o.type === "object") expect(o.additionalProperties, h.naam).toBe(false);
        Object.values(o).forEach(controleer);
      };
      controleer(schema);
    }
    // Een nieuw veld hoort hier pas bij na een controle aan tabel 5.3 van de requirements.
    expect([...alle].sort()).toMatchInlineSnapshot(`
      [
        "aangepast",
        "aantal",
        "actieveTeams",
        "adres",
        "afgehandeldOp",
        "afmeting",
        "begintijd",
        "behouden",
        "beschikbaarheid",
        "categorie",
        "categorieen",
        "club",
        "clubrol",
        "coaches",
        "dag",
        "deelveld",
        "deelvelden",
        "ditSeizoen",
        "einddatum",
        "eindtijd",
        "geanonimiseerd",
        "geboortejaar",
        "geslacht",
        "groep",
        "heeftCoach",
        "id",
        "invallers",
        "items",
        "jongens",
        "kerncijfers",
        "leeftijdscategorie",
        "leeftijdsopbouw",
        "letOp",
        "lichting",
        "link",
        "maxWissels",
        "meisjes",
        "melding",
        "minutenPerPeriode",
        "naam",
        "naarAndereLichting",
        "nieuw",
        "niveau",
        "object",
        "onbekend",
        "ondergrond",
        "openUitnodigingen",
        "oud",
        "overigeStaf",
        "overlapt",
        "overlaptMet",
        "percentageBehouden",
        "periodes",
        "posities",
        "regels",
        "rijen",
        "rol",
        "rollen",
        "rugnummer",
        "seizoen",
        "seizoenen",
        "signaal",
        "signalen",
        "sleutel",
        "soort",
        "speler",
        "spelers",
        "spelersMetTeam",
        "spelersOpVeld",
        "spelersVast",
        "spelersZonderTeam",
        "staf",
        "stafleden",
        "stafledenZonderRol",
        "startdatum",
        "status",
        "team",
        "teamhistorie",
        "teams",
        "teamsZonderCoach",
        "technischCoordinatoren",
        "timeOut",
        "titel",
        "toelichting",
        "totaal",
        "trainingen",
        "trainingsdagen",
        "type",
        "uitgevoerd",
        "vanAndereLichting",
        "vandaag",
        "vastTeam",
        "vasteSpelers",
        "veld",
        "veldafmeting",
        "velden",
        "vergelekenMet",
        "verlichting",
        "verouderd",
        "verschil",
        "versie",
        "vertrokken",
        "vervaltOp",
        "veteranencategorie",
        "volgende",
        "voorkeursvoet",
        "voorstel",
        "vorigSeizoen",
        "wijzigingen",
        "wisselregel",
      ]
    `);
  });

  it("elke handeling heeft een geldige naam, een Nederlandse titel en beschrijving, en zegt of hij wijzigt (MCP-GEB-03)", () => {
    expect(new Set(HANDELINGEN.map((h) => h.naam)).size).toBe(HANDELINGEN.length);
    for (const h of HANDELINGEN) {
      expect(h.naam).toMatch(/^[a-z_]{1,64}$/);
      expect(h.beschrijving.length).toBeGreaterThan(40);
      if (h.niveau === "lezen") expect(h.wijzigt).toBeUndefined();
    }
    expect(HANDELINGEN.filter((h) => h.niveau === "bewerken" && !h.wijzigt).map((h) => h.naam)).toEqual(["voorstel_status"]);
  });

  it("een sleutel met Lezen krijgt geen handelingen met Bewerken (MCP-GEB-02)", () => {
    expect(niveauMag("lezen", "bewerken")).toBe(false);
    expect(niveauMag("bewerken", "lezen")).toBe(true);
    const bewerken = { ...HANDELINGEN[0]!, naam: "x_wijzigen", niveau: "bewerken" } as Handeling;
    const t = { clubId: "", kenmerk: "", functies: new Set<string>() };
    expect(handelingenVoor({ ...t, niveau: "lezen" }, [bewerken])).toEqual([]);
    expect(handelingenVoor({ ...t, niveau: "bewerken" }, [bewerken])).toEqual([bewerken]);
  });

  it("leest de sleutel alleen uit een Bearer-header met de juiste vorm", () => {
    expect(sleutelUitHeader(`Bearer ${VREEMD}`)).toBe(VREEMD);
    expect(sleutelUitHeader(VREEMD)).toBeNull();
    expect(sleutelUitHeader("Bearer lhv_club_kort")).toBeNull();
    expect(sleutelUitHeader(undefined)).toBeNull();
  });

  it("remt mislukte pogingen per IP-adres en vergeet ze na het venster", () => {
    let nu = 0;
    const rem = maakPogingenrem(2, 1000, () => nu);
    expect([rem.mislukt("a"), rem.mislukt("a"), rem.mislukt("a"), rem.mislukt("b")]).toEqual([null, null, 1, null]);
    nu = 1001;
    expect(rem.mislukt("a")).toBeNull();
  });
});

describe.skipIf(!TEST_DATABASE_URL)("MCP-koppeling (S36)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let oostkade: Testclub;
  let cb: Browser;
  let cbId: { accountId: string; staflidId: string };
  let tc: Browser;
  let basis: string;
  let logregels = "";
  const geheim = maakTweestapGeheim();
  const db = () => tdb.beheerDb;

  const maakApp = (env: Record<string, string> = {}) => {
    const a = bouwApp(leesConfig({ NODE_ENV: "test", OMGEVING: "lokaal", APP_URL, ...env }), {
      pool,
      opslag: geheugenOpslag(),
      logstroom: { write: (r: string) => void (logregels += r) },
    });
    return a;
  };

  /** Een verse code: een code werkt maar één keer, dus het laatst gebruikte tijdvak gaat weg. */
  const code = async (accountId = cbId.accountId) => {
    await db().execute(sql`update account set tweestap_laatste_tijdvak = null where id = ${accountId}::uuid`);
    return codeVoor(geheim);
  };
  const maakSleutel = async (extra: Record<string, unknown> = {}, browser = cb, pad = basis, accountId = cbId.accountId) => {
    const r = await browser.post(`${pad}/ai-koppeling/sleutel`, { akkoord: AI_AKKOORD_VERSIE, code: await code(accountId), ...extra });
    expect(r.statusCode, r.body).toBe(201);
    expect(r.headers["cache-control"]).toBe("no-store");
    return r.json() as { sleutel: string; koppeling: AiKoppeling };
  };
  const stand = async (browser = cb, pad = basis) => (await browser.get(`${pad}/ai-koppeling`)).json() as AiKoppeling;

  type Extra = { headers?: Record<string, string>; url?: string; app?: FastifyInstance; ip?: string };
  /** Een verzoek volgens protocolversie 2026-07-28: zonder sessie, met de versie in elk verzoek. */
  const mcp = (sleutel: string | null, method: string, params: Record<string, unknown> = {}, x: Extra = {}) =>
    (x.app ?? app).inject({
      method: "POST",
      url: x.url ?? "/mcp",
      remoteAddress: x.ip ?? "192.0.2.10",
      headers: {
        accept: "application/json, text/event-stream",
        "content-type": "application/json",
        "mcp-protocol-version": MODERN,
        "mcp-method": method,
        ...(typeof params.name === "string" ? { "mcp-name": params.name } : {}),
        ...(sleutel ? { authorization: `Bearer ${sleutel}` } : {}),
        ...x.headers,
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
  type Uitkomst = { isError?: boolean; structuredContent?: any; content: { text: string }[] };
  const roep = async (sleutel: string, name: string, args: Record<string, unknown> = {}): Promise<Uitkomst> => {
    const r = await mcp(sleutel, "tools/call", { name, arguments: args });
    expect(r.statusCode, r.body).toBe(200);
    return r.json().result as Uitkomst;
  };
  const goed = async (sleutel: string, name: string, args: Record<string, unknown> = {}) => {
    const u = await roep(sleutel, name, args);
    expect(u.isError, u.content[0]?.text).toBeFalsy();
    expect(JSON.parse(u.content[0]!.text)).toEqual(u.structuredContent);
    return u.structuredContent;
  };
  const werkt = async (sleutel: string, x: Extra = {}) => (await mcp(sleutel, "tools/list", {}, x)).statusCode;
  const logboek = async (clubId = waterkant.clubId) =>
    (
      await db().execute<{ actie: string; kanaal: string; objecttype: string; objectnaam: string | null; speler_id: string | null; actor: string | null; wijzigingen: { veld: string; oud: unknown; nieuw: unknown }[] }>(sql`
        select actie, kanaal, objecttype, objectnaam, speler_id, actor_staflid_id as actor, wijzigingen from logboek
        where club_id = ${clubId}::uuid and (objecttype = 'ai_koppeling' or kanaal = 'ai_koppeling') order by tijd, id`)
    ).rows;
  const wisLogboek = () => db().execute(sql`delete from logboek where objecttype = 'ai_koppeling' or kanaal = 'ai_koppeling'`);

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    pool = maakPool(tdb.url);
    app = maakApp();
    await app.ready();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Waterkant", "W");
    oostkade = await maakTestclub(db(), "SV Oostkade", "Oostkade", "O");
    basis = `/v1/clubs/${waterkant.clubId}`;
    const a = await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" });
    cb = a.browser;
    cbId = a;
    tc = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "technisch_coordinator", heleClub: true })).browser;
    const ring = maakAuthOmgeving(pool, leesConfig({ NODE_ENV: "test", OMGEVING: "lokaal", APP_URL }), geheugenOpslag()).ring;
    await db().execute(sql`update account set tweestap_geheim = ${versleutel(ring, geheim)} where id = ${a.accountId}::uuid`);
    // Gegevens die de AI-app nooit mag krijgen (5.3).
    await db().execute(sql`update speler set knvb_relatienummer = 'GEHEIM1', foto_toestemming = true, profielfoto = 'geheim/foto.webp' where id = ${waterkant.spelerId}::uuid`);
    await db().execute(sql`update contactpersoon set email = 'geheim.ouder@voorbeeld.nl', telefoon = '0600000001'`);
    await db().execute(sql`update account set telefoon = '0600000002', diplomas = '{}', diploma_toelichting = 'geheim diploma'`);
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  beforeEach(async () => {
    await db().execute(sql`delete from inlogpoging`);
    await db().execute(sql`delete from uitgaande_mail`);
    await cb.post(`${basis}/ai-koppeling/uitzetten`);
    await wisLogboek();
  });

  describe("aanzetten en de clubsleutel", () => {
    it("staat standaard uit en is alleen voor de clubbeheerder (MCP-BEH-01)", async () => {
      expect(await stand()).toMatchObject({ stand: "uit", beschikbaar: true, niveau: "lezen", geldigheidDagen: 90, sleutel: null, vervangen: null });
      expect((await tc.get(`${basis}/ai-koppeling`)).statusCode).toBe(403);
      expect((await tc.post(`${basis}/ai-koppeling/sleutel`, { akkoord: AI_AKKOORD_VERSIE, code: "123456" })).statusCode).toBe(403);
    });

    it("aanzetten vraagt het akkoord en een geldige tweestapscode (MCP-BEH-02, MCP-SLE-03)", async () => {
      const zonder = await cb.post(`${basis}/ai-koppeling/sleutel`, { code: await code() });
      expect(zonder.statusCode).toBe(422);
      expect(zonder.json().velden[0].veld).toBe("akkoord");
      const fout = await cb.post(`${basis}/ai-koppeling/sleutel`, { akkoord: AI_AKKOORD_VERSIE, code: "000000" });
      expect([fout.statusCode, fout.json().fout]).toEqual([422, "code_onjuist"]);
      expect((await stand()).stand).toBe("uit");
    });

    it("maakt een sleutel van 256 bits die alleen als hash is opgeslagen (MCP-SLE-01, 02, 04)", async () => {
      const { sleutel, koppeling } = await maakSleutel();
      expect(sleutel).toMatch(/^lhv_club_[A-Za-z0-9_-]{43}$/);
      expect(koppeling).toMatchObject({ stand: "actief", niveau: "lezen", geldigheidDagen: 90, sleutel: { geldigTot: dagen(90), laatstGebruiktOp: null } });
      const rij = (await db().execute<Record<string, unknown>>(sql`select * from ai_koppeling where club_id = ${waterkant.clubId}::uuid`)).rows[0]!;
      expect(rij).toMatchObject({ aan: true, sleutel_hash: hashSleutel(sleutel), akkoord_versie: AI_AKKOORD_VERSIE, akkoord_door: cbId.staflidId });
      expect(JSON.stringify(rij)).not.toContain(sleutel);
      expect(JSON.stringify(await stand())).not.toContain(sleutel);
      const log = await logboek();
      expect(JSON.stringify(log)).not.toContain(sleutel);
      expect(log.map((l) => [l.actor, l.kanaal, l.wijzigingen[0]!.veld, l.wijzigingen[0]!.nieuw]).sort()).toEqual([
        [cbId.staflidId, "beheermodule", "aan", true],
        [cbId.staflidId, "beheermodule", "sleutel", "gemaakt"],
      ]);
    });

    it("een code werkt één keer, en te veel foute codes blokkeren", async () => {
      const c = await code();
      expect((await cb.post(`${basis}/ai-koppeling/sleutel`, { akkoord: AI_AKKOORD_VERSIE, code: c })).statusCode).toBe(201);
      expect((await cb.post(`${basis}/ai-koppeling/sleutel`, { code: c })).json().fout).toBe("code_onjuist");
      let laatste = 0;
      for (let i = 0; i < 10 && laatste !== 429; i++) laatste = (await cb.post(`${basis}/ai-koppeling/sleutel`, { code: "000000" })).statusCode;
      expect(laatste).toBe(429);
    });

    it("bewaart het antwoord met de sleutel niet bij een herhaalkenmerk", async () => {
      const r = await cb.verzoek("POST", `${basis}/ai-koppeling/sleutel`, { akkoord: AI_AKKOORD_VERSIE, code: await code() }, { "idempotency-key": "11111111-1111-4111-8111-111111111111" });
      expect(r.statusCode).toBe(201);
      const x = await db().execute(sql`select 1 from idempotentie where antwoord::text like '%lhv_club_%' or route like '%ai-koppeling%'`);
      expect(x.rows).toEqual([]);
    });

    it("kent alleen 30, 90, 180 en 365 dagen (M7)", async () => {
      for (const extra of [{ geldigheidDagen: 366 }, { geldigheidDagen: 0 }]) {
        expect((await cb.post(`${basis}/ai-koppeling/sleutel`, { akkoord: AI_AKKOORD_VERSIE, code: "123456", ...extra })).statusCode).toBe(400);
      }
      expect((await maakSleutel({ geldigheidDagen: 365 })).koppeling.sleutel!.geldigTot).toBe(dagen(365));
    });

    it("mailt alle clubbeheerders bij een nieuwe sleutel, zonder de sleutel (MCP-SLE-08)", async () => {
      const tweede = await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" });
      const adressen = (await db().execute<{ email: string }>(sql`select email from account where id in (${tweede.accountId}::uuid, ${cbId.accountId}::uuid)`)).rows;
      const een = await maakSleutel();
      const twee = await maakSleutel();
      for (const { email } of adressen) {
        const mails = await mailsAan(db(), email);
        expect(mails.map((m) => [m.soort, m.onderwerp])).toEqual(Array(2).fill(["E05", "Er is een nieuwe sleutel voor de MCP-koppeling"]));
        expect(mails[1]!.tekst).toContain("Clubsleutel vervangen");
        for (const m of mails) expect(m.tekst).not.toMatch(new RegExp(`${een.sleutel}|${twee.sleutel}|lhv_club_`));
      }
      const totaal = await db().execute<{ n: number }>(sql`select count(*)::int as n from uitgaande_mail`);
      expect(totaal.rows[0]!.n).toBe(4);
      await db().execute(sql`update staflid set clubrol = 'geen' where id = ${tweede.staflidId}::uuid`);
    });
  });

  describe("welke sleutel werkt (MCP-SLE-05 t/m 09)", () => {
    it("een vervangen, ingetrokken of verlopen sleutel werkt direct niet meer", async () => {
      const een = (await maakSleutel()).sleutel;
      expect(await werkt(een)).toBe(200);
      const twee = (await maakSleutel()).sleutel;
      expect(await werkt(een)).toBe(401);
      expect(await werkt(twee)).toBe(200);
      // De laatste dag telt nog mee; de dag erna niet.
      await db().execute(sql`update ai_koppeling set sleutel_geldig_tot = ${vandaagNL()}::date where club_id = ${waterkant.clubId}::uuid`);
      expect(await werkt(twee)).toBe(200);
      await db().execute(sql`update ai_koppeling set sleutel_geldig_tot = ${dagen(-1)}::date where club_id = ${waterkant.clubId}::uuid`);
      const verlopen = await mcp(twee, "tools/list");
      expect([verlopen.statusCode, verlopen.json().error.message]).toEqual([401, expect.stringContaining("verlopen")]);
      expect((await stand()).stand).toBe("verlopen");
      const drie = (await maakSleutel()).sleutel;
      await cb.post(`${basis}/ai-koppeling/uitzetten`);
      expect(await werkt(drie)).toBe(401);
      expect(await stand()).toMatchObject({ stand: "uit", sleutel: null });
      // Weer aanzetten vraagt opnieuw het akkoord en een nieuwe sleutel (MCP-BEH-05).
      expect((await cb.post(`${basis}/ai-koppeling/sleutel`, { code: await code() })).statusCode).toBe(422);
    });

    it("weigert zonder sleutel, met een onbekende sleutel en met een sleutel in het adres", async () => {
      const { sleutel } = await maakSleutel();
      const zonder = await mcp(null, "tools/list");
      expect([zonder.statusCode, zonder.headers["www-authenticate"]]).toEqual([401, 'Bearer realm="langshetveld.nl"']);
      expect(await werkt(VREEMD)).toBe(401);
      expect(await werkt(sleutel, { url: `/mcp?key=${sleutel}` })).toBe(400);
      expect(await werkt(sleutel, { url: `/mcp?key=${sleutel.replaceAll("_", "%5F")}` })).toBe(400);
      expect(logregels).not.toContain(sleutel);
    });

    it("de sleutel werkt alleen op /mcp, en een sessie werkt daar niet (MCP-SLE-07)", async () => {
      const { sleutel } = await maakSleutel();
      const r = await app.inject({ method: "GET", url: `${basis}/spelers`, headers: { authorization: `Bearer ${sleutel}` } });
      expect(r.statusCode).toBe(401);
      const metSessie = await cb.verzoek("POST", "/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
      expect(metSessie.statusCode).toBe(401);
    });

    it("weigert een vreemde Origin, en laat claude.ai en een app zonder Origin toe", async () => {
      const { sleutel } = await maakSleutel();
      expect(await werkt(sleutel, { headers: { origin: "https://voorbeeld.nl" } })).toBe(403);
      expect(await werkt(sleutel, { headers: { origin: "https://claude.ai" } })).toBe(200);
      // Andere routes houden hun eigen controle.
      expect((await app.inject({ method: "POST", url: "/v1/auth/uitloggen", headers: { origin: "https://claude.ai" } })).statusCode).toBe(403);
    });

    it("remt mislukte pogingen, maar een geldige sleutel vanaf hetzelfde adres blijft werken (MCP-SLE-09)", async () => {
      const { sleutel } = await maakSleutel();
      const ip = "192.0.2.99";
      for (let i = 0; i < 50; i++) expect(await werkt(VREEMD, { ip })).toBe(401);
      const te = await mcp(VREEMD, "tools/list", {}, { ip });
      expect([te.statusCode, Number(te.headers["retry-after"]) > 0]).toEqual([429, true]);
      expect(await werkt(sleutel, { ip })).toBe(200);
    });

    it("werkt niet als langshetveld.nl de koppeling uitzet, voor alle clubs of voor één (MCP-BEH-08)", async () => {
      const { sleutel } = await maakSleutel();
      for (const env of <Record<string, string>[]>[{ AI_KOPPELING: "uit" }, { AI_KOPPELING_UIT_VOOR: `${oostkade.clubId}, ${waterkant.clubId}` }]) {
        const a = maakApp(env);
        await a.ready();
        const r = await mcp(sleutel, "tools/list", {}, { app: a });
        expect([r.statusCode, r.json().error.message]).toEqual([403, expect.stringContaining("niet beschikbaar")]);
        await a.close();
      }
      const ander = maakApp({ AI_KOPPELING_UIT_VOOR: oostkade.clubId });
      await ander.ready();
      expect(await werkt(sleutel, { app: ander })).toBe(200);
      await ander.close();
      // Buiten lokaal staat de koppeling uit, tenzij de omgeving haar aanzet.
      const omg = (env: Record<string, string>) => leesConfig({ NODE_ENV: "test", OMGEVING: "lokaal", APP_URL, ...env });
      expect(omg({}).AI_KOPPELING).toBe("aan");
    });

    it("werkt niet zonder de functie in de versie of bij een gearchiveerde club (M8)", async () => {
      const { sleutel } = await maakSleutel();
      await db().execute(sql`update abonnement set versie = 'selectie', status = 'actief' where club_id = ${waterkant.clubId}::uuid`);
      expect(await werkt(sleutel)).toBe(403);
      expect((await cb.get(`${basis}/ai-koppeling`)).json().fout).toBe("functie_niet_in_versie");
      await db().execute(sql`update abonnement set versie = 'topklasse', status = 'pilot' where club_id = ${waterkant.clubId}::uuid`);
      expect(await werkt(sleutel)).toBe(200);
      await db().execute(sql`update club set status = 'gearchiveerd' where id = ${waterkant.clubId}::uuid`);
      expect(await werkt(sleutel)).toBe(401);
      await db().execute(sql`update club set status = 'actief' where id = ${waterkant.clubId}::uuid`);
    });

    it("houdt bij wanneer de sleutel voor het laatst is gebruikt, zonder de versie te veranderen (MCP-BEH-04)", async () => {
      const { sleutel, koppeling } = await maakSleutel();
      await werkt(sleutel);
      const na = await stand();
      expect(na.sleutel!.laatstGebruiktOp).not.toBeNull();
      expect(na.versie).toBe(koppeling.versie);
    });
  });

  describe("instellingen, signalen en opruimen", () => {
    const zetGemaakt = (dagenTerug: number, geldig: number) =>
      db().execute(sql`
        update ai_koppeling set sleutel_gemaakt_op = now() - make_interval(days => ${dagenTerug}::int), geldigheid_dagen = ${geldig},
          sleutel_geldig_tot = ${dagen(geldig - dagenTerug)}::date where club_id = ${waterkant.clubId}::uuid`);

    it("korter geldt direct, langer pas voor een nieuwe sleutel (MCP-SLE-10)", async () => {
      const { sleutel, koppeling } = await maakSleutel();
      const korter = (await cb.patch(`${basis}/ai-koppeling`, { versie: koppeling.versie, geldigheidDagen: 30 })).json() as AiKoppeling;
      expect(korter).toMatchObject({ geldigheidDagen: 30, sleutel: { geldigTot: dagen(30) } });
      expect((await cb.patch(`${basis}/ai-koppeling`, { versie: koppeling.versie, geldigheidDagen: 90 })).statusCode).toBe(409);
      const langer = (await cb.patch(`${basis}/ai-koppeling`, { versie: korter.versie, geldigheidDagen: 365 })).json() as AiKoppeling;
      expect(langer).toMatchObject({ geldigheidDagen: 365, sleutel: { geldigTot: dagen(30) } });
      expect(await werkt(sleutel)).toBe(200);
    });

    it("vraagt bevestiging als de sleutel door korter instellen direct verloopt", async () => {
      const { sleutel } = await maakSleutel();
      await zetGemaakt(40, 90);
      const { versie } = await stand();
      const r = await cb.patch(`${basis}/ai-koppeling`, { versie, geldigheidDagen: 30 });
      expect([r.statusCode, r.json().fout, r.json().geldigTot]).toEqual([409, "ai_sleutel_vervalt", dagen(-10)]);
      expect(await werkt(sleutel)).toBe(200);
      const na = await cb.patch(`${basis}/ai-koppeling`, { versie, geldigheidDagen: 30, vervaltBevestigd: true });
      expect(na.json().stand).toBe("verlopen");
      expect(await werkt(sleutel)).toBe(401);
      // Daarna langer instellen maakt de oude sleutel niet weer geldig.
      await cb.patch(`${basis}/ai-koppeling`, { versie: na.json().versie, geldigheidDagen: 365 });
      expect(await werkt(sleutel)).toBe(401);
    });

    it("naar bewerken kan niet op dezelfde sleutel; naar lezen geldt direct (MCP-BEH-06)", async () => {
      await maakSleutel();
      expect((await cb.patch(`${basis}/ai-koppeling`, { versie: (await stand()).versie, niveau: "bewerken" })).statusCode).toBe(422);
      await db().execute(sql`update ai_koppeling set niveau = 'bewerken' where club_id = ${waterkant.clubId}::uuid`);
      const r = await cb.patch(`${basis}/ai-koppeling`, { versie: (await stand()).versie, niveau: "lezen" });
      expect(r.json().niveau).toBe("lezen");
    });

    const signalen = async () =>
      ((await cb.get(`${basis}/overzicht`)).json().signalen as { soort: string; regels: { naam: string; toelichting: string }[] }[]).filter((x) => x.soort.startsWith("ai_"));

    it("geeft een signaal als een beheerder vertrekt terwijl er een sleutel is (MCP-BEH-07)", async () => {
      const vertrekker = await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "technisch_coordinator", heleClub: true });
      const { koppeling } = await maakSleutel();
      expect(koppeling.vervangen).toBeNull();
      // Een ander bereik of een hogere rol is geen vertrek.
      await db().execute(sql`update staflid set clubrol = 'clubbeheerder', tc_hele_club = false where id = ${vertrekker.staflidId}::uuid`);
      expect(await signalen()).toEqual([]);
      const r = await cb.put(`${basis}/staf/${vertrekker.staflidId}/clubrol`, { clubrol: "geen", heleClub: false, lichtingIds: [] });
      if (r.statusCode >= 400) await db().execute(sql`update staflid set clubrol = 'geen' where id = ${vertrekker.staflidId}::uuid`);
      expect((await stand()).vervangen).toMatchObject({ staflidId: vertrekker.staflidId, rol: "clubbeheerder", sinds: vandaagNL() });
      expect(await signalen()).toMatchObject([{ soort: "ai_sleutel_vervangen", regels: [{ toelichting: expect.stringContaining("geen clubbeheerder meer") }] }]);
      expect((await maakSleutel()).koppeling.vervangen).toBeNull();
      expect(await signalen()).toEqual([]);
    });

    it("geeft vanaf 14 dagen vooraf een signaal, ook na verlopen (MCP-SLE-04)", async () => {
      await maakSleutel();
      await zetGemaakt(15, 30);
      expect(await signalen()).toEqual([]);
      await zetGemaakt(16, 30);
      expect(await signalen()).toMatchObject([{ soort: "ai_sleutel_verloopt", regels: [{ toelichting: expect.stringContaining("werkt tot en met") }] }]);
      await zetGemaakt(31, 30);
      expect(await signalen()).toMatchObject([{ soort: "ai_sleutel_verloopt", regels: [{ toelichting: expect.stringContaining("verlopen op") }] }]);
    });

    it("de nachtelijke taak legt verlopen één keer vast en zet de koppeling uit zonder de functie", async () => {
      await maakSleutel();
      await zetGemaakt(31, 30);
      await wisLogboek();
      for (let i = 0; i < 2; i++) await nachtelijkeTaak(pool, geheugenOpslag());
      expect((await logboek()).map((l) => [l.kanaal, l.actor, l.wijzigingen])).toEqual([["systeem", null, [{ veld: "sleutel", oud: "actief", nieuw: "verlopen" }]]]);
      const { sleutel } = await maakSleutel();
      await db().execute(sql`update abonnement set versie = 'selectie', status = 'actief' where club_id = ${waterkant.clubId}::uuid`);
      await nachtelijkeTaak(pool, geheugenOpslag());
      await db().execute(sql`update abonnement set versie = 'topklasse', status = 'pilot' where club_id = ${waterkant.clubId}::uuid`);
      expect(await werkt(sleutel)).toBe(401);
      expect((await stand()).stand).toBe("uit");
    });
  });

  describe("de MCP-server", () => {
    it("spreekt 2026-07-28 zonder sessie (MCP-TEC-02)", async () => {
      const { sleutel } = await maakSleutel();
      const d = (await mcp(sleutel, "server/discover")).json().result;
      expect(d.supportedVersions).toContain(MODERN);
      const r = await mcp(sleutel, "tools/list");
      expect(r.headers["mcp-session-id"]).toBeUndefined();
      const tools = r.json().result.tools as { name: string; title: string; annotations: { readOnlyHint: boolean }; inputSchema: { type: string }; outputSchema: { type: string } }[];
      expect(tools.map((t) => t.name)).toEqual(LEZEN.map((h) => h.naam));
      for (const t of tools) expect(t).toMatchObject({ title: expect.any(String), annotations: { readOnlyHint: true }, inputSchema: { type: "object" }, outputSchema: { type: "object" } });
      expect((await app.inject({ method: "GET", url: "/mcp", headers: { authorization: `Bearer ${sleutel}` } })).statusCode).toBe(405);
    });

    it("spreekt 2025-11-25: initialize, tools/list en tools/call (MCP-TEC-02)", async () => {
      const { sleutel } = await maakSleutel();
      const oud = async (method: string, params: unknown) => {
        const r = await app.inject({
          method: "POST",
          url: "/mcp",
          headers: { accept: "application/json, text/event-stream", "content-type": "application/json", authorization: `Bearer ${sleutel}`, ...(method === "initialize" ? {} : { "mcp-protocol-version": "2025-11-25" }) },
          payload: { jsonrpc: "2.0", id: 1, method, params },
        });
        expect(r.statusCode, r.body).toBe(200);
        const tekst = r.body.startsWith("{") ? r.body : r.body.split("\n").find((x) => x.startsWith("data: {"))!.slice(6);
        return JSON.parse(tekst).result;
      };
      expect(await oud("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } })).toMatchObject({ protocolVersion: "2025-11-25", serverInfo: { name: "langshetveld.nl" } });
      expect((await oud("tools/list", {})).tools).toHaveLength(LEZEN.length);
      expect((await oud("tools/call", { name: "club_context", arguments: {} })).structuredContent.club).toBe("v.v. De Waterkant");
    });

    it("houdt geen verbinding open voor meldingen", async () => {
      const { sleutel } = await maakSleutel();
      const r = await mcp(sleutel, "subscriptions/listen", { notifications: { toolsListChanged: true } });
      expect(r.json().error).toBeDefined();
    });

    it("geeft Nederlandse fouten (MCP-GEB-09)", async () => {
      const { sleutel } = await maakSleutel();
      const fout = async (naam: string, args: Record<string, unknown>) => {
        const u = await roep(sleutel, naam, args);
        expect(u.isError).toBe(true);
        return u.content[0]!.text;
      };
      expect(await fout("bestaat_niet", {})).toContain("bestaat niet");
      expect(await fout("speler_bekijken", {})).toContain("speler:");
      expect(await fout("speler_bekijken", { speler: "geen-id" })).toContain("Gebruik een id uit een eerder antwoord");
      expect(await fout("spelers_zoeken", { knvbRelatienummer: "GEHEIM1" })).not.toContain("GEHEIM1");
      expect(await fout("spelers_zoeken", { leeftijdscategorie: "JO9" })).toContain("Gebruik O7");
    });

    it("geeft de goede gegevens per handeling", async () => {
      const { sleutel } = await maakSleutel();
      expect((await goed(sleutel, "club_context")).seizoenen).toMatchObject([{ id: waterkant.seizoenId, naam: "2026-2027", status: "actief" }]);
      const zoek = await goed(sleutel, "spelers_zoeken", { zoek: "daan van", leeftijdscategorie: "O11", beschikbaarheid: "niet beschikbaar" });
      expect(zoek).toMatchObject({
        seizoen: { naam: "2026-2027" },
        totaal: 1,
        volgende: null,
        items: [{ id: waterkant.spelerId, naam: "Daan van der Berg W", geboortejaar: 2016, beschikbaarheid: "niet beschikbaar", teams: [{ team: { naam: "JO11-2" }, type: "vast", rugnummer: 7 }] }],
      });
      expect((await goed(sleutel, "speler_bekijken", { speler: waterkant.spelerId })).teamhistorie).toHaveLength(1);
      expect(await goed(sleutel, "team_bekijken", { team: waterkant.teamId })).toMatchObject({
        vasteSpelers: [{ naam: "Daan van der Berg W", rugnummer: 7 }],
        staf: [{ naam: "Sanne de Vries W", rol: "Coach" }],
        trainingen: [{ dag: "dinsdag", begintijd: "17:30", veld: { naam: "Veld 2" }, deelveld: "A" }],
      });
      expect((await goed(sleutel, "teams_lijst")).items).toMatchObject([{ naam: "JO11-2", coaches: [{ naam: "Sanne de Vries W" }] }]);
      expect((await goed(sleutel, "veldbezetting", { accommodatie: waterkant.accommodatieId })).trainingen).toMatchObject([{ team: { naam: "JO11-2" } }]);
      expect((await goed(sleutel, "analyse_bezetting", { categorie: "JO11" })).kerncijfers.teams).toBe(1);
      expect((await goed(sleutel, "analyse_doorstroom")).vergelekenMet).toBeNull();
      expect((await goed(sleutel, "lichtingen_lijst")).items[0].naam).toBe("Onderbouw");
      expect((await goed(sleutel, "spelvormen_lijst")).items).toHaveLength(1);
      expect((await goed(sleutel, "accommodaties_lijst")).items[0].velden[0].deelvelden).toEqual(["A", "B"]);
    });

    it("geeft lange lijsten in delen, met het totaal (MCP-GEB-10)", async () => {
      const { sleutel } = await maakSleutel();
      await db().insert(s.speler).values(Array.from({ length: 7 }, (_, i) => ({ clubId: waterkant.clubId, voornaam: "Test", achternaam: `Deel ${i}`, geboortejaar: 2012 })));
      const ids: string[] = [];
      let vanaf: number | null = 0;
      while (vanaf !== null) {
        const d: any = await goed(sleutel, "spelers_zoeken", { geboortejaar: 2012, vanaf, aantal: 3 });
        expect(d.totaal).toBe(7);
        ids.push(...d.items.map((x: { id: string }) => x.id));
        vanaf = d.volgende;
      }
      expect(new Set(ids).size).toBe(7);
      await db().execute(sql`delete from speler where geboortejaar = 2012`);
    });

    /** Elke handeling met invoer die in deze club iets oplevert. */
    const vragen = (c: Testclub): [string, Record<string, unknown>][] => [
      ["club_context", {}],
      ["overzicht", {}],
      ["spelers_zoeken", { status: "alle" }],
      ["speler_bekijken", { speler: c.spelerId }],
      ["teams_lijst", { status: "alle" }],
      ["team_bekijken", { team: c.teamId }],
      ["staf_lijst", {}],
      ["analyse_bezetting", {}],
      ["analyse_doorstroom", {}],
      ["spelvormen_lijst", {}],
      ["lichtingen_lijst", {}],
      ["accommodaties_lijst", {}],
      ["veldbezetting", { accommodatie: c.accommodatieId }],
    ];

    it("geen enkel antwoord bevat gegevens die niet naar de AI-app mogen (MCP-PRV-01)", async () => {
      const { sleutel } = await maakSleutel();
      expect(vragen(waterkant).map(([n]) => n)).toEqual(LEZEN.map((h) => h.naam));
      // Signalen over uitnodigingen, privacyverzoeken en bewaartermijnen: alleen het aantal.
      await db().execute(sql`update uitnodiging set status = 'verstuurd', verloopt_op = now() - interval '1 day'`);
      await db().execute(sql`update privacyverzoek set ontvangen_op = current_date - 28`);
      const verboden = /Ouder W|geblesseerd|2026-12-01|GEHEIM|geheim|@voorbeeld|0600000|foto|contact|lhv_club|token/i;
      for (const [naam, args] of vragen(waterkant)) {
        await goed(sleutel, naam, args);
        const r = await mcp(sleutel, "tools/call", { name: naam, arguments: args });
        expect(r.body, naam).not.toMatch(verboden);
      }
      const signalen = (await goed(sleutel, "overzicht")).signalen as { signaal: string; aantal: number; regels: unknown[] }[];
      for (const soort of ["uitnodiging_verlopen", "privacyverzoek_verloopt"]) {
        expect(signalen.find((x) => x.signaal === soort), soort).toMatchObject({ aantal: 1, regels: [] });
      }
      expect(signalen.filter((x) => x.signaal.startsWith("ai_"))).toEqual([]);
    });

    it("een sleutel geeft niets van een andere club (MCP-TEC-06)", async () => {
      const { sleutel } = await maakSleutel();
      const vreemd: [string, Record<string, unknown>][] = [
        ["speler_bekijken", { speler: oostkade.spelerId }],
        ["team_bekijken", { team: oostkade.teamId }],
        ["veldbezetting", { accommodatie: oostkade.accommodatieId }],
        ["spelers_zoeken", { team: oostkade.teamId }],
        ["analyse_bezetting", { lichting: oostkade.lichtingId }],
        ["analyse_bezetting", { team: oostkade.teamId }],
        ["analyse_doorstroom", { lichting: oostkade.lichtingId }],
        ...["overzicht", "spelers_zoeken", "teams_lijst", "staf_lijst", "analyse_bezetting", "analyse_doorstroom", "spelvormen_lijst", "lichtingen_lijst"].map(
          (n): [string, Record<string, unknown>] => [n, { seizoen: oostkade.seizoenId }],
        ),
      ];
      for (const [naam, args] of vreemd) {
        const u = await roep(sleutel, naam, args);
        expect(u.isError, `${naam} ${JSON.stringify(args)}`).toBe(true);
      }
      const eigen = [oostkade.clubId, oostkade.spelerId, oostkade.teamId, oostkade.staflidId, oostkade.seizoenId, "Oostkade", "Berg O", "Vries O"];
      for (const [naam, args] of vragen(waterkant)) {
        const tekst = JSON.stringify(await goed(sleutel, naam, args));
        for (const x of eigen) expect(tekst, naam).not.toContain(x);
      }
    });

    it("geanonimiseerde spelers komen er niet in, vertrokken spelers wel (5.1)", async () => {
      const { sleutel } = await maakSleutel();
      const [weg] = await db().insert(s.speler).values({ clubId: waterkant.clubId, geboortejaar: 2011, status: "geanonimiseerd", vertrekdatum: "2020-01-01", geanonimiseerdOp: new Date() }).returning();
      await db().insert(s.speler).values({ clubId: waterkant.clubId, voornaam: "Vera", achternaam: "Vertrokken", geboortejaar: 2011, status: "vertrokken", vertrekdatum: "2026-09-01" });
      expect((await goed(sleutel, "spelers_zoeken", { geboortejaar: 2011 })).totaal).toBe(0);
      expect((await goed(sleutel, "spelers_zoeken", { geboortejaar: 2011, status: "alle" })).items).toMatchObject([{ naam: "Vera Vertrokken", status: "vertrokken" }]);
      expect((await roep(sleutel, "speler_bekijken", { speler: weg!.id })).isError).toBe(true);
      await db().execute(sql`delete from speler where geboortejaar = 2011`);
    });

    it("legt vast wat er van spelers is gelezen, en dezelfde vraag binnen een uur één keer (MCP-LOG-02)", async () => {
      const { sleutel } = await maakSleutel();
      await wisLogboek();
      const zoek = { zoek: "Daan", leeftijdscategorie: "O11" };
      for (let i = 0; i < 2; i++) {
        await goed(sleutel, "spelers_zoeken", zoek);
        await goed(sleutel, "speler_bekijken", { speler: waterkant.spelerId });
        await goed(sleutel, "team_bekijken", { team: waterkant.teamId });
        // Zonder spelersnamen in het antwoord: geen regel.
        await goed(sleutel, "teams_lijst");
        await goed(sleutel, "spelers_zoeken", { geboortejaar: 1950 });
      }
      const l = await logboek();
      expect(l.map((x) => [x.actie, x.kanaal, x.actor, x.objecttype, x.speler_id])).toEqual([
        ["ingezien", "ai_koppeling", null, "club", null],
        ["ingezien", "ai_koppeling", null, "speler", waterkant.spelerId],
        ["ingezien", "ai_koppeling", null, "team", null],
      ]);
      expect(l[0]!.wijzigingen.map((w) => w.nieuw)).toEqual(["Spelers", ["seizoen 2026-2027", "status actief", "zoekterm", "O11"], 1]);
      expect(JSON.stringify(l)).not.toContain("Daan");
      // Een andere zoekterm is een andere vraag; na een uur telt dezelfde vraag opnieuw.
      await goed(sleutel, "spelers_zoeken", { ...zoek, zoek: "Berg" });
      expect(await logboek()).toHaveLength(4);
      await db().execute(sql`update logboek set tijd = tijd - interval '2 hours' where kanaal = 'ai_koppeling'`);
      await goed(sleutel, "spelers_zoeken", zoek);
      expect(await logboek()).toHaveLength(5);
      const s22 = (await cb.get(`${basis}/logboek?kanaal=ai_koppeling`)).json().items as { wie: { naam: string } }[];
      expect(s22[0]!.wie.naam).toBe("MCP-koppeling (clubsleutel)");
    });

    it("zet geen invoer, antwoorden of sleutels in de technische logs (MCP-LOG-04)", async () => {
      const { sleutel } = await maakSleutel();
      logregels = "";
      await roep(sleutel, "spelers_zoeken", { zoek: "Daan" });
      await app.inject({ method: "GET", url: "/v1/onbekend?zoek=Daan" });
      await roep(sleutel, "spelers_zoeken", { zoek: 5, raar: "Daan" });
      await mcp(sleutel, "onbekend/Daan", { x: "Daan" });
      await app.inject({ method: "GET", url: `/v1/onbekend/${sleutel}` });
      expect(logregels.length).toBeGreaterThan(0);
      expect(logregels).not.toMatch(/Daan|Berg/);
      expect(logregels).not.toContain(sleutel);
      expect(logregels).toContain("[clubsleutel]");
    });
  });
});
