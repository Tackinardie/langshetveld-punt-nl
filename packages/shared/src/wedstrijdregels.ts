/**
 * Rekenregels voor een wedstrijd (stap 4, `docs/requirements/07-wedstrijden-en-trainingen.md`).
 * Dezelfde code rekent in de app (offline) en op de server: welke gebeurtenissen gelden, de stand,
 * wie er op het veld staat en de speeltijd per speler (BE-EVT-05). Niets hiervan wordt opgeslagen.
 */
import type { GebeurtenisSoort } from "./keuzelijsten.js";

export type Gebeurtenisregel = {
  id: string;
  soort: GebeurtenisSoort;
  gebeurtenissoortId?: string | null;
  periode: number | null;
  seconde: number | null;
  /** Tijdstip op het toestel (ISO 8601). */
  tijdstip: string;
  toestel: string;
  spelerId: string | null;
  tweedeSpelerId: string | null;
  toelichting?: string | null;
  verwijstNaar: string | null;
};

/** W5: binnen deze tijd telt hetzelfde van twee toestellen één keer. */
export const SAMENVOEGEN_DOELPUNT_SECONDEN = 20;
export const SAMENVOEGEN_OVERIG_SECONDEN = 60;

type Samenvoegregel = { sleutel: (g: Gebeurtenisregel) => string; seconden: number };

const SAMENVOEGEN: Partial<Record<GebeurtenisSoort, Samenvoegregel>> = {
  doelpunt_voor: { sleutel: () => "", seconden: SAMENVOEGEN_DOELPUNT_SECONDEN },
  doelpunt_tegen: { sleutel: () => "", seconden: SAMENVOEGEN_DOELPUNT_SECONDEN },
  wissel: { sleutel: (g) => `${g.spelerId}>${g.tweedeSpelerId}`, seconden: SAMENVOEGEN_OVERIG_SECONDEN },
  gele_kaart: { sleutel: (g) => `${g.spelerId}`, seconden: SAMENVOEGEN_OVERIG_SECONDEN },
  rode_kaart: { sleutel: (g) => `${g.spelerId}`, seconden: SAMENVOEGEN_OVERIG_SECONDEN },
  tijdstraf: { sleutel: (g) => `${g.spelerId}`, seconden: SAMENVOEGEN_OVERIG_SECONDEN },
};

const TECHNISCH: ReadonlySet<GebeurtenisSoort> = new Set(["ingetrokken", "niet_samenvoegen"]);

function ms(g: Gebeurtenisregel): number {
  return Date.parse(g.tijdstip);
}

/** Volgorde op wedstrijdtijd: periode, seconde, dan tijdstip op het toestel. */
export function opWedstrijdtijd(a: Gebeurtenisregel, b: Gebeurtenisregel): number {
  return (
    (a.periode ?? 0) - (b.periode ?? 0) ||
    (a.seconde ?? 0) - (b.seconde ?? 0) ||
    ms(a) - ms(b) ||
    a.id.localeCompare(b.id)
  );
}

/** Tijd tussen twee gebeurtenissen in seconden: op de wedstrijdklok als dat kan, anders op het tijdstip. */
function verschil(a: Gebeurtenisregel, b: Gebeurtenisregel): number {
  if (a.periode !== null && a.periode === b.periode && a.seconde !== null && b.seconde !== null) {
    return Math.abs(a.seconde - b.seconde);
  }
  return Math.abs(ms(a) - ms(b)) / 1000;
}

export type GeldigeGebeurtenissen = {
  /** De gebeurtenissen die meetellen, op wedstrijdtijd. */
  geldig: Gebeurtenisregel[];
  /** W5: gebeurtenissen die zijn samengevoegd met een eerdere (id → id van de gebeurtenis die telt). */
  samengevoegd: Map<string, string>;
  /** Ingetrokken gebeurtenissen (ongedaan gemaakt of gecorrigeerd). */
  ingetrokken: Set<string>;
};

/**
 * Welke gebeurtenissen gelden:
 * - een intrekking haalt de gebeurtenis weg waar ze naar verwijst (en kan zelf worden ingetrokken);
 * - van "periode begonnen" en "periode beëindigd" telt per periode de vroegste;
 * - W5: hetzelfde van twee toestellen binnen de tijd telt één keer, tenzij teruggedraaid
 *   (niet_samenvoegen). De gebeurtenis die telt, neemt een ontbrekende speler over van de andere.
 */
