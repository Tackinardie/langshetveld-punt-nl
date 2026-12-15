/**
 * Besluit B5: gelijktijdig wijzigen. De versie van een object is het tijdstip van de laatste wijziging
 * (gewijzigd_op) in microseconden. Een wijziging stuurt de versie terug; is het object intussen door
 * iemand anders gewijzigd, dan volgt 409 gewijzigd_door_ander met de actuele gegevens.
 */
import { sql, type AnyColumn, type SQL } from "drizzle-orm";
import { ApiFout } from "./fout.js";

/** De versie als tekst, voor in een select. */
export function versieVan(kolom: AnyColumn | SQL): SQL<string> {
  return sql<string>`((extract(epoch from ${kolom}) * 1000000)::bigint)::text`;
}

export type Wijziging = { veld: string; oud: unknown; nieuw: unknown };

function gelijk(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** De velden uit `nieuw` die echt anders zijn dan in `oud`. */
export function verschillen<T extends Record<string, unknown>>(oud: T, nieuw: Partial<T>): Wijziging[] {
  return Object.entries(nieuw)
    .filter(([k, v]) => v !== undefined && !gelijk(oud[k], v))
    .map(([veld, v]) => ({ veld, oud: oud[veld] ?? null, nieuw: v ?? null }));
}

/** Alleen de gewijzigde velden (B5b). */
export function alleenGewijzigd<T extends Record<string, unknown>>(oud: T, nieuw: Partial<T>): Partial<T> {
  return Object.fromEntries(verschillen(oud, nieuw).map((w) => [w.veld, w.nieuw])) as Partial<T>;
}

/**
 * Controleert de meegestuurde versie tegen de huidige (die met FOR UPDATE is gelezen).
 * Bij verschil: 409 met de actuele gegevens.
 */
export function controleerVersie(huidig: { versie: string }, meegestuurd: string, actueel: unknown): void {
  if (huidig.versie !== meegestuurd) throw new ApiFout(409, "gewijzigd_door_ander", { actueel });
}
