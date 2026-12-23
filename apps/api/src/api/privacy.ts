/**
 * Anonimiseren en volledig verwijderen van spelers en stafleden (S23, S32, API-04, D1, D6), en de namen
 * zoals het logboek en de privacyverzoeken ze tonen.
 *
 * Anonimiseren van een speler wist naam, KNVB-relatienummer, foto en toestemming, contactpersonen,
 * beschikbaarheid en de importregels (daarin staan namen). Ook weg: blessures en notities bij wedstrijden,
 * de toelichting bij zijn andere gebeurtenissen en de reden van een afmelding; "geblesseerd" bij de
 * aanwezigheid wordt "afgemeld". Geboortejaar, geslacht en de teamhistorie blijven, zodat team- en
 * wedstrijdcijfers blijven kloppen. Volledig verwijderen haalt ook de speler zelf
 * weg, met zijn teamhistorie. In beide gevallen worden de waarden in het logboek gewist (D6).
 *
 * Een staflid wordt "Voormalig staflid": rollen, clubrol, bereik en uitnodigingen gaan weg en de
 * koppeling met het account wordt verbroken. Het account blijft alleen bestaan als het bij een andere
 * club hoort (D1). Volledig verwijderen haalt ook het staflid zelf weg.
 *
 * Bestanden in de bucket gaan pas weg na de transactie: de functies geven de sleutels terug.
 */
import { naamKomtOvereen } from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import type { Database } from "../db/verbinding.js";
import { wisVoorstellenVan } from "./aivoorstel.js";
import type { Beheercontext } from "./beheer.js";
import { ApiFout, nietGevonden } from "./fout.js";
import { log } from "./logboek.js";
import { trekRolIn, zetClubrol } from "./stafleden.js";

type Kanaal = "beheermodule" | "systeem";

/** De getoonde naam van een speler (alias van de tabel speler, mag ontbreken bij verwijderd). */
export const spelernaam = (alias: string): SQL => {
  const p = sql.raw(alias);
  return sql`(case when ${p}.id is null then 'Verwijderde speler' when ${p}.status = 'geanonimiseerd' then 'Geanonimiseerde speler'
    else concat_ws(' ', ${p}.voornaam, ${p}.tussenvoegsel, ${p}.achternaam) end)`;
};

/** De getoonde naam van een staflid via staflid (s) en account (a). */
export const staflidnaam = (s: string, a: string): SQL => {
  const st = sql.raw(s);
  const ac = sql.raw(a);
  return sql`(case when ${st}.id is null then 'Verwijderd staflid' when ${ac}.id is null then 'Voormalig staflid'
    else trim(${ac}.voornaam || ' ' || ${ac}.achternaam) end)`;
};

/** De naam die bij anonimiseren of verwijderen moet worden overgetypt (S23 Bevestigen). */
export async function naamVoorBevestiging(db: Database, soort: "speler" | "staflid", id: string): Promise<string> {
  const r =
    soort === "speler"
      ? await db.execute<{ naam: string; status: string }>(sql`
          select ${spelernaam("sp")} as naam, sp.status from speler sp where sp.id = ${id}::uuid`)
      : await db.execute<{ naam: string; status: string }>(sql`
          select ${staflidnaam("s", "a")} as naam, s.status from staflid s left join account a on a.id = s.account_id
          where s.id = ${id}::uuid`);
  const p = r.rows[0];
  if (!p) throw nietGevonden();
  if (p.status === "geanonimiseerd" || p.status === "voormalig") throw new ApiFout(409, "geanonimiseerd");
  return p.naam;
}

/** S23: de overgetypte naam moet gelijk zijn aan de naam van de persoon (hoofdletters en spaties tellen niet). */
export function controleerBevestiging(naam: string, bevestiging: string): void {
  if (!naamKomtOvereen(naam, bevestiging)) {
    throw new ApiFout(422, "ongeldig", {
      velden: [{ veld: "bevestiging", code: "ongeldig", melding: "Typ de naam van de persoon precies over" }],
    });
  }
}

