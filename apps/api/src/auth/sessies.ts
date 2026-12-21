/**
 * Sessies (besluiten A2 en A3) en onthouden apparaten (S34).
 *
 * - De browser krijgt een willekeurige sleutel; de database bewaart alleen de hash.
 * - Een sessie verloopt na 14 dagen zonder gebruik en uiterlijk 30 dagen na het inloggen.
 * - Voor een beheeraccount (platformbeheerder, clubbeheerder of technisch coördinator) na 30 minuten
 *   zonder gebruik en uiterlijk 12 uur na het inloggen (A3, aangepast op 21 december 2026). Dat wordt
 *   bij elk verzoek bepaald, zodat een nieuwe beheerrol direct geldt.
 * - Een sessie in de fase tweestap (wachtwoord goed, code nog nodig) is 10 minuten geldig en geeft
 *   alleen toegang tot het invoeren van de code.
 * - Na inloggen en na de tweestapscode komt er altijd een nieuwe sleutel.
 */
import { sql } from "drizzle-orm";
import type { SessieFase } from "@langshetveld/shared";
import type { Database } from "../db/verbinding.js";
import { zetAccount } from "../db/verbinding.js";
import { hashSleutel, maakSleutel } from "./geheimen.js";

export const SESSIE_ZONDER_GEBRUIK_MS = 14 * 24 * 60 * 60 * 1000;
export const SESSIE_MAXIMAAL_MS = 30 * 24 * 60 * 60 * 1000;
export const TWEESTAP_FASE_MS = 10 * 60 * 1000;
export const APPARAAT_ONTHOUDEN_MS = 30 * 24 * 60 * 60 * 1000;
/** Laatst gebruikt wordt hoogstens eens per 5 minuten bijgewerkt, om schrijven te beperken. */
export const BIJWERKEN_NA_MS = 5 * 60 * 1000;
export const BEHEER_ZONDER_GEBRUIK_MS = 30 * 60 * 1000;
export const BEHEER_MAXIMAAL_MS = 12 * 60 * 60 * 1000;
/** Bij beheeraccounts vaker bijwerken, zodat 30 minuten ook echt 30 minuten zonder gebruik is. */
export const BEHEER_BIJWERKEN_NA_MS = 60 * 1000;

type Duur = { zonderGebruik: number; maximaal: number; bijwerkenNa: number };
const GEWOON: Duur = { zonderGebruik: SESSIE_ZONDER_GEBRUIK_MS, maximaal: SESSIE_MAXIMAAL_MS, bijwerkenNa: BIJWERKEN_NA_MS };
const BEHEER: Duur = { zonderGebruik: BEHEER_ZONDER_GEBRUIK_MS, maximaal: BEHEER_MAXIMAAL_MS, bijwerkenNa: BEHEER_BIJWERKEN_NA_MS };
const ms = (n: number) => `${n} milliseconds`;

/**
 * Een beheeraccount kan de beheermodule of platformbeheer openen. Zet het account in de context van de
 * transactie (de inlogmodule mag alleen de stafleden van het eigen account lezen).
 */
async function sessieduur(db: Database, accountId: string): Promise<Duur> {
  await zetAccount(db, accountId);
  const r = await db.execute<{ beheer: boolean }>(sql`
    select (select is_platformbeheerder from account where id = ${accountId}::uuid)
        or exists (
             select 1 from staflid s join club c on c.id = s.club_id
             where s.account_id = ${accountId}::uuid and s.status = 'actief' and c.status = 'actief'
               and s.clubrol in ('clubbeheerder', 'technisch_coordinator')
           ) as beheer`);
  return r.rows[0]?.beheer ? BEHEER : GEWOON;
}

export type Sessie = {
  id: string;
  accountId: string;
  fase: SessieFase;
  aangemaaktOp: Date;
};

export async function maakSessie(
  db: Database,
  p: { accountId: string; fase: SessieFase; apparaat: string; ip: string | null },
): Promise<{ sleutel: string; id: string }> {
  const sleutel = maakSleutel();
  const duur = p.fase === "tweestap" ? TWEESTAP_FASE_MS : (await sessieduur(db, p.accountId)).zonderGebruik;
  const r = await db.execute<{ id: string }>(sql`
    insert into sessie (account_id, token_hash, fase, apparaat, ip_adres, verloopt_op)
    values (${p.accountId}, ${hashSleutel(sleutel)}, ${p.fase}, ${p.apparaat.slice(0, 200)}, ${p.ip}::inet,
            now() + ${`${duur} milliseconds`}::interval)
    returning id`);
  return { sleutel, id: r.rows[0]!.id };
}

