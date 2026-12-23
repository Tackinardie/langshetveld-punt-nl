/**
 * Logboek (S22, API-02, D6, B4). De API schrijft per wijziging één regel met de gewijzigde velden.
 * Namen van spelers en stafleden komen er nooit in (D6); die staan als verwijzing in speler_id of staflid_id.
 */
import type { LogboekActie, LogboekObject } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import * as s from "../db/schema/index.js";
import type { Database } from "../db/verbinding.js";
import type { Wijziging } from "./versie.js";

export type Logregel = {
  actie: LogboekActie;
  objecttype: LogboekObject;
  objectId?: string | null;
  /** Alleen bij objecten zonder persoonsgegevens (team, seizoen, veld, …). */
  objectnaam?: string | null;
  spelerId?: string | null;
  staflidId?: string | null;
  wijzigingen?: Wijziging[] | null;
  /** S17: regels die bij een import horen. */
  importId?: string | null;
  /**
   * Standaard het kanaal uit de transactie (app.kanaal, gezet bij platformbeheer, B12), anders de
   * beheermodule; de nachtelijke taak schrijft als systeem (D7).
   */
  kanaal?: "beheermodule" | "systeem" | "ai_koppeling";
  /** Een korte toelichting zonder namen, bijvoorbeeld wat er via de MCP-koppeling is gelezen. */
  referentie?: string | null;
};

/** Schrijft een regel met het staflid uit de context als actor, via de beheermodule. */
export async function log(db: Database, r: Logregel): Promise<void> {
  if (r.actie === "gewijzigd" && r.wijzigingen && r.wijzigingen.length === 0) return;
  await db.insert(s.logboek).values({
    clubId: sql`huidige_club()`,
    actorStaflidId: sql`huidig_staflid()`,
    kanaal: r.kanaal ?? sql`coalesce(nullif(current_setting('app.kanaal', true), ''), 'beheermodule')`,
    actie: r.actie,
    objecttype: r.objecttype,
    objectId: r.objectId ?? null,
    objectnaam: r.objectnaam ?? null,
    spelerId: r.spelerId ?? null,
    staflidId: r.staflidId ?? null,
    wijzigingen: r.wijzigingen ?? null,
    importId: r.importId ?? null,
    referentie: r.referentie ?? null,
  });
}