export function geldigeGebeurtenissen(lijst: readonly Gebeurtenisregel[]): GeldigeGebeurtenissen {
  const intrekkingen = new Map<string, Gebeurtenisregel[]>();
  for (const g of lijst) {
    if (g.soort === "ingetrokken" && g.verwijstNaar) {
      intrekkingen.set(g.verwijstNaar, [...(intrekkingen.get(g.verwijstNaar) ?? []), g]);
    }
  }
  const geheugen = new Map<string, boolean>();
  const isIngetrokken = (id: string, diepte = 0): boolean => {
    const bekend = geheugen.get(id);
    if (bekend !== undefined) return bekend;
    // Een keten van intrekkingen is kort; een kringverwijzing kan niet, maar stop voor de zekerheid.
    const uit = diepte < 20 && (intrekkingen.get(id) ?? []).some((i) => !isIngetrokken(i.id, diepte + 1));
    geheugen.set(id, uit);
    return uit;
  };
  const ingetrokken = new Set(lijst.filter((g) => isIngetrokken(g.id)).map((g) => g.id));
  const nietSamenvoegen = new Set(
    lijst
      .filter((g) => g.soort === "niet_samenvoegen" && g.verwijstNaar && !ingetrokken.has(g.id))
      .map((g) => g.verwijstNaar!),
  );

  const kandidaten = lijst
    .filter((g) => !TECHNISCH.has(g.soort) && !ingetrokken.has(g.id))
    .sort((a, b) => ms(a) - ms(b) || a.id.localeCompare(b.id));

  const geldig: Gebeurtenisregel[] = [];
  const samengevoegd = new Map<string, string>();
  const periodeGezien = new Set<string>();
  for (const g of kandidaten) {
    if (g.soort === "periode_begonnen" || g.soort === "periode_beeindigd") {
      const sleutel = `${g.soort}:${g.periode}`;
      if (periodeGezien.has(sleutel)) {
        samengevoegd.set(g.id, geldig.find((x) => `${x.soort}:${x.periode}` === sleutel)!.id);
        continue;
      }
      periodeGezien.add(sleutel);
      geldig.push(g);
      continue;
    }
    const regel = SAMENVOEGEN[g.soort];
    if (regel && !nietSamenvoegen.has(g.id)) {
      const sleutel = regel.sleutel(g);
      const index = geldig.findIndex(
        (x) =>
          x.soort === g.soort &&
          x.toestel !== g.toestel &&
          regel.sleutel(x) === sleutel &&
          verschil(x, g) <= regel.seconden,
      );
      if (index >= 0) {
        const x = geldig[index]!;
        samengevoegd.set(g.id, x.id);
        geldig[index] = {
          ...x,
          spelerId: x.spelerId ?? g.spelerId,
          tweedeSpelerId: x.tweedeSpelerId ?? g.tweedeSpelerId,
        };
        continue;
      }
    }
    geldig.push(g);
  }
  return { geldig: geldig.sort(opWedstrijdtijd), samengevoegd, ingetrokken };
}

export type Stand = { voor: number; tegen: number; perPeriode: { periode: number; voor: number; tegen: number }[] };

/** De stand uit de geldige gebeurtenissen (BE-EVT-07: ook onder JO13). */
export function stand(geldig: readonly Gebeurtenisregel[], periodes: number): Stand {
  const perPeriode = Array.from({ length: periodes }, (_, i) => ({ periode: i + 1, voor: 0, tegen: 0 }));
  let voor = 0;
  let tegen = 0;
  for (const g of geldig) {
    if (g.soort !== "doelpunt_voor" && g.soort !== "doelpunt_tegen") continue;
    const p = g.periode !== null ? perPeriode[g.periode - 1] : undefined;
    if (g.soort === "doelpunt_voor") {
      voor++;
      if (p) p.voor++;
    } else {
      tegen++;
      if (p) p.tegen++;
    }
  }
  return { voor, tegen, perPeriode };
}

export type Seizoensresultaat = {
  gespeeld: number;
  gewonnen: number;
  gelijk: number;
  verloren: number;
  voor: number;
  tegen: number;
  /** Doelpunten per helft of per kwart, over de wedstrijden met meer dan één periode; anders leeg. */
  perPeriode: { periode: number; voor: number; tegen: number }[];
};

/**
 * TAB-ANA-01: resultaten over het seizoen. Speelde het team zowel in helften als in kwarten, dan tellen twee
 * kwarten als één helft, zodat alles in één beeld past.
 */