/**
 * Zoekt de geldige sessie bij een sleutel. Werkt laatst gebruikt en de vervaldatum bij (A3):
 * 14 dagen na nu, maar nooit later dan 30 dagen na het inloggen; voor een beheeraccount 30 minuten
 * na nu en nooit later dan 12 uur na het inloggen. Een te oude sessie van een beheeraccount vervalt.
 */
export async function sessieBijSleutel(db: Database, sleutel: string): Promise<Sessie | null> {
  const r = await db.execute<{
    id: string;
    account_id: string;
    fase: SessieFase;
    aangemaakt_op: Date;
    stil_ms: number;
    leeftijd_ms: number;
  }>(sql`
    select id, account_id, fase, aangemaakt_op,
           extract(epoch from now() - laatst_gebruikt_op) * 1000 as stil_ms,
           extract(epoch from now() - aangemaakt_op) * 1000 as leeftijd_ms
    from sessie
    where token_hash = ${hashSleutel(sleutel)} and ingetrokken_op is null and verloopt_op > now()`);
  const s = r.rows[0];
  if (!s) return null;
  if (s.fase === "actief") {
    const duur = await sessieduur(db, s.account_id);
    if (Number(s.stil_ms) > duur.zonderGebruik || Number(s.leeftijd_ms) > duur.maximaal) {
      await db.execute(sql`update sessie set verloopt_op = now() where id = ${s.id}`);
      return null;
    }
    if (Number(s.stil_ms) > duur.bijwerkenNa) {
      await db.execute(sql`
        update sessie set laatst_gebruikt_op = now(),
          verloopt_op = least(now() + ${ms(duur.zonderGebruik)}::interval, aangemaakt_op + ${ms(duur.maximaal)}::interval)
        where id = ${s.id}`);
    }
  }
  return { id: s.id, accountId: s.account_id, fase: s.fase, aangemaaktOp: new Date(s.aangemaakt_op) };
}

export async function verwijderSessie(db: Database, id: string): Promise<void> {
  await db.execute(sql`delete from sessie where id = ${id}`);
}

/** Alle sessies van het account, behalve eventueel de huidige (nieuw wachtwoord, S21). */
export async function verwijderSessies(db: Database, accountId: string, behalve?: string): Promise<void> {
  if (behalve) await db.execute(sql`delete from sessie where account_id = ${accountId} and id <> ${behalve}`);
  else await db.execute(sql`delete from sessie where account_id = ${accountId}`);
}

export type Sessieoverzicht = { id: string; apparaat: string | null; laatstGebruiktOp: Date; aangemaaktOp: Date; huidig: boolean };

/** S21: actieve sessies (besluit A6: apparaat en browser, geen plaats). */
export async function sessiesVanAccount(db: Database, accountId: string, huidig: string): Promise<Sessieoverzicht[]> {
  const r = await db.execute<{ id: string; apparaat: string | null; laatst_gebruikt_op: Date; aangemaakt_op: Date }>(sql`
    select id, apparaat, laatst_gebruikt_op, aangemaakt_op from sessie
    where account_id = ${accountId} and fase = 'actief' and ingetrokken_op is null and verloopt_op > now()
    order by laatst_gebruikt_op desc`);
  return r.rows.map((s) => ({
    id: s.id,
    apparaat: s.apparaat,
    laatstGebruiktOp: new Date(s.laatst_gebruikt_op),
    aangemaaktOp: new Date(s.aangemaakt_op),
    huidig: s.id === huidig,
  }));
}

// --- Onthouden apparaten (S34) ----------------------------------------------------------------

export async function onthoudApparaat(db: Database, accountId: string): Promise<string> {
  const sleutel = maakSleutel();
  await db.execute(sql`
    insert into vertrouwd_apparaat (account_id, token_hash, verloopt_op)
    values (${accountId}, ${hashSleutel(sleutel)}, now() + ${`${APPARAAT_ONTHOUDEN_MS} milliseconds`}::interval)`);
  return sleutel;
}

export async function apparaatIsOnthouden(db: Database, accountId: string, sleutel: string | undefined): Promise<boolean> {
  if (!sleutel) return false;
  const r = await db.execute(sql`
    select 1 from vertrouwd_apparaat
    where account_id = ${accountId} and token_hash = ${hashSleutel(sleutel)}
      and ingetrokken_op is null and verloopt_op > now()`);
  return r.rows.length > 0;
}

/** S34: wachtwoord wijzigen, overal uitloggen of tweestap opnieuw instellen vergeet alle apparaten. */
export async function vergeetApparaten(db: Database, accountId: string): Promise<void> {
  await db.execute(sql`delete from vertrouwd_apparaat where account_id = ${accountId}`);
}
