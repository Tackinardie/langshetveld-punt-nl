/**
 * Rekenregels en teksten van Analyse (S28): tabbladen, sorteren van de teamtabel, de schaal van de
 * leeftijdsopbouw en de query voor de API. Puur, zodat ze los te testen zijn.
 */
import type { BezettingAntwoord, DoorstroomAntwoord, DoorstroomKolom } from "@langshetveld/shared";

export type BezettingTeam = BezettingAntwoord["teams"][number];
export type Leeftijdsjaar = BezettingAntwoord["leeftijdsopbouw"][number];
export type DoorstroomRij = DoorstroomAntwoord["rijen"][number];

export type Tab = {
  sleutel: string;
  label: string;
  /** Vult zich vanaf fase 2 (coach-app). */
  fase2?: { titel: string; tekst: string };
};

const FASE2_TITEL = "Beschikbaar zodra de coach-app in gebruik is";

export const TABBLADEN: Tab[] = [
  { sleutel: "bezetting", label: "Bezetting" },
  { sleutel: "doorstroom", label: "Doorstroom" },
  {
    sleutel: "ranglijst",
    label: "Ranglijst",
    fase2: {
      titel: FASE2_TITEL,
      tekst: "Ranglijsten op speeltijd, opkomst, doelpunten, assists en beoordeling komen uit wat coaches vastleggen. Vanaf fase 2 staan hier de ranglijsten per lichting, categorie of team.",
    },
  },
  {
    sleutel: "speeltijd",
    label: "Speeltijd",
    fase2: {
      titel: FASE2_TITEL,
      tekst: "Speeltijd per team en per speler komt uit de wedstrijden die coaches vastleggen. Vanaf fase 2 staan hier de verdeling en de spelers die structureel minder spelen.",
    },
  },
  {
    sleutel: "aanwezigheid",
    label: "Aanwezigheid",
    fase2: {
      titel: FASE2_TITEL,
      tekst: "Aanwezigheid komt uit de trainingen die coaches bijhouden. Vanaf fase 2 staat hier de trainingsopkomst per team en per speler, met het verloop per maand.",
    },
  },
  {
    sleutel: "resultaten",
    label: "Resultaten",
    fase2: {
      titel: FASE2_TITEL,
      tekst: "Uitslagen komen uit de wedstrijden die coaches vastleggen. Vanaf fase 2 staan hier per team de wedstrijden, gewonnen, gelijk, verloren en het doelsaldo.",
    },
  },
  {
    sleutel: "ontwikkeling",
    label: "Ontwikkeling",
    fase2: {
      titel: FASE2_TITEL,
      tekst: "Beoordelingen komen uit de coach-app. Vanaf fase 2 staat hier de gemiddelde beoordeling per onderdeel, per team en per geboortejaar, en de ontwikkeling van spelers over meerdere seizoenen.",
    },
  },
];

export function tabVan(sleutel: string | undefined): Tab | null {
  return TABBLADEN.find((t) => t.sleutel === (sleutel ?? "bezetting")) ?? null;
}

// --- Teksten ---------------------------------------------------------------------------------------

export const spelvormTekst = (spelersOpVeld: number) => `${spelersOpVeld}-tegen-${spelersOpVeld}`;

/** "+6", "0" of "−2" (met een echt minteken). */
export function verschilTekst(n: number): string {
  if (n > 0) return `+${n}`;
  if (n < 0) return `−${-n}`;
  return "0";
}

export const percentageTekst = (p: number | null) => (p === null ? "—" : `${p}%`);

export const aantalSpelers = (n: number) => `${n} ${n === 1 ? "speler" : "spelers"}`;

// --- Sorteren van de teamtabel ---------------------------------------------------------------------

export type Teamkolom = "naam" | "spelvorm" | "vast" | "invallers" | "veld" | "verschil" | "coach" | "staf";
export type Teamsortering = { kolom: Teamkolom; oplopend: boolean };

export const TEAMKOLOMMEN: { kolom: Teamkolom; label: string; getal?: boolean }[] = [
  { kolom: "naam", label: "Team" },
  { kolom: "spelvorm", label: "Spelvorm" },
  { kolom: "vast", label: "Vast", getal: true },
  { kolom: "invallers", label: "Inv.", getal: true },
  { kolom: "veld", label: "Veld", getal: true },
  { kolom: "verschil", label: "Verschil", getal: true },
  { kolom: "coach", label: "Coach" },
  { kolom: "staf", label: "Staf", getal: true },
];

/** Teamnamen natuurlijk: JO9-2 vóór JO10-1. */
const natuurlijk = new Intl.Collator("nl", { numeric: true, sensitivity: "base" });

function waarde(t: BezettingTeam, k: Teamkolom): number | string {
  switch (k) {
    case "naam":
      return t.naam;
    case "spelvorm":
    case "veld":
      return t.spelvorm;
    case "vast":
      return t.vast;
    case "invallers":
      return t.invallers;
    case "verschil":
      return t.verschil;
    case "coach":
      return t.coach ? 1 : 0;
    case "staf":
      return t.overigeStaf;
  }
}