export function seizoensresultaat(standen: readonly Stand[]): Seizoensresultaat {
  const tel = (f: (s: Stand) => boolean) => standen.filter(f).length;
  const som = (f: (s: Stand) => number) => standen.reduce((n, s) => n + f(s), 0);
  const verdeeld = standen.filter((s) => s.perPeriode.length > 1);
  const delen = Math.min(...verdeeld.map((s) => s.perPeriode.length));
  const perPeriode = Array.from({ length: verdeeld.length ? delen : 0 }, (_, i) => ({ periode: i + 1, voor: 0, tegen: 0 }));
  for (const { perPeriode: p } of verdeeld) {
    for (const x of p) {
      const deel = perPeriode[Math.ceil((x.periode * delen) / p.length) - 1]!;
      deel.voor += x.voor;
      deel.tegen += x.tegen;
    }
  }
  return {
    gespeeld: standen.length,
    gewonnen: tel((s) => s.voor > s.tegen),
    gelijk: tel((s) => s.voor === s.tegen),
    verloren: tel((s) => s.voor < s.tegen),
    voor: som((s) => s.voor),
    tegen: som((s) => s.tegen),
    perPeriode,
  };
}

export type Speeltijd = {
  /** Seconden op het veld per speler. */
  seconden: Map<string, number>;
  /** Wie er nu (of aan het eind) op het veld staat. */
  opVeld: string[];
  /** De laatste periode die is begonnen, of 0. */
  periode: number;
  /** Of de laatste begonnen periode ook is beëindigd. */
  periodeBeeindigd: boolean;
};

/**
 * BE-EVT-05: speeltijd uit opstelling en wissels. De basis staat op het veld bij het begin van
 * periode 1; daarna loopt de stand van het veld door over de periodes (wissels in de rust komen in
 * de volgende periode op seconde 0). Een wissel haalt de speler eruit en zet de tweede speler erin;
 * een rode kaart haalt de speler eruit. Doorlopend wisselen zonder maximum (TEL-LIVE-04).
 *
 * Een periode loopt van "begonnen" tot "beëindigd". Voor een periode die nog loopt geeft `nu` de
 * seconde op de klok; zonder `nu` telt de laatste geregistreerde seconde in die periode.
 */
export function speeltijd(
  basis: readonly string[],
  geldig: readonly Gebeurtenisregel[],
  periodes: number,
  nu?: { periode: number; seconde: number },
): Speeltijd {
  const seconden = new Map<string, number>(basis.map((s) => [s, 0]));
  const opVeld = new Map<string, number>();
  for (const s of basis) opVeld.set(s, 0);
  let laatste = 0;
  let beeindigd = false;
  for (let p = 1; p <= periodes; p++) {
    const begin = geldig.find((g) => g.soort === "periode_begonnen" && g.periode === p);
    if (!begin) break;
    laatste = p;
    const start = begin.seconde ?? 0;
    const eindeGebeurtenis = geldig.find((g) => g.soort === "periode_beeindigd" && g.periode === p);
    beeindigd = !!eindeGebeurtenis;
    const inPeriode = geldig.filter((g) => g.periode === p && g.seconde !== null);
    const einde =
      eindeGebeurtenis?.seconde ??
      (nu && nu.periode === p ? nu.seconde : Math.max(start, ...inPeriode.map((g) => g.seconde!)));
    for (const s of opVeld.keys()) opVeld.set(s, start);
    const tel = (s: string, tot: number) => {
      const van = opVeld.get(s);
      if (van === undefined) return;
      seconden.set(s, (seconden.get(s) ?? 0) + Math.max(0, tot - van));
      opVeld.delete(s);
    };
    for (const g of inPeriode) {
      const t = Math.min(Math.max(g.seconde!, start), einde);
      if (g.soort === "wissel") {
        if (g.spelerId) tel(g.spelerId, t);
        if (g.tweedeSpelerId && !opVeld.has(g.tweedeSpelerId)) {
          opVeld.set(g.tweedeSpelerId, t);
          if (!seconden.has(g.tweedeSpelerId)) seconden.set(g.tweedeSpelerId, 0);
        }
      } else if (g.soort === "rode_kaart" && g.spelerId) {
        tel(g.spelerId, t);
      }
    }
    const nogOpVeld = [...opVeld.keys()];
    for (const s of nogOpVeld) {
      seconden.set(s, (seconden.get(s) ?? 0) + Math.max(0, einde - opVeld.get(s)!));
    }
    // Wie aan het eind op het veld staat, begint de volgende periode.
    opVeld.clear();
    for (const s of nogOpVeld) opVeld.set(s, 0);
  }
  return { seconden, opVeld: [...opVeld.keys()], periode: laatste, periodeBeeindigd: beeindigd };
}

/** Hoeveel seconden er gespeeld is: de speeltijd van iemand die de hele wedstrijd op het veld staat. */
export const speelduur = (geldig: readonly Gebeurtenisregel[], periodes: number): number => speeltijd(["-"], geldig, periodes).seconden.get("-") ?? 0;

export type Spelerstatistiek = {
  doelpunten: number;
  assists: number;
  eigenDoelpunten: number;
  geleKaarten: number;
  rodeKaarten: number;
};

