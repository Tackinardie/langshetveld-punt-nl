/**
 * De kern van Staf (S18, S19, S20, S29), gedeeld door het stafoverzicht, het staflid-detail, Staf
 * uitnodigen en Staf voor een team: lezen met het bereik van B11, rollen toekennen en intrekken, de
 * clubrol wijzigen en de juiste mail kiezen (D2).
 *
 * Mails (flow 6.2, D2):
 * - Account nog niet geactiveerd: E01 met een activatielink zodra er een clubrol of een rol in het
 *   actieve seizoen is. Alleen rollen in een seizoen in voorbereiding: de uitnodiging is gepland tot
 *   het activeren. Staat er al een geldige link open, dan gaat er geen nieuwe mail (de rollen staan op
 *   het staflid; de link geeft toegang tot alle rollen).
 * - Geactiveerd account: E02 met de nieuwe rollen in het actieve seizoen en een nieuwe clubrol; voor
 *   rollen in een seizoen in voorbereiding een geplande melding. Wie zichzelf een rol geeft, krijgt geen mail.
 */
import {
  CLUBROL_LABEL,
  TEAMROL_LABEL,
  type Clubrol,
  type EindeReden,
  type StaflidDetail,
  type StafRij,
  type Teamrol,
  type UitnodigingSituatie,
} from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import type { Database } from "../db/verbinding.js";
import type { Mailrol } from "../mail/sjablonen.js";
import { linkOfNull, type Opslag } from "../opslag/opslag.js";
import { teamBinnenBereik, type Beheercontext } from "./beheer.js";
import { ApiFout, nietGevonden, veldFout } from "./fout.js";
import { log } from "./logboek.js";
import { actiefSeizoen, type Seizoen } from "./seizoen.js";
import { lijstParam } from "./sqlhulp.js";
import { naamVan, type Teamnaamrij } from "./teamnaam.js";
import { clubrolVoorMail, planMelding, ruimUitgenodigdeStafledenOp, verstuurActivatie, verstuurMelding } from "./uitnodigingen.js";
import { versieVan } from "./versie.js";

type B = Pick<Beheercontext, "heleClub">;

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

/** Een activatie-uitnodiging die nog openstaat; verlopen volgt uit de datum (S18). */
export const OPEN_ACTIVATIE = sql`(u.soort = 'activatie' and u.status in ('gepland', 'verstuurd', 'verlopen'))`;
export const uitnodigingStatus = sql`(case when u.status = 'verstuurd' and u.verloopt_op < now() then 'verlopen' else u.status end)`;

/**
 * Besluit B11: een technisch coördinator zonder de hele club ziet stafleden met een lopende rol bij een
 * team binnen zijn bereik in het seizoen, en stafleden met een clubrol.
 */
export function staflidZichtbaar(b: B, seizoenId: string, alias = "s"): SQL {
  if (b.heleClub) return sql`true`;
  const s = sql.raw(alias);
  return sql`(${s}.clubrol <> 'geen' or exists (
    select 1 from stafrol zr join team t on t.club_id = zr.club_id and t.id = zr.team_id
    where zr.staflid_id = ${s}.id and zr.beeindigd_op is null and t.seizoen_id = ${seizoenId}::uuid
      and ${teamBinnenBereik(b, "t")}))`;
}

const ROLVOLGORDE = sql`array_position(array['coach', 'trainer', 'assistent', 'teammanager']::text[], r.rol)`;

