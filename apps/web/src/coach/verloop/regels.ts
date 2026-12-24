/** Regels voor het verloop (C11) en het verslag (C12), los van de schermen. Rekenen doet packages/shared. */
import {
  geldigeGebeurtenissen,
  opHetVeld,
  type GebeurtenisInvoer,
  type Gebeurtenisregel,
  type GebeurtenisSoort,
  type WedstrijdAntwoord,
} from "@langshetveld/shared";
import { uitslag } from "../start/regels";

type Wedstrijd = Pick<WedstrijdAntwoord, "periodes" | "minutenPerPeriode">;

/** Invullen kan zodra de wedstrijd is begonnen; vooraf valt er niets in te vullen. */
export const kanVerloop = (w: Pick<WedstrijdAntwoord, "aanvang" | "status">, nu: number) => w.status !== "afgelast" && Date.parse(w.aanvang) <= nu;

// --- Periodes -------------------------------------------------------------------------------------

const TELWOORD = ["Eerste", "Tweede", "Derde", "Vierde"];
export const periodenaam = (periode: number, periodes: number) =>
  periodes === 1 ? "Wedstrijd" : `${TELWOORD[periode - 1] ?? periode} ${periodes === 2 ? "helft" : "kwart"}`;

/** Een plek in de wedstrijd om uit te kiezen: een periode, of de rust ervoor (alleen bij een wissel). */
export type Moment = { sleutel: string; label: string; periode: number; rust: boolean };

export function momenten(periodes: number, wissel: boolean): Moment[] {
  return Array.from({ length: periodes }, (_, i) => i + 1).flatMap((periode) => [
    ...(wissel && periode > 1 ? [{ sleutel: `rust${periode}`, label: "Rust", periode, rust: true }] : []),
    { sleutel: String(periode), label: `${periode}e`, periode, rust: false },
  ]);
}

const einde = (geldig: readonly Gebeurtenisregel[], periode: number) => geldig.find((g) => g.soort === "periode_beeindigd" && g.periode === periode)?.seconde ?? null;

/** De laatste minuut die de coach in deze periode kan invullen; langer als er live langer is gespeeld. */
export const laatsteMinuut = (geldig: readonly Gebeurtenisregel[], periode: number, w: Wedstrijd) =>
  Math.max(
    w.minutenPerPeriode,
    ...geldig.filter((g) => g.periode === periode && g.seconde !== null).map((g) => Math.ceil(g.seconde! / 60)),
  );

/** De minuut als seconde op de wedstrijdklok, nooit na het vastgelegde einde van de periode. */
export function secondeVan(minuut: number, periode: number, geldig: readonly Gebeurtenisregel[]): number {
  return Math.min(minuut * 60, einde(geldig, periode) ?? Infinity);
}

// --- Het formulier --------------------------------------------------------------------------------

export type Wat = "doelpunt" | "wissel" | "kaart" | "blessure";
export type Invoer = {
  wat: Wat;
  kant: "voor" | "tegen";
  kleur: "geel" | "rood";
  /** Sleutel van het moment: "1", "2" of "rust2". */
  moment: string;
  minuut: string;
  /** Scorer, wie eruit ging, of wie de kaart of blessure kreeg. */
  speler: string;
  /** Assist, of wie erin kwam. */
  tweede: string;
};

export const LEEG: Invoer = { wat: "doelpunt", kant: "voor", kleur: "geel", moment: "1", minuut: "", speler: "", tweede: "" };

/** Na het toevoegen blijft staan wat de coach waarschijnlijk weer kiest; de minuut en de spelers niet. */
export const volgende = (i: Invoer): Invoer => ({ ...i, minuut: "", speler: "", tweede: "" });

/** Van soort wisselen: spelers van het ene soort betekenen iets anders bij het andere. Rust kan alleen bij een wissel. */
export const kiesWat = (i: Invoer, wat: Wat): Invoer => ({ ...i, wat, moment: wat === "wissel" ? i.moment : i.moment.replace("rust", ""), speler: "", tweede: "" });

export const isIngevuld = (i: Invoer) => !!(i.minuut || i.speler || i.tweede);

/** Een bestaande gebeurtenis in het formulier; null bij een soort die deze app niet zelf vastlegt. */
export function invoerVan(g: Gebeurtenisregel): Invoer | null {
  const soort: Partial<Record<GebeurtenisSoort, Partial<Invoer>>> = {
    doelpunt_voor: { wat: "doelpunt", kant: "voor" },
    doelpunt_tegen: { wat: "doelpunt", kant: "tegen" },
    wissel: { wat: "wissel" },
    gele_kaart: { wat: "kaart", kleur: "geel" },
    rode_kaart: { wat: "kaart", kleur: "rood" },
    blessure: { wat: "blessure" },
  };
  const deel = soort[g.soort];
  if (!deel || g.periode === null || g.seconde === null) return null;
  const rust = g.soort === "wissel" && g.seconde === 0 && g.periode > 1;
  return {
    ...LEEG,
    ...deel,
    moment: `${rust ? "rust" : ""}${g.periode}`,
    minuut: rust ? "" : String(Math.max(1, Math.ceil(g.seconde / 60))),
    speler: g.spelerId ?? "",
    tweede: g.tweedeSpelerId ?? "",
  };
}

