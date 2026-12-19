/**
 * Voorbeelddata (D10l): de fictieve club v.v. De Waterkant uit fase 1, 2.6, met 18 teams,
 * 320 spelers en 45 stafleden. Alle namen zijn verzonnen; nooit echte persoonsgegevens.
 *
 * Gebruik (na de migraties): DATABASE_URL=postgres://… pnpm --filter @langshetveld/api db:voorbeeld
 * De gebruiker uit DATABASE_URL moet lid zijn van langshetveld_api en langshetveld_platform.
 * De club wordt aangemaakt als platformbeheer; de rest binnen de club, zoals de API het later doet.
 * De staf is uitgenodigd maar nog niet geactiveerd: activeren hoort bij stap 2 (authenticatie).
 */
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import { teamnaam, type Teamcategorie } from "@langshetveld/shared";
import * as s from "./schema/index.js";
import { alsClub, alsPlatform, maakPool, type Database } from "./verbinding.js";

/** Vast startgetal, zodat het script steeds dezelfde club oplevert. */
function willekeur(start: number) {
  let x = start;
  return () => {
    x = (x * 1_103_515_245 + 12_345) % 2_147_483_648;
    return x / 2_147_483_648;
  };
}
const kans = willekeur(2026);
const kies = <T>(lijst: readonly T[]): T => lijst[Math.floor(kans() * lijst.length)]!;

const JONGENSNAMEN = ["Daan", "Sem", "Lucas", "Milan", "Levi", "Noah", "Finn", "Jesse", "Thijs", "Mees", "Luuk", "Bram", "Sven", "Ruben", "Mert", "Ayoub", "Stijn", "Jens", "Teun", "Gijs"];
const MEISJESNAMEN = ["Emma", "Julia", "Mila", "Sophie", "Tess", "Zoë", "Lotte", "Fleur", "Sara", "Noor", "Isa", "Lina", "Yara", "Femke", "Roos", "Saar", "Nina", "Evi", "Liv", "Anouk"];
const ACHTERNAMEN = ["de Jong", "Jansen", "de Vries", "van den Berg", "van Dijk", "Bakker", "Visser", "Smit", "Meijer", "de Boer", "Mulder", "de Groot", "Bos", "Vos", "Peters", "Hendriks", "van Leeuwen", "Dekker", "Brouwer", "de Wit", "Dijkstra", "Smits", "de Graaf", "van der Meer", "Kok", "Jacobs", "Vermeulen", "van den Heuvel", "Aksoy", "El Amrani", "Yilmaz", "Kramer", "Kuipers", "Postma", "Huisman"];

function splitsNaam(achternaam: string): { tussenvoegsel: string | null; achternaam: string } {
  const delen = achternaam.split(" ");
  if (delen.length === 1) return { tussenvoegsel: null, achternaam };
  return { tussenvoegsel: delen.slice(0, -1).join(" "), achternaam: delen.at(-1)! };
}

type Spelvorm = { spelvorm: number; periodes: number; minutenPerPeriode: number; veldafmeting: string };
const SPELVORMEN: Record<string, Spelvorm> = {
  O7: { spelvorm: 4, periodes: 2, minutenPerPeriode: 20, veldafmeting: "kwart" },
  O8: { spelvorm: 6, periodes: 2, minutenPerPeriode: 20, veldafmeting: "kwart" },
  O9: { spelvorm: 6, periodes: 2, minutenPerPeriode: 20, veldafmeting: "kwart" },
  O10: { spelvorm: 6, periodes: 2, minutenPerPeriode: 25, veldafmeting: "kwart" },
  O11: { spelvorm: 8, periodes: 2, minutenPerPeriode: 30, veldafmeting: "half" },
  O12: { spelvorm: 8, periodes: 2, minutenPerPeriode: 30, veldafmeting: "half" },
  O13: { spelvorm: 11, periodes: 2, minutenPerPeriode: 30, veldafmeting: "heel" },
  O14: { spelvorm: 11, periodes: 2, minutenPerPeriode: 35, veldafmeting: "heel" },
  O15: { spelvorm: 11, periodes: 2, minutenPerPeriode: 35, veldafmeting: "heel" },
  O16: { spelvorm: 11, periodes: 2, minutenPerPeriode: 40, veldafmeting: "heel" },
  O17: { spelvorm: 11, periodes: 2, minutenPerPeriode: 40, veldafmeting: "heel" },
  O18: { spelvorm: 11, periodes: 2, minutenPerPeriode: 45, veldafmeting: "heel" },
  O19: { spelvorm: 11, periodes: 2, minutenPerPeriode: 45, veldafmeting: "heel" },
  heren: { spelvorm: 11, periodes: 2, minutenPerPeriode: 45, veldafmeting: "heel" },
  vrouwen: { spelvorm: 11, periodes: 2, minutenPerPeriode: 45, veldafmeting: "heel" },
  G: { spelvorm: 8, periodes: 2, minutenPerPeriode: 30, veldafmeting: "half" },
  veteranen: { spelvorm: 11, periodes: 2, minutenPerPeriode: 35, veldafmeting: "heel" },
};
const spelvormVelden = (v: Spelvorm) => ({ ...v, timeOut: v.spelvorm <= 8, wisselregel: "doorlopend" });

