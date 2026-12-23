/**
 * Rekenregels en teksten van Analyse (S28): tabbladen, sorteren van de teamtabel, de schaal van de
 * leeftijdsopbouw en de query voor de API. Puur, zodat ze los te testen zijn.
 */
import type { BezettingAntwoord, DoorstroomAntwoord, DoorstroomKolom, SeizoenKort } from "@langshetveld/shared";
import { SEIZOEN_STATUS_LABEL } from "../omgeving";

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

/** "2027-2028 (in voorbereiding)" in de seizoenkeuze; het actieve seizoen zonder toevoeging. */
export const seizoenKeuzeTekst = (s: Pick<SeizoenKort, "naam" | "status">) =>
  s.status === "actief" ? s.naam : `${s.naam} (${SEIZOEN_STATUS_LABEL[s.status].toLowerCase()})`;

/** Wat er bij een seizoen in voorbereiding nog niet vaststaat, per tabblad van fase 1. */
export function voorlopigTekst(tab: string, seizoen: string): string {
  return tab === "doorstroom"
    ? `Seizoen ${seizoen} is nog niet geactiveerd. Deze vergelijking is een tussenstand: wie nog stopt, telt pas als vertrokken zodra dat is vastgelegd, en de indeling kan nog wijzigen.`
    : `Seizoen ${seizoen} is nog niet geactiveerd. Dit is de bezetting volgens de indeling tot nu toe; teams, spelers en staf kunnen nog wijzigen.`;
}

// --- Sorteren van de teamtabel ---------------------------------------------------------------------

export type Teamkolom = "naam" | "spelvorm" | "vast" | "invallers" | "veld" | "verschil" | "coach" | "staf";
export type Teamsortering = { kolom: Teamkolom; oplopend: boolean };

export const TEAMKOLOMMEN: { kolom: Teamkolom; label: string; uitleg: string; getal?: boolean }[] = [
  { kolom: "naam", label: "Team", uitleg: "De naam van het team. Klik op een regel om het team te openen." },
  { kolom: "spelvorm", label: "Spelvorm", uitleg: "Hoeveel spelers per team tegelijk spelen, volgens de spelvorm van het team. Bijvoorbeeld 6-tegen-6." },
  { kolom: "vast", label: "Vast", uitleg: "Aantal vaste spelers: spelers die dit team als eigen team hebben. Invallers tellen niet mee.", getal: true },
  { kolom: "invallers", label: "Inv.", uitleg: "Invallers: spelers die bij dit team kunnen invallen, naast de vaste spelers.", getal: true },
  { kolom: "veld", label: "Veld", uitleg: "Aantal spelers dat tegelijk op het veld staat, inclusief de keeper.", getal: true },
  {
    kolom: "verschil",
    label: "Verschil",
    uitleg: "Vaste spelers min spelers op het veld. +3 betekent drie wisselspelers; een getal onder nul (oranje stip) betekent dat het team te weinig vaste spelers heeft.",
    getal: true,
  },
  { kolom: "coach", label: "Coach", uitleg: "Ja als minstens één staflid de rol Coach heeft bij dit team. Een trainer of assistent telt hier niet, maar bij Staf." },
  { kolom: "staf", label: "Staf", uitleg: "Aantal overige stafleden: trainers, assistenten en teammanagers. Wie coach is, telt hier niet mee.", getal: true },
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

/** Koppen die in de leeftijdsopbouw en in Doorstroom hetzelfde betekenen. */
export const UITLEG = {
  geboortejaar: "Spelers zijn gegroepeerd op het jaar waarin ze zijn geboren.",
  leeftijdscategorie: "De leeftijdscategorie die in het gekozen seizoen bij dit geboortejaar hoort, bijvoorbeeld O11. Het team van een speler kan anders zijn.",
  onbekend: "Spelers van wie het geslacht niet is ingevuld, of als anders is vastgelegd.",
  totaal: "Alle spelers van dit geboortejaar binnen de gekozen filters.",
  percentageBehouden: "Welk deel van de spelers van vorig seizoen is gebleven. Spelers die naar een andere lichting zijn gegaan, tellen niet als verlies.",
} as const;

export const DOORSTROOMKOLOMMEN: {
  kolom: DoorstroomKolom;
  veld: keyof Omit<DoorstroomRij, "geboortejaar" | "leeftijdscategorie" | "percentageBehouden" | "vanAndereLichting">;
  label: string;
  uitleg: string;
}[] = [
  { kolom: "vorig_seizoen", veld: "vorigSeizoen", label: "Vorig seizoen", uitleg: "Aantal spelers dat vorig seizoen bij deze groep hoorde, ook wie tijdens dat seizoen is gestopt. De groep is wat je in de filters kiest: de hele club, een lichting of een categorie." },
  { kolom: "behouden", veld: "behouden", label: "Behouden", uitleg: "Spelers die vorig seizoen bij deze groep hoorden en dit seizoen ook." },
  { kolom: "nieuw", veld: "nieuw", label: "Nieuw", uitleg: "Spelers die dit seizoen bij deze groep horen en vorig seizoen niet. Ze zijn nieuw bij de club of komen uit een andere groep." },
  { kolom: "vertrokken", veld: "vertrokken", label: "Vertrokken", uitleg: "Spelers die vorig seizoen bij deze groep hoorden en zijn gestopt bij de club, tijdens dat seizoen of erna." },
  { kolom: "naar_andere_lichting", veld: "naarAndereLichting", label: "Naar andere lichting", uitleg: "Spelers die nog lid zijn van de club, maar dit seizoen buiten deze groep vallen, bijvoorbeeld van Onderbouw naar Bovenbouw." },
  { kolom: "dit_seizoen", veld: "ditSeizoen", label: "Dit seizoen", uitleg: "Aantal spelers dat in het gekozen seizoen bij deze groep hoort: behouden plus nieuw." },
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
