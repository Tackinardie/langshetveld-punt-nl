import { z } from "zod";

/** Een seizoen heet "2026-2027": twee opeenvolgende jaren. */
export const seizoenNaamSchema = z
  .string()
  .regex(/^\d{4}-\d{4}$/, "Gebruik de vorm 2026-2027")
  .refine((s) => {
    const [a, b] = s.split("-").map(Number);
    return a !== undefined && b === a + 1;
  }, "Het tweede jaar volgt direct op het eerste");

/**
 * Leeftijdsklasse (O7 t/m O19) van een speler in een seizoen.
 * Rekenregel: tweede jaar van het seizoen min het geboortejaar.
 * Bijvoorbeeld: geboortejaar 2015 in seizoen 2026-2027 → 2027 - 2015 = 12 → O12.
 */
export function leeftijdsklasse(geboortejaar: number, seizoen: string): number {
  const eindjaar = Number(seizoen.slice(5, 9));
  return eindjaar - geboortejaar;
}

/**
 * Besluit D5 en 4.6: een speler is volwassen als startjaar van het seizoen − geboortejaar ≥ 18.
 * Bepaalt of de contacten van de speler Contactpersonen of Noodcontacten heten.
 */
export function isVolwassen(geboortejaar: number, seizoen: string): boolean {
  const startjaar = Number(seizoen.slice(0, 4));
  return startjaar - geboortejaar >= 18;
}

/** S14 en S15: de leeftijdscategorie van een speler in een seizoen: O7 t/m O19, daarna Senioren. */
export function leeftijdscategorie(geboortejaar: number, seizoen: string): string {
  const lk = leeftijdsklasse(geboortejaar, seizoen);
  return lk > 19 ? "Senioren" : `O${lk}`;
}
