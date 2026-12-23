/**
 * De voorstellen van de MCP-koppeling in de database (MCP-VST, S37): vervallen, wissen en opruimen, en wat er
 * over een speler in staat. Maken, tonen en goedkeuren staan in src/mcp/voorstellen.ts, bij de handelingen.
 *
 * Alle functies draaien binnen de club uit de context (alsClub).
 */
import { AI_VOORSTEL_WISSEN_DAGEN, type AiVervalreden, type AiVoorstelKort, type AiVoorstelRegel, type AiVoorstelStatus } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { Database } from "../db/verbinding.js";

/** Wat de clubbeheerder ziet; de naam van een bestaande speler is leeg en komt bij het tonen uit de speler zelf. */
export type Voorstelinhoud = {
  seizoen: string | null;
  kenmerken: string[];
  regels: AiVoorstelRegel[];
  links: { naam: string; pad: string }[];
};

/** Open en nog niet over de vervaldatum; de nachtelijke taak zet een verlopen voorstel op vervallen. */
export const VOORSTEL_OPEN = sql`(v.status = 'open' and v.vervalt_op > now())`;

export async function openVoorstellen(db: Database): Promise<AiVoorstelKort[]> {
  const r = await db.execute<{ id: string; titel: string; gemaakt: Date; vervalt: Date }>(sql`
    select v.id, v.titel, v.aangemaakt_op as gemaakt, v.vervalt_op as vervalt from ai_voorstel v
    where ${VOORSTEL_OPEN} order by v.aangemaakt_op, v.id`);
  return r.rows.map((x) => ({ id: x.id, titel: x.titel, gemaaktOp: new Date(x.gemaakt).toISOString(), vervaltOp: new Date(x.vervalt).toISOString() }));
}

/** MCP-BEH-05, MCP-BEH-06: alle open voorstellen vervallen. Geeft het aantal. */
export async function vervalVoorstellen(db: Database, reden: AiVervalreden): Promise<number> {
  const r = await db.execute(sql`
    update ai_voorstel set status = 'vervallen', vervalreden = ${reden}, afgehandeld_op = now()
    where status = 'open' and vervalt_op > now()`);
  return r.rowCount ?? 0;
}

/**
 * MCP-PRV-02: bij anonimiseren en verwijderen gaat de inhoud van elk voorstel met deze speler weg; een open
 * voorstel vervalt. Ook bewaarde antwoorden met deze speler gaan weg.
 */
export async function wisVoorstellenVan(db: Database, spelerId: string): Promise<void> {
  await db.execute(sql`
    update ai_voorstel set invoer = null, inhoud = null, speler_ids = '{}',
      vervalreden = case when status = 'open' then 'privacy' else vervalreden end,
      afgehandeld_op = coalesce(afgehandeld_op, now()),
      status = case when status = 'open' then 'vervallen' else status end
    where ${spelerId}::uuid = any(speler_ids)`);
  await db.execute(sql`delete from ai_wijziging where ${spelerId}::uuid = any(speler_ids)`);
}

/** Nachtelijke taak (MCP-VST-04): verlopen voorstellen laten vervallen, oude inhoud en aanroepen wissen. */
export async function ruimVoorstellenOp(db: Database): Promise<number> {
  const verlopen = await db.execute(sql`
    update ai_voorstel set status = 'vervallen', vervalreden = 'verlopen', afgehandeld_op = vervalt_op
    where status = 'open' and vervalt_op <= now()`);
  const gewist = await db.execute(sql`
    update ai_voorstel set invoer = null, inhoud = null, speler_ids = '{}'
    where status <> 'open' and inhoud is not null
      and afgehandeld_op < now() - make_interval(days => ${AI_VOORSTEL_WISSEN_DAGEN}::int)`);
  await db.execute(sql`delete from ai_wijziging where aangemaakt_op < now() - interval '24 hours'`);
  return (verlopen.rowCount ?? 0) + (gewist.rowCount ?? 0);
}

export const standTekst = (s: AiVoorstelRegel["nu"]) => [s.tekst, s.sub].filter(Boolean).join(" · ");

/** S23 Inzage (MCP-PRV-02): de regels over één speler in voorstellen waarvan de inhoud er nog is. */
export async function voorstellenOver(db: Database, spelerId: string) {
  const r = await db.execute<{ titel: string; status: AiVoorstelStatus; gemaakt: string; inhoud: Voorstelinhoud }>(sql`
    select titel, status, inhoud, to_char(aangemaakt_op at time zone 'Europe/Amsterdam', 'YYYY-MM-DD HH24:MI') as gemaakt
    from ai_voorstel where ${spelerId}::uuid = any(speler_ids) and inhoud is not null order by aangemaakt_op, id`);
  return r.rows.flatMap((v) =>
    v.inhoud.regels
      .filter((x) => x.object.id === spelerId)
      .map((x) => ({ Gevraagd: v.gemaakt, Voorstel: v.titel, Status: v.status, Wijziging: `${x.veld}: ${standTekst(x.nu)} → ${standTekst(x.wordt)}` })),
  );
}
