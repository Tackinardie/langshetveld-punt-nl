/**
 * Rekenregels en teksten voor Privacy en logboek: logboek (S22), privacyverzoeken (S23) en
 * bewaartermijnen (S32). Puur en zonder React, zodat ze te testen zijn.
 */
import type {
  bewaartermijnenAntwoord,
  LogboekActie,
  LogboekKanaal,
  Logboekfilters,
  Logboekrij,
  privacyverzoekRij,
  persoonGevonden,
  PRIVACYVERZOEK_INGEDIEND_DOOR,
  PRIVACYVERZOEK_SOORT,
} from "@langshetveld/shared";
import type { z } from "zod";

export type Verzoek = z.infer<typeof privacyverzoekRij>;
export type Verzoeksoort = (typeof PRIVACYVERZOEK_SOORT)[number];
export type IngediendDoor = (typeof PRIVACYVERZOEK_INGEDIEND_DOOR)[number];
export type PersoonGevonden = z.infer<typeof persoonGevonden>;
export type Bewaartermijnen = z.infer<typeof bewaartermijnenAntwoord>;

// --- Teksten ---------------------------------------------------------------------------------------

export const ACTIE_LABEL: Record<LogboekActie, string> = {
  aangemaakt: "Aangemaakt",
  gewijzigd: "Gewijzigd",
  gearchiveerd: "Gearchiveerd",
  hersteld: "Hersteld",
  verwijderd: "Verwijderd",
  ingezien: "Ingezien",
  geimporteerd: "Geïmporteerd",
  import_ongedaan_gemaakt: "Import ongedaan gemaakt",
  geexporteerd: "Geëxporteerd",
  rol_toegekend: "Rol toegekend",
  rol_ingetrokken: "Rol ingetrokken",
  ingelogd: "Ingelogd",
  inloggen_mislukt: "Inlogpoging mislukt",
  privacyverzoek: "Privacyverzoek",
  geanonimiseerd: "Geanonimiseerd",
  persoonsgegevens_gewist: "Persoonsgegevens gewist",
  mail_niet_bezorgd: "E-mail niet bezorgd",
};

export const KANAAL_LABEL: Record<LogboekKanaal, string> = {
  beheermodule: "Beheermodule",
  coach_app: "Coach-app",
  import: "Import",
  systeem: "Systeem",
  support: "Support",
  platformbeheer: "Platformbeheer",
  ai_koppeling: "MCP-koppeling",
};

export const SOORT_LABEL = { speler: "Speler", team: "Team", staf: "Staf", seizoen: "Seizoen", club: "Club" } as const;

/** Objecttype in de regel: "(speler)", "(team)". */
const OBJECT_LABEL: Partial<Record<Logboekrij["objecttype"], string>> = {
  speler: "speler",
  teamlidmaatschap: "selectie",
  beschikbaarheid: "beschikbaarheid",
  contactpersoon: "contact",
  staflid: "staf",
  stafrol: "staf",
  uitnodiging: "uitnodiging",
  team: "team",
  vaste_training: "training",
  seizoen: "seizoen",
  spelvorm: "spelvorm",
  club: "club",
  clubinstellingen: "instellingen",
  accommodatie: "accommodatie",
  veld: "veld",
  lichting: "lichting",
  import: "import",
  privacyverzoek: "privacyverzoek",
  ai_koppeling: "MCP-koppeling",
};
export const objectLabel = (t: Logboekrij["objecttype"]) => OBJECT_LABEL[t] ?? t.replace(/_/g, " ");

export const VERZOEK_LABEL: Record<Verzoeksoort, string> = {
  inzage: "Inzage",
  export: "Export",
  correctie: "Correctie",
  anonimiseren: "Anonimiseren",
  verwijderen: "Volledig verwijderen",
};

export const VERZOEK_UITLEG: Record<Verzoeksoort, string> = {
  inzage: "Een leesbaar overzicht van alle gegevens, als PDF",
  export: "Alle gegevens als JSON en als PDF",
  correctie: "Gegevens aanpassen in het detail van de persoon",
  anonimiseren: "Naam en contactgegevens wissen; cijfers blijven kloppen",
  verwijderen: "Alles weg, ook de bijdrage aan team- en wedstrijdcijfers",
};

export const INGEDIEND_LABEL: Record<IngediendDoor, string> = {
  persoon: "Persoon zelf",
  ouder_verzorger: "Ouder of verzorger",
  anders: "Anders",
};

// --- Datums ----------------------------------------------------------------------------------------

