/** Regels voor het programma (C04), het wedstrijdformulier (C05) en de selectie (C06), los van de schermen. */
import { formatiePast, MINUTEN_PER_PERIODE_MAX, MINUTEN_PER_PERIODE_MIN, type WedstrijdAntwoord, type Wedstrijdopties, type WedstrijdselectieAntwoord } from "@langshetveld/shared";
import { eindeVan, lokaal, uitslag, veldKort } from "../start/regels";

const DAG = 24 * 60 * 60 * 1000;
/** Zo lang van tevoren vraagt het programma om de selectie en de opstelling. */
const VOORBEREIDEN = 14 * DAG;

/** Komend: van vroeg naar laat. Gespeeld (ook als het verloop nog ontbreekt): de laatste bovenaan. */
export function programma(items: WedstrijdAntwoord[], nu: number) {
  const opDatum = [...items].sort((a, b) => a.aanvang.localeCompare(b.aanvang));
  const voorbij = (w: WedstrijdAntwoord) => w.status === "gespeeld" || eindeVan(w) <= nu;
  return { komend: opDatum.filter((w) => !voorbij(w)), gespeeld: opDatum.filter(voorbij).reverse() };
}

export type Rijstatus = { soort: "let" | "goed" | "zacht" | "uitslag"; tekst: string; uitslag?: string; pad: string };

/** Wat er rechts in de rij staat en waar de rij naartoe gaat. */
export function rijstatus(
  w: WedstrijdAntwoord,
  nu: number,
  mag: { selectie: boolean; registreren: boolean; beheren: boolean; verslag: boolean },
): Rijstatus {
  const basis = `/coach/wedstrijden/${w.id}`;
  if (w.status === "afgelast") return { soort: "zacht", tekst: "Afgelast", pad: mag.beheren ? `${basis}/wijzigen` : basis };
  if (w.status === "gespeeld" && w.stand) {
    const { voor, tegen } = w.stand;
    return { soort: "uitslag", uitslag: uitslag(w), tekst: voor > tegen ? "Gewonnen" : voor < tegen ? "Verloren" : "Gelijk", pad: mag.verslag ? `${basis}/verslag` : basis };
  }
  if (eindeVan(w) <= nu) {
    return mag.registreren ? { soort: "let", tekst: "Verloop invullen", pad: `${basis}/verloop` } : { soort: "zacht", tekst: "Nog geen uitslag", pad: basis };
  }
  if (w.status === "bezig") return { soort: "uitslag", uitslag: uitslag(w), tekst: "Bezig", pad: basis };
  const klaar = w.selectie.opgesteld >= w.spelvorm;
  if (klaar) return { soort: "goed", tekst: "Opstelling klaar", pad: `${basis}/opstelling` };
  if (!mag.selectie || Date.parse(w.aanvang) - nu > VOORBEREIDEN) return { soort: "zacht", tekst: "Gepland", pad: basis };
  return w.selectie.gekozen ? { soort: "let", tekst: "Opstelling maken", pad: `${basis}/opstelling` } : { soort: "let", tekst: "Selectie kiezen", pad: `${basis}/selectie` };
}

/** "Za 10 oktober, 10:30, thuis op veld 2A" */
export function plaatsVan(w: Pick<WedstrijdAntwoord, "thuisUit" | "veld" | "locatie">): string {
  if (w.thuisUit === "uit") return w.locatie ? `uit, ${w.locatie}` : "uit";
  return w.veld ? `thuis op ${veldKort(w.veld.naam).replace(/^Veld /, "veld ")}` : "thuis";
}

// --- Formulier (C05) -----------------------------------------------------------------------------

export type Formulier = {
  tegenstander: string;
  datum: string;
  tijd: string;
  thuisUit: "thuis" | "uit";
  veldId: string;
  locatie: string;
  soort: "competitie" | "beker" | "oefen";
  spelvorm: number;
  periodes: number;
  minutenPerPeriode: string;
};

