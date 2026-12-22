/**
 * Gegevens van het eigen account voor de inlogmodule: contexten (S05), de plicht tot
 * tweestapsverificatie (besluit A5) en logboekregels over inloggen (S22, D6).
 * Alle functies draaien binnen alsAuth met het account in de context.
 */
import { CLUBROL_LABEL, TEAMROL_LABEL, tcBereik, teamnaam, type Clubrol, type Teamcategorie, type Teamrol } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { logboek } from "../db/schema/index.js";
import type { Database } from "../db/verbinding.js";
import type { Afzenderclub } from "../mail/opmaak.js";
import type { Mailrol } from "../mail/sjablonen.js";

export type Accountrij = {
  id: string;
  email: string;
  voornaam: string;
  achternaam: string;
  status: "niet_geactiveerd" | "actief";
  wachtwoord_hash: string | null;
  tweestap_geheim: string | null;
  tweestap_nieuw_geheim: string | null;
  tweestap_laatste_tijdvak: number | null;
  is_platformbeheerder: boolean;
  laatste_staflid_id: string | null;
  laatste_keuze_platform: boolean;
};

const ACCOUNTKOLOMMEN = sql`id, email, voornaam, achternaam, status, wachtwoord_hash, tweestap_geheim,
  tweestap_nieuw_geheim, tweestap_laatste_tijdvak, is_platformbeheerder, laatste_staflid_id, laatste_keuze_platform`;

export async function accountBijEmail(db: Database, email: string): Promise<Accountrij | null> {
  const r = await db.execute<Accountrij>(
    sql`select ${ACCOUNTKOLOMMEN} from account where lower(email) = lower(${email.trim()})`,
  );
  return r.rows[0] ?? null;
}

export async function accountBijId(db: Database, id: string): Promise<Accountrij | null> {
  const r = await db.execute<Accountrij>(sql`select ${ACCOUNTKOLOMMEN} from account where id = ${id}`);
  return r.rows[0] ?? null;
}

export type Teamrolcontext = { teamId: string; team: string; rol: Teamrol; label: string };

export type Clubcontext = {
  staflidId: string;
  club: {
    id: string;
    naam: string;
    korteNaam: string | null;
    logo: string | null;
    kleur1: string | null;
    kleur2: string | null;
    kleur3: string | null;
  };
  clubrol: Clubrol;
  /** Alleen bij technisch coördinator: bereik hele club of de gekoppelde lichtingen. */
  tcHeleClub: boolean;
  /** Namen van de gekoppelde lichtingen; leeg bij de hele club en bij elke andere rol. */
  tcLichtingen: string[];
  teamrollen: Teamrolcontext[];
  tweestapVerplichtStaf: boolean;
};

/**
 * S05: per club waar het account een actief staflid heeft (niet gearchiveerd) de clubrol en de
 * lopende teamrollen in het actieve seizoen (D2: rollen in een seizoen in voorbereiding tellen nog niet).
 */
export async function contexten(db: Database): Promise<Clubcontext[]> {
  const stafleden = await db.execute<{
    staflid_id: string;
    clubrol: Clubrol;
    tc_hele_club: boolean;
    tc_lichtingen: string[];
    club_id: string;
    naam: string;
    korte_naam: string | null;
    logo: string | null;
    kleur_1: string | null;
    kleur_2: string | null;
    kleur_3: string | null;
    tweestap_verplicht_staf: boolean;
  }>(sql`
    select s.id as staflid_id, s.clubrol, s.tc_hele_club,
           coalesce((select array_agg(l.naam::text order by l.naam)
             from staflid_lichting sl join lichting l on l.club_id = sl.club_id and l.id = sl.lichting_id
             where sl.staflid_id = s.id and s.clubrol = 'technisch_coordinator' and not s.tc_hele_club), '{}') as tc_lichtingen,
           c.id as club_id, c.naam, c.korte_naam, c.logo,
           c.kleur_1, c.kleur_2, c.kleur_3, c.tweestap_verplicht_staf
    from staflid s join club c on c.id = s.club_id
    where s.account_id = huidig_account() and s.status = 'actief' and c.status = 'actief'
    order by c.naam`);

  const rollen = await db.execute<{
    staflid_id: string;
    team_id: string;
    rol: Teamrol;
    categorie: Teamcategorie;
    leeftijdsklasse: number | null;
    volgnummer: number;
    veteranencategorie: string | null;
  }>(sql`
    select r.staflid_id, t.id as team_id, r.rol, t.categorie, t.leeftijdsklasse, t.volgnummer,
           v.naam as veteranencategorie
    from stafrol r
    join team t on t.club_id = r.club_id and t.id = r.team_id
    join seizoen z on z.club_id = t.club_id and z.id = t.seizoen_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where r.beeindigd_op is null and t.status = 'actief' and z.status = 'actief'
      and r.staflid_id in (select s.id from staflid s where s.account_id = huidig_account())
    order by t.categorie, t.leeftijdsklasse, t.volgnummer, r.rol`);

  return stafleden.rows.map((s) => ({
    staflidId: s.staflid_id,
    club: {
      id: s.club_id,
      naam: s.naam,
      korteNaam: s.korte_naam,
      logo: s.logo,
      kleur1: s.kleur_1,
      kleur2: s.kleur_2,
      kleur3: s.kleur_3,
    },
    clubrol: s.clubrol,
    tcHeleClub: s.tc_hele_club,
    tcLichtingen: s.tc_lichtingen,
    tweestapVerplichtStaf: s.tweestap_verplicht_staf,
    teamrollen: rollen.rows
      .filter((r) => r.staflid_id === s.staflid_id)
      .map((r) => {
        const team = teamnaam({
          categorie: r.categorie,
          leeftijdsklasse: r.leeftijdsklasse,
          volgnummer: r.volgnummer,
          veteranencategorieNaam: r.veteranencategorie,
        });
        return { teamId: r.team_id, team, rol: r.rol, label: `${TEAMROL_LABEL[r.rol]} ${team}` };
      }),
  }));
}

