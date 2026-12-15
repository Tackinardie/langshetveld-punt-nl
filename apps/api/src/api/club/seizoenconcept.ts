/**
 * S10 Nieuw seizoen voorbereiden (flow 6.4): het concept van de wizard en het aanmaken van het seizoen.
 *
 * Het concept bewaart alleen de keuzes van de clubbeheerder; de standaarden (welke teams doorschuiven,
 * welke spelers meegaan) worden bij elke opvraging uit het actieve seizoen berekend. Zo blijft het
 * concept kloppen als er in het actieve seizoen nog iets verandert. De wizard verandert niets aan het
 * actieve seizoen.
 */
import {
  leeftijdsklasse,
  teamnaam,
  type conceptNieuwTeam,
  type conceptPlaatsing,
  type conceptSeizoen,
  type conceptStafrol,
  type conceptTeamkeuze,
  type ConceptAntwoord,
  type SeizoenKort,
  type Spelvormcategorie,
  type Teamcategorie,
  type Teamkeuze,
  type Teamrol,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { z } from "zod";
import type { Database } from "../../db/verbinding.js";
import { ApiFout, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { lijstParam } from "../sqlhulp.js";
import { actiefSeizoen, seizoenKort, type Seizoen } from "../seizoen.js";
import { versieVan } from "../versie.js";

type ConceptSeizoen = z.infer<typeof conceptSeizoen>;
type Keuze = z.infer<typeof conceptTeamkeuze>;
type NieuwTeam = z.infer<typeof conceptNieuwTeam>;
type Plaatsing = z.infer<typeof conceptPlaatsing>;
type Stafkeuze = z.infer<typeof conceptStafrol>;

/** Wat het concept bewaart: alleen de keuzes, per stap. */
export type Opgeslagen = {
  seizoen?: ConceptSeizoen;
  teams?: Keuze[];
  nieuweTeams?: NieuwTeam[];
  plaatsingen?: Plaatsing[];
  staf?: Stafkeuze[];
};

type Waarden = {
  spelvorm: number;
  periodes: number;
  minutenPerPeriode: number;
  timeOut: boolean;
  wisselregel: string;
  maxWissels: number | null;
  veldafmeting: string;
};

type Bronteam = Waarden & {
  id: string;
  categorie: Teamcategorie;
  leeftijdsklasse: number | null;
  volgnummer: number;
  veteranencategorieId: string | null;
  veteranencategorieNaam: string | null;
  niveau: string | null;
  spelvormAfwijkend: boolean;
  aantalSpelers: number;
};

/** Een team in het nieuwe seizoen, zoals de berekening het ziet. */
type Nieuwteam = {
  sleutel: string;
  bron: Bronteam | null;
  keuze: Teamkeuze | "nieuw";
  categorie: Teamcategorie;
  leeftijdsklasse: number | null;
  veteranencategorieId: string | null;
  volgnummer: number;
  naam: string;
};

type Spelerrij = {
  id: string;
  naam: string;
  geboortejaar: number;
  teamId: string | null;
  rugnummer: number | null;
};

const CATEGORIEVOLGORDE: Teamcategorie[] = ["JO", "MO", "heren", "vrouwen", "G", "veteranen"];
const volgorde = (a: Nieuwteam, b: Nieuwteam) =>
  CATEGORIEVOLGORDE.indexOf(a.categorie) - CATEGORIEVOLGORDE.indexOf(b.categorie) ||
  (a.leeftijdsklasse ?? 0) - (b.leeftijdsklasse ?? 0) ||
  a.naam.localeCompare(b.naam, "nl") ||
  a.volgnummer - b.volgnummer;

/** S10 stap 02: JO doorschuiven, MO en senioren behouden, O19-teams niet meenemen. */
export function standaardKeuze(t: Pick<Bronteam, "categorie" | "leeftijdsklasse">): Teamkeuze {
  if (t.leeftijdsklasse === 19) return "niet_meenemen";
  return t.categorie === "JO" ? "doorschuiven" : "behouden";
}

const plusDagen = (d: string, n: number) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** 6.4 stap 01: het seizoen na het actieve, van 1 juli tot en met 30 juni. */
export function voorstelSeizoen(vorig: Pick<SeizoenKort, "naam" | "einddatum">): ConceptSeizoen {
  const jaar = Number(vorig.naam.slice(0, 4)) + 1;
  const start = `${jaar}-07-01` > vorig.einddatum ? `${jaar}-07-01` : plusDagen(vorig.einddatum, 1);
  return { naam: `${jaar}-${jaar + 1}`, startdatum: start, einddatum: `${jaar + 1}-06-30`, spelvormen: "overnemen" };
}

// --- Gegevens uit het actieve seizoen -------------------------------------------------------------

const waardenKolommen = sql.raw(`t.spelvorm, t.periodes, t.minuten_per_periode as "minutenPerPeriode", t.time_out as "timeOut",
  t.wisselregel, t.max_wissels as "maxWissels", t.veldafmeting`);

async function bronteams(db: Database, seizoenId: string): Promise<Bronteam[]> {
  const r = await db.execute<Bronteam>(sql`
    select t.id, t.categorie, t.leeftijdsklasse, t.volgnummer, t.veteranencategorie_id as "veteranencategorieId",
      v.naam as "veteranencategorieNaam", t.niveau, t.spelvorm_afwijkend as "spelvormAfwijkend", ${waardenKolommen},
      (select count(*)::int from teamlidmaatschap m
        where m.team_id = t.id and m.type = 'vast' and m.beeindigd_op is null) as "aantalSpelers"
    from team t left join veteranencategorie v on v.id = t.veteranencategorie_id
    where t.seizoen_id = ${seizoenId}::uuid and t.status = 'actief'`);
  return r.rows;
}

async function veteranencategorieen(db: Database): Promise<Map<string, string>> {
  const r = await db.execute<{ id: string; naam: string }>(sql`select id, naam from veteranencategorie where status = 'actief'`);
  return new Map(r.rows.map((x) => [x.id, x.naam]));
}

/** Actieve spelers met hun lopende vaste team in het actieve seizoen (vertrokken spelers gaan nooit mee). */
async function spelers(db: Database, seizoenId: string): Promise<Spelerrij[]> {
  const r = await db.execute<Spelerrij>(sql`
    select sp.id, concat_ws(' ', sp.voornaam, sp.tussenvoegsel, sp.achternaam) as naam, sp.geboortejaar,
      m.team_id as "teamId", m.rugnummer
    from speler sp
      left join teamlidmaatschap m on m.speler_id = sp.id and m.seizoen_id = ${seizoenId}::uuid
        and m.type = 'vast' and m.beeindigd_op is null
    where sp.status = 'actief'
    order by sp.achternaam, sp.voornaam`);
  return r.rows;
}

async function stafleden(db: Database): Promise<Map<string, string>> {
  const r = await db.execute<{ id: string; naam: string }>(sql`
    select s.id, trim(a.voornaam || ' ' || a.achternaam) as naam
    from staflid s join account a on a.id = s.account_id where s.status = 'actief'`);
  return new Map(r.rows.map((x) => [x.id, x.naam]));
}

async function stafrollen(db: Database, seizoenId: string) {
  const r = await db.execute<{ teamId: string; staflidId: string; rol: Teamrol }>(sql`
    select r.team_id as "teamId", r.staflid_id as "staflidId", r.rol
    from stafrol r join team t on t.id = r.team_id join staflid s on s.id = r.staflid_id
    where t.seizoen_id = ${seizoenId}::uuid and t.status = 'actief' and r.beeindigd_op is null and s.status = 'actief'
    order by r.rol`);
  return r.rows;
}

/** Spelvormen van het actieve seizoen per categorie (voor de vergelijking met een nieuwere KNVB-standaard). */
async function spelvormregels(db: Database, seizoenId: string) {
  const r = await db.execute<Waarden & { categorie: Spelvormcategorie | null; veteranencategorieId: string | null; bron: string }>(sql`
    select t.categorie, t.veteranencategorie_id as "veteranencategorieId", t.bron, ${waardenKolommen}
    from spelvorm t where t.seizoen_id = ${seizoenId}::uuid`);
  return r.rows;
}

const alleenWaarden = (w: Waarden): Waarden => ({
  spelvorm: w.spelvorm,
  periodes: w.periodes,
  minutenPerPeriode: w.minutenPerPeriode,
  timeOut: w.timeOut,
  wisselregel: w.wisselregel,
  maxWissels: w.maxWissels,
  veldafmeting: w.veldafmeting,
});

/** Een gepubliceerde KNVB-standaard die nieuwer is dan die van het actieve seizoen en past bij het nieuwe seizoen. */
async function nieuwereKnvb(db: Database, vorig: Seizoen, naam: string) {
  const huidig = vorig.knvbStandaardId
    ? (await db.execute<{ seizoen: string }>(sql`select seizoen from knvb_standaard where id = ${vorig.knvbStandaardId}::uuid`)).rows[0]
    : undefined;
  const r = await db.execute<{ id: string; seizoen: string }>(sql`
    select id, seizoen from knvb_standaard
    where status = 'gepubliceerd' and seizoen <= ${naam} ${huidig ? sql`and seizoen > ${huidig.seizoen}` : sql``}
    order by seizoen desc limit 1`);
  const s = r.rows[0];
  if (!s) return null;
  const regels = await db.execute<Waarden & { categorie: Spelvormcategorie }>(sql`
    select t.categorie, ${waardenKolommen} from knvb_standaard_regel t where t.knvb_standaard_id = ${s.id}::uuid`);
  return { ...s, regels: new Map(regels.rows.map((x) => [x.categorie, alleenWaarden(x)])) };
}

// --- Berekening ----------------------------------------------------------------------------------

export type Berekening = {
  antwoord: ConceptAntwoord;
  vorig: Seizoen;
  teams: Nieuwteam[];
  plaatsingen: { spelerId: string; team: string; rugnummer: number | null }[];
  stafrollen: { team: string; staflidId: string; rol: Teamrol; huidig: boolean }[];
  knvb: Awaited<ReturnType<typeof nieuwereKnvb>>;
  vorigeSpelvormen: Awaited<ReturnType<typeof spelvormregels>>;
};

export async function vereisActiefSeizoen(db: Database): Promise<Seizoen> {
  const vorig = await actiefSeizoen(db);
  if (!vorig) throw new ApiFout(409, "geen_actief_seizoen", { melding: "Er is geen actief seizoen om op voort te bouwen" });
  return vorig;
}

export async function bereken(db: Database, opgeslagen: Opgeslagen, stap: number, versie: string): Promise<Berekening> {
  const vorig = await vereisActiefSeizoen(db);
  const seizoen = opgeslagen.seizoen ?? voorstelSeizoen(vorig);
  const [bron, veteranen, spelerrijen, namen, rollen, vorigeSpelvormen, knvb] = await Promise.all([
    bronteams(db, vorig.id),
    veteranencategorieen(db),
    spelers(db, vorig.id),
    stafleden(db),
    stafrollen(db, vorig.id),
    spelvormregels(db, vorig.id),
    nieuwereKnvb(db, vorig, seizoen.naam),
  ]);

  // Stap 02: teams.
  const keuzes = new Map((opgeslagen.teams ?? []).map((k) => [k.teamId, k]));
  const alle: Nieuwteam[] = [];
  for (const b of bron) {
    const k = keuzes.get(b.id);
    const keuze = k?.keuze ?? standaardKeuze(b);
    const lk = keuze === "doorschuiven" && b.leeftijdsklasse !== null ? b.leeftijdsklasse + 1 : b.leeftijdsklasse;
    const volgnummer = k?.volgnummer ?? b.volgnummer;
    alle.push({
      sleutel: b.id,
      bron: b,
      keuze,
      categorie: b.categorie,
      leeftijdsklasse: lk,
      veteranencategorieId: b.veteranencategorieId,
      volgnummer,
      naam: teamnaam({ categorie: b.categorie, leeftijdsklasse: lk, volgnummer, veteranencategorieNaam: b.veteranencategorieNaam }),
    });
  }
  for (const n of opgeslagen.nieuweTeams ?? []) {
    alle.push({
      sleutel: n.sleutel,
      bron: null,
      keuze: "nieuw",
      categorie: n.categorie,
      leeftijdsklasse: n.leeftijdsklasse,
      veteranencategorieId: n.veteranencategorieId,
      volgnummer: n.volgnummer,
      naam: teamnaam({ ...n, veteranencategorieNaam: n.veteranencategorieId ? veteranen.get(n.veteranencategorieId) : null }),
    });
  }
  alle.sort(volgorde);
  const mee = alle.filter((t) => t.keuze !== "niet_meenemen");
  const naamsleutel = (t: Nieuwteam) => `${t.categorie}|${t.leeftijdsklasse}|${t.veteranencategorieId}|${t.volgnummer}`;
  const telling = new Map<string, number>();
  for (const t of mee) telling.set(naamsleutel(t), (telling.get(naamsleutel(t)) ?? 0) + 1);
  const conflict = (t: Nieuwteam) => t.keuze !== "niet_meenemen" && (telling.get(naamsleutel(t)) ?? 0) > 1;
  const perSleutel = new Map(mee.map((t) => [t.sleutel, t]));
  const bronnaam = new Map(bron.map((b) => [b.id, teamnaam({ ...b, veteranencategorieNaam: b.veteranencategorieNaam })]));

  // Stap 03: spelers. Vaste spelers gaan mee met hun team, tenzij het team niet meegaat of de speler te oud is.
  const handmatig = new Map((opgeslagen.plaatsingen ?? []).map((p) => [p.spelerId, p.team]));
  const perTeam = new Map<string, ConceptAntwoord["spelers"]["perTeam"][number]["spelers"]>();
  const nogInTeDelen: ConceptAntwoord["spelers"]["nogInTeDelen"] = [];
  const plaatsingen: Berekening["plaatsingen"] = [];
  for (const sp of spelerrijen) {
    const eigen = sp.teamId ? bron.find((b) => b.id === sp.teamId) : undefined;
    const vanTeam = eigen ? bronnaam.get(eigen.id)! : null;
    let standaard: string | null = null;
    let reden: ConceptAntwoord["spelers"]["nogInTeDelen"][number]["reden"] = "zonder_team";
    if (eigen) {
      const opvolger = perSleutel.get(eigen.id);
      if (!opvolger) reden = "team_niet_mee";
      else if (opvolger.leeftijdsklasse !== null && leeftijdsklasse(sp.geboortejaar, seizoen.naam) > opvolger.leeftijdsklasse) reden = "te_oud";
      else standaard = opvolger.sleutel;
    }
    const gekozen = handmatig.has(sp.id) ? handmatig.get(sp.id)! : standaard;
    const team = gekozen && perSleutel.has(gekozen) ? gekozen : null;
    const regel = { spelerId: sp.id, naam: sp.naam, geboortejaar: sp.geboortejaar, vanTeam };
    if (team) {
      if (!perTeam.has(team)) perTeam.set(team, []);
      perTeam.get(team)!.push(regel);
      plaatsingen.push({ spelerId: sp.id, team, rugnummer: eigen && team === eigen.id ? sp.rugnummer : null });
    } else {
      nogInTeDelen.push({ ...regel, reden: standaard ? "niet_ingedeeld" : reden });
    }
  }

  // Stap 04: staf. Staf gaat standaard niet mee; de keuzes zijn de rollen in het nieuwe seizoen.
  const gekozenStaf = new Set((opgeslagen.staf ?? []).map((s) => `${s.team}|${s.staflidId}|${s.rol}`));
  const staf: ConceptAntwoord["staf"] = [];
  const nieuweRollen: Berekening["stafrollen"] = [];
  for (const t of mee) {
    const huidig = t.bron ? rollen.filter((r) => r.teamId === t.bron!.id) : [];
    const regels = huidig.map((r) => ({
      staflidId: r.staflidId,
      naam: namen.get(r.staflidId) ?? "",
      rol: r.rol,
      huidig: true,
      blijft: gekozenStaf.has(`${t.sleutel}|${r.staflidId}|${r.rol}`),
    }));
    for (const s of opgeslagen.staf ?? []) {
      if (s.team !== t.sleutel || !namen.has(s.staflidId)) continue;
      if (regels.some((r) => r.staflidId === s.staflidId && r.rol === s.rol)) continue;
      regels.push({ staflidId: s.staflidId, naam: namen.get(s.staflidId)!, rol: s.rol, huidig: false, blijft: true });
    }
    for (const r of regels) if (r.blijft) nieuweRollen.push({ team: t.sleutel, staflidId: r.staflidId, rol: r.rol, huidig: r.huidig });
    staf.push({ team: t.sleutel, rollen: regels, zonderCoach: !regels.some((r) => r.blijft && r.rol === "coach") });
  }

  const teams = alle.map((t) => ({
    sleutel: t.sleutel,
    bronTeamId: t.bron?.id ?? null,
    huidigeNaam: t.bron ? bronnaam.get(t.bron.id)! : null,
    naam: t.naam,
    categorie: t.categorie,
    leeftijdsklasse: t.leeftijdsklasse,
    veteranencategorieId: t.veteranencategorieId,
    volgnummer: t.volgnummer,
    keuze: t.keuze,
    aantalSpelers: t.bron?.aantalSpelers ?? 0,
    letOp: conflict(t) ? ["naamconflict" as const] : [],
  }));

  const knvbVerschillen = knvb
    ? [...knvb.regels]
        .map(([categorie, nieuw]) => {
          const h = vorigeSpelvormen.find((r) => r.categorie === categorie);
          return { categorie, huidig: h ? alleenWaarden(h) : null, nieuw };
        })
        .filter((v) => JSON.stringify(v.huidig) !== JSON.stringify(v.nieuw))
    : [];

  const antwoord: ConceptAntwoord = {
    stap,
    versie,
    vorigSeizoen: seizoenKort(vorig),
    seizoen,
    knvb: knvb ? { seizoen: knvb.seizoen, verschillen: knvbVerschillen as NonNullable<ConceptAntwoord["knvb"]>["verschillen"] } : null,
    teams,
    spelers: { perTeam: mee.map((t) => ({ team: t.sleutel, spelers: perTeam.get(t.sleutel) ?? [] })), nogInTeDelen },
    staf,
    samenvatting: {
      teams: {
        doorgeschoven: alle.filter((t) => t.keuze === "doorschuiven").length,
        behouden: alle.filter((t) => t.keuze === "behouden").length,
        nieuw: alle.filter((t) => t.keuze === "nieuw").length,
        nietMeegenomen: alle.filter((t) => t.keuze === "niet_meenemen").length,
      },
      spelers: { meegenomen: plaatsingen.length, nogInTeDelen: nogInTeDelen.length },
      staf: { rollen: nieuweRollen.length, stafleden: new Set(nieuweRollen.map((r) => r.staflidId)).size },
      teamsZonderCoach: staf.filter((s) => s.zonderCoach).length,
      naamconflicten: teams.filter((t) => t.letOp.length > 0).length,
    },
  };
  return { antwoord, vorig, teams: mee, plaatsingen, stafrollen: nieuweRollen, knvb, vorigeSpelvormen };
}

// --- Bewaren -------------------------------------------------------------------------------------

export type Conceptrij = { stap: number; gegevens: Opgeslagen; versie: string; bijgewerktOp: string };

export async function leesConcept(db: Database, voorWijzigen = false): Promise<Conceptrij | null> {
  const r = await db.execute<Conceptrij>(sql`
    select stap, gegevens, ${versieVan(sql`gewijzigd_op`)} as versie, gewijzigd_op as "bijgewerktOp"
    from seizoen_concept where club_id = huidige_club() ${voorWijzigen ? sql`for update` : sql``}`);
  const c = r.rows[0];
  return c ? { ...c, bijgewerktOp: new Date(c.bijgewerktOp).toISOString() } : null;
}

/**
 * Controleert de keuzes bij het bewaren. Een naamconflict mag blijven staan (de gebruiker lost het in
 * stap 02 op); aanmaken kan pas zonder conflicten.
 */
export async function controleerKeuzes(db: Database, nieuw: Opgeslagen): Promise<void> {
  const vorig = await vereisActiefSeizoen(db);
  if (nieuw.seizoen) await controleerSeizoen(db, vorig, nieuw.seizoen);

  const bron = new Map((await bronteams(db, vorig.id)).map((b) => [b.id, b]));
  for (const k of nieuw.teams ?? []) {
    const b = bron.get(k.teamId);
    if (!b) throw veldFout("teams", "onbekend", "Dit team staat niet in het huidige seizoen");
    if (k.keuze === "doorschuiven" && b.leeftijdsklasse === null) {
      throw veldFout("teams", "ongeldig", "Alleen jeugdteams kunnen doorschuiven");
    }
    if (k.keuze === "doorschuiven" && b.leeftijdsklasse === 19) {
      throw veldFout("teams", "ongeldig", "Een O19-team kan niet worden doorgeschoven");
    }
  }
  const veteranen = await veteranencategorieen(db);
  const sleutels = new Set<string>([...bron.keys()]);
  for (const n of nieuw.nieuweTeams ?? []) {
    const jeugd = n.categorie === "JO" || n.categorie === "MO";
    if (jeugd !== (n.leeftijdsklasse !== null)) {
      throw veldFout("nieuweTeams", "ongeldig", jeugd ? "Kies een leeftijdsklasse" : "Alleen JO en MO hebben een leeftijdsklasse");
    }
    if ((n.categorie === "veteranen") !== (n.veteranencategorieId !== null)) {
      throw veldFout("nieuweTeams", "ongeldig", "Kies een veteranencategorie bij veteranen, en alleen daar");
    }
    if (n.veteranencategorieId && !veteranen.has(n.veteranencategorieId)) {
      throw veldFout("nieuweTeams", "onbekend", "Deze veteranencategorie bestaat niet of is gearchiveerd");
    }
    if (sleutels.has(n.sleutel)) throw veldFout("nieuweTeams", "ongeldig", "Elk nieuw team heeft een eigen sleutel");
    sleutels.add(n.sleutel);
  }

  const huidigeTeams = new Set([...sleutels]);
  if (nieuw.plaatsingen?.length) {
    const ids = [...new Set(nieuw.plaatsingen.map((p) => p.spelerId))];
    const r = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from speler where status = 'actief' and id = any(${lijstParam(ids, "uuid")})`);
    if (r.rows[0]!.n !== ids.length) throw veldFout("plaatsingen", "onbekend", "Een of meer spelers bestaan niet of zijn vertrokken");
    if (nieuw.plaatsingen.some((p) => p.team && !huidigeTeams.has(p.team))) {
      throw veldFout("plaatsingen", "onbekend", "Een of meer teams bestaan niet in het nieuwe seizoen");
    }
  }
  if (nieuw.staf?.length) {
    const namen = await stafleden(db);
    if (nieuw.staf.some((s) => !namen.has(s.staflidId))) throw veldFout("staf", "onbekend", "Een of meer stafleden bestaan niet");
    if (nieuw.staf.some((s) => !huidigeTeams.has(s.team))) throw veldFout("staf", "onbekend", "Een of meer teams bestaan niet in het nieuwe seizoen");
  }
}

/** 4.4 en S09: naam uniek, einde na start, geen overlap met andere seizoenen. */
export async function controleerSeizoen(db: Database, vorig: Seizoen, s: ConceptSeizoen): Promise<void> {
  if (s.einddatum <= s.startdatum) throw veldFout("einddatum", "ongeldig", "De einddatum ligt na de startdatum");
  if (s.startdatum <= vorig.einddatum) {
    throw veldFout("startdatum", "overlap", `Het nieuwe seizoen begint na het einde van ${vorig.naam} (${vorig.einddatum})`);
  }
  const r = await db.execute<{ naam: string; overlap: boolean }>(sql`
    select naam, daterange(startdatum, einddatum, '[]') && daterange(${s.startdatum}::date, ${s.einddatum}::date, '[]') as overlap
    from seizoen`);
  if (r.rows.some((x) => x.naam === s.naam)) throw veldFout("naam", "bestaat_al", "Er is al een seizoen met deze naam");
  const o = r.rows.find((x) => x.overlap);
  if (o) throw veldFout("startdatum", "overlap", `Deze periode overlapt met seizoen ${o.naam}`);
}

// --- Aanmaken ------------------------------------------------------------------------------------

/** De spelvorm voor een team uit de tabel van het nieuwe seizoen (4.10). */
function spelvormVoor(
  regels: (Waarden & { categorie: string | null; veteranencategorieId: string | null })[],
  t: Pick<Nieuwteam, "categorie" | "leeftijdsklasse" | "veteranencategorieId">,
): Waarden | null {
  const categorie = t.categorie === "JO" || t.categorie === "MO" ? `O${t.leeftijdsklasse}` : t.categorie === "veteranen" ? null : t.categorie;
  const r = regels.find((x) => (categorie ? x.categorie === categorie : x.veteranencategorieId === t.veteranencategorieId));
  return r ? alleenWaarden(r) : null;
}

const HEREN_VOOR_VETERANEN: Spelvormcategorie = "heren";

/**
 * Stap 05: het seizoen aanmaken met status In voorbereiding: spelvormen, teams (met niveau en vaste
 * trainingen), vaste spelers (met rugnummer als ze in hun eigen team blijven) en stafrollen. Een staflid
 * dat een rol krijgt in een team waar het nu niet bij zit, krijgt bij activeren E02 (D2).
 */
export async function maakSeizoenAan(db: Database, b: Berekening): Promise<string> {
  const { antwoord, vorig } = b;
  if (antwoord.samenvatting.naamconflicten > 0) {
    throw new ApiFout(422, "naamconflict", {
      melding: "Twee of meer teams krijgen dezelfde naam; pas het volgnummer aan",
      teams: antwoord.teams.filter((t) => t.letOp.length > 0).map((t) => t.naam),
    });
  }
  const s = antwoord.seizoen;
  await controleerSeizoen(db, vorig, s);
  if (s.spelvormen === "knvb" && !b.knvb) {
    throw veldFout("spelvormen", "ongeldig", "Er is geen nieuwere KNVB-standaard om over te nemen");
  }
  const knvbId = s.spelvormen === "knvb" && b.knvb ? b.knvb.id : vorig.knvbStandaardId;

  const n = await db.execute<{ id: string }>(sql`
    insert into seizoen (club_id, naam, startdatum, einddatum, status, knvb_standaard_id)
    values (huidige_club(), ${s.naam}, ${s.startdatum}::date, ${s.einddatum}::date, 'in_voorbereiding', ${knvbId}::uuid)
    returning id`);
  const seizoenId = n.rows[0]!.id;

  // Spelvormen: overnemen uit het huidige seizoen, of de nieuwere KNVB-standaard (veteranen houden hun waarden).
  const regels: (Waarden & { categorie: string | null; veteranencategorieId: string | null; bron: string })[] = [];
  for (const r of b.vorigeSpelvormen) {
    const knvb = s.spelvormen === "knvb" && r.categorie ? b.knvb?.regels.get(r.categorie) : undefined;
    regels.push(knvb ? { ...knvb, categorie: r.categorie, veteranencategorieId: null, bron: "knvb" } : r);
  }
  if (s.spelvormen === "knvb" && b.knvb) {
    for (const [categorie, w] of b.knvb.regels) {
      if (!regels.some((r) => r.categorie === categorie)) regels.push({ ...w, categorie, veteranencategorieId: null, bron: "knvb" });
    }
  }
  for (const r of regels) {
    await db.execute(sql`
      insert into spelvorm (club_id, seizoen_id, categorie, veteranencategorie_id, spelvorm, periodes, minuten_per_periode,
        time_out, wisselregel, max_wissels, veldafmeting, bron)
      values (huidige_club(), ${seizoenId}::uuid, ${r.categorie}, ${r.veteranencategorieId}::uuid, ${r.spelvorm}, ${r.periodes},
        ${r.minutenPerPeriode}, ${r.timeOut}, ${r.wisselregel}, ${r.maxWissels}, ${r.veldafmeting}, ${r.bron})`);
  }
  const heren = regels.find((r) => r.categorie === HEREN_VOOR_VETERANEN);

  // Teams, met de spelvorm van hun (nieuwe) categorie; een behouden team met een afwijkende spelvorm houdt die.
  const nieuwId = new Map<string, string>();
  for (const t of b.teams) {
    const eigen = t.keuze === "behouden" && t.bron?.spelvormAfwijkend;
    const w = (eigen ? alleenWaarden(t.bron!) : null) ?? spelvormVoor(regels, t) ?? (heren ? alleenWaarden(heren) : null) ?? (t.bron ? alleenWaarden(t.bron) : null);
    if (!w) throw new ApiFout(409, "geen_spelvorm", { melding: `Er is geen spelvorm voor ${t.naam}` });
    const r = await db.execute<{ id: string }>(sql`
      insert into team (club_id, seizoen_id, categorie, leeftijdsklasse, veteranencategorie_id, volgnummer, spelvorm, periodes,
        minuten_per_periode, time_out, wisselregel, max_wissels, veldafmeting, spelvorm_afwijkend, niveau)
      values (huidige_club(), ${seizoenId}::uuid, ${t.categorie}, ${t.leeftijdsklasse}, ${t.veteranencategorieId}::uuid, ${t.volgnummer},
        ${w.spelvorm}, ${w.periodes}, ${w.minutenPerPeriode}, ${w.timeOut}, ${w.wisselregel}, ${w.maxWissels}, ${w.veldafmeting},
        ${Boolean(eigen)}, ${t.bron?.niveau ?? null})
      returning id`);
    const id = r.rows[0]!.id;
    nieuwId.set(t.sleutel, id);
    if (t.bron) {
      await db.execute(sql`
        insert into vaste_training (club_id, team_id, dag, begintijd, eindtijd, veld_id, deelveld)
        select club_id, ${id}::uuid, dag, begintijd, eindtijd, veld_id, deelveld from vaste_training where team_id = ${t.bron.id}::uuid`);
    }
    await log(db, { actie: "aangemaakt", objecttype: "team", objectId: id, objectnaam: `${t.naam} (${s.naam})` });
  }

  for (const p of b.plaatsingen) {
    await db.execute(sql`
      insert into teamlidmaatschap (club_id, team_id, seizoen_id, speler_id, type, rugnummer)
      values (huidige_club(), ${nieuwId.get(p.team)!}::uuid, ${seizoenId}::uuid, ${p.spelerId}::uuid, 'vast', ${p.rugnummer})`);
  }

  const melding = new Set<string>();
  for (const r of b.stafrollen) {
    await db.execute(sql`
      insert into stafrol (club_id, staflid_id, team_id, rol)
      values (huidige_club(), ${r.staflidId}::uuid, ${nieuwId.get(r.team)!}::uuid, ${r.rol})
      on conflict do nothing`);
    if (!r.huidig) melding.add(r.staflidId);
  }
  // D2: een bestaand account met een nieuwe rol krijgt E02 pas bij activeren van het seizoen.
  for (const staflidId of melding) {
    await db.execute(sql`
      insert into uitnodiging (club_id, staflid_id, soort, email, status, seizoen_id)
      select huidige_club(), s.id, 'melding', a.email, 'gepland', ${seizoenId}::uuid
      from staflid s join account a on a.id = s.account_id
      where s.id = ${staflidId}::uuid and a.status = 'actief'`);
  }

  await db.execute(sql`delete from seizoen_concept where club_id = huidige_club()`);
  await log(db, {
    actie: "aangemaakt",
    objecttype: "seizoen",
    objectId: seizoenId,
    objectnaam: s.naam,
    wijzigingen: [
      { veld: "teams", oud: null, nieuw: b.teams.length },
      { veld: "spelers", oud: null, nieuw: b.plaatsingen.length },
      { veld: "stafrollen", oud: null, nieuw: b.stafrollen.length },
    ],
  });
  return seizoenId;
}