export type Tijd = { periode: number; seconde: number };

/** Het moment op de wedstrijdklok, of null zolang de minuut ontbreekt of niet kan. */
export function tijdVan(i: Invoer, geldig: readonly Gebeurtenisregel[], w: Wedstrijd): Tijd | null {
  const m = momenten(w.periodes, true).find((x) => x.sleutel === i.moment);
  if (!m) return null;
  if (m.rust) return { periode: m.periode, seconde: 0 };
  const minuut = Number(i.minuut);
  if (!/^\d+$/.test(i.minuut.trim()) || minuut < 1 || minuut > laatsteMinuut(geldig, m.periode, w)) return null;
  return { periode: m.periode, seconde: secondeVan(minuut, m.periode, geldig) };
}

export type Invoerfouten = Partial<Record<"minuut" | "speler" | "tweede", string>>;

export function controleer(i: Invoer, tijd: Tijd | null, laatste: number, wissel: { eruit: string[]; erin: string[] } | null): Invoerfouten {
  const fouten: Invoerfouten = {};
  if (!tijd) fouten.minuut = `Vul een minuut in van 1 tot en met ${laatste}`;
  if (i.wat === "wissel" && wissel) {
    if (!wissel.eruit.includes(i.speler)) fouten.speler = "Kies wie eruit ging";
    if (!wissel.erin.includes(i.tweede)) fouten.tweede = "Kies wie erin kwam";
  } else if ((i.wat === "kaart" || i.wat === "blessure") && !i.speler) {
    fouten.speler = "Kies een speler";
  }
  return fouten;
}

const soortVan = (i: Invoer): GebeurtenisSoort =>
  i.wat === "doelpunt" ? (i.kant === "voor" ? "doelpunt_voor" : "doelpunt_tegen") : i.wat === "kaart" ? (i.kleur === "geel" ? "gele_kaart" : "rode_kaart") : i.wat;

/** Alleen wat bij de soort hoort gaat mee; bij een blessure dus nooit een toelichting (W3). */
export function gebeurtenisVan(i: Invoer, tijd: Tijd, sleutel: { id: string; tijdstip: string }): GebeurtenisInvoer {
  const soort = soortVan(i);
  const metTweede = soort === "wissel" || soort === "doelpunt_voor";
  return { ...sleutel, soort, ...tijd, spelerId: i.speler || null, tweedeSpelerId: (metTweede && i.tweede) || null };
}

// --- Vastleggen -----------------------------------------------------------------------------------

/** De app legt het begin van de periodes zelf vast, en bij Klaar ook het einde. Wat er al is, blijft staan. */
export function periodeklok(geldig: readonly Gebeurtenisregel[], w: Wedstrijd, ookEinde: boolean, nieuweId: () => string, tijdstip: string): GebeurtenisInvoer[] {
  const heeft = (soort: GebeurtenisSoort, periode: number) => geldig.some((g) => g.soort === soort && g.periode === periode);
  return Array.from({ length: w.periodes }, (_, i) => i + 1).flatMap((periode) => [
    ...(heeft("periode_begonnen", periode) ? [] : [{ id: nieuweId(), soort: "periode_begonnen" as const, periode, seconde: 0, tijdstip }]),
    ...(!ookEinde || heeft("periode_beeindigd", periode)
      ? []
      : [{ id: nieuweId(), soort: "periode_beeindigd" as const, periode, seconde: laatsteMinuut(geldig, periode, w) * 60, tijdstip }]),
  ]);
}

/** Intrekken, met alles wat er bij W5 mee is samengevoegd; anders komt de dubbele tevoorschijn. */
export function intrekking(alle: readonly Gebeurtenisregel[], id: string, nieuweId: () => string, tijdstip: string): GebeurtenisInvoer[] {
  const { samengevoegd } = geldigeGebeurtenissen(alle);
  return [id, ...[...samengevoegd].filter(([, naar]) => naar === id).map(([van]) => van)].map((verwijstNaar) => ({ id: nieuweId(), soort: "ingetrokken", tijdstip, verwijstNaar }));
}

/**
 * De coach ziet het verloop als hij iets toevoegt. Lijkt het op iets van een ander toestel, dan is het toch een
 * nieuwe gebeurtenis; zonder deze regel zou W5 ze samenvoegen en telt bijvoorbeeld een doelpunt niet mee.
 */
