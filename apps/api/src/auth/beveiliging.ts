/**
 * Mijn profiel, beveiliging (S04, S21): tweestapsverificatie instellen en uitzetten, herstelcodes,
 * e-mailadres wijzigen (E04) en overal uitloggen. Plus het eigen account en de contextkeuze (S05).
 */
import type { Diploma, EigenGegevensWijzigen } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { linkOfNull } from "../opslag/opslag.js";
import { alsAuth, zetAccount, type Database } from "../db/verbinding.js";
import { e04EmailBevestigen, e05Beveiligingsmelding, type Beveiligingswijziging } from "../mail/sjablonen.js";
import { zetInWachtrij } from "../mail/wachtrij.js";
import {
  accountBijEmail,
  accountBijId,
  afzenderclubVoorAccount,
  contexten,
  tweestapVerplicht,
  type Accountrij,
  type Clubcontext,
} from "./account.js";
import {
  HERSTELCODES_AANTAL,
  hashHerstelcode,
  hashSleutel,
  maakHerstelcode,
  maakSleutel,
  ontsleutel,
  versleutel,
} from "./geheimen.js";
import type { AuthOmgeving } from "./omgeving.js";
import { vergeetApparaten, verwijderSessies, sessiesVanAccount, type Sessieoverzicht } from "./sessies.js";
import { controleerCode, maakTweestapGeheim, otpauthAdres } from "./tweestap.js";
import { legPogingVast, standVoorEmail } from "./inloggen.js";
import { controleerHuidigWachtwoord } from "./wachtwoord.js";

/** S21/E04: de bevestigingslink is 24 uur geldig. */
export const EMAILLINK_GELDIG_MS = 24 * 60 * 60 * 1000;

async function meld(db: Database, account: Accountrij, wijziging: Beveiligingswijziging, apparaat: string | null, aan = account.email, extra: { nieuwEmail?: string } = {}) {
  const mail = e05Beveiligingsmelding({
    club: await afzenderclubVoorAccount(db, account),
    voornaam: account.voornaam,
    wijziging,
    tijd: new Date(),
    apparaat,
    ...extra,
  });
  await zetInWachtrij(db, mail, aan);
}

// --- Eigen account en contextkeuze (S05, S21) ---------------------------------------------------

export type Ik = {
  account: {
    id: string;
    email: string;
    voornaam: string;
    achternaam: string;
    telefoon: string | null;
    diplomas: Diploma[];
    diplomaToelichting: string | null;
    /** Tijdelijke link (B6e). */
    profielfoto: string | null;
    wachtwoordGewijzigdOp: string | null;
    isPlatformbeheerder: boolean;
  };
  tweestap: { actief: boolean; verplicht: boolean; herstelcodesOver: number };
  /** Besluit A5 punt 3: zolang dit waar is, werkt alleen het instellen van tweestapsverificatie. */
  tweestapInstellenVereist: boolean;
  /** S21: het nieuwe e-mailadres dat nog moet worden bevestigd. */
  emailInBehandeling: string | null;
  contexten: Clubcontext[];
  laatsteKeuze: { staflidId: string } | { platform: true } | null;
};

