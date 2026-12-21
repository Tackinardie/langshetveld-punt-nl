/**
 * Teksten en rekenregels van platformbeheer: Clubs (P01), Club aanmaken (P02) en KNVB-standaarden (P03).
 * Puur, zodat ze los te testen zijn.
 */
import {
  SPELVORMCATEGORIE,
  spelvormcategorienaam,
  type ABONNEMENT_STATUS,
  type knvbRegel,
  type knvbStandaardDetail,
  type knvbStandaardKort,
  type PLATFORM_CLUBSTATUS,
  type platformClubDetail,
  type platformClubRij,
  type platformClubsAntwoord,
  type VERSIE,
} from "@langshetveld/shared";
import type { z } from "zod";
import { speeltijdTekst, spelvormTekst, VELDAFMETING_KORT, wisselTekst } from "../beheer/club/teksten";

export type Clubrij = z.infer<typeof platformClubRij>;
export type Clubdetail = z.infer<typeof platformClubDetail>;
export type ClubsAntwoord = z.infer<typeof platformClubsAntwoord>;
export type Standaard = z.infer<typeof knvbStandaardKort>;
export type StandaardDetail = z.infer<typeof knvbStandaardDetail>;
export type Regel = z.infer<typeof knvbRegel>;
type Abonnementstatus = (typeof ABONNEMENT_STATUS)[number];
type Versie = (typeof VERSIE)[number];

export const VERSIE_LABEL: Record<Versie, string> = { aftrap: "Aftrap", selectie: "Selectie", topklasse: "Topklasse" };
export const ABONNEMENT_LABEL: Record<Abonnementstatus, string> = {
  pilot: "Pilot",
  proef: "Proef",
  actief: "Actief",
  opgezegd: "Opgezegd",
  verlopen: "Verlopen",
};
export const CLUBSTATUS_LABEL: Record<(typeof PLATFORM_CLUBSTATUS)[number], string> = {
  uitgenodigd: "Uitgenodigd",
  actief: "Actief",
  gearchiveerd: "Gearchiveerd",
};
export const CLUBSTATUS_KLASSE: Record<(typeof PLATFORM_CLUBSTATUS)[number], string> = {
  uitgenodigd: " lhv-status--aandacht",
  actief: " lhv-status--succes",
  gearchiveerd: "",
};

/** Een einddatum is verplicht bij Proef en Opgezegd (zoals de API). */
export const einddatumVerplicht = (s: Abonnementstatus) => s === "proef" || s === "opgezegd";

/** "1 sep 2026" uit een tijdstip of datum. */
export function datumKort(t: string): string {
  const d = new Date(t.length === 10 ? `${t}T12:00:00` : t);
  return d.toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Amsterdam" }).replace(".", "");
}

/** Vandaag in Nederland als JJJJ-MM-DD. */
export const vandaag = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam" }).format(new Date());

/** Het lopende seizoen (1 juli t/m 30 juni) waarin een datum valt: "2026-2027". */
export function lopendSeizoen(d: string): string {
  const jaar = Number(d.slice(0, 4));
  const start = Number(d.slice(5, 7)) >= 7 ? jaar : jaar - 1;
  return `${start}-${start + 1}`;
}

/** Het volgende seizoen na "2026-2027": "2027-2028". */
export function volgendSeizoen(s: string): string {
  const start = Number(s.slice(0, 4)) + 1;
  return `${start}-${start + 1}`;
}

/** Kerncijfer Clubs: het aantal clubs met een clubbeheerder die nog niet actief is. */
export function nietActief(items: Clubrij[]): number {
  return items.filter((c) => c.status === "uitgenodigd").length;
}

/** Clubbeheerders die hun account nog niet hebben geactiveerd: voor "Opnieuw versturen". */
export const openBeheerders = (c: Clubrij) => c.clubbeheerders.filter((b) => b.status === "niet_geactiveerd");

// --- P03 -------------------------------------------------------------------------------------------

export const categorieNaam = (c: Regel["categorie"]) => spelvormcategorienaam(c);

