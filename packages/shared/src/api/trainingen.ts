/**
 * Schema's voor trainingen, onderdelen, oefeningen en aanwezigheid (stap 4 deel 2,
 * `docs/requirements/07-wedstrijden-en-trainingen.md`). Gebruikt door de coach-app (fase 2 en 3).
 */
import { z } from "zod";
import {
  AANWEZIGHEID,
  AANWEZIGHEID_REDEN_MAX,
  BESCHRIJVING_MAX,
  DEELVELD,
  MAX_ONDERDELEN,
  OEFENING_NAAM_MAX,
  OEFENING_STATUS,
  ONDERDEEL_DUUR_MAX,
  ONDERDEEL_TITEL_MAX,
  OPDELING,
  THEMA_MAX,
  TRAINING_STATUS,
} from "../keuzelijsten.js";
import { datum, optioneleTekst, tekst, tijd, uuid, versie } from "./algemeen.js";
import { seizoenKort } from "./club.js";

const duur = () => z.number().int().min(1).max(ONDERDEEL_DUUR_MAX);

export const trainingQuery = z.object({ van: datum().optional(), tot: datum().optional() });

const trainingVelden = {
  datum: datum(),
  begintijd: tijd(),
  eindtijd: tijd(),
  veldId: uuid().nullable().optional(),
  deelveld: z.enum(DEELVELD).nullable().optional(),
  thema: optioneleTekst(THEMA_MAX).optional(),
};

/** Een losse training (TAB-TRN-01); de app mag zelf de sleutel kiezen. */
export const trainingAanmaken = z.strictObject({
  id: uuid().optional(),
  ...trainingVelden,
  /** Elke week tot en met deze datum; dat worden losse trainingen, los van de vaste reeks. */
  wekelijksTot: datum().optional(),
});

/** Fase 2, C09: wat het formulier nodig heeft. De vaste trainingen beheert de club (S12). */
export const trainingsopties = z.object({
  seizoen: seizoenKort,
  velden: z.array(z.object({ id: uuid(), naam: z.string(), accommodatie: z.string(), opdeling: z.enum(OPDELING) })),
  vasteTrainingen: z.array(
    z.object({
      /** 1 = maandag … 7 = zondag. */
      dag: z.number().int(),
      begintijd: z.string(),
      eindtijd: z.string(),
      veldId: uuid().nullable(),
      deelveld: z.enum(DEELVELD).nullable(),
    }),
  ),
});
export type Trainingsopties = z.infer<typeof trainingsopties>;

export const trainingWijzigen = z.strictObject({
  versie: versie(),
  datum: datum().optional(),
  begintijd: tijd().optional(),
  eindtijd: tijd().optional(),
  veldId: trainingVelden.veldId,
  deelveld: trainingVelden.deelveld,
  thema: trainingVelden.thema,
});

export const onderdeelAntwoord = z.object({
  volgorde: z.number().int(),
  oefeningId: uuid().nullable(),
  /** De eigen titel, of de naam van de oefening. */
  titel: z.string(),
  duur: z.number().int(),
  thema: z.string().nullable(),
  beschrijving: z.string().nullable(),
});

export const trainingAntwoord = z.object({
  id: uuid(),
  team: z.object({ id: uuid(), naam: z.string() }),
  datum: datum(),
  begintijd: z.string(),
  eindtijd: z.string(),
  veld: z.object({ id: uuid(), naam: z.string() }).nullable(),
  deelveld: z.enum(DEELVELD).nullable(),
  thema: z.string().nullable(),
  status: z.enum(TRAINING_STATUS),
  /** W6: uit de vaste trainingen van het team; aangepast als iemand haar zelf heeft gewijzigd. */
  uitReeks: z.boolean(),
  aangepast: z.boolean(),
  onderdelen: z.array(onderdeelAntwoord),
  /** Aantal spelers met aanwezig, van het aantal spelers waarvoor iets is vastgelegd. */
  aanwezig: z.number().int(),
  vastgelegd: z.number().int(),
  versie: versie(),
});
export type TrainingAntwoord = z.infer<typeof trainingAntwoord>;

export const trainingenlijst = z.object({ seizoen: seizoenKort, items: z.array(trainingAntwoord) });
export type Trainingenlijst = z.infer<typeof trainingenlijst>;

export const onderdelenOpslaan = z.strictObject({
  versie: versie(),
  onderdelen: z
    .array(
      z.strictObject({
        oefeningId: uuid().nullable().optional(),
        titel: optioneleTekst(ONDERDEEL_TITEL_MAX).optional(),
        duur: duur(),
        thema: optioneleTekst(THEMA_MAX).optional(),
        beschrijving: optioneleTekst(BESCHRIJVING_MAX).optional(),
      }),
    )
    .max(MAX_ONDERDELEN),
});

/** TAB-TRN-02, TEL-OVR-01: aanwezigheid per speler. Opslaan zet alleen de genoemde spelers. */
export const aanwezigheidOpslaan = z.strictObject({
  spelers: z
    .array(
      z.strictObject({
        spelerId: uuid(),
        /** Leeg: niets vastgelegd (een vinkje weghalen). */
        status: z.enum(AANWEZIGHEID).nullable(),
        /** Alleen bij afgemeld; bij geblesseerd nooit een reden (W3). */
        reden: optioneleTekst(AANWEZIGHEID_REDEN_MAX).optional(),
      }),
    )
    .min(1)
    .max(60),
});

export const aanwezigheidAntwoord = z.object({
  spelers: z.array(
    z.object({
      spelerId: uuid(),
      naam: z.string(),
      /** Vast of invaller in het team; leeg voor een speler van buiten het team. */
      type: z.enum(["vast", "invaller"]).nullable(),
      rugnummer: z.number().int().nullable(),
      status: z.enum(AANWEZIGHEID).nullable(),
      reden: z.string().nullable(),
    }),
  ),
});

export type AanwezigheidAntwoord = z.infer<typeof aanwezigheidAntwoord>;

/** TAB-TRN-04: de oefeningenbibliotheek van de club. */
export const oefeningAntwoord = z.object({
  id: uuid(),
  naam: z.string(),
  thema: z.string().nullable(),
  duur: z.number().int().nullable(),
  beschrijving: z.string().nullable(),
  status: z.enum(OEFENING_STATUS),
  versie: versie(),
});
export const oefeningAanmaken = z.strictObject({
  naam: tekst(OEFENING_NAAM_MAX),
  thema: optioneleTekst(THEMA_MAX).optional(),
  duur: duur().nullable().optional(),
  beschrijving: optioneleTekst(BESCHRIJVING_MAX).optional(),
});
export const oefeningWijzigen = z.strictObject({
  versie: versie(),
  naam: tekst(OEFENING_NAAM_MAX).optional(),
  thema: optioneleTekst(THEMA_MAX).optional(),
  duur: duur().nullable().optional(),
  beschrijving: optioneleTekst(BESCHRIJVING_MAX).optional(),
  status: z.enum(OEFENING_STATUS).optional(),
});
