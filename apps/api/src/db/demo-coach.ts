/**
 * Voorbeelddata voor de coach-app, alleen lokaal en na db:demo: coach Mark Jonker met twee teams, een
 * wedstrijdprogramma en trainingen rond vandaag. Alle namen zijn verzonnen (fictieve club v.v. De Waterkant).
 *
 * Gebruik: DATABASE_URL=postgres://… pnpm --filter @langshetveld/api db:demo-coach
 */
import { fileURLToPath } from "node:url";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { leesConfig } from "../config.js";
import { hashWachtwoord } from "../auth/geheimen.js";
import { DEMO_WACHTWOORD } from "./demo.js";
import * as s from "./schema/index.js";
import { maakPool } from "./verbinding.js";

export const DEMO_COACH = { email: "mark.jonker@voorbeeld.nl", voornaam: "Mark", achternaam: "Jonker" } as const;

const DAG = 24 * 60 * 60 * 1000;
/** Weken vanaf de komende zaterdag, tegenstander, thuis of uit, en bij gespeeld de stand voor De Waterkant (of afgelast). */
const PROGRAMMA: [number, string, "thuis" | "uit", "competitie" | "beker" | "oefen", ([number, number] | "afgelast")?][] = [
  [-4, "VV Zilverschans", "thuis", "competitie", [3, 2]],
  [-3, "FC Westerdijk", "uit", "competitie", [1, 1]],
  [-2, "SV Kreekoever", "uit", "competitie", [4, 1]],
  [-1, "VV Rietveld", "thuis", "competitie", [2, 3]],
  [0, "SV Oostkade", "thuis", "competitie"],
  [1, "FC Havenrand", "uit", "competitie"],
  [2, "SC Duinzicht", "thuis", "oefen", "afgelast"],
  [3, "VV Molenhoek", "thuis", "beker"],
];

