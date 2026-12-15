/**
 * Schema's voor Analyse (S28): de filters, het tabblad Bezetting en het tabblad Doorstroom.
 * De andere vijf tabbladen (Ranglijst, Speeltijd, Aanwezigheid, Resultaten, Ontwikkeling) vullen zich
 * vanaf fase 2; daarvoor is er in fase 1 geen API.
 */
import { z } from "zod";
import { LEEFTIJDSKLASSE_MAX, LEEFTIJDSKLASSE_MIN, type Teamcategorie } from "../keuzelijsten.js";
import { seizoenKort } from "./club.js";
import { uuid } from "./algemeen.js";

/** De tabbladen die in fase 1 gevuld zijn en dus te exporteren. */
export const ANALYSE_TABBLAD = ["bezetting", "doorstroom"] as const;
export type AnalyseTabblad = (typeof ANALYSE_TABBLAD)[number];
export const ANALYSE_FORMAAT = ["pdf", "csv"] as const;

/** Doorklikken in Doorstroom: welke spelers achter een getal zitten. */
export const DOORSTROOM_KOLOM = ["vorig_seizoen", "behouden", "nieuw", "vertrokken", "naar_andere_lichting", "dit_seizoen"] as const;
export type DoorstroomKolom = (typeof DOORSTROOM_KOLOM)[number];

/**
 * Een categorie als filterwaarde: JO9, MO11, heren, vrouwen, G, of veteranen:<id> voor een
 * veteranencategorie van de club.
 */
export type CategorieFilter = { categorie: Teamcategorie; leeftijdsklasse: number | null; veteranencategorieId: string | null };

export function leesCategorieSleutel(s: string): CategorieFilter | null {
  const jeugd = /^(JO|MO)(\d{1,2})$/.exec(s);
  if (jeugd) {
    const lk = Number(jeugd[2]);
    if (lk < LEEFTIJDSKLASSE_MIN || lk > LEEFTIJDSKLASSE_MAX) return null;
    return { categorie: jeugd[1] as "JO" | "MO", leeftijdsklasse: lk, veteranencategorieId: null };
  }
  if (s === "heren" || s === "vrouwen" || s === "G") return { categorie: s, leeftijdsklasse: null, veteranencategorieId: null };
  const vet = /^veteranen:(.+)$/.exec(s);
  if (vet && z.uuid().safeParse(vet[1]).success) return { categorie: "veteranen", leeftijdsklasse: null, veteranencategorieId: vet[1]! };
  return null;
}

export function categorieSleutel(c: CategorieFilter): string {
  if (c.categorie === "JO" || c.categorie === "MO") return `${c.categorie}${c.leeftijdsklasse}`;
  if (c.categorie === "veteranen") return `veteranen:${c.veteranencategorieId}`;
  return c.categorie;
}

const categorieSleutelSchema = () =>
  z.string().refine((s) => leesCategorieSleutel(s) !== null, "Onbekende categorie; gebruik bijvoorbeeld JO9, heren of veteranen:<id>");

/**
 * De filterbalk. Zonder lichting: de hele club (clubbeheerder of technisch coördinator met de hele club)
 * of al zijn eigen lichtingen (technisch coördinator). Zonder seizoen: het actieve.
 */
export const analyseQuery = z.object({
  seizoen: uuid().optional(),
  lichting: uuid().optional(),
  categorie: categorieSleutelSchema().optional(),
  team: uuid().optional(),
});
export type AnalyseQuery = z.infer<typeof analyseQuery>;

/** De laatst gekozen filters, per gebruiker onthouden (S28). */
export const analyseFilters = z.strictObject({
  seizoen: uuid().nullable(),
  lichting: uuid().nullable(),
  categorie: categorieSleutelSchema().nullable(),
  team: uuid().nullable(),
});

const keuze = z.object({ id: z.string(), naam: z.string() });

export const analyseFilterkeuzes = z.object({
  /** De lichtingen die deze gebruiker mag kiezen; bij een technisch coördinator alleen de eigen. */
  lichtingen: z.array(keuze.extend({ omschrijving: z.string() })),
  /** Mag de gebruiker de hele club kiezen (geen lichting)? */
  heleClub: z.boolean(),
  /** Technisch coördinator zonder lichting als bereik: melding met verwijzing naar de clubbeheerder. */
  geenBereik: z.boolean(),
  seizoenen: z.array(seizoenKort),
  /** De categorieën en teams binnen het gekozen seizoen en de gekozen lichting. */
  categorieen: z.array(keuze),
  teams: z.array(keuze.extend({ categorie: z.string() })),
  onthouden: analyseFilters,
});

