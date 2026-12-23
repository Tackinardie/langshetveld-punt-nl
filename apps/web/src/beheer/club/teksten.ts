/** Weergave van keuzelijsten uit 4.10 en S08 (spelvorm, speeltijd, veld), ook voor Teams in deel 4. */
import type { z } from "zod";
import type { AiVervalreden, AiVoorstelKort, AiVoorstelRegel, spelvormWaarden } from "@langshetveld/shared";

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

// --- S37 Voorstel beoordelen ----------------------------------------------------------------------------

/** "vandaag 14:20", "gisteren 20:05" of "18 december 14:20"; met "om " ervoor in een lopende zin. */
export function momentTekst(iso: string, voorTijd = "", nu = new Date()): string {
  const d = new Date(iso);
  const dag = vandaagNL(d);
  const tijd = d.toLocaleTimeString("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit" });
  const gisteren = new Date(`${vandaagNL(nu)}T12:00:00Z`);
  gisteren.setUTCDate(gisteren.getUTCDate() - 1);
  const wanneer = dag === vandaagNL(nu) ? "vandaag" : dag === gisteren.toISOString().slice(0, 10) ? "gisteren" : datumVoluit(dag, false);
  return `${wanneer} ${voorTijd}${tijd}`;
}

/** "30 december" */
export const vervaltTekst = (iso: string) => datumVoluit(vandaagNL(new Date(iso)), false);

export const VERVALREDEN_TEKST: Record<AiVervalreden, string> = {
  verlopen: "Dit voorstel is vervallen: het is niet binnen 7 dagen beoordeeld.",
  sleutel_vervangen: "Dit voorstel is vervallen: de clubsleutel is vervangen.",
  uitgezet: "Dit voorstel is vervallen: de MCP-koppeling is uitgezet.",
  niveau_lager: "Dit voorstel is vervallen: de clubsleutel mag alleen nog lezen.",
  privacy: "Dit voorstel is vervallen: de gegevens van een speler zijn gewist.",
};

/** Onder de naam: "2018 · O9", met het veld erbij als dat niet uit Nu en Wordt blijkt. */
export const regelSub = (r: Pick<AiVoorstelRegel, "object" | "toelichting" | "veld">) =>
  [r.toelichting, r.object.soort === "speler" && ["Team", "Status", "Speler"].includes(r.veld) ? null : r.veld].filter(Boolean).join(" · ");

/** De waarschuwing boven het voorstel, of niets. */
export function letOpTekst(regels: Pick<AiVoorstelRegel, "object" | "letOp" | "wordt">[]): { titel: string; tekst: string } | null {
  const met = regels.filter((r) => r.letOp);
  if (met.length === 0) return null;
  const n = met.length;
  const pastNiet = met.every((r) => r.letOp!.label === "Past niet");
  const titel = pastNiet
    ? n === 1
      ? "1 speler past niet bij het nieuwe team."
      : `${n} spelers passen niet bij het nieuwe team.`
    : n === 1
      ? "Let op bij 1 wijziging."
      : `Let op bij ${n} wijzigingen.`;
  const eerste = met[0]!;
  const wie = n === 1 ? `${eerste.object.naam}: ${eerste.letOp!.tekst}.` : "Ze staan hieronder bij Let op.";
  return { titel, tekst: `${wie} Je kunt het voorstel wel goedkeuren.` };
}

/** "Vandaag 14:20 · vervalt 30 december" op S36. */
export const voorstelTekst = (v: Pick<AiVoorstelKort, "gemaaktOp" | "vervaltOp">, nu = new Date()) =>
  `${hoofdletter(momentTekst(v.gemaaktOp, "", nu))} · vervalt ${vervaltTekst(v.vervaltOp)}`;