export async function maakDemocoach(databaseUrl: string): Promise<void> {
  if (leesConfig().OMGEVING !== "lokaal") throw new Error("db:demo-coach draait alleen lokaal");
  const pool = maakPool(databaseUrl);
  const db = drizzle(pool, { schema: s });
  try {
    await db.transaction(async (tx) => {
      const club = (await tx.execute<{ id: string }>(sql`select id from club where naam = 'v.v. De Waterkant'`)).rows[0];
      if (!club) throw new Error("Draai eerst db:voorbeeld en db:demo");
      const clubId = club.id;
      if ((await tx.execute(sql`select 1 from account where email = ${DEMO_COACH.email}`)).rows.length) throw new Error("De democoach bestaat al");
      const team = async (klasse: number) =>
        (
          await tx.execute<{ id: string; spelvorm: number; periodes: number; minuten_per_periode: number }>(sql`
            select t.id, t.spelvorm, t.periodes, t.minuten_per_periode from team t join seizoen se on se.id = t.seizoen_id
            where t.club_id = ${clubId} and se.status = 'actief' and t.categorie = 'JO' and t.leeftijdsklasse = ${klasse} and t.volgnummer = 1`)
        ).rows[0]!;
      const eigen = await team(11);
      const tweede = await team(13);

      const [account] = await tx
        .insert(s.account)
        .values({ ...DEMO_COACH, status: "actief", wachtwoordHash: await hashWachtwoord(DEMO_WACHTWOORD) })
        .returning();
      const [staflid] = await tx.insert(s.staflid).values({ clubId, accountId: account!.id }).returning();
      await tx.insert(s.stafrol).values([
        { clubId, staflidId: staflid!.id, teamId: eigen.id, rol: "coach" },
        { clubId, staflidId: staflid!.id, teamId: tweede.id, rol: "trainer" },
      ]);

      const veld = (await tx.execute<{ id: string }>(sql`select id from veld where club_id = ${clubId} order by naam limit 1`)).rows[0]!;
      const spelers = (
        await tx.execute<{ speler_id: string; rugnummer: number | null }>(sql`
          select speler_id, rugnummer from teamlidmaatschap where team_id = ${eigen.id} and beeindigd_op is null order by rugnummer nulls last, id`)
      ).rows;

      // Een speler van JO10-1 valt in.
      await tx.execute(sql`
        insert into teamlidmaatschap (club_id, team_id, seizoen_id, speler_id, type, rugnummer)
        select tl.club_id, ${eigen.id}::uuid, tl.seizoen_id, tl.speler_id, 'invaller', ${spelers.length + 1}
        from teamlidmaatschap tl where tl.team_id = ${(await team(10)).id}::uuid and tl.type = 'vast' and tl.beeindigd_op is null order by tl.rugnummer desc nulls last limit 1`);

      const vandaag = new Date();
      const zaterdag = new Date(vandaag.getTime() + ((6 - vandaag.getDay() + 7) % 7 || 7) * DAG).toISOString().slice(0, 10);
      for (const [week, tegenstander, thuisUit, soort, afloop] of PROGRAMMA) {
        const stand = Array.isArray(afloop) ? afloop : null;
        const dag = new Date(Date.parse(zaterdag) + week * 7 * DAG).toISOString().slice(0, 10);
        const w = (
          await tx.execute<{ id: string; aanvang: Date | string }>(sql`
            insert into wedstrijd (club_id, team_id, aanvang, tegenstander, thuis_uit, soort, veld_id, locatie, status, formatie,
              spelvorm, periodes, minuten_per_periode, time_out, wisselregel, max_wissels, veldafmeting)
            select club_id, id, (${`${dag} 10:30`}::timestamp at time zone 'Europe/Amsterdam'), ${tegenstander}, ${thuisUit}, ${soort},
              ${thuisUit === "thuis" ? veld.id : null}::uuid, ${thuisUit === "uit" ? "Sportpark De Haven" : null}, ${stand ? "gespeeld" : (afloop ?? "gepland")}, null,
              spelvorm, periodes, minuten_per_periode, time_out, wisselregel, max_wissels, veldafmeting
            from team where id = ${eigen.id} returning id, aanvang`)
        ).rows[0]!;
        // Gespeeld: selectie met opstelling, elke week met andere wissels. De eerstvolgende wedstrijd: alleen de selectie.
        const [keeper, ...rest] = spelers;
        const schuif = ((week + 4) * 3) % rest.length;
        const selectie = [keeper!, ...rest.slice(schuif), ...rest.slice(0, schuif)].slice(0, 13);
        if (stand || week === 0) {
          await tx.insert(s.wedstrijdspeler).values(
            (stand ? selectie : spelers.slice(0, 13)).map((p, i) => ({
              clubId,
              wedstrijdId: w.id,
              spelerId: p.speler_id,
              basis: !!stand && i < eigen.spelvorm,
              vak: stand && i < eigen.spelvorm ? i + 1 : null,
              rugnummer: p.rugnummer,
            })),
          );
        }
        if (!stand) continue;
        const minuut = eigen.minuten_per_periode * 60;
        const start = new Date(w.aanvang).getTime();
        const gebeurtenis = (soort: "periode_begonnen" | "periode_beeindigd" | "doelpunt_voor" | "doelpunt_tegen" | "wissel", periode: number, seconde: number, spelerId?: string, tweedeSpelerId?: string) => ({
          clubId,
          wedstrijdId: w.id,
          soort,
          periode,
          seconde,
          tijdstip: new Date(start + ((periode - 1) * (minuut + 900) + seconde) * 1000),
          toestel: "demo",
          spelerId: spelerId ?? null,
          tweedeSpelerId: tweedeSpelerId ?? null,
        });
        await tx.insert(s.gebeurtenis).values([
          ...Array.from({ length: eigen.periodes }, (_, i) => [gebeurtenis("periode_begonnen", i + 1, 0), gebeurtenis("periode_beeindigd", i + 1, minuut)]).flat(),
          ...Array.from({ length: stand[0] }, (_, i) => gebeurtenis("doelpunt_voor", (i % eigen.periodes) + 1, 300 + i * 240, selectie[6 + (i % 2)]?.speler_id, i % 2 ? undefined : selectie[5]?.speler_id)),
          ...Array.from({ length: stand[1] }, (_, i) => gebeurtenis("doelpunt_tegen", (i % eigen.periodes) + 1, 420 + i * 240)),
          // In de rust en halverwege de tweede helft komen de wissels erin; de scorers blijven staan.
          ...[0, 0, 600, 900].map((seconde, i) => gebeurtenis("wissel", 2, seconde, selectie[1 + i]?.speler_id, selectie[eigen.spelvorm + i]?.speler_id)),
        ]);
      }

      // Twee spelers kunnen even niet (D4).
      await tx.insert(s.beschikbaarheid).values(
        (["geblesseerd", "afwezig"] as const).map((soort, i) => ({ clubId, spelerId: spelers[i * 5 + 4]!.speler_id, soort, van: vandaag.toISOString().slice(0, 10) })),
      );

      // De vaste trainingen van dit team, zoals de club ze instelt; hieronder staan ze in de kalender.
      const vast = { clubId, teamId: eigen.id, begintijd: "17:30", eindtijd: "18:45", veldId: veld.id };
      await tx.delete(s.vasteTraining).where(eq(s.vasteTraining.teamId, eigen.id));
      await tx.insert(s.vasteTraining).values([{ ...vast, dag: 1 }, { ...vast, dag: 3 }]);

      // Trainingen op maandag en woensdag, vier weken terug en vier weken vooruit; de laatste is nog niet ingevuld.
      const nu = Date.now();
      const dagen = Array.from({ length: 57 }, (_, i) => new Date(nu + (i - 28) * DAG)).filter((d) => d.getDay() === 1 || d.getDay() === 3);
      const gehouden = dagen.filter((d) => d.getTime() < nu - DAG);
      for (const d of dagen) {
        const [t] = await tx
          .insert(s.training)
          .values({ ...vast, datum: d.toISOString().slice(0, 10), uitReeks: true })
          .returning();
        if (!gehouden.includes(d) || d === gehouden.at(-1)) continue;
        await tx.insert(s.aanwezigheid).values(
          spelers.map((p, i) => ({ clubId, trainingId: t!.id, spelerId: p.speler_id, status: (i + d.getDate()) % 6 ? "aanwezig" : "afgemeld" })),
        );
      }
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
  await maakDemocoach(url);
  console.log(`Democoach klaar: ${DEMO_COACH.email}, wachtwoord "${DEMO_WACHTWOORD}"`);
}
