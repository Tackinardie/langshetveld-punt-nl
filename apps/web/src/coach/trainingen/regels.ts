/** Regels voor de trainingskalender (C08), het trainingsformulier (C09) en de aanwezigheid (C10), los van de schermen. */
import {
  deelveldletters,
  weekdata,
  type Aanwezigheid,
  type AanwezigheidAntwoord,
  type TrainingAntwoord,
  type Trainingsopties,
  type WedstrijdAntwoord,
} from "@langshetveld/shared";
import { lokaal, veldKort } from "../start/regels";

const DAG = 24 * 60 * 60 * 1000;
const alsTekst = (d: Date) => d.toISOString().slice(0, 10);
const middag = (datum: string) => new Date(`${datum}T12:00:00Z`);
const plus = (datum: string, dagen: number) => alsTekst(new Date(middag(datum).getTime() + dagen * DAG));
/** 1 = maandag … 7 = zondag. */
const weekdag = (datum: string) => middag(datum).getUTCDay() || 7;

// --- Kalender (C08) ------------------------------------------------------------------------------

/** Alle dagen in de hele weken van een maand ("2026-10"), van maandag tot en met zondag. */
export function maandrooster(maand: string): string[] {
  const eerste = `${maand}-01`;
  const uit: string[] = [];
  for (let d = plus(eerste, 1 - weekdag(eerste)); d.slice(0, 7) <= maand || uit.length % 7; d = plus(d, 1)) uit.push(d);
  return uit;
}

