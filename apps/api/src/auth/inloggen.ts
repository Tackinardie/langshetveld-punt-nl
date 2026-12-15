/**
 * Inloggen (S01), tweestapscode en herstelcode (S34), met de blokkade uit S01 en besluit A4.
 */
import type { InlogpogingSoort } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { alsAuth, zetAccount, type Database } from "../db/verbinding.js";
import { accountBijEmail, accountBijId, logInloggenClubbeheerder, tweestapVerplicht, type Accountrij } from "./account.js";
import { berekenStand, IP_VENSTER_MS, ipGeblokkeerdTot, TERUGKIJKEN_MS } from "./blokkade.js";
import {
  controleerWachtwoordHash,
  hashHerstelcode,
  hashWachtwoord,
  moetOpnieuwHashen,
  nepWachtwoordHash,
  ontsleutel,
} from "./geheimen.js";
import type { AuthOmgeving } from "./omgeving.js";
import {
  apparaatIsOnthouden,
  maakSessie,
  onthoudApparaat,
  sessieBijSleutel,
  verwijderSessie,
} from "./sessies.js";
import { controleerCode } from "./tweestap.js";

export type Verzoekgegevens = { ip: string | null; apparaat: string };

/** Het resultaat van een inlogstap; de routes maken er een HTTP-antwoord van. */
export type Inlogresultaat =
  | { soort: "klaar"; sessie: string; tweestapInstellen: boolean; apparaat?: string; herstelcodesOver?: number }
  | { soort: "tweestap"; sessie: string }
  | { soort: "onjuist"; resterend: number }
  | { soort: "geblokkeerd"; tot: Date };

// --- Blokkade -----------------------------------------------------------------------------------

async function blokkade(db: Database, email: string, ip: string | null): Promise<{ tot: Date } | null> {
  const nu = new Date();
  if (ip) {
    const fouten = await db.execute<{ tijd: Date }>(sql`
      select tijd from inlogpoging
      where ip_adres = ${ip}::inet and not gelukt
        and tijd > now() - ${`${IP_VENSTER_MS} milliseconds`}::interval`);
    const tot = ipGeblokkeerdTot(fouten.rows.map((f) => new Date(f.tijd)), nu);
    if (tot) return { tot };
  }
  const stand = await standVoorEmail(db, email);
  return stand.geblokkeerdTot ? { tot: stand.geblokkeerdTot } : null;
}

export async function standVoorEmail(db: Database, email: string) {
  const pogingen = await db.execute<{ tijd: Date; gelukt: boolean }>(sql`
    select tijd, gelukt from inlogpoging
    where lower(email) = lower(${email.trim()})
      and tijd > now() - ${`${TERUGKIJKEN_MS} milliseconds`}::interval
    order by tijd`);
  return berekenStand(
    pogingen.rows.map((p) => ({ tijd: new Date(p.tijd), gelukt: p.gelukt })),
    new Date(),
  );
}

export async function legPogingVast(
  db: Database,
  p: { email: string; soort: InlogpogingSoort; gelukt: boolean; ip: string | null },
): Promise<void> {
  await db.execute(sql`
    insert into inlogpoging (email, soort, gelukt, ip_adres)
    values (${p.email.trim().slice(0, 254)}, ${p.soort}, ${p.gelukt}, ${p.ip}::inet)`);
}

/** Na een mislukte poging: geblokkeerd, of het aantal resterende pogingen. */
async function naFout(db: Database, email: string): Promise<Inlogresultaat> {
  const stand = await standVoorEmail(db, email);
  if (stand.geblokkeerdTot) return { soort: "geblokkeerd", tot: stand.geblokkeerdTot };
  return { soort: "onjuist", resterend: stand.resterend };
}

// --- Inloggen afronden --------------------------------------------------------------------------

/** Volledig ingelogd: nieuwe sessie, de teller terug (A4), laatst ingelogd en het logboek. */
async function rondAf(db: Database, account: Accountrij, v: Verzoekgegevens, soort: InlogpogingSoort) {
  const { sleutel } = await maakSessie(db, { accountId: account.id, fase: "actief", apparaat: v.apparaat, ip: v.ip });
  await legPogingVast(db, { email: account.email, soort, gelukt: true, ip: v.ip });
  await db.execute(sql`update account set laatst_ingelogd_op = now() where id = ${account.id}`);
  await logInloggenClubbeheerder(db, true);
  const verplicht = await tweestapVerplicht(db, account);
  return { sleutel, tweestapInstellen: verplicht && !account.tweestap_geheim };
}

// --- S01 Inloggen -------------------------------------------------------------------------------

