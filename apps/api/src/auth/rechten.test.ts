/**
 * Rechten van de inlogmodule (besluit A8e), de mailwachtrij (A7) en de bewaartermijnen (A8h).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { sql } from "drizzle-orm";
import sharp from "sharp";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../db/schema/index.js";
import { alsAuth, alsClub, alsPlatform, maakPool } from "../db/verbinding.js";
import { NepVerzender } from "../mail/verzender.js";
import { verstuurWachtrij, zetInWachtrij } from "../mail/wachtrij.js";
import { geheugenOpslag } from "../opslag/opslag.js";
import { e03WachtwoordHerstellen } from "../mail/sjablonen.js";
import { maakActiefAccount } from "../test/auth.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";
import { ruimInloggegevensOp } from "./opschonen.js";

const GEEN_RECHT = "42501";

async function foutcode(belofte: Promise<unknown>): Promise<string | undefined> {
  try {
    await belofte;
    return undefined;
  } catch (fout) {
    const f = fout as { code?: string; cause?: { code?: string } };
    return f.code ?? f.cause?.code;
  }
}

describe("alsAuth wordt alleen in de inlogmodule gebruikt (A8e)", () => {
  it("geen ander bestand importeert alsAuth", () => {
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
      .filter((b) => /\balsAuth\b/.test(readFileSync(b, "utf8")))
      .map((b) => relative(src, b).replaceAll("\\", "/"))
      .filter((b) => !b.startsWith("auth/") && b !== "db/verbinding.ts");
    expect(gebruikers).toEqual([]);
  });
});

describe.skipIf(!TEST_DATABASE_URL)("rechten van de inlogmodule", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let waterkant: Testclub;
  let oostkade: Testclub;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    pool = maakPool(tdb.url);
    waterkant = await maakTestclub(tdb.beheerDb, "v.v. De Waterkant", "Riverdam", "Waterkant");
    oostkade = await maakTestclub(tdb.beheerDb, "SV Oostkade", "Riverdam", "Oostkade");
  });

  afterAll(async () => {
    await pool?.end();
    await tdb?.opruimen();
  });

  it("de api-rol en de platformrol kunnen wachtwoord-hash, tweestapsgeheim en inlogtabellen niet lezen", async () => {
    const ctx = { clubId: waterkant.clubId, staflidId: waterkant.staflidId, accountId: waterkant.accountId };
    expect(await foutcode(alsClub(pool, ctx, (db) => db.execute(sql`select wachtwoord_hash from account`)))).toBe(GEEN_RECHT);
    expect(await foutcode(alsClub(pool, ctx, (db) => db.execute(sql`select tweestap_geheim from account`)))).toBe(GEEN_RECHT);
    for (const tabel of ["sessie", "vertrouwd_apparaat", "herstelcode", "account_token", "inlogpoging", "uitgaande_mail", "mailteller"]) {
      expect(await foutcode(alsClub(pool, ctx, (db) => db.execute(sql.raw(`select 1 from ${tabel}`)))), tabel).toBe(GEEN_RECHT);
      expect(await foutcode(alsPlatform(pool, {}, (db) => db.execute(sql.raw(`select 1 from ${tabel}`)))), tabel).toBe(GEEN_RECHT);
    }
  });

  it("de api-rol kan alleen mails voor de eigen club klaarzetten", async () => {
    const ctx = { clubId: waterkant.clubId, staflidId: waterkant.staflidId };
    const mail = e03WachtwoordHerstellen({ club: null, voornaam: "Test", url: "https://x/y" });
    await alsClub(pool, ctx, (db) => zetInWachtrij(db, mail, "a@voorbeeld.nl", { clubId: waterkant.clubId }));
    expect(
      await foutcode(alsClub(pool, ctx, (db) => zetInWachtrij(db, mail, "b@voorbeeld.nl", { clubId: oostkade.clubId }))),
    ).toBe(GEEN_RECHT);
    await tdb.beheer.query("delete from uitgaande_mail");
  });

  it("de inlogmodule ziet van clubs alleen wat bij het account in de context hoort", async () => {
    const { accountId } = await maakActiefAccount(tdb.beheerDb, {
      email: "alleen.waterkant@voorbeeld.nl",
      wachtwoord: "Kaas-is-lekker-op-zaterdag",
      clubId: waterkant.clubId,
    });
    await alsAuth(pool, accountId, async (db) => {
      const stafleden = await db.select({ clubId: s.staflid.clubId }).from(s.staflid);
      expect(stafleden).toEqual([{ clubId: waterkant.clubId }]);
      const clubs = await db.execute<{ naam: string }>(sql`select naam from club`);
      expect(clubs.rows).toEqual([{ naam: "v.v. De Waterkant" }]);
      expect((await db.execute(sql`select 1 from stafrol where club_id = ${oostkade.clubId}`)).rows).toEqual([]);
      expect((await db.execute(sql`select 1 from uitnodiging where club_id = ${oostkade.clubId}`)).rows).toEqual([]);
    });
    expect(await foutcode(alsAuth(pool, accountId, (db) => db.execute(sql`select 1 from speler`)))).toBe(GEEN_RECHT);
    // Zonder account in de context: geen enkel staflid.
    await alsAuth(pool, null, async (db) => {
      expect((await db.execute(sql`select 1 from staflid`)).rows).toEqual([]);
    });
  });

  it("de inlogmodule kan alleen in het logboek van de eigen clubs schrijven", async () => {
    const code = await foutcode(
      alsAuth(pool, waterkant.accountId, (db) =>
        db.insert(s.logboek).values({ clubId: oostkade.clubId, kanaal: "beheermodule", actie: "ingelogd", objecttype: "staflid" }),
      ),
    );
    expect(code).toBe(GEEN_RECHT);
  });

  describe("mailwachtrij (A7)", () => {
    const mail = e03WachtwoordHerstellen({ club: null, voornaam: "Kees", url: "https://app.langshetveld.nl/wachtwoord/abc" });

    it("verstuurt, verwijdert na versturen en houdt het maximum per uur aan", async () => {
      for (let i = 0; i < 3; i++) {
        await alsAuth(pool, null, (db) => zetInWachtrij(db, mail, `ontvanger${i}@voorbeeld.nl`));
      }
      const verzender = new NepVerzender();
      const r = await verstuurWachtrij(pool, verzender, { maxPerUur: 2 });
      expect(r).toMatchObject({ verstuurd: 2, limietBereikt: true });
      expect(verzender.berichten.map((b) => b.aan)).toEqual(["ontvanger0@voorbeeld.nl", "ontvanger1@voorbeeld.nl"]);
      expect(verzender.berichten[0]).toMatchObject({ afzenderNaam: "langshetveld.nl", onderwerp: "Stel een nieuw wachtwoord in" });
      const over = await tdb.beheer.query("select ontvanger from uitgaande_mail");
      expect(over.rows).toEqual([{ ontvanger: "ontvanger2@voorbeeld.nl" }]);
      await tdb.beheer.query("delete from mailteller");
      expect(await verstuurWachtrij(pool, verzender, { maxPerUur: 2 })).toMatchObject({ verstuurd: 1, limietBereikt: false });
    });

    it("zet het clublogo in de mail; is het weg, dan gaat de mail met de initialen (B6e)", async () => {
      const opslag = geheugenOpslag();
      const logo = `clubs/${waterkant.clubId}/logo/logo.png`;
      await opslag.schrijf(logo, await sharp({ create: { width: 512, height: 512, channels: 4, background: "#1E4FA0" } }).png().toBuffer(), "image/png");
      const club = { naam: "v.v. De Waterkant", logo };
      for (const [aan, sleutel] of [["met@voorbeeld.nl", logo], ["weg@voorbeeld.nl", "clubs/x/logo/weg.png"]] as const) {
        const m = e03WachtwoordHerstellen({ club: { ...club, logo: sleutel }, voornaam: "Kees", url: "https://x/y" });
        await alsAuth(pool, null, (db) => zetInWachtrij(db, m, aan));
      }
      const verzender = new NepVerzender();
      expect(await verstuurWachtrij(pool, verzender, { maxPerUur: 100, opslag })).toMatchObject({ verstuurd: 2, mislukt: 0 });
      const [met, weg] = verzender.berichten;
      expect(met!.html).toContain("cid:clublogo");
      expect(await sharp(met!.logo).metadata()).toMatchObject({ width: 132, height: 132, format: "png" });
      expect(weg!.logo).toBeUndefined();
      expect(weg!.html).not.toContain("cid:");
      await tdb.beheer.query("delete from mailteller");
    });

    it("probeert bij een storing later opnieuw en geeft na 24 uur op, met een regel in het logboek", async () => {
      await alsClub(pool, { clubId: waterkant.clubId }, (db) =>
        zetInWachtrij(db, { ...mail, soort: "E01" }, "uitgenodigd@voorbeeld.nl", { clubId: waterkant.clubId }),
      );
      const verzender = new NepVerzender();
      verzender.fout = new Error("SMTP onbereikbaar");
      expect(await verstuurWachtrij(pool, verzender, { maxPerUur: 100 })).toMatchObject({ mislukt: 1 });
      const rij = (await tdb.beheer.query("select pogingen, laatste_fout, volgende_poging_op > now() as later from uitgaande_mail")).rows[0];
      expect(rij).toEqual({ pogingen: 1, laatste_fout: "SMTP onbereikbaar", later: true });
      // Niet direct opnieuw.
      expect(await verstuurWachtrij(pool, verzender, { maxPerUur: 100 })).toMatchObject({ mislukt: 0, verstuurd: 0 });

      await tdb.beheer.query("update uitgaande_mail set volgende_poging_op = now(), aangemaakt_op = now() - interval '25 hours'");
      expect(await verstuurWachtrij(pool, verzender, { maxPerUur: 100 })).toMatchObject({ opgegeven: 1 });
      expect((await tdb.beheer.query("select 1 from uitgaande_mail")).rows).toEqual([]);
      const log = await tdb.beheer.query("select actie, objecttype, referentie from logboek where actie = 'mail_niet_bezorgd'");
      expect(log.rows).toEqual([{ actie: "mail_niet_bezorgd", objecttype: "uitnodiging", referentie: "E01" }]);
    });
  });

  it("ruimt inloggegevens op na de bewaartermijnen (A8h)", async () => {
    await tdb.beheer.query(`
      insert into inlogpoging (email, gelukt, tijd) values ('oud@voorbeeld.nl', false, now() - interval '31 days'),
                                                          ('nieuw@voorbeeld.nl', false, now() - interval '29 days')`);
    await tdb.beheer.query(
      `insert into sessie (account_id, token_hash, verloopt_op) values ($1, 'oud', now() - interval '31 days'), ($1, 'nieuw', now() - interval '1 day')`,
      [waterkant.accountId],
    );
    const r = await ruimInloggegevensOp(pool);
    expect(r).toMatchObject({ inlogpoging: 1, sessie: 1 });
    expect((await tdb.beheer.query("select email from inlogpoging")).rows).toEqual([{ email: "nieuw@voorbeeld.nl" }]);
  });
});