export function schuifMaand(maand: string, n: number): string {
  const d = middag(`${maand}-01`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return alsTekst(d).slice(0, 7);
}

export type Dag = { trainingen: TrainingAntwoord[]; wedstrijden: WedstrijdAntwoord[] };

export function agenda(trainingen: TrainingAntwoord[], wedstrijden: WedstrijdAntwoord[]): Map<string, Dag> {
  const uit = new Map<string, Dag>();
  const op = (datum: string) => {
    const dag = uit.get(datum) ?? { trainingen: [], wedstrijden: [] };
    uit.set(datum, dag);
    return dag;
  };
  for (const t of trainingen) op(t.datum).trainingen.push(t);
  for (const w of wedstrijden) op(lokaal(Date.parse(w.aanvang)).slice(0, 10)).wedstrijden.push(w);
  return uit;
}

/** De dag die bij het openen gekozen is: vandaag, of anders de eerstvolgende dag met een training die doorgaat. */
export function standaarddag(dagen: Map<string, Dag>, vandaag: string): string {
  if (dagen.has(vandaag)) return vandaag;
  const komend = [...dagen].filter(([d, x]) => d > vandaag && x.trainingen.some((t) => t.status !== "afgelast")).map(([d]) => d);
  return komend.sort()[0] ?? vandaag;
}

/** Bij bladeren: de eerste dag van de maand waarop iets te doen is, en anders de eerste. */
export function dagInMaand(dagen: Map<string, Dag>, maand: string): string {
  return [...dagen.keys()].filter((d) => d.startsWith(maand)).sort()[0] ?? `${maand}-01`;
}

/** "VV Rietveld" wordt "Rietveld": in een vakje van de kalender is weinig ruimte. */
export const kortTegenstander = (naam: string) => naam.replace(/^(?:(?:[vsrkfc]\.?){2,4}\s+)+(?=\S)/i, "");

/** "Veld 2" met deelveld A heet "Veld 2A"; "Hoofdveld" heet "Hoofdveld A". */
const metDeelveld = (naam: string, letter: string | null) => (letter ? `${naam}${/\d$/.test(naam) ? "" : " "}${letter}` : naam);
export const veldVan = (t: Pick<TrainingAntwoord, "veld" | "deelveld">) => (t.veld ? metDeelveld(veldKort(t.veld.naam), t.deelveld) : null);

export const isBegonnen = (t: Pick<TrainingAntwoord, "datum" | "begintijd">, nu: number) => `${t.datum} ${t.begintijd}` <= lokaal(nu);

/** Gehouden, en nog niemand op aanwezig: vooraf ingevulde afmeldingen tellen niet als ingevuld. */
export const nogInvullen = (t: Pick<TrainingAntwoord, "datum" | "begintijd" | "status" | "aanwezig">, nu: number) =>
  t.status !== "afgelast" && isBegonnen(t, nu) && t.aanwezig === 0;

const DAGNAAM = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"];
export const dagnaam = (datum: string) => DAGNAAM[weekdag(datum) - 1]!;

/** "maandag en woensdag" */
export function vasteDagen(vast: Pick<Trainingsopties["vasteTrainingen"][number], "dag">[]): string {
  const namen = [...new Set(vast.map((v) => v.dag))].sort().map((d) => DAGNAAM[d - 1]!);
  return namen.length > 1 ? `${namen.slice(0, -1).join(", ")} en ${namen.at(-1)}` : (namen[0] ?? "");
}

// --- Formulier (C09) -----------------------------------------------------------------------------

export type Formulier = {
  datum: string;
  begintijd: string;
  eindtijd: string;
  /** "veldId" of "veldId|A"; leeg is nog niet bekend. */
  veld: string;
  thema: string;
  herhalen: "eenmalig" | "wekelijks";
  tot: string;
};

const veldwaarde = (veldId: string | null | undefined, deelveld: string | null) => (veldId ? [veldId, ...(deelveld ? [deelveld] : [])].join("|") : "");

/** Het hele veld en, als het veld is opgedeeld, ook de deelvelden. */
export function veldkeuzes(velden: Trainingsopties["velden"]): { waarde: string; label: string }[] {
  const meer = new Set(velden.map((v) => v.accommodatie)).size > 1;
  return velden.flatMap((v) =>
    [null, ...deelveldletters(v.opdeling)].map((letter) => ({
      waarde: veldwaarde(v.id, letter),
      label: `${meer ? `${v.accommodatie}, ` : ""}${metDeelveld(v.naam, letter)}`,
    })),
  );
}

/** Een nieuwe training begint met de tijden en het veld van de eerste vaste training; meestal klopt dat al. */
export function leegFormulier(vast: Trainingsopties["vasteTrainingen"], datum: string): Formulier {
  const v = vast[0];
  return {
    datum,
    begintijd: v?.begintijd ?? "",
    eindtijd: v?.eindtijd ?? "",
    veld: veldwaarde(v?.veldId, v?.deelveld ?? null),
    thema: "",
    herhalen: "eenmalig",
    tot: "",
  };
}

export const formulierVan = (t: TrainingAntwoord): Formulier => ({
  datum: t.datum,
  begintijd: t.begintijd,
  eindtijd: t.eindtijd,
  veld: veldwaarde(t.veld?.id, t.deelveld),
  thema: t.thema ?? "",
  herhalen: "eenmalig",
  tot: "",
});

export type Formulierfouten = Partial<Record<keyof Formulier, string>>;

export function controleer(f: Formulier): Formulierfouten {
  const fouten: Formulierfouten = {};
  if (!f.datum) fouten.datum = "Kies een datum";
  if (!f.begintijd) fouten.begintijd = "Vul de begintijd in";
  if (!f.eindtijd) fouten.eindtijd = "Vul de eindtijd in";
  else if (f.begintijd && f.eindtijd <= f.begintijd) fouten.eindtijd = "De eindtijd ligt na de begintijd";
  if (f.herhalen === "wekelijks") {
    if (!f.tot) fouten.tot = "Kies tot wanneer";
    else if (f.datum && f.tot < f.datum) fouten.tot = "Deze datum ligt voor de eerste training";
  }
  return fouten;
}

export function invoerVan(f: Formulier, nieuw: boolean) {
  const [veldId, deelveld] = f.veld.split("|");
  return {
    datum: f.datum,
    begintijd: f.begintijd,
    eindtijd: f.eindtijd,
    veldId: veldId || null,
    deelveld: deelveld ?? null,
    thema: f.thema.trim() || null,
    ...(nieuw && f.herhalen === "wekelijks" ? { wekelijksTot: f.tot } : {}),
  };
}

export const aantalTrainingen = (f: Formulier) => (f.herhalen === "wekelijks" && f.datum && f.tot ? weekdata(f.datum, f.tot).length : 1);

// --- Aanwezigheid (C10) --------------------------------------------------------------------------

export const STATUSSEN: { waarde: Aanwezigheid; label: string }[] = [
  { waarde: "aanwezig", label: "Aanwezig" },
  { waarde: "afgemeld", label: "Afgemeld" },
  { waarde: "afwezig_zonder_bericht", label: "Afwezig" },
  { waarde: "geblesseerd", label: "Geblesseerd" },
];

export type Invulling = { status: Aanwezigheid | null; reden: string };
type Rij = Pick<AanwezigheidAntwoord["spelers"][number], "spelerId" | "status" | "reden">;
/** Alleen wat is aangeraakt; zo overschrijven twee trainers elkaars spelers niet. */
export type Wijzigingen = Record<string, Invulling>;

export const invullingVan = (rij: Rij, w: Wijzigingen): Invulling => w[rij.spelerId] ?? { status: rij.status, reden: rij.reden ?? "" };

/** Een status kiezen; nog eens tikken haalt hem weg. Een reden hoort alleen bij afgemeld (W3). */
export function kies(rij: Rij, w: Wijzigingen, status: Aanwezigheid): Wijzigingen {
  const nu = invullingVan(rij, w);
  const nieuw = nu.status === status ? null : status;
  return { ...w, [rij.spelerId]: { status: nieuw, reden: nieuw === "afgemeld" ? nu.reden : "" } };
}

/** Vult iedereen in die nog leeg is; al gekozen uitzonderingen blijven staan. */
export function restAanwezig(rijen: Rij[], w: Wijzigingen): Wijzigingen {
  const uit = { ...w };
  for (const r of rijen) if (invullingVan(r, w).status === null) uit[r.spelerId] = { status: "aanwezig", reden: "" };
  return uit;
}

/** De spelers die anders zijn dan opgeslagen, klaar voor de API. */
export function teBewaren(rijen: Rij[], w: Wijzigingen): { spelerId: string; status: Aanwezigheid | null; reden: string | null }[] {
  return rijen.flatMap((r) => {
    const x = invullingVan(r, w);
    const reden = x.reden.trim() || null;
    return x.status === r.status && reden === r.reden ? [] : [{ spelerId: r.spelerId, status: x.status, reden }];
  });
}

export function tellers(rijen: Rij[], w: Wijzigingen): Record<Aanwezigheid, number> & { leeg: number } {
  const uit = { aanwezig: 0, afgemeld: 0, afwezig_zonder_bericht: 0, geblesseerd: 0, leeg: 0 };
  for (const r of rijen) uit[invullingVan(r, w).status ?? "leeg"]++;
  return uit;
}
