/**
 * Teams lezen (S11, S12): de rij per team met aantallen en signalen, en het volledige teamdetail.
 * Gedeeld door de routes voor teams en voor de selectie.
 */
import {
  categorienaam,
  spelvormcategorieVan,
  type DEELVELD,
  type LIDMAATSCHAP_TYPE,
  type ONBESCHIKBAARHEID,
  type POSITIE,
  type STAF_IN_TEAM_STATUS,
  type TeamDetail,
  type Teamcategorie,
  type Teamrol,
  type Teamsignaal,
  type VOORKEURSVOET,
} from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import type { Database } from "../../db/verbinding.js";
import { teamBinnenBereik, type Beheercontext } from "../beheer.js";
import { ApiFout, nietGevonden } from "../fout.js";
import { kiesSeizoen, seizoenKort, vereisOpenSeizoen, type Seizoen } from "../seizoen.js";
import { lijstParam } from "../sqlhulp.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "../teamnaam.js";
import { versieVan } from "../versie.js";
import { waardenKolommen, type Spelvormwaarden } from "./spelvormen.js";

export type Teamrij = Teamnaamrij &
  Spelvormwaarden & {
    id: string;
    seizoen_id: string;
    veteranencategorie_id: string | null;
    spelvorm_afwijkend: boolean;
    niveau: string | null;
    status: "actief" | "gearchiveerd";
    versie: string;
    aantal_vast: number;
    aantal_invallers: number;
    overige_staf: number;
    trainingdagen: number[];
  };

const GROEPVOLGORDE = sql`array_position(array['JO', 'MO', 'heren', 'vrouwen', 'G', 'veteranen']::text[], t.categorie)`;

/** Teams binnen het bereik, gesorteerd zoals S11: per groep, numeriek op leeftijdsklasse en volgnummer. */
export async function leesTeams(db: Database, b: Pick<Beheercontext, "heleClub">, filter: SQL, voorWijzigen = false): Promise<Teamrij[]> {
  const r = await db.execute<Teamrij>(sql`
    select t.id, t.seizoen_id, ${teamnaamKolommen}, t.veteranencategorie_id, ${waardenKolommen("t")},
      t.spelvorm_afwijkend, t.niveau, t.status, ${versieVan(sql`t.gewijzigd_op`)} as versie,
      (select count(*)::int from teamlidmaatschap tl where tl.team_id = t.id and tl.beeindigd_op is null and tl.type = 'vast') as aantal_vast,
      (select count(*)::int from teamlidmaatschap tl where tl.team_id = t.id and tl.beeindigd_op is null and tl.type = 'invaller') as aantal_invallers,
      (select count(distinct r.staflid_id)::int from stafrol r where r.team_id = t.id and r.beeindigd_op is null
        and not exists (select 1 from stafrol c where c.team_id = t.id and c.staflid_id = r.staflid_id
          and c.rol = 'coach' and c.beeindigd_op is null)) as overige_staf,
      coalesce((select array_agg(distinct vt.dag::int order by vt.dag::int) from vaste_training vt where vt.team_id = t.id),
        '{}'::int[]) as trainingdagen
    from team t
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where ${filter} and ${teamBinnenBereik(b)}
    order by ${GROEPVOLGORDE}, v.naam, t.leeftijdsklasse, t.volgnummer
    ${voorWijzigen ? sql`for update of t` : sql``}`);
  return r.rows;
}

/** Eén team binnen het bereik; buiten het bereik of onbekend: 404 (B2). */
export async function leesTeam(db: Database, b: Pick<Beheercontext, "heleClub">, id: string, voorWijzigen = false): Promise<Teamrij> {
  const [t] = await leesTeams(db, b, sql`t.id = ${id}::uuid`, voorWijzigen);
  if (!t) throw nietGevonden();
  return t;
}

/** Een team dat wordt gewijzigd: het seizoen is open en het team niet gearchiveerd. */
export async function teamVoorWijzigen(db: Database, b: Pick<Beheercontext, "heleClub">, id: string) {
  const team = await leesTeam(db, b, id, true);
  const seizoen = await kiesSeizoen(db, team.seizoen_id);
  vereisOpenSeizoen(seizoen);
  if (team.status === "gearchiveerd") throw new ApiFout(409, "team_gearchiveerd");
  return { team, seizoen };
}

