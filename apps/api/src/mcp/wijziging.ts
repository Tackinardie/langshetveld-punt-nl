/**
 * Wijzigende handelingen van de MCP-koppeling (5.2). Elke handeling heeft één functie, `voer`, die de bestaande
 * regels van de API uitvoert (MCP-GEB-01) en zegt wat er is veranderd. Diezelfde functie dient voor:
 * - een directe wijziging;
 * - de proef bij een voorstel: uitvoeren en terugdraaien, zodat het voorstel precies toont wat er gebeurt;
 * - het goedkeuren van het voorstel (S37).
 */
import { createHmac } from "node:crypto";
import { rechtMetVersie, veldfoutenUitZod, type Actie, type AiNiveau, type AiVoorstelRegel } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { SLEUTEL_GELDIG } from "../api/aikoppeling.js";
import { standTekst } from "../api/aivoorstel.js";
import { ApiFout } from "../api/fout.js";
import type { Seizoen } from "../api/seizoen.js";
import { lijstParam, metSavepoint } from "../api/sqlhulp.js";
import type { Database } from "../db/verbinding.js";
import { seizoenVan, uitSeizoen, type Handeling, type Omgeving } from "./handeling.js";
import { niveauMag, WEIGERING, type Toegang } from "./toegang.js";

export type Regel = AiVoorstelRegel;

export type Resultaat = {
  /** Zonder persoonsgegevens: komt in het logboek en in de lijst met voorstellen. */
  titel: string;
  seizoen: Seizoen | null;
  kenmerken: string[];
  /** Leeg als er niets verandert. */
  regels: Regel[];
  /** Waar het resultaat in de beheermodule staat (MCP-GEB-07). */
  pad: string;
  links: { naam: string; pad: string }[];
  /** De nieuwe versie van het gewijzigde object, voor een volgende wijziging (B5). */
  versie: string | null;
  spelerIds: string[];
};

export type Uitvoering = Pick<Omgeving, "db" | "b">;

type MaakVoorstel = (db: Database, h: Wijzighandeling, invoer: Record<string, unknown>, r: Resultaat) => Promise<{ id: string; vervaltOp: string }>;

export type Wijzighandeling<I extends z.ZodObject = z.ZodObject> = {
  werking: "direct" | "voorstel";
  naam: string;
  titel: string;
  beschrijving: string;
  niveau: "bewerken";
  /** Het recht uit de rechtenmatrix; de sleutel en de goedkeuring gebruiken dat van de clubbeheerder. */
  actie: Actie;
  invoer: I;
  uitvoer: typeof uitWijziging;
  voer: (o: Uitvoering, invoer: z.output<I>) => Promise<Resultaat>;
};

const herhaalkenmerk = z
  .string()
  .min(8)
  .max(100)
  .optional()
  .describe("Zelfgekozen, uniek kenmerk voor deze ene wijziging. Stuur bij opnieuw proberen hetzelfde kenmerk mee: dan gebeurt de wijziging niet twee keer.");

export const uitWijziging = z.strictObject({
  uitgevoerd: z.boolean().describe("true: opgeslagen. false: er is nog niets gewijzigd, zie melding."),
  melding: z.string(),
  seizoen: uitSeizoen.nullable(),
  wijzigingen: z.array(
    z.strictObject({
      object: z.strictObject({ soort: z.string(), id: z.string().nullable(), naam: z.string() }),
      veld: z.string(),
      oud: z.string(),
      nieuw: z.string(),
      letOp: z.string().nullable(),
    }),
  ),
  versie: z.string().nullable().describe("De nieuwe versie van het object, voor een volgende wijziging."),
  link: z.string().describe("Webadres in de beheermodule; geef dit aan de gebruiker."),
  voorstel: z.strictObject({ id: z.string(), vervaltOp: z.string() }).nullable(),
});
export type Wijzigantwoord = z.output<typeof uitWijziging>;

type Definitie<S extends z.ZodRawShape> = Omit<Wijzighandeling, "niveau" | "invoer" | "uitvoer" | "voer"> & {
  invoer: S;
  voer: (o: Uitvoering, invoer: z.output<z.ZodObject<S>>) => Promise<Resultaat>;
};