/** TAB-ONT-01: per speler doelpunten, assists, eigen doelpunten en kaarten. */
export function spelerstatistiek(geldig: readonly Gebeurtenisregel[]): Map<string, Spelerstatistiek> {
  const uit = new Map<string, Spelerstatistiek>();
  const van = (s: string) => {
    let r = uit.get(s);
    if (!r) {
      r = { doelpunten: 0, assists: 0, eigenDoelpunten: 0, geleKaarten: 0, rodeKaarten: 0 };
      uit.set(s, r);
    }
    return r;
  };
  for (const g of geldig) {
    if (g.soort === "doelpunt_voor") {
      if (g.spelerId) van(g.spelerId).doelpunten++;
      if (g.tweedeSpelerId) van(g.tweedeSpelerId).assists++;
    } else if (g.soort === "doelpunt_tegen" && g.spelerId) {
      van(g.spelerId).eigenDoelpunten++;
    } else if (g.soort === "gele_kaart" && g.spelerId) {
      van(g.spelerId).geleKaarten++;
    } else if (g.soort === "rode_kaart" && g.spelerId) {
      van(g.spelerId).rodeKaarten++;
    }
  }
  return uit;
}

/** Tussen twee periodes rekenen we een kwartier rust. */
export const RUST_MINUTEN = 15;

/** Het geplande einde van een wedstrijd (ms sinds 1970), met de rust erbij. */
export const geplandEinde = (w: { aanvang: string; periodes: number; minutenPerPeriode: number }) =>
  Date.parse(w.aanvang) + (w.periodes * w.minutenPerPeriode + (w.periodes - 1) * RUST_MINUTEN) * 60_000;

/**
 * De doorlopende wedstrijdminuut: 1–60 seconden is de eerste minuut. Een wissel op seconde 0 van een latere
 * periode is in de rust gedaan. Na de speelduur van een periode staat de extra tijd erachter ("30+2'").
 */
export function wedstrijdminuut(g: Pick<Gebeurtenisregel, "soort" | "periode" | "seconde">, minutenPerPeriode: number): string {
  if (g.periode === null || g.seconde === null) return "";
  if (g.soort === "wissel" && g.seconde === 0 && g.periode > 1) return "Rust";
  const minuut = Math.max(1, Math.ceil(g.seconde / 60));
  const eerder = (g.periode - 1) * minutenPerPeriode;
  return minuut > minutenPerPeriode ? `${eerder + minutenPerPeriode}+${minuut - minutenPerPeriode}'` : `${eerder + minuut}'`;
}

type Veldstand = { veld: Set<string>; eraf: Set<string>; fout: Set<string> };

/** Loopt de wissels en rode kaarten langs. Een wissel klopt als de een op het veld staat en de ander niet. */
function loopVeld(basis: readonly string[], gebeurtenissen: readonly Gebeurtenisregel[]): Veldstand {
  const veld = new Set(basis);
  const eraf = new Set<string>();
  const fout = new Set<string>();
  for (const g of [...gebeurtenissen].sort(opWedstrijdtijd)) {
    if (g.soort === "rode_kaart" && g.spelerId) {
      veld.delete(g.spelerId);
      eraf.add(g.spelerId);
    } else if (g.soort === "wissel" && g.spelerId && g.tweedeSpelerId) {
      if (!veld.has(g.spelerId) || veld.has(g.tweedeSpelerId) || eraf.has(g.tweedeSpelerId)) fout.add(g.id);
      veld.delete(g.spelerId);
      veld.add(g.tweedeSpelerId);
    }
  }
  return { veld, eraf, fout };
}

/** Wie er vlak voor een moment op het veld staat, en wie er met een rode kaart af is en niet meer terug mag. */
export function opHetVeld(
  basis: readonly string[],
  geldig: readonly Gebeurtenisregel[],
  moment: Pick<Gebeurtenisregel, "id" | "periode" | "seconde" | "tijdstip">,
): { veld: Set<string>; eraf: Set<string> } {
  const grens = { ...moment, soort: "wissel" as const, toestel: "", spelerId: null, tweedeSpelerId: null, verwijstNaar: null };
  const { veld, eraf } = loopVeld(basis, geldig.filter((g) => g.id !== moment.id && opWedstrijdtijd(g, grens) < 0));
  return { veld, eraf };
}

/**
 * Wissels die niet (meer) kunnen, bijvoorbeeld doordat een eerdere wissel is verwijderd. Zonder basisspelers
 * valt er niets te controleren. De server weigert ze niet: gebeurtenissen kunnen in een andere volgorde binnenkomen.
 */
export function onmogelijkeWissels(basis: readonly string[], geldig: readonly Gebeurtenisregel[]): Set<string> {
  return basis.length ? loopVeld(basis, geldig).fout : new Set();
}