/**
 * Besluit A5: tweestapsverificatie is verplicht als het account platformbeheerder is, ergens
 * clubbeheerder is, of hoort bij een club die het voor alle staf verplicht stelt.
 */
export async function tweestapVerplicht(db: Database, account: Pick<Accountrij, "is_platformbeheerder">): Promise<boolean> {
  if (account.is_platformbeheerder) return true;
  const r = await db.execute<{ verplicht: boolean }>(sql`
    select exists (
      select 1 from staflid s join club c on c.id = s.club_id
      where s.account_id = huidig_account() and s.status = 'actief'
        and (s.clubrol = 'clubbeheerder' or c.tweestap_verplicht_staf)
    ) as verplicht`);
  return r.rows[0]?.verplicht ?? false;
}

/** De club voor de huisstijl van E03–E05: de laatst gekozen club, anders de eerste; anders geen. */
export async function afzenderclubVoorAccount(db: Database, account: Pick<Accountrij, "laatste_staflid_id">): Promise<Afzenderclub | null> {
  const r = await db.execute<{ naam: string; korte_naam: string | null; logo: string | null; kleur_1: string | null; kleur_2: string | null; kleur_3: string | null }>(sql`
    select c.naam, c.korte_naam, c.logo, c.kleur_1, c.kleur_2, c.kleur_3
    from staflid s join club c on c.id = s.club_id
    where s.account_id = huidig_account() and s.status = 'actief' and c.status = 'actief'
    order by (s.id = ${account.laatste_staflid_id}) desc nulls last, c.naam
    limit 1`);
  const c = r.rows[0];
  return c ? { naam: c.naam, korteNaam: c.korte_naam, kleur1: c.kleur_1, kleur2: c.kleur_2, kleur3: c.kleur_3, logo: c.logo } : null;
}

/** Rollen als regels voor een mail (E01, E02) of een welkomsttekst (S02). */
export function mailrollen(ctx: Clubcontext): Mailrol[] {
  const rollen: Mailrol[] = [];
  if (ctx.clubrol !== "geen") {
    rollen.push({
      rol: CLUBROL_LABEL[ctx.clubrol],
      bij: tcBereik(ctx),
    });
  }
  for (const r of ctx.teamrollen) rollen.push({ rol: TEAMROL_LABEL[r.rol], bij: r.team });
  return rollen;
}

/**
 * S22 en D6: inloggen en mislukte inlogpogingen van clubbeheerders komen in het logboek van elke
 * club waar het account clubbeheerder is.
 */
export async function logInloggenClubbeheerder(db: Database, gelukt: boolean): Promise<void> {
  const r = await db.execute<{ club_id: string; staflid_id: string }>(sql`
    select s.club_id, s.id as staflid_id from staflid s
    where s.account_id = huidig_account() and s.status = 'actief' and s.clubrol = 'clubbeheerder'`);
  for (const s of r.rows) {
    await db.insert(logboek).values({
      clubId: s.club_id,
      actorStaflidId: s.staflid_id,
      kanaal: "beheermodule",
      actie: gelukt ? "ingelogd" : "inloggen_mislukt",
      objecttype: "staflid",
      objectId: s.staflid_id,
      staflidId: s.staflid_id,
    });
  }
}
