/**
 * Clubscheiding (T9, D10c): een club ziet en wijzigt nooit gegevens van een andere club,
 * platformbeheer ziet geen clubgegevens (D7) en het logboek is niet te wijzigen (D6).
 * Draait tegen een echte PostgreSQL 16 (D10k); zonder TEST_DATABASE_URL overgeslagen.
 */
import { eq, sql } from "drizzle-orm";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "./schema/index.js";
import { alsClub, alsPlatform, maakPool, type Context, type Database } from "./verbinding.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";

/** Alle tabellen met club_id. Een test hieronder controleert dat deze lijst compleet is. */
const CLUBTABELLEN = [
  "abonnement",
  "abonnement_uitzondering",
  "seizoen",
  "seizoen_concept",
  "veteranencategorie",
  "spelvorm",
  "lichting",
  "lichting_categorie",
  "accommodatie",
  "veld",
  "team",
  "vaste_training",
  "speler",
  "contactpersoon",
  "beschikbaarheid",
  "teamlidmaatschap",
  "spelerimport",
  "spelerimport_regel",
  "staflid",
  "staflid_lichting",
  "stafrol",
  "uitnodiging",
  "privacyverzoek",
  "logboek",
  "idempotentie",
  "analysefilter",
  "wedstrijd",
  "wedstrijdspeler",
  "gebeurtenis",
  "gebeurtenissoort",
  "training",
  "trainingsonderdeel",
  "oefening",
  "aanwezigheid",
  "ai_koppeling",
  "ai_voorstel",
  "ai_wijziging",
] as const;

/**
 * Tabellen met club_id die geen clubtabel zijn: de mailwachtrij (besluit A7) hoort bij de
 * inlogmodule; de api-rol mag er alleen mails voor de eigen club in zetten, niet lezen.
 */
const OVERIGE_TABELLEN_MET_CLUB_ID = ["uitgaande_mail"] as const;

/** Tabellen zonder persoons- of clubgegevens; die hebben geen row-level security. */
const OPEN_TABELLEN = ["functie", "knvb_standaard", "knvb_standaard_regel"];

/** PostgreSQL-foutcodes. */
const GEEN_RECHT = "42501";
const UNIEK = "23505";
const VERWIJZING = "23503";
const CONTROLE = "23514";
const UITSLUITING = "23P01";

async function foutcode(belofte: Promise<unknown>): Promise<string | undefined> {
  try {
    await belofte;
  } catch (fout) {
    const f = fout as { code?: string; cause?: { code?: string } };
    return f.cause?.code ?? f.code;
  }
  return undefined;
}

const TERUGDRAAIEN = Symbol("terugdraaien");

/** Voer werk uit binnen een club en draai het daarna terug, zodat de testgegevens gelijk blijven. */
async function probeer<T>(pool: pg.Pool, context: Context, werk: (db: Database) => Promise<T>): Promise<T> {
  let resultaat: T | undefined;
  try {
    await alsClub(pool, context, async (db) => {
      resultaat = await werk(db);
      throw TERUGDRAAIEN;
    });
  } catch (fout) {
    if (fout !== TERUGDRAAIEN) throw fout;
  }
  return resultaat as T;
}

async function aantal(db: Database, tabel: string, voorwaarde = "true"): Promise<number> {
  const r = await db.execute<{ n: number }>(sql.raw(`select count(*)::int as n from ${tabel} where ${voorwaarde}`));
  return r.rows[0]!.n;
}

