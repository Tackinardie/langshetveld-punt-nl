/**
 * Uitnodigingen versturen (4.9, D2). Een uitnodiging met status gepland wacht op het activeren van een
 * seizoen in voorbereiding; bij activeren gaat E01 naar een nieuw account (activatielink, 14 dagen
 * geldig) en E02 naar een bestaand account dat een nieuwe rol krijgt.
 */
import { CLUBROL_LABEL, TEAMROL_LABEL, type Clubrol, type Teamrol } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { hashSleutel, maakSleutel } from "../auth/geheimen.js";
import type { Database } from "../db/verbinding.js";
import type { Afzenderclub } from "../mail/opmaak.js";
import { e01Uitnodiging, e02NieuweRol, type Mailrol } from "../mail/sjablonen.js";
import { zetInWachtrij } from "../mail/wachtrij.js";
import { log } from "./logboek.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "./teamnaam.js";

export const UITNODIGING_GELDIG_DAGEN = 14;

/** De link in E01; de front-end toont daar S02. */
export const uitnodigingslink = (appUrl: string, sleutel: string) => `${appUrl}/uitnodiging/${sleutel}`;

async function afzenderclub(db: Database): Promise<Afzenderclub> {
  const r = await db.execute<{ naam: string; korte_naam: string | null; kleur_1: string | null; kleur_2: string | null; kleur_3: string | null }>(
    sql`select naam, korte_naam, kleur_1, kleur_2, kleur_3 from club where id = huidige_club()`,
  );
  const c = r.rows[0]!;
  return { naam: c.naam, korteNaam: c.korte_naam, kleur1: c.kleur_1, kleur2: c.kleur_2, kleur3: c.kleur_3 };
}

/** De naam van wie verstuurt (het staflid uit de context). */
async function afzendernaam(db: Database): Promise<string> {
  const r = await db.execute<{ naam: string }>(sql`
    select trim(a.voornaam || ' ' || a.achternaam) as naam
    from staflid s join account a on a.id = s.account_id where s.id = huidig_staflid()`);
  return r.rows[0]?.naam ?? "De club";
}

/** Clubrol en teamrollen van een staflid in een seizoen, als regels voor E01 en E02. */
async function rollenVoorMail(db: Database, staflidId: string, seizoenId: string) {
  const s = await db.execute<{ clubrol: Clubrol; tc_hele_club: boolean }>(sql`
    select clubrol, tc_hele_club from staflid where id = ${staflidId}::uuid`);
  const clubrollen: Mailrol[] = [];
  const st = s.rows[0];
  if (st && st.clubrol !== "geen") {
    clubrollen.push({
      rol: CLUBROL_LABEL[st.clubrol],
      bij: st.clubrol === "technisch_coordinator" && st.tc_hele_club ? "Hele club" : null,
    });
  }
  const t = await db.execute<Teamnaamrij & { rol: Teamrol }>(sql`
    select r.rol, ${teamnaamKolommen}
    from stafrol r join team t on t.id = r.team_id left join veteranencategorie v on v.id = t.veteranencategorie_id
    where r.staflid_id = ${staflidId}::uuid and r.beeindigd_op is null and t.seizoen_id = ${seizoenId}::uuid
    order by t.categorie, t.leeftijdsklasse, t.volgnummer`);
  const teamrollen: Mailrol[] = t.rows.map((r) => ({ rol: TEAMROL_LABEL[r.rol], bij: naamVan(r) }));
  return { clubrollen, teamrollen };
}

/**
 * Verstuurt de geplande uitnodigingen bij een seizoen. Geeft het aantal terug; de mails staan daarna
 * in de wachtrij. Roep na de transactie `naMail` aan, zodat de verzender direct kijkt.
 */
export async function verstuurGeplandeUitnodigingen(
  db: Database,
  p: { appUrl: string; clubId: string; seizoenId: string },
): Promise<number> {
  const r = await db.execute<{
    id: string;
    soort: "activatie" | "melding";
    staflid_id: string;
    email: string;
    persoonlijke_boodschap: string | null;
    voornaam: string;
  }>(sql`
    select u.id, u.soort, u.staflid_id, u.email, u.persoonlijke_boodschap, a.voornaam
    from uitnodiging u
      join staflid s on s.id = u.staflid_id
      join account a on a.id = s.account_id
    where u.seizoen_id = ${p.seizoenId}::uuid and u.status = 'gepland'
    order by u.aangemaakt_op
    for update of u`);
  if (r.rows.length === 0) return 0;
  const club = await afzenderclub(db);
  const afzender = await afzendernaam(db);

  for (const u of r.rows) {
    const { clubrollen, teamrollen } = await rollenVoorMail(db, u.staflid_id, p.seizoenId);
    if (u.soort === "activatie") {
      const sleutel = maakSleutel();
      const verloopt = await db.execute<{ verloopt_op: Date }>(sql`
        update uitnodiging set status = 'verstuurd', token_hash = ${hashSleutel(sleutel)}, verstuurd_op = now(),
          verstuurd_door = huidig_staflid(), verloopt_op = now() + ${`${UITNODIGING_GELDIG_DAGEN} days`}::interval
        where id = ${u.id}::uuid
        returning verloopt_op`);
      const mail = e01Uitnodiging({
        club,
        uitnodiger: afzender,
        voornaam: u.voornaam,
        rollen: [...clubrollen, ...teamrollen],
        boodschap: u.persoonlijke_boodschap,
        url: uitnodigingslink(p.appUrl, sleutel),
        geldigTot: new Date(verloopt.rows[0]!.verloopt_op),
      });
      await zetInWachtrij(db, mail, u.email, { clubId: p.clubId, uitnodigingId: u.id });
    } else {
      await db.execute(sql`
        update uitnodiging set status = 'verstuurd', verstuurd_op = now(), verstuurd_door = huidig_staflid()
        where id = ${u.id}::uuid`);
      const mail = e02NieuweRol({
        club,
        toekenner: afzender,
        voornaam: u.voornaam,
        nieuweRollen: teamrollen,
        bestaandeRollen: clubrollen,
        url: p.appUrl,
      });
      await zetInWachtrij(db, mail, u.email, { clubId: p.clubId, uitnodigingId: u.id });
    }
    await log(db, {
      actie: "gewijzigd",
      objecttype: "uitnodiging",
      objectId: u.id,
      staflidId: u.staflid_id,
      wijzigingen: [{ veld: "status", oud: "gepland", nieuw: "verstuurd" }],
    });
  }
  return r.rows.length;
}

