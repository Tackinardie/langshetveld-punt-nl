/**
 * Schema's voor Privacy en logboek: het logboek (S22), privacyverzoeken (S23) en bewaartermijnen (S32).
 */
import { z } from "zod";
import {
  LOGBOEK_ACTIE,
  LOGBOEK_KANAAL,
  LOGBOEK_OBJECT,
  PERSOONSOORT,
  PRIVACYVERZOEK_INGEDIEND_DOOR,
  PRIVACYVERZOEK_SOORT,
  PRIVACYVERZOEK_STATUS,
  type LogboekObject,
} from "../keuzelijsten.js";
import { datum, optioneleTekst, tijdstip, uuid } from "./algemeen.js";

// --- S22 Logboek ---------------------------------------------------------------------------------

/** B3e: het logboek komt per 50 regels, met een cursor. */
export const LOGBOEK_PER_KEER = 50;
/** De export (CSV) heeft hoogstens zoveel regels; verfijn anders de filters. */
export const LOGBOEK_EXPORT_MAX = 20_000;

/** S22 filter "soort object": de groepen uit de specificatie met de objecttypen erin. */
export const LOGBOEK_SOORT: Record<"speler" | "team" | "staf" | "seizoen" | "club", readonly LogboekObject[]> = {
  speler: ["speler", "teamlidmaatschap", "beschikbaarheid", "contactpersoon", "import", "privacyverzoek"],
  team: ["team", "vaste_training"],
  staf: ["staflid", "stafrol", "uitnodiging"],
  seizoen: ["seizoen", "spelvorm"],
  club: ["club", "clubinstellingen", "abonnement", "accommodatie", "veld", "lichting", "veteranencategorie", "ai_koppeling"],
};
export const LOGBOEK_SOORTEN = ["speler", "team", "staf", "seizoen", "club"] as const;
export const LOGBOEK_KANALEN = LOGBOEK_KANAAL;

export const logboekFilters = z.object({
  van: datum().optional(),
  tot: datum().optional(),
  /** Wie het deed (staflid). */
  door: uuid().optional(),
  /** Over wie het gaat. */
  speler: uuid().optional(),
  staflid: uuid().optional(),
  soort: z.enum(LOGBOEK_SOORTEN).optional(),
  actie: z.enum(LOGBOEK_ACTIE).optional(),
  kanaal: z.enum(LOGBOEK_KANALEN).optional(),
  /** Zoeken op de naam van het object of de persoon. */
  zoek: z.string().trim().min(1).max(80).optional(),
});
export type Logboekfilters = z.infer<typeof logboekFilters>;

export const logboekQuery = logboekFilters.extend({
  /** De cursor uit `volgende` van de vorige pagina. */
  na: z.string().max(100).optional(),
});

export const logboekRij = z.object({
  id: uuid(),
  tijd: tijdstip(),
  /** Leeg bij het systeem ("Systeem"). */
  wie: z.object({ staflidId: uuid().nullable(), naam: z.string(), profielfoto: z.string().nullable() }),
  actie: z.enum(LOGBOEK_ACTIE),
  objecttype: z.enum(LOGBOEK_OBJECT),
  objectId: uuid().nullable(),
  /** Naam van het object: team, seizoen of veld, of de speler of het staflid (bijv. "Geanonimiseerde speler"). */
  objectnaam: z.string().nullable(),
  /** Over wie de regel gaat, als link. */
  persoon: z.object({ soort: z.enum(PERSOONSOORT), id: uuid(), naam: z.string() }).nullable(),
  kanaal: z.enum(LOGBOEK_KANALEN),
  wijzigingen: z.array(z.object({ veld: z.string(), oud: z.unknown(), nieuw: z.unknown() })).nullable(),
  referentie: z.string().nullable(),
  /** Bij een import: "Ongedaan maken" vanaf de importregel (binnen 24 uur). */
  importId: uuid().nullable(),
});
export type Logboekrij = z.infer<typeof logboekRij>;

export const logboekAntwoord = z.object({
  items: z.array(logboekRij),
  /** Cursor voor de volgende 50 regels; leeg als er niets meer is. */
  volgende: z.string().nullable(),
});

// --- S23 Privacyverzoeken ------------------------------------------------------------------------

