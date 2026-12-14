/** De voorbeelddata van De Waterkant (D10l) laadt foutloos en klopt met fase 1, 2.6. */
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { laadVoorbeelddata } from "./voorbeelddata.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";

describe.skipIf(!TEST_DATABASE_URL)("voorbeelddata De Waterkant", () => {
  let tdb: Testdatabase;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
  }, 60_000);

  afterAll(async () => {
    await tdb?.opruimen();
  });

  it("maakt 18 teams, 320 spelers en 45 stafleden, en een tweede keer niets", async () => {
    const eerste = await laadVoorbeelddata(tdb.url);
    expect(eerste).toMatchObject({ bestondAl: false, teams: 18, spelers: 320, staf: 45 });
    expect(await laadVoorbeelddata(tdb.url)).toEqual({ bestondAl: true });

    const c = new pg.Client({ connectionString: tdb.url });
    await c.connect();
    const r = await c.query<{ zonder_team: number; uitnodigingen: number }>(`
      select
        (select count(*)::int from speler s
          where not exists (select 1 from teamlidmaatschap t where t.speler_id = s.id)) as zonder_team,
        (select count(*)::int from uitnodiging) as uitnodigingen`);
    await c.end();
    expect(r.rows[0]).toEqual({ zonder_team: 18, uitnodigingen: 5 });
  }, 60_000);
});