/**
 * D2: na het vervallen van geplande activatie-uitnodigingen (seizoen verwijderd) gaan stafleden zonder
 * rol, clubrol of andere uitnodiging weg, en het account als het nooit is geactiveerd en nergens
 * anders bij hoort.
 */
export async function ruimUitgenodigdeStafledenOp(db: Database, stafleden: { staflidId: string; accountId: string }[]): Promise<void> {
  for (const s of stafleden) {
    const weg = await db.execute(sql`
      delete from staflid st
      where st.id = ${s.staflidId}::uuid and st.clubrol = 'geen'
        and not exists (select 1 from stafrol r where r.staflid_id = st.id and r.beeindigd_op is null)
        and not exists (select 1 from uitnodiging u where u.staflid_id = st.id and u.status in ('gepland', 'verstuurd', 'verlopen'))
        and exists (select 1 from account a where a.id = st.account_id and a.status = 'niet_geactiveerd')
      returning st.id`);
    if (weg.rows.length) await db.execute(sql`select account_verwijder_indien_ongebruikt(${s.accountId}::uuid)`);
  }
}

/**
 * D2: een bestaand, geactiveerd account dat een nieuwe teamrol krijgt, hoort dat met E02. In een actief
 * seizoen gaat de melding direct; in een seizoen in voorbereiding wordt hij gepland tot het activeren.
 * Geen melding aan wie de rol zelf toekent, en geen melding aan een account dat nog niet is geactiveerd
 * (dat krijgt de activatielink al). Geeft het aantal direct verstuurde meldingen; roep daarna `naMail` aan.
 */
export async function meldNieuweRollen(
  db: Database,
  p: { appUrl: string; clubId: string; seizoen: { id: string; status: string }; teamId: string; staflidIds: string[] },
): Promise<number> {
  const ontvangers = await db.execute<{ staflid_id: string; email: string; voornaam: string }>(sql`
    select s.id as staflid_id, a.email, a.voornaam
    from staflid s join account a on a.id = s.account_id
    where s.id = any(${sql.param([...new Set(p.staflidIds)])}::uuid[]) and s.status = 'actief' and a.status = 'actief'
      and s.id <> huidig_staflid()`);
  if (ontvangers.rows.length === 0) return 0;
  if (p.seizoen.status !== "actief") {
    for (const o of ontvangers.rows) {
      await db.execute(sql`
        insert into uitnodiging (club_id, staflid_id, soort, email, status, seizoen_id)
        select huidige_club(), ${o.staflid_id}::uuid, 'melding', ${o.email}, 'gepland', ${p.seizoen.id}::uuid
        where not exists (
          select 1 from uitnodiging u where u.staflid_id = ${o.staflid_id}::uuid and u.status = 'gepland'
            and u.seizoen_id = ${p.seizoen.id}::uuid)`);
    }
    return 0;
  }
  const club = await afzenderclub(db);
  const afzender = await afzendernaam(db);
  for (const o of ontvangers.rows) {
    const { clubrollen, teamrollen } = await rollenVoorMail(db, o.staflid_id, p.seizoen.id);
    const nieuw = await db.execute<Teamnaamrij & { rol: Teamrol }>(sql`
      select r.rol, ${teamnaamKolommen}
      from stafrol r join team t on t.id = r.team_id left join veteranencategorie v on v.id = t.veteranencategorie_id
      where r.staflid_id = ${o.staflid_id}::uuid and r.team_id = ${p.teamId}::uuid and r.beeindigd_op is null`);
    const nieuweRollen: Mailrol[] = nieuw.rows.map((r) => ({ rol: TEAMROL_LABEL[r.rol], bij: naamVan(r) }));
    const sleutels = new Set(nieuweRollen.map((r) => `${r.rol}|${r.bij}`));
    const u = await db.execute<{ id: string }>(sql`
      insert into uitnodiging (club_id, staflid_id, soort, email, status, verstuurd_op, verstuurd_door)
      values (huidige_club(), ${o.staflid_id}::uuid, 'melding', ${o.email}, 'verstuurd', now(), huidig_staflid())
      returning id`);
    const mail = e02NieuweRol({
      club,
      toekenner: afzender,
      voornaam: o.voornaam,
      nieuweRollen,
      bestaandeRollen: [...clubrollen, ...teamrollen.filter((r) => !sleutels.has(`${r.rol}|${r.bij}`))],
      url: p.appUrl,
    });
    await zetInWachtrij(db, mail, o.email, { clubId: p.clubId, uitnodigingId: u.rows[0]!.id });
    await log(db, { actie: "aangemaakt", objecttype: "uitnodiging", objectId: u.rows[0]!.id, staflidId: o.staflid_id });
  }
  return ontvangers.rows.length;
}
