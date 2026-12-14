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
