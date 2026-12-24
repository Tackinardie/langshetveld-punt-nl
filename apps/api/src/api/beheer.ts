/**
 * Rechtencontrole voor de routes van een club (API-01, API-08, besluit B2).
 *
 * Elke route onder /v1/clubs/{clubId} noemt in config.actie haar actie uit de rechtenmatrix
 * (packages/shared/src/rechten.ts). Vóór de handler controleert deze module:
 * 1. dat het staflid een clubrol heeft (anders geen_toegang_beheer, BEH-ID-12);
 * 2. dat de functie in de versie van de club zit (anders functie_niet_in_versie, API-08);
 * 3. dat de rol het recht heeft (anders geen_recht).
 * Het bereik van een technisch coördinator (binnen bereik) filtert de route zelf, met teamBinnenBereik.
 * Een route zonder actie geeft altijd een fout; de rechtentest bewaakt dat.
 */
import {
  beschikbareFuncties,
  LEEFTIJDSKLASSE_MAX,
  rechtMetVersie,
  RECHTEN,
  TEAMRECHTEN,
  teamregel,
  teamrolMag,
  type Actie,
  type Teamactie,
  type Teamrol,
  type Beheerrol,
  type Recht,
  type Versie,
} from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { alsClub, type Database } from "../db/verbinding.js";
import { ApiFout } from "./fout.js";
import { lijstParam } from "./sqlhulp.js";

/**
 * Actie van een route: een actie uit de matrix, "context" voor de clubcontext (iedereen in de club),
 * of "team" voor een route van een team (W2): dan noemt teamactie het recht uit TEAMRECHTEN en
 * controleert de route het team zelf met teamToegang.
 */
export type Routeactie = Actie | "context" | "team";

declare module "fastify" {
  interface FastifyContextConfig {
    actie?: Routeactie;
    teamactie?: Teamactie;
  }
  interface FastifyRequest {
    /** Gezet voor elke route onder /v1/clubs/:clubId met een actie uit de matrix. */
    beheer?: Beheercontext;
    /** Gezet voor elke route met actie "team". */
    teamverzoek?: Teamverzoek;
  }
}

export type Teamverzoek = {
  actie: Teamactie;
  clubrol: string;
  /** Voor een technisch coördinator: bereik is de hele club. */
  heleClub: boolean;
  functies: Set<string>;
};

export type Beheercontext = {
  clubId: string;
  staflidId: string;
  accountId: string;
  rol: Beheerrol;
  /** Het recht op de actie van deze route: ja of binnen bereik. */
  recht: Exclude<Recht, "nee">;
  /** Het bereik van het staflid is de hele club: clubbeheerder, of technisch coördinator met hele club. */
  heleClub: boolean;
  functies: Set<string>;
};

export async function laadFuncties(db: Database): Promise<Set<string>> {
  const r = await db.execute<{ versie: Versie; status: string }>(sql`
    select versie, status from abonnement where club_id = huidige_club()`);
  const abonnement = r.rows[0] ?? { versie: "topklasse" as Versie, status: "pilot" };
  const catalogus = await db.execute<{ code: string; aftrap: boolean; selectie: boolean; topklasse: boolean }>(
    sql`select code, aftrap, selectie, topklasse from functie`,
  );
  const uitz = await db.execute<{ functie_code: string; stand: "aan" | "uit" }>(
    sql`select functie_code, stand from abonnement_uitzondering where club_id = huidige_club()`,
  );
  return beschikbareFuncties(
    abonnement,
    catalogus.rows,
    uitz.rows.map((u) => ({ functieCode: u.functie_code, stand: u.stand })),
  );
}