/** De rollen van een staflid als json, met een voorwaarde op r (stafrol), t (team) en z (seizoen). */
function rollenJson(alias: string, voorwaarde: SQL, metEinde = false): SQL {
  const s = sql.raw(alias);
  return sql`coalesce((
    select json_agg(json_build_object('stafrolId', r.id, 'teamId', t.id, 'rol', r.rol, 'begonnenOp', r.begonnen_op,
      'seizoenId', z.id, 'seizoenNaam', z.naam, 'categorie', t.categorie, 'leeftijdsklasse', t.leeftijdsklasse,
      'volgnummer', t.volgnummer, 'veteranencategorie_naam', v.naam
      ${metEinde ? sql`, 'beeindigdOp', r.beeindigd_op, 'eindeReden', r.einde_reden` : sql``})
      order by z.startdatum desc, t.categorie, t.leeftijdsklasse, t.volgnummer, ${ROLVOLGORDE})
    from stafrol r
    join team t on t.club_id = r.club_id and t.id = r.team_id
    join seizoen z on z.club_id = t.club_id and z.id = t.seizoen_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where r.staflid_id = ${s}.id and (${voorwaarde})), '[]'::json)`;
}

type Roljson = Teamnaamrij & {
  stafrolId: string;
  teamId: string;
  rol: Teamrol;
  begonnenOp: string;
  seizoenId: string;
  seizoenNaam: string;
  beeindigdOp?: string | null;
  eindeReden?: EindeReden | null;
};

const rolVan = (r: Roljson) => ({
  stafrolId: r.stafrolId,
  teamId: r.teamId,
  teamnaam: naamVan(r),
  rol: r.rol,
  seizoen: { id: r.seizoenId, naam: r.seizoenNaam },
  begonnenOp: r.begonnenOp,
});

type Stafrij = {
  id: string;
  account_id: string;
  voornaam: string;
  achternaam: string;
  email: string;
  telefoon: string | null;
  profielfoto: string | null;
  account_status: "niet_geactiveerd" | "actief";
  laatst_ingelogd_op: Date | null;
  clubrol: Clubrol;
  tc_hele_club: boolean;
  lichtingen: { id: string; naam: string }[];
  rollen: Roljson[];
  uitnodiging: {
    id: string;
    status: "gepland" | "verstuurd" | "verlopen";
    verstuurdOp: string | null;
    verlooptOp: string | null;
    seizoenId: string | null;
    seizoenNaam: string | null;
  } | null;
  versie: string;
  diplomas: string[];
  diploma_toelichting: string | null;
};

/** Stafleden (status actief) die het staflid uit de context mag zien, met hun rollen in het seizoen. */
export async function leesStaf(db: Database, b: B, seizoen: Pick<Seizoen, "id">, filter: SQL = sql`true`): Promise<Stafrij[]> {
  const r = await db.execute<Stafrij>(sql`
    select s.id, s.account_id, a.voornaam, a.achternaam, a.email, a.telefoon, a.profielfoto, a.status as account_status,
      a.laatst_ingelogd_op, s.clubrol, s.tc_hele_club, a.diplomas, a.diploma_toelichting,
      ${versieVan(sql`a.gewijzigd_op`)} as versie,
      coalesce((select json_agg(json_build_object('id', l.id, 'naam', l.naam) order by l.naam)
        from staflid_lichting sl join lichting l on l.club_id = sl.club_id and l.id = sl.lichting_id
        where sl.staflid_id = s.id), '[]'::json) as lichtingen,
      ${rollenJson("s", sql`r.beeindigd_op is null and t.seizoen_id = ${seizoen.id}::uuid and ${teamBinnenBereik(b, "t")}`)} as rollen,
      (select json_build_object('id', u.id, 'status', ${uitnodigingStatus}, 'verstuurdOp', u.verstuurd_op,
          'verlooptOp', u.verloopt_op, 'seizoenId', u.seizoen_id, 'seizoenNaam', uz.naam)
        from uitnodiging u left join seizoen uz on uz.club_id = u.club_id and uz.id = u.seizoen_id
        where u.staflid_id = s.id and ${OPEN_ACTIVATIE}
        order by u.aangemaakt_op desc limit 1) as uitnodiging
    from staflid s join account a on a.id = s.account_id
    where s.status = 'actief' and ${staflidZichtbaar(b, seizoen.id)} and ${filter}
    order by lower(a.achternaam), lower(a.voornaam)`);
  return r.rows;
}