/** Sorteert op de kolom; bij gelijke waarden op teamnaam. De API levert de teams op naam. */
export function sorteerTeams(teams: BezettingTeam[], s: Teamsortering): BezettingTeam[] {
  const richting = s.oplopend ? 1 : -1;
  return [...teams].sort((a, b) => {
    const x = waarde(a, s.kolom);
    const y = waarde(b, s.kolom);
    const c = typeof x === "string" ? natuurlijk.compare(x, y as string) : x - (y as number);
    return c !== 0 ? c * richting : natuurlijk.compare(a.naam, b.naam);
  });
}

// --- Leeftijdsopbouw -------------------------------------------------------------------------------

/** Een nette bovengrens en stappen voor de y-as: 45 → 50 in stappen van 10. */
export function schaal(max: number): { top: number; stap: number } {
  if (max <= 0) return { top: 10, stap: 2 };
  const ruw = max / 5;
  const macht = 10 ** Math.floor(Math.log10(ruw));
  const stap = [1, 2, 5, 10].map((f) => f * macht).find((s) => s >= ruw) ?? 10 * macht;
  return { top: Math.ceil(max / stap) * stap, stap: Math.max(1, stap) };
}

/** Om de hoeveel staven een jaartal past: hooguit zestien labels op de as (1, 2, 5 of 10). */
export function labelstap(aantal: number): number {
  return [1, 2, 5, 10].find((st) => Math.ceil(aantal / st) <= 16) ?? Math.ceil(aantal / 16);
}

export function tooltipTekst(j: Leeftijdsjaar): { kop: string; verdeling: string } {
  return {
    kop: `${j.geboortejaar} · ${j.leeftijdscategorie} · ${aantalSpelers(j.totaal)}`,
    verdeling: `Jongens ${j.jongens} · Meisjes ${j.meisjes} · Onbekend ${j.onbekend}`,
  };
}

// --- Doorstroom ------------------------------------------------------------------------------------

export const DOORSTROOMKOLOMMEN: { kolom: DoorstroomKolom; veld: keyof Omit<DoorstroomRij, "geboortejaar" | "leeftijdscategorie" | "percentageBehouden" | "vanAndereLichting">; label: string }[] = [
  { kolom: "vorig_seizoen", veld: "vorigSeizoen", label: "Vorig seizoen" },
  { kolom: "behouden", veld: "behouden", label: "Behouden" },
  { kolom: "nieuw", veld: "nieuw", label: "Nieuw" },
  { kolom: "vertrokken", veld: "vertrokken", label: "Vertrokken" },
  { kolom: "naar_andere_lichting", veld: "naarAndereLichting", label: "Naar andere lichting" },
  { kolom: "dit_seizoen", veld: "ditSeizoen", label: "Dit seizoen" },
];

export const DOORSTROOMKOLOM_TITEL: Record<DoorstroomKolom, string> = {
  vorig_seizoen: "Vorig seizoen",
  behouden: "Behouden",
  nieuw: "Nieuw",
  vertrokken: "Vertrokken",
  naar_andere_lichting: "Naar andere lichting",
  dit_seizoen: "Dit seizoen",
};

// --- Query -----------------------------------------------------------------------------------------

export type Filters = { lichting: string | null; categorie: string | null; team: string | null };

/** De query voor de API: alleen ingevulde filters, in vaste volgorde. */
export function analyseQuery(seizoen: string | null, f: Partial<Filters>, extra: Record<string, string | number | undefined> = {}): string {
  const z = new URLSearchParams();
  if (seizoen) z.set("seizoen", seizoen);
  if (f.lichting) z.set("lichting", f.lichting);
  if (f.categorie) z.set("categorie", f.categorie);
  if (f.team) z.set("team", f.team);
  for (const [k, v] of Object.entries(extra)) if (v !== undefined) z.set(k, String(v));
  const s = z.toString();
  return s ? `?${s}` : "";
}

/**
 * Houdt alleen filters over die nog bestaan in de keuzes: een opgeheven lichting of een team uit een
 * ander seizoen valt terug op "Alle". Een team dat niet bij de gekozen categorie hoort ook.
 */
export function geldigeFilters(
  f: Filters,
  keuzes: { lichtingen: { id: string }[]; categorieen: { id: string }[]; teams: { id: string; categorie: string }[] },
): Filters {
  const lichting = f.lichting && keuzes.lichtingen.some((l) => l.id === f.lichting) ? f.lichting : null;
  const categorie = f.categorie && keuzes.categorieen.some((c) => c.id === f.categorie) ? f.categorie : null;
  const team = keuzes.teams.find((t) => t.id === f.team && (!categorie || t.categorie === categorie));
  return { lichting, categorie, team: team?.id ?? null };
}
