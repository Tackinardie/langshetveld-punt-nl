/** S17 Spelers importeren: de stappen 01–04, uitvoeren, voortgang en ongedaan maken (besluit B7). */
import { z } from "zod";
import { IMPORT_MAX_REGELS, IMPORT_STATUS } from "../keuzelijsten.js";
import { IMPORTVELD } from "../importregels.js";
import { tijdstip, uuid } from "./algemeen.js";

/** Stap 01: na uploaden de kolommen met een voorgesteld veld. */
export const importAnalyse = z.object({
  id: uuid(),
  bestandsnaam: z.string(),
  aantalRegels: z.number().int(),
  kolommen: z.array(
    z.object({
      index: z.number().int(),
      naam: z.string(),
      voorstel: z.enum(IMPORTVELD).nullable(),
      /** Alleen bij een herkende kolom: de eerste drie waarden, om de koppeling te controleren. */
      voorbeelden: z.array(z.string()),
    }),
  ),
});
export type ImportAnalyse = z.infer<typeof importAnalyse>;

export const importUploadQuery = z.object({
  bestandsnaam: z.string().trim().min(1).max(200),
});

/** De keuzes uit stap 02–04; bij controleren en bij uitvoeren gelijk. */
export const importKeuzes = z.strictObject({
  /** Stap 02: kolom (index) aan veld; niet genoemde kolommen worden overgeslagen en nooit gelezen. */
  kolommen: z
    .array(z.strictObject({ index: z.number().int().min(0).max(200), veld: z.enum(IMPORTVELD) }))
    .max(IMPORTVELD.length)
    .refine((k) => new Set(k.map((x) => x.veld)).size === k.length, { message: "Koppel elk veld aan hoogstens één kolom" })
    .refine((k) => new Set(k.map((x) => x.index)).size === k.length, { message: "Koppel elke kolom aan hoogstens één veld" }),
  /** Stap 03: regelnummers (zoals in het bestand, de kopregel is 1) die worden overgeslagen. */
  overslaan: z.array(z.number().int().min(2)).max(IMPORT_MAX_REGELS).default([]),
  /** Stap 04: een teamnaam uit het bestand aan een team, of null om over te slaan. Herkende namen hoeven er niet in. */
  teams: z.array(z.strictObject({ naam: z.string().max(60), teamId: uuid().nullable() })).max(500).default([]),
});
export type ImportKeuzes = z.infer<typeof importKeuzes>;

const foutregel = z.object({ regel: z.number().int(), reden: z.string() });

/** Stap 03 en 04: wat de import zou doen; er is nog niets opgeslagen. */
export const importControle = z.object({
  nieuw: z.number().int(),
  bijgewerkt: z.number().int(),
  /** Herkend en al gelijk: een herhaalde import van hetzelfde bestand. */
  ongewijzigd: z.number().int(),
  fout: z.number().int(),
  overgeslagen: z.number().int(),
  fouten: z.array(foutregel),
  /** Regels die wel worden ingelezen, maar waarbij iets niet gebeurt (bijv. al vast in een ander team). */
  meldingen: z.array(foutregel),
  /** Stap 04, alleen met een teamkolom: elke teamnaam uit het bestand met het herkende of gekozen team. */
  teams: z
    .array(z.object({ naam: z.string(), aantal: z.number().int(), team: z.object({ id: uuid(), naam: z.string() }).nullable() }))
    .nullable(),
});
export type ImportControle = z.infer<typeof importControle>;

export const importStatus = z.object({
  id: uuid(),
  bestandsnaam: z.string(),
  status: z.enum(IMPORT_STATUS),
  aantalRegels: z.number().int(),
  /** Voortgang: verwerkte regels van het bestand. */
  verwerkt: z.number().int(),
  nieuw: z.number().int(),
  bijgewerkt: z.number().int(),
  ongewijzigd: z.number().int(),
  fout: z.number().int(),
  fouten: z.array(foutregel),
  gestartOp: tijdstip(),
  afgerondOp: tijdstip().nullable(),
  /** Tot wanneer ongedaan maken kan (24 uur na afronden); null als het niet (meer) kan. */
  ongedaanMakenTot: tijdstip().nullable(),
});
export type ImportStatus = z.infer<typeof importStatus>;

export const importOngedaan = z.object({
  verwijderd: z.number().int(),
  teruggezet: z.number().int(),
  /** Daarna met de hand gewijzigd: blijven staan. */
  blijvenStaan: z.number().int(),
});
export type ImportOngedaan = z.infer<typeof importOngedaan>;
