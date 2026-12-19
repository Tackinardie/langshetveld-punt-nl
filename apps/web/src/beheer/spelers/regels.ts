/**
 * Rekenregels van Spelers (S14–S17, S24) zonder React: namen, labels, zoeken, filteren en sorteren van
 * de lijst, de rijen van Meerdere spelers toevoegen en de tabbladen van het spelerformulier.
 */
import {
  GEBOORTEJAAR_MIN,
  geslachtUitTekst,
  type Geslacht,
  type spelerRij,
  type SpelerDetail,
  type spelersAntwoord,
  type Spelersignaal,
} from "@langshetveld/shared";
import type { z } from "zod";

export type SpelerRij = z.infer<typeof spelerRij>;
export type SpelersAntwoord = z.infer<typeof spelersAntwoord>;
export type { SpelerDetail };
export type Tabblad = "actief" | "zonder_team" | "vertrokken";

export const GESLACHT_LABEL: Record<Geslacht, string> = { jongen_man: "Jongen of man", meisje_vrouw: "Meisje of vrouw", anders: "Anders" };
export const POSITIE_LABEL = { keeper: "Keeper", verdediger: "Verdediger", middenvelder: "Middenvelder", aanvaller: "Aanvaller" } as const;
export const POSITIE_KORT = { keeper: "K", verdediger: "V", middenvelder: "M", aanvaller: "A" } as const;
export const VOET_LABEL = { links: "Linksbenig", rechts: "Rechtsbenig", beide: "Tweebenig" } as const;
export const BESCHIKBAARHEID = {
  beschikbaar: ["Beschikbaar", " lhv-status--succes"],
  geblesseerd: ["Geblesseerd", " lhv-status--aandacht"],
  geschorst: ["Geschorst", " lhv-status--fout"],
  afwezig: ["Afwezig", ""],
} as const;
export type Beschikbaarheid = keyof typeof BESCHIKBAARHEID;
export const SIGNAAL_LABEL: Record<Spelersignaal, string> = {
  geen_team: "Geen team",
  past_niet: "Past niet in leeftijdsklasse",
  mogelijk_dubbel: "Mogelijk dubbel",
};
export const EINDE_REDEN_LABEL = {
  uit_team_gehaald: "uit team gehaald",
  verplaatst: "verplaatst",
  team_gearchiveerd: "team gearchiveerd",
  vertrokken: "vertrokken",
  ingetrokken: "ingetrokken",
} as const;

type Naam = { voornaam: string | null; tussenvoegsel: string | null; achternaam: string | null };

/** "Daan de Vries"; een geanonimiseerde speler heeft geen naam meer. */
export function spelernaam(s: Naam): string {
  const naam = [s.voornaam, s.tussenvoegsel, s.achternaam].filter(Boolean).join(" ");
  return naam || "Geanonimiseerde speler";
}

/** "Vries, Daan de": de vorm in de lijst, gesorteerd op achternaam. */
export function lijstnaam(s: Naam): string {
  if (!s.achternaam) return spelernaam(s);
  return `${s.achternaam}, ${[s.voornaam, s.tussenvoegsel].filter(Boolean).join(" ")}`;
}

export function spelerinitialen(s: Naam): string {
  if (!s.voornaam && !s.achternaam) return "?";
  return `${s.voornaam?.charAt(0) ?? ""}${s.achternaam?.charAt(0) ?? ""}`.toUpperCase();
}

export function beschikbaarheidVan(s: Pick<SpelerRij, "onbeschikbaar">): Beschikbaarheid {
  return s.onbeschikbaar?.soort ?? "beschikbaar";
}

/** Het vaste team, anders het eerste team als invaller. */
export function hoofdteam(s: Pick<SpelerRij, "teams">) {
  return s.teams.find((t) => t.type === "vast") ?? s.teams[0] ?? null;
}

// --- Zoeken en filteren (S14) ----------------------------------------------------------------------

export type Filters = {
  zoek: string;
  /** Een team-id, of "geen" voor spelers zonder team. */
  team: string | null;
  categorie: string | null;
  geboortejaar: number | null;
  geslacht: Geslacht | "onbekend" | null;
  beschikbaarheid: Beschikbaarheid | null;
  positie: keyof typeof POSITIE_LABEL | null;
  signaal: Spelersignaal | null;
};