/** Controleert de actie van de route; zet req.beheer of stuurt de fout. */
export async function controleerBeheer(pool: pg.Pool, req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const actie = req.routeOptions.config.actie;
  if (!actie) throw new Error(`Route ${req.routeOptions.url} heeft geen actie uit de rechtenmatrix`);
  if (actie === "context") return;
  if (actie === "team") {
    const teamactie = req.routeOptions.config.teamactie;
    if (!teamactie || !(teamactie in TEAMRECHTEN)) throw new Error(`Route ${req.routeOptions.url} heeft geen teamactie`);
    const club = req.club!;
    const { functies, heleClub } = await alsClub(pool, club, async (db) => {
      const functies = await laadFuncties(db);
      const s = await db.execute<{ tc_hele_club: boolean }>(
        sql`select tc_hele_club from staflid where id = huidig_staflid()`,
      );
      return { functies, heleClub: club.clubrol === "clubbeheerder" || s.rows[0]?.tc_hele_club === true };
    });
    const f = teamregel(teamactie).functie;
    if (f && !functies.has(f)) throw new ApiFout(403, "functie_niet_in_versie");
    req.teamverzoek = { actie: teamactie, clubrol: club.clubrol, heleClub, functies };
    return;
  }
  if (!(actie in RECHTEN)) throw new Error(`Onbekende actie ${actie}`);
  const club = req.club!;
  if (club.clubrol !== "clubbeheerder" && club.clubrol !== "technisch_coordinator") {
    throw new ApiFout(403, "geen_toegang_beheer");
  }
  const rol = club.clubrol as Beheerrol;
  const { functies, heleClub } = await alsClub(pool, club, async (db) => {
    const functies = await laadFuncties(db);
    const s = await db.execute<{ tc_hele_club: boolean }>(
      sql`select tc_hele_club from staflid where id = huidig_staflid()`,
    );
    return { functies, heleClub: rol === "clubbeheerder" || s.rows[0]?.tc_hele_club === true };
  });
  const r = rechtMetVersie(actie, rol, functies);
  if (r === "niet_in_versie") throw new ApiFout(403, "functie_niet_in_versie");
  if (r === "nee") throw new ApiFout(403, "geen_recht");
  req.beheer = { ...club, rol, recht: r, heleClub, functies };
  void reply;
}

/** Werk in de database binnen de club van het verzoek (D10e), in één transactie. */
export function inClub<T>(pool: pg.Pool, req: FastifyRequest, werk: (db: Database) => Promise<T>): Promise<T> {
  const c = req.club!;
  return alsClub(pool, { clubId: c.clubId, accountId: c.accountId, staflidId: c.staflidId }, werk);
}

/**
 * Besluit B2b: het bereik van een technisch coördinator. Geeft een voorwaarde op een team (alias)
 * die waar is als de categorie van het team in een actieve lichting van het staflid valt.
 * Voor de clubbeheerder en een coördinator met de hele club is de voorwaarde altijd waar.
 */
export function teamBinnenBereik(b: Pick<Beheercontext, "heleClub">, alias = "t"): SQL {
  if (b.heleClub) return sql`true`;
  const t = sql.raw(alias);
  return sql`exists (
    select 1 from staflid_lichting sl
    join lichting l on l.club_id = sl.club_id and l.id = sl.lichting_id and l.status = 'actief'
    join lichting_categorie lc on lc.club_id = l.club_id and lc.lichting_id = l.id
    where sl.staflid_id = huidig_staflid()
      and lc.categorie = ${t}.categorie
      and lc.leeftijdsklasse is not distinct from ${t}.leeftijdsklasse
      and lc.veteranencategorie_id is not distinct from ${t}.veteranencategorie_id)`;
}

/**
 * Besluit B8: het bereik van een technisch coördinator voor spelers (alias) in een seizoen. Een speler
 * valt binnen het bereik als hij in dat seizoen in een team binnen het bereik zit (vast of invaller), of
 * als hij geen vaste selectie heeft en zijn leeftijdsklasse in een lichting van de coördinator valt:
 * JO of MO met die leeftijdsklasse; voor volwassenen Heren of Vrouwen volgens het geslacht (bij anders
 * of onbekend beide).
 */