describe.skipIf(!TEST_DATABASE_URL)("clubscheiding", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let waterkant: Testclub;
  let oostkade: Testclub;
  let ctxWaterkant: Context;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(tdb.beheerDb, "v.v. De Waterkant", "Riverdam", "Waterkant");
    oostkade = await maakTestclub(tdb.beheerDb, "SV Oostkade", "Oostkade", "Oostkade");
    pool = maakPool(tdb.url);
    ctxWaterkant = { clubId: waterkant.clubId, accountId: waterkant.accountId, staflidId: waterkant.staflidId };
  }, 60_000);

  afterAll(async () => {
    await pool?.end();
    await tdb?.opruimen();
  });

  it("elke tabel met club_id staat in de lijst, met row-level security ook voor de eigenaar", async () => {
    const r = await tdb.beheer.query<{ tabel: string; rls: boolean; force: boolean }>(`
      select c.relname as tabel, c.relrowsecurity as rls, c.relforcerowsecurity as force
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
        and exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'club_id' and not a.attisdropped)
      order by 1`);
    expect(r.rows.map((x) => x.tabel).sort()).toEqual([...CLUBTABELLEN, ...OVERIGE_TABELLEN_MET_CLUB_ID].sort());
    for (const rij of r.rows) {
      expect(rij, rij.tabel).toMatchObject({ rls: true, force: true });
    }
  });

  it("alle andere tabellen met gegevens hebben ook row-level security", async () => {
    const r = await tdb.beheer.query<{ tabel: string }>(`
      select c.relname as tabel from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not (c.relrowsecurity and c.relforcerowsecurity)
      order by 1`);
    expect(r.rows.map((x) => x.tabel)).toEqual(OPEN_TABELLEN);
  });

  it("zonder club in de context ziet de api-rol niets", async () => {
    await alsClub(pool, {}, async (db) => {
      for (const tabel of [...CLUBTABELLEN, "club", "account"]) {
        expect(await aantal(db, tabel), tabel).toBe(0);
      }
    });
  });

  it("binnen een club ziet de api-rol in elke tabel alleen die club", async () => {
    await alsClub(pool, ctxWaterkant, async (db) => {
      for (const tabel of CLUBTABELLEN) {
        expect(await aantal(db, tabel), tabel).toBeGreaterThan(0);
        expect(await aantal(db, tabel, `club_id <> '${waterkant.clubId}'`), tabel).toBe(0);
      }
      const clubs = await db.select({ naam: s.club.naam }).from(s.club);
      expect(clubs).toEqual([{ naam: "v.v. De Waterkant" }]);
    });
  });

  it("de api-rol kan geen rijen voor een andere club toevoegen", async () => {
    const code = await foutcode(
      probeer(pool, ctxWaterkant, (db) =>
        db.insert(s.speler).values({ clubId: oostkade.clubId, voornaam: "Mert", achternaam: "Aksoy", geboortejaar: 2015 }),
      ),
    );
    expect(code).toBe(GEEN_RECHT);
  });

  it("wijzigen en verwijderen raken een andere club niet", async () => {
    const r = await probeer(pool, ctxWaterkant, async (db) => {
      const gewijzigd = await db.update(s.speler).set({ achternaam: "Gewijzigd" }).where(eq(s.speler.id, oostkade.spelerId));
      const verwijderd = await db.delete(s.speler).where(eq(s.speler.id, oostkade.spelerId));
      return { gewijzigd: gewijzigd.rowCount, verwijderd: verwijderd.rowCount };
    });
    expect(r).toEqual({ gewijzigd: 0, verwijderd: 0 });
    const [speler] = await tdb.beheerDb.select().from(s.speler).where(eq(s.speler.id, oostkade.spelerId));
    expect(speler?.achternaam).toBe("Berg Oostkade");
  });

  it("een verwijzing naar een rij van een andere club kan niet, ook niet buiten de api-rol om", async () => {
    const rij = {
      clubId: waterkant.clubId,
      teamId: waterkant.teamId,
      seizoenId: waterkant.seizoenId,
      spelerId: oostkade.spelerId,
    };
    expect(await foutcode(probeer(pool, ctxWaterkant, (db) => db.insert(s.teamlidmaatschap).values(rij)))).toBe(VERWIJZING);
    expect(await foutcode(tdb.beheerDb.insert(s.teamlidmaatschap).values(rij))).toBe(VERWIJZING);
  });

  it("een teamlidmaatschap hoort altijd bij het seizoen van het team", async () => {
    const code = await foutcode(
      probeer(pool, ctxWaterkant, async (db) => {
        const [ander] = await db
          .insert(s.seizoen)
          .values({ clubId: waterkant.clubId, naam: "2027-2028", startdatum: "2027-07-01", einddatum: "2028-06-30" })
          .returning();
        await db.update(s.teamlidmaatschap).set({ beeindigdOp: sql`current_date`, eindeReden: "verplaatst" });
        await db.insert(s.teamlidmaatschap).values({
          clubId: waterkant.clubId,
          teamId: waterkant.teamId,
          seizoenId: ander!.id,
          spelerId: waterkant.spelerId,
        });
      }),
    );
    expect(code).toBe(VERWIJZING);
  });

  it("een club ziet alleen het eigen account en de accounts van haar staf, zonder wachtwoord", async () => {
    await alsClub(pool, ctxWaterkant, async (db) => {
      const accounts = await db.select({ id: s.account.id }).from(s.account);
      expect(accounts).toEqual([{ id: waterkant.accountId }]);
    });
    const code = await foutcode(
      alsClub(pool, ctxWaterkant, (db) => db.select({ hash: s.account.wachtwoordHash }).from(s.account)),
    );
    expect(code).toBe(GEEN_RECHT);
  });

  it("de api-rol kan de status van de club en de notitie van het abonnement niet aanraken", async () => {
    expect(
      await foutcode(probeer(pool, ctxWaterkant, (db) => db.update(s.club).set({ status: "gearchiveerd" }))),
    ).toBe(GEEN_RECHT);
    expect(
      await foutcode(alsClub(pool, ctxWaterkant, (db) => db.select({ notitie: s.abonnement.notitie }).from(s.abonnement))),
    ).toBe(GEEN_RECHT);
  });

  describe("logboek (D6)", () => {
    it("de api-rol kan regels toevoegen en lezen, maar niet wijzigen of verwijderen", async () => {
      expect(
        await foutcode(probeer(pool, ctxWaterkant, (db) => db.update(s.logboek).set({ actie: "verwijderd" }))),
      ).toBe(GEEN_RECHT);
      expect(await foutcode(probeer(pool, ctxWaterkant, (db) => db.delete(s.logboek)))).toBe(GEEN_RECHT);
    });

    it("logboek_wis_persoon wist de waarden van die persoon, alleen in de eigen club", async () => {
      const r = await probeer(pool, ctxWaterkant, async (db) => {
        const vreemd = await db.execute<{ n: number }>(
          sql`select logboek_wis_persoon('speler', ${oostkade.spelerId}) as n`,
        );
        const eigen = await db.execute<{ n: number }>(
          sql`select logboek_wis_persoon('speler', ${waterkant.spelerId}) as n`,
        );
        const regels = await db.select().from(s.logboek).where(eq(s.logboek.spelerId, waterkant.spelerId));
        return { vreemd: vreemd.rows[0]!.n, eigen: eigen.rows[0]!.n, regels };
      });
      expect(r.vreemd).toBe(0);
      expect(r.eigen).toBe(1);
      const gewist = r.regels.find((x) => x.actie === "gewijzigd");
      expect(gewist?.wijzigingen).toEqual([{ veld: "achternaam", oud: "gewist", nieuw: "gewist" }]);
      expect(r.regels.some((x) => x.actie === "persoonsgegevens_gewist")).toBe(true);
    });
  });

  describe("platformbeheer (D7)", () => {
    it("ziet clubs en aantallen, maar geen spelers, teams of logboek", async () => {
      await alsPlatform(pool, {}, async (db) => {
        expect(await aantal(db, "club")).toBe(2);
        const cijfers = await db.execute<{ actieve_teams: string; actieve_gebruikers: string; open_uitnodigingen: string }>(
          sql`select * from platform_kerncijfers()`,
        );
        expect(cijfers.rows.map((x) => Number(x.actieve_teams))).toEqual([1, 1]);
        expect(cijfers.rows.map((x) => Number(x.open_uitnodigingen))).toEqual([1, 1]);
        const beheerders = await db.execute(sql`select * from platform_clubbeheerders()`);
        expect(beheerders.rows).toHaveLength(2);
      });
      for (const tabel of ["speler", "team", "logboek", "contactpersoon", "staflid"]) {
        expect(await foutcode(alsPlatform(pool, {}, (db) => aantal(db, tabel))), tabel).toBe(GEEN_RECHT);
      }
    });

    it("de api-rol kan de platformfuncties niet gebruiken", async () => {
      expect(
        await foutcode(alsClub(pool, ctxWaterkant, (db) => db.execute(sql`select * from platform_kerncijfers()`))),
      ).toBe(GEEN_RECHT);
    });
  });

  describe("accounts bij uitnodigen (D2)", () => {
    it("vindt een bestaand account op e-mailadres, ook van een andere club, of maakt een nieuw aan", async () => {
      const r = await probeer(pool, ctxWaterkant, async (db) => {
        const bestaand = await db.execute<{ account_id: string; bestond: boolean }>(
          sql`select * from account_voor_uitnodiging('SANNE.OOSTKADE@voorbeeld.nl', 'Sanne', 'de Vries')`,
        );
        const nieuw = await db.execute<{ account_id: string; bestond: boolean }>(
          sql`select * from account_voor_uitnodiging('kees@voorbeeld.nl', 'Kees', 'Jansen')`,
        );
        return { bestaand: bestaand.rows[0]!, nieuw: nieuw.rows[0]! };
      });
      expect(r.bestaand).toEqual({ account_id: oostkade.accountId, bestond: true });
      expect(r.nieuw.bestond).toBe(false);
    });

    it("verwijdert een account niet zolang een andere club er een staflid bij heeft", async () => {
      // De testaccounts zijn niet geactiveerd; het account van SV Oostkade heeft daar een staflid.
      const verwijderd = await probeer(pool, ctxWaterkant, async (db) => {
        const r = await db.execute<{ v: boolean }>(
          sql`select account_verwijder_indien_ongebruikt(${oostkade.accountId}) as v`,
        );
        return r.rows[0]!.v;
      });
      expect(verwijderd).toBe(false);
    });
  });

  describe("regels in de database", () => {
    it("sleutels zijn UUID versie 7", async () => {
      expect(waterkant.spelerId[14]).toBe("7");
    });

    it("vult de technische velden met het staflid uit de context", async () => {
      const r = await probeer(pool, ctxWaterkant, async (db) => {
        const [nieuw] = await db
          .insert(s.speler)
          .values({ clubId: waterkant.clubId, voornaam: "Mila", achternaam: "Bakker", geboortejaar: 2015 })
          .returning();
        return nieuw!;
      });
      expect(r.aangemaaktDoor).toBe(waterkant.staflidId);
      expect(r.gewijzigdDoor).toBe(waterkant.staflidId);
    });

    it("per club één actief seizoen, en seizoenen overlappen niet (S09)", async () => {
      expect(
        await foutcode(
          probeer(pool, ctxWaterkant, (db) =>
            db.insert(s.seizoen).values({
              clubId: waterkant.clubId,
              naam: "2027-2028",
              startdatum: "2027-07-01",
              einddatum: "2028-06-30",
              status: "actief",
            }),
          ),
        ),
      ).toBe(UNIEK);
      expect(
        await foutcode(
          probeer(pool, ctxWaterkant, (db) =>
            db.insert(s.seizoen).values({
              clubId: waterkant.clubId,
              naam: "2027-2028",
              startdatum: "2027-06-01",
              einddatum: "2028-06-30",
            }),
          ),
        ),
      ).toBe(UITSLUITING);
    });

    it("één lopende vaste selectie per seizoen; na beëindigen kan een nieuwe (D3)", async () => {
      const nieuwTeam = (db: Database) =>
        db
          .insert(s.team)
          .values({
            clubId: waterkant.clubId,
            seizoenId: waterkant.seizoenId,
            categorie: "JO",
            leeftijdsklasse: 11,
            volgnummer: 1,
            spelvorm: 8,
            periodes: 2,
            minutenPerPeriode: 30,
            timeOut: true,
            wisselregel: "doorlopend",
            veldafmeting: "half",
          })
          .returning();
      const lidmaatschap = (teamId: string) => ({
        clubId: waterkant.clubId,
        teamId,
        seizoenId: waterkant.seizoenId,
        spelerId: waterkant.spelerId,
      });

      expect(
        await foutcode(
          probeer(pool, ctxWaterkant, async (db) => {
            const [team] = await nieuwTeam(db);
            await db.insert(s.teamlidmaatschap).values(lidmaatschap(team!.id));
          }),
        ),
      ).toBe(UNIEK);

      const aantalLopend = await probeer(pool, ctxWaterkant, async (db) => {
        const [team] = await nieuwTeam(db);
        await db
          .update(s.teamlidmaatschap)
          .set({ beeindigdOp: sql`current_date`, eindeReden: "verplaatst" })
          .where(eq(s.teamlidmaatschap.spelerId, waterkant.spelerId));
        await db.insert(s.teamlidmaatschap).values({ ...lidmaatschap(team!.id), rugnummer: 7 });
        return aantal(db, "teamlidmaatschap", "beeindigd_op is null");
      });
      expect(aantalLopend).toBe(1);
    });

    it("rugnummers zijn uniek binnen het team (4.7)", async () => {
      const code = await foutcode(
        probeer(pool, ctxWaterkant, async (db) => {
          const [speler] = await db
            .insert(s.speler)
            .values({ clubId: waterkant.clubId, voornaam: "Mila", achternaam: "Bakker", geboortejaar: 2016 })
            .returning();
          await db.insert(s.teamlidmaatschap).values({
            clubId: waterkant.clubId,
            teamId: waterkant.teamId,
            seizoenId: waterkant.seizoenId,
            spelerId: speler!.id,
            type: "invaller",
            rugnummer: 7,
          });
        }),
      );
      expect(code).toBe(UNIEK);
    });

    it("perioden van onbeschikbaarheid overlappen niet (D4)", async () => {
      const periode = (van: string, tot: string | null) => ({
        clubId: waterkant.clubId,
        spelerId: waterkant.spelerId,
        soort: "afwezig",
        van,
        tot,
      });
      expect(
        await foutcode(probeer(pool, ctxWaterkant, (db) => db.insert(s.beschikbaarheid).values(periode("2027-02-01", "2027-02-07")))),
      ).toBe(UITSLUITING);
      const code = await foutcode(
        probeer(pool, ctxWaterkant, async (db) => {
          await db
            .update(s.beschikbaarheid)
            .set({ tot: "2026-12-20" })
            .where(eq(s.beschikbaarheid.spelerId, waterkant.spelerId));
          await db.insert(s.beschikbaarheid).values(periode("2027-02-01", "2027-02-07"));
        }),
      );
      expect(code).toBeUndefined();
    });

    it("maximaal 5 vaste trainingen per team (4.5)", async () => {
      const code = await foutcode(
        probeer(pool, ctxWaterkant, async (db) => {
          for (let dag = 3; dag <= 7; dag++) {
            await db
              .insert(s.vasteTraining)
              .values({ clubId: waterkant.clubId, teamId: waterkant.teamId, dag, begintijd: "18:00", eindtijd: "19:00" });
          }
        }),
      );
      expect(code).toBe(CONTROLE);
    });

    it("een geanonimiseerde speler heeft geen naam meer (S23)", async () => {
      const code = await foutcode(
        probeer(pool, ctxWaterkant, (db) =>
          db
            .update(s.speler)
            .set({ status: "geanonimiseerd", vertrekdatum: "2026-12-01", geanonimiseerdOp: new Date() })
            .where(eq(s.speler.id, waterkant.spelerId)),
        ),
      );
      expect(code).toBe(CONTROLE);
    });

    it("maximaal 2 contacten per speler (D5)", async () => {
      const code = await foutcode(
        probeer(pool, ctxWaterkant, (db) =>
          db.insert(s.contactpersoon).values({ clubId: waterkant.clubId, spelerId: waterkant.spelerId, volgorde: 3, naam: "Opa" }),
        ),
      );
      expect(code).toBe(CONTROLE);
    });
  });
});
