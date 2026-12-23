/**
 * Fundament en menu Club (stap 3, besluiten B1–B5): rechtencontrole per rol en versie, foutstructuur,
 * gelijktijdig wijzigen, dubbele invoer, logboek en de routes van S07, S30, S31, S08, S26 en S27.
 * Draait tegen een echte PostgreSQL 16; zonder TEST_DATABASE_URL overgeslagen.
 */
import { randomUUID } from "node:crypto";
import SwaggerParser from "@apidevtools/swagger-parser";
import { ACTIES, RECHTEN, type Actie, type Beheerrol } from "@langshetveld/shared";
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

type Route = { method: string; url: string; actie?: string };

describe.skipIf(!TEST_DATABASE_URL)("API fundament en menu Club", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let oostkade: Testclub;
  let cb: Browser;
  let tc: Browser;
  let coach: Browser;
  const routes: Route[] = [];
  let basis: string;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(tdb.beheerDb, "v.v. De Waterkant", "Riverdam", "Waterkant");
    oostkade = await maakTestclub(tdb.beheerDb, "SV Oostkade", "Oostkade", "Oostkade");
    pool = maakPool(tdb.url);
    app = maakTestapp(pool);
    app.addHook("onRoute", (r) => {
      const methods = Array.isArray(r.method) ? r.method : [r.method];
      for (const method of methods) {
        if (method === "HEAD") continue;
        routes.push({ method, url: r.url, actie: (r.config as { actie?: string } | undefined)?.actie });
      }
    });
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    cb = (await ingelogdStaflid(app, tdb.beheerDb, waterkant.clubId, { clubrol: "clubbeheerder" })).browser;
    tc = (
      await ingelogdStaflid(app, tdb.beheerDb, waterkant.clubId, {
        clubrol: "technisch_coordinator",
        lichtingIds: [waterkant.lichtingId],
      })
    ).browser;
    coach = (await ingelogdStaflid(app, tdb.beheerDb, waterkant.clubId, { clubrol: "geen", teamId: waterkant.teamId })).browser;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  const clubroutes = () => routes.filter((r) => r.url.startsWith("/v1/clubs/:clubId"));

  /** Vult de parameters van een route met willekeurige sleutels; de club is De Waterkant. */
  const pad = (url: string) =>
    url.replace(":clubId", waterkant.clubId).replace(/:[A-Za-z]+/g, () => randomUUID());

  const doe = (b: Browser, r: Route) => b.verzoek(r.method as "GET", pad(r.url), r.method === "GET" || r.method === "DELETE" ? undefined : {});

  async function logregels(objecttype: string, objectId: string) {
    const r = await tdb.beheerDb.execute<{ actie: string; wijzigingen: unknown; actor_staflid_id: string | null }>(sql`
      select actie, wijzigingen, actor_staflid_id from logboek where objecttype = ${objecttype} and object_id = ${objectId}::uuid
      order by tijd`);
    return r.rows;
  }

  // --- Rechtenmatrix (API-01, B2e) ---------------------------------------------------------------

  describe("rechtenmatrix", () => {
    it("elke route van een club noemt een actie uit de matrix", () => {
      expect(clubroutes().length).toBeGreaterThan(20);
      for (const r of clubroutes()) {
        expect(r.actie, `${r.method} ${r.url}`).toBeDefined();
        expect(
          r.actie === "context" || r.actie === "team" || (ACTIES as string[]).includes(r.actie!),
          `${r.method} ${r.url}: ${r.actie}`,
        ).toBe(true);
      }
    });

    it("elke rol krijgt per route het antwoord dat bij de matrix hoort", async () => {
      const rollen: [Beheerrol, Browser][] = [
        ["clubbeheerder", cb],
        ["technisch_coordinator", tc],
      ];
      for (const r of clubroutes()) {
        const naam = `${r.method} ${r.url}`;
        // W2: routes van een team controleren het team zelf; een onbekend team of onbekende wedstrijd is
        // voor iedereen niet gevonden (of eerst een ongeldig verzoek). De rechten per teamrol staan in wedstrijden.test.ts.
        if (r.actie === "team") {
          for (const [rol, b] of [...rollen, ["coach", coach] as const]) {
            const res = await doe(b, r);
            expect([400, 404], `${rol} ${naam}: ${res.body}`).toContain(res.statusCode);
          }
          continue;
        }
        for (const [rol, b] of rollen) {
          const res = await doe(b, r);
          if (r.actie === "context") {
            expect(res.statusCode, `${rol} ${naam}`).toBe(200);
            continue;
          }
          const recht = RECHTEN[r.actie as Actie][rol];
          if (recht === "nee") {
            expect([res.statusCode, res.json().fout], `${rol} ${naam}`).toEqual([403, "geen_recht"]);
          } else {
            expect(res.statusCode, `${rol} ${naam}: ${res.body}`).not.toBe(403);
            expect(res.statusCode, `${rol} ${naam}: ${res.body}`).toBeLessThan(500);
          }
        }
        // BEH-ID-12: zonder clubrol geen beheermodule, alleen de context.
        const res = await doe(coach, r);
        if (r.actie === "context") expect(res.statusCode, `coach ${naam}`).toBe(200);
        else expect([res.statusCode, res.json().fout], `coach ${naam}`).toEqual([403, "geen_toegang_beheer"]);
      }
    }, 60_000);

    it("een andere club of een ongeldige sleutel in het pad is niet gevonden (S35)", async () => {
      expect((await cb.get(`/v1/clubs/${oostkade.clubId}/club`)).statusCode).toBe(404);
      expect((await cb.get(`/v1/clubs/${randomUUID()}/club`)).statusCode).toBe(404);
      const r = await cb.get(`/v1/clubs/geen-uuid/club`);
      expect(r.statusCode).toBe(404);
      expect(r.json()).toEqual({ fout: "niet_gevonden", melding: "Deze pagina bestaat niet (meer)." });
      expect((await cb.get(`${basis}/accommodaties/geen-uuid/bezetting`)).statusCode).toBe(404);
    });

    it("de context geeft functies en rechten per gebruiker (API-08)", async () => {
      const ctx = (await tc.get(`${basis}/context`)).json();
      expect(ctx).toMatchObject({
        clubrol: "technisch_coordinator",
        club: { naam: "v.v. De Waterkant" },
        actiefSeizoen: { naam: "2026-2027", status: "actief" },
      });
      expect(ctx.functies).toContain("analyse");
      expect(ctx.rechten).toMatchObject({ "club.wijzigen": "nee", "team.inzien": "bereik", "lichting.inzien": "ja" });
      expect((await coach.get(`${basis}/context`)).json()).toMatchObject({ clubrol: "geen", rechten: {} });
    });

    it("een functie buiten de versie geeft functie_niet_in_versie (API-08)", async () => {
      await tdb.beheerDb.execute(sql`update abonnement set versie = 'aftrap', status = 'actief' where club_id = ${waterkant.clubId}`);
      try {
        // Eigen clubkleuren zitten niet in Aftrap; de technisch coördinator ook niet.
        const kleur = await cb.patch(`${basis}/club/huisstijl`, { versie: "1", kleur1: "#1E4FA0" });
        expect([kleur.statusCode, kleur.json().fout]).toEqual([403, "functie_niet_in_versie"]);
        const l = await tc.get(`${basis}/lichtingen`);
        expect([l.statusCode, l.json().fout]).toEqual([403, "functie_niet_in_versie"]);
        expect((await cb.get(`${basis}/context`)).json().rechten).toMatchObject({ "club.kleuren": "niet_in_versie", "club.wijzigen": "ja" });
        // Een uitzondering gaat voor op de versie (4.12).
        await tdb.beheerDb.insert(s.abonnementUitzondering).values({
          clubId: waterkant.clubId,
          functieCode: "huisstijl.kleuren",
          stand: "aan",
          reden: "Proef",
        });
        expect((await cb.get(`${basis}/context`)).json().rechten["club.kleuren"]).toBe("ja");
      } finally {
        await tdb.beheerDb.execute(sql`update abonnement set versie = 'topklasse', status = 'pilot' where club_id = ${waterkant.clubId}`);
        await tdb.beheerDb.execute(sql`delete from abonnement_uitzondering where club_id = ${waterkant.clubId} and functie_code = 'huisstijl.kleuren'`);
      }
    });
  });

  // --- Foutstructuur, versies en dubbele invoer (B3, B5) -----------------------------------------

  describe("foutstructuur, versies en dubbele invoer", () => {
    it("ongeldige invoer geeft veldfouten met Nederlandse meldingen (API-05)", async () => {
      const r = await cb.patch(`${basis}/club`, { versie: "1", naam: "", onbekend: 1 });
      expect(r.statusCode).toBe(400);
      expect(r.json()).toMatchObject({ fout: "ongeldig", melding: "Controleer de gemarkeerde velden" });
      expect(r.json().velden).toEqual(
        expect.arrayContaining([
          { veld: "naam", code: "verplicht", melding: "Vul dit veld in" },
          expect.objectContaining({ veld: "onbekend", code: "onbekend_veld" }),
        ]),
      );
    });

    it("wijzigen met een oude versie geeft 409 met de actuele gegevens (B5)", async () => {
      const oud = (await cb.get(`${basis}/club`)).json();
      const eerste = await cb.patch(`${basis}/club`, { versie: oud.versie, korteNaam: "Waterkant" });
      expect(eerste.statusCode).toBe(200);
      expect(eerste.json().versie).not.toBe(oud.versie);
      const tweede = await cb.patch(`${basis}/club`, { versie: oud.versie, korteNaam: "Kade" });
      expect(tweede.statusCode).toBe(409);
      expect(tweede.json()).toMatchObject({
        fout: "gewijzigd_door_ander",
        melding: "Iemand anders heeft dit intussen gewijzigd",
        actueel: { korteNaam: "Waterkant" },
      });
    });

    it("een herhaald verzoek met dezelfde Idempotency-Key maakt niets dubbel (B5d)", async () => {
      const sleutel = randomUUID();
      const h = { "idempotency-key": sleutel };
      const a = await cb.verzoek("POST", `${basis}/accommodaties`, { naam: "Sportpark Dubbel" }, h);
      const b = await cb.verzoek("POST", `${basis}/accommodaties`, { naam: "Sportpark Dubbel" }, h);
      expect(a.statusCode).toBe(201);
      expect(b.statusCode).toBe(201);
      expect(b.headers["idempotent-replayed"]).toBe("true");
      expect(b.json().id).toBe(a.json().id);
      const n = await tdb.beheerDb.execute<{ n: number }>(sql`select count(*)::int as n from accommodatie where naam = 'Sportpark Dubbel'`);
      expect(n.rows[0]!.n).toBe(1);
      // Dezelfde sleutel voor een ander verzoek mag niet.
      const c = await cb.verzoek("POST", `${basis}/lichtingen`, { naam: "X", categorieen: [{ categorie: "G" }] }, h);
      expect(c.statusCode).toBe(422);
      // Een mislukt verzoek geeft de sleutel weer vrij.
      const k2 = { "idempotency-key": randomUUID() };
      expect((await cb.verzoek("POST", `${basis}/accommodaties`, { naam: "" }, k2)).statusCode).toBe(400);
      expect((await cb.verzoek("POST", `${basis}/accommodaties`, { naam: "Sportpark Twee" }, k2)).statusCode).toBe(201);
    });

    it("de OpenAPI-specificatie ontstaat en is geldig (API-06)", async () => {
      const r = await cb.get("/v1/openapi.json");
      expect(r.statusCode).toBe(200);
      const spec = r.json();
      expect(spec.openapi).toMatch(/^3\./);
      expect(Object.keys(spec.paths)).toEqual(expect.arrayContaining(["/v1/clubs/{clubId}/club", "/v1/clubs/{clubId}/spelvormen"]));
      await SwaggerParser.validate(structuredClone(spec));
    });
  });

  // --- S07, S30, S31 -----------------------------------------------------------------------------

  describe("clubgegevens, huisstijl en instellingen", () => {
    it("toont clubgegevens met clubbeheerders en versie (S07)", async () => {
      const c = (await cb.get(`${basis}/club`)).json();
      expect(c).toMatchObject({ naam: "v.v. De Waterkant", plaats: "Riverdam", abonnement: { versie: "topklasse", status: "pilot" } });
      expect(c.clubbeheerders.map((b: { email: string }) => b.email)).toContain("sanne.waterkant@voorbeeld.nl");
    });

    it("een clubnaam die al bestaat geeft een melding bij het veld (S07)", async () => {
      const { versie } = (await cb.get(`${basis}/club`)).json();
      const r = await cb.patch(`${basis}/club`, { versie, naam: "SV Oostkade" });
      expect(r.statusCode).toBe(422);
      expect(r.json().velden).toEqual([{ veld: "naam", code: "bestaat_al", melding: "Er is al een club met deze naam" }]);
    });

    it("legt alleen de gewijzigde velden vast in het logboek (S07, B5b)", async () => {
      const { versie } = (await cb.get(`${basis}/club`)).json();
      const r = await cb.patch(`${basis}/club`, { versie, naam: "v.v. De Waterkant", plaats: "Riverdam-Zuid" });
      expect(r.json()).toMatchObject({ naam: "v.v. De Waterkant", plaats: "Riverdam-Zuid" });
      const regels = await logregels("club", waterkant.clubId);
      expect(regels.at(-1)).toMatchObject({ actie: "gewijzigd", wijzigingen: [{ veld: "plaats", oud: "Riverdam", nieuw: "Riverdam-Zuid" }] });
      expect(regels.at(-1)!.actor_staflid_id).not.toBeNull();
    });

    it("wijzigt en herstelt clubkleuren (S30)", async () => {
      const h = (await cb.get(`${basis}/club/huisstijl`)).json();
      expect((await cb.patch(`${basis}/club/huisstijl`, { versie: h.versie, kleur1: "blauw" })).statusCode).toBe(400);
      const r = await cb.patch(`${basis}/club/huisstijl`, { versie: h.versie, kleur1: "#1E4FA0", kleur2: "#0E2350", kleur3: "#F2C230" });
      expect(r.json()).toMatchObject({ kleur1: "#1E4FA0", kleur3: "#F2C230" });
      const terug = await cb.patch(`${basis}/club/huisstijl`, { versie: r.json().versie, kleur1: null, kleur2: null, kleur3: null });
      expect(terug.json()).toMatchObject({ kleur1: null, kleur2: null, kleur3: null });
    });

    it("toont de gevolgen van een kortere bewaartermijn en zet foto's uit (S31)", async () => {
      await tdb.beheerDb.insert(s.speler).values([
        { clubId: waterkant.clubId, voornaam: "Oud", achternaam: "Vertrokken", geboortejaar: 2000, status: "vertrokken", vertrekdatum: "2025-10-01" },
        { clubId: waterkant.clubId, voornaam: "Recent", achternaam: "Vertrokken", geboortejaar: 2001, status: "vertrokken", vertrekdatum: "2026-11-01" },
      ]);
      const g = (await cb.get(`${basis}/club/instellingen/bewaartermijn-gevolgen?bewaartermijnSeizoenen=1`)).json();
      expect(g.eerder).toBe(2);
      expect(g.binnen30Dagen).toBeGreaterThanOrEqual(1);
      expect((await cb.get(`${basis}/club/instellingen/bewaartermijn-gevolgen?bewaartermijnSeizoenen=3`)).json().eerder).toBe(0);

      const i = (await cb.get(`${basis}/club/instellingen`)).json();
      const aan = await cb.patch(`${basis}/club/instellingen`, { versie: i.versie, profielfotosSpelers: true });
      const uit = await cb.patch(`${basis}/club/instellingen`, {
        versie: aan.json().versie,
        profielfotosSpelers: false,
        bewaartermijnSeizoenen: 1,
        evaluatiesZichtbaarVoor: ["coach", "coach", "trainer"],
      });
      expect(uit.json()).toMatchObject({ profielfotosSpelers: false, bewaartermijnSeizoenen: 1, evaluatiesZichtbaarVoor: ["coach", "trainer"] });
      const c = await tdb.beheerDb.execute<{ uit: Date | null }>(sql`select profielfotos_uit_sinds as uit from club where id = ${waterkant.clubId}`);
      expect(c.rows[0]!.uit).not.toBeNull();
      expect((await cb.patch(`${basis}/club/instellingen`, { versie: uit.json().versie, bewaartermijnSeizoenen: 4 })).statusCode).toBe(400);
      const regels = await logregels("clubinstellingen", waterkant.clubId);
      expect(regels.at(-1)!.wijzigingen).toEqual(
        expect.arrayContaining([{ veld: "bewaartermijnSeizoenen", oud: 2, nieuw: 1 }]),
      );
    });
  });

  // --- S08 ---------------------------------------------------------------------------------------

  describe("accommodaties en velden (S08)", () => {
    it("maakt een accommodatie met velden en deelvelden", async () => {
      const a = await cb.post(`${basis}/accommodaties`, { naam: "Sportpark De Kade", straat: "Kadeweg", huisnummer: "12", plaats: "Riverdam" });
      expect(a.statusCode, a.body).toBe(201);
      const id = a.json().id;
      const v = await cb.post(`${basis}/accommodaties/${id}/velden`, { naam: "Veld 3", ondergrond: "natuurgras", afmeting: "heel", verlichting: false, opdeling: "kwarten" });
      expect(v.statusCode, v.body).toBe(201);
      expect(v.json()).toMatchObject({ positieX: 0, positieY: 0, deelvelden: [{ naam: "3A" }, { naam: "3B" }, { naam: "3C" }, { naam: "3D" }] });
      const dubbel = await cb.post(`${basis}/accommodaties/${id}/velden`, { naam: "veld 3", ondergrond: "kunstgras", afmeting: "half", verlichting: true });
      expect(dubbel.json().velden).toEqual([{ veld: "naam", code: "bestaat_al", melding: "Deze accommodatie heeft al een veld met deze naam" }]);
      const p = await cb.put(`${basis}/accommodaties/${id}/plattegrond`, { velden: [{ id: v.json().id, positieX: 0.5, positieY: 0.25, draaiing: 90 }] });
      expect(p.json().velden[0]).toMatchObject({ positieX: 0.5, positieY: 0.25, draaiing: 90 });
      expect((await cb.put(`${basis}/accommodaties/${id}/plattegrond`, { velden: [{ id: v.json().id, positieX: 2, positieY: 0, draaiing: 45 }] })).statusCode).toBe(400);
      expect((await cb.delete(`${basis}/accommodaties/${id}/velden/${v.json().id}`)).statusCode).toBe(204);
    });

    it("een veld of opdeling met vaste trainingen kan niet weg; de melding noemt de teams", async () => {
      const a = waterkant.accommodatieId;
      const weg = await cb.delete(`${basis}/accommodaties/${a}/velden/${waterkant.veldId}`);
      expect(weg.statusCode).toBe(409);
      expect(weg.json()).toMatchObject({ fout: "in_gebruik", teams: ["JO11-2"] });
      const veld = (await cb.get(`${basis}/accommodaties`)).json().items.find((x: { id: string }) => x.id === a).velden[0];
      const opdeling = await cb.patch(`${basis}/accommodaties/${a}/velden/${waterkant.veldId}`, { versie: veld.versie, opdeling: "niet" });
      expect(opdeling.statusCode).toBe(409);
      // Van helften naar kwarten mag: deelveld A blijft bestaan.
      const kwarten = await cb.patch(`${basis}/accommodaties/${a}/velden/${waterkant.veldId}`, { versie: veld.versie, opdeling: "kwarten" });
      expect(kwarten.json()).toMatchObject({ opdeling: "kwarten" });
      const archief = await cb.post(`${basis}/accommodaties/${a}/archiveren`);
      expect(archief.json()).toMatchObject({ fout: "in_gebruik" });
    });

    it("de bezetting markeert overlappende trainingen (S08)", async () => {
      await tdb.beheerDb.insert(s.vasteTraining).values({
        clubId: waterkant.clubId,
        teamId: waterkant.teamId,
        dag: 2,
        begintijd: "18:00",
        eindtijd: "19:00",
        veldId: waterkant.veldId,
        deelveld: null,
      });
      const b = (await cb.get(`${basis}/accommodaties/${waterkant.accommodatieId}/bezetting`)).json();
      expect(b.seizoen.naam).toBe("2026-2027");
      expect(b.blokken).toHaveLength(2);
      expect(b.blokken.every((x: { conflict: boolean; teamnaam: string }) => x.conflict && x.teamnaam === "JO11-2")).toBe(true);
      expect(b.blokken[0]).toMatchObject({ dag: 2, begintijd: "17:30", eindtijd: "18:45", deelveld: "A" });
    });
  });

  // --- S26 ---------------------------------------------------------------------------------------

  describe("spelvormen (S26)", () => {
    const vorm8 = { spelvorm: 8, periodes: 2, minutenPerPeriode: 30, timeOut: true, wisselregel: "doorlopend", veldafmeting: "half" } as const;

    it("toont per categorie de spelvorm met het aantal actieve teams", async () => {
      const r = (await tc.get(`${basis}/spelvormen`)).json();
      expect(r.seizoen.naam).toBe("2026-2027");
      expect(r.items.find((x: { naam: string }) => x.naam === "O11")).toMatchObject({ ...vorm8, bron: "knvb", actieveTeams: 1 });
      expect(r.knvb).toEqual({ huidig: null, nieuwer: null });
    });

    it("wijzigt een regel en desgevraagd de bestaande teams, behalve teams met Afwijkend", async () => {
      const [afwijkend] = await tdb.beheerDb
        .insert(s.team)
        .values({ clubId: waterkant.clubId, seizoenId: waterkant.seizoenId, categorie: "MO", leeftijdsklasse: 11, volgnummer: 1, ...vorm8, spelvormAfwijkend: true })
        .returning();
      const regel = (await cb.get(`${basis}/spelvormen`)).json().items.find((x: { naam: string }) => x.naam === "O11");
      const fout = await cb.patch(`${basis}/spelvormen/${regel.id}`, { versie: regel.versie, wisselregel: "maximaal" });
      expect([fout.statusCode, fout.json().velden[0].veld]).toEqual([422, "maxWissels"]);
      const r = await cb.patch(`${basis}/spelvormen/${regel.id}`, { versie: regel.versie, minutenPerPeriode: 35, ookBestaandeTeams: true });
      expect(r.json()).toMatchObject({ regel: { minutenPerPeriode: 35, bron: "aangepast" }, aangepasteTeams: 1 });
      const teams = await tdb.beheerDb.execute<{ id: string; m: number }>(sql`
        select id, minuten_per_periode as m from team where id in (${waterkant.teamId}::uuid, ${afwijkend!.id}::uuid)`);
      expect(Object.fromEntries(teams.rows.map((t) => [t.id, t.m]))).toEqual({ [waterkant.teamId]: 35, [afwijkend!.id]: 30 });
      expect((await logregels("team", waterkant.teamId)).at(-1)).toMatchObject({ wijzigingen: [{ veld: "minutenPerPeriode", oud: 30, nieuw: 35 }] });
    });

    it("herstelt naar de KNVB-standaard en biedt een nieuwere standaard aan", async () => {
      expect((await cb.post(`${basis}/spelvormen/herstellen`, {})).json()).toMatchObject({ fout: "geen_knvb_standaard" });
      const [std] = await tdb.beheerDb.insert(s.knvbStandaard).values({ seizoen: "2025-2026", status: "gepubliceerd", gepubliceerdOp: new Date() }).returning();
      await tdb.beheerDb.insert(s.knvbStandaardRegel).values({ knvbStandaardId: std!.id, categorie: "O11", ...vorm8 });
      await tdb.beheerDb.execute(sql`update seizoen set knvb_standaard_id = ${std!.id} where id = ${waterkant.seizoenId}`);
      const h = await cb.post(`${basis}/spelvormen/herstellen`, {});
      expect(h.json()).toEqual({ bijgewerkt: 1, aangepasteTeams: 0 });
      const regel = (await cb.get(`${basis}/spelvormen`)).json().items.find((x: { naam: string }) => x.naam === "O11");
      expect(regel).toMatchObject({ minutenPerPeriode: 30, bron: "knvb" });

      const [nieuw] = await tdb.beheerDb.insert(s.knvbStandaard).values({ seizoen: "2026-2027", status: "gepubliceerd", gepubliceerdOp: new Date() }).returning();
      await tdb.beheerDb.insert(s.knvbStandaardRegel).values({ knvbStandaardId: nieuw!.id, categorie: "O11", ...vorm8, minutenPerPeriode: 25 });
      const knvb = (await cb.get(`${basis}/spelvormen`)).json().knvb;
      expect(knvb).toMatchObject({ huidig: { seizoen: "2025-2026" }, nieuwer: { seizoen: "2026-2027", verschillen: [{ categorie: "O11", nieuw: { minutenPerPeriode: 25 } }] } });
      const o = await cb.post(`${basis}/spelvormen/knvb-overnemen`, { standaardId: nieuw!.id, categorieen: ["O11"], ookBestaandeTeams: true });
      expect(o.json()).toEqual({ bijgewerkt: 1, aangepasteTeams: 1 });
      expect((await cb.get(`${basis}/spelvormen`)).json().knvb).toMatchObject({ huidig: { seizoen: "2026-2027" }, nieuwer: null });
    });

    it("een veteranencategorie krijgt de spelvorm van Heren en is niet te archiveren met actieve teams", async () => {
      const v = await cb.post(`${basis}/veteranencategorieen`, { naam: "Heren 45+" });
      expect(v.statusCode, v.body).toBe(201);
      expect((await cb.post(`${basis}/veteranencategorieen`, { naam: "heren 45+" })).json().velden[0].code).toBe("bestaat_al");
      const items = (await cb.get(`${basis}/spelvormen`)).json().items;
      expect(items.find((x: { naam: string }) => x.naam === "Heren 45+")).toMatchObject({ spelvorm: 11, veteranencategorieId: v.json().id });
      await tdb.beheerDb.insert(s.team).values({
        clubId: waterkant.clubId,
        seizoenId: waterkant.seizoenId,
        categorie: "veteranen",
        veteranencategorieId: v.json().id,
        volgnummer: 1,
        ...vorm8,
      });
      const a = await cb.post(`${basis}/veteranencategorieen/${v.json().id}/archiveren`);
      expect(a.json()).toMatchObject({ fout: "in_gebruik", teams: ["Heren 45+ 1"] });
      const hernoemd = await cb.patch(`${basis}/veteranencategorieen/${v.json().id}`, { versie: v.json().versie, naam: "Heren 40+" });
      expect(hernoemd.json()).toMatchObject({ naam: "Heren 40+", actieveTeams: 1 });
    });

    it("zet een nieuwe veteranencategorie meteen in de gekozen lichtingen", async () => {
      const l = (await cb.get(`${basis}/lichtingen`)).json().items.find((x: { id: string }) => x.id === waterkant.lichtingId);
      const v = await cb.post(`${basis}/veteranencategorieen`, { naam: "Heren 50+", lichtingIds: [l.id, l.id] });
      expect(v.statusCode, v.body).toBe(201);
      const na = (await cb.get(`${basis}/lichtingen`)).json().items.find((x: { id: string }) => x.id === l.id);
      expect(na.categorieen).toContainEqual({ categorie: "veteranen", leeftijdsklasse: null, veteranencategorieId: v.json().id, naam: "Heren 50+" });
      expect(na.categorieen).toHaveLength(l.categorieen.length + 1);
      expect(na.versie).not.toBe(l.versie);
      const oud = l.categorieen.map((c: { naam: string }) => c.naam);
      expect((await logregels("lichting", l.id)).at(-1)).toMatchObject({ wijzigingen: [{ veld: "categorieen", oud, nieuw: [...oud, "Heren 50+"] }] });

      // Een lichting van een andere club: niets wordt opgeslagen.
      const vreemd = await cb.post(`${basis}/veteranencategorieen`, { naam: "Heren 60+", lichtingIds: [oostkade.lichtingId] });
      expect([vreemd.statusCode, vreemd.json().velden[0].veld]).toEqual([422, "lichtingIds"]);
      const namen = (await cb.get(`${basis}/spelvormen`)).json().veteranencategorieen.map((x: { naam: string }) => x.naam);
      expect(namen).toContain("Heren 50+");
      expect(namen).not.toContain("Heren 60+");
      // Opruimen: de tests van Lichtingen hieronder verwachten de begintoestand.
      await tdb.beheerDb.execute(sql`delete from lichting_categorie where veteranencategorie_id = ${v.json().id}::uuid`);
    });

    it("een afgesloten seizoen is alleen-lezen", async () => {
      const [oud] = await tdb.beheerDb
        .insert(s.seizoen)
        .values({ clubId: waterkant.clubId, naam: "2025-2026", startdatum: "2025-07-01", einddatum: "2026-06-30", status: "afgesloten" })
        .returning();
      const [sv] = await tdb.beheerDb.insert(s.spelvorm).values({ clubId: waterkant.clubId, seizoenId: oud!.id, categorie: "O11", ...vorm8 }).returning();
      const lijst = (await cb.get(`${basis}/spelvormen?seizoen=${oud!.id}`)).json();
      expect(lijst.seizoen.status).toBe("afgesloten");
      const r = await cb.patch(`${basis}/spelvormen/${sv!.id}`, { versie: lijst.items[0].versie, minutenPerPeriode: 20 });
      expect([r.statusCode, r.json().fout]).toEqual([409, "seizoen_afgesloten"]);
      expect((await cb.get(`${basis}/seizoenen`)).json().items.map((x: { naam: string }) => x.naam)).toEqual(["2026-2027", "2025-2026"]);
    });
  });

  // --- S27 ---------------------------------------------------------------------------------------

  describe("lichtingen (S27)", () => {
    it("toont lichtingen; de technisch coördinator ziet aantallen alleen binnen zijn bereik", async () => {
      const g = await cb.post(`${basis}/lichtingen`, { naam: "G-voetbal", categorieen: [{ categorie: "G" }] });
      expect(g.statusCode).toBe(201);
      await tdb.beheerDb.insert(s.team).values({ clubId: waterkant.clubId, seizoenId: waterkant.seizoenId, categorie: "G", volgnummer: 1, ...{ spelvorm: 8, periodes: 2, minutenPerPeriode: 30, timeOut: true, wisselregel: "doorlopend", veldafmeting: "half" } });
      const beheerder = (await cb.get(`${basis}/lichtingen`)).json().items;
      const coordinator = (await tc.get(`${basis}/lichtingen`)).json().items;
      const tel = (items: { naam: string; teams: number }[], naam: string) => items.find((x) => x.naam === naam)!.teams;
      expect([tel(beheerder, "Onderbouw"), tel(beheerder, "G-voetbal")]).toEqual([1, 1]);
      expect([tel(coordinator, "Onderbouw"), tel(coordinator, "G-voetbal")]).toEqual([1, 0]);
      expect(beheerder.find((x: { naam: string }) => x.naam === "Onderbouw")).toMatchObject({
        spelers: 1,
        categorieen: [{ naam: "JO11" }],
      });
      expect(beheerder.find((x: { naam: string }) => x.naam === "Onderbouw").technischCoordinatoren.length).toBeGreaterThanOrEqual(1);
    });

    it("wijzigt categorieën, controleert namen en het enige bereik", async () => {
      const dubbel = await cb.post(`${basis}/lichtingen`, { naam: "onderbouw", categorieen: [{ categorie: "G" }] });
      expect(dubbel.json().velden[0]).toMatchObject({ veld: "naam", code: "bestaat_al" });
      expect((await cb.post(`${basis}/lichtingen`, { naam: "Leeg", categorieen: [] })).statusCode).toBe(400);
      expect((await cb.post(`${basis}/lichtingen`, { naam: "Te jong", categorieen: [{ categorie: "JO", leeftijdsklasse: 6 }] })).statusCode).toBe(400);

      const l = (await cb.get(`${basis}/lichtingen`)).json().items.find((x: { naam: string }) => x.naam === "Onderbouw");
      const w = await cb.patch(`${basis}/lichtingen/${l.id}`, {
        versie: l.versie,
        categorieen: [
          { categorie: "JO", leeftijdsklasse: 11 },
          { categorie: "MO", leeftijdsklasse: 11 },
          { categorie: "JO", leeftijdsklasse: 11 },
        ],
      });
      expect(w.json().categorieen.map((c: { naam: string }) => c.naam)).toEqual(["JO11", "MO11"]);
      expect((await logregels("lichting", l.id)).at(-1)).toMatchObject({ wijzigingen: [{ veld: "categorieen", oud: ["JO11"], nieuw: ["JO11", "MO11"] }] });

      // De technisch coördinator heeft alleen Onderbouw als bereik (4.11).
      const a = await cb.post(`${basis}/lichtingen/${l.id}/archiveren`);
      expect([a.statusCode, a.json().fout]).toEqual([422, "enige_bereik"]);
    });

    it("de standaardindeling is alleen voor een club zonder lichtingen", async () => {
      expect((await cb.post(`${basis}/lichtingen/standaardindeling`)).statusCode).toBe(409);
      const oost = await ingelogdStaflid(app, tdb.beheerDb, oostkade.clubId, { clubrol: "clubbeheerder" });
      await tdb.beheerDb.execute(sql`delete from staflid_lichting where club_id = ${oostkade.clubId}`);
      await tdb.beheerDb.execute(sql`delete from lichting where club_id = ${oostkade.clubId}`);
      const r = await oost.browser.post(`/v1/clubs/${oostkade.clubId}/lichtingen/standaardindeling`);
      expect(r.statusCode).toBe(201);
      const namen = r.json().items.map((x: { naam: string; categorieen: { naam: string }[] }) => [x.naam, x.categorieen.length]);
      expect(namen).toEqual(expect.arrayContaining([["Onderbouw", 12], ["Bovenbouw", 14], ["Senioren", 4]]));
    });
  });
});
