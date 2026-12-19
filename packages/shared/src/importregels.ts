/**
 * S17 Spelers importeren: welke velden een import kent, hoe kolomnamen worden herkend en hoe een regel
 * wordt gelezen. Gedeeld, zodat de front-end hetzelfde voorstel en dezelfde meldingen toont als de API.
 *
 * Privacy bij import: alleen velden uit het gegevenswoordenboek (4.6, 4.7); van een geboortedatum wordt
 * alleen het jaar bewaard. Kolommen die niet aan een veld zijn gekoppeld, worden nooit gelezen.
 */
import { type Geslacht, type VOORKEURSVOET } from "./keuzelijsten.js";

export const IMPORTVELD = [
  "voornaam",
  "tussenvoegsel",
  "achternaam",
  "geboortejaar",
  "geboortedatum",
  "geslacht",
  "knvbRelatienummer",
  "voorkeursvoet",
  "team",
  "rugnummer",
] as const;
export type Importveld = (typeof IMPORTVELD)[number];

export const IMPORTVELD_LABEL: Record<Importveld, string> = {
  voornaam: "Voornaam",
  tussenvoegsel: "Tussenvoegsel",
  achternaam: "Achternaam",
  geboortejaar: "Geboortejaar",
  geboortedatum: "Geboortedatum (alleen het jaar wordt bewaard)",
  geslacht: "Geslacht",
  knvbRelatienummer: "KNVB-relatienummer",
  voorkeursvoet: "Voorkeursvoet",
  team: "Team",
  rugnummer: "Rugnummer",
};

/** Kolomnamen zoals ze in een ledenadministratie of spreadsheet voorkomen, na normaliseren (zie hieronder). */
const KOLOMNAMEN: Record<Importveld, string[]> = {
  voornaam: ["voornaam", "roepnaam", "voornamen", "firstname", "naamroep"],
  tussenvoegsel: ["tussenvoegsel", "tussenvoegsels", "voorvoegsel", "voorvoegsels", "tussenv", "tv", "prefix", "infix"],
  achternaam: ["achternaam", "familienaam", "geslachtsnaam", "lastname", "surname"],
  geboortejaar: ["geboortejaar", "jaar", "gebjaar", "birthyear", "jaargang"],
  geboortedatum: ["geboortedatum", "gebdatum", "geboortedat", "geborenop", "geboren", "dateofbirth", "birthdate", "dob"],
  geslacht: ["geslacht", "gender", "sekse", "mv", "jm"],
  knvbRelatienummer: ["knvbrelatienummer", "relatienummer", "relatiecode", "relatienr", "knvbnummer", "knvbnr", "knvbid", "sportlinkid", "bondsnummer"],
  voorkeursvoet: ["voorkeursvoet", "voet", "trapvoet", "favorietevoet"],
  team: ["team", "teamnaam", "elftal", "teams", "huidigteam"],
  rugnummer: ["rugnummer", "rugnr", "nummer", "shirtnummer"],
};

/** Kleine letters, zonder spaties, leestekens en accenten: "Geb. datum" wordt "gebdatum". */
export function normaliseerKolomnaam(naam: string): string {
  return naam
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Het voorgestelde veld voor een kolomnaam, of null (Overslaan). */
export function stelVeldVoor(kolomnaam: string): Importveld | null {
  const n = normaliseerKolomnaam(kolomnaam);
  if (!n) return null;
  for (const veld of IMPORTVELD) if (KOLOMNAMEN[veld].includes(n)) return veld;
  return null;
}

/**
 * Voorstel voor alle kolommen: elk veld hoogstens één keer, de eerste passende kolom wint.
 * Bijvoorbeeld bij "Naam" én "Achternaam" krijgt "Achternaam" het veld, als die eerder herkend is.
 */
export function stelKoppelingVoor(kolomnamen: readonly string[]): (Importveld | null)[] {
  const voorstel = kolomnamen.map(stelVeldVoor);
  const exact = new Set<Importveld>();
  // Eerst de kolommen waarvan de naam precies het veld is, dan de varianten.
  kolomnamen.forEach((k, i) => {
    const v = voorstel[i];
    if (v && normaliseerKolomnaam(k) === normaliseerKolomnaam(v)) exact.add(v);
  });
  const gebruikt = new Set<Importveld>();
  return voorstel.map((v, i) => {
    if (!v) return null;
    const isExact = normaliseerKolomnaam(kolomnamen[i]!) === normaliseerKolomnaam(v);
    if (gebruikt.has(v) || (exact.has(v) && !isExact)) return null;
    gebruikt.add(v);
    return v;
  });
}

/** Wat een regel van het bestand oplevert: alleen velden met een waarde. */
export type Importwaarden = {
  voornaam: string;
  tussenvoegsel: string | null;
  achternaam: string;
  geboortejaar: number;
  geslacht: Geslacht | null;
  knvbRelatienummer: string | null;
  voorkeursvoet: (typeof VOORKEURSVOET)[number] | null;
  team: string | null;
  rugnummer: number | null;
};

export type Importregel = { ok: true; waarden: Importwaarden } | { ok: false; reden: string };

const GESLACHT_WAARDEN: Record<string, Geslacht> = {
  m: "jongen_man",
  man: "jongen_man",
  mannelijk: "jongen_man",
  jongen: "jongen_man",
  j: "jongen_man",
  male: "jongen_man",
  heer: "jongen_man",
  v: "meisje_vrouw",
  vrouw: "meisje_vrouw",
  vrouwelijk: "meisje_vrouw",
  meisje: "meisje_vrouw",
  f: "meisje_vrouw",
  female: "meisje_vrouw",
  w: "meisje_vrouw",
  x: "anders",
  anders: "anders",
  overig: "anders",
  onbekend: "anders",
};

/** Geslacht uit vrije tekst (M, V, X, jongen, meisje …), zoals bij importeren en plakken in S24; anders null. */
export function geslachtUitTekst(tekst: string): Geslacht | null {
  return GESLACHT_WAARDEN[normaliseerKolomnaam(tekst)] ?? null;
}

const VOET_WAARDEN: Record<string, (typeof VOORKEURSVOET)[number]> = {
  l: "links",
  links: "links",
  left: "links",
  r: "rechts",
  rechts: "rechts",
  right: "rechts",
  b: "beide",
  beide: "beide",
  tweebenig: "beide",
  both: "beide",
};

/**
 * Het jaar uit een geboortedatum: 15-03-2016, 15/3/2016, 2016-03-15 of een datumgetal uit Excel
 * (dagen sinds 30-12-1899). Dag en maand worden alleen gecontroleerd, niet bewaard.
 */
export function jaarUitDatum(tekst: string): number | null {
  const t = tekst.trim();
  let d: number, m: number, j: number;
  let r = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t);
  if (r) [d, m, j] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if ((r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/.exec(t))) [j, m, d] = [Number(r[1]), Number(r[2]), Number(r[3])];
  else if (/^\d{5}(\.\d+)?$/.test(t)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(t)) * 86_400_000).getUTCFullYear();
  else return null;
  const datum = new Date(Date.UTC(j, m - 1, d));
  if (datum.getUTCFullYear() !== j || datum.getUTCMonth() !== m - 1 || datum.getUTCDate() !== d) return null;
  return j;
}