/** Anonimiseert een speler; geeft de sleutel van een foto die na de transactie weg moet. */
export async function anonimiseerSpeler(db: Database, spelerId: string, kanaal: Kanaal = "beheermodule"): Promise<string | null> {
  const r = await db.execute<{ status: string; profielfoto: string | null }>(sql`
    select status, profielfoto from speler where id = ${spelerId}::uuid for update`);
  const sp = r.rows[0];
  if (!sp) throw nietGevonden();
  if (sp.status === "geanonimiseerd") throw new ApiFout(409, "geanonimiseerd");
  const leden = await db.execute<{ id: string }>(sql`
    update teamlidmaatschap set beeindigd_op = greatest(current_date, begonnen_op), einde_reden = 'vertrokken'
    where speler_id = ${spelerId}::uuid and beeindigd_op is null returning id`);
  await db.execute(sql`delete from contactpersoon where speler_id = ${spelerId}::uuid`);
  await db.execute(sql`delete from beschikbaarheid where speler_id = ${spelerId}::uuid`);
  await db.execute(sql`delete from spelerimport_regel where speler_id = ${spelerId}::uuid`);
  // Geen gezondheidsgegevens en geen vrije tekst over een geanonimiseerde speler.
  await db.execute(sql`select gebeurtenissen_anonimiseer_speler(${spelerId}::uuid)`);
  await db.execute(sql`
    update aanwezigheid set reden = null, status = case when status = 'geblesseerd' then 'afgemeld' else status end
    where speler_id = ${spelerId}::uuid and (reden is not null or status = 'geblesseerd')`);
  await db.execute(sql`
    update speler set voornaam = null, tussenvoegsel = null, achternaam = null, knvb_relatienummer = null,
      profielfoto = null, foto_toestemming = null, foto_toestemming_datum = null, foto_toestemming_door = null,
      status = 'geanonimiseerd', geanonimiseerd_op = now(), vertrekdatum = coalesce(vertrekdatum, current_date)
    where id = ${spelerId}::uuid`);
  await wisVoorstellenVan(db, spelerId);
  await db.execute(sql`select logboek_wis_persoon('speler', ${spelerId}::uuid)`);
  await log(db, {
    actie: "geanonimiseerd",
    objecttype: "speler",
    objectId: spelerId,
    spelerId,
    kanaal,
    wijzigingen: leden.rows.length ? [{ veld: "teams", oud: leden.rows.length, nieuw: 0 }] : null,
  });
  return sp.profielfoto;
}

/** Verwijdert een speler volledig (S23); geeft de sleutel van een foto die na de transactie weg moet. */
export async function verwijderSpeler(db: Database, spelerId: string): Promise<string | null> {
  const r = await db.execute<{ profielfoto: string | null }>(sql`
    select profielfoto from speler where id = ${spelerId}::uuid for update`);
  if (!r.rows[0]) throw nietGevonden();
  await db.execute(sql`delete from spelerimport_regel where speler_id = ${spelerId}::uuid`);
  // W4: kaarten, blessures en notities gaan weg; doelpunten en wissels blijven zonder naam. Selecties
  // en aanwezigheid gaan mee met de speler (cascade).
  await db.execute(sql`select gebeurtenissen_wis_speler(${spelerId}::uuid)`);
  await wisVoorstellenVan(db, spelerId);
  await db.execute(sql`delete from speler where id = ${spelerId}::uuid`);
  await db.execute(sql`select logboek_wis_persoon('speler', ${spelerId}::uuid)`);
  await log(db, { actie: "verwijderd", objecttype: "speler", objectId: spelerId, spelerId });
  return r.rows[0].profielfoto;
}

/**
 * Anonimiseert een staflid (S23): "Voormalig staflid", zonder rollen, clubrol en uitnodigingen. Niet de
 * eigen gegevens en niet de laatste clubbeheerder. Geeft de sleutel van een foto die na de transactie
 * weg moet (alleen als het account zelf weggaat).
 */
export async function anonimiseerStaflid(
  db: Database,
  b: Pick<Beheercontext, "staflidId">,
  staflidId: string,
  verwijderen = false,
): Promise<string | null> {
  if (staflidId === b.staflidId) throw new ApiFout(409, "eigen_clubrol");
  const r = await db.execute<{ status: string; account_id: string | null; profielfoto: string | null }>(sql`
    select s.status, s.account_id, a.profielfoto from staflid s left join account a on a.id = s.account_id
    where s.id = ${staflidId}::uuid for update of s`);
  const st = r.rows[0];
  if (!st) throw nietGevonden();
  if (st.status === "voormalig" && !verwijderen) throw new ApiFout(409, "geanonimiseerd");
  if (st.status === "actief") {
    await zetClubrol(db, b, staflidId, "geen", undefined);
    const rollen = await db.execute<{ id: string }>(sql`
      select id from stafrol where staflid_id = ${staflidId}::uuid and beeindigd_op is null`);
    for (const x of rollen.rows) await trekRolIn(db, x.id);
    await db.execute(sql`delete from uitnodiging where staflid_id = ${staflidId}::uuid`);
    await db.execute(sql`update staflid set status = 'voormalig', account_id = null where id = ${staflidId}::uuid`);
  }
  await db.execute(sql`select logboek_wis_persoon('staflid', ${staflidId}::uuid)`);
  if (verwijderen) {
    await db.execute(sql`delete from staflid where id = ${staflidId}::uuid`);
    await log(db, { actie: "verwijderd", objecttype: "staflid", objectId: staflidId, staflidId });
  } else {
    await log(db, { actie: "geanonimiseerd", objecttype: "staflid", objectId: staflidId, staflidId });
  }
  if (!st.account_id) return null;
  const weg = await db.execute<{ weg: boolean }>(sql`select account_verwijder_na_anonimiseren(${st.account_id}::uuid) as weg`);
  return weg.rows[0]!.weg ? st.profielfoto : null;
}