/** JJJJ-MM-DD in de tijdzone van de browser. */
export function dagVan(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function plusDagen(dag: string, n: number): string {
  const d = new Date(`${dag}T12:00:00`);
  d.setDate(d.getDate() + n);
  return dagVan(d);
}

/** Aantal dagen van vandaag tot `dag` (negatief als die voorbij is). */
export function dagenTot(dag: string, vandaag: string): number {
  return Math.round((Date.parse(`${dag}T12:00:00Z`) - Date.parse(`${vandaag}T12:00:00Z`)) / 86_400_000);
}

/** "18 nov 2026" */
export function datumKort(dag: string): string {
  return new Date(`${dag}T12:00:00`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" }).replace(".", "");
}

/** "Nog 4 dagen", "Vandaag", "2 dagen te laat". */
export function termijnTekst(uiterste: string, vandaag: string): string {
  const n = dagenTot(uiterste, vandaag);
  if (n === 0) return "Vandaag";
  if (n > 0) return n === 1 ? "Nog 1 dag" : `Nog ${n} dagen`;
  return n === -1 ? "1 dag te laat" : `${-n} dagen te laat`;
}

// --- S22 Logboek -----------------------------------------------------------------------------------

export const PERIODES = ["vandaag", "7", "30", "seizoen", "alles"] as const;
export type Periode = (typeof PERIODES)[number];
export const PERIODE_LABEL: Record<Periode, string> = {
  vandaag: "Vandaag",
  "7": "Laatste 7 dagen",
  "30": "Laatste 30 dagen",
  seizoen: "Dit seizoen",
  alles: "Alles (2 jaar)",
};

/** Periode naar van/tot; "Dit seizoen" vanaf de startdatum van het gekozen seizoen. */
export function periodeFilter(p: Periode, vandaag: string, seizoenStart?: string): Pick<Logboekfilters, "van" | "tot"> {
  switch (p) {
    case "vandaag":
      return { van: vandaag };
    case "7":
      return { van: plusDagen(vandaag, -6) };
    case "30":
      return { van: plusDagen(vandaag, -29) };
    case "seizoen":
      return seizoenStart ? { van: seizoenStart } : {};
    case "alles":
      return {};
  }
}

/** De filters als querystring voor GET /logboek, zonder lege waarden. */
export function logboekQuery(f: Logboekfilters, na?: string | null): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  if (na) q.set("na", na);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** Regels per dag (in de tijdzone van de browser), in de volgorde waarin ze binnenkomen. */
export function perDag(rijen: Logboekrij[]): { dag: string; rijen: Logboekrij[] }[] {
  const groepen: { dag: string; rijen: Logboekrij[] }[] = [];
  for (const r of rijen) {
    const dag = dagVan(new Date(r.tijd));
    const laatste = groepen[groepen.length - 1];
    if (laatste?.dag === dag) laatste.rijen.push(r);
    else groepen.push({ dag, rijen: [r] });
  }
  return groepen;
}

/** Kop van een dag: ["Vandaag", "maandag 14 december"], ["Gisteren", …] of ["Donderdag", "10 december 2026"]. */
export function dagkop(dag: string, vandaag: string): [string, string] {
  const d = new Date(`${dag}T12:00:00`);
  const voluit = d.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
  const n = dagenTot(vandaag, dag);
  if (n === 0) return ["Vandaag", voluit];
  if (n === 1) return ["Gisteren", voluit];
  const weekdag = d.toLocaleDateString("nl-NL", { weekday: "long" });
  return [weekdag.charAt(0).toUpperCase() + weekdag.slice(1), d.toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" })];
}

/** Leesbare naam van een veld uit de wijzigingen: "rugnummer" → "Rugnummer", "knvbRelatienummer" → "KNVB-relatienummer". */
const VELDNAAM: Record<string, string> = {
  knvbRelatienummer: "KNVB-relatienummer",
  voorkeursvoet: "Voorkeursvoet",
  geboortejaar: "Geboortejaar",
  teamId: "Team",
  clubrol: "Clubrol",
  email: "E-mailadres",
  telefoon: "Telefoon",
  profielfoto: "Profielfoto",
  diplomas: "Diploma's",
  formaat: "Formaat",
  aantal: "Aantal",
  aan: "MCP-koppeling aan",
  sleutel: "Clubsleutel",
  niveau: "Niveau",
  geldigheidDagen: "Geldigheid (dagen)",
  geldigTot: "Geldig tot en met",
  aantalSpelers: "Aantal spelers",
  openVoorstellen: "Open voorstellen",
};
export function veldnaam(veld: string): string {
  if (VELDNAAM[veld]) return VELDNAAM[veld];
  // De naam van een speler (bij een wedstrijdselectie) blijft zoals hij is.
  if (/\s|^\p{Lu}/u.test(veld)) return veld;
  const woorden = veld
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase();
  return woorden.charAt(0).toUpperCase() + woorden.slice(1);
}

/** Een oude of nieuwe waarde als tekst: lijsten met komma's, ja/nee, leeg als "—". Nooit ruwe JSON. */
export function waardeTekst(w: unknown): string {
  if (w === null || w === undefined || w === "") return "—";
  if (typeof w === "boolean") return w ? "Ja" : "Nee";
  if (Array.isArray(w)) return w.length ? w.map(waardeTekst).join(", ") : "—";
  if (typeof w === "object") return Object.entries(w).map(([k, v]) => `${veldnaam(k)}: ${waardeTekst(v)}`).join(", ");
  if (typeof w === "string" && /^\d{4}-\d{2}-\d{2}$/.test(w)) return datumKort(w);
  return String(w);
}

/** Langer wordt een regel in de lijst niet; de oude en nieuwe waarde staan dan alleen in het paneel. */
const SAMENVATTING_MAX = 100;

/** Korte samenvatting achter het object: "Rugnummer 11 → 2", of de referentie. */
export function samenvatting(r: Pick<Logboekrij, "wijzigingen" | "referentie" | "actie">): string | null {
  const w = r.wijzigingen ?? [];
  if (r.actie === "gewijzigd" && w.length > 0) {
    const eerste = w[0]!;
    const voluit = `${veldnaam(eerste.veld)} ${waardeTekst(eerste.oud)} → ${waardeTekst(eerste.nieuw)}`;
    const tekst = voluit.length > SAMENVATTING_MAX ? veldnaam(eerste.veld) : voluit;
    return w.length > 1 ? `${tekst} (+${w.length - 1})` : tekst;
  }
  // MCP-koppeling (S36): "Seizoen 2026-2027, status actief · 12 spelers".
  const gelezen = w.find((x) => x.veld === "aantalSpelers");
  if (gelezen) {
    const n = Number(gelezen.nieuw);
    return `${waardeTekst(w.find((x) => x.veld === "filters")?.nieuw)} · ${n} ${n === 1 ? "speler" : "spelers"}`;
  }
  if (r.referentie) return r.referentie;
  if (w.length === 1 && w[0]!.oud === null) return `${veldnaam(w[0]!.veld)}: ${waardeTekst(w[0]!.nieuw)}`;
  return null;
}

/** Waar de regel naartoe linkt: de speler of het staflid, anders het team of seizoen. */
export function objectpad(r: Pick<Logboekrij, "persoon" | "objecttype" | "objectId">): string | null {
  if (r.persoon) return r.persoon.soort === "speler" ? `/beheer/spelers/${r.persoon.id}` : `/beheer/staf/${r.persoon.id}`;
  if (!r.objectId) return null;
  if (r.objecttype === "team") return `/beheer/teams/${r.objectId}`;
  if (r.objecttype === "seizoen") return "/beheer/seizoenen";
  return null;
}

/** Een import is binnen 24 uur ongedaan te maken; geeft de resterende uren of null. */
export function urenOngedaanMaken(r: Pick<Logboekrij, "actie" | "importId" | "tijd">, nu = new Date()): number | null {
  if (r.actie !== "geimporteerd" || !r.importId) return null;
  const over = 24 - (nu.getTime() - new Date(r.tijd).getTime()) / 3_600_000;
  return over > 0 ? Math.ceil(over) : null;
}

// --- S23 Privacyverzoeken --------------------------------------------------------------------------

/** Anonimiseren en verwijderen voer je uit met de naam overgetypt; de rest handel je af met een uitkomst. */
export const isUitvoeren = (s: Verzoeksoort) => s === "anonimiseren" || s === "verwijderen";

/** Wat er bij anonimiseren of verwijderen gewist wordt en wat blijft (S23, 06-api). */
export function gevolgen(soort: "anonimiseren" | "verwijderen", persoon: "speler" | "staflid"): { weg: string[]; blijft: string[] } {
  if (persoon === "speler") {
    return soort === "anonimiseren"
      ? {
          weg: ['Naam: wordt "Geanonimiseerde speler"', "Contactpersonen en noodcontacten", "Profielfoto en toestemming", "KNVB-relatienummer", "Beschikbaarheid, blessures en vrije tekst bij wedstrijden en trainingen"],
          blijft: ["Geboortejaar en geslacht", "Teamhistorie, zonder naam", "Wedstrijd- en teamcijfers kloppen daardoor"],
        }
      : {
          weg: ["Alle gegevens van de speler", "Teamhistorie", "De bijdrage aan team- en wedstrijdcijfers"],
          blijft: ['Logboekregels, met "Verwijderde speler" in plaats van de naam'],
        };
  }
  return soort === "anonimiseren"
    ? {
        weg: ['Naam: wordt "Voormalig staflid"', "Account, e-mailadres en telefoon", "Profielfoto en kwalificaties", "Rollen en clubrol"],
        blijft: ['Registraties en verslagen, met "Voormalig staflid" als auteur', "Eerdere rollen per seizoen, zonder naam"],
      }
    : {
        weg: ["Alle gegevens van het staflid", "Account, rollen en kwalificaties"],
        blijft: ['Registraties, met "Verwijderd staflid" als auteur', 'Logboekregels, met "Verwijderd staflid" in plaats van de naam'],
      };
}