export async function ik(omg: AuthOmgeving, accountId: string): Promise<Ik> {
  return alsAuth(omg.pool, accountId, async (db) => {
    const a = (await accountBijId(db, accountId))!;
    const verplicht = await tweestapVerplicht(db, a);
    const codes = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from herstelcode where account_id = ${accountId} and gebruikt_op is null`);
    const email = await db.execute<{ nieuw_email: string }>(sql`
      select nieuw_email from account_token
      where account_id = ${accountId} and soort = 'email_bevestigen' and gebruikt_op is null and verloopt_op > now()
      order by aangemaakt_op desc limit 1`);
    const ctx = await contexten(db);
    const extra = (
      await db.execute<{
        telefoon: string | null;
        diplomas: Diploma[];
        diploma_toelichting: string | null;
        profielfoto: string | null;
        wachtwoord_gewijzigd_op: Date | null;
      }>(sql`
        select telefoon, diplomas, diploma_toelichting, profielfoto, wachtwoord_gewijzigd_op from account where id = ${accountId}`)
    ).rows[0]!;
    const laatsteKeuze =
      a.laatste_keuze_platform && a.is_platformbeheerder
        ? ({ platform: true } as const)
        : a.laatste_staflid_id && ctx.some((c) => c.staflidId === a.laatste_staflid_id)
          ? { staflidId: a.laatste_staflid_id }
          : null;
    return {
      account: {
        id: a.id,
        email: a.email,
        voornaam: a.voornaam,
        achternaam: a.achternaam,
        telefoon: extra.telefoon,
        diplomas: extra.diplomas,
        diplomaToelichting: extra.diploma_toelichting,
        profielfoto: await linkOfNull(omg.opslag, extra.profielfoto),
        wachtwoordGewijzigdOp: extra.wachtwoord_gewijzigd_op ? new Date(extra.wachtwoord_gewijzigd_op).toISOString() : null,
        isPlatformbeheerder: a.is_platformbeheerder,
      },
      tweestap: { actief: !!a.tweestap_geheim, verplicht, herstelcodesOver: codes.rows[0]?.n ?? 0 },
      tweestapInstellenVereist: verplicht && !a.tweestap_geheim,
      emailInBehandeling: email.rows[0]?.nieuw_email ?? null,
      // Het logo als tijdelijke link (B6e), niet de sleutel in de bucket.
      contexten: await Promise.all(
        ctx.map(async (c) => ({ ...c, club: { ...c.club, logo: await linkOfNull(omg.opslag, c.club.logo) } })),
      ),
      laatsteKeuze,
    };
  });
}

/** S21 Mijn gegevens: naam, telefoon en diploma's van het eigen account. */
export async function eigenGegevensWijzigen(omg: AuthOmgeving, accountId: string, w: EigenGegevensWijzigen): Promise<void> {
  await alsAuth(omg.pool, accountId, async (db) => {
    const a = (await accountBijId(db, accountId))!;
    await db.execute(sql`
      update account set
        voornaam = ${w.voornaam ?? a.voornaam},
        achternaam = ${w.achternaam ?? a.achternaam},
        telefoon = case when ${w.telefoon !== undefined} then ${w.telefoon ?? null} else telefoon end,
        diplomas = case when ${w.diplomas !== undefined} then array(select jsonb_array_elements_text(${JSON.stringify(w.diplomas ?? [])}::jsonb)) else diplomas end,
        diploma_toelichting = case when ${w.diplomaToelichting !== undefined} then ${w.diplomaToelichting ?? null} else diploma_toelichting end
      where id = ${accountId}`);
  });
}

/** S21: de eigen profielfoto zetten (sleutel in de bucket) of wissen; geeft de vorige sleutel terug. */
export async function eigenProfielfotoZetten(omg: AuthOmgeving, accountId: string, sleutel: string | null): Promise<string | null> {
  return alsAuth(omg.pool, accountId, async (db) => {
    const oud = (await db.execute<{ profielfoto: string | null }>(sql`select profielfoto from account where id = ${accountId}`)).rows[0]?.profielfoto ?? null;
    if (oud !== sleutel) await db.execute(sql`update account set profielfoto = ${sleutel} where id = ${accountId}`);
    return oud;
  });
}

/** S21: één andere sessie van het eigen account uitloggen. */
export async function sessieUitloggen(omg: AuthOmgeving, accountId: string, huidig: string, id: string): Promise<boolean> {
  return alsAuth(omg.pool, accountId, async (db) => {
    const r = await db.execute(sql`
      delete from sessie where id = ${id} and account_id = ${accountId} and id <> ${huidig} returning id`);
    return r.rows.length > 0;
  });
}

/** Besluit A5: of het account eerst tweestapsverificatie moet instellen. */
export async function moetTweestapInstellen(omg: AuthOmgeving, accountId: string): Promise<boolean> {
  return alsAuth(omg.pool, accountId, async (db) => {
    const a = await accountBijId(db, accountId);
    return !!a && !a.tweestap_geheim && (await tweestapVerplicht(db, a));
  });
}

/** S05: keuze onthouden voor de volgende keer. */
export async function kiesContext(
  omg: AuthOmgeving,
  accountId: string,
  keuze: { staflidId: string } | { platform: true },
): Promise<boolean> {
  return alsAuth(omg.pool, accountId, async (db) => {
    const a = (await accountBijId(db, accountId))!;
    if ("platform" in keuze) {
      if (!a.is_platformbeheerder) return false;
      await db.execute(sql`update account set laatste_keuze_platform = true, laatste_staflid_id = null where id = ${accountId}`);
      return true;
    }
    if (!(await contexten(db)).some((c) => c.staflidId === keuze.staflidId)) return false;
    await db.execute(sql`
      update account set laatste_staflid_id = ${keuze.staflidId}, laatste_keuze_platform = false where id = ${accountId}`);
    return true;
  });
}

/** Clubcontext voor /v1/clubs/:clubId (A8g): het actieve staflid van het account bij die club. */
export async function staflidBijClub(
  omg: AuthOmgeving,
  accountId: string,
  clubId: string,
): Promise<{ staflidId: string; clubrol: string } | null> {
  return alsAuth(omg.pool, accountId, async (db) => {
    const r = await db.execute<{ id: string; clubrol: string }>(sql`
      select s.id, s.clubrol from staflid s join club c on c.id = s.club_id
      where s.account_id = huidig_account() and s.club_id = ${clubId}::uuid and s.status = 'actief' and c.status = 'actief'`);
    const s = r.rows[0];
    return s ? { staflidId: s.id, clubrol: s.clubrol } : null;
  });
}

export async function sessies(omg: AuthOmgeving, accountId: string, huidig: string): Promise<Sessieoverzicht[]> {
  return alsAuth(omg.pool, accountId, (db) => sessiesVanAccount(db, accountId, huidig));
}

/** S21: overal uitloggen, ook hier; onthouden apparaten worden vergeten (S34). */
export async function overalUitloggen(omg: AuthOmgeving, accountId: string): Promise<void> {
  await alsAuth(omg.pool, accountId, async (db) => {
    await verwijderSessies(db, accountId);
    await vergeetApparaten(db, accountId);
  });
}

export async function uitloggen(omg: AuthOmgeving, accountId: string, sessieId: string): Promise<void> {
  await alsAuth(omg.pool, accountId, (db) => db.execute(sql`delete from sessie where id = ${sessieId}`));
}

// --- Tweestapsverificatie (S04) -----------------------------------------------------------------

/** S04 stap 1: een nieuw geheim voor de QR-code. Het oude blijft werken tot de eerste code is bevestigd. */
export async function tweestapStarten(omg: AuthOmgeving, accountId: string): Promise<{ geheim: string; otpauth: string }> {
  const geheim = maakTweestapGeheim();
  return alsAuth(omg.pool, accountId, async (db) => {
    const a = (await accountBijId(db, accountId))!;
    await db.execute(sql`update account set tweestap_nieuw_geheim = ${versleutel(omg.ring, geheim)} where id = ${accountId}`);
    return { geheim, otpauth: otpauthAdres(geheim, a.email, omg.tweestapUitgever) };
  });
}

async function nieuweHerstelcodesOpslaan(db: Database, omg: AuthOmgeving, accountId: string): Promise<string[]> {
  const codes = Array.from({ length: HERSTELCODES_AANTAL }, maakHerstelcode);
  await db.execute(sql`delete from herstelcode where account_id = ${accountId}`);
  for (const code of codes) {
    await db.execute(sql`
      insert into herstelcode (account_id, code_hash) values (${accountId}, ${hashHerstelcode(omg.herstelSleutel, code)})`);
  }
  return codes;
}

/**
 * S04 stap 2: zonder geldige code wordt de stap niet afgerond. Daarna 10 herstelcodes, die maar één
 * keer worden getoond. Opnieuw instellen vergeet onthouden apparaten (S34).
 */
export async function tweestapBevestigen(
  omg: AuthOmgeving,
  p: { accountId: string; code: string; apparaat: string },
): Promise<{ soort: "bevestigd"; herstelcodes: string[] } | { soort: "onjuist" } | { soort: "niet_gestart" }> {
  const resultaat = await alsAuth(omg.pool, p.accountId, async (db) => {
    const a = (await accountBijId(db, p.accountId))!;
    if (!a.tweestap_nieuw_geheim) return { soort: "niet_gestart" } as const;
    const geheim = ontsleutel(omg.ring, a.tweestap_nieuw_geheim);
    const vak = controleerCode(geheim, p.code, null);
    if (vak === null) return { soort: "onjuist" } as const;
    await db.execute(sql`
      update account set tweestap_geheim = tweestap_nieuw_geheim, tweestap_nieuw_geheim = null,
        tweestap_actief_sinds = now(), tweestap_laatste_tijdvak = ${vak}
      where id = ${p.accountId}`);
    await vergeetApparaten(db, p.accountId);
    const herstelcodes = await nieuweHerstelcodesOpslaan(db, omg, p.accountId);
    await meld(db, a, "tweestap_aangezet", p.apparaat);
    return { soort: "bevestigd", herstelcodes } as const;
  });
  omg.naMail?.();
  return resultaat;
}

type MetWachtwoord = { accountId: string; wachtwoord: string; ip: string | null; apparaat: string };
type Wachtwoordfout = { soort: "huidig_onjuist"; resterend: number } | { soort: "geblokkeerd"; tot: Date };

/** S21: uitzetten kan alleen als het niet verplicht is (besluit A5 punt 2). */
export async function tweestapUitzetten(
  omg: AuthOmgeving,
  p: MetWachtwoord,
): Promise<{ soort: "uitgezet" } | { soort: "verplicht" } | { soort: "niet_actief" } | Wachtwoordfout> {
  const resultaat = await alsAuth(omg.pool, p.accountId, async (db) => {
    const a = (await accountBijId(db, p.accountId))!;
    if (!a.tweestap_geheim) return { soort: "niet_actief" } as const;
    if (await tweestapVerplicht(db, a)) return { soort: "verplicht" } as const;
    const controle = await controleerHuidigWachtwoord(db, a, p.wachtwoord, p.ip);
    if (controle.soort !== "goed") return controle;
    await db.execute(sql`
      update account set tweestap_geheim = null, tweestap_nieuw_geheim = null, tweestap_actief_sinds = null,
        tweestap_laatste_tijdvak = null
      where id = ${p.accountId}`);
    await db.execute(sql`delete from herstelcode where account_id = ${p.accountId}`);
    await vergeetApparaten(db, p.accountId);
    await meld(db, a, "tweestap_uitgezet", p.apparaat);
    return { soort: "uitgezet" } as const;
  });
  omg.naMail?.();
  return resultaat;
}

/** S21: "Nieuwe herstelcodes maken"; de oude vervallen. */
export async function nieuweHerstelcodes(
  omg: AuthOmgeving,
  p: MetWachtwoord,
): Promise<{ soort: "gemaakt"; herstelcodes: string[] } | { soort: "niet_actief" } | Wachtwoordfout> {
  return alsAuth(omg.pool, p.accountId, async (db) => {
    const a = (await accountBijId(db, p.accountId))!;
    if (!a.tweestap_geheim) return { soort: "niet_actief" } as const;
    const controle = await controleerHuidigWachtwoord(db, a, p.wachtwoord, p.ip);
    if (controle.soort !== "goed") return controle;
    return { soort: "gemaakt", herstelcodes: await nieuweHerstelcodesOpslaan(db, omg, p.accountId) } as const;
  });
}

// --- E-mailadres wijzigen (S21, E04) ------------------------------------------------------------

/**
 * S21: het nieuwe adres moet worden bevestigd via E04; tot dan logt de gebruiker in met het oude
 * adres. Opnieuw versturen is dezelfde aanvraag nog eens; een eerdere link vervalt dan.
 */
export async function emailWijzigen(
  omg: AuthOmgeving,
  p: MetWachtwoord & { nieuwEmail: string },
): Promise<{ soort: "verstuurd" } | { soort: "zelfde" } | { soort: "in_gebruik" } | Wachtwoordfout> {
  const nieuw = p.nieuwEmail.trim();
  const resultaat = await alsAuth(omg.pool, p.accountId, async (db) => {
    const a = (await accountBijId(db, p.accountId))!;
    if (nieuw.toLowerCase() === a.email.toLowerCase()) return { soort: "zelfde" } as const;
    const controle = await controleerHuidigWachtwoord(db, a, p.wachtwoord, p.ip);
    if (controle.soort !== "goed") return controle;
    if (await accountBijEmail(db, nieuw)) return { soort: "in_gebruik" } as const;

    await db.execute(sql`
      delete from account_token where account_id = ${a.id} and soort = 'email_bevestigen' and gebruikt_op is null`);
    const sleutel = maakSleutel();
    await db.execute(sql`
      insert into account_token (account_id, soort, token_hash, nieuw_email, verloopt_op)
      values (${a.id}, 'email_bevestigen', ${hashSleutel(sleutel)}, ${nieuw},
              now() + ${`${EMAILLINK_GELDIG_MS} milliseconds`}::interval)`);
    const mail = e04EmailBevestigen({
      club: await afzenderclubVoorAccount(db, a),
      voornaam: a.voornaam,
      nieuwEmail: nieuw,
      oudEmail: a.email,
      url: `${omg.appUrl}/bevestigen/${sleutel}`,
    });
    await zetInWachtrij(db, mail, nieuw);
    return { soort: "verstuurd" } as const;
  });
  omg.naMail?.();
  return resultaat;
}

/** S21: "Wijziging annuleren". */
export async function emailWijzigingAnnuleren(omg: AuthOmgeving, accountId: string): Promise<void> {
  await alsAuth(omg.pool, accountId, (db) =>
    db.execute(sql`delete from account_token where account_id = ${accountId} and soort = 'email_bevestigen' and gebruikt_op is null`),
  );
}

/** E04: de link uit de mail. Werkt zonder ingelogd te zijn. Daarna E05 naar het oude adres. */
export async function emailBevestigen(
  omg: AuthOmgeving,
  sleutel: string,
): Promise<"bevestigd" | "verlopen" | "gebruikt" | "in_gebruik"> {
  const resultaat = await alsAuth(omg.pool, null, async (db) => {
    const r = await db.execute<{ id: string; account_id: string; nieuw_email: string; verloopt_op: Date; gebruikt_op: Date | null }>(sql`
      select id, account_id, nieuw_email, verloopt_op, gebruikt_op from account_token
      where token_hash = ${hashSleutel(sleutel)} and soort = 'email_bevestigen'`);
    const t = r.rows[0];
    if (!t) return "verlopen" as const;
    if (t.gebruikt_op) return "gebruikt" as const;
    if (new Date(t.verloopt_op) <= new Date()) return "verlopen" as const;
    await zetAccount(db, t.account_id);
    const a = (await accountBijId(db, t.account_id))!;
    const ander = await accountBijEmail(db, t.nieuw_email);
    if (ander && ander.id !== a.id) return "in_gebruik" as const;

    await db.execute(sql`update account_token set gebruikt_op = now() where id = ${t.id}`);
    await db.execute(sql`update account set email = ${t.nieuw_email} where id = ${a.id}`);
    await meld(db, a, "email_gewijzigd", null, a.email, { nieuwEmail: t.nieuw_email });
    return "bevestigd" as const;
  });
  omg.naMail?.();
  return resultaat;
}

/**
 * Een tweestapscode in een lopende sessie, voor handelingen met grote gevolgen (MCP-SLE-03). Een foute code
 * telt mee voor de blokkade (A4), zodat iemand met een gestolen sessie de code niet kan raden. Een code werkt
 * één keer: ook de code waarmee net is ingelogd, wordt geweigerd.
 */
export async function controleerTweestapcode(
  omg: AuthOmgeving,
  p: { accountId: string; code: string; ip: string | null },
): Promise<{ soort: "goed" } | { soort: "onjuist"; resterend: number } | { soort: "geblokkeerd"; tot: Date }> {
  return alsAuth(omg.pool, p.accountId, async (db) => {
    // Eén controle tegelijk per account, zodat dezelfde code niet twee keer kan gelden.
    await db.execute(sql`select 1 from account where id = ${p.accountId} for no key update`);
    const a = (await accountBijId(db, p.accountId))!;
    const voor = await standVoorEmail(db, a.email);
    if (voor.geblokkeerdTot) return { soort: "geblokkeerd", tot: voor.geblokkeerdTot };
    const vak = a.tweestap_geheim ? controleerCode(ontsleutel(omg.ring, a.tweestap_geheim), p.code, a.tweestap_laatste_tijdvak) : null;
    if (vak !== null) {
      await db.execute(sql`update account set tweestap_laatste_tijdvak = ${vak} where id = ${a.id}`);
      return { soort: "goed" };
    }
    await legPogingVast(db, { email: a.email, soort: "tweestap", gelukt: false, ip: p.ip });
    const na = await standVoorEmail(db, a.email);
    return na.geblokkeerdTot ? { soort: "geblokkeerd", tot: na.geblokkeerdTot } : { soort: "onjuist", resterend: na.resterend };
  });
}
