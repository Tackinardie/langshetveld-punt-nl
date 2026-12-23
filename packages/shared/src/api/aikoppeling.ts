/**
 * MCP-koppeling (S36, docs/requirements/10-ai-koppeling.md): de clubsleutel en de instellingen in de
 * beheermodule. Wat de AI-app zelf leest, staat in de API (apps/api/src/mcp), met eigen schema's (5.3).
 */
import { z } from "zod";
import { datum, tijdstip, uuid, versie } from "./algemeen.js";

/** MCP-BEH-03: wat de sleutel mag. */
export const AI_NIVEAU = ["lezen", "bewerken"] as const;
export type AiNiveau = (typeof AI_NIVEAU)[number];
export const AI_NIVEAU_LABEL: Record<AiNiveau, string> = { lezen: "Lezen", bewerken: "Lezen en bewerken" };
/** De niveaus die nu te kiezen zijn. Bewerken volgt met deel 2 (voorstellen, S37). */
export const AI_NIVEAUS_TE_KIEZEN = ["lezen"] as const satisfies readonly AiNiveau[];

/** M7: geldigheid in dagen; onbeperkt bestaat niet. */
export const AI_GELDIGHEID = [30, 90, 180, 365] as const;
export type AiGeldigheid = (typeof AI_GELDIGHEID)[number];
export const AI_GELDIGHEID_STANDAARD: AiGeldigheid = 90;
export const AI_GELDIGHEID_LABEL: Record<AiGeldigheid, string> = { 30: "30 dagen", 90: "90 dagen", 180: "180 dagen", 365: "1 jaar" };
/** MCP-SLE-04: vanaf zoveel dagen voor het verlopen staat er een signaal op Overzicht. */
export const AI_SLEUTEL_SIGNAAL_DAGEN = 14;

/** MCP-SLE-01: het herkenbare begin van een clubsleutel. */
export const AI_SLEUTEL_BEGIN = "lhv_club_";

/**
 * MCP-BEH-02: de tekst die de clubbeheerder bevestigt bij het aanzetten. De versie wordt bewaard;
 * wijzigt de tekst of de lijst met gegevens (5.3), dan hoort daar een nieuwe versie bij.
 */
export const AI_AKKOORD_VERSIE = "2026-12-23";
export const AI_AKKOORD_TEKST =
  "Ik weet dat iedereen met deze sleutel namens de club werkt en dat de club verantwoordelijk is voor de gekozen AI-app.";

/** De laatste dag waarop een sleutel werkt, gerekend vanaf de dag van maken (JJJJ-MM-DD). */
export function aiGeldigTot(gemaaktOp: string, dagen: number): string {
  const d = new Date(`${gemaaktOp}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dagen);
  return d.toISOString().slice(0, 10);
}

export const aiKoppeling = z.object({
  /** Uit, of aan met een geldige of een verlopen sleutel. */
  stand: z.enum(["uit", "actief", "verlopen"]),
  /** MCP-BEH-08: niet waar als langshetveld.nl de koppeling voor deze club of voor alle clubs heeft uitgezet. */
  beschikbaar: z.boolean(),
  /** Het adres dat in de AI-app wordt ingevuld (MCP-TEC-01). */
  adres: z.string(),
  niveau: z.enum(AI_NIVEAU),
  geldigheidDagen: z.union(AI_GELDIGHEID.map((d) => z.literal(d))),
  /** Leeg als de koppeling uit staat. De sleutel zelf is alleen direct na het maken te zien (MCP-SLE-02). */
  sleutel: z
    .object({
      gemaaktDoor: z.string(),
      gemaaktOp: tijdstip(),
      /** Dag van maken in Nederland; de geldigheid telt vanaf deze dag. */
      gemaaktDag: datum(),
      geldigTot: datum(),
      laatstGebruiktOp: tijdstip().nullable(),
    })
    .nullable(),
  /** MCP-BEH-07: iemand verloor zijn rol of toegang en kan de sleutel nog hebben. */
  vervangen: z
    .object({ staflidId: uuid(), naam: z.string(), rol: z.enum(["clubbeheerder", "technisch_coordinator"]), sinds: datum() })
    .nullable(),
  versie: versie(),
});
export type AiKoppeling = z.infer<typeof aiKoppeling>;

const niveau = z.enum(AI_NIVEAUS_TE_KIEZEN);
const geldigheid = z.union(AI_GELDIGHEID.map((d) => z.literal(d)));

/** Aanzetten en sleutel maken, een nieuwe sleutel na verlopen, en vervangen (MCP-SLE-03). */
export const aiSleutelMaken = z.strictObject({
  niveau: niveau.default("lezen"),
  geldigheidDagen: geldigheid.default(AI_GELDIGHEID_STANDAARD),
  /** De versie van de bevestigde tekst; verplicht als de koppeling uit staat (MCP-BEH-02). */
  akkoord: z.literal(AI_AKKOORD_VERSIE).optional(),
  code: z.string().regex(/^\d{6}$/, "Vul de 6 cijfers uit je authenticator-app in"),
});
export const aiSleutelGemaakt = z.object({
  /** Alleen in dit antwoord; daarna is de sleutel niet meer op te vragen. */
  sleutel: z.string(),
  koppeling: aiKoppeling,
});

export const aiKoppelingWijzigen = z.strictObject({
  versie: versie(),
  niveau: niveau.optional(),
  geldigheidDagen: geldigheid.optional(),
  /** MCP-SLE-10: nodig als de huidige sleutel door de kortere geldigheid direct verloopt. */
  vervaltBevestigd: z.boolean().default(false),
});
