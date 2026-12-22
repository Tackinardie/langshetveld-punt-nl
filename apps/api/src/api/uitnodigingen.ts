/**
 * Uitnodigingen versturen (4.9, D2). Een uitnodiging met status gepland wacht op het activeren van een
 * seizoen in voorbereiding; bij activeren gaat E01 naar een nieuw account (activatielink, 14 dagen
 * geldig) en E02 naar een bestaand account dat een nieuwe rol krijgt.
 */
import { CLUBROL_LABEL, TEAMROL_LABEL, type Clubrol, type Teamrol } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { hashSleutel, maakSleutel } from "../auth/geheimen.js";
import type { Database } from "../db/verbinding.js";
import { metLogo, type Afzenderclub } from "../mail/opmaak.js";
import { e01Uitnodiging, e02NieuweRol, type Mailrol } from "../mail/sjablonen.js";
import { leesLogo, zetInWachtrij } from "../mail/wachtrij.js";
import type { Opslag } from "../opslag/opslag.js";
import { log } from "./logboek.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "./teamnaam.js";

export const UITNODIGING_GELDIG_DAGEN = 14;

/** De link in E01; de front-end toont daar S02. */
export const uitnodigingslink = (appUrl: string, sleutel: string) => `${appUrl}/uitnodiging/${sleutel}`;

async function afzenderclub(db: Database): Promise<Afzenderclub> {
  const r = await db.execute<{ naam: string; korte_naam: string | null; logo: string | null; kleur_1: string | null; kleur_2: string | null; kleur_3: string | null }>(
    sql`select naam, korte_naam, logo, kleur_1, kleur_2, kleur_3 from club where id = huidige_club()`,
  );
  const c = r.rows[0]!;
  return { naam: c.naam, korteNaam: c.korte_naam, kleur1: c.kleur_1, kleur2: c.kleur_2, kleur3: c.kleur_3, logo: c.logo };
}

/** De naam van wie verstuurt (het staflid uit de context); zonder staflid is dat platformbeheer (P02, B12). */
async function afzendernaam(db: Database): Promise<string> {
  const r = await db.execute<{ naam: string }>(sql`
    select trim(a.voornaam || ' ' || a.achternaam) as naam
    from staflid s join account a on a.id = s.account_id where s.id = huidig_staflid()`);
  return r.rows[0]?.naam ?? "langshetveld.nl";
}

/** De clubrol van een staflid als regel voor E01 en E02, met het bereik van een technisch coördinator. */
export async function clubrolVoorMail(db: Database, staflidId: string): Promise<Mailrol | null> {
  const s = await db.execute<{ clubrol: Clubrol; tc_hele_club: boolean; lichtingen: string[] }>(sql`
    select s.clubrol, s.tc_hele_club,
      coalesce((select array_agg(l.naam order by l.naam) from staflid_lichting sl
        join lichting l on l.club_id = sl.club_id and l.id = sl.lichting_id
        where sl.staflid_id = s.id), '{}') as lichtingen
    from staflid s where s.id = ${staflidId}::uuid`);
  const st = s.rows[0];
  if (!st || st.clubrol === "geen") return null;
  if (st.clubrol !== "technisch_coordinator") return { rol: CLUBROL_LABEL[st.clubrol] };
  return { rol: CLUBROL_LABEL[st.clubrol], bij: st.tc_hele_club ? "Hele club" : st.lichtingen.join(", ") || null };
}

/** Clubrol en teamrollen van een staflid in een seizoen, als regels voor E01 en E02. */
export async function rollenVoorMail(db: Database, staflidId: string, seizoenId: string) {
  const clubrol = await clubrolVoorMail(db, staflidId);
  const clubrollen: Mailrol[] = clubrol ? [clubrol] : [];
  const t = await db.execute<Teamnaamrij & { rol: Teamrol }>(sql`
    select r.rol, ${teamnaamKolommen}
    from stafrol r join team t on t.id = r.team_id left join veteranencategorie v on v.id = t.veteranencategorie_id
    where r.staflid_id = ${staflidId}::uuid and r.beeindigd_op is null and t.seizoen_id = ${seizoenId}::uuid
    order by t.categorie, t.leeftijdsklasse, t.volgnummer`);
  const teamrollen: Mailrol[] = t.rows.map((r) => ({ rol: TEAMROL_LABEL[r.rol], bij: naamVan(r) }));
  return { clubrollen, teamrollen };
}

type Ontvanger = { email: string; voornaam: string };

async function ontvanger(db: Database, staflidId: string): Promise<Ontvanger> {
  const r = await db.execute<Ontvanger>(sql`
    select a.email, a.voornaam from staflid s join account a on a.id = s.account_id where s.id = ${staflidId}::uuid`);
  return r.rows[0]!;
}

/**
 * E01: zet een activatie-uitnodiging op verstuurd met een nieuwe sleutel (14 dagen geldig) en zet de
 * mail in de wachtrij. Zonder `uitnodigingId` komt er een nieuwe uitnodiging. De mail noemt de clubrol
 * en de rollen in het seizoen. Geeft de id van de uitnodiging; roep na de transactie `naMail` aan.
 */
