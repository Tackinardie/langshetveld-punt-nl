/**
 * Wat de AI-app via de MCP-koppeling kan: elke handeling heeft een eigen, strikt invoer- en antwoordschema.
 *
 * MCP-PRV-01: een antwoord bevat alleen velden uit tabel 5.3 van docs/requirements/10-ai-koppeling.md. De
 * antwoordschema's zijn strikt, dus een nieuw veld in de API komt nooit vanzelf bij de AI-app: het verzoek
 * mislukt dan. Neem in een handeling nooit een rij uit de API over, maar noem elk veld.
 */
import type { Actie, AiNiveau, LogboekObject } from "@langshetveld/shared";
import { z } from "zod";
import type { Beheercontext } from "../api/beheer.js";
import { seizoenKort, type Seizoen } from "../api/seizoen.js";
import type { Database } from "../db/verbinding.js";
import type { Toegang } from "./toegang.js";

/** MCP-LOG-02: wat er van spelers naar de AI-app gaat. */
export type Gelezen = {
  onderdeel: string;
  /** Leesbare filters, zonder persoonsgegevens: van een zoekterm alleen dát er is gezocht. */
  filters: string[];
  /** Het aantal spelers met naam in het antwoord; bij 0 komt er geen regel. */
  spelers: number;
  object?: { type: Extract<LogboekObject, "speler" | "team">; id: string; naam?: string };
};

export type Omgeving = {
  db: Database;
  toegang: Toegang;
  /** De koppeling leest altijd de hele club (5.1), met de regels van de clubbeheerder. */
  b: Pick<Beheercontext, "heleClub" | "rol" | "functies">;
  /** Begin van de links naar de beheermodule (MCP-GEB-07). */
  appUrl: string;
  /** MCP-VST-06: zoveel directe wijzigingen per uur. */
  directPerUur: number;
};

export type Handeling<I extends z.ZodObject = z.ZodObject, U extends z.ZodObject = z.ZodObject> = {
  naam: string;
  titel: string;
  beschrijving: string;
  /** Het niveau dat de sleutel nodig heeft. */
  niveau: AiNiveau;
  /** Of de handeling iets kan wijzigen, direct of met een voorstel (MCP-GEB-03). */
  wijzigt?: "direct" | "voorstel";
  /** Functie die ook in de versie van de club moet zitten, naast de koppeling zelf. */
  functie?: string;
  /** Het recht dat de clubbeheerder in deze versie nodig heeft, bij een wijziging. */
  actie?: Actie;
  invoer: I;
  uitvoer: U;
  werk: (o: Omgeving, invoer: z.output<I>) => Promise<{ antwoord: z.input<U>; gelezen?: Gelezen }>;
};

/** Legt de types van invoer en antwoord vast; daarna staan alle handelingen in één lijst. */
export const handeling = <I extends z.ZodObject, U extends z.ZodObject>(h: Handeling<I, U>): Handeling => h as unknown as Handeling;

// --- Invoer -------------------------------------------------------------------------------------------

const id = () => z.uuid("Gebruik een id uit een eerder antwoord");
export const invoerId = (wat: string) => id().describe(wat);
export const invoerSeizoen = () =>
  id().optional().describe("Id van het seizoen (uit club_context). Zonder seizoen geldt het actieve seizoen.");
export const invoerDeel = {
  vanaf: z.number().int().min(0).default(0).describe("Sla zoveel regels over; neem hiervoor 'volgende' uit het vorige antwoord."),
  aantal: z.number().int().min(1).max(200).default(100).describe("Hoogstens zoveel regels in dit antwoord."),
};

// --- Antwoorden ----------------------------------------------------------------------------------------

export const uitSeizoen = z.strictObject({ id: z.string(), naam: z.string(), startdatum: z.string(), einddatum: z.string(), status: z.string() });
export const seizoenVan = (s: Seizoen) => seizoenKort(s);
/** B5: gaat bij een wijziging mee terug (MCP-GEB-06). */
export const uitVersie = z.string().describe("Stuur mee bij een wijziging.");
export const uitVerwijzing = z.strictObject({ id: z.string(), naam: z.string() });

/** MCP-GEB-10: elke lijst is volledig op te halen, met het totaal en hoe je de rest krijgt. */
export const uitDeel = {
  totaal: z.number().int().describe("Alle regels bij deze vraag, ook buiten dit antwoord."),
  volgende: z.number().int().nullable().describe("Vraag de rest op met 'vanaf' gelijk aan dit getal; leeg als dit alles is."),
};
export function deelVan<T>(alle: T[], p: { vanaf: number; aantal: number }) {
  const items = alle.slice(p.vanaf, p.vanaf + p.aantal);
  const eind = p.vanaf + items.length;
  return { items, totaal: alle.length, volgende: items.length > 0 && eind < alle.length ? eind : null };
}

export const naamUit = (p: { voornaam: string | null; tussenvoegsel?: string | null; achternaam: string | null }) =>
  [p.voornaam, p.tussenvoegsel, p.achternaam].filter(Boolean).join(" ");

/** 5.3: van beschikbaarheid alleen of een speler er vandaag is, zonder reden of periode. */
export const uitBeschikbaar = z.enum(["beschikbaar", "niet beschikbaar"]).describe("Vandaag. De reden en de periode geeft de koppeling nooit.");
export const beschikbaarVan = (onbeschikbaar: unknown) => (onbeschikbaar ? ("niet beschikbaar" as const) : ("beschikbaar" as const));
