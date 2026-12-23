/**
 * Toegang met de clubsleutel van de MCP-koppeling (MCP-SLE-05 t/m 09). Los van wat de AI-app kan
 * (handelingen): komt er later toegang per persoon (vraag 25, besluit M1), dan verandert alleen deze module.
 */
import { AI_NIVEAU, AI_SLEUTEL_BEGIN, type AiNiveau } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { FUNCTIE_AI, SLEUTEL_GELDIG } from "../api/aikoppeling.js";
import { laadFuncties } from "../api/beheer.js";
import { hashSleutel } from "../auth/geheimen.js";
import type { AuthOmgeving } from "../auth/omgeving.js";
import { alsClub } from "../db/verbinding.js";

export type Toegang = {
  clubId: string;
  niveau: AiNiveau;
  functies: Set<string>;
  /** Kenmerk van deze sleutel (de hash), om dezelfde vraag te herkennen (MCP-LOG-02). */
  kenmerk: string;
};

/** Een bekende sleutel die niet mag, krijgt de reden; een onbekende sleutel krijgt niets te weten. */
export type Weigering = "onbekend" | "verlopen" | "niet_in_versie" | "uitgezet";

export const WEIGERING: Record<Weigering, { status: 401 | 403; melding: string }> = {
  onbekend: { status: 401, melding: "Deze clubsleutel werkt niet. Vraag de clubbeheerder om de juiste sleutel." },
  verlopen: { status: 401, melding: "Deze clubsleutel is verlopen. De clubbeheerder maakt een nieuwe in de beheermodule, bij Club › MCP-koppeling." },
  niet_in_versie: { status: 403, melding: "De MCP-koppeling zit niet in de versie van deze club." },
  uitgezet: { status: 403, melding: "De MCP-koppeling is nu niet beschikbaar. langshetveld.nl heeft haar uitgezet." },
};

const VORM = new RegExp(`^${AI_SLEUTEL_BEGIN}[A-Za-z0-9_-]{43}$`);

/** De sleutel uit "Authorization: Bearer …"; een verkeerde vorm komt niet bij de database. */
export function sleutelUitHeader(header: string | undefined): string | null {
  const m = /^Bearer +(\S+)$/i.exec(header ?? "");
  return m && VORM.test(m[1]!) ? m[1]! : null;
}

/**
 * Controleert de sleutel bij elk verzoek opnieuw in de database (MCP-SLE-05). De sleutel bepaalt de club; alles
 * daarna gebeurt binnen die club, met de clubscheiding van de database (MCP-SLE-07).
 */
export async function controleerSleutel(omg: AuthOmgeving, sleutel: string): Promise<{ toegang: Toegang } | { weigering: Weigering }> {
  const hash = hashSleutel(sleutel);
  return alsClub(omg.pool, {}, async (db) => {
    const c = await db.execute<{ club: string | null }>(sql`select ai_koppeling_club(${hash}) as club`);
    const clubId = c.rows[0]?.club;
    if (!clubId) return { weigering: "onbekend" };
    await db.execute(sql`select set_config('app.club_id', ${clubId}, true)`);
    const r = await db.execute<{ geldig: boolean; niveau: AiNiveau; actief: boolean }>(sql`
      select ${SLEUTEL_GELDIG} as geldig, k.niveau, c.status = 'actief' as actief
      from ai_koppeling k join club c on c.id = k.club_id
      where k.club_id = huidige_club() and k.sleutel_hash = ${hash}`);
    const k = r.rows[0];
    if (!k?.actief) return { weigering: "onbekend" };
    if (!omg.aiKoppeling.beschikbaar(clubId)) return { weigering: "uitgezet" };
    if (!k.geldig) return { weigering: "verlopen" };
    const functies = await laadFuncties(db);
    if (!functies.has(FUNCTIE_AI)) return { weigering: "niet_in_versie" };
    // MCP-BEH-04: laatst gebruikt, hoogstens één keer per minuut bijgewerkt.
    await db.execute(sql`
      update ai_koppeling set sleutel_gebruikt_op = now()
      where club_id = huidige_club() and sleutel_hash = ${hash}
        and (sleutel_gebruikt_op is null or sleutel_gebruikt_op < now() - interval '1 minute')`);
    return { toegang: { clubId, niveau: k.niveau, functies, kenmerk: hash } };
  });
}

/** Mag een sleutel met dit niveau deze handeling (MCP-GEB-02)? */
export const niveauMag = (sleutel: AiNiveau, nodig: AiNiveau) => AI_NIVEAU.indexOf(sleutel) >= AI_NIVEAU.indexOf(nodig);

/**
 * MCP-SLE-09: rem op mislukte pogingen per IP-adres. Een geldige sleutel telt nooit mee en wordt nooit
 * geweigerd: AI-apps verbinden vaak voor veel clubs vanaf dezelfde adressen. In het geheugen per container:
 * een sleutel heeft 256 bits, dus raden is ook zonder rem niet haalbaar.
 */
export function maakPogingenrem(max = 50, vensterMs = 60 * 60 * 1000, nu: () => number = Date.now) {
  const per = new Map<string, { aantal: number; tot: number }>();
  return {
    /** Telt een mislukte poging; geeft het aantal seconden wachten als het er te veel zijn. */
    mislukt(ip: string): number | null {
      const t = nu();
      if (per.size > 10_000) for (const [k, v] of per) if (v.tot <= t) per.delete(k);
      if (per.size > 10_000) per.clear();
      let p = per.get(ip);
      if (!p || p.tot <= t) per.set(ip, (p = { aantal: 0, tot: t + vensterMs }));
      p.aantal++;
      return p.aantal > max ? Math.ceil((p.tot - t) / 1000) : null;
    },
  };
}
