/**
 * Schema's voor platformbeheer: Clubs (P01), Club aanmaken (P02) en KNVB-standaarden (P03).
 * Routes onder /v1/platform; alleen voor een platformbeheerder (D7, B12).
 */
import { z } from "zod";
import {
  ABONNEMENT_STATUS,
  ACCOUNT_STATUS,
  KNVB_STANDAARD_STATUS,
  SPELVORMCATEGORIE,
  VERSIE,
} from "../keuzelijsten.js";
import { datum, optioneleTekst, tekst, tijdstip, uuid, versie } from "./algemeen.js";
import { spelvormInvoer, spelvormWaarden } from "./club.js";

const email = () => z.email("Vul een geldig e-mailadres in").max(254);

/** P01: Uitgenodigd zolang geen clubbeheerder zijn account heeft geactiveerd, daarna Actief. */
export const PLATFORM_CLUBSTATUS = ["uitgenodigd", "actief", "gearchiveerd"] as const;
/** P01: per functie Volgens versie (geen uitzondering), Aan of Uit. */
export const UITZONDERING_KEUZE = ["volgens_versie", "aan", "uit"] as const;
export const REDEN_MAX = 500;

// --- P01 Clubs -----------------------------------------------------------------------------------

export const platformKerncijfers = z.object({
  /** Actieve clubs (niet gearchiveerd). */
  clubs: z.number().int(),
  /** Grondslag voor de prijs: actieve teams in het actieve seizoen. */
  actieveTeams: z.number().int(),
  actieveGebruikers: z.number().int(),
  openUitnodigingen: z.number().int(),
});

export const platformClubbeheerder = z.object({
  accountId: uuid(),
  naam: z.string(),
  email: z.string(),
  status: z.enum(ACCOUNT_STATUS),
  laatstIngelogdOp: tijdstip().nullable(),
});

export const abonnementAntwoord = z.object({
  versie: z.enum(VERSIE),
  status: z.enum(ABONNEMENT_STATUS),
  ingangsdatum: datum(),
  einddatum: datum().nullable(),
});

export const platformClubRij = z.object({
  id: uuid(),
  naam: z.string(),
  plaats: z.string(),
  status: z.enum(PLATFORM_CLUBSTATUS),
  abonnement: abonnementAntwoord,
  actieveTeams: z.number().int(),
  actieveGebruikers: z.number().int(),
  openUitnodigingen: z.number().int(),
  aangemaaktOp: tijdstip(),
  clubbeheerders: z.array(platformClubbeheerder),
});

export const platformClubsQuery = z.object({ status: z.enum(["actief", "gearchiveerd"]).default("actief") });

export const platformClubsAntwoord = z.object({
  kerncijfers: platformKerncijfers,
  items: z.array(platformClubRij),
  tellers: z.object({ actief: z.number().int(), gearchiveerd: z.number().int() }),
});

/** Zijpaneel van P01: abonnement met notitie en de stand per functie. */
export const platformClubDetail = platformClubRij.extend({
  knvbRelatiecode: z.string().nullable(),
  abonnement: abonnementAntwoord.extend({ notitie: z.string().nullable() }),
  functies: z.array(
    z.object({
      code: z.string(),
      naam: z.string(),
      /** Zit de functie in de versie? */
      inVersie: z.boolean(),
      uitzondering: z.enum(UITZONDERING_KEUZE),
      /** Wat de club krijgt: versie plus uitzondering. */
      aan: z.boolean(),
    }),
  ),
  /** B5: stuur terug bij wijzigen van het abonnement (de naam versie is hier al de versie van het abonnement). */
  objectversie: versie(),
});

const reden = z.string().trim().min(1, "Vul een reden in").max(REDEN_MAX);