type Coachrij = { team_id: string; staflidId: string; voornaam: string | null; achternaam: string | null };

async function coachesVan(db: Database, teamIds: string[]): Promise<Coachrij[]> {
  if (teamIds.length === 0) return [];
  const r = await db.execute<Coachrij>(sql`
    select r.team_id, s.id as "staflidId", a.voornaam, a.achternaam
    from stafrol r
    join staflid s on s.club_id = r.club_id and s.id = r.staflid_id
    left join account a on a.id = s.account_id
    where r.team_id = any(${lijstParam(teamIds, "uuid")}) and r.rol = 'coach' and r.beeindigd_op is null
    order by a.achternaam, a.voornaam`);
  return r.rows;
}

export function groepVan(t: Pick<Teamrij, "categorie" | "veteranencategorie_naam">): string {
  if (t.categorie === "JO" || t.categorie === "MO") return t.categorie;
  return categorienaam({ categorie: t.categorie, veteranencategorieNaam: t.veteranencategorie_naam });
}

function signalenVan(t: Teamrij, coaches: number): Teamsignaal[] {
  if (t.status !== "actief") return [];
  const s: Teamsignaal[] = [];
  if (coaches === 0) s.push("geen_coach");
  if (t.aantal_vast + t.aantal_invallers === 0) s.push("geen_spelers");
  else if (t.aantal_vast < t.spelvorm) s.push("te_weinig_spelers");
  return s;
}

/** De rijen van S11, met coaches en signalen. */
export async function overzichtVan(db: Database, teams: Teamrij[]) {
  const coaches = await coachesVan(db, teams.map((t) => t.id));
  return teams.map((t) => {
    const eigen = coaches.filter((c) => c.team_id === t.id).map(({ team_id: _, ...c }) => c);
    return {
      id: t.id,
      naam: naamVan(t),
      categorie: t.categorie,
      leeftijdsklasse: t.leeftijdsklasse,
      veteranencategorieId: t.veteranencategorie_id,
      volgnummer: t.volgnummer,
      groep: groepVan(t),
      spelvorm: t.spelvorm,
      periodes: t.periodes,
      minutenPerPeriode: t.minutenPerPeriode,
      timeOut: t.timeOut,
      wisselregel: t.wisselregel,
      maxWissels: t.maxWissels,
      veldafmeting: t.veldafmeting,
      spelvormAfwijkend: t.spelvorm_afwijkend,
      niveau: t.niveau,
      status: t.status,
      aantalVast: t.aantal_vast,
      aantalInvallers: t.aantal_invallers,
      coaches: eigen,
      overigeStaf: t.overige_staf,
      trainingdagen: t.trainingdagen,
      signalen: signalenVan(t, eigen.length),
      versie: t.versie,
    };
  });
}

/** De waarden uit Club › Spelvormen voor een categorie in een seizoen (4.10); leeg als er geen regel is. */
export async function clubwaardenVoor(
  db: Database,
  seizoenId: string,
  c: { categorie: Teamcategorie; leeftijdsklasse: number | null; veteranencategorieId: string | null },
): Promise<Spelvormwaarden | null> {
  const cat = spelvormcategorieVan(c.categorie, c.leeftijdsklasse);
  const voorwaarde = cat ? sql`sv.categorie = ${cat}` : sql`sv.veteranencategorie_id = ${c.veteranencategorieId}::uuid`;
  const r = await db.execute<Spelvormwaarden>(sql`
    select ${waardenKolommen("sv")} from spelvorm sv where sv.seizoen_id = ${seizoenId}::uuid and ${voorwaarde}`);
  return r.rows[0] ?? null;
}