export const GEEN_FILTERS: Filters = {
  zoek: "",
  team: null,
  categorie: null,
  geboortejaar: null,
  geslacht: null,
  beschikbaarheid: null,
  positie: null,
  signaal: null,
};

export const heeftFilters = (f: Filters) => Object.entries(f).some(([k, w]) => (k === "zoek" ? (w as string).trim().length >= 2 : w !== null));

const normaal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Zoeken vanaf 2 tekens op naam (in elke volgorde) of KNVB-relatienummer. */
export function zoektreffer(s: SpelerRij, zoek: string): boolean {
  const z = normaal(zoek);
  if (z.length < 2) return true;
  if (s.knvbRelatienummer && normaal(s.knvbRelatienummer).includes(z.replace(/ /g, ""))) return true;
  const naam = normaal([s.voornaam, s.tussenvoegsel, s.achternaam].filter(Boolean).join(" "));
  return z.split(" ").every((deel) => naam.includes(deel));
}

export function filterSpelers(items: SpelerRij[], f: Filters): SpelerRij[] {
  return items.filter(
    (s) =>
      zoektreffer(s, f.zoek) &&
      (f.team === null || (f.team === "geen" ? !s.teams.some((t) => t.type === "vast") : s.teams.some((t) => t.teamId === f.team))) &&
      (f.categorie === null || s.leeftijdscategorie === f.categorie) &&
      (f.geboortejaar === null || s.geboortejaar === f.geboortejaar) &&
      (f.geslacht === null || (s.geslacht ?? "onbekend") === f.geslacht) &&
      (f.beschikbaarheid === null || beschikbaarheidVan(s) === f.beschikbaarheid) &&
      (f.positie === null || s.voorkeursposities.includes(f.positie)) &&
      (f.signaal === null || s.signalen.includes(f.signaal)),
  );
}

/** De keuzes in de filterknoppen: alleen wat in de lijst voorkomt. */
export function filteropties(items: SpelerRij[]) {
  const teams = new Map<string, string>();
  for (const s of items) for (const t of s.teams) teams.set(t.teamId, t.naam);
  const categorieen = [...new Set(items.map((s) => s.leeftijdscategorie))].sort(
    (a, b) => (a === "Senioren" ? 99 : Number(a.slice(1))) - (b === "Senioren" ? 99 : Number(b.slice(1))),
  );
  return {
    teams: [...teams].map(([id, naam]) => ({ id, naam })).sort((a, b) => a.naam.localeCompare(b.naam, "nl", { numeric: true })),
    categorieen,
    geboortejaren: [...new Set(items.map((s) => s.geboortejaar))].sort((a, b) => b - a),
  };
}

export const SORTEERKOLOM = ["naam", "jaar", "categorie", "team", "positie", "beschikbaarheid", "knvb", "rugnummer"] as const;
export type Sorteerkolom = (typeof SORTEERKOLOM)[number];
export type Sortering = { kolom: Sorteerkolom; oplopend: boolean };

function sorteerwaarde(s: SpelerRij, kolom: Sorteerkolom): string | number {
  switch (kolom) {
    case "naam":
      return normaal(lijstnaam(s));
    case "jaar":
      return s.geboortejaar;
    case "categorie":
      return s.leeftijdscategorie === "Senioren" ? 99 : Number(s.leeftijdscategorie.slice(1));
    case "team":
      return hoofdteam(s)?.naam ?? "\uffff";
    case "positie":
      return s.voorkeursposities.length ? s.voorkeursposities.map((p) => POSITIE_KORT[p]).join("") : "\uffff";
    case "beschikbaarheid":
      return Object.keys(BESCHIKBAARHEID).indexOf(beschikbaarheidVan(s));
    case "knvb":
      return s.knvbRelatienummer ?? "\uffff";
    case "rugnummer":
      return hoofdteam(s)?.rugnummer ?? 1000;
  }
}

/** Sorteren op een kolom; bij gelijke waarden op naam. */
export function sorteerSpelers(items: SpelerRij[], { kolom, oplopend }: Sortering): SpelerRij[] {
  const vergelijk = (a: string | number, b: string | number) =>
    typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "nl", { numeric: true });
  return [...items].sort((a, b) => {
    const v = vergelijk(sorteerwaarde(a, kolom), sorteerwaarde(b, kolom));
    return (oplopend ? v : -v) || vergelijk(sorteerwaarde(a, "naam"), sorteerwaarde(b, "naam"));
  });
}

