/**
 * Hulpmiddelen voor de tests van de beheerroutes: een ingelogde browser per rol, zonder het
 * inlogscherm te doorlopen (dat testen de tests van de inlogmodule).
 */
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { hashSleutel } from "../auth/geheimen.js";
import * as s from "../db/schema/index.js";
import type { Database } from "../db/verbinding.js";
import { Browser } from "./auth.js";

export type Testrol =
  | { clubrol: "clubbeheerder" }
  | { clubrol: "technisch_coordinator"; heleClub?: boolean; lichtingIds?: string[] }
  | { clubrol: "geen"; teamId?: string; teamrol?: "coach" | "trainer" | "assistent" | "teammanager" };

/**
 * Een staflid met een actief account, tweestapsverificatie aan en een geldige sessie in de browser.
 * `db` is de verbinding als eigenaar (testgegevens klaarzetten).
 */
export async function ingelogdStaflid(
  app: FastifyInstance,
  db: Database,
  clubId: string,
  rol: Testrol,
): Promise<{ browser: Browser; accountId: string; staflidId: string }> {
  const n = randomUUID().slice(0, 8);
  const [account] = await db
    .insert(s.account)
    .values({
      email: `${rol.clubrol}.${n}@voorbeeld.nl`,
      voornaam: "Test",
      achternaam: `${rol.clubrol} ${n}`,
      status: "actief",
      wachtwoordHash: "niet-gebruikt",
      // Tweestapsverificatie staat aan, zodat A5 de sessie niet tegenhoudt.
      tweestapGeheim: "niet-gebruikt",
      tweestapActiefSinds: new Date(),
    })
    .returning();
  const [staflid] = await db
    .insert(s.staflid)
    .values({
      clubId,
      accountId: account!.id,
      clubrol: rol.clubrol,
      tcHeleClub: rol.clubrol === "technisch_coordinator" ? (rol.heleClub ?? false) : false,
    })
    .returning();
  if (rol.clubrol === "technisch_coordinator") {
    for (const lichtingId of rol.lichtingIds ?? []) {
      await db.insert(s.staflidLichting).values({ clubId, staflidId: staflid!.id, lichtingId });
    }
  }
  if (rol.clubrol === "geen" && rol.teamId) {
    await db.insert(s.stafrol).values({ clubId, staflidId: staflid!.id, teamId: rol.teamId, rol: rol.teamrol ?? "coach" });
  }
  const sleutel = `test-${randomUUID()}-${randomUUID()}`;
  await db.execute(sql`
    insert into sessie (account_id, token_hash, fase, verloopt_op)
    values (${account!.id}, ${hashSleutel(sleutel)}, 'actief', now() + interval '1 day')`);
  const browser = new Browser(app);
  browser.cookies.set("sessie", sleutel);
  return { browser, accountId: account!.id, staflidId: staflid!.id };
}