type Selectierij = {
  spelerId: string;
  voornaam: string | null;
  tussenvoegsel: string | null;
  achternaam: string | null;
  geboortejaar: number;
  voorkeursposities: (typeof POSITIE)[number][];
  voorkeursvoet: (typeof VOORKEURSVOET)[number] | null;
  type: (typeof LIDMAATSCHAP_TYPE)[number];
  rugnummer: number | null;
  versie: string;
  ob_soort: (typeof ONBESCHIKBAARHEID)[number] | null;
  ob_van: string | null;
  ob_tot: string | null;
  vast_id: string | null;
  vast_categorie: Teamcategorie | null;
  vast_leeftijdsklasse: number | null;
  vast_volgnummer: number | null;
  vast_veteranencategorie_naam: string | null;
};

async function selectieVan(db: Database, team: Teamrij) {
  const r = await db.execute<Selectierij>(sql`
    select tl.speler_id as "spelerId", sp.voornaam, sp.tussenvoegsel, sp.achternaam, sp.geboortejaar,
      sp.voorkeursposities, sp.voorkeursvoet, tl.type, tl.rugnummer, ${versieVan(sql`tl.gewijzigd_op`)} as versie,
      ob.soort as ob_soort, ob.van::text as ob_van, ob.tot::text as ob_tot,
      vt.id as vast_id, vt.categorie as vast_categorie, vt.leeftijdsklasse as vast_leeftijdsklasse,
      vt.volgnummer as vast_volgnummer, vt.veteranencategorie_naam as vast_veteranencategorie_naam
    from teamlidmaatschap tl
    join speler sp on sp.club_id = tl.club_id and sp.id = tl.speler_id
    left join lateral (
      select b.soort, b.van, b.tot from beschikbaarheid b
      where b.speler_id = sp.id and b.van <= current_date and (b.tot is null or b.tot >= current_date)
      order by b.van desc limit 1) ob on true
    left join lateral (
      select t2.id, t2.categorie, t2.leeftijdsklasse, t2.volgnummer, v2.naam as veteranencategorie_naam
      from teamlidmaatschap tl2
      join team t2 on t2.club_id = tl2.club_id and t2.id = tl2.team_id
      left join veteranencategorie v2 on v2.club_id = t2.club_id and v2.id = t2.veteranencategorie_id
      where tl.type = 'invaller' and tl2.speler_id = tl.speler_id and tl2.seizoen_id = tl.seizoen_id
        and tl2.type = 'vast' and tl2.beeindigd_op is null) vt on true
    where tl.team_id = ${team.id}::uuid and tl.beeindigd_op is null
    order by tl.rugnummer nulls last, sp.achternaam, sp.voornaam`);
  const spelers = r.rows.map((x) => ({
    spelerId: x.spelerId,
    voornaam: x.voornaam,
    tussenvoegsel: x.tussenvoegsel,
    achternaam: x.achternaam,
    geboortejaar: x.geboortejaar,
    voorkeursposities: x.voorkeursposities,
    voorkeursvoet: x.voorkeursvoet,
    type: x.type,
    rugnummer: x.rugnummer,
    onbeschikbaar: x.ob_soort ? { soort: x.ob_soort, van: x.ob_van!, tot: x.ob_tot } : null,
    vastTeam: x.vast_id
      ? {
          id: x.vast_id,
          naam: naamVan({
            categorie: x.vast_categorie!,
            leeftijdsklasse: x.vast_leeftijdsklasse,
            volgnummer: x.vast_volgnummer!,
            veteranencategorie_naam: x.vast_veteranencategorie_naam,
          }),
        }
      : null,
    versie: x.versie,
  }));
  return { vast: spelers.filter((s) => s.type === "vast"), invallers: spelers.filter((s) => s.type === "invaller") };
}

type Stafrij = {
  stafrolId: string;
  staflidId: string;
  rol: Teamrol;
  voornaam: string | null;
  achternaam: string | null;
  email: string | null;
  telefoon: string | null;
  profielfoto: boolean;
  account_status: "niet_geactiveerd" | "actief" | null;
  uitnodiging_status: (typeof STAF_IN_TEAM_STATUS)[number] | null;
};