export function losVan(alle: readonly Gebeurtenisregel[], bundel: GebeurtenisInvoer[], toestel: string, nieuweId: () => string, tijdstip: string): GebeurtenisInvoer[] {
  const regels = bundel.map((g): Gebeurtenisregel => ({ periode: null, seconde: null, spelerId: null, tweedeSpelerId: null, verwijstNaar: null, ...g, toestel }) as Gebeurtenisregel);
  const { samengevoegd } = geldigeGebeurtenissen([...alle, ...regels]);
  const nieuw = new Set(bundel.filter((g) => g.soort !== "periode_begonnen" && g.soort !== "periode_beeindigd").map((g) => g.id));
  // Een gewijzigde gebeurtenis houdt haar tijdstip en kan dus ook de eerste van de twee zijn.
  const dubbel = [...samengevoegd].flatMap(([van, naar]) => (nieuw.has(van) || nieuw.has(naar) ? [van] : []));
  return [...bundel, ...dubbel.map((verwijstNaar) => ({ id: nieuweId(), soort: "niet_samenvoegen" as const, tijdstip, verwijstNaar }))];
}

/** Wie er op dat moment uit kan, en wie erin: de rest van de selectie, zonder wie een rode kaart kreeg. */
export function wisselkeuzes(basis: string[], selectie: string[], geldig: readonly Gebeurtenisregel[], moment: Parameters<typeof opHetVeld>[2]) {
  const { veld, eraf } = opHetVeld(basis, geldig, moment);
  return { eruit: [...veld], erin: selectie.filter((s) => !veld.has(s) && !eraf.has(s)) };
}

// --- De tijdlijn ----------------------------------------------------------------------------------

export type Tijdlijnregel = Pick<Gebeurtenisregel, "id" | "soort" | "periode" | "seconde"> & {
  /** Namen zoals ze in de tijdlijn staan; null als er geen speler bij hoort. */
  speler: string | null;
  tweede: string | null;
  soortnaam: string | null;
  toelichting: string | null;
};

const VERBORGEN: ReadonlySet<GebeurtenisSoort> = new Set(["periode_begonnen", "periode_beeindigd", "ingetrokken", "niet_samenvoegen"]);

export function tekstVan(r: Tijdlijnregel, club: string, tegenstander: string): { tekst: string; klein: string | null } {
  const met = (woord: string) => (r.speler ? `${woord} ${r.speler}` : woord);
  switch (r.soort) {
    case "doelpunt_voor":
      return { tekst: `Doelpunt ${r.speler ?? club}`, klein: r.tweede && `Assist ${r.tweede}` };
    case "doelpunt_tegen":
      return { tekst: `Doelpunt ${tegenstander}`, klein: r.speler && `Eigen doelpunt ${r.speler}` };
    case "wissel":
      return { tekst: `${r.tweede ?? "Onbekende speler"} erin`, klein: `${r.speler ?? "Onbekende speler"} eruit` };
    case "gele_kaart":
      return { tekst: met("Gele kaart"), klein: r.toelichting };
    case "rode_kaart":
      return { tekst: met("Rode kaart"), klein: r.toelichting };
    case "blessure":
      return { tekst: met("Blessure"), klein: null };
    case "eigen":
      return { tekst: met(r.soortnaam ?? "Gebeurtenis"), klein: r.toelichting };
    default:
      return { tekst: met(r.soort.charAt(0).toUpperCase() + r.soort.slice(1)), klein: r.toelichting };
  }
}

export type Tijdlijndeel = { periode: number; naam: string; stand: string; regels: (Tijdlijnregel & { stand: string | null })[] };

/** Per periode de gebeurtenissen, met de stand na elk doelpunt; standen altijd als thuis – uit. */
export function tijdlijn(regels: Tijdlijnregel[], w: Wedstrijd & Pick<WedstrijdAntwoord, "thuisUit">): Tijdlijndeel[] {
  let voor = 0;
  let tegen = 0;
  const alsUitslag = (stand: { voor: number; tegen: number }) => uitslag({ thuisUit: w.thuisUit, stand });
  return Array.from({ length: w.periodes }, (_, i) => {
    const periode = i + 1;
    const begin = { voor, tegen };
    const eigen = regels
      // Een gebeurtenis zonder periode (een notitie) staat bij de eerste.
      .filter((r) => !VERBORGEN.has(r.soort) && (r.periode ?? 1) === periode)
      .map((r) => {
        const doelpunt = r.soort === "doelpunt_voor" || r.soort === "doelpunt_tegen";
        if (r.soort === "doelpunt_voor") voor++;
        if (r.soort === "doelpunt_tegen") tegen++;
        return { ...r, stand: doelpunt ? alsUitslag({ voor, tegen }) : null };
      });
    return { periode, naam: periodenaam(periode, w.periodes), stand: alsUitslag({ voor: voor - begin.voor, tegen: tegen - begin.tegen }), regels: eigen };
  });
}
