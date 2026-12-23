/**
 * Teams: overzicht (S11), teamdetail (S12), Team toevoegen of bewerken (S13), archiveren en herstellen,
 * en de vaste trainingen. De selectie (spelers in het team, S25) staat in selectie.ts.
 *
 * Een technisch coördinator ziet alleen teams binnen zijn bereik (B2, B8c); aanmaken, wijzigen,
 * archiveren en trainingen zijn voor de clubbeheerder (team.beheren).
 */
import {
  archiverenGevolgen,
  deelveldPast,
  FOUTMELDING,
  herstellenAntwoord,
  teamAanmaken,
  teamDetail,
  teamnaam,
  teamsAntwoord,
  teamsQuery,
  teamVersie,
  teamVoorstel,
  teamVoorstelQuery,
  teamWijzigen,
  trainingenOpslaan,
  veldfout,
  type Teamcategorie,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import type { Database } from "../../db/verbinding.js";
import { inClub, type Beheercontext } from "../beheer.js";
import { ApiFout, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { kiesSeizoen, seizoenKort, vereisOpenSeizoen, type Seizoen } from "../seizoen.js";
import { lijstParam } from "../sqlhulp.js";
import { naamVan } from "../teamnaam.js";
import { planReeks } from "../trainingreeks.js";
import { meldNieuweRollen } from "../uitnodigingen.js";
import { controleerVersie, verschillen } from "../versie.js";
import { clubParams } from "./params.js";
import { voegSpelersToe } from "./selectie.js";
import { ELFTAL, samenhangend, type Spelvormwaarden } from "./spelvormen.js";
import {
  actueelDetail,
  clubwaardenVoor,
  detailVan,
  leesTeam,
  leesTeams,
  overzichtVan,
  teamVoorWijzigen,
  type Teamrij,
} from "./teamdetail.js";

const tags = ["Teams"];
export const teamParams = clubParams.extend({ teamId: z.uuid() });

const WAARDEN = ["spelvorm", "periodes", "minutenPerPeriode", "timeOut", "wisselregel", "maxWissels", "veldafmeting"] as const;

type Categorie = { categorie: Teamcategorie; leeftijdsklasse: number | null; veteranencategorieId: string | null };

const waardenVan = (w: Spelvormwaarden): Spelvormwaarden => Object.fromEntries(WAARDEN.map((k) => [k, w[k]])) as Spelvormwaarden;
const verschilt = (a: Spelvormwaarden, b: Spelvormwaarden) => WAARDEN.some((k) => a[k] !== b[k]);

/** Controleert de combinatie categorie, leeftijdsklasse en veteranencategorie (4.5). */
async function controleerCategorie(db: Database, c: Categorie): Promise<Categorie & { veteranencategorieNaam: string | null }> {
  const jeugd = c.categorie === "JO" || c.categorie === "MO";
  if (jeugd && c.leeftijdsklasse === null) throw veldFout("leeftijdsklasse", "verplicht");
  if (c.categorie === "veteranen" && c.veteranencategorieId === null) throw veldFout("veteranencategorieId", "verplicht");
  const schoon: Categorie = {
    categorie: c.categorie,
    leeftijdsklasse: jeugd ? c.leeftijdsklasse : null,
    veteranencategorieId: c.categorie === "veteranen" ? c.veteranencategorieId : null,
  };
  let veteranencategorieNaam: string | null = null;
  if (schoon.veteranencategorieId) {
    const v = await db.execute<{ naam: string }>(sql`
      select naam from veteranencategorie where id = ${schoon.veteranencategorieId}::uuid and status = 'actief'`);
    if (!v.rows[0]) throw veldFout("veteranencategorieId", "onbekend", "Deze veteranencategorie bestaat niet (meer)");
    veteranencategorieNaam = v.rows[0].naam;
  }
  return { ...schoon, veteranencategorieNaam };
}

/** Het eerste vrije volgnummer in een categorie (gearchiveerde teams tellen mee: de naam blijft van hen). */
async function vrijVolgnummer(db: Database, seizoenId: string, c: Categorie, behalveTeamId?: string): Promise<number> {
  const r = await db.execute<{ volgnummer: number }>(sql`
    select volgnummer from team
    where seizoen_id = ${seizoenId}::uuid and categorie = ${c.categorie}
      and leeftijdsklasse is not distinct from ${c.leeftijdsklasse}::smallint
      and veteranencategorie_id is not distinct from ${c.veteranencategorieId}::uuid
      ${behalveTeamId ? sql`and id <> ${behalveTeamId}::uuid` : sql``}`);
  const bezet = new Set(r.rows.map((x) => x.volgnummer));
  let n = 1;
  while (bezet.has(n)) n++;
  return n;
}

/** S13: "Combinatie al in gebruik": melding bij het volgnummer met het eerstvolgende vrije nummer. */
async function controleerVolgnummer(
  db: Database,
  seizoenId: string,
  c: Categorie & { veteranencategorieNaam: string | null },
  volgnummer: number,
  behalveTeamId?: string,
) {
  const r = await db.execute(sql`
    select 1 from team
    where seizoen_id = ${seizoenId}::uuid and categorie = ${c.categorie}
      and leeftijdsklasse is not distinct from ${c.leeftijdsklasse}::smallint
      and veteranencategorie_id is not distinct from ${c.veteranencategorieId}::uuid
      and volgnummer = ${volgnummer} ${behalveTeamId ? sql`and id <> ${behalveTeamId}::uuid` : sql``}`);
  if (r.rows.length === 0) return;
  const vrij = await vrijVolgnummer(db, seizoenId, c, behalveTeamId);
  const naam = teamnaam({ ...c, volgnummer });
  throw new ApiFout(422, "bestaat_al", {
    melding: FOUTMELDING.ongeldig,
    velden: [veldfout("volgnummer", "bestaat_al", `${naam} bestaat al; het eerstvolgende vrije nummer is ${vrij}`)],
    vrijVolgnummer: vrij,
  });
}

/** De clubwaarden voor een categorie; zonder regel die van Heren (veteranen) of 11-tegen-11. */
async function clubwaarden(db: Database, seizoenId: string, c: Categorie): Promise<Spelvormwaarden> {
  return (
    (await clubwaardenVoor(db, seizoenId, c)) ??
    (await clubwaardenVoor(db, seizoenId, { categorie: "heren", leeftijdsklasse: null, veteranencategorieId: null })) ??
    ELFTAL
  );
}

type Spelvorminvoer = Partial<Spelvormwaarden>;

/** Nieuwe spelvormwaarden: de basis met de meegestuurde velden; het label Afwijkend volgt uit de vergelijking met de club. */
function spelvormMet(basis: Spelvormwaarden, invoer: Spelvorminvoer, club: Spelvormwaarden) {
  const w = { ...basis };
  for (const k of WAARDEN) if (invoer[k] !== undefined) (w as Record<string, unknown>)[k] = invoer[k];
  if (invoer.wisselregel === "maximaal" && invoer.maxWissels === undefined && w.maxWissels === null) {
    w.maxWissels = club.maxWissels;
  }
  const waarden = samenhangend(w);
  return { waarden, afwijkend: verschilt(waarden, club) };
}

/** Een geplande uitnodiging of melding, of een openstaande of verlopen activatielink. Een verstuurde melding (E02) is al bezorgd. */
const vervallendeUitnodiging = sql`(u.status = 'gepland' or (u.soort = 'activatie' and u.status in ('verstuurd', 'verlopen')))`;

/** Archiveren (S12): wat er gebeurt, voor de bevestiging en voor het uitvoeren. */
async function archiveerGevolgen(db: Database, teamId: string) {
  const r = await db.execute<{
    vast: number;
    invallers: number;
    stafrollen: number;
    trainingen: number;
    uitnodigingen: number;
  }>(sql`
    select
      (select count(*)::int from teamlidmaatschap where team_id = ${teamId}::uuid and beeindigd_op is null and type = 'vast') as vast,
      (select count(*)::int from teamlidmaatschap where team_id = ${teamId}::uuid and beeindigd_op is null and type = 'invaller') as invallers,
      (select count(*)::int from stafrol where team_id = ${teamId}::uuid and beeindigd_op is null) as stafrollen,
      (select count(*)::int from vaste_training where team_id = ${teamId}::uuid) as trainingen,
      (select count(*)::int from uitnodiging u where ${vervallendeUitnodiging} and u.staflid_id in (
        ${vervallendeStafleden(teamId)})) as uitnodigingen`);
  const g = r.rows[0]!;
  return { spelersZonderTeam: g.vast, invallers: g.invallers, stafrollen: g.stafrollen, trainingen: g.trainingen, uitnodigingen: g.uitnodigingen };
}

/**
 * Stafleden die na het archiveren geen rol en geen clubrol meer hebben: hun openstaande of verlopen
 * uitnodigingen vervallen (S12), want die gingen over dit team.
 */
const vervallendeStafleden = (teamId: string) => sql`
  select s.id from staflid s
  where s.clubrol = 'geen'
    and exists (select 1 from stafrol r where r.staflid_id = s.id and r.team_id = ${teamId}::uuid and r.beeindigd_op is null)
    and not exists (select 1 from stafrol r where r.staflid_id = s.id and r.team_id <> ${teamId}::uuid and r.beeindigd_op is null)`;

async function archiveer(db: Database, team: Teamrij) {
  const naam = naamVan(team);
  const vervallen = await db.execute<{ id: string; staflid_id: string; status: string }>(sql`
    select u.id, u.staflid_id, u.status from uitnodiging u
    where ${vervallendeUitnodiging} and u.staflid_id in (${vervallendeStafleden(team.id)})
    for update of u`);
  for (const u of vervallen.rows) {
    // Een geplande uitnodiging is nooit verstuurd en heeft geen sleutel: die gaat weg.
    if (u.status === "gepland") await db.execute(sql`delete from uitnodiging where id = ${u.id}::uuid`);
    else await db.execute(sql`update uitnodiging set status = 'ingetrokken' where id = ${u.id}::uuid`);
    await log(db, {
      actie: u.status === "gepland" ? "verwijderd" : "gewijzigd",
      objecttype: "uitnodiging",
      objectId: u.id,
      staflidId: u.staflid_id,
      wijzigingen: u.status === "gepland" ? null : [{ veld: "status", oud: u.status, nieuw: "ingetrokken" }],
    });
  }
  const leden = await db.execute<{ id: string; speler_id: string }>(sql`
    update teamlidmaatschap set beeindigd_op = greatest(current_date, begonnen_op), einde_reden = 'team_gearchiveerd'
    where team_id = ${team.id}::uuid and beeindigd_op is null returning id, speler_id`);
  for (const l of leden.rows) {
    await log(db, {
      actie: "gewijzigd",
      objecttype: "teamlidmaatschap",
      objectId: l.id,
      objectnaam: naam,
      spelerId: l.speler_id,
      wijzigingen: [{ veld: "eindeReden", oud: null, nieuw: "team_gearchiveerd" }],
    });
  }
  const rollen = await db.execute<{ id: string; staflid_id: string }>(sql`
    update stafrol set beeindigd_op = greatest(current_date, begonnen_op), einde_reden = 'team_gearchiveerd'
    where team_id = ${team.id}::uuid and beeindigd_op is null returning id, staflid_id`);
  for (const r of rollen.rows) {
    await log(db, { actie: "rol_ingetrokken", objecttype: "stafrol", objectId: r.id, objectnaam: naam, staflidId: r.staflid_id });
  }
  const trainingen = await db.execute(sql`delete from vaste_training where team_id = ${team.id}::uuid returning id`);
  await db.execute(sql`update team set status = 'gearchiveerd' where id = ${team.id}::uuid`);
  // W6: toekomstige trainingen uit de reeks die nog niemand heeft aangeraakt, vervallen.
  await planReeks(db, team.id);
  await log(db, {
    actie: "gearchiveerd",
    objecttype: "team",
    objectId: team.id,
    objectnaam: naam,
    wijzigingen: [
      { veld: "spelers", oud: leden.rows.length, nieuw: 0 },
      { veld: "stafrollen", oud: rollen.rows.length, nieuw: 0 },
      { veld: "trainingen", oud: trainingen.rows.length, nieuw: 0 },
    ],
  });
}

/**
 * Herstellen (S12 met D3): spelers en staf die door het archiveren zijn beëindigd komen terug, behalve
 * spelers die intussen elders vast spelen of niet meer actief zijn, en stafleden die voormalig zijn.
 * Vaste trainingen kwamen bij het archiveren vrij en komen niet terug.
 */
async function herstel(db: Database, team: Teamrij, seizoen: Seizoen) {
  const naam = naamVan(team);
  await db.execute(sql`update team set status = 'actief' where id = ${team.id}::uuid`);
  const leden = await db.execute<{ speler_id: string; type: "vast" | "invaller"; rugnummer: number | null; actief: boolean; vast_elders: boolean }>(sql`
    select tl.speler_id, tl.type, tl.rugnummer, sp.status = 'actief' as actief,
      exists (select 1 from teamlidmaatschap x where x.speler_id = tl.speler_id and x.seizoen_id = tl.seizoen_id
        and x.type = 'vast' and x.beeindigd_op is null) as vast_elders
    from teamlidmaatschap tl
    join speler sp on sp.club_id = tl.club_id and sp.id = tl.speler_id
    where tl.team_id = ${team.id}::uuid and tl.einde_reden = 'team_gearchiveerd'
      and not exists (select 1 from teamlidmaatschap y where y.team_id = tl.team_id and y.speler_id = tl.speler_id
        and y.aangemaakt_op > tl.aangemaakt_op)`);
  const nietTerug: { spelerId: string; reden: "vast_elders" | "niet_actief" }[] = [];
  for (const l of leden.rows) {
    if (!l.actief) nietTerug.push({ spelerId: l.speler_id, reden: "niet_actief" });
    else if (l.type === "vast" && l.vast_elders) nietTerug.push({ spelerId: l.speler_id, reden: "vast_elders" });
    if (!l.actief || (l.type === "vast" && l.vast_elders)) continue;
    const n = await db.execute<{ id: string }>(sql`
      insert into teamlidmaatschap (club_id, team_id, seizoen_id, speler_id, type, rugnummer)
      values (huidige_club(), ${team.id}::uuid, ${seizoen.id}::uuid, ${l.speler_id}::uuid, ${l.type}, ${l.rugnummer})
      returning id`);
    await log(db, { actie: "aangemaakt", objecttype: "teamlidmaatschap", objectId: n.rows[0]!.id, objectnaam: naam, spelerId: l.speler_id });
  }
  const rollen = await db.execute<{ id: string; staflid_id: string }>(sql`
    insert into stafrol (club_id, staflid_id, team_id, rol)
    select r.club_id, r.staflid_id, r.team_id, r.rol from stafrol r
    join staflid s on s.club_id = r.club_id and s.id = r.staflid_id and s.status = 'actief'
    where r.team_id = ${team.id}::uuid and r.einde_reden = 'team_gearchiveerd'
      and not exists (select 1 from stafrol y where y.team_id = r.team_id and y.staflid_id = r.staflid_id and y.rol = r.rol
        and y.aangemaakt_op > r.aangemaakt_op)
    on conflict do nothing
    returning id, staflid_id`);
  for (const r of rollen.rows) {
    await log(db, { actie: "rol_toegekend", objecttype: "stafrol", objectId: r.id, objectnaam: naam, staflidId: r.staflid_id });
  }
  await log(db, { actie: "hersteld", objecttype: "team", objectId: team.id, objectnaam: naam });
  return nietTerug;
}

type Trainingoud = { dag: number; begintijd: string; eindtijd: string; veld_id: string | null; deelveld: string | null };

// --- Wijzigen: gedeeld door de routes en de MCP-koppeling (MCP-GEB-01) ------------------------------

type B = Pick<Beheercontext, "heleClub">;

/** Team aanmaken met staf en spelers (S13). Het melden van nieuwe rollen doet de route. */
export async function maakTeam(db: Database, b: B, body: z.output<typeof teamAanmaken>) {
  const seizoen = await kiesSeizoen(db, body.seizoen);
  vereisOpenSeizoen(seizoen);
  const c = await controleerCategorie(db, body);
  await controleerVolgnummer(db, seizoen.id, c, body.volgnummer);
  const club = await clubwaarden(db, seizoen.id, c);
  const { waarden: w, afwijkend } = spelvormMet(club, body, club);

  const stafleden = [...new Set(body.staf.map((s) => s.staflidId))];
  if (stafleden.length) {
    const bekend = await db.execute<{ id: string }>(sql`
      select id from staflid where id = any(${lijstParam(stafleden, "uuid")}) and status = 'actief'`);
    const ids = new Set(bekend.rows.map((x) => x.id));
    const i = body.staf.findIndex((s) => !ids.has(s.staflidId));
    if (i >= 0) throw veldFout(`staf.${i}.staflidId`, "onbekend", "Dit staflid bestaat niet (meer)");
  }

  const n = await db.execute<{ id: string }>(sql`
    insert into team (club_id, seizoen_id, categorie, leeftijdsklasse, veteranencategorie_id, volgnummer, spelvorm, periodes,
      minuten_per_periode, time_out, wisselregel, max_wissels, veldafmeting, spelvorm_afwijkend, niveau)
    values (huidige_club(), ${seizoen.id}::uuid, ${c.categorie}, ${c.leeftijdsklasse}, ${c.veteranencategorieId}::uuid,
      ${body.volgnummer}, ${w.spelvorm}, ${w.periodes}, ${w.minutenPerPeriode}, ${w.timeOut}, ${w.wisselregel},
      ${w.maxWissels}, ${w.veldafmeting}, ${afwijkend}, ${body.niveau})
    returning id`);
  const id = n.rows[0]!.id;
  const naam = teamnaam({ ...c, volgnummer: body.volgnummer });
  await log(db, { actie: "aangemaakt", objecttype: "team", objectId: id, objectnaam: naam });

  const rollen = [...new Map(body.staf.map((s) => [`${s.staflidId}|${s.rol}`, s])).values()];
  for (const s of rollen) {
    const sr = await db.execute<{ id: string }>(sql`
      insert into stafrol (club_id, staflid_id, team_id, rol)
      values (huidige_club(), ${s.staflidId}::uuid, ${id}::uuid, ${s.rol}) returning id`);
    await log(db, { actie: "rol_toegekend", objecttype: "stafrol", objectId: sr.rows[0]!.id, objectnaam: naam, staflidId: s.staflidId });
  }
  const team = await leesTeam(db, b, id, true);
  if (body.spelers.length) await voegSpelersToe(db, b, team, seizoen, body.spelers);
  return { id, naam, seizoen, stafleden };
}

/** Teamgegevens wijzigen (S13 bewerken). */
export async function wijzigTeam(db: Database, b: B, teamId: string, body: z.output<typeof teamWijzigen>) {
  const { team, seizoen } = await teamVoorWijzigen(db, b, teamId);
  controleerVersie(team, body.versie, await detailVan(db, team, seizoen));
  const nieuweCategorie = body.categorie !== undefined && body.categorie !== team.categorie;
  const c = await controleerCategorie(db, {
    categorie: body.categorie ?? team.categorie,
    leeftijdsklasse: body.leeftijdsklasse !== undefined ? body.leeftijdsklasse : team.leeftijdsklasse,
    veteranencategorieId: body.veteranencategorieId !== undefined ? body.veteranencategorieId : team.veteranencategorie_id,
  });
  const volgnummer = body.volgnummer ?? team.volgnummer;
  await controleerVolgnummer(db, seizoen.id, c, volgnummer, team.id);
  const club = await clubwaarden(db, seizoen.id, c);
  const andereCategorie =
    nieuweCategorie || c.leeftijdsklasse !== team.leeftijdsklasse || c.veteranencategorieId !== team.veteranencategorie_id;
  // Bij een andere categorie volgt een team zonder Afwijkend de waarden van de nieuwe categorie.
  const basis = andereCategorie && !team.spelvorm_afwijkend ? club : waardenVan(team);
  const { waarden: w, afwijkend } = spelvormMet(basis, body, club);
  const niveau = body.niveau !== undefined ? body.niveau : team.niveau;
  const oud = {
    categorie: team.categorie,
    leeftijdsklasse: team.leeftijdsklasse,
    veteranencategorieId: team.veteranencategorie_id,
    volgnummer: team.volgnummer,
    ...waardenVan(team),
    spelvormAfwijkend: team.spelvorm_afwijkend,
    niveau: team.niveau,
  };
  const nieuw = {
    categorie: c.categorie,
    leeftijdsklasse: c.leeftijdsklasse,
    veteranencategorieId: c.veteranencategorieId,
    volgnummer,
    ...w,
    spelvormAfwijkend: afwijkend,
    niveau,
  };
  const wijzigingen = verschillen(oud as Record<string, unknown>, nieuw as Record<string, unknown>);
  if (wijzigingen.length) {
    await db.execute(sql`
      update team set categorie = ${c.categorie}, leeftijdsklasse = ${c.leeftijdsklasse},
        veteranencategorie_id = ${c.veteranencategorieId}::uuid, volgnummer = ${volgnummer},
        spelvorm = ${w.spelvorm}, periodes = ${w.periodes}, minuten_per_periode = ${w.minutenPerPeriode},
        time_out = ${w.timeOut}, wisselregel = ${w.wisselregel}, max_wissels = ${w.maxWissels},
        veldafmeting = ${w.veldafmeting}, spelvorm_afwijkend = ${afwijkend}, niveau = ${niveau}
      where id = ${team.id}::uuid`);
    await log(db, {
      actie: "gewijzigd",
      objecttype: "team",
      objectId: team.id,
      objectnaam: teamnaam({ ...c, volgnummer }),
      wijzigingen,
    });
  }
  return { oud: team, seizoen, wijzigingen };
}

/** Team archiveren (S12); geeft de gevolgen zoals de bevestiging ze toont. */
export async function archiveerTeam(db: Database, b: B, teamId: string, versie: string) {
  const { team, seizoen } = await teamVoorWijzigen(db, b, teamId);
  controleerVersie(team, versie, await detailVan(db, team, seizoen));
  const gevolgen = await archiveerGevolgen(db, team.id);
  await archiveer(db, team);
  return { team, seizoen, gevolgen };
}

/** Gearchiveerd team herstellen (S12, D3). */
export async function herstelTeam(db: Database, b: B, teamId: string, versie: string) {
  const team = await leesTeam(db, b, teamId, true);
  const seizoen = await kiesSeizoen(db, team.seizoen_id);
  vereisOpenSeizoen(seizoen);
  controleerVersie(team, versie, await detailVan(db, team, seizoen));
  if (team.status !== "gearchiveerd") throw new ApiFout(409, "team_actief", { melding: "Dit team is niet gearchiveerd" });
  const nietTerug = await herstel(db, team, seizoen);
  return { team, seizoen, nietTerug };
}

/** De vaste trainingen van een team vervangen (S12). */
export async function zetTrainingen(db: Database, b: B, teamId: string, body: z.output<typeof trainingenOpslaan>) {
  const { team, seizoen } = await teamVoorWijzigen(db, b, teamId);
  controleerVersie(team, body.versie, await detailVan(db, team, seizoen));
  const trainingen = body.trainingen;
  const veldIds = [...new Set(trainingen.flatMap((t) => (t.veldId ? [t.veldId] : [])))];
  const velden = veldIds.length
    ? await db.execute<{ id: string; opdeling: "niet" | "helften" | "kwarten" }>(sql`
        select ve.id, ve.opdeling from veld ve
        join accommodatie a on a.club_id = ve.club_id and a.id = ve.accommodatie_id and a.status = 'actief'
        where ve.id = any(${lijstParam(veldIds, "uuid")})`)
    : { rows: [] };
  const opdeling = new Map(velden.rows.map((v) => [v.id, v.opdeling]));
  trainingen.forEach((t, i) => {
    if (t.veldId && !opdeling.has(t.veldId)) throw veldFout(`trainingen.${i}.veldId`, "onbekend", "Dit veld bestaat niet (meer)");
    if (t.veldId && !deelveldPast(opdeling.get(t.veldId)!, t.deelveld)) {
      throw veldFout(`trainingen.${i}.deelveld`, "ongeldige_keuze", "Dit veld heeft dit deelveld niet");
    }
  });
  const oud = await db.execute<Trainingoud>(sql`
    select dag, to_char(begintijd, 'HH24:MI') as begintijd, to_char(eindtijd, 'HH24:MI') as eindtijd, veld_id, deelveld
    from vaste_training where team_id = ${team.id}::uuid order by dag, begintijd`);
  await db.execute(sql`delete from vaste_training where team_id = ${team.id}::uuid`);
  for (const t of trainingen) {
    await db.execute(sql`
      insert into vaste_training (club_id, team_id, dag, begintijd, eindtijd, veld_id, deelveld)
      values (huidige_club(), ${team.id}::uuid, ${t.dag}, ${t.begintijd}::time, ${t.eindtijd}::time, ${t.veldId}::uuid, ${t.deelveld})`);
  }
  // W6: de trainingen tot het einde van het seizoen volgen de nieuwe vaste trainingen.
  await planReeks(db, team.id);
  const nieuw = [...trainingen]
    .sort((a, c) => a.dag - c.dag || a.begintijd.localeCompare(c.begintijd))
    .map((t) => ({ dag: t.dag, begintijd: t.begintijd, eindtijd: t.eindtijd, veld_id: t.veldId, deelveld: t.deelveld }));
  if (JSON.stringify(oud.rows) !== JSON.stringify(nieuw)) {
    await db.execute(sql`update team set gewijzigd_op = now() where id = ${team.id}::uuid`);
    await log(db, {
      actie: "gewijzigd",
      objecttype: "vaste_training",
      objectId: team.id,
      objectnaam: naamVan(team),
      wijzigingen: [{ veld: "trainingen", oud: oud.rows, nieuw }],
    });
  }
  return { team, seizoen };
}

export async function teamroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const pool = omg.pool;
  const inzien = { actie: "team.inzien" } as const;
  const beheren = { actie: "team.beheren" } as const;

  r.get(
    "/teams",
    {
      config: inzien,
      schema: { tags, summary: "Teams in het seizoen, binnen het bereik, met signalen (S11)", params: clubParams, querystring: teamsQuery, response: { 200: teamsAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        const teams = await leesTeams(db, b, sql`t.seizoen_id = ${seizoen.id}::uuid and t.status = ${req.query.status}`);
        const vorig = await db.execute<{ vorig: boolean }>(sql`
          select exists (select 1 from team t join seizoen s on s.club_id = t.club_id and s.id = t.seizoen_id
            where s.startdatum < ${seizoen.startdatum}::date) as vorig`);
        const aantalActief =
          req.query.status === "actief"
            ? teams.length
            : (await leesTeams(db, b, sql`t.seizoen_id = ${seizoen.id}::uuid and t.status = 'actief'`)).length;
        return {
          seizoen: seizoenKort(seizoen),
          items: await overzichtVan(db, teams),
          aantalActief,
          vorigSeizoenHeeftTeams: vorig.rows[0]!.vorig,
        };
      }),
  );

  r.get(
    "/teams/voorstel",
    {
      config: beheren,
      schema: { tags, summary: "Voorgevuld volgnummer en spelvorm voor een nieuw team (S13 stap 01)", params: clubParams, querystring: teamVoorstelQuery, response: { 200: teamVoorstel } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        const c = await controleerCategorie(db, {
          categorie: req.query.categorie,
          leeftijdsklasse: req.query.leeftijdsklasse ?? null,
          veteranencategorieId: req.query.veteranencategorieId ?? null,
        });
        const volgnummer = await vrijVolgnummer(db, seizoen.id, c);
        return {
          volgnummer,
          naam: teamnaam({ ...c, volgnummer }),
          spelvorm: await clubwaardenVoor(db, seizoen.id, c),
        };
      }),
  );

  r.post(
    "/teams",
    {
      config: beheren,
      schema: { tags, summary: "Team aanmaken met staf en spelers (S13)", params: clubParams, body: teamAanmaken, response: { 201: teamDetail } },
    },
    async (req, reply) => {
      const b = req.beheer!;
      const { detail, gemeld } = await inClub(pool, req, async (db) => {
        const { id, seizoen, stafleden } = await maakTeam(db, b, req.body);
        const gemeld = await meldNieuweRollen(db, { appUrl: omg.appUrl, clubId: b.clubId, seizoen, teamId: id, staflidIds: stafleden });
        return { detail: await actueelDetail(db, b, id, seizoen), gemeld };
      });
      if (gemeld > 0) omg.naMail?.();
      void reply.code(201);
      return detail;
    },
  );

  r.get(
    "/teams/:teamId",
    {
      config: inzien,
      schema: { tags, summary: "Teamdetail met selectie, staf en trainingen (S12)", params: teamParams, response: { 200: teamDetail } },
    },
    async (req) => inClub(pool, req, async (db) => actueelDetail(db, req.beheer!, req.params.teamId)),
  );

  r.patch(
    "/teams/:teamId",
    {
      config: beheren,
      schema: { tags, summary: "Teamgegevens wijzigen (S13 bewerken)", params: teamParams, body: teamWijzigen, response: { 200: teamDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { seizoen } = await wijzigTeam(db, b, req.params.teamId, req.body);
        return actueelDetail(db, b, req.params.teamId, seizoen);
      }),
  );

  r.get(
    "/teams/:teamId/archiveren",
    {
      config: beheren,
      schema: { tags, summary: "Gevolgen van archiveren, voor de bevestiging (S12)", params: teamParams, response: { 200: archiverenGevolgen } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const team = await leesTeam(db, req.beheer!, req.params.teamId);
        return archiveerGevolgen(db, team.id);
      }),
  );

  r.post(
    "/teams/:teamId/archiveren",
    {
      config: beheren,
      schema: { tags, summary: "Team archiveren: spelers Zonder team, staf zonder rol, trainingen vrij (S12)", params: teamParams, body: teamVersie, response: { 200: teamDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { team, seizoen } = await archiveerTeam(db, b, req.params.teamId, req.body.versie);
        return actueelDetail(db, b, team.id, seizoen);
      }),
  );

  r.post(
    "/teams/:teamId/herstellen",
    {
      config: beheren,
      schema: { tags, summary: "Gearchiveerd team herstellen, met de spelers en staf van toen (S12, D3)", params: teamParams, body: teamVersie, response: { 200: herstellenAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { team, seizoen, nietTerug } = await herstelTeam(db, b, req.params.teamId, req.body.versie);
        return { team: await actueelDetail(db, b, team.id, seizoen), nietTerug };
      }),
  );

  r.put(
    "/teams/:teamId/trainingen",
    {
      config: beheren,
      schema: { tags, summary: "Vaste trainingen van het team vervangen, maximaal 5 (S12)", params: teamParams, body: trainingenOpslaan, response: { 200: teamDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { team, seizoen } = await zetTrainingen(db, b, req.params.teamId, req.body);
        return actueelDetail(db, b, team.id, seizoen);
      }),
  );

}