export const abonnementWijzigen = z
  .strictObject({
    objectversie: versie(),
    versie: z.enum(VERSIE).optional(),
    status: z.enum(ABONNEMENT_STATUS).optional(),
    einddatum: datum().nullable().optional(),
    notitie: optioneleTekst(500).optional(),
    uitzonderingen: z
      .array(z.strictObject({ functieCode: z.string().min(1).max(60), stand: z.enum(UITZONDERING_KEUZE) }))
      .max(100)
      .optional(),
    /** Verplicht; komt in het logboek van de club. */
    reden,
  })
  .refine((w) => !w.uitzonderingen || new Set(w.uitzonderingen.map((u) => u.functieCode)).size === w.uitzonderingen.length, {
    path: ["uitzonderingen"],
    message: "Elke functie maar één keer",
  });

export const clubArchiveren = z.strictObject({ reden });

export const uitnodigingOpnieuwAntwoord = z.object({ verstuurd: z.number().int() });

/** P01: het e-mailadres van een clubbeheerder die zijn account nog niet heeft geactiveerd. */
export const clubbeheerderEmailWijzigen = z.strictObject({ email: email(), reden });
/** Uitnodiging: E01 met een nieuwe link. Melding: het adres had al een actief account, dat krijgt E02. */
export const clubbeheerderEmailGewijzigd = z.object({ verstuurd: z.enum(["uitnodiging", "melding"]) });

// --- P02 Club aanmaken ---------------------------------------------------------------------------

export const clubAanmaken = z
  .strictObject({
    naam: tekst(80),
    plaats: tekst(60),
    knvbRelatiecode: optioneleTekst(20).default(null),
    clubbeheerder: z.strictObject({ voornaam: tekst(40), achternaam: tekst(60), email: email() }),
    /** In fase 1 standaard Topklasse en Pilot. */
    versie: z.enum(VERSIE).default("topklasse"),
    status: z.enum(ABONNEMENT_STATUS).default("pilot"),
    einddatum: datum().nullable().default(null),
  })
  .refine((w) => !["proef", "opgezegd"].includes(w.status) || w.einddatum !== null, {
    path: ["einddatum"],
    message: "Vul een einddatum in bij proef of opgezegd",
  });

export const clubAangemaakt = z.object({
  club: platformClubRij,
  seizoen: z.object({ id: uuid(), naam: z.string(), knvbStandaard: z.string().nullable(), spelvormen: z.number().int() }),
});

// --- P03 KNVB-standaarden ------------------------------------------------------------------------

export const knvbStandaardKort = z.object({
  id: uuid(),
  seizoen: z.string(),
  status: z.enum(KNVB_STANDAARD_STATUS),
  gepubliceerdOp: tijdstip().nullable(),
  regels: z.number().int(),
});

export const knvbRegel = spelvormWaarden.extend({
  id: uuid(),
  categorie: z.enum(SPELVORMCATEGORIE),
  bronUrl: z.string().nullable(),
  versie: versie(),
});

export const knvbStandaardDetail = knvbStandaardKort.extend({ items: z.array(knvbRegel), versie: versie() });

const seizoennaam = z.string().regex(/^\d{4}-\d{4}$/, "Gebruik de vorm 2027-2028").refine((s) => Number(s.slice(5)) === Number(s.slice(0, 4)) + 1, "Het tweede jaar volgt op het eerste");

/** Een nieuwe seizoensversie, als kopie van de meest recente standaard. */
export const knvbStandaardAanmaken = z.strictObject({ seizoen: seizoennaam });

const bronUrl = z.url("Vul een geldige link in").max(500).nullable();

export const knvbRegelToevoegen = z.strictObject({
  categorie: z.enum(SPELVORMCATEGORIE),
  spelvorm: spelvormInvoer.spelvorm.unwrap(),
  periodes: spelvormInvoer.periodes.unwrap(),
  minutenPerPeriode: spelvormInvoer.minutenPerPeriode.unwrap(),
  timeOut: spelvormInvoer.timeOut.unwrap(),
  wisselregel: spelvormInvoer.wisselregel.unwrap(),
  maxWissels: spelvormInvoer.maxWissels.unwrap().default(null),
  veldafmeting: spelvormInvoer.veldafmeting.unwrap(),
  bronUrl: bronUrl.default(null),
});

export const knvbRegelWijzigen = z.strictObject({ versie: versie(), ...spelvormInvoer, bronUrl: bronUrl.optional() });
