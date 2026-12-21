/**
 * De nachtelijke taak (API-04, techniek 03): draait elke nacht om 03:00 als Scaleway Serverless Job.
 *
 * Per club, elk onderdeel in een eigen transactie, zodat één fout de rest niet tegenhoudt:
 * - spelers anonimiseren van wie de datum van anonimiseren voorbij is (S32, kanaal systeem);
 * - logboekregels ouder dan 2 jaar verwijderen (S22);
 * - sleutels tegen dubbele invoer ouder dan 24 uur (B5d);
 * - afgelopen beschikbaarheid uit een vorig seizoen (D4);
 * - spelersfoto's 30 dagen nadat de club ze heeft uitgezet (S31);
 * - importconcepten en de regels voor ongedaan maken na 24 uur (S17, B7).
 * Daarna, voor het hele platform, de bewaartermijnen van de inlogmodule (A8h).
 * Bestanden gaan pas uit de bucket nadat de transactie is gelukt.
 */
import { sql } from "drizzle-orm";
import type pg from "pg";
import { ruimIdempotentieOp } from "../api/idempotentie.js";
import { log } from "../api/logboek.js";
import { anonimiseerSpeler } from "../api/privacy.js";
import { anonimiseerDatum, vandaagNL } from "../api/bewaartermijn.js";
import { ruimInloggegevensOp } from "../auth/opschonen.js";
import { alsClub, alsTaak, type Database } from "../db/verbinding.js";
import type { Opslag } from "../opslag/opslag.js";

export const FOTOS_WEG_NA_DAGEN = 30;
export const IMPORT_BEWAREN_UUR = 24;

export type Verslag = {
  clubs: number;
  tellers: Record<string, number>;
  fouten: { club?: string; onderdeel: string; fout: string }[];
};

type Logger = (bericht: string, gegevens?: Record<string, unknown>) => void;

const aantal = async (db: Database, q: ReturnType<typeof sql>) => (await db.execute(q)).rowCount ?? 0;

export async function nachtelijkeTaak(pool: pg.Pool, opslag: Opslag, logger: Logger = () => {}): Promise<Verslag> {
  const verslag: Verslag = { clubs: 0, tellers: {}, fouten: [] };
  const tel = (naam: string, n: number) => (verslag.tellers[naam] = (verslag.tellers[naam] ?? 0) + n);
  const ruimBestandenOp = async (sleutels: (string | null)[]) => {
    for (const s of sleutels) {
      if (!s) continue;
      try {
        await opslag.verwijder(s);
        tel("bestanden", 1);
      } catch (f) {
        logger("Bestand niet verwijderd", { sleutel: s, fout: String(f) });
      }
    }
  };
  const probeer = async (club: string | undefined, onderdeel: string, werk: () => Promise<void>) => {
    try {
      await werk();
    } catch (f) {
      verslag.fouten.push({ club, onderdeel, fout: f instanceof Error ? f.message : String(f) });
      logger("Onderdeel mislukt", { club, onderdeel, fout: String(f) });
    }
  };

  // Als api-rol: de databasegebruiker van de taak heeft zelf geen rechten (D10d).
  const clubs = await alsTaak(pool, async (db) =>
    (await db.execute<{ club_id: string }>(sql`select club_id from nachtelijke_clubs()`)).rows.map((r) => r.club_id),
  );
  verslag.clubs = clubs.length;

  for (const clubId of clubs) {
    const inClub = <T>(werk: (db: Database) => Promise<T>) => alsClub(pool, { clubId }, werk);

    // S32: elke speler in een eigen transactie.
    await probeer(clubId, "anonimiseren", async () => {
      const ids = await inClub(async (db) =>
        (await db.execute<{ id: string }>(sql`
          select sp.id from speler sp where sp.status = 'vertrokken' and ${anonimiseerDatum("sp")} < ${vandaagNL}`)).rows.map((r) => r.id),
      );
      for (const id of ids) {
        await probeer(clubId, `anonimiseren ${id}`, async () => {
          const foto = await inClub((db) => anonimiseerSpeler(db, id, "systeem"));
          tel("geanonimiseerd", 1);
          await ruimBestandenOp([foto]);
        });
      }
    });

    await probeer(clubId, "opruimen", async () => {
      const bestanden = await inClub(async (db) => {
        tel("logboek", (await db.execute<{ n: number }>(sql`select logboek_opschonen() as n`)).rows[0]!.n);
        tel("idempotentie", await ruimIdempotentieOp(db));
        // D4: afgelopen perioden gaan weg aan het einde van het seizoen waarin ze eindigden.
        tel(
          "beschikbaarheid",
          await aantal(db, sql`
            delete from beschikbaarheid
            where tot is not null and tot < (select startdatum from seizoen where status = 'actief')`),
        );
        // S17: concepten en de regels voor ongedaan maken (met namen) na 24 uur.
        const concepten = await db.execute<{ bestand: string | null }>(sql`
          delete from spelerimport
          where status = 'concept' and aangemaakt_op < now() - make_interval(hours => ${IMPORT_BEWAREN_UUR}::int)
          returning bestand`);
        tel("importconcepten", concepten.rowCount ?? 0);
        tel(
          "importregels",
          await aantal(db, sql`
            delete from spelerimport_regel r using spelerimport i
            where i.club_id = r.club_id and i.id = r.import_id and i.status <> 'bezig'
              and coalesce(i.afgerond_op, i.aangemaakt_op) < now() - make_interval(hours => ${IMPORT_BEWAREN_UUR}::int)`),
        );
        const oudeBestanden = await db.execute<{ bestand: string | null }>(sql`
          update spelerimport i set bestand = null from spelerimport o
          where o.club_id = i.club_id and o.id = i.id and i.bestand is not null and i.status <> 'bezig'
            and i.aangemaakt_op < now() - make_interval(hours => ${IMPORT_BEWAREN_UUR}::int)
          returning o.bestand`);
        // S31: spelersfoto's 30 dagen nadat de club ze heeft uitgezet.
        const fotos = await db.execute<{ id: string; profielfoto: string }>(sql`
          update speler sp set profielfoto = null from speler o
          where o.club_id = sp.club_id and o.id = sp.id and sp.profielfoto is not null
            and (select profielfotos_uit_sinds from club where id = huidige_club()) < now() - make_interval(days => ${FOTOS_WEG_NA_DAGEN}::int)
          returning sp.id, o.profielfoto`);
        for (const f of fotos.rows) {
          await log(db, {
            actie: "gewijzigd",
            objecttype: "speler",
            objectId: f.id,
            spelerId: f.id,
            kanaal: "systeem",
            wijzigingen: [{ veld: "profielfoto", oud: "aanwezig", nieuw: null }],
          });
        }
        tel("spelersfotos", fotos.rows.length);
        return [...concepten.rows, ...oudeBestanden.rows].map((r) => r.bestand).concat(fotos.rows.map((f) => f.profielfoto));
      });
      await ruimBestandenOp(bestanden);
    });
  }

  await probeer(undefined, "inloggegevens", async () => {
    for (const [naam, n] of Object.entries(await ruimInloggegevensOp(pool))) tel(naam, n);
  });
  return verslag;
}