/**
 * 18 teams: [categorie, leeftijdsklasse, volgnummer, aantal vaste spelers, heeft coach].
 * Samen 302 vaste spelers; 18 spelers zonder team. JO15-1 en MO15-1 hebben geen coach en MO11-1
 * heeft te weinig spelers, zodat Overzicht signalen toont.
 */
const TEAMS: [Teamcategorie, number | null, number, number, boolean][] = [
  ["JO", 8, 1, 11, true], ["JO", 9, 1, 11, true], ["JO", 10, 1, 13, true], ["JO", 11, 1, 15, true],
  ["JO", 11, 2, 14, true], ["JO", 12, 1, 15, true], ["JO", 13, 1, 18, true], ["JO", 14, 1, 18, true],
  ["JO", 15, 1, 18, false], ["JO", 17, 1, 19, true], ["JO", 19, 1, 19, true], ["MO", 11, 1, 7, true],
  ["MO", 13, 1, 17, true], ["MO", 15, 1, 17, false], ["heren", null, 1, 24, true], ["heren", null, 2, 22, true],
  ["vrouwen", null, 1, 20, true], ["veteranen", null, 1, 24, true],
];
const AANTAL_SPELERS = 320;
const STARTJAAR = 2026;

async function maakClub(db: Database) {
  const [club] = await db
    .insert(s.club)
    .values({
      naam: "v.v. De Waterkant",
      korteNaam: "Waterkant",
      plaats: "Riverdam",
      kleur1: "#1E4FA0",
      kleur2: "#0E2350",
      kleur3: "#F2C230",
      knvbRelatiecode: "BBKV12X",
    })
    .returning();
  await db.insert(s.abonnement).values({ clubId: club!.id, ingangsdatum: "2026-09-01", notitie: "Pilot tot einde seizoen" });
  return club!.id;
}

