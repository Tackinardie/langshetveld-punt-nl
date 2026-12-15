/** Bouwstenen voor de schema's van de API (besluit B3). */
import { z } from "zod";

export const uuid = () => z.uuid();
/** Datum als JJJJ-MM-DD. */
export const datum = () => z.iso.date();
/** Tijdstip in ISO 8601 met tijdzone. */
export const tijdstip = () => z.iso.datetime({ offset: true });
/** Tijd van de dag als UU:MM. */
export const tijd = () => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Gebruik de vorm 17:30");

/** Tekst die wordt ingekort; een lege tekst wordt leeg (null) bij velden die niet verplicht zijn. */
export const tekst = (max: number) => z.string().trim().min(1).max(max);
export const optioneleTekst = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((s) => (s === "" ? null : s));

/** Besluit B5: de versie van een object; een wijziging stuurt hem terug. */
export const versie = () => z.string().min(1).describe("Versie van het object; stuur terug bij wijzigen (B5)");

export const kleur = () => z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Gebruik een kleurcode als #1E4FA0");

/** Lijsten komen als { items: [...] } (B3). */
export const lijst = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) });

/** ?seizoen={seizoenId}; zonder parameter het actieve seizoen (B3). */
export const seizoenQuery = z.object({ seizoen: z.uuid().optional() });

export const foutantwoord = z
  .object({
    fout: z.string(),
    melding: z.string(),
    velden: z.array(z.object({ veld: z.string(), code: z.string(), melding: z.string() })).optional(),
  })
  .loose();
