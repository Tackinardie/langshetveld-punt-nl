/** Weergave van keuzelijsten uit 4.10 en S08 (spelvorm, speeltijd, veld), ook voor Teams in deel 4. */
import type { z } from "zod";
import type { spelvormWaarden } from "@langshetveld/shared";

export const VELDAFMETING_LABEL = { kwart: "Kwart veld 42 × 30 m", half: "Halve veld 64 × 42 m", heel: "Heel veld 105 × 68 m" } as const;
export const VELDAFMETING_KORT = { kwart: "Kwart veld", half: "Halve veld", heel: "Heel veld" } as const;
/** Verhouding van de velden op de plattegrond, in meters (lengte × breedte). */
export const VELDMATEN = { kwart: [42, 30], half: [64, 42], heel: [105, 68] } as const;
export const ONDERGROND_LABEL = { kunstgras: "Kunstgras", natuurgras: "Natuurgras" } as const;
export const OPDELING_LABEL = { niet: "Niet opgedeeld", helften: "2 helften", kwarten: "4 kwarten" } as const;
export const WISSELREGEL_LABEL = { doorlopend: "Doorlopend wisselen", maximaal: "Maximaal aantal wissels" } as const;

type Waarden = z.infer<typeof spelvormWaarden>;

export const spelvormTekst = (n: number) => `${n}-tegen-${n}`;
export const speeltijdTekst = (w: Pick<Waarden, "periodes" | "minutenPerPeriode">) => `${w.periodes} × ${w.minutenPerPeriode} min`;
export const wisselTekst = (w: Pick<Waarden, "wisselregel" | "maxWissels">) =>
  w.wisselregel === "doorlopend" ? "Doorlopend" : `Max. ${w.maxWissels ?? "?"} wissels`;

/** "2 helften: 2A, 2B" of "4 kwarten: 3A t/m 3D" (S08). */
export function opdelingTekst(opdeling: keyof typeof OPDELING_LABEL, deelvelden: { naam: string }[]): string {
  if (opdeling === "niet" || deelvelden.length === 0) return OPDELING_LABEL.niet;
  const namen = deelvelden.map((d) => d.naam);
  return `${OPDELING_LABEL[opdeling]}: ${namen.length > 2 ? `${namen[0]} t/m ${namen.at(-1)}` : namen.join(", ")}`;
}

/** Eerste letter een hoofdletter: "topklasse" → "Topklasse". */
export const hoofdletter = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function datumTekst(d: string): string {
  return new Date(`${d}T12:00:00`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric" });
}

// --- S36 MCP-koppeling --------------------------------------------------------------------------------

/** Vandaag in Nederland: de geldigheid van de clubsleutel telt in Nederlandse dagen. */
export const vandaagNL = (nu = new Date()) => nu.toLocaleDateString("sv-SE", { timeZone: "Europe/Amsterdam" });

/** "2 maart 2027", of zonder jaar "20 december". */
export const datumVoluit = (dag: string, metJaar = true) =>
  new Date(`${dag}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", day: "numeric", month: "long", ...(metJaar ? { year: "numeric" } : {}) });

/** "2 december 2026 · laatst gebruikt vandaag om 14:20", of "Vandaag · nog niet gebruikt". */
export function gebruiktTekst(s: { gemaaktDag: string; laatstGebruiktOp: string | null }, nu = new Date()): string {
  const gemaakt = s.gemaaktDag === vandaagNL(nu) ? "Vandaag" : datumVoluit(s.gemaaktDag);
  if (!s.laatstGebruiktOp) return `${gemaakt} · nog niet gebruikt`;
  const d = new Date(s.laatstGebruiktOp);
  const dag = vandaagNL(d);
  const tijd = d.toLocaleTimeString("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" });
  return `${gemaakt} · laatst gebruikt ${dag === vandaagNL(nu) ? `vandaag om ${tijd}` : `op ${datumVoluit(dag)}`}`;
}