const filterkop = z.object({
  seizoen: seizoenKort,
  /** Leeg bij de hele club of alle eigen lichtingen. */
  lichting: keuze.extend({ omschrijving: z.string() }).nullable(),
  categorie: keuze.nullable(),
  team: keuze.nullable(),
});

// --- Bezetting ------------------------------------------------------------------------------------

export const bezettingTeam = z.object({
  id: uuid(),
  naam: z.string(),
  /** Spelers op het veld volgens de spelvorm, bijv. 6 bij 6-tegen-6. */
  spelvorm: z.number().int(),
  vast: z.number().int(),
  invallers: z.number().int(),
  /** Vaste spelers min spelers op het veld; negatief is een tekort (oranje stip). */
  verschil: z.number().int(),
  coach: z.boolean(),
  /** Staf met een andere rol dan coach (personen), zoals in S11. */
  overigeStaf: z.number().int(),
});

export const leeftijdsopbouwJaar = z.object({
  geboortejaar: z.number().int(),
  /** De leeftijdscategorie in het gekozen seizoen: O7 … O19 of Senioren. */
  leeftijdscategorie: z.string(),
  jongens: z.number().int(),
  meisjes: z.number().int(),
  /** Geslacht anders of niet ingevuld. */
  onbekend: z.number().int(),
  totaal: z.number().int(),
});

export const bezettingAntwoord = filterkop.extend({
  kerncijfers: z.object({
    teams: z.number().int(),
    spelers: z.number().int(),
    spelersVast: z.number().int(),
    spelersZonderTeam: z.number().int(),
    teamsZonderCoach: z.number().int(),
    /** Namen voor de tegel, bijv. "JO9-3". */
    teamsZonderCoachNamen: z.array(z.string()),
  }),
  teams: z.array(bezettingTeam),
  /** Per geboortejaar, oplopend, zonder gaten. */
  leeftijdsopbouw: z.array(leeftijdsopbouwJaar),
});
export type BezettingAntwoord = z.infer<typeof bezettingAntwoord>;

// --- Doorstroom -----------------------------------------------------------------------------------

const doorstroomGetallen = z.object({
  vorigSeizoen: z.number().int(),
  behouden: z.number().int(),
  /** Nieuw in deze groep: nieuw bij de club of uit een andere lichting. */
  nieuw: z.number().int(),
  /** Deel van nieuw dat vorig seizoen al bij de club speelde, in een andere lichting. */
  vanAndereLichting: z.number().int(),
  vertrokken: z.number().int(),
  naarAndereLichting: z.number().int(),
  ditSeizoen: z.number().int(),
  /** behouden ÷ (vorig seizoen − naar andere lichting); leeg als dat 0 is. */
  percentageBehouden: z.number().int().nullable(),
});

export const doorstroomRij = doorstroomGetallen.extend({
  geboortejaar: z.number().int(),
  leeftijdscategorie: z.string(),
});

export const doorstroomAntwoord = filterkop.extend({
  /** Leeg als er geen vorig seizoen is: "Doorstroom is beschikbaar vanaf het tweede seizoen". */
  vorigSeizoen: seizoenKort.nullable(),
  rijen: z.array(doorstroomRij),
  totaal: doorstroomGetallen,
});
export type DoorstroomAntwoord = z.infer<typeof doorstroomAntwoord>;

// --- Doorklikken ----------------------------------------------------------------------------------

/** De spelers achter een staaf (Bezetting) of een getal (Doorstroom). */
export const analyseSpelersQuery = analyseQuery.extend({
  geboortejaar: z.coerce.number().int().min(1900).max(2100),
  /** Zonder kolom: de spelers van het geboortejaar in Bezetting. */
  doorstroom: z.enum(DOORSTROOM_KOLOM).optional(),
});

export const analyseSpeler = z.object({
  id: uuid(),
  /** Bij een geanonimiseerde speler "Geanonimiseerde speler". */
  naam: z.string(),
  geboortejaar: z.number().int(),
  /** Vaste team in het gekozen seizoen (bij vertrokken: in het vorige). */
  team: z.string().nullable(),
  status: z.string(),
});

export const analyseSpelersAntwoord = z.object({ items: z.array(analyseSpeler) });

// --- Exporteren -----------------------------------------------------------------------------------

export const analyseExport = analyseQuery.extend({
  tabblad: z.enum(ANALYSE_TABBLAD),
  formaat: z.enum(ANALYSE_FORMAAT),
});

