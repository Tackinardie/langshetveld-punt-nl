/** Een verbroken databaseverbinding mag de API niet stoppen: de pool ruimt haar op en maakt een nieuwe. */
import { sql } from "drizzle-orm";
import type pg from "pg";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";
import { alsClub, maakPool, type Database } from "./verbinding.js";

describe.skipIf(!TEST_DATABASE_URL)("verbroken databaseverbinding", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);

  const pidVan = async (db: Database) => (await db.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)).rows[0]!.pid;
  const verbreek = async (pid: number) => {
    await tdb.beheerDb.execute(sql`select pg_terminate_backend(${pid}::int)`);
    await vi.waitFor(() => expect(log).toHaveBeenCalled());
  };

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    pool = maakPool(tdb.url, undefined, 1);
  }, 60_000);
  afterEach(() => log.mockClear());
  afterAll(async () => {
    log.mockRestore();
    await pool?.end();
    await tdb?.opruimen();
  });

  it("een ongebruikte verbinding: het volgende verzoek krijgt een nieuwe", async () => {
    const pid = await alsClub(pool, {}, pidVan);
    await verbreek(pid);
    expect(await alsClub(pool, {}, pidVan)).not.toBe(pid);
    expect(log).toHaveBeenCalledExactlyOnceWith("Databaseverbinding verbroken (57P01)");
  });

  it("midden in een transactie: dat verzoek mislukt met de eigen fout, het volgende lukt", async () => {
    let pid = 0;
    const verzoek = alsClub(pool, {}, async (db) => {
      pid = await pidVan(db);
      await verbreek(pid);
      throw new Error("eigen fout");
    });
    await expect(verzoek).rejects.toThrow("eigen fout");
    expect(await alsClub(pool, {}, pidVan)).not.toBe(pid);
  });
});