export async function verstuurActivatie(
  db: Database,
  p: { appUrl: string; clubId: string; staflidId: string; seizoenId: string; uitnodigingId?: string | null; boodschap?: string | null },
): Promise<string> {
  const o = await ontvanger(db, p.staflidId);
  const sleutel = maakSleutel();
  const geldig = sql`now() + ${`${UITNODIGING_GELDIG_DAGEN} days`}::interval`;
  const r = p.uitnodigingId
    ? await db.execute<{ id: string; verloopt_op: Date; persoonlijke_boodschap: string | null; oud: string }>(sql`
        update uitnodiging u set status = 'verstuurd', token_hash = ${hashSleutel(sleutel)}, verstuurd_op = now(),
          verstuurd_door = huidig_staflid(), verloopt_op = ${geldig}, email = ${o.email},
          persoonlijke_boodschap = coalesce(${p.boodschap ?? null}, u.persoonlijke_boodschap)
        from (select status from uitnodiging where id = ${p.uitnodigingId}::uuid) vorig
        where u.id = ${p.uitnodigingId}::uuid
        returning u.id, u.verloopt_op, u.persoonlijke_boodschap, vorig.status as oud`)
    : await db.execute<{ id: string; verloopt_op: Date; persoonlijke_boodschap: string | null; oud: string }>(sql`
        insert into uitnodiging (club_id, staflid_id, soort, email, token_hash, status, verstuurd_op, verstuurd_door,
          verloopt_op, persoonlijke_boodschap)
        values (huidige_club(), ${p.staflidId}::uuid, 'activatie', ${o.email}, ${hashSleutel(sleutel)}, 'verstuurd', now(),
          huidig_staflid(), ${geldig}, ${p.boodschap ?? null})
        returning id, verloopt_op, persoonlijke_boodschap, '' as oud`);
  const u = r.rows[0]!;
  const { clubrollen, teamrollen } = await rollenVoorMail(db, p.staflidId, p.seizoenId);
  const mail = e01Uitnodiging({
    club: await afzenderclub(db),
    uitnodiger: await afzendernaam(db),
    voornaam: o.voornaam,
    rollen: [...clubrollen, ...teamrollen],
    boodschap: u.persoonlijke_boodschap,
    url: uitnodigingslink(p.appUrl, sleutel),
    geldigTot: new Date(u.verloopt_op),
  });
  await zetInWachtrij(db, mail, o.email, { clubId: p.clubId, uitnodigingId: u.id });
  await log(db, p.uitnodigingId
    ? { actie: "gewijzigd", objecttype: "uitnodiging", objectId: u.id, staflidId: p.staflidId, wijzigingen: [{ veld: "status", oud: u.oud, nieuw: "verstuurd" }] }
    : { actie: "aangemaakt", objecttype: "uitnodiging", objectId: u.id, staflidId: p.staflidId });
  return u.id;
}

/**
 * E02: een geactiveerd account hoort van zijn nieuwe rollen. De mail noemt de nieuwe rollen en daaronder
 * de rollen die hij al had (clubrol en rollen in het seizoen). Met `uitnodigingId` wordt een geplande
 * melding verstuurd, anders komt er een nieuwe. Roep na de transactie `naMail` aan.
 */
export async function verstuurMelding(
  db: Database,
  p: { appUrl: string; clubId: string; staflidId: string; seizoenId: string; nieuweRollen: Mailrol[]; uitnodigingId?: string | null },
): Promise<string> {
  const o = await ontvanger(db, p.staflidId);
  const { clubrollen, teamrollen } = await rollenVoorMail(db, p.staflidId, p.seizoenId);
  const sleutels = new Set(p.nieuweRollen.map((r) => `${r.rol}|${r.bij ?? ""}`));
  const id = p.uitnodigingId
    ? (await db.execute<{ id: string }>(sql`
        update uitnodiging set status = 'verstuurd', verstuurd_op = now(), verstuurd_door = huidig_staflid(), email = ${o.email}
        where id = ${p.uitnodigingId}::uuid returning id`)).rows[0]!.id
    : (await db.execute<{ id: string }>(sql`
        insert into uitnodiging (club_id, staflid_id, soort, email, status, verstuurd_op, verstuurd_door)
        values (huidige_club(), ${p.staflidId}::uuid, 'melding', ${o.email}, 'verstuurd', now(), huidig_staflid())
        returning id`)).rows[0]!.id;
  const mail = e02NieuweRol({
    club: await afzenderclub(db),
    toekenner: await afzendernaam(db),
    voornaam: o.voornaam,
    nieuweRollen: p.nieuweRollen,
    bestaandeRollen: [...clubrollen, ...teamrollen].filter((r) => !sleutels.has(`${r.rol}|${r.bij ?? ""}`)),
    url: p.appUrl,
  });
  await zetInWachtrij(db, mail, o.email, { clubId: p.clubId, uitnodigingId: id });
  await log(db, p.uitnodigingId
    ? { actie: "gewijzigd", objecttype: "uitnodiging", objectId: id, staflidId: p.staflidId, wijzigingen: [{ veld: "status", oud: "gepland", nieuw: "verstuurd" }] }
    : { actie: "aangemaakt", objecttype: "uitnodiging", objectId: id, staflidId: p.staflidId });
  return id;
}

