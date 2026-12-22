/**
 * Bewaartermijnen van de inlogmodule (besluit A8h), voor de nachtelijke taak:
 * inlogpogingen (met IP-adres) 30 dagen; sessies, onthouden apparaten en eenmalige links tot
 * 30 dagen na verlopen, gebruik of intrekken; mailtellers na 2 dagen.
 */
import { sql } from "drizzle-orm";
import type pg from "pg";
import { alsAuthVoorMail } from "../db/verbinding.js";

/** Sleutels van alle profielfoto's in gebruik, voor het opruimen van de bucket (B6f). */
export async function profielfotosInGebruik(pool: pg.Pool): Promise<string[]> {
  return alsAuthVoorMail(pool, async (db) =>
    (await db.execute<{ sleutel: string }>(sql`select profielfoto as sleutel from account where profielfoto is not null`)).rows.map((r) => r.sleutel),
  );
}

export async function ruimInloggegevensOp(pool: pg.Pool): Promise<Record<string, number>> {
  return alsAuthVoorMail(pool, async (db) => {
    const tel = async (q: ReturnType<typeof sql>) => (await db.execute(q)).rowCount ?? 0;
    return {
      inlogpoging: await tel(sql`delete from inlogpoging where tijd < now() - interval '30 days'`),
      sessie: await tel(sql`
        delete from sessie where coalesce(ingetrokken_op, verloopt_op) < now() - interval '30 days'`),
      vertrouwd_apparaat: await tel(sql`
        delete from vertrouwd_apparaat where coalesce(ingetrokken_op, verloopt_op) < now() - interval '30 days'`),
      account_token: await tel(sql`
        delete from account_token where coalesce(gebruikt_op, verloopt_op) < now() - interval '30 days'`),
      mailteller: await tel(sql`delete from mailteller where uur < now() - interval '2 days'`),
    };
  });
}