export function spelerBinnenBereik(
  b: Pick<Beheercontext, "heleClub">,
  seizoen: { id: string; naam: string },
  alias = "sp",
): SQL {
  if (b.heleClub) return sql`true`;
  const p = sql.raw(alias);
  const lk = sql`(${Number(seizoen.naam.slice(5, 9))}::int - ${p}.geboortejaar)`;
  return sql`(
    exists (
      select 1 from teamlidmaatschap btl
      join team t on t.club_id = btl.club_id and t.id = btl.team_id
      where btl.speler_id = ${p}.id and btl.seizoen_id = ${seizoen.id}::uuid and btl.beeindigd_op is null
        and ${teamBinnenBereik(b, "t")})
    or (
      not exists (
        select 1 from teamlidmaatschap btl
        where btl.speler_id = ${p}.id and btl.seizoen_id = ${seizoen.id}::uuid and btl.type = 'vast' and btl.beeindigd_op is null)
      and exists (
        select 1 from staflid_lichting sl
        join lichting l on l.club_id = sl.club_id and l.id = sl.lichting_id and l.status = 'actief'
        join lichting_categorie lc on lc.club_id = l.club_id and lc.lichting_id = l.id
        where sl.staflid_id = huidig_staflid() and (
          (lc.categorie in ('JO', 'MO') and lc.leeftijdsklasse = ${lk})
          or (${lk} > ${LEEFTIJDSKLASSE_MAX} and (
            (lc.categorie = 'heren' and ${p}.geslacht is distinct from 'meisje_vrouw')
            or (lc.categorie = 'vrouwen' and ${p}.geslacht is distinct from 'jongen_man')))))))`;
}

/**
 * Dezelfde regel als teamToegang, als voorwaarde op een team (alias): voor cijfers over meer teams tegelijk.
 * Alleen voor acties om in te zien.
 */
export function teamMetToegang(req: FastifyRequest, alias = "t"): SQL {
  const v = req.teamverzoek!;
  const regel = teamregel(v.actie);
  if (!regel.inzien) throw new Error(`${v.actie} is geen actie om in te zien`);
  if (v.clubrol === "clubbeheerder") return sql`true`;
  const viaRol = sql`exists (
    select 1 from stafrol sr where sr.team_id = ${sql.raw(alias)}.id and sr.staflid_id = huidig_staflid()
      and sr.beeindigd_op is null and sr.rol = any(${lijstParam([...regel.rollen], "text")}))`;
  return v.clubrol === "technisch_coordinator" ? sql`(${viaRol} or ${teamBinnenBereik({ heleClub: v.heleClub }, alias)})` : viaRol;
}

export type Teamtoegang = {
  /** Via een lopende teamrol (coach-app) of via een clubrol (beheermodule). */
  via: "teamrol" | "clubbeheerder" | "technisch_coordinator";
  rollen: Teamrol[];
};

/**
 * W2: mag het staflid de actie van de route doen voor dit team? Volgorde: een lopende teamrol in het
 * team, dan de clubbeheerder (alles), dan de technisch coördinator (alleen inzien, binnen bereik).
 * Zonder enige band met het team: 404, alsof het team niet bestaat. Met een band maar zonder recht: 403.
 * Bij toegang via een teamrol komt een wijziging in het logboek met kanaal coach-app.
 */
export async function teamToegang(db: Database, req: FastifyRequest, teamId: string): Promise<Teamtoegang> {
  const v = req.teamverzoek!;
  const regel = teamregel(v.actie);
  const r = await db.execute<{ rol: Teamrol }>(sql`
    select rol from stafrol where team_id = ${teamId}::uuid and staflid_id = huidig_staflid() and beeindigd_op is null`);
  const rollen = r.rows.map((x) => x.rol);
  if (rollen.length && teamrolMag(v.actie, rollen)) {
    await db.execute(sql`select set_config('app.kanaal', 'coach_app', true)`);
    return { via: "teamrol", rollen };
  }
  if (v.clubrol === "clubbeheerder") return { via: "clubbeheerder", rollen };
  if (v.clubrol === "technisch_coordinator") {
    const b = await db.execute<{ ja: boolean }>(sql`
      select ${teamBinnenBereik({ heleClub: v.heleClub }, "t")} as ja from team t where t.id = ${teamId}::uuid`);
    if (b.rows[0]?.ja) {
      if ("inzien" in regel && regel.inzien) return { via: "technisch_coordinator", rollen };
      throw new ApiFout(403, "geen_recht");
    }
  }
  if (rollen.length) throw new ApiFout(403, "geen_recht");
  throw new ApiFout(404, "niet_gevonden");
}