/** Een wijzigende handeling; het herhaalkenmerk hoort bij elke invoer (MCP-GEB-08). */
export const wijziging = <S extends z.ZodRawShape>(d: Definitie<S>): Wijzighandeling =>
  ({ ...d, niveau: "bewerken", invoer: z.strictObject({ ...d.invoer, herhaalkenmerk }), uitvoer: uitWijziging }) as unknown as Wijzighandeling;

/** Mag de clubbeheerder dit in de versie van de club? Geldt voor de sleutel en opnieuw bij goedkeuren (MCP-VST-03). */
export const magWijziging = (h: Pick<Wijzighandeling, "actie">, functies: ReadonlySet<string>) => rechtMetVersie(h.actie, "clubbeheerder", functies) === "ja";

/** Controleert waarden met een schema van de API; de veldnamen zijn die van de API. */
export function pas<T extends z.ZodType>(schema: T, waarden: unknown): z.output<T> {
  const p = schema.safeParse(waarden);
  if (!p.success) throw new ApiFout(422, "ongeldig", { velden: veldfoutenUitZod(p.error.issues) });
  return p.data;
}

const KLAAR = Symbol("proef klaar");

/** Voert werk uit en draait het terug: zo is te zien wat er zou gebeuren, met alle controles (MCP-VST-01). */
export async function proef<T>(db: Database, werk: () => Promise<T>): Promise<T> {
  let uit: T | undefined;
  try {
    await metSavepoint(db, async () => {
      uit = await werk();
      throw KLAAR;
    });
  } catch (fout) {
    if (fout !== KLAAR) throw fout;
  }
  return uit as T;
}

export const antwoordRegels = (regels: Regel[]): Wijzigantwoord["wijzigingen"] =>
  regels.map((r) => ({
    object: r.object,
    veld: r.veld,
    oud: standTekst(r.nu),
    nieuw: standTekst(r.wordt),
    letOp: r.letOp ? `${r.letOp.label}: ${r.letOp.tekst}` : null,
  }));

/**
 * Zet de koppeling op slot voor deze wijziging en controleert de sleutel nog eens: vervangen, uitzetten of een
 * lager niveau tijdens het verzoek telt dus mee, en wijzigingen met de sleutel gaan één voor één.
 */
async function slotOpSleutel(db: Database, t: Toegang): Promise<void> {
  const r = await db.execute<{ niveau: AiNiveau }>(sql`
    select k.niveau from ai_koppeling k where k.club_id = huidige_club() and k.sleutel_hash = ${t.kenmerk} and ${SLEUTEL_GELDIG} for update of k`);
  if (!r.rows[0]) throw new ApiFout(403, "onbekend", { melding: WEIGERING.onbekend.melding });
  if (!niveauMag(r.rows[0].niveau, "bewerken")) throw new ApiFout(403, "geen_recht", { melding: "Deze clubsleutel mag alleen nog lezen. Er is niets gewijzigd." });
}

export type Uitgevoerd = { antwoord: Wijzigantwoord; titel?: string; /** Spelers met naam in een voorstel, voor het logboek (MCP-LOG-02). */ gelezen: number };

/** De stand van iets dat nog niet bestaat. */
export const NIEUW = { tekst: "Bestaat nog niet", sub: null };

/** Na een proef bestaat een nieuw object weer niet; het tijdelijke id gaat dus niet mee. */
export function alsVoorstel(r: Resultaat): Resultaat {
  const nieuw = (x: Regel) => x.nu.tekst === NIEUW.tekst;
  const weg = new Set(r.regels.filter(nieuw).map((x) => x.object.id));
  return {
    ...r,
    versie: null,
    regels: r.regels.map((x) => (nieuw(x) ? { ...x, object: { ...x.object, id: null } } : x)),
    spelerIds: r.spelerIds.filter((id) => !weg.has(id)),
  };
}

