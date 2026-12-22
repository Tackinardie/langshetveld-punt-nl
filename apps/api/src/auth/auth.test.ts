/**
 * Inlogmodule van begin tot eind via de API (stap 2): uitnodiging en activeren (S02), tweestap
 * instellen (S04), inloggen met blokkade (S01, A4), tweestapscode en herstelcode (S34), apparaat
 * onthouden, contextkeuze (S05), wachtwoord vergeten (S03), Mijn profiel (S21) en het logboek (S22).
 * Draait tegen een echte PostgreSQL 16; zonder TEST_DATABASE_URL overgeslagen.
 */
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { maakPool } from "../db/verbinding.js";
import {
  Browser,
  mailsAan,
  maakActiefAccount,
  maakTestapp,
  sleutelUitMail,
  zetUitnodigingssleutel,
} from "../test/auth.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";
import { maakSleutel } from "./geheimen.js";
import { codeVoor } from "./tweestap.js";

describe.skipIf(!TEST_DATABASE_URL)("inlogmodule (stap 2)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let waterkant: Testclub;
  let oostkade: Testclub;

  const SANNE = "sanne.waterkant@voorbeeld.nl";
  const WACHTWOORD = "Kaas-is-lekker-op-zaterdag";
  const uitnodiging = maakSleutel();
  let geheim = "";
  let herstelcodes: string[] = [];
  let ip = 1;
  /** Elke browser een eigen IP-adres, zodat de limiet per IP-adres de tests niet raakt. */
  const browser = () => new Browser(app, `10.0.0.${ip++}`);

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    pool = maakPool(tdb.url);
    app = maakTestapp(pool);
    waterkant = await maakTestclub(tdb.beheerDb, "v.v. De Waterkant", "Riverdam", "Waterkant");
    oostkade = await maakTestclub(tdb.beheerDb, "SV Oostkade", "Riverdam", "Oostkade");
    await zetUitnodigingssleutel(tdb.beheerDb, waterkant.staflidId, uitnodiging);
  });

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  async function aantalLogboek(clubId: string, actie: string): Promise<number> {
    const r = await tdb.beheer.query<{ n: number }>(
      "select count(*)::int as n from logboek where club_id = $1 and actie = $2",
      [clubId, actie],
    );
    return r.rows[0]!.n;
  }

  describe("beveiliging van verzoeken (A8f)", () => {
    it("weigert een wijzigend verzoek zonder Origin van de eigen front-end", async () => {
      const zonder = await app.inject({ method: "POST", url: "/v1/auth/inloggen", payload: { email: SANNE, wachtwoord: "x" } });
      expect(zonder.statusCode).toBe(403);
      const ander = await app.inject({
        method: "POST",
        url: "/v1/auth/inloggen",
        headers: { origin: "https://kwaadwillend.example" },
        payload: { email: SANNE, wachtwoord: "x" },
      });
      expect(ander.statusCode).toBe(403);
    });

    it("accepteert alleen JSON", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/v1/auth/inloggen",
        headers: { origin: "http://localhost:5173", "content-type": "text/plain" },
        payload: "email=x",
      });
      expect(res.statusCode).toBe(415);
    });
  });

  describe("uitnodiging en activeren (S02)", () => {
    it("toont club en rollen bij een geldige uitnodiging", async () => {
      const res = await browser().post("/v1/auth/uitnodiging", { sleutel: uitnodiging });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({
        status: "geldig",
        email: SANNE,
        club: { naam: "v.v. De Waterkant" },
        rollen: [{ rol: "Clubbeheerder" }, { rol: "Coach", bij: "JO11-2" }],
      });
    });

    it("een onbekende sleutel is onbekend", async () => {
      expect((await browser().post("/v1/auth/uitnodiging", { sleutel: maakSleutel() })).json()).toEqual({ status: "onbekend" });
    });

    it("weigert een zwak wachtwoord en activeren zonder akkoord", async () => {
      const b = browser();
      const zwak = await b.post("/v1/auth/uitnodiging/activeren", {
        sleutel: uitnodiging,
        voornaam: "Sanne",
        achternaam: "de Vries",
        wachtwoord: "Voetbal2026!",
        akkoord: true,
      });
      expect(zwak.statusCode).toBe(422);
      expect(zwak.json().regels).toContain("veelgebruikt");
      const geenAkkoord = await b.post("/v1/auth/uitnodiging/activeren", {
        sleutel: uitnodiging,
        voornaam: "Sanne",
        achternaam: "de Vries",
        wachtwoord: WACHTWOORD,
        akkoord: false,
      });
      expect(geenAkkoord.json()).toMatchObject({ fout: "geen_akkoord" });
    });

    it("activeert, logt in en stuurt een clubbeheerder naar tweestap instellen", async () => {
      const b = browser();
      const res = await b.post("/v1/auth/uitnodiging/activeren", {
        sleutel: uitnodiging,
        voornaam: "Sanne",
        achternaam: "de Vries",
        wachtwoord: WACHTWOORD,
        akkoord: true,
      });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ stap: "klaar", tweestapInstellen: true });
      expect(b.cookies.has("sessie")).toBe(true);

      const u = await tdb.beheer.query("select status from uitnodiging where staflid_id = $1", [waterkant.staflidId]);
      expect(u.rows[0]).toEqual({ status: "geaccepteerd" });
      expect(await aantalLogboek(waterkant.clubId, "ingelogd")).toBe(1);
      const log = await tdb.beheer.query(
        "select wijzigingen from logboek where club_id = $1 and objecttype = 'uitnodiging' and actie = 'gewijzigd'",
        [waterkant.clubId],
      );
      expect(log.rows[0].wijzigingen).toEqual([{ veld: "status", oud: "verstuurd", nieuw: "geaccepteerd" }]);

      // Besluit A5 punt 3: tot tweestap is ingesteld werkt alleen het instellen zelf.
      const ik = await b.get("/v1/auth/ik");
      expect(ik.statusCode).toBe(200);
      expect(ik.json()).toMatchObject({ tweestapInstellenVereist: true, tweestap: { actief: false, verplicht: true } });
      expect((await b.get(`/v1/clubs/${waterkant.clubId}/context`)).json()).toMatchObject({ fout: "tweestap_instellen_vereist" });

      // S04: instellen en bevestigen met een geldige code.
      const start = await b.post("/v1/auth/tweestap/instellen");
      geheim = start.json().geheim;
      expect(start.json().otpauth).toMatch(/^otpauth:\/\/totp\//);
      expect((await b.post("/v1/auth/tweestap/bevestigen", { code: "000000" })).statusCode).toBe(422);
      const bevestigd = await b.post("/v1/auth/tweestap/bevestigen", { code: codeVoor(geheim) });
      expect(bevestigd.statusCode).toBe(200);
      herstelcodes = bevestigd.json().herstelcodes;
      expect(herstelcodes).toHaveLength(10);
      expect(new Set(herstelcodes).size).toBe(10);

      const nuIk = await b.get("/v1/auth/ik");
      expect(nuIk.json()).toMatchObject({ tweestapInstellenVereist: false, tweestap: { actief: true, herstelcodesOver: 10 } });
      expect((await b.get(`/v1/clubs/${waterkant.clubId}/context`)).json()).toMatchObject({
        clubId: waterkant.clubId,
        staflidId: waterkant.staflidId,
        clubrol: "clubbeheerder",
      });
      const mails = await mailsAan(tdb.beheerDb, SANNE);
      expect(mails.map((m) => m.soort)).toEqual(["E05"]);
      expect(mails[0]!.tekst).toContain("Tweestapsverificatie aangezet");
      expect(mails[0]!.tekst).toContain("Dit gebeurde vanaf Chrome op Windows.");
    });

    it("een gebruikte uitnodiging werkt niet nog eens", async () => {
      expect((await browser().post("/v1/auth/uitnodiging", { sleutel: uitnodiging })).json()).toEqual({ status: "gebruikt" });
    });
  });

  describe("inloggen (S01, S34)", () => {
    it("vraagt na een goed wachtwoord de tweestapscode en onthoudt het apparaat", async () => {
      const b = browser();
      const stap1 = await b.post("/v1/auth/inloggen", { email: SANNE, wachtwoord: WACHTWOORD });
      expect(stap1.json()).toEqual({ stap: "tweestap" });
      // Een sessie in de fase tweestap geeft nog geen toegang.
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(401);
      expect((await b.post("/v1/auth/tweestap", { code: "123456" })).json()).toMatchObject({
        fout: "onjuist",
        melding: "Deze code klopt niet",
      });
      const stap2 = await b.post("/v1/auth/tweestap", { code: codeVoor(geheim, Date.now() + 30_000), onthouden: true });
      expect(stap2.json()).toEqual({ stap: "klaar", tweestapInstellen: false });
      expect(b.cookies.has("apparaat")).toBe(true);
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(200);

      // Uitloggen; daarna op dit apparaat zonder code.
      expect((await b.post("/v1/auth/uitloggen")).statusCode).toBe(204);
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(401);
      const opnieuw = await b.post("/v1/auth/inloggen", { email: SANNE, wachtwoord: WACHTWOORD });
      expect(opnieuw.json()).toEqual({ stap: "klaar", tweestapInstellen: false });
    });

    it("een herstelcode werkt één keer en meldt hoeveel er over zijn", async () => {
      const b = browser();
      await b.post("/v1/auth/inloggen", { email: SANNE, wachtwoord: WACHTWOORD });
      const res = await b.post("/v1/auth/tweestap", { herstelcode: herstelcodes[0]!.toUpperCase(), onthouden: false });
      expect(res.json()).toEqual({ stap: "klaar", tweestapInstellen: false, herstelcodesOver: 9 });
      expect(b.cookies.has("apparaat")).toBe(false);

      const c = browser();
      await c.post("/v1/auth/inloggen", { email: SANNE, wachtwoord: WACHTWOORD });
      expect((await c.post("/v1/auth/tweestap", { herstelcode: herstelcodes[0] })).statusCode).toBe(401);
    });

    it("geeft bij een fout altijd dezelfde melding, ook bij een onbekend adres", async () => {
      const b = browser();
      const fout = await b.post("/v1/auth/inloggen", { email: SANNE, wachtwoord: "verkeerd-wachtwoord" });
      const onbekend = await b.post("/v1/auth/inloggen", { email: "niemand@voorbeeld.nl", wachtwoord: "verkeerd-wachtwoord" });
      expect(fout.statusCode).toBe(401);
      expect(fout.json()).toEqual({ fout: "onjuist", melding: "E-mailadres of wachtwoord onjuist" });
      expect(onbekend.json()).toEqual(fout.json());
    });

    it("blokkeert na 5 fouten, noemt vanaf de derde de resterende pogingen en logt bij clubbeheerders (S01, S22)", async () => {
      const email = "blok.beheerder@voorbeeld.nl";
      await maakActiefAccount(tdb.beheerDb, { email, wachtwoord: WACHTWOORD, clubId: oostkade.clubId, clubrol: "clubbeheerder" });
      const voor = await aantalLogboek(oostkade.clubId, "inloggen_mislukt");
      const b = browser();
      const antwoorden = [];
      for (let i = 0; i < 5; i++) antwoorden.push(await b.post("/v1/auth/inloggen", { email, wachtwoord: "fout-fout-fout" }));
      expect(antwoorden.map((a) => a.json().resterend)).toEqual([undefined, undefined, 2, 1, undefined]);
      expect(antwoorden[4]!.statusCode).toBe(429);
      expect(Number(antwoorden[4]!.headers["retry-after"])).toBeGreaterThan(50);
      expect(antwoorden[4]!.json()).toMatchObject({ fout: "geblokkeerd" });
      // Ook met het goede wachtwoord, en vanaf een ander IP-adres.
      expect((await browser().post("/v1/auth/inloggen", { email, wachtwoord: WACHTWOORD })).statusCode).toBe(429);
      expect(await aantalLogboek(oostkade.clubId, "inloggen_mislukt")).toBe(voor + 5);
    });

    it("blokkeert een IP-adres na 50 mislukte pogingen in een uur (A4 punt 5)", async () => {
      const b = browser();
      await tdb.beheer.query(
        "insert into inlogpoging (email, soort, gelukt, ip_adres) select 'x' || g || '@voorbeeld.nl', 'wachtwoord', false, $1::inet from generate_series(1, 50) g",
        [b.ip],
      );
      expect((await b.post("/v1/auth/inloggen", { email: SANNE, wachtwoord: WACHTWOORD })).statusCode).toBe(429);
    });
  });

  describe("contexten en keuze (S05)", () => {
    it("toont clubs en rollen en onthoudt de keuze", async () => {
      const email = "twee.clubs@voorbeeld.nl";
      const { accountId } = await maakActiefAccount(tdb.beheerDb, { email, wachtwoord: WACHTWOORD });
      const [w] = (
        await tdb.beheer.query(
          "insert into staflid (club_id, account_id) values ($1, $2) returning id",
          [waterkant.clubId, accountId],
        )
      ).rows;
      await tdb.beheer.query("insert into stafrol (club_id, staflid_id, team_id, rol) values ($1, $2, $3, 'trainer')", [
        waterkant.clubId,
        w.id,
        waterkant.teamId,
      ]);
      await tdb.beheer.query("insert into staflid (club_id, account_id, clubrol, tc_hele_club) values ($1, $2, 'technisch_coordinator', true)", [
        oostkade.clubId,
        accountId,
      ]);

      const b = browser();
      expect((await b.post("/v1/auth/inloggen", { email, wachtwoord: WACHTWOORD })).json()).toEqual({
        stap: "klaar",
        tweestapInstellen: false,
      });
      const ik = (await b.get("/v1/auth/ik")).json();
      expect(ik.contexten.map((c: { club: { naam: string } }) => c.club.naam)).toEqual(["SV Oostkade", "v.v. De Waterkant"]);
      expect(ik.contexten[1].teamrollen).toEqual([
        { teamId: waterkant.teamId, team: "JO11-2", rol: "trainer", label: "Trainer JO11-2" },
      ]);
      expect(ik.contexten[0]).toMatchObject({ clubrol: "technisch_coordinator", tcHeleClub: true, teamrollen: [] });
      expect(ik.laatsteKeuze).toBeNull();

      // Met een deel van de club staan de lichtingen in de context (S05), alleen de eigen.
      expect(ik.contexten[0].tcLichtingen).toEqual([]);
      const lichtingen = (
        await tdb.beheer.query("insert into lichting (club_id, naam) values ($1, 'Junioren'), ($1, 'Aspiranten'), ($1, 'Oudste jeugd') returning id, naam", [oostkade.clubId])
      ).rows;
      await tdb.beheer.query("update staflid set tc_hele_club = false where club_id = $1 and account_id = $2", [oostkade.clubId, accountId]);
      for (const l of lichtingen.filter((x) => x.naam !== "Oudste jeugd")) {
        await tdb.beheer.query("insert into staflid_lichting (club_id, staflid_id, lichting_id) values ($1, $2, $3)", [oostkade.clubId, ik.contexten[0].staflidId, l.id]);
      }
      expect((await b.get("/v1/auth/ik")).json().contexten[0]).toMatchObject({ tcHeleClub: false, tcLichtingen: ["Aspiranten", "Junioren"] });

      expect((await b.verzoek("PUT", "/v1/auth/keuze", { staflidId: w.id })).statusCode).toBe(204);
      expect((await b.get("/v1/auth/ik")).json().laatsteKeuze).toEqual({ staflidId: w.id });
      // Een staflid van een ander account of het platform kan niet worden gekozen.
      expect((await b.verzoek("PUT", "/v1/auth/keuze", { staflidId: waterkant.staflidId })).statusCode).toBe(404);
      expect((await b.verzoek("PUT", "/v1/auth/keuze", { platform: true })).statusCode).toBe(404);

      // A8g en S35: een club zonder staflid ziet eruit als niet gevonden.
      expect((await b.get(`/v1/clubs/${waterkant.clubId}/context`)).statusCode).toBe(200);
      expect((await b.get(`/v1/clubs/${randomUUID()}/context`)).statusCode).toBe(404);
      expect((await b.get("/v1/clubs/geen-uuid/context")).statusCode).toBe(404);
    });

    it("een nieuwe plicht tot tweestap geldt direct, ook in een lopende sessie (A5 punt 3)", async () => {
      const email = "coach.plicht@voorbeeld.nl";
      await maakActiefAccount(tdb.beheerDb, { email, wachtwoord: WACHTWOORD, clubId: oostkade.clubId });
      const b = browser();
      await b.post("/v1/auth/inloggen", { email, wachtwoord: WACHTWOORD });
      expect((await b.get(`/v1/clubs/${oostkade.clubId}/context`)).statusCode).toBe(200);
      await tdb.beheer.query("update club set tweestap_verplicht_staf = true where id = $1", [oostkade.clubId]);
      try {
        expect((await b.get(`/v1/clubs/${oostkade.clubId}/context`)).json()).toMatchObject({ fout: "tweestap_instellen_vereist" });
        expect((await b.get("/v1/auth/ik")).json().tweestapInstellenVereist).toBe(true);
      } finally {
        await tdb.beheer.query("update club set tweestap_verplicht_staf = false where id = $1", [oostkade.clubId]);
      }
    });
  });

  describe("wachtwoord vergeten (S03, E03)", () => {
    const email = "vergeten@voorbeeld.nl";

    it("geeft altijd hetzelfde antwoord en stuurt alleen een mail aan een bekend adres", async () => {
      await maakActiefAccount(tdb.beheerDb, { email, wachtwoord: WACHTWOORD, clubId: waterkant.clubId });
      const b = browser();
      const bekend = await b.post("/v1/auth/wachtwoord-vergeten", { email });
      const onbekend = await b.post("/v1/auth/wachtwoord-vergeten", { email: "onbekend@voorbeeld.nl" });
      expect(bekend.statusCode).toBe(202);
      expect(onbekend.json()).toEqual(bekend.json());
      expect(await mailsAan(tdb.beheerDb, "onbekend@voorbeeld.nl")).toEqual([]);
      const mails = await mailsAan(tdb.beheerDb, email);
      expect(mails).toHaveLength(1);
      expect(mails[0]).toMatchObject({ soort: "E03", onderwerp: "Stel een nieuw wachtwoord in" });
    });

    it("stuurt hoogstens 3 herstelmails per uur (A4 punt 4)", async () => {
      const b = browser();
      for (let i = 0; i < 4; i++) await b.post("/v1/auth/wachtwoord-vergeten", { email });
      expect((await mailsAan(tdb.beheerDb, email)).filter((m) => m.soort === "E03")).toHaveLength(3);
    });

    it("zet een nieuw wachtwoord, logt overal anders uit en heft de blokkade op", async () => {
      const andere = browser();
      await andere.post("/v1/auth/inloggen", { email, wachtwoord: WACHTWOORD });
      expect((await andere.get("/v1/auth/ik")).statusCode).toBe(200);

      // Eerst geblokkeerd raken.
      const b = browser();
      for (let i = 0; i < 5; i++) await b.post("/v1/auth/inloggen", { email, wachtwoord: "fout-fout-fout" });
      expect((await b.post("/v1/auth/inloggen", { email, wachtwoord: WACHTWOORD })).statusCode).toBe(429);

      const mails = (await mailsAan(tdb.beheerDb, email)).filter((m) => m.soort === "E03");
      const sleutel = sleutelUitMail(mails.at(-1)!.tekst, "wachtwoord");
      expect((await b.post("/v1/auth/wachtwoord-herstel", { sleutel })).json()).toEqual({ status: "geldig" });
      expect((await b.post("/v1/auth/wachtwoord-herstel/instellen", { sleutel, wachtwoord: "vergeten@voorbeeld.nl" })).json().regels).toContain(
        "gelijk_aan_email",
      );
      const nieuw = "Nieuwe-zomer-op-het-veld";
      const res = await b.post("/v1/auth/wachtwoord-herstel/instellen", { sleutel, wachtwoord: nieuw });
      expect(res.json()).toEqual({ stap: "klaar", tweestapInstellen: false });
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(200);
      expect((await andere.get("/v1/auth/ik")).statusCode).toBe(401);

      // De link werkt maar één keer; de andere links zijn ook vervallen.
      expect((await b.post("/v1/auth/wachtwoord-herstel", { sleutel })).json()).toEqual({ status: "gebruikt" });
      expect((await b.post("/v1/auth/wachtwoord-herstel/instellen", { sleutel, wachtwoord: nieuw })).statusCode).toBe(410);
      const eerste = sleutelUitMail(mails[0]!.tekst, "wachtwoord");
      expect((await b.post("/v1/auth/wachtwoord-herstel", { sleutel: eerste })).json()).toEqual({ status: "gebruikt" });

      const e05 = (await mailsAan(tdb.beheerDb, email)).filter((m) => m.soort === "E05");
      expect(e05).toHaveLength(1);
      expect(e05[0]!.tekst).toContain("Wachtwoord gewijzigd");
    });
  });

  describe("Mijn profiel (S21)", () => {
    const email = "profiel@voorbeeld.nl";

    it("wachtwoord wijzigen: huidige sessie blijft, andere worden uitgelogd", async () => {
      await maakActiefAccount(tdb.beheerDb, { email, wachtwoord: WACHTWOORD, clubId: waterkant.clubId });
      const hier = browser();
      const daar = browser();
      await hier.post("/v1/auth/inloggen", { email, wachtwoord: WACHTWOORD });
      await daar.post("/v1/auth/inloggen", { email, wachtwoord: WACHTWOORD });
      expect((await hier.get("/v1/auth/sessies")).json()).toHaveLength(2);

      const fout = await hier.post("/v1/auth/wachtwoord", { huidig: "niet-goed-1234", nieuw: "Lange-nieuwe-zin-op-zondag" });
      expect(fout.json()).toMatchObject({ fout: "huidig_onjuist" });
      const goed = await hier.post("/v1/auth/wachtwoord", { huidig: WACHTWOORD, nieuw: "Lange-nieuwe-zin-op-zondag" });
      expect(goed.statusCode).toBe(204);
      expect((await hier.get("/v1/auth/ik")).statusCode).toBe(200);
      expect((await daar.get("/v1/auth/ik")).statusCode).toBe(401);
      const sessies = (await hier.get("/v1/auth/sessies")).json();
      expect(sessies).toHaveLength(1);
      expect(sessies[0]).toMatchObject({ apparaat: "Chrome op Windows", huidig: true });
    });

    it("eigen gegevens wijzigen en één andere sessie uitloggen", async () => {
      const ander = "gegevens@voorbeeld.nl";
      await maakActiefAccount(tdb.beheerDb, { email: ander, wachtwoord: WACHTWOORD, clubId: waterkant.clubId });
      const hier = browser();
      const daar = browser();
      await hier.post("/v1/auth/inloggen", { email: ander, wachtwoord: WACHTWOORD });
      await daar.post("/v1/auth/inloggen", { email: ander, wachtwoord: WACHTWOORD });
      const r = await hier.patch("/v1/auth/ik", { telefoon: "06 21 43 65 87", diplomas: ["uefa_c"], voornaam: "Ilse" });
      expect(r.statusCode, r.body).toBe(200);
      expect(r.json().account).toMatchObject({ voornaam: "Ilse", telefoon: "06 21 43 65 87", diplomas: ["uefa_c"], diplomaToelichting: null });
      expect((await hier.patch("/v1/auth/ik", { diplomas: ["onbekend"] })).statusCode).toBe(400);
      const sessies = (await hier.get("/v1/auth/sessies")).json() as { id: string; huidig: boolean }[];
      const eigen = sessies.find((s) => s.huidig)!;
      const andere = sessies.find((s) => !s.huidig)!;
      expect((await hier.delete(`/v1/auth/sessies/${eigen.id}`)).statusCode).toBe(404);
      expect((await hier.delete(`/v1/auth/sessies/${andere.id}`)).statusCode).toBe(204);
      expect((await daar.get("/v1/auth/ik")).statusCode).toBe(401);
      expect((await hier.get("/v1/auth/ik")).statusCode).toBe(200);
    });

    it("e-mailadres wijzigen via bevestiging (E04) met melding aan het oude adres (E05)", async () => {
      const b = browser();
      await b.post("/v1/auth/inloggen", { email, wachtwoord: "Lange-nieuwe-zin-op-zondag" });
      const nieuw = "profiel.nieuw@voorbeeld.nl";
      expect((await b.post("/v1/auth/email", { nieuwEmail: SANNE, wachtwoord: "Lange-nieuwe-zin-op-zondag" })).json()).toMatchObject({
        fout: "in_gebruik",
      });
      expect((await b.post("/v1/auth/email", { nieuwEmail: nieuw, wachtwoord: "Lange-nieuwe-zin-op-zondag" })).statusCode).toBe(202);
      expect((await b.get("/v1/auth/ik")).json()).toMatchObject({ account: { email }, emailInBehandeling: nieuw });

      const [e04] = await mailsAan(tdb.beheerDb, nieuw);
      expect(e04).toMatchObject({ soort: "E04" });
      const sleutel = sleutelUitMail(e04!.tekst, "bevestigen");
      expect((await browser().post("/v1/auth/email/bevestigen", { sleutel })).json()).toEqual({ status: "bevestigd" });
      expect((await b.get("/v1/auth/ik")).json()).toMatchObject({ account: { email: nieuw }, emailInBehandeling: null });
      const melding = (await mailsAan(tdb.beheerDb, email)).filter((m) => m.soort === "E05").at(-1);
      expect(melding!.tekst).toContain("E-mailadres gewijzigd");
      expect(melding!.tekst).toContain(nieuw);
      expect((await browser().post("/v1/auth/email/bevestigen", { sleutel })).statusCode).toBe(410);
    });

    it("tweestap uitzetten kan niet als het verplicht is (A5)", async () => {
      const b = browser();
      await b.post("/v1/auth/inloggen", { email: SANNE, wachtwoord: WACHTWOORD });
      if ((await b.get("/v1/auth/ik")).statusCode === 401) {
        await b.post("/v1/auth/tweestap", { herstelcode: herstelcodes[1] });
      }
      expect((await b.post("/v1/auth/tweestap/uitzetten", { wachtwoord: WACHTWOORD })).json()).toMatchObject({ fout: "verplicht" });
      const nieuwe = await b.post("/v1/auth/herstelcodes", { wachtwoord: WACHTWOORD });
      expect(nieuwe.json().herstelcodes).toHaveLength(10);
      expect((await b.get("/v1/auth/ik")).json().tweestap.herstelcodesOver).toBe(10);
    });

    it("overal uitloggen beëindigt alle sessies en vergeet apparaten", async () => {
      const email2 = "overal@voorbeeld.nl";
      await maakActiefAccount(tdb.beheerDb, { email: email2, wachtwoord: WACHTWOORD });
      const a = browser();
      const c = browser();
      await a.post("/v1/auth/inloggen", { email: email2, wachtwoord: WACHTWOORD });
      await c.post("/v1/auth/inloggen", { email: email2, wachtwoord: WACHTWOORD });
      expect((await a.post("/v1/auth/overal-uitloggen")).statusCode).toBe(204);
      expect((await a.get("/v1/auth/ik")).statusCode).toBe(401);
      expect((await c.get("/v1/auth/ik")).statusCode).toBe(401);
    });
  });

  describe("verlopen uitnodiging (S02)", () => {
    it("meldt verlopen en registreert een aanvraag hoogstens eens per 24 uur", async () => {
      const sleutel = maakSleutel();
      await zetUitnodigingssleutel(tdb.beheerDb, oostkade.staflidId, sleutel);
      await tdb.beheer.query("update uitnodiging set verloopt_op = now() - interval '1 day' where staflid_id = $1", [
        oostkade.staflidId,
      ]);
      const b = browser();
      expect((await b.post("/v1/auth/uitnodiging", { sleutel })).json()).toEqual({ status: "verlopen" });
      expect((await b.post("/v1/auth/uitnodiging/aanvragen", { sleutel })).statusCode).toBe(202);
      const eerste = (await tdb.beheer.query("select nieuwe_aanvraag_op from uitnodiging where staflid_id = $1", [oostkade.staflidId]))
        .rows[0].nieuwe_aanvraag_op;
      expect(eerste).not.toBeNull();
      await b.post("/v1/auth/uitnodiging/aanvragen", { sleutel });
      const tweede = (await tdb.beheer.query("select nieuwe_aanvraag_op from uitnodiging where staflid_id = $1", [oostkade.staflidId]))
        .rows[0].nieuwe_aanvraag_op;
      expect(tweede).toEqual(eerste);
      expect(
        (await b.post("/v1/auth/uitnodiging/activeren", { sleutel, voornaam: "A", achternaam: "B", wachtwoord: WACHTWOORD, akkoord: true }))
          .statusCode,
      ).toBe(410);
    });
  });

  it("sessies verlopen in de database: een verlopen sessie geeft geen toegang (A3)", async () => {
    const email = "verlopen.sessie@voorbeeld.nl";
    const { accountId } = await maakActiefAccount(tdb.beheerDb, { email, wachtwoord: WACHTWOORD });
    const b = browser();
    await b.post("/v1/auth/inloggen", { email, wachtwoord: WACHTWOORD });
    const r = await tdb.beheer.query<{ dagen: number }>(
      "select round(extract(epoch from verloopt_op - now()) / 86400)::int as dagen from sessie where account_id = $1",
      [accountId],
    );
    expect(r.rows[0]!.dagen).toBe(14);
    await tdb.beheerDb.execute(sql`update sessie set verloopt_op = now() - interval '1 second' where account_id = ${accountId}`);
    expect((await b.get("/v1/auth/ik")).statusCode).toBe(401);
  });

  describe("sessieduur van beheeraccounts (A3: 30 minuten zonder gebruik, uiterlijk 12 uur)", () => {
    async function ingelogd(email: string, p: { clubrol?: "geen" | "technisch_coordinator"; platform?: boolean } = {}) {
      const { accountId } = await maakActiefAccount(tdb.beheerDb, {
        email,
        wachtwoord: WACHTWOORD,
        ...(p.clubrol ? { clubId: oostkade.clubId, clubrol: p.clubrol } : {}),
      });
      if (p.platform) await tdb.beheerDb.execute(sql`update account set is_platformbeheerder = true where id = ${accountId}`);
      const b = browser();
      expect((await b.post("/v1/auth/inloggen", { email, wachtwoord: WACHTWOORD })).statusCode).toBe(200);
      const stil = (interval: string) =>
        tdb.beheerDb.execute(sql`update sessie set laatst_gebruikt_op = now() - ${interval}::interval where account_id = ${accountId}`);
      const minutenGeldig = async () =>
        (
          await tdb.beheer.query<{ m: number }>(
            "select round(extract(epoch from verloopt_op - now()) / 60)::int as m from sessie where account_id = $1",
            [accountId],
          )
        ).rows[0]!.m;
      return { accountId, b, stil, minutenGeldig };
    }

    it("een beheeraccount krijgt een sessie van 30 minuten die bij gebruik opschuift", async () => {
      const { b, stil, minutenGeldig } = await ingelogd("tc.kort@voorbeeld.nl", { clubrol: "technisch_coordinator" });
      expect(await minutenGeldig()).toBe(30);
      await stil("20 minutes");
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(200);
      expect(await minutenGeldig()).toBe(30);
    });

    it("na 30 minuten zonder gebruik vervalt de sessie van een beheeraccount", async () => {
      const { b, stil } = await ingelogd("platform.kort@voorbeeld.nl", { platform: true });
      await stil("31 minutes");
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(401);
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(401);
    });

    it("uiterlijk 12 uur na het inloggen, ook bij gebruik", async () => {
      const { accountId, b } = await ingelogd("tc.lang@voorbeeld.nl", { clubrol: "technisch_coordinator" });
      await tdb.beheerDb.execute(sql`update sessie set aangemaakt_op = now() - interval '12 hours 1 minute' where account_id = ${accountId}`);
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(401);
    });

    it("een gewoon staflid houdt 14 dagen", async () => {
      const { b, stil, minutenGeldig } = await ingelogd("coach.lang@voorbeeld.nl", { clubrol: "geen" });
      await stil("2 hours");
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(200);
      expect(await minutenGeldig()).toBe(14 * 24 * 60);
    });

    it("een nieuwe beheerrol geldt direct in een lopende sessie", async () => {
      const { accountId, b, stil } = await ingelogd("wordt.beheerder@voorbeeld.nl");
      await tdb.beheerDb.execute(sql`update account set is_platformbeheerder = true where id = ${accountId}`);
      await stil("31 minutes");
      expect((await b.get("/v1/auth/ik")).statusCode).toBe(401);
    });
  });
});