// --- Detail (S15) ----------------------------------------------------------------------------------

/** "Vertrokken op 1 oktober 2026" en dergelijke: een datum voluit. */
export function datumLang(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString("nl-NL", { day: "numeric", month: "long", year: "numeric" });
}

export function vandaag(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Teamhistorie per seizoen, nieuwste bovenaan (de volgorde van de API). */
export function teamhistoriePerSeizoen(h: SpelerDetail["teamhistorie"]) {
  const uit: { seizoen: string; teams: SpelerDetail["teamhistorie"] }[] = [];
  for (const t of h) {
    const groep = uit.find((g) => g.seizoen === t.seizoen.naam);
    if (groep) groep.teams.push(t);
    else uit.push({ seizoen: t.seizoen.naam, teams: [t] });
  }
  return uit;
}

/** Een regel uit de historie: "Rugnummer gewijzigd" of "Aangemaakt". */
export function historieTekst(r: NonNullable<SpelerDetail["historie"]>[number]): string {
  const ACTIE: Record<string, string> = {
    aangemaakt: "Aangemaakt",
    gewijzigd: "Gewijzigd",
    verwijderd: "Verwijderd",
    geexporteerd: "Geëxporteerd",
    ingezien: "Ingezien",
    geanonimiseerd: "Geanonimiseerd",
  };
  const VELD: Record<string, string> = {
    voornaam: "voornaam",
    tussenvoegsel: "tussenvoegsel",
    achternaam: "achternaam",
    geboortejaar: "geboortejaar",
    geslacht: "geslacht",
    knvbRelatienummer: "KNVB-relatienummer",
    voorkeursvoet: "voorkeursvoet",
    voorkeursposities: "posities",
    status: "status",
    vertrekdatum: "vertrekdatum",
    contacten: "contacten",
    fotoToestemming: "toestemming foto",
    rugnummer: "rugnummer",
    type: "vast of invaller",
    beschikbaarheid: "beschikbaarheid",
  };
  const basis = ACTIE[r.actie] ?? r.actie.replace(/_/g, " ");
  const velden = (r.wijzigingen ?? []).map((w) => VELD[w.veld] ?? w.veld);
  const onderwerp = r.objecttype === "speler" ? "" : ` (${r.objecttype.replace(/_/g, " ")})`;
  return velden.length ? `${basis}: ${velden.slice(0, 3).join(", ")}${velden.length > 3 ? " …" : ""}${onderwerp}` : `${basis}${onderwerp}`;
}

/** Hint in het paneel Beschikbaarheid, zonder voornaamwoord. */
export function beschikbaarheidHint(soort: Beschikbaarheid, voornaam: string, tot: string | null): string {
  if (soort === "beschikbaar") return `${voornaam} staat vanaf de gekozen datum weer als beschikbaar.`;
  return tot
    ? `Na ${datumLang(tot)} staat ${voornaam} automatisch weer op beschikbaar.`
    : `Zonder einddatum blijft dit staan tot iemand het wijzigt.`;
}

// --- Formulier (S16) -------------------------------------------------------------------------------

export const FORMTABS = ["basis", "team", "kenmerken", "contact", "toestemming"] as const;
export type Formtab = (typeof FORMTABS)[number];
export const FORMTAB_LABEL: Record<Formtab, string> = {
  basis: "Basis",
  team: "Team",
  kenmerken: "Kenmerken",
  contact: "Contact",
  toestemming: "Toestemming",
};

/** Welk tabblad hoort bij een veld uit een foutmelding van de API. */
export function tabVanVeld(veld: string): Formtab {
  if (/^(voornaam|tussenvoegsel|achternaam|geboortejaar)$/.test(veld)) return "basis";
  if (veld.startsWith("team") || veld === "rugnummer") return "team";
  if (veld.startsWith("contacten")) return "contact";
  if (veld === "fotoToestemming") return "toestemming";
  return "kenmerken";
}

/** De geboortejaren in de keuzelijst: nieuwste eerst. */
export function geboortejaren(nu = new Date().getFullYear()): number[] {
  return Array.from({ length: nu - GEBOORTEJAAR_MIN + 1 }, (_, i) => nu - i);
}

export function isEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
}

