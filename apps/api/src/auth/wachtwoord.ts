/**
 * Wachtwoord vergeten en herstellen (S03, E03) en wachtwoord wijzigen (S21), met E05.
 */
import { controleerWachtwoord, type WachtwoordFout } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { alsAuth, zetAccount, type Database } from "../db/verbinding.js";
import { e03WachtwoordHerstellen, e05Beveiligingsmelding } from "../mail/sjablonen.js";
import { zetInWachtrij } from "../mail/wachtrij.js";
import { accountBijEmail, accountBijId, afzenderclubVoorAccount, type Accountrij } from "./account.js";
import { controleerWachtwoordHash, hashSleutel, hashWachtwoord, maakSleutel } from "./geheimen.js";
import {
  inloggenNaWachtwoord,
  legPogingVast,
  standVoorEmail,
  type Inlogresultaat,
  type Verzoekgegevens,
} from "./inloggen.js";
import type { AuthOmgeving } from "./omgeving.js";
import { vergeetApparaten, verwijderSessies } from "./sessies.js";

/** S03: de link is 1 uur geldig. */
export const HERSTELLINK_GELDIG_MS = 60 * 60 * 1000;
/** A4 punt 4: hoogstens 3 herstelmails per uur per e-mailadres. */
export const HERSTELMAILS_PER_UUR = 3;

/**
 * S03 stap 1. Het antwoord is altijd hetzelfde ("Als dit adres bij ons bekend is, ontvang je een
 * e-mail"); alleen bij een actief account wordt een link verstuurd. Werkt ook tijdens een blokkade.
 */
