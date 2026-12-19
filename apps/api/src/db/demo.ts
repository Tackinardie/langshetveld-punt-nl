/**
 * Inlogaccounts voor de voorbeeldclub, alleen lokaal: om de beheermodule te bekijken en voor de
 * schermafdrukken (besluit V2). Draait na db:voorbeeld. Alle namen zijn verzonnen.
 *
 * Gebruik: DATABASE_URL=postgres://… pnpm --filter @langshetveld/api db:demo
 *
 * Wachtwoord en tweestapsgeheim zijn vaste demowaarden en geen geheim: het script weigert buiten
 * lokaal (OMGEVING=lokaal is de standaard) en de accounts bestaan alleen in een lokale database.
 */
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { leesConfig } from "../config.js";
import { hashHerstelcode, hashSleutel, hashWachtwoord, leesSleutelring, maakHerstelcode, versleutel } from "../auth/geheimen.js";
import * as s from "./schema/index.js";
import { maakPool } from "./verbinding.js";

export const DEMO_WACHTWOORD = "langs het veld demo";
/** Base32-geheim voor de authenticator-app (ook bruikbaar in de schermafdrukken). */
export const DEMO_TWEESTAPGEHEIM = "JBSWY3DPEHPK3PXP";
export const DEMO_UITNODIGING = { geldig: "demo-uitnodiging-geldig-waterkant-0001", verlopen: "demo-uitnodiging-verlopen-waterkant-0001" };

export const DEMO_ACCOUNTS = {
  clubbeheerder: { email: "kees.bakker@voorbeeld.nl", voornaam: "Kees", achternaam: "Bakker" },
  tc: { email: "ilse.verbeek@voorbeeld.nl", voornaam: "Ilse", achternaam: "Verbeek" },
  trainer: { email: "daan.visser@voorbeeld.nl", voornaam: "Daan", achternaam: "Visser" },
  platform: { email: "joris.vandam@voorbeeld.nl", voornaam: "Joris", achternaam: "van Dam" },
} as const;