export async function rijVan(opslag: Opslag, s: Stafrij): Promise<StafRij> {
  return {
    id: s.id,
    voornaam: s.voornaam,
    achternaam: s.achternaam,
    email: s.email,
    telefoon: s.telefoon,
    profielfoto: await linkOfNull(opslag, s.profielfoto),
    accountStatus: s.account_status,
    laatstIngelogdOp: iso(s.laatst_ingelogd_op),
    clubrol: {
      clubrol: s.clubrol,
      heleClub: s.clubrol === "technisch_coordinator" && s.tc_hele_club,
      lichtingen: s.clubrol === "technisch_coordinator" ? s.lichtingen : [],
    },
    rollen: s.rollen.map(rolVan),
    geenRolInSeizoen: s.rollen.length === 0 && s.clubrol === "geen",
    uitnodiging: s.uitnodiging
      ? {
          id: s.uitnodiging.id,
          status: s.uitnodiging.status,
          verstuurdOp: iso(s.uitnodiging.verstuurdOp),
          verlooptOp: iso(s.uitnodiging.verlooptOp),
          seizoen: s.uitnodiging.seizoenId ? { id: s.uitnodiging.seizoenId, naam: s.uitnodiging.seizoenNaam! } : null,
        }
      : null,
  };
}

/** Eén staflid dat het staflid uit de context mag zien; anders 404 (B11). */
export async function eenStaflid(db: Database, b: B, seizoen: Pick<Seizoen, "id">, id: string): Promise<Stafrij> {
  const [s] = await leesStaf(db, b, seizoen, sql`s.id = ${id}::uuid`);
  if (!s) throw nietGevonden();
  return s;
}

/** S19: het staflid-detail met kwalificaties en eerdere rollen. */
export async function staflidDetail(db: Database, opslag: Opslag, b: B, seizoen: Seizoen, id: string): Promise<StaflidDetail> {
  const s = await eenStaflid(db, b, seizoen, id);
  const eerder = await db.execute<{ rollen: Roljson[] }>(sql`
    select ${rollenJson(
      "s",
      sql`(r.beeindigd_op is not null or z.startdatum < ${seizoen.startdatum}::date) and t.seizoen_id <> ${seizoen.id}::uuid
        or (r.beeindigd_op is not null and t.seizoen_id = ${seizoen.id}::uuid)`,
      true,
    )} as rollen
    from staflid s where s.id = ${id}::uuid`);
  // B11: een technisch coördinator ziet alleen rollen binnen zijn bereik, ook van eerdere seizoenen.
  const binnen = b.heleClub
    ? null
    : new Set(
        (
          await db.execute<{ id: string }>(sql`
            select r.id from stafrol r join team t on t.club_id = r.club_id and t.id = r.team_id
            where r.staflid_id = ${id}::uuid and ${teamBinnenBereik(b, "t")}`)
        ).rows.map((x) => x.id),
      );
  return {
    ...(await rijVan(opslag, s)),
    diplomas: s.diplomas as StaflidDetail["diplomas"],
    diplomaToelichting: s.diploma_toelichting,
    eerdereRollen: eerder.rows[0]!.rollen
      .filter((r) => !binnen || binnen.has(r.stafrolId))
      .map((r) => ({ ...rolVan(r), beeindigdOp: r.beeindigdOp ?? null, eindeReden: r.eindeReden ?? null })),
    versie: s.versie,
  };
}

// --- Teams en rollen -----------------------------------------------------------------------------

export type Teaminfo = Teamnaamrij & { id: string; seizoen_id: string; seizoen_status: Seizoen["status"]; status: string };

