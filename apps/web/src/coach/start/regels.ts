/** Regels van het startscherm (C01): welke wedstrijd voorop staat en wat de coach als eerste moet doen. */
import type { TrainingAntwoord, WedstrijdAntwoord } from "@langshetveld/shared";
import type { Teamrecht } from "../omgeving";

const MINUUT = 60_000;
const DAG = 24 * 60 * MINUUT;
/** Tussen twee periodes rekenen we een kwartier rust. */
const RUST = 15;
/** Zo lang vraagt het startscherm nog om het verloop van een gespeelde wedstrijd. */
const NAZORG = 7 * DAG;

export const eindeVan = (w: Pick<WedstrijdAntwoord, "aanvang" | "periodes" | "minutenPerPeriode">) =>
  Date.parse(w.aanvang) + (w.periodes * w.minutenPerPeriode + (w.periodes - 1) * RUST) * MINUUT;

/**
 * De wedstrijd voor de grote tegel. Een gespeelde wedstrijd zonder afgerond verloop gaat voor, tot een
 * week na afloop of tot een dag voor de volgende wedstrijd.
 */
export function eersteWedstrijd(items: WedstrijdAntwoord[], nu: number): { wedstrijd: WedstrijdAntwoord; naAfloop: boolean } | null {
  const open = items.filter((w) => w.status === "gepland" || w.status === "bezig").sort((a, b) => a.aanvang.localeCompare(b.aanvang));
  const komend = open.find((w) => eindeVan(w) > nu);
  const voorbij = open.filter((w) => eindeVan(w) <= nu && nu - eindeVan(w) <= NAZORG).at(-1);
  if (voorbij && (!komend || Date.parse(komend.aanvang) - nu > DAG)) return { wedstrijd: voorbij, naAfloop: true };
  return komend ? { wedstrijd: komend, naAfloop: false } : null;
}

export type Stap = { label: string; tekst: string; klaar: boolean };

const aantal = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`;

export function stappen({ selectie: { gekozen, opgesteld }, spelvorm }: Pick<WedstrijdAntwoord, "selectie" | "spelvorm">): Stap[] {
  return [
    { label: "Selectie", klaar: gekozen > 0, tekst: gekozen ? `${aantal(gekozen, "speler", "spelers")} gekozen` : "Nog niet gekozen" },
    { label: "Opstelling", klaar: opgesteld >= spelvorm, tekst: opgesteld ? `${opgesteld} van ${spelvorm} op het veld` : "Nog niet gemaakt" },
  ];
}

/** De knop op de grote tegel: de eerste stap die nog open staat en die deze gebruiker mag doen. */
export function volgendeActie(p: {
  id: string;
  naAfloop: boolean;
  stappen: Stap[];
  magSelectie: boolean;
  magRegistreren: boolean;
}): { label: string; pad: string } {
  const basis = `/coach/wedstrijden/${p.id}`;
  if (p.naAfloop) return p.magRegistreren ? { label: "Verloop invullen", pad: `${basis}/verloop` } : { label: "Wedstrijd bekijken", pad: basis };
  const [selectie, opstelling] = p.stappen;
  if (p.magSelectie && selectie && !selectie.klaar) return { label: "Selectie kiezen", pad: `${basis}/selectie` };
  if (p.magSelectie && opstelling && !opstelling.klaar) return { label: "Opstelling maken", pad: `${basis}/opstelling` };
  return opstelling?.klaar ? { label: "Opstelling bekijken", pad: `${basis}/opstelling` } : { label: "Wedstrijd bekijken", pad: basis };
}

/** Datum en tijd in Nederland als "2026-10-07 17:30", om met trainingen te vergelijken. */
export const lokaal = (nu: number) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam", dateStyle: "short", timeStyle: "short" }).format(nu);

/** Hoogstens drie trainingen: de laatste als de aanwezigheid nog ontbreekt, en daarna de volgende. */
export function trainingenVoorop(items: TrainingAntwoord[], nu: number): { training: TrainingAntwoord; invullen: boolean }[] {
  const grens = lokaal(nu);
  const vanaf = lokaal(nu - NAZORG).slice(0, 10);
  const begin = (t: TrainingAntwoord) => `${t.datum} ${t.begintijd}`;
  const gehouden = items.filter((t) => t.status !== "afgelast" && begin(t) <= grens && t.datum >= vanaf).at(-1);
  // Alleen vooraf ingevulde afmeldingen telt nog niet als ingevuld (zie ook trainingen/regels.ts).
  const invullen = gehouden && gehouden.aanwezig === 0 ? [{ training: gehouden, invullen: true }] : [];
  const komend = items.filter((t) => begin(t) > grens).map((training) => ({ training, invullen: false }));
  return [...invullen, ...komend].slice(0, 3);
}

export function resultaten(items: WedstrijdAntwoord[]) {
  const gespeeld = items.filter((w) => w.status === "gespeeld" && w.stand).sort((a, b) => a.aanvang.localeCompare(b.aanvang));
  const tel = (f: (v: number, t: number) => boolean) => gespeeld.filter((w) => f(w.stand!.voor, w.stand!.tegen)).length;
  return { gespeeld: gespeeld.length, gewonnen: tel((v, t) => v > t), gelijk: tel((v, t) => v === t), verloren: tel((v, t) => v < t), laatste: gespeeld.at(-1) ?? null };
}

/** De uitslag als thuis – uit, zoals op het scorebord. */
export const uitslag = (w: Pick<WedstrijdAntwoord, "thuisUit" | "stand">) =>
  w.stand ? (w.thuisUit === "thuis" ? `${w.stand.voor} – ${w.stand.tegen}` : `${w.stand.tegen} – ${w.stand.voor}`) : "";

const hoofdletter = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const deel = (opties: Intl.DateTimeFormatOptions) => (d: string) =>
  new Date(d.length === 10 ? `${d}T12:00:00Z` : d).toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam", ...opties }).replace(".", "");
export const dagkort = (d: string) => hoofdletter(deel({ weekday: "short" })(d));
export const datum = deel({ day: "numeric", month: "long" });
export const dagmaand = deel({ day: "numeric", month: "short" });
export const klok = deel({ hour: "2-digit", minute: "2-digit" });

/** "Sportpark De Kade – veld 2A" wordt "veld 2A": bij het eigen sportpark is het veld genoeg. */
export const veldKort = (naam: string) => naam.split(" – ").at(-1)!;

export const isJa = (r: Teamrecht) => r === "ja";