/** Een aanroep met de clubsleutel: direct uitvoeren, of een voorstel maken (MCP-VST-01, MCP-VST-06). */
export async function voerWijziging(
  o: Omgeving,
  h: Wijzighandeling,
  invoer: Record<string, unknown>,
  maakVoorstel: MaakVoorstel,
): Promise<Uitgevoerd> {
  const { db, toegang: t } = o;
  await slotOpSleutel(db, t);
  const { herhaalkenmerk: kenmerk, ...gegevens } = invoer as { herhaalkenmerk?: string };
  const aanroep = createHmac("sha256", t.kenmerk).update(JSON.stringify([h.naam, gegevens])).digest("hex");
  if (kenmerk) {
    const eerder = await db.execute<{ aanroep: string; antwoord: Wijzigantwoord }>(sql`
      select aanroep, antwoord from ai_wijziging where herhaalkenmerk = ${kenmerk}`);
    const e = eerder.rows[0];
    if (e && e.aanroep !== aanroep) {
      throw new ApiFout(422, "ongeldig", { velden: [{ veld: "herhaalkenmerk", code: "ongeldig", melding: "Dit kenmerk is al gebruikt voor een andere wijziging" }] });
    }
    if (e) return { antwoord: e.antwoord, gelezen: 0 };
  }

  const teller = await db.execute<{ n: number }>(sql`
    select count(*)::int as n from ai_wijziging where direct and aangemaakt_op > now() - interval '1 hour'`);
  const vol = h.werking === "direct" && teller.rows[0]!.n >= o.directPerUur;
  const direct = h.werking === "direct" && !vol;
  const r = direct ? await h.voer(o, gegevens) : alsVoorstel(await proef(db, () => h.voer(o, gegevens)));
  const basis = { seizoen: r.seizoen ? seizoenVan(r.seizoen) : null, wijzigingen: antwoordRegels(r.regels), voorstel: null };
  if (r.regels.length === 0) {
    return { antwoord: { ...basis, uitgevoerd: false, melding: "Er verandert niets: alles stond al zo.", versie: r.versie, link: `${o.appUrl}${r.pad}` }, gelezen: 0 };
  }

  let antwoord: Wijzigantwoord;
  if (direct) {
    antwoord = { ...basis, uitgevoerd: true, melding: "Opgeslagen. Controleer de oude en nieuwe waarde.", versie: r.versie, link: `${o.appUrl}${r.pad}` };
  } else {
    const v = await maakVoorstel(db, h, gegevens, r);
    antwoord = {
      ...basis,
      uitgevoerd: false,
      melding: `${
        vol
          ? `Met de clubsleutel zijn in het afgelopen uur al ${o.directPerUur} wijzigingen direct gedaan. Daarom is dit een voorstel.`
          : "Dit is een voorstel."
      } Er is nog niets gewijzigd: een clubbeheerder keurt het goed of af in de beheermodule, via de link.`,
      versie: null,
      link: `${o.appUrl}${voorstelPad(v.id)}`,
      voorstel: v,
    };
  }
  await db.execute(sql`
    insert into ai_wijziging (club_id, direct, herhaalkenmerk, aanroep, antwoord, speler_ids)
    values (huidige_club(), ${direct}, ${kenmerk ?? null}, ${aanroep}, ${kenmerk ? JSON.stringify(antwoord) : null}::jsonb, ${lijstParam(r.spelerIds, "uuid")})`);
  return { antwoord, gelezen: direct ? 0 : new Set(r.spelerIds).size, titel: r.titel };
}

/** Een wijziging als handeling van de MCP-server. */
export const alsHandeling = (h: Wijzighandeling, maakVoorstel: MaakVoorstel): Handeling => ({
  naam: h.naam,
  titel: h.titel,
  beschrijving: h.beschrijving,
  niveau: h.niveau,
  wijzigt: h.werking,
  actie: h.actie,
  invoer: h.invoer,
  uitvoer: h.uitvoer,
  werk: async (o, invoer) => {
    const { antwoord, gelezen, titel } = await voerWijziging(o, h, invoer, maakVoorstel);
    return { antwoord, ...(gelezen ? { gelezen: { onderdeel: "Voorstel", filters: [titel!], spelers: gelezen } } : {}) };
  },
});

export const voorstelPad = (id: string) => `/beheer/club/mcp-koppeling/voorstel/${id}`;