async function stafVan(db: Database, teamId: string) {
  const r = await db.execute<Stafrij>(sql`
    select r.id as "stafrolId", s.id as "staflidId", r.rol, a.voornaam, a.achternaam, a.email, a.telefoon,
      (a.profielfoto is not null) as profielfoto, a.status as account_status,
      (select u.status from uitnodiging u where u.staflid_id = s.id order by u.aangemaakt_op desc limit 1) as uitnodiging_status
    from stafrol r
    join staflid s on s.club_id = r.club_id and s.id = r.staflid_id
    left join account a on a.id = s.account_id
    where r.team_id = ${teamId}::uuid and r.beeindigd_op is null
    order by array_position(array['coach', 'trainer', 'assistent', 'teammanager']::text[], r.rol), a.achternaam, a.voornaam`);
  return r.rows.map(({ account_status, uitnodiging_status, ...x }) => ({
    ...x,
    profielfoto: Boolean(x.profielfoto),
    accountStatus: account_status,
    status: account_status === "actief" ? ("actief" as const) : (uitnodiging_status ?? ("geen_uitnodiging" as const)),
  }));
}

type Trainingrij = {
  id: string;
  dag: number;
  begintijd: string;
  eindtijd: string;
  veldId: string | null;
  veldnaam: string | null;
  deelveld: (typeof DEELVELD)[number] | null;
  conflicten: (Teamnaamrij & { id: string })[];
};

/** S12: vaste trainingen met de teams die op hetzelfde moment hetzelfde veld of deelveld gebruiken (zoals S08). */
async function trainingenVan(db: Database, team: Teamrij) {
  const r = await db.execute<Trainingrij>(sql`
    select vt.id, vt.dag, to_char(vt.begintijd, 'HH24:MI') as begintijd, to_char(vt.eindtijd, 'HH24:MI') as eindtijd,
      vt.veld_id as "veldId", ve.naam as veldnaam, vt.deelveld,
      coalesce((
        select json_agg(distinct jsonb_build_object('id', t2.id, 'categorie', t2.categorie, 'leeftijdsklasse', t2.leeftijdsklasse,
          'volgnummer', t2.volgnummer, 'veteranencategorie_naam', v2.naam))
        from vaste_training o
        join team t2 on t2.club_id = o.club_id and t2.id = o.team_id
        left join veteranencategorie v2 on v2.club_id = t2.club_id and v2.id = t2.veteranencategorie_id
        where o.team_id <> vt.team_id and t2.seizoen_id = ${team.seizoen_id}::uuid and t2.status = 'actief'
          and o.veld_id = vt.veld_id and o.dag = vt.dag and o.begintijd < vt.eindtijd and vt.begintijd < o.eindtijd
          and (o.deelveld is null or vt.deelveld is null or o.deelveld = vt.deelveld)), '[]'::json) as conflicten
    from vaste_training vt
    left join veld ve on ve.club_id = vt.club_id and ve.id = vt.veld_id
    where vt.team_id = ${team.id}::uuid
    order by vt.dag, vt.begintijd`);
  return r.rows.map((x) => ({
    ...x,
    conflicten: x.conflicten.map((c) => ({ id: c.id, naam: naamVan(c) })).sort((a, b) => a.naam.localeCompare(b.naam)),
  }));
}

/** Het volledige teamdetail (S12). */
export async function detailVan(db: Database, team: Teamrij, seizoen?: Seizoen): Promise<TeamDetail> {
  const s = seizoen ?? (await kiesSeizoen(db, team.seizoen_id));
  const [overzicht] = await overzichtVan(db, [team]);
  const staf = await stafVan(db, team.id);
  return {
    ...overzicht!,
    seizoen: seizoenKort(s),
    clubwaarden: await clubwaardenVoor(db, team.seizoen_id, {
      categorie: team.categorie,
      leeftijdsklasse: team.leeftijdsklasse,
      veteranencategorieId: team.veteranencategorie_id,
    }),
    aantalStaf: new Set(staf.map((x) => x.staflidId)).size,
    selectie: await selectieVan(db, team),
    staf,
    trainingen: await trainingenVan(db, team),
  };
}

/** Het teamdetail opnieuw lezen na een wijziging. */
export async function actueelDetail(db: Database, b: Pick<Beheercontext, "heleClub">, id: string, seizoen?: Seizoen) {
  return detailVan(db, await leesTeam(db, b, id), seizoen);
}