export async function wachtwoordVergeten(omg: AuthOmgeving, email: string): Promise<void> {
  await alsAuth(omg.pool, null, async (db) => {
    const account = await accountBijEmail(db, email);
    if (!account || account.status !== "actief") return;
    await zetAccount(db, account.id);
    const recent = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from account_token
      where account_id = ${account.id} and soort = 'wachtwoord_herstel' and aangemaakt_op > now() - interval '1 hour'`);
    if ((recent.rows[0]?.n ?? 0) >= HERSTELMAILS_PER_UUR) return;

    const sleutel = maakSleutel();
    await db.execute(sql`
      insert into account_token (account_id, soort, token_hash, verloopt_op)
      values (${account.id}, 'wachtwoord_herstel', ${hashSleutel(sleutel)},
              now() + ${`${HERSTELLINK_GELDIG_MS} milliseconds`}::interval)`);
    const mail = e03WachtwoordHerstellen({
      club: await afzenderclubVoorAccount(db, account),
      voornaam: account.voornaam,
      url: `${omg.appUrl}/wachtwoord/${sleutel}`,
    });
    await zetInWachtrij(db, mail, account.email);
  });
  omg.naMail?.();
}

type Tokenrij = { id: string; account_id: string; verloopt_op: Date; gebruikt_op: Date | null };

async function zoekHerstellink(db: Database, sleutel: string): Promise<Tokenrij | null> {
  const r = await db.execute<Tokenrij>(sql`
    select id, account_id, verloopt_op, gebruikt_op from account_token
    where token_hash = ${hashSleutel(sleutel)} and soort = 'wachtwoord_herstel'`);
  return r.rows[0] ?? null;
}

function linkToestand(t: Tokenrij | null): "geldig" | "verlopen" | "gebruikt" {
  if (!t) return "verlopen";
  if (t.gebruikt_op) return "gebruikt";
  return new Date(t.verloopt_op) > new Date() ? "geldig" : "verlopen";
}

/** S03: link geldig, verlopen of al gebruikt (een onbekende link telt als verlopen). */
export async function herstellinkBekijken(omg: AuthOmgeving, sleutel: string): Promise<"geldig" | "verlopen" | "gebruikt"> {
  return alsAuth(omg.pool, null, async (db) => linkToestand(await zoekHerstellink(db, sleutel)));
}

export type Herstelresultaat =
  | { soort: "verlopen" }
  | { soort: "gebruikt" }
  | { soort: "wachtwoord_ongeldig"; fouten: WachtwoordFout[] }
  | Inlogresultaat;

/**
 * S03 stap 2: nieuw wachtwoord. Daarna direct ingelogd (met tweestap volgt S34), op alle andere
 * apparaten uitgelogd en onthouden apparaten vergeten; de blokkade is opgeheven (A4 punt 4).
 */
export async function wachtwoordHerstellen(
  omg: AuthOmgeving,
  p: { sleutel: string; wachtwoord: string; apparaatSleutel?: string } & Verzoekgegevens,
): Promise<Herstelresultaat> {
  const hash = await hashWachtwoord(p.wachtwoord);
  const resultaat = await alsAuth(omg.pool, null, async (db) => {
    const token = await zoekHerstellink(db, p.sleutel);
    const t = linkToestand(token);
    if (t !== "geldig") return t === "gebruikt" ? ({ soort: "gebruikt" } as const) : ({ soort: "verlopen" } as const);
    await zetAccount(db, token!.account_id);
    const account = (await accountBijId(db, token!.account_id))!;

    const fouten = controleerWachtwoord(p.wachtwoord, account.email);
    if (fouten.length) return { soort: "wachtwoord_ongeldig", fouten } as const;

    await db.execute(sql`
      update account_token set gebruikt_op = now()
      where account_id = ${account.id} and soort = 'wachtwoord_herstel' and gebruikt_op is null`);
    await nieuwWachtwoord(db, account, hash, p.apparaat);
    await verwijderSessies(db, account.id);
    await legPogingVast(db, { email: account.email, soort: "wachtwoord_herstel", gelukt: true, ip: p.ip });
    return inloggenNaWachtwoord(db, account, p, "wachtwoord_herstel", p.apparaatSleutel);
  });
  omg.naMail?.();
  return resultaat;
}

export type Wijzigresultaat =
  | { soort: "gewijzigd" }
  | { soort: "huidig_onjuist"; resterend: number }
  | { soort: "geblokkeerd"; tot: Date }
  | { soort: "wachtwoord_ongeldig"; fouten: WachtwoordFout[] };

/**
 * S21: wachtwoord wijzigen. De huidige sessie blijft, alle andere worden uitgelogd. Een fout
 * huidig wachtwoord telt mee voor de blokkade (S01, A4).
 */
export async function wachtwoordWijzigen(
  omg: AuthOmgeving,
  p: { accountId: string; sessieId: string; huidig: string; nieuw: string } & Verzoekgegevens,
): Promise<Wijzigresultaat> {
  const hash = await hashWachtwoord(p.nieuw);
  const resultaat = await alsAuth(omg.pool, p.accountId, async (db): Promise<Wijzigresultaat> => {
    const account = (await accountBijId(db, p.accountId))!;
    const controle = await controleerHuidigWachtwoord(db, account, p.huidig, p.ip);
    if (controle.soort !== "goed") return controle;

    const fouten = controleerWachtwoord(p.nieuw, account.email);
    if (fouten.length) return { soort: "wachtwoord_ongeldig", fouten };

    await nieuwWachtwoord(db, account, hash, p.apparaat);
    await verwijderSessies(db, account.id, p.sessieId);
    return { soort: "gewijzigd" };
  });
  omg.naMail?.();
  return resultaat;
}

async function nieuwWachtwoord(db: Database, account: Accountrij, hash: string, apparaat: string): Promise<void> {
  await db.execute(sql`
    update account set wachtwoord_hash = ${hash}, wachtwoord_gewijzigd_op = now() where id = ${account.id}`);
  // S34: na wijzigen van het wachtwoord vervalt "dit apparaat onthouden".
  await vergeetApparaten(db, account.id);
  const mail = e05Beveiligingsmelding({
    club: await afzenderclubVoorAccount(db, account),
    voornaam: account.voornaam,
    wijziging: "wachtwoord_gewijzigd",
    tijd: new Date(),
    apparaat,
    andereApparatenUitgelogd: true,
  });
  await zetInWachtrij(db, mail, account.email);
}

/**
 * Bij handelingen in S21 die het huidige wachtwoord vragen. Een fout telt mee voor de blokkade,
 * zodat iemand met een gestolen sessie het wachtwoord niet kan raden.
 */
export async function controleerHuidigWachtwoord(
  db: Database,
  account: Accountrij,
  wachtwoord: string,
  ip: string | null,
): Promise<{ soort: "goed" } | { soort: "huidig_onjuist"; resterend: number } | { soort: "geblokkeerd"; tot: Date }> {
  const standNu = () => standVoorEmail(db, account.email);
  const voor = await standNu();
  if (voor.geblokkeerdTot) return { soort: "geblokkeerd", tot: voor.geblokkeerdTot };
  if (account.wachtwoord_hash && (await controleerWachtwoordHash(account.wachtwoord_hash, wachtwoord))) {
    return { soort: "goed" };
  }
  await legPogingVast(db, { email: account.email, soort: "wachtwoord", gelukt: false, ip });
  const na = await standNu();
  if (na.geblokkeerdTot) return { soort: "geblokkeerd", tot: na.geblokkeerdTot };
  return { soort: "huidig_onjuist", resterend: na.resterend };
}