/** De teams van nieuwe rollen: bestaand, niet gearchiveerd en in een seizoen dat niet is afgesloten. */
export async function teamsVoorRollen(db: Database, teamIds: string[], veld: (i: number) => string): Promise<Map<string, Teaminfo>> {
  const uniek = [...new Set(teamIds)];
  if (uniek.length === 0) return new Map();
  const r = await db.execute<Teaminfo>(sql`
    select t.id, t.seizoen_id, z.status as seizoen_status, t.status, t.categorie, t.leeftijdsklasse, t.volgnummer,
      v.naam as veteranencategorie_naam
    from team t join seizoen z on z.club_id = t.club_id and z.id = t.seizoen_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where t.id = any(${lijstParam(uniek, "uuid")})`);
  const teams = new Map(r.rows.map((t) => [t.id, t]));
  teamIds.forEach((id, i) => {
    const t = teams.get(id);
    if (!t) throw veldFout(veld(i), "onbekend", "Dit team bestaat niet (meer)");
    if (t.status === "gearchiveerd") throw veldFout(veld(i), "ongeldig", "Dit team is gearchiveerd");
    if (t.seizoen_status === "afgesloten") throw veldFout(veld(i), "ongeldig", "Dit team hoort bij een afgesloten seizoen");
  });
  return teams;
}

export type NieuweRol = { stafrolId: string; team: Teaminfo; rol: Teamrol };

/** Kent rollen toe; een rol die het staflid bij dat team al heeft, wordt overgeslagen. Geeft de nieuwe rollen. */
export async function geefRollen(
  db: Database,
  staflidId: string,
  rollen: { teamId: string; rol: Teamrol }[],
  teams: Map<string, Teaminfo>,
): Promise<NieuweRol[]> {
  const nieuw: NieuweRol[] = [];
  for (const r of rollen) {
    const team = teams.get(r.teamId)!;
    const n = await db.execute<{ id: string }>(sql`
      insert into stafrol (club_id, staflid_id, team_id, rol)
      select huidige_club(), ${staflidId}::uuid, ${r.teamId}::uuid, ${r.rol}
      where not exists (select 1 from stafrol x where x.staflid_id = ${staflidId}::uuid and x.team_id = ${r.teamId}::uuid
        and x.rol = ${r.rol} and x.beeindigd_op is null)
      returning id`);
    if (!n.rows[0]) continue;
    await log(db, { actie: "rol_toegekend", objecttype: "stafrol", objectId: n.rows[0].id, objectnaam: naamVan(team), staflidId });
    nieuw.push({ stafrolId: n.rows[0].id, team, rol: r.rol });
  }
  return nieuw;
}

/**
 * Trekt een lopende rol in (D3: beëindigd met reden ingetrokken). Heeft het staflid daarna geen rol en
 * geen clubrol meer, dan vervallen zijn openstaande uitnodigingen, zoals bij archiveren van een team.
 */
export async function trekRolIn(db: Database, stafrolId: string): Promise<void> {
  const r = await db.execute<Teamnaamrij & { id: string; staflid_id: string }>(sql`
    update stafrol r set beeindigd_op = greatest(current_date, r.begonnen_op), einde_reden = 'ingetrokken'
    from team t left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where r.id = ${stafrolId}::uuid and r.beeindigd_op is null and t.club_id = r.club_id and t.id = r.team_id
    returning r.id, r.staflid_id, t.categorie, t.leeftijdsklasse, t.volgnummer, v.naam as veteranencategorie_naam`);
  const rol = r.rows[0];
  if (!rol) throw nietGevonden();
  await log(db, { actie: "rol_ingetrokken", objecttype: "stafrol", objectId: rol.id, objectnaam: naamVan(rol), staflidId: rol.staflid_id });
  await laatUitnodigingenVervallen(db, rol.staflid_id);
}

/** Uitnodigingen van een staflid zonder rol en clubrol vervallen: gepland weg, openstaande links ingetrokken. */
async function laatUitnodigingenVervallen(db: Database, staflidId: string): Promise<void> {
  const u = await db.execute<{ id: string; status: string }>(sql`
    select u.id, u.status from uitnodiging u join staflid s on s.id = u.staflid_id
    where u.staflid_id = ${staflidId}::uuid and s.clubrol = 'geen'
      and (u.status = 'gepland' or ${OPEN_ACTIVATIE})
      and not exists (select 1 from stafrol r where r.staflid_id = s.id and r.beeindigd_op is null)
    for update of u`);
  for (const x of u.rows) await vervalUitnodiging(db, x, staflidId);
}

