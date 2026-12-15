/**
 * Uitnodiging openen en account activeren (S02, besluit D2).
 *
 * De uitnodiging is alleen de activatiesleutel: account, staflid en rollen bestaan al. De sleutel
 * staat in de link van E01; de database bewaart alleen de hash (hashSleutel).
 */
import { controleerWachtwoord, type WachtwoordFout } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { logboek } from "../db/schema/index.js";
import { alsAuth, zetAccount, type Database } from "../db/verbinding.js";
import { accountBijId, contexten, mailrollen } from "./account.js";
import { hashSleutel, hashWachtwoord } from "./geheimen.js";
import { inloggenNaWachtwoord, type Inlogresultaat, type Verzoekgegevens } from "./inloggen.js";
import type { AuthOmgeving } from "./omgeving.js";

type Uitnodigingrij = {
  id: string;
  club_id: string;
  staflid_id: string;
  soort: string;
  status: string;
  verloopt_op: Date | null;
  nieuwe_aanvraag_op: Date | null;
};

export type Uitnodigingstoestand =
  | { status: "onbekend" }
  | { status: "gebruikt" }
  | { status: "verlopen" }
  | {
      status: "geldig";
      email: string;
      voornaam: string;
      achternaam: string;
      club: { naam: string; kleur1: string | null; kleur2: string | null; kleur3: string | null };
      rollen: { rol: string; bij?: string | null }[];
    };

/** Zoekt de uitnodiging bij een sleutel en zet het bijbehorende account in de context. */
async function zoek(db: Database, sleutel: string) {
  const hash = hashSleutel(sleutel);
  const r = await db.execute<{ account_id: string | null }>(sql`select uitnodiging_account(${hash}) as account_id`);
  const accountId = r.rows[0]?.account_id;
  if (!accountId) return null;
  await zetAccount(db, accountId);
  const u = await db.execute<Uitnodigingrij>(sql`
    select id, club_id, staflid_id, soort, status, verloopt_op, nieuwe_aanvraag_op
    from uitnodiging where token_hash = ${hash}`);
  const account = await accountBijId(db, accountId);
  const uitnodiging = u.rows[0];
  return uitnodiging && account ? { uitnodiging, account } : null;
}

function toestand(u: Uitnodigingrij, accountStatus: string): "onbekend" | "gebruikt" | "verlopen" | "geldig" {
  if (u.status === "ingetrokken" || u.status === "gepland") return "onbekend";
  if (u.status === "geaccepteerd" || accountStatus === "actief") return "gebruikt";
  if (u.status === "verlopen" || (u.verloopt_op && new Date(u.verloopt_op) <= new Date())) return "verlopen";
  return "geldig";
}

export async function uitnodigingBekijken(omg: AuthOmgeving, sleutel: string): Promise<Uitnodigingstoestand> {
  return alsAuth(omg.pool, null, async (db) => {
    const gevonden = await zoek(db, sleutel);
    if (!gevonden) return { status: "onbekend" };
    const { uitnodiging, account } = gevonden;
    const t = toestand(uitnodiging, account.status);
    if (t !== "geldig") return { status: t };
    const ctx = (await contexten(db)).find((c) => c.staflidId === uitnodiging.staflid_id);
    return {
      status: "geldig",
      email: account.email,
      voornaam: account.voornaam,
      achternaam: account.achternaam,
      club: {
        naam: ctx?.club.naam ?? "",
        kleur1: ctx?.club.kleur1 ?? null,
        kleur2: ctx?.club.kleur2 ?? null,
        kleur3: ctx?.club.kleur3 ?? null,
      },
      rollen: ctx ? mailrollen(ctx) : [],
    };
  });
}

export type Activeerresultaat =
  | { soort: "onbekend" }
  | { soort: "gebruikt" }
  | { soort: "verlopen" }
  | { soort: "geen_akkoord" }
  | { soort: "wachtwoord_ongeldig"; fouten: WachtwoordFout[] }
  | Inlogresultaat;