async function vulClub(db: Database, clubId: string) {
  const [seizoen] = await db
    .insert(s.seizoen)
    .values({ clubId, naam: "2026-2027", startdatum: "2026-07-01", einddatum: "2027-06-30", status: "actief" })
    .returning();
  const seizoenId = seizoen!.id;
  const [veteranen] = await db.insert(s.veteranencategorie).values({ clubId, naam: "Heren 35+" }).returning();

  for (const [categorie, v] of Object.entries(SPELVORMEN)) {
    await db.insert(s.spelvorm).values({
      clubId,
      seizoenId,
      ...(categorie === "veteranen"
        ? { veteranencategorieId: veteranen!.id }
        : { categorie }),
      ...spelvormVelden(v),
    });
  }

  // 4.11: de drie standaardlichtingen.
  const lichtingen: Record<string, string> = {};
  for (const [naam, categorieen] of [
    ["Onderbouw", [7, 12]],
    ["Bovenbouw", [13, 19]],
    ["Senioren", null],
  ] as const) {
    const [l] = await db.insert(s.lichting).values({ clubId, naam }).returning();
    lichtingen[naam] = l!.id;
    if (categorieen) {
      for (const categorie of ["JO", "MO"]) {
        for (let k = categorieen[0]; k <= categorieen[1]; k++) {
          await db.insert(s.lichtingCategorie).values({ clubId, lichtingId: l!.id, categorie, leeftijdsklasse: k });
        }
      }
    } else {
      for (const categorie of ["heren", "vrouwen", "G"]) {
        await db.insert(s.lichtingCategorie).values({ clubId, lichtingId: l!.id, categorie });
      }
      await db
        .insert(s.lichtingCategorie)
        .values({ clubId, lichtingId: l!.id, categorie: "veteranen", veteranencategorieId: veteranen!.id });
    }
  }

  const [kade] = await db
    .insert(s.accommodatie)
    .values({ clubId, naam: "Sportpark De Kade", straat: "Kadeweg", huisnummer: "12", plaats: "Riverdam" })
    .returning();
  const velden: string[] = [];
  // Plek op de plattegrond (S08): het midden van het veld, als deel van de breedte en hoogte.
  const plekken = [
    [0.26, 0.26],
    [0.73, 0.26],
    [0.2, 0.74],
  ] as const;
  for (const [i, [naam, ondergrond, afmeting, verlichting, opdeling]] of (
    [
      ["Veld 1", "natuurgras", "heel", false, "niet"],
      ["Veld 2", "kunstgras", "heel", true, "helften"],
      ["Veld 3", "kunstgras", "half", true, "niet"],
    ] as const
  ).entries()) {
    const [v] = await db
      .insert(s.veld)
      .values({ clubId, accommodatieId: kade!.id, naam, ondergrond, afmeting, verlichting, opdeling, positieX: plekken[i]![0], positieY: plekken[i]![1], draaiing: 0 })
      .returning();
    velden.push(v!.id);
  }

  // Teams, met per team vaste spelers die passen bij de leeftijdsklasse.
  let spelers = 0;
  const teams: { id: string; naam: string; heeftCoach: boolean }[] = [];
  for (const [i, [categorie, leeftijdsklasse, volgnummer, aantal, heeftCoach]] of TEAMS.entries()) {
    const sv = categorie === "JO" || categorie === "MO" ? `O${leeftijdsklasse}` : categorie;
    const [team] = await db
      .insert(s.team)
      .values({
        clubId,
        seizoenId,
        categorie,
        leeftijdsklasse,
        volgnummer,
        veteranencategorieId: categorie === "veteranen" ? veteranen!.id : null,
        ...spelvormVelden(SPELVORMEN[sv]!),
      })
      .returning();
    const naam = teamnaam({ categorie, leeftijdsklasse, volgnummer, veteranencategorieNaam: "Heren 35+" });
    teams.push({ id: team!.id, naam, heeftCoach });

    await db.insert(s.vasteTraining).values({
      clubId,
      teamId: team!.id,
      dag: 2 + (i % 2) * 2,
      begintijd: `${17 + (i % 4)}:00`,
      eindtijd: `${18 + (i % 4)}:15`,
      veldId: velden[1 + (i % 2)]!,
      deelveld: i % 2 === 0 ? (i % 4 === 0 ? "A" : "B") : null,
    });

    for (let n = 0; n < aantal; n++) {
      const meisje = categorie === "MO" || categorie === "vrouwen";
      const geboortejaar =
        leeftijdsklasse !== null
          ? STARTJAAR + 1 - leeftijdsklasse
          : categorie === "veteranen"
            ? 1975 + Math.floor(kans() * 15)
            : 1990 + Math.floor(kans() * 16);
      spelers++;
      const speler = await maakSpeler(db, clubId, geboortejaar, meisje);
      await db.insert(s.teamlidmaatschap).values({
        clubId,
        teamId: team!.id,
        seizoenId,
        spelerId: speler,
        rugnummer: n + 1,
      });
    }
  }

  // Spelers zonder team (signaal op Overzicht), tot 320 in totaal.
  while (spelers < AANTAL_SPELERS) {
    spelers++;
    await maakSpeler(db, clubId, 2010 + Math.floor(kans() * 8), kans() < 0.3);
  }

  // 45 stafleden: 2 clubbeheerders, 1 technisch coördinator (Onderbouw) en 42 met een rol bij een team.
  const staf: { staflidId: string; email: string }[] = [];
  const nieuwStaflid = async (clubrol: "geen" | "clubbeheerder" | "technisch_coordinator") => {
    const voornaam = kies(kans() < 0.5 ? JONGENSNAMEN : MEISJESNAMEN);
    const achternaam = kies(ACHTERNAMEN);
    const email = `${voornaam}.${achternaam}.${staf.length + 1}@voorbeeld.nl`.toLowerCase().replaceAll(" ", "");
    const r = await db.execute<{ account_id: string }>(
      sql`select account_id from account_voor_uitnodiging(${email}, ${voornaam}, ${achternaam})`,
    );
    const [lid] = await db
      .insert(s.staflid)
      .values({ clubId, accountId: r.rows[0]!.account_id, clubrol })
      .returning();
    staf.push({ staflidId: lid!.id, email });
    return lid!.id;
  };

  await nieuwStaflid("clubbeheerder");
  await nieuwStaflid("clubbeheerder");
  const tc = await nieuwStaflid("technisch_coordinator");
  await db.insert(s.staflidLichting).values({ clubId, staflidId: tc, lichtingId: lichtingen.Onderbouw! });

  const rollen: [number, "coach" | "trainer" | "assistent" | "teammanager"][] = [];
  teams.forEach((t, i) => {
    if (t.heeftCoach) rollen.push([i, "coach"]);
    rollen.push([i, "trainer"]);
  });
  for (const i of [3, 4, 6, 9, 14, 16]) rollen.push([i, "teammanager"]);
  for (const i of [14, 15]) rollen.push([i, "assistent"]);
  for (const [i, rol] of rollen) {
    const lid = await nieuwStaflid("geen");
    await db.insert(s.stafrol).values({ clubId, staflidId: lid, teamId: teams[i]!.id, rol });
  }

  // 5 openstaande uitnodigingen, waarvan 1 verlopen (signaal op Overzicht).
  for (const [i, { staflidId, email }] of staf.slice(-5).entries()) {
    const verlopen = i === 0;
    const verstuurd = new Date(Date.now() - (verlopen ? 20 : 3) * 86_400_000);
    await db.insert(s.uitnodiging).values({
      clubId,
      staflidId,
      email,
      status: verlopen ? "verlopen" : "verstuurd",
      tokenHash: randomBytes(32).toString("hex"),
      verstuurdOp: verstuurd,
      verlooptOp: new Date(verstuurd.getTime() + 14 * 86_400_000),
    });
  }

  await db.insert(s.logboek).values({
    clubId,
    kanaal: "systeem",
    actie: "aangemaakt",
    objecttype: "seizoen",
    objectId: seizoenId,
    objectnaam: "2026-2027",
  });

  return { teams: teams.length, spelers, staf: staf.length };
}

