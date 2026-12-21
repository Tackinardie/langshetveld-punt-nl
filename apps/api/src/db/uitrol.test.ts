/** Database klaarzetten bij de uitrol (docs/uitrol.md, B3 en B4). */
import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { geheugenOpslag } from "../opslag/opslag.js";
import { nachtelijkeTaak } from "../taken/nachtelijk.js";
import { maakTestclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";
import { bereidDatabaseVoor, zorgVoorDatabase } from "./uitrol.js";
import { maakPool } from "./verbinding.js";

describe.skipIf(!TEST_DATABASE_URL)("uitrol: database klaarzetten", () => {
  let tdb: Testdatabase;
  // Rollen gelden voor de hele server: een eigen naam per testrun, achteraf opgeruimd.
  const gebruiker = `langshetveld_app_${randomBytes(4).toString("hex")}`;
  const wachtwoord = randomBytes(12).toString("hex");

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    await tdb.beheer.query(`CREATE ROLE ${gebruiker} LOGIN PASSWORD '${wachtwoord}'`);
  }, 60_000);

  afterAll(async () => {
    await tdb?.opruimen();
    const c = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await c.connect();
    await c.query(`DROP ROLE IF EXISTS ${gebruiker}`);
    await c.end();
  });

  function alsApiGebruiker(): pg.Client {
    const url = new URL(tdb.url);
    url.username = gebruiker;
    url.password = wachtwoord;
    return new pg.Client({ connectionString: url.toString() });
  }

  it("kent de rollen toe, maakt eenmalig de eerste platformbeheerder en is herhaalbaar", async () => {
    const apiUrl = new URL(tdb.url);
    apiUrl.username = gebruiker;
    apiUrl.password = wachtwoord;
    const opties = {
      databaseUrl: tdb.url,
      apiGebruiker: gebruiker,
      apiDatabaseUrl: apiUrl.toString(),
      eersteBeheerder: " Beheer@Voorbeeld.nl ",
    };
    expect(await bereidDatabaseVoor(opties)).toEqual({ apiGebruiker: gebruiker, eersteBeheerder: "aangemaakt" });
    expect(await bereidDatabaseVoor(opties)).toEqual({ apiGebruiker: gebruiker, eersteBeheerder: "bestond_al" });

    const r = await tdb.beheer.query<{ email: string; status: string; is_platformbeheerder: boolean; heeft_hash: boolean }>(
      "select email, status, is_platformbeheerder, wachtwoord_hash is not null as heeft_hash from account",
    );
    expect(r.rows).toEqual([{ email: "beheer@voorbeeld.nl", status: "actief", is_platformbeheerder: true, heeft_hash: true }]);
  });

  it("de nachtelijke taak draait als api-gebruiker, zonder eigen rechten (zoals op test en productie)", async () => {
    await maakTestclub(tdb.beheerDb, "v.v. De Waterkant", "Riverdam", "Waterkant");
    const url = new URL(tdb.url);
    url.username = gebruiker;
    url.password = wachtwoord;
    const pool = maakPool(url.toString());
    try {
      const verslag = await nachtelijkeTaak(pool, geheugenOpslag());
      expect(verslag.fouten).toEqual([]);
      expect(verslag.clubs).toBe(1);
    } finally {
      await pool.end();
    }
  });

  it("de api-gebruiker werkt alleen via de rollen, niet rechtstreeks op de tabellen", async () => {
    const c = alsApiGebruiker();
    await c.connect();
    try {
      await expect(c.query("select count(*) from account")).rejects.toThrow(/permission denied/);
      await expect(c.query("select count(*) from uitgaande_mail")).rejects.toThrow(/permission denied/);
      await c.query("BEGIN");
      await c.query("SET LOCAL ROLE langshetveld_platform");
      const r = await c.query<{ n: number }>("select count(*)::int as n from account where is_platformbeheerder");
      expect(r.rows[0]?.n).toBe(1);
      await c.query("ROLLBACK");
    } finally {
      await c.end();
    }
  });

  it("zonder EERSTE_BEHEERDER wordt geen account aangemaakt", async () => {
    expect(await bereidDatabaseVoor({ databaseUrl: tdb.url })).toEqual({ apiGebruiker: null, eersteBeheerder: "overgeslagen" });
  });
});

describe.skipIf(!TEST_DATABASE_URL)("uitrol: database aanmaken", () => {
  const naam = `langshetveld_uitrol_${randomBytes(4).toString("hex")}`;

  afterAll(async () => {
    const c = new pg.Client({ connectionString: TEST_DATABASE_URL });
    await c.connect();
    await c.query(`DROP DATABASE IF EXISTS ${naam} WITH (FORCE)`);
    await c.end();
  });

  it("maakt de database één keer aan; alleen wie CONNECT krijgt mag verbinden", async () => {
    const url = new URL(TEST_DATABASE_URL!);
    const onderhoud = url.pathname.replace(/^\//, "");
    url.pathname = `/${naam}`;
    expect(await zorgVoorDatabase(url.toString(), undefined, onderhoud)).toBe(true);
    expect(await zorgVoorDatabase(url.toString(), undefined, onderhoud)).toBe(false);

    const c = new pg.Client({ connectionString: url.toString() });
    await c.connect();
    const r = await c.query<{ publiek_verbinden: boolean; publiek_schema: boolean }>(`
      select has_database_privilege('public', current_database(), 'CONNECT') as publiek_verbinden,
             has_schema_privilege('public', 'public', 'USAGE') as publiek_schema`);
    await c.end();
    expect(r.rows[0]).toEqual({ publiek_verbinden: false, publiek_schema: true });
  });
});