/** Plant een melding (E02) bij het activeren van een seizoen in voorbereiding, als die er nog niet is. */
export async function planMelding(db: Database, staflidId: string, seizoenId: string): Promise<void> {
  const o = await ontvanger(db, staflidId);
  await db.execute(sql`
    insert into uitnodiging (club_id, staflid_id, soort, email, status, seizoen_id)
    select huidige_club(), ${staflidId}::uuid, 'melding', ${o.email}, 'gepland', ${seizoenId}::uuid
    where not exists (
      select 1 from uitnodiging u where u.staflid_id = ${staflidId}::uuid and u.status = 'gepland'
        and u.seizoen_id = ${seizoenId}::uuid)`);
}

/** S20: het voorbeeld van E01 zoals de persoon hem zou krijgen, met een voorbeeldlink. */
export async function voorbeeldActivatie(
  db: Database,
  p: { appUrl: string; voornaam: string; rollen: Mailrol[]; boodschap: string | null; opslag: Opslag },
) {
  const geldigTot = new Date(Date.now() + UITNODIGING_GELDIG_DAGEN * 24 * 3600 * 1000);
  const mail = e01Uitnodiging({
    club: await afzenderclub(db),
    uitnodiger: await afzendernaam(db),
    voornaam: p.voornaam,
    rollen: p.rollen,
    boodschap: p.boodschap,
    url: uitnodigingslink(p.appUrl, "voorbeeld"),
    geldigTot,
  });
  // Het voorbeeld staat in de browser: het logo als data-link in plaats van als bijlage.
  const logo = await leesLogo(mail.logo, p);
  const html = logo ? metLogo(mail.html, `data:image/png;base64,${logo.toString("base64")}`) : mail.html;
  return { onderwerp: mail.onderwerp, html, tekst: mail.tekst };
}

/**
 * Verstuurt de geplande uitnodigingen bij een seizoen. Geeft het aantal terug; de mails staan daarna
 * in de wachtrij. Roep na de transactie `naMail` aan, zodat de verzender direct kijkt.
 */
export async function verstuurGeplandeUitnodigingen(
  db: Database,
  p: { appUrl: string; clubId: string; seizoenId: string },
): Promise<number> {
  const r = await db.execute<{ id: string; soort: "activatie" | "melding"; staflid_id: string }>(sql`
    select u.id, u.soort, u.staflid_id
    from uitnodiging u
      join staflid s on s.id = u.staflid_id
      join account a on a.id = s.account_id
    where u.seizoen_id = ${p.seizoenId}::uuid and u.status = 'gepland'
    order by u.aangemaakt_op
    for update of u`);
  for (const u of r.rows) {
    if (u.soort === "activatie") {
      await verstuurActivatie(db, { appUrl: p.appUrl, clubId: p.clubId, staflidId: u.staflid_id, seizoenId: p.seizoenId, uitnodigingId: u.id });
    } else {
      const { teamrollen } = await rollenVoorMail(db, u.staflid_id, p.seizoenId);
      await verstuurMelding(db, { appUrl: p.appUrl, clubId: p.clubId, staflidId: u.staflid_id, seizoenId: p.seizoenId, nieuweRollen: teamrollen, uitnodigingId: u.id });
    }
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
  const ontvangers = await db.execute<{ staflid_id: string }>(sql`
    select s.id as staflid_id
    from staflid s join account a on a.id = s.account_id
    where s.id = any(${sql.param([...new Set(p.staflidIds)])}::uuid[]) and s.status = 'actief' and a.status = 'actief'
      and s.id <> huidig_staflid()`);
  if (ontvangers.rows.length === 0) return 0;
  if (p.seizoen.status !== "actief") {
    for (const o of ontvangers.rows) await planMelding(db, o.staflid_id, p.seizoen.id);
    return 0;
  }
  for (const o of ontvangers.rows) {
    const nieuw = await db.execute<Teamnaamrij & { rol: Teamrol }>(sql`
      select r.rol, ${teamnaamKolommen}
      from stafrol r join team t on t.id = r.team_id left join veteranencategorie v on v.id = t.veteranencategorie_id
      where r.staflid_id = ${o.staflid_id}::uuid and r.team_id = ${p.teamId}::uuid and r.beeindigd_op is null`);
    const nieuweRollen: Mailrol[] = nieuw.rows.map((r) => ({ rol: TEAMROL_LABEL[r.rol], bij: naamVan(r) }));
    await verstuurMelding(db, { appUrl: p.appUrl, clubId: p.clubId, staflidId: o.staflid_id, seizoenId: p.seizoen.id, nieuweRollen });
  }
  return ontvangers.rows.length;
}