export async function inloggen(
  omg: AuthOmgeving,
  p: { email: string; wachtwoord: string; apparaatSleutel?: string } & Verzoekgegevens,
): Promise<Inlogresultaat> {
  const email = p.email.trim();
  return alsAuth(omg.pool, null, async (db) => {
    const blok = await blokkade(db, email, p.ip);
    if (blok) return { soort: "geblokkeerd", tot: blok.tot };

    const account = await accountBijEmail(db, email);
    if (account) await zetAccount(db, account.id);

    // A4 punt 3: ook bij een onbekend adres een hash controleren, zodat het antwoord even lang duurt.
    const hash = account?.status === "actief" && account.wachtwoord_hash ? account.wachtwoord_hash : await nepWachtwoordHash();
    const klopt = (await controleerWachtwoordHash(hash, p.wachtwoord)) && hash === account?.wachtwoord_hash;

    if (!account || !klopt) {
      await legPogingVast(db, { email, soort: "wachtwoord", gelukt: false, ip: p.ip });
      if (account) await logInloggenClubbeheerder(db, false);
      return naFout(db, email);
    }

    if (moetOpnieuwHashen(account.wachtwoord_hash!)) {
      await db.execute(sql`update account set wachtwoord_hash = ${await hashWachtwoord(p.wachtwoord)} where id = ${account.id}`);
    }

    if (account.tweestap_geheim && !(await apparaatIsOnthouden(db, account.id, p.apparaatSleutel))) {
      const { sleutel } = await maakSessie(db, { accountId: account.id, fase: "tweestap", apparaat: p.apparaat, ip: p.ip });
      return { soort: "tweestap", sessie: sleutel };
    }

    const klaar = await rondAf(db, account, p, "wachtwoord");
    return { soort: "klaar", sessie: klaar.sleutel, tweestapInstellen: klaar.tweestapInstellen };
  });
}

// --- S34 Tweestapscode of herstelcode -----------------------------------------------------------

export async function tweestapInvoeren(
  omg: AuthOmgeving,
  p: { sessie: string; code?: string; herstelcode?: string; onthouden: boolean } & Verzoekgegevens,
): Promise<Inlogresultaat | { soort: "sessie_ongeldig" }> {
  return alsAuth(omg.pool, null, async (db) => {
    const sessie = await sessieBijSleutel(db, p.sessie);
    if (!sessie || sessie.fase !== "tweestap") return { soort: "sessie_ongeldig" };
    await zetAccount(db, sessie.accountId);
    const account = await accountBijId(db, sessie.accountId);
    if (!account?.tweestap_geheim) return { soort: "sessie_ongeldig" };

    const blok = await blokkade(db, account.email, p.ip);
    if (blok) {
      await verwijderSessie(db, sessie.id);
      return { soort: "geblokkeerd", tot: blok.tot };
    }

    let goed = false;
    let herstelcodesOver: number | undefined;
    const soort: InlogpogingSoort = p.herstelcode ? "herstelcode" : "tweestap";
    if (p.herstelcode) {
      const r = await db.execute<{ id: string }>(sql`
        update herstelcode set gebruikt_op = now()
        where id = (select id from herstelcode
                    where account_id = ${account.id} and gebruikt_op is null
                      and code_hash = ${hashHerstelcode(omg.herstelSleutel, p.herstelcode)}
                    limit 1)
        returning id`);
      goed = r.rows.length > 0;
      if (goed) {
        const over = await db.execute<{ n: number }>(sql`
          select count(*)::int as n from herstelcode where account_id = ${account.id} and gebruikt_op is null`);
        herstelcodesOver = over.rows[0]?.n ?? 0;
      }
    } else if (p.code) {
      const vak = controleerCode(ontsleutel(omg.ring, account.tweestap_geheim), p.code, account.tweestap_laatste_tijdvak);
      if (vak !== null) {
        await db.execute(sql`update account set tweestap_laatste_tijdvak = ${vak} where id = ${account.id}`);
        goed = true;
      }
    }

    if (!goed) {
      await legPogingVast(db, { email: account.email, soort, gelukt: false, ip: p.ip });
      await logInloggenClubbeheerder(db, false);
      const r = await naFout(db, account.email);
      // A4 punt 1: na de blokkade vervalt het tussenstadium; de gebruiker begint weer bij Inloggen.
      if (r.soort === "geblokkeerd") await verwijderSessie(db, sessie.id);
      return r;
    }

    await verwijderSessie(db, sessie.id);
    const klaar = await rondAf(db, account, p, soort);
    const apparaat = p.onthouden ? await onthoudApparaat(db, account.id) : undefined;
    return {
      soort: "klaar",
      sessie: klaar.sleutel,
      tweestapInstellen: klaar.tweestapInstellen,
      apparaat,
      herstelcodesOver,
    };
  });
}

/** Inloggen na activeren (S02) of na een nieuw wachtwoord via de link (S03), binnen dezelfde transactie. */
export async function inloggenNaWachtwoord(
  db: Database,
  account: Accountrij,
  v: Verzoekgegevens,
  soort: InlogpogingSoort,
  apparaatSleutel?: string,
): Promise<Inlogresultaat> {
  if (account.tweestap_geheim && !(await apparaatIsOnthouden(db, account.id, apparaatSleutel))) {
    const { sleutel } = await maakSessie(db, { accountId: account.id, fase: "tweestap", apparaat: v.apparaat, ip: v.ip });
    return { soort: "tweestap", sessie: sleutel };
  }
  const klaar = await rondAf(db, account, v, soort);
  return { soort: "klaar", sessie: klaar.sleutel, tweestapInstellen: klaar.tweestapInstellen };
}
