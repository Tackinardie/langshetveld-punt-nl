/**
 * Wachtrij voor uitgaande e-mail (besluit A7).
 *
 * - Een mail wordt klaargezet in dezelfde transactie als de handeling: geen uitnodiging zonder mail
 *   en geen mail voor een handeling die is teruggedraaid.
 * - De verzender verstuurt met een maximum per uur (het mailpakket heeft een limiet) en probeert bij
 *   een storing opnieuw met oplopende tussenpozen, tot 24 uur na het klaarzetten.
 * - Een verstuurde mail wordt direct verwijderd, omdat hij een eenmalige link kan bevatten.
 * - Lukt het na 24 uur nog niet, dan vervalt de mail; bij E01 en E02 komt er een regel in het
 *   logboek van de club, zodat de clubbeheerder de uitnodiging opnieuw kan versturen.
 */
import { sql } from "drizzle-orm";
import type pg from "pg";
import { logboek, uitgaandeMail } from "../db/schema/index.js";
import { alsAuthVoorMail, alsClub, type Database } from "../db/verbinding.js";
import { foutregel } from "../logging.js";
import { logoVoorMail } from "../opslag/beeld.js";
import type { Opslag } from "../opslag/opslag.js";
import { metLogo } from "./opmaak.js";
import type { Mail } from "./sjablonen.js";
import type { Verzender } from "./verzender.js";

export const MAIL_OPGEVEN_NA_MS = 24 * 60 * 60 * 1000;

export async function zetInWachtrij(
  db: Database,
  mail: Mail,
  ontvanger: string,
  extra: { clubId?: string; uitnodigingId?: string } = {},
): Promise<void> {
  await db.insert(uitgaandeMail).values({
    soort: mail.soort,
    afzenderNaam: mail.afzendernaam,
    ontvanger,
    onderwerp: mail.onderwerp,
    html: mail.html,
    tekst: mail.tekst,
    logo: mail.logo,
    clubId: extra.clubId ?? null,
    uitnodigingId: extra.uitnodigingId ?? null,
  });
}

/** Wachttijd na de n-de mislukte poging: 1, 2, 4, 8 ... minuten, hoogstens een uur. */
export function wachttijdNaFout(pogingen: number): number {
  return Math.min(2 ** Math.max(pogingen - 1, 0), 60) * 60 * 1000;
}

type Rij = {
  id: string;
  soort: string;
  club_id: string | null;
  uitnodiging_id: string | null;
  afzender_naam: string;
  ontvanger: string;
  onderwerp: string;
  html: string;
  tekst: string;
  logo: string | null;
  pogingen: number;
  aangemaakt_op: Date;
};

export type Verzendresultaat = { verstuurd: number; mislukt: number; opgegeven: number; limietBereikt: boolean };

/**
 * Het clublogo voor in de mail (B6e). Is het intussen vervangen of niet te lezen, dan gaat de mail gewoon weg
 * met de initialen van de club: een logo mag een uitnodiging nooit tegenhouden.
 */
export async function leesLogo(
  sleutel: string | null,
  opties: { opslag?: Opslag; log?: (bericht: string, gegevens?: object) => void },
): Promise<Buffer | null> {
  if (!sleutel || !opties.opslag) return null;
  try {
    const inhoud = await opties.opslag.lees(sleutel);
    return inhoud ? await logoVoorMail(inhoud) : null;
  } catch (fout) {
    opties.log?.("Clublogo niet in de e-mail gezet", { fout: foutregel(fout) });
    return null;
  }
}

/**
 * Verstuurt wat klaarstaat, tot het maximum per uur of tot `maxPerRonde`. Veilig bij meerdere
 * containers tegelijk: elke mail wordt met FOR UPDATE SKIP LOCKED door één verzender opgepakt.
 */
export async function verstuurWachtrij(
  pool: pg.Pool,
  verzender: Verzender,
  opties: { maxPerUur: number; maxPerRonde?: number; opslag?: Opslag; log?: (bericht: string, gegevens?: object) => void },
): Promise<Verzendresultaat> {
  const resultaat: Verzendresultaat = { verstuurd: 0, mislukt: 0, opgegeven: 0, limietBereikt: false };
  const maxPerRonde = opties.maxPerRonde ?? 50;
  const teLoggen: { clubId: string; uitnodigingId: string | null; soort: string }[] = [];

  for (let i = 0; i < maxPerRonde; i++) {
    const doorgaan = await alsAuthVoorMail(pool, async (db) => {
      const teller = await db.execute<{ aantal: number }>(
        sql`select aantal from mailteller where uur = date_trunc('hour', now())`,
      );
      if ((teller.rows[0]?.aantal ?? 0) >= opties.maxPerUur) {
        resultaat.limietBereikt = true;
        return false;
      }
      const rijen = await db.execute<Rij>(sql`
        select id, soort, club_id, uitnodiging_id, afzender_naam, ontvanger, onderwerp, html, tekst, logo, pogingen, aangemaakt_op
        from uitgaande_mail
        where volgende_poging_op <= now()
        order by aangemaakt_op
        limit 1
        for update skip locked`);
      const mail = rijen.rows[0];
      if (!mail) return false;

      const logo = await leesLogo(mail.logo, opties);
      try {
        await verzender.verstuur({
          afzenderNaam: mail.afzender_naam,
          aan: mail.ontvanger,
          onderwerp: mail.onderwerp,
          html: logo ? metLogo(mail.html) : mail.html,
          tekst: mail.tekst,
          ...(logo ? { logo } : {}),
        });
        await db.execute(sql`delete from uitgaande_mail where id = ${mail.id}`);
        await db.execute(sql`
          insert into mailteller (uur, aantal) values (date_trunc('hour', now()), 1)
          on conflict (uur) do update set aantal = mailteller.aantal + 1`);
        resultaat.verstuurd += 1;
      } catch (fout) {
        const melding = foutregel(fout);
        const pogingen = mail.pogingen + 1;
        if (Date.now() - new Date(mail.aangemaakt_op).getTime() >= MAIL_OPGEVEN_NA_MS) {
          await db.execute(sql`delete from uitgaande_mail where id = ${mail.id}`);
          resultaat.opgegeven += 1;
          opties.log?.("E-mail na 24 uur niet bezorgd", { soort: mail.soort, fout: melding });
          if (mail.club_id) teLoggen.push({ clubId: mail.club_id, uitnodigingId: mail.uitnodiging_id, soort: mail.soort });
        } else {
          await db.execute(sql`
            update uitgaande_mail
            set pogingen = ${pogingen}, laatste_fout = ${melding.slice(0, 500)},
                volgende_poging_op = now() + ${`${wachttijdNaFout(pogingen)} milliseconds`}::interval
            where id = ${mail.id}`);
          resultaat.mislukt += 1;
          opties.log?.("E-mail versturen mislukt, later opnieuw", { soort: mail.soort, pogingen, fout: melding });
        }
      }
      return true;
    });
    if (!doorgaan) break;
  }

  for (const r of teLoggen) {
    await alsClub(pool, { clubId: r.clubId }, (db) =>
      db.insert(logboek).values({
        clubId: r.clubId,
        kanaal: "systeem",
        actie: "mail_niet_bezorgd",
        objecttype: "uitnodiging",
        objectId: r.uitnodigingId,
        referentie: r.soort,
      }),
    );
  }
  return resultaat;
}