export function leegFormulier(team: Pick<Wedstrijdopties["team"], "spelvorm" | "periodes" | "minutenPerPeriode">): Formulier {
  return {
    tegenstander: "",
    datum: "",
    tijd: "",
    thuisUit: "thuis",
    veldId: "",
    locatie: "",
    soort: "competitie",
    spelvorm: team.spelvorm,
    periodes: team.periodes,
    minutenPerPeriode: String(team.minutenPerPeriode),
  };
}

export function formulierVan(w: WedstrijdAntwoord): Formulier {
  const [datum = "", tijd = ""] = lokaal(Date.parse(w.aanvang)).split(" ");
  return {
    tegenstander: w.tegenstander,
    datum,
    tijd,
    thuisUit: w.thuisUit,
    veldId: w.veld?.id ?? "",
    locatie: w.locatie ?? "",
    soort: w.soort,
    spelvorm: w.spelvorm,
    periodes: w.periodes,
    minutenPerPeriode: String(w.minutenPerPeriode),
  };
}

/** Datum en tijd in Nederland als tijdstip, ook rond het verzetten van de klok en op een toestel in een andere tijdzone. */
export function tijdstipVan(datum: string, tijd: string): string {
  const alsUtc = Date.parse(`${datum}T${tijd}:00Z`);
  const verschil = (t: number) => Date.parse(`${lokaal(t).replace(" ", "T")}:00Z`) - t;
  return new Date(alsUtc - verschil(alsUtc - verschil(alsUtc))).toISOString();
}

export type Formulierfouten = Partial<Record<keyof Formulier, string>>;

export function controleer(f: Formulier): Formulierfouten {
  const fouten: Formulierfouten = {};
  if (!f.tegenstander.trim()) fouten.tegenstander = "Vul de tegenstander in";
  if (!f.datum) fouten.datum = "Kies een datum";
  if (!f.tijd) fouten.tijd = "Vul de aanvang in";
  const m = Number(f.minutenPerPeriode);
  if (!Number.isInteger(m) || m < MINUTEN_PER_PERIODE_MIN || m > MINUTEN_PER_PERIODE_MAX) {
    fouten.minutenPerPeriode = `Vul ${MINUTEN_PER_PERIODE_MIN} tot en met ${MINUTEN_PER_PERIODE_MAX} minuten in`;
  }
  return fouten;
}

/** De invoer voor de API. Bij thuis hoort een veld, bij uit een locatie; de andere gaat leeg mee. */
export function invoerVan(f: Formulier) {
  return {
    tegenstander: f.tegenstander.trim(),
    aanvang: tijdstipVan(f.datum, f.tijd),
    thuisUit: f.thuisUit,
    veldId: f.thuisUit === "thuis" ? f.veldId || null : null,
    locatie: f.thuisUit === "uit" ? f.locatie.trim() || null : null,
    soort: f.soort,
    spelvorm: f.spelvorm,
    periodes: f.periodes,
    minutenPerPeriode: Number(f.minutenPerPeriode),
  };
}

// --- Selectie (C06) ------------------------------------------------------------------------------

type Selectiespeler = Pick<WedstrijdselectieAntwoord["spelers"][number], "spelerId" | "basis" | "vak" | "rugnummer">;
/** De versie van het moment waarop de coach begon: zo valt een wijziging van een ander altijd op (B5). */
export type Concept = { versie: string; formatie: string | null; spelers: Selectiespeler[] };
type Opgeslagen = Pick<WedstrijdselectieAntwoord, "versie" | "formatie" | "spelvorm"> & { spelers: Selectiespeler[] };

/** In de basis staan en een plek op het veld hebben is in de coach-app hetzelfde. */
const kaal = ({ spelerId, vak, rugnummer }: Selectiespeler): Selectiespeler => ({ spelerId, basis: vak !== null, vak, rugnummer });
export const conceptVan = (s: Opgeslagen): Concept => ({
  versie: s.versie,
  formatie: s.formatie && formatiePast(s.formatie, s.spelvorm) ? s.formatie : null,
  spelers: s.spelers.map(kaal),
});