async function maakSpeler(db: Database, clubId: string, geboortejaar: number, meisje: boolean): Promise<string> {
  const { tussenvoegsel, achternaam } = splitsNaam(kies(ACHTERNAMEN));
  const [speler] = await db
    .insert(s.speler)
    .values({
      clubId,
      voornaam: kies(meisje ? MEISJESNAMEN : JONGENSNAMEN),
      tussenvoegsel,
      achternaam,
      geboortejaar,
      geslacht: meisje ? "meisje_vrouw" : "jongen_man",
      voorkeursvoet: kies(["links", "rechts", "rechts", "rechts", "beide"]),
      voorkeursposities: [kies(["keeper", "verdediger", "middenvelder", "aanvaller"])],
    })
    .returning();
  if (STARTJAAR - geboortejaar < 18 && kans() < 0.6) {
    await db.insert(s.contactpersoon).values({
      clubId,
      spelerId: speler!.id,
      volgorde: 1,
      naam: `${kies(kans() < 0.5 ? JONGENSNAMEN : MEISJESNAMEN)} ${achternaam}`,
      relatie: kies(["moeder", "vader", "verzorger"]),
      telefoon: `06-${String(10_000_000 + Math.floor(kans() * 89_999_999)).slice(0, 8)}`,
    });
  }
  if (kans() < 0.03) {
    await db.insert(s.beschikbaarheid).values({ clubId, spelerId: speler!.id, soort: "geblesseerd", van: "2026-12-01", tot: "2026-12-20" });
  }
  return speler!.id;
}

export async function laadVoorbeelddata(databaseUrl: string) {
  const pool = maakPool(databaseUrl);
  try {
    const bestaat = await alsPlatform(pool, {}, (db) =>
      db.select({ id: s.club.id }).from(s.club).where(sql`lower(${s.club.naam}) = 'v.v. de waterkant'`),
    );
    if (bestaat.length > 0) return { bestondAl: true as const };
    // P03: de KNVB-standaard 2026-2027 (voorstel uit 4.10), gepubliceerd, zodat ook P02 lokaal werkt.
    const standaardId = await alsPlatform(pool, {}, async (db) => {
      const [k] = await db
        .insert(s.knvbStandaard)
        .values({ seizoen: "2026-2027", status: "gepubliceerd", gepubliceerdOp: new Date() })
        .onConflictDoNothing()
        .returning();
      if (!k) return null;
      for (const [categorie, v] of Object.entries(SPELVORMEN)) {
        if (categorie !== "veteranen") await db.insert(s.knvbStandaardRegel).values({ knvbStandaardId: k.id, categorie, ...spelvormVelden(v) });
      }
      return k.id;
    });
    const clubId = await alsPlatform(pool, {}, maakClub);
    const aantallen = await alsClub(pool, { clubId }, async (db) => {
      const a = await vulClub(db, clubId);
      if (standaardId) await db.execute(sql`update seizoen set knvb_standaard_id = ${standaardId}::uuid where club_id = ${clubId}::uuid`);
      return a;
    });
    return { bestondAl: false as const, clubId, ...aantallen };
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
  const r = await laadVoorbeelddata(url);
  console.log(r.bestondAl ? "v.v. De Waterkant bestaat al; niets gewijzigd" : r);
}