/** Vanaf 7 dagen vóór de uiterste datum komt er een signaal (S23, Overzicht). */
export const PRIVACYVERZOEK_SIGNAAL_DAGEN = 7;

export const privacyverzoekRij = z.object({
  id: uuid(),
  persoon: z.object({ soort: z.enum(PERSOONSOORT), id: uuid(), naam: z.string() }),
  soort: z.enum(PRIVACYVERZOEK_SOORT),
  ingediendDoor: z.enum(PRIVACYVERZOEK_INGEDIEND_DOOR),
  ontvangenOp: datum(),
  /** Ontvangstdatum plus één maand (AVG). */
  uitersteDatum: datum(),
  status: z.enum(PRIVACYVERZOEK_STATUS),
  afgehandeldOp: tijdstip().nullable(),
  uitgevoerdDoor: z.string().nullable(),
  uitkomst: z.string().nullable(),
  /** Open en binnen 7 dagen (of over) de uiterste datum. */
  signaal: z.boolean(),
});

export const privacyverzoekAanmaken = z.strictObject({
  persoonsoort: z.enum(PERSOONSOORT),
  persoonId: uuid(),
  soort: z.enum(PRIVACYVERZOEK_SOORT),
  ingediendDoor: z.enum(PRIVACYVERZOEK_INGEDIEND_DOOR),
  ontvangenOp: datum().refine((d) => d <= new Date().toISOString().slice(0, 10), "De datum van ontvangst ligt in de toekomst"),
});

export const personenQuery = z.object({ zoek: z.string().trim().min(2).max(80) });
export const persoonGevonden = z.object({
  soort: z.enum(PERSOONSOORT),
  id: uuid(),
  naam: z.string(),
  /** "2016 · vertrokken" of "Staflid · naam@voorbeeld.nl". */
  toelichting: z.string(),
});

export const privacyverzoekAfhandelen = z.strictObject({
  /** Korte uitkomst, bijvoorbeeld "Overzicht per e-mail aan de ouder gestuurd". */
  uitkomst: optioneleTekst(500).default(null),
});

const naamNormaal = (t: string) => t.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

/** S23 en S32 Bevestigen: de overgetypte naam is gelijk aan de naam (hoofdletters en spaties tellen niet). */
export function naamKomtOvereen(naam: string, bevestiging: string): boolean {
  return naamNormaal(naam) === naamNormaal(bevestiging);
}

export const privacyverzoekUitvoeren = z.strictObject({
  /** S23 Bevestigen: de naam van de persoon, overgetypt. */
  bevestiging: z.string().trim().min(1).max(200),
  uitkomst: optioneleTekst(500).default(null),
});

/** Waarden in het gegevensoverzicht: tekst, getal, ja/nee of leeg. */
const gegevenswaarde = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/**
 * S23 Inzage en Export: alle gegevens over de persoon, per onderdeel. Elk item is een lijst van
 * velden met een leesbare naam; dezelfde inhoud komt als JSON en als PDF.
 */
export const gegevensoverzicht = z.object({
  persoon: z.object({ soort: z.enum(PERSOONSOORT), id: uuid(), naam: z.string() }),
  club: z.string(),
  opgemaaktOp: tijdstip(),
  onderdelen: z.array(z.object({ titel: z.string(), items: z.array(z.record(z.string(), gegevenswaarde)) })),
});
export type Gegevensoverzicht = z.infer<typeof gegevensoverzicht>;

export const GEGEVENS_FORMAAT = ["json", "pdf"] as const;
export const gegevensQuery = z.object({ formaat: z.enum(GEGEVENS_FORMAAT).default("json") });

// --- S32 Bewaartermijnen -------------------------------------------------------------------------

export const bewaartermijnRij = z.object({
  spelerId: uuid(),
  naam: z.string(),
  geboortejaar: z.number().int(),
  vertrekdatum: datum(),
  /** In de nacht na deze datum wordt de speler geanonimiseerd. */
  anonimiseerOp: datum(),
  binnen30Dagen: z.boolean(),
});

export const bewaartermijnenAntwoord = z.object({
  bewaartermijnSeizoenen: z.number().int(),
  /** Eerstvolgende bovenaan. */
  items: z.array(bewaartermijnRij),
  binnen30Dagen: z.number().int(),
});

export const nuAnonimiseren = z.strictObject({ bevestiging: z.string().trim().min(1).max(200) });