/**
 * Een speler erbij of eraf. Wie in de opgeslagen opstelling stond en per ongeluk uit de selectie ging,
 * krijgt zijn plek terug als die nog vrij is en de formatie niet is gewijzigd.
 */
export function wissel(c: Concept, opgeslagen: Opgeslagen, speler: { spelerId: string; rugnummer: number | null }): Concept {
  if (c.spelers.some((x) => x.spelerId === speler.spelerId)) {
    return { ...c, spelers: c.spelers.filter((x) => x.spelerId !== speler.spelerId) };
  }
  const eerder = opgeslagen.spelers.find((x) => x.spelerId === speler.spelerId);
  const vrij = conceptVan(opgeslagen).formatie === c.formatie && !c.spelers.some((x) => x.vak !== null && x.vak === eerder?.vak);
  const erbij = eerder && vrij ? kaal(eerder) : { spelerId: speler.spelerId, basis: false, vak: null, rugnummer: eerder?.rugnummer ?? speler.rugnummer };
  return { ...c, spelers: [...c.spelers, erbij] };
}

/** Is de selectie anders dan opgeslagen? De volgorde van aantikken telt niet. */
export function isGewijzigd(c: Concept | null, opgeslagen: Opgeslagen): boolean {
  if (!c) return false;
  const tekst = (x: Concept) => JSON.stringify([x.formatie, x.spelers.map(kaal).sort((a, b) => a.spelerId.localeCompare(b.spelerId))]);
  return tekst(c) !== tekst(conceptVan(opgeslagen));
}

export type Kaart = WedstrijdselectieAntwoord["kandidaten"][number];

/** Op rugnummer, nooit op prestaties (LF-10); zonder rugnummer achteraan op naam. */
export const opRugnummer = (a: Pick<Kaart, "rugnummer" | "naam">, b: Pick<Kaart, "rugnummer" | "naam">) => (a.rugnummer ?? 1000) - (b.rugnummer ?? 1000) || a.naam.localeCompare(b.naam, "nl");

/** De kaarten in groepen. Wie in de selectie staat maar niet (meer) in het team, blijft zichtbaar. */
export function kaartgroepen(s: Pick<WedstrijdselectieAntwoord, "spelers" | "kandidaten">) {
  const bekend = new Set(s.kandidaten.map((k) => k.spelerId));
  return {
    beschikbaar: s.kandidaten.filter((k) => !k.onbeschikbaar).sort(opRugnummer),
    nietBeschikbaar: s.kandidaten.filter((k) => k.onbeschikbaar).sort(opRugnummer),
    buitenTeam: s.spelers
      .filter((x) => !bekend.has(x.spelerId))
      .map((x): Kaart => ({ ...x, type: "invaller", onbeschikbaar: null }))
      .sort(opRugnummer),
  };
}

export const REDEN = { geblesseerd: "Geblesseerd", geschorst: "Geschorst", afwezig: "Afwezig" } as const;

export const POSITIE = { keeper: "Keeper", verdediger: "Verdediger", middenvelder: "Middenvelder", aanvaller: "Aanvaller" } as const;
export const positielabel = (k: Pick<Kaart, "type" | "voorkeursposities">) =>
  k.type === "invaller" ? "Invaller" : k.voorkeursposities[0] ? POSITIE[k.voorkeursposities[0]] : "";

/** De opkomst telt alleen trainingen waarbij voor deze speler iets is ingevuld. */
export const opkomst = (c: { aanwezigTrainingen: number; vastgelegdTrainingen: number }) =>
  c.vastgelegdTrainingen ? `${Math.round((100 * c.aanwezigTrainingen) / c.vastgelegdTrainingen)}%` : "–";