async function vervalUitnodiging(db: Database, u: { id: string; status: string }, staflidId: string) {
  // Een geplande uitnodiging is nooit verstuurd en heeft geen sleutel: die gaat weg.
  if (u.status === "gepland") await db.execute(sql`delete from uitnodiging where id = ${u.id}::uuid`);
  else await db.execute(sql`update uitnodiging set status = 'ingetrokken' where id = ${u.id}::uuid`);
  await log(db, {
    actie: u.status === "gepland" ? "verwijderd" : "gewijzigd",
    objecttype: "uitnodiging",
    objectId: u.id,
    staflidId,
    wijzigingen: u.status === "gepland" ? null : [{ veld: "status", oud: u.status, nieuw: "ingetrokken" }],
  });
}

// --- Clubrol -------------------------------------------------------------------------------------

type Bereik = { heleClub: boolean; lichtingIds: string[] };

/**
 * Wijzigt de clubrol met bereik (S19, S20). De laatste clubbeheerder kan zijn clubrol niet kwijtraken
 * en een clubbeheerder wijzigt zijn eigen clubrol niet zelf. Geeft aan of er een nieuwe clubrol is.
 */
export async function zetClubrol(
  db: Database,
  b: Pick<Beheercontext, "staflidId">,
  staflidId: string,
  clubrol: Clubrol,
  bereik: Bereik | undefined,
): Promise<{ nieuweRol: boolean }> {
  const h = await db.execute<{ clubrol: Clubrol; tc_hele_club: boolean; lichtingen: string[] }>(sql`
    select s.clubrol, s.tc_hele_club,
      coalesce((select array_agg(sl.lichting_id::text order by sl.lichting_id) from staflid_lichting sl where sl.staflid_id = s.id), '{}') as lichtingen
    from staflid s where s.id = ${staflidId}::uuid for update`);
  const oud = h.rows[0];
  if (!oud) throw nietGevonden();
  const tc = clubrol === "technisch_coordinator";
  const heleClub = tc && bereik!.heleClub;
  const lichtingen = tc && !heleClub ? [...new Set(bereik!.lichtingIds)].sort() : [];
  if (oud.clubrol === clubrol && oud.tc_hele_club === heleClub && oud.lichtingen.join() === lichtingen.join()) {
    return { nieuweRol: false };
  }
  if (oud.clubrol !== clubrol && staflidId === b.staflidId) throw new ApiFout(409, "eigen_clubrol");
  if (oud.clubrol === "clubbeheerder" && clubrol !== "clubbeheerder") {
    const anderen = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from staflid s join account a on a.id = s.account_id
      where s.clubrol = 'clubbeheerder' and s.status = 'actief' and a.status = 'actief' and s.id <> ${staflidId}::uuid`);
    if (anderen.rows[0]!.n === 0) throw new ApiFout(409, "laatste_clubbeheerder");
  }
  if (lichtingen.length) {
    const actief = await db.execute<{ id: string }>(sql`
      select id from lichting where id = any(${lijstParam(lichtingen, "uuid")}) and status = 'actief'`);
    if (actief.rows.length !== lichtingen.length) throw veldFout("bereik.lichtingIds", "onbekend", "Niet alle lichtingen bestaan (nog)");
  }
  await db.execute(sql`delete from staflid_lichting where staflid_id = ${staflidId}::uuid`);
  await db.execute(sql`update staflid set clubrol = ${clubrol}, tc_hele_club = ${heleClub} where id = ${staflidId}::uuid`);
  for (const l of lichtingen) {
    await db.execute(sql`
      insert into staflid_lichting (club_id, staflid_id, lichting_id) values (huidige_club(), ${staflidId}::uuid, ${l}::uuid)`);
  }
  await log(db, {
    actie: "gewijzigd",
    objecttype: "staflid",
    objectId: staflidId,
    staflidId,
    wijzigingen: [
      ...(oud.clubrol !== clubrol ? [{ veld: "clubrol", oud: oud.clubrol, nieuw: clubrol }] : []),
      ...(oud.tc_hele_club !== heleClub || oud.lichtingen.join() !== lichtingen.join()
        ? [{ veld: "bereik", oud: oud.tc_hele_club ? "hele_club" : oud.lichtingen.length, nieuw: heleClub ? "hele_club" : lichtingen.length }]
        : []),
    ],
  });
  if (clubrol === "geen") await laatUitnodigingenVervallen(db, staflidId);
  return { nieuweRol: clubrol !== "geen" && clubrol !== oud.clubrol };
}

/**
 * Toegang tot de club intrekken (S19 › Meer): alle rollen tegelijk en de clubrol. Het staflid houdt zijn
 * account en historie en kan later opnieuw rollen krijgen; een nooit geactiveerd staflid gaat weg (D2).
 * Geeft aan of het staflid is verwijderd.
 */
export async function trekToegangIn(db: Database, b: Pick<Beheercontext, "staflidId">, staflidId: string): Promise<boolean> {
  if (staflidId === b.staflidId) throw new ApiFout(409, "eigen_clubrol");
  await zetClubrol(db, b, staflidId, "geen", undefined);
  const rollen = await db.execute<{ id: string }>(sql`
    select id from stafrol where staflid_id = ${staflidId}::uuid and beeindigd_op is null`);
  for (const r of rollen.rows) await trekRolIn(db, r.id);
  await laatUitnodigingenVervallen(db, staflidId);
  const a = await db.execute<{ account_id: string; status: string }>(sql`
    select s.account_id, a.status from staflid s join account a on a.id = s.account_id where s.id = ${staflidId}::uuid`);
  const acc = a.rows[0]!;
  if (acc.status === "actief") return false;
  await ruimUitgenodigdeStafledenOp(db, [{ staflidId, accountId: acc.account_id }]);
  return true;
}

// --- Mail na nieuwe rollen (D2) ------------------------------------------------------------------

export type Verstuurd = "activatie" | "melding" | "gepland" | "niets";

const mailrol = (r: NieuweRol): Mailrol => ({ rol: TEAMROL_LABEL[r.rol], bij: naamVan(r.team) });

/**
 * Kiest de mail na nieuwe rollen of een nieuwe clubrol (zie de uitleg bovenaan). Geeft wat er is
 * verstuurd; bij activatie of melding staat er een mail in de wachtrij (roep `naMail` aan).
 */
export async function meldStaflid(
  db: Database,
  p: { appUrl: string; clubId: string; staflidId: string; nieuweRollen: NieuweRol[]; nieuweClubrol: boolean; boodschap?: string | null },
): Promise<Verstuurd> {
  if (p.nieuweRollen.length === 0 && !p.nieuweClubrol) return "niets";
  const actief = await actiefSeizoen(db);
  const nuRollen = p.nieuweRollen.filter((r) => r.team.seizoen_status === "actief");
  const later = p.nieuweRollen.filter((r) => r.team.seizoen_status !== "actief");
  const s = await db.execute<{ account_status: string; zelf: boolean; clubrol: Clubrol; actieve_rollen: number }>(sql`
    select a.status as account_status, s.id = huidig_staflid() as zelf, s.clubrol,
      (select count(*)::int from stafrol r join team t on t.club_id = r.club_id and t.id = r.team_id
        join seizoen z on z.club_id = t.club_id and z.id = t.seizoen_id
        where r.staflid_id = s.id and r.beeindigd_op is null and z.status = 'actief') as actieve_rollen
    from staflid s join account a on a.id = s.account_id where s.id = ${p.staflidId}::uuid`);
  const st = s.rows[0]!;
  if (st.zelf) return "niets";

  if (st.account_status !== "actief") {
    const open = await db.execute<{ id: string; status: string; verlopen: boolean }>(sql`
      select u.id, u.status, (u.status = 'verlopen' or (u.status = 'verstuurd' and u.verloopt_op < now())) as verlopen
      from uitnodiging u where u.staflid_id = ${p.staflidId}::uuid and ${OPEN_ACTIVATIE}
      order by u.aangemaakt_op desc limit 1 for update`);
    const o = open.rows[0];
    if (o && o.status === "verstuurd" && !o.verlopen) return "niets";
    const direct = st.clubrol !== "geen" || st.actieve_rollen > 0;
    if (direct && actief) {
      await verstuurActivatie(db, {
        appUrl: p.appUrl,
        clubId: p.clubId,
        staflidId: p.staflidId,
        seizoenId: actief.id,
        uitnodigingId: o?.id ?? null,
        boodschap: p.boodschap ?? null,
      });
      return "activatie";
    }
    if (o) return o.status === "gepland" ? "gepland" : "niets";
    const seizoenId = later[0]?.team.seizoen_id;
    if (!seizoenId) return "niets";
    const g = await db.execute<{ id: string }>(sql`
      insert into uitnodiging (club_id, staflid_id, soort, email, status, seizoen_id, persoonlijke_boodschap)
      select huidige_club(), s.id, 'activatie', a.email, 'gepland', ${seizoenId}::uuid, ${p.boodschap ?? null}
      from staflid s join account a on a.id = s.account_id where s.id = ${p.staflidId}::uuid
      returning id`);
    await log(db, { actie: "aangemaakt", objecttype: "uitnodiging", objectId: g.rows[0]!.id, staflidId: p.staflidId });
    return "gepland";
  }

  let verstuurd: Verstuurd = "niets";
  const nieuw: Mailrol[] = [];
  if (p.nieuweClubrol) {
    const c = await clubrolVoorMail(db, p.staflidId);
    if (c) nieuw.push(c);
  }
  nieuw.push(...nuRollen.map(mailrol));
  if (nieuw.length && actief) {
    await verstuurMelding(db, { appUrl: p.appUrl, clubId: p.clubId, staflidId: p.staflidId, seizoenId: actief.id, nieuweRollen: nieuw });
    verstuurd = "melding";
  }
  for (const seizoenId of new Set(later.map((r) => r.team.seizoen_id))) {
    await planMelding(db, p.staflidId, seizoenId);
    if (verstuurd === "niets") verstuurd = "gepland";
  }
  return verstuurd;
}

// --- Uitnodigen (S20) ----------------------------------------------------------------------------

export type Uitnodiging = {
  email: string;
  voornaam: string;
  achternaam: string;
  telefoon?: string | null;
  rollen: { teamId: string; rol: Teamrol }[];
  clubrol: Clubrol;
  bereik?: Bereik | undefined;
  boodschap?: string | null;
};

/** Uitnodigen geeft alleen een hogere clubrol; omlaag of een ander bereik gaat via S19. */
const RANG: Record<Clubrol, number> = { geen: 0, technisch_coordinator: 1, clubbeheerder: 2 };

/** S20: wat er gebeurt bij dit e-mailadres, zonder iets vast te leggen. */
export async function situatieVoor(db: Database, email: string): Promise<{ situatie: UitnodigingSituatie; staflidId: string | null }> {
  const s = await db.execute<{ id: string; open: boolean }>(sql`
    select s.id, exists (select 1 from uitnodiging u where u.staflid_id = s.id and ${OPEN_ACTIVATIE}) as open
    from staflid s join account a on a.id = s.account_id
    where lower(a.email) = lower(trim(${email})) and s.status = 'actief'`);
  const st = s.rows[0];
  if (st) return { situatie: st.open ? "openstaande_uitnodiging" : "bestaand_staflid", staflidId: st.id };
  const a = await db.execute<{ status: string | null }>(sql`select account_status_bij_email(${email}) as status`);
  return { situatie: a.rows[0]?.status === "actief" ? "bestaand_account" : "nieuw_account", staflidId: null };
}

/**
 * Nodigt één persoon uit (S20) of geeft een bestaand staflid de gekozen rollen (D2): account, staflid en
 * rollen worden direct vastgelegd; daarna volgt de mail. Een bestaande clubrol gaat nooit omlaag; een
 * bestaand account houdt zijn naam en telefoon.
 */
export async function nodigUit(
  db: Database,
  p: { appUrl: string; b: Pick<Beheercontext, "clubId" | "staflidId">; invoer: Uitnodiging; teams?: Map<string, Teaminfo> },
): Promise<{ situatie: UitnodigingSituatie; verstuurd: Verstuurd; staflidId: string }> {
  const i = p.invoer;
  const teams = p.teams ?? (await teamsVoorRollen(db, i.rollen.map((r) => r.teamId), (n) => `rollen.${n}.teamId`));
  const { situatie } = await situatieVoor(db, i.email);
  const a = await db.execute<{ account_id: string; bestond: boolean }>(sql`
    select account_id, bestond from account_voor_uitnodiging(${i.email}, ${i.voornaam}, ${i.achternaam})`);
  const { account_id: accountId, bestond } = a.rows[0]!;
  const bestaand = await db.execute<{ id: string }>(sql`
    select id from staflid where account_id = ${accountId}::uuid for update`);
  let staflidId = bestaand.rows[0]?.id;
  if (!staflidId) {
    const n = await db.execute<{ id: string }>(sql`
      insert into staflid (club_id, account_id) values (huidige_club(), ${accountId}::uuid) returning id`);
    staflidId = n.rows[0]!.id;
    await log(db, { actie: "aangemaakt", objecttype: "staflid", objectId: staflidId, staflidId });
  }
  if (!bestond && i.telefoon) {
    await db.execute(sql`update account set telefoon = ${i.telefoon} where id = ${accountId}::uuid`);
  }
  let nieuweClubrol = false;
  const huidig = await db.execute<{ clubrol: Clubrol }>(sql`select clubrol from staflid where id = ${staflidId}::uuid`);
  if (RANG[i.clubrol] > RANG[huidig.rows[0]!.clubrol]) {
    nieuweClubrol = (await zetClubrol(db, p.b, staflidId, i.clubrol, i.bereik)).nieuweRol;
  }
  const nieuweRollen = await geefRollen(db, staflidId, i.rollen, teams);
  const verstuurd = await meldStaflid(db, {
    appUrl: p.appUrl,
    clubId: p.b.clubId,
    staflidId,
    nieuweRollen,
    nieuweClubrol,
    boodschap: i.boodschap ?? null,
  });
  return { situatie, verstuurd, staflidId };
}

/** De rollen van een uitnodiging als regels voor het voorbeeld van E01 (S20). */
export async function mailrollenVoor(db: Database, i: Pick<Uitnodiging, "rollen" | "clubrol" | "bereik">): Promise<Mailrol[]> {
  const teams = await teamsVoorRollen(db, i.rollen.map((r) => r.teamId), (n) => `rollen.${n}.teamId`);
  const rollen: Mailrol[] = [];
  if (i.clubrol === "technisch_coordinator") {
    const l = i.bereik?.heleClub
      ? "Hele club"
      : (
          await db.execute<{ naam: string }>(sql`
            select naam from lichting where id = any(${lijstParam(i.bereik?.lichtingIds ?? [], "uuid")}) order by naam`)
        ).rows
          .map((x) => x.naam)
          .join(", ");
    rollen.push({ rol: CLUBROL_LABEL.technisch_coordinator, bij: l || null });
  } else if (i.clubrol === "clubbeheerder") rollen.push({ rol: CLUBROL_LABEL.clubbeheerder });
  for (const r of i.rollen) rollen.push({ rol: TEAMROL_LABEL[r.rol], bij: naamVan(teams.get(r.teamId)!) });
  return rollen;
}