/** Leest één regel volgens de koppeling; een lege cel is geen waarde. */
export function leesImportregel(cellen: Partial<Record<Importveld, string | null>>, huidigJaar: number): Importregel {
  const w = (v: Importveld) => {
    const x = cellen[v]?.replace(/\s+/g, " ").trim();
    return x ? x : null;
  };
  const fout = (reden: string): Importregel => ({ ok: false, reden });

  const voornaam = w("voornaam");
  const achternaam = w("achternaam");
  if (!voornaam) return fout("Voornaam ontbreekt");
  if (!achternaam) return fout("Achternaam ontbreekt");
  if (voornaam.length > 40) return fout("Voornaam is langer dan 40 tekens");
  if (achternaam.length > 60) return fout("Achternaam is langer dan 60 tekens");
  const tussenvoegsel = w("tussenvoegsel");
  if (tussenvoegsel && tussenvoegsel.length > 15) return fout("Tussenvoegsel is langer dan 15 tekens");

  let geboortejaar: number | null = null;
  const jaartekst = w("geboortejaar");
  if (jaartekst) {
    if (!/^\d{4}$/.test(jaartekst)) return fout(`Geboortejaar "${jaartekst}" is geen jaartal`);
    geboortejaar = Number(jaartekst);
  } else {
    const datumtekst = w("geboortedatum");
    if (datumtekst) {
      geboortejaar = jaarUitDatum(datumtekst);
      if (geboortejaar === null) return fout("Geboortedatum is geen geldige datum (bijv. 15-03-2016)");
    }
  }
  if (geboortejaar === null) return fout("Geboortejaar of geboortedatum ontbreekt");
  if (geboortejaar < 1940 || geboortejaar > huidigJaar) return fout(`Geboortejaar ${geboortejaar} ligt niet tussen 1940 en ${huidigJaar}`);

  let geslacht: Geslacht | null = null;
  const g = w("geslacht");
  if (g) {
    geslacht = geslachtUitTekst(g);
    if (!geslacht) return fout(`Geslacht "${g}" is niet herkend (gebruik M, V of X)`);
  }
  let voorkeursvoet: Importwaarden["voorkeursvoet"] = null;
  const v = w("voorkeursvoet");
  if (v) {
    voorkeursvoet = VOET_WAARDEN[normaliseerKolomnaam(v)] ?? null;
    if (!voorkeursvoet) return fout(`Voorkeursvoet "${v}" is niet herkend (gebruik links, rechts of beide)`);
  }
  const knvbRelatienummer = w("knvbRelatienummer");
  if (knvbRelatienummer && knvbRelatienummer.length > 20) return fout("KNVB-relatienummer is langer dan 20 tekens");
  let rugnummer: number | null = null;
  const r = w("rugnummer");
  if (r) {
    if (!/^\d{1,2}$/.test(r) || Number(r) < 1) return fout(`Rugnummer "${r}" ligt niet tussen 1 en 99`);
    rugnummer = Number(r);
  }
  const team = w("team");
  if (team && team.length > 60) return fout("Teamnaam is langer dan 60 tekens");
  return {
    ok: true,
    waarden: { voornaam, tussenvoegsel, achternaam, geboortejaar, geslacht, knvbRelatienummer, voorkeursvoet, team, rugnummer },
  };
}

/** Teamnamen vergelijken zonder hoofdletters en spaties: "jo11-2" en "JO 11-2" zijn JO11-2. */
export const normaliseerTeamnaam = (naam: string) => naam.toLowerCase().replace(/\s+/g, "");

/** Kolommen van het CSV-sjabloon (S17: link naar het sjabloon). */
export const IMPORTSJABLOON_KOLOMMEN = [
  "Voornaam",
  "Tussenvoegsel",
  "Achternaam",
  "Geboortedatum",
  "Geslacht",
  "KNVB-relatienummer",
  "Voorkeursvoet",
  "Team",
  "Rugnummer",
] as const;
