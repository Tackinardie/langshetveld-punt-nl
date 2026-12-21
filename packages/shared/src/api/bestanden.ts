/** Bestanden uploaden (besluit B6): clublogo, profielfoto's en de achtergrond van de plattegrond. */
import { z } from "zod";

/** Maximale grootte per soort bestand (4.1, S08, S30). */
export const MAX_BESTAND = {
  logo: 2 * 1024 * 1024,
  profielfoto: 2 * 1024 * 1024,
  plattegrond: 5 * 1024 * 1024,
} as const;

/** Toegestane typen; de API controleert daarnaast de inhoud zelf. */
export const BEELDTYPEN = {
  logo: ["image/png", "image/jpeg", "image/svg+xml"],
  profielfoto: ["image/png", "image/jpeg"],
  plattegrond: ["image/png", "image/jpeg"],
} as const;

/**
 * Het gekozen uitsnedevak (B6a), in pixels van de afbeelding zoals die rechtop staat.
 * Zonder uitsnede neemt de API het grootste vierkant in het midden.
 */
export const uitsnede = z
  .object({
    x: z.coerce.number().int().min(0),
    y: z.coerce.number().int().min(0),
    grootte: z.coerce.number().int().min(16),
  })
  .strict();
export type Uitsnede = z.infer<typeof uitsnede>;

const uitsnedeVelden = {
  x: z.coerce.number().int().min(0).optional(),
  y: z.coerce.number().int().min(0).optional(),
  grootte: z.coerce.number().int().min(16).optional(),
};
const samen = (q: { x?: number; y?: number; grootte?: number }) =>
  [q.x, q.y, q.grootte].every((w) => w === undefined) || [q.x, q.y, q.grootte].every((w) => w !== undefined);
const SAMEN = { message: "Geef x, y en grootte samen mee, of geen van drieën" };

export const uitsnedeQuery = z.object(uitsnedeVelden).strict().refine(samen, SAMEN);
/** Staf (S19): de schermen sturen het gekozen seizoen mee, voor het antwoord met de rollen van dat seizoen. */
export const uitsnedeSeizoenQuery = z
  .object({ ...uitsnedeVelden, seizoen: z.uuid().optional() })
  .strict()
  .refine(samen, SAMEN);