export const regelTekst = {
  spelvorm: (r: Regel) => spelvormTekst(r.spelvorm),
  speeltijd: (r: Regel) => `${speeltijdTekst(r)}${r.timeOut ? " · time-out" : ""}`,
  wisselregel: (r: Regel) => wisselTekst(r),
  veldafmeting: (r: Regel) => VELDAFMETING_KORT[r.veldafmeting],
};
export type Regelkolom = keyof typeof regelTekst;

/**
 * De standaard waarmee een concept vergeleken wordt: de laatste eerdere (zoals de API kopieert).
 * Lijst is nieuwste bovenaan.
 */
export function vorigeStandaard(lijst: Standaard[], s: Standaard): Standaard | null {
  return [...lijst].filter((x) => x.seizoen < s.seizoen).sort((a, b) => b.seizoen.localeCompare(a.seizoen))[0] ?? null;
}

/** Per kolom de oude tekst als die anders is dan in de vorige standaard; nieuw = de categorie stond er niet in. */
export function verschillen(regel: Regel, vorige: Regel[] | null): { nieuw: boolean; oud: Partial<Record<Regelkolom, string>> } {
  if (!vorige) return { nieuw: false, oud: {} };
  const v = vorige.find((x) => x.categorie === regel.categorie);
  if (!v) return { nieuw: true, oud: {} };
  const oud: Partial<Record<Regelkolom, string>> = {};
  for (const k of Object.keys(regelTekst) as Regelkolom[]) {
    if (regelTekst[k](v) !== regelTekst[k](regel)) oud[k] = regelTekst[k](v);
  }
  return { nieuw: false, oud };
}

/** Aantal gewijzigde of nieuwe regels, en categorieën die zijn weggehaald. */
export function aantalGewijzigd(regels: Regel[], vorige: Regel[] | null): number {
  if (!vorige) return 0;
  const gewijzigd = regels.filter((r) => {
    const v = verschillen(r, vorige);
    return v.nieuw || Object.keys(v.oud).length > 0;
  }).length;
  const weg = vorige.filter((v) => !regels.some((r) => r.categorie === v.categorie)).length;
  return gewijzigd + weg;
}

export const regelsTekst = (n: number) => `${n} ${n === 1 ? "regel" : "regels"}`;

/** Invoer van het formulier Regel toevoegen of bewerken (P03). */
export type Regelinvoer = Pick<Regel, "categorie" | "spelvorm" | "periodes" | "minutenPerPeriode" | "timeOut" | "wisselregel" | "maxWissels" | "veldafmeting"> & {
  bronUrl: string;
};

const NIEUWE_REGEL: Omit<Regelinvoer, "categorie"> = {
  spelvorm: 11,
  periodes: 2,
  minutenPerPeriode: 45,
  timeOut: false,
  wisselregel: "doorlopend",
  maxWissels: null,
  veldafmeting: "heel",
  bronUrl: "",
};

/**
 * Beginwaarden voor een nieuwe regel: de eerste categorie die nog geen regel heeft, met de instellingen
 * van de regel die in dit scherm het laatst is toegevoegd; anders die van de regel van de categorie
 * ervoor (O8 begint als O7); anders vaste waarden.
 */
export function nieuweRegelinvoer(items: Regel[], laatstToegevoegd: Regelinvoer | null): Regelinvoer {
  const vrij = SPELVORMCATEGORIE.filter((c) => !items.some((r) => r.categorie === c));
  const categorie = vrij[0] ?? SPELVORMCATEGORIE[0];
  const plek = SPELVORMCATEGORIE.indexOf(categorie);
  const ervoor = [...items]
    .filter((r) => SPELVORMCATEGORIE.indexOf(r.categorie) < plek)
    .sort((a, b) => SPELVORMCATEGORIE.indexOf(b.categorie) - SPELVORMCATEGORIE.indexOf(a.categorie))[0];
  const bron = laatstToegevoegd ?? (ervoor ? { ...ervoor, bronUrl: ervoor.bronUrl ?? "" } : null);
  if (!bron) return { categorie, ...NIEUWE_REGEL };
  return {
    categorie,
    spelvorm: bron.spelvorm,
    periodes: bron.periodes,
    minutenPerPeriode: bron.minutenPerPeriode,
    timeOut: bron.timeOut,
    wisselregel: bron.wisselregel,
    maxWissels: bron.maxWissels,
    veldafmeting: bron.veldafmeting,
    bronUrl: bron.bronUrl,
  };
}