export async function maakDemoaccounts(databaseUrl: string): Promise<void> {
  const config = leesConfig();
  if (config.OMGEVING !== "lokaal") throw new Error("db:demo draait alleen lokaal");
  const ring = leesSleutelring(config.TWEESTAP_SLEUTELS);
  const herstelSleutel = Buffer.from(config.HERSTELCODE_SLEUTEL, "base64");
  const pool = maakPool(databaseUrl);
  const db = drizzle(pool, { schema: s });
  const hash = await hashWachtwoord(DEMO_WACHTWOORD);
  try {
    await db.transaction(async (tx) => {
      const club = (await tx.execute<{ id: string }>(sql`select id from club where naam = 'v.v. De Waterkant'`)).rows[0];
      if (!club) throw new Error("Draai eerst db:voorbeeld");
      const staf = (
        await tx.execute<{ staflid_id: string; account_id: string; clubrol: string; rol: string | null; team: string | null }>(sql`
          select s.id as staflid_id, s.account_id, s.clubrol, r.rol, t.categorie || coalesce(t.leeftijdsklasse::text, '') || '-' || t.volgnummer as team
          from staflid s left join stafrol r on r.staflid_id = s.id left join team t on t.id = r.team_id
          where s.club_id = ${club.id} order by s.aangemaakt_op, s.id`)
      ).rows;
      /** Een jeugdteam op naam, zoals "MO11-1". */
      const team = async (naam: string) => {
        const [, categorie, klasse, nummer] = /^([A-Z]+)(\d+)-(\d+)$/.exec(naam)!;
        const r = await tx.execute<{ id: string }>(sql`
          select id from team where club_id = ${club.id} and categorie = ${categorie} and leeftijdsklasse = ${Number(klasse)} and volgnummer = ${Number(nummer)}`);
        return r.rows[0]!.id;
      };

      const activeer = async (accountId: string, p: { email: string; voornaam: string; achternaam: string }, tweestap: boolean) => {
        await tx.execute(sql`
          update account set email = ${p.email}, voornaam = ${p.voornaam}, achternaam = ${p.achternaam}, status = 'actief',
            wachtwoord_hash = ${hash}, wachtwoord_gewijzigd_op = now() - interval '104 days',
            tweestap_geheim = ${tweestap ? versleutel(ring, DEMO_TWEESTAPGEHEIM) : null},
            tweestap_actief_sinds = ${tweestap ? sql`now()` : null}
          where id = ${accountId}`);
        await tx.execute(sql`update uitnodiging set status = 'geaccepteerd' where staflid_id in (select id from staflid where account_id = ${accountId})`);
        // Met tweestap: 8 van de 10 herstelcodes nog over (S21).
        await tx.execute(sql`delete from herstelcode where account_id = ${accountId}`);
        for (let i = 0; tweestap && i < 8; i++) {
          await tx.execute(sql`insert into herstelcode (account_id, code_hash) values (${accountId}, ${hashHerstelcode(herstelSleutel, maakHerstelcode())})`);
        }
      };

      const cb = staf.find((x) => x.clubrol === "clubbeheerder")!;
      await activeer(cb.account_id, DEMO_ACCOUNTS.clubbeheerder, true);
      await tx.execute(sql`update account set telefoon = '06 12 34 56 78' where id = ${cb.account_id}`);

      const tc = staf.find((x) => x.clubrol === "technisch_coordinator")!;
      await activeer(tc.account_id, DEMO_ACCOUNTS.tc, false);
      await tx.execute(sql`update account set diplomas = array['pupillentrainer', 'uefa_c'] where id = ${tc.account_id}`);
      await tx.insert(s.stafrol).values({ clubId: club.id, staflidId: tc.staflid_id, teamId: await team("MO11-1"), rol: "coach" }).onConflictDoNothing();

      const trainer = staf.find((x) => x.rol === "trainer" && x.team === "JO10-1")!;
      await activeer(trainer.account_id, DEMO_ACCOUNTS.trainer, false);

      // Twee uitnodigingen met een bekende sleutel: een geldige en een verlopen (S02).
      const open = (
        await tx.execute<{ staflid_id: string; status: string }>(sql`
          select staflid_id, status from uitnodiging where club_id = ${club.id} and status in ('verstuurd', 'verlopen') order by verstuurd_op`)
      ).rows;
      const geldig = open.find((u) => u.status === "verstuurd");
      const verlopen = open.find((u) => u.status === "verlopen");
      if (geldig) await tx.execute(sql`update uitnodiging set token_hash = ${hashSleutel(DEMO_UITNODIGING.geldig)} where staflid_id = ${geldig.staflid_id}`);
      if (verlopen) await tx.execute(sql`update uitnodiging set token_hash = ${hashSleutel(DEMO_UITNODIGING.verlopen)} where staflid_id = ${verlopen.staflid_id}`);

      // Een afgesloten vorig seizoen, voor de seizoenkiezer en de alleen-lezenbanner.
      await tx
        .insert(s.seizoen)
        .values({ clubId: club.id, naam: "2025-2026", startdatum: "2025-07-01", einddatum: "2026-06-30", status: "afgesloten" })
        .onConflictDoNothing();

      const p = DEMO_ACCOUNTS.platform;
      await tx
        .insert(s.account)
        .values({
          email: p.email,
          voornaam: p.voornaam,
          achternaam: p.achternaam,
          status: "actief",
          wachtwoordHash: hash,
          isPlatformbeheerder: true,
          tweestapGeheim: versleutel(ring, DEMO_TWEESTAPGEHEIM),
          tweestapActiefSinds: new Date(),
        })
        .onConflictDoNothing();
    });
  } finally {
    await pool.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL ontbreekt");
    process.exit(1);
  }
  await maakDemoaccounts(url);
  console.log(`Demoaccounts klaar. Wachtwoord: "${DEMO_WACHTWOORD}"; tweestapsgeheim: ${DEMO_TWEESTAPGEHEIM}`);
  for (const [rol, a] of Object.entries(DEMO_ACCOUNTS)) console.log(`  ${rol.padEnd(14)} ${a.email}`);
}