// --- Meerdere spelers (S24) ------------------------------------------------------------------------

export const INVOERKOLOM = ["voornaam", "tussenvoegsel", "achternaam", "geboortejaar", "geslacht", "knvbRelatienummer", "teamId"] as const;
export type Invoerkolom = (typeof INVOERKOLOM)[number];
export type Invoerrij = Record<Invoerkolom, string> & { sleutel: number };

let volgende = 0;
export function legeRij(): Invoerrij {
  return { sleutel: ++volgende, voornaam: "", tussenvoegsel: "", achternaam: "", geboortejaar: "", geslacht: "", knvbRelatienummer: "", teamId: "" };
}

export const isLeeg = (r: Invoerrij) => INVOERKOLOM.every((k) => !r[k].trim());

/** Wat ontbreekt of fout is in een rij; leeg als de rij kan worden opgeslagen. */
export function rijfouten(r: Invoerrij, nu = new Date().getFullYear()): { veld: Invoerkolom; melding: string }[] {
  if (isLeeg(r)) return [];
  const uit: { veld: Invoerkolom; melding: string }[] = [];
  if (!r.voornaam.trim()) uit.push({ veld: "voornaam", melding: "Voornaam ontbreekt" });
  if (!r.achternaam.trim()) uit.push({ veld: "achternaam", melding: "Achternaam ontbreekt" });
  const jaar = Number(r.geboortejaar);
  if (!r.geboortejaar.trim()) uit.push({ veld: "geboortejaar", melding: "Geboortejaar ontbreekt" });
  else if (!Number.isInteger(jaar) || jaar < GEBOORTEJAAR_MIN || jaar > nu)
    uit.push({ veld: "geboortejaar", melding: `Kies een geboortejaar tussen ${GEBOORTEJAAR_MIN} en ${nu}` });
  return uit;
}

/** "Achternaam ontbreekt; deze rij wordt niet opgeslagen". */
export function rijmelding(fouten: { melding: string }[]): string | null {
  if (!fouten.length) return null;
  return `${fouten.map((f, i) => (i === 0 ? f.melding : f.melding.charAt(0).toLowerCase() + f.melding.slice(1))).join(", ")}; deze rij wordt niet opgeslagen`;
}

/**
 * Plakken uit een spreadsheet: regels met tabs vullen de tabel vanaf de cel waarin wordt geplakt.
 * Geslacht wordt herkend (M, V, X, jongen, meisje), een team op naam; de rest wordt letterlijk overgenomen.
 */
export function plakken(
  rijen: Invoerrij[],
  start: { rij: number; kolom: Invoerkolom },
  tekst: string,
  teams: { id: string; naam: string }[],
  max: number,
): Invoerrij[] {
  const regels = tekst.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((r) => r.split("\t"));
  const uit = rijen.map((r) => ({ ...r }));
  const k0 = INVOERKOLOM.indexOf(start.kolom);
  regels.forEach((cellen, i) => {
    const n = start.rij + i;
    if (n >= max) return;
    while (uit.length <= n) uit.push(legeRij());
    const rij = uit[n]!;
    cellen.forEach((cel, j) => {
      const kolom = INVOERKOLOM[k0 + j];
      if (!kolom) return;
      const w = cel.trim();
      if (kolom === "geslacht") rij.geslacht = geslachtUitTekst(w) ?? "";
      else if (kolom === "teamId") rij.teamId = teams.find((t) => normaal(t.naam) === normaal(w))?.id ?? "";
      else rij[kolom] = w;
    });
  });
  return uit;
}

/** De rij zoals de API hem verwacht (invoerrij). */
export function naarInvoer(r: Invoerrij) {
  return {
    voornaam: r.voornaam.trim(),
    tussenvoegsel: r.tussenvoegsel.trim() || null,
    achternaam: r.achternaam.trim(),
    geboortejaar: Number(r.geboortejaar),
    geslacht: r.geslacht || null,
    knvbRelatienummer: r.knvbRelatienummer.trim() || null,
    teamId: r.teamId || null,
  };
}

export const spelersTekst = (n: number) => (n === 1 ? "1 speler" : `${n} spelers`);