/** S02: account activeren. Daarna is de gebruiker ingelogd; clubbeheerders gaan verplicht naar S04. */
export async function activeren(
  omg: AuthOmgeving,
  p: { sleutel: string; voornaam: string; achternaam: string; wachtwoord: string; akkoord: boolean } & Verzoekgegevens,
): Promise<Activeerresultaat> {
  if (!p.akkoord) return { soort: "geen_akkoord" };
  const hash = await hashWachtwoord(p.wachtwoord);
  return alsAuth(omg.pool, null, async (db) => {
    const gevonden = await zoek(db, p.sleutel);
    if (!gevonden) return { soort: "onbekend" };
    const { uitnodiging, account } = gevonden;
    const t = toestand(uitnodiging, account.status);
    if (t !== "geldig") return t === "onbekend" ? { soort: "onbekend" } : t === "gebruikt" ? { soort: "gebruikt" } : { soort: "verlopen" };

    const fouten = controleerWachtwoord(p.wachtwoord, account.email);
    if (fouten.length) return { soort: "wachtwoord_ongeldig", fouten };

    const bijgewerkt = await db.execute(sql`
      update account set voornaam = ${p.voornaam.trim()}, achternaam = ${p.achternaam.trim()}, status = 'actief',
        wachtwoord_hash = ${hash}, wachtwoord_gewijzigd_op = now(), voorwaarden_akkoord_op = now()
      where id = ${account.id} and status = 'niet_geactiveerd'
      returning id`);
    if (bijgewerkt.rows.length === 0) return { soort: "gebruikt" };

    // Alle openstaande activatie-uitnodigingen van dit account zijn hiermee gebruikt (ook van andere clubs).
    const geaccepteerd = await db.execute<{ id: string; club_id: string; staflid_id: string; status: string }>(sql`
      update uitnodiging u set status = 'geaccepteerd'
      from (select id, status from uitnodiging) oud
      where oud.id = u.id and u.soort = 'activatie' and u.status in ('verstuurd', 'verlopen')
        and u.staflid_id in (select s.id from staflid s where s.account_id = ${account.id})
      returning u.id, u.club_id, u.staflid_id, oud.status`);
    for (const u of geaccepteerd.rows) {
      await db.insert(logboek).values({
        clubId: u.club_id,
        actorStaflidId: u.staflid_id,
        kanaal: "beheermodule",
        actie: "gewijzigd",
        objecttype: "uitnodiging",
        objectId: u.id,
        staflidId: u.staflid_id,
        wijzigingen: [{ veld: "status", oud: u.status, nieuw: "geaccepteerd" }],
      });
    }

    const actief = (await accountBijId(db, account.id))!;
    return inloggenNaWachtwoord(db, actief, p, "wachtwoord");
  });
}

/**
 * S02, link verlopen: "Vraag een nieuwe uitnodiging aan" zet bij de clubbeheerder het signaal
 * Uitnodiging verlopen op Overzicht. Een tweede aanvraag binnen 24 uur geeft geen nieuw signaal.
 */
export async function nieuweUitnodigingAanvragen(omg: AuthOmgeving, sleutel: string): Promise<"aangevraagd" | "niet_verlopen" | "onbekend"> {
  return alsAuth(omg.pool, null, async (db) => {
    const gevonden = await zoek(db, sleutel);
    if (!gevonden) return "onbekend";
    const t = toestand(gevonden.uitnodiging, gevonden.account.status);
    if (t === "onbekend") return "onbekend";
    if (t !== "verlopen") return "niet_verlopen";
    await db.execute(sql`
      update uitnodiging set nieuwe_aanvraag_op = now()
      where id = ${gevonden.uitnodiging.id}
        and (nieuwe_aanvraag_op is null or nieuwe_aanvraag_op < now() - interval '24 hours')`);
    return "aangevraagd";
  });
}
