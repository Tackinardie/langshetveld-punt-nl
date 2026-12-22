/**
 * De proefwedstrijd op de website. De stand en de speeltijd komen uit dezelfde rekenregels als het
 * platform zelf (`wedstrijdregels` in packages/shared); hier staat alleen wat de knoppen vastleggen.
 */
import { geldigeGebeurtenissen, speeltijd, stand, type GebeurtenisSoort, type Gebeurtenisregel } from "@langshetveld/shared";
import { THUIS } from "./spel";

export const PERIODES = 2;
export const PERIODE_SECONDEN = 30 * 60;
/** Eén echte seconde is in de proefwedstrijd zoveel seconden. */
export const VERSNELD = 20;

export type Demospeler = { id: string; nr: number; naam: string };
/** In volgorde van rugnummer: bij jeugd nooit een ranglijst (LF-10). */
export const SELECTIE: Demospeler[] = [
  ...THUIS.map((s) => ({ id: `s${s.nr}`, nr: s.nr, naam: s.naam })),
  { id: "s3", nr: 3, naam: "Yara" },
  { id: "s8", nr: 8, naam: "Tijn" },
  { id: "s10", nr: 10, naam: "Amir" },
].sort((a, b) => a.nr - b.nr);
const BASIS = THUIS.map((s) => `s${s.nr}`);
export const spelerVan = (id: string | null) => SELECTIE.find((s) => s.id === id) ?? null;

export type Demo = { gebeurtenissen: Gebeurtenisregel[]; periode: number; seconde: number };

function met(d: Demo, soort: GebeurtenisSoort, extra: Partial<Gebeurtenisregel> = {}): Demo {
  const n = d.gebeurtenissen.length;
  const g: Gebeurtenisregel = {
    id: `g${String(n).padStart(4, "0")}`,
    soort,
    periode: d.periode,
    seconde: d.seconde,
    tijdstip: new Date(Date.UTC(2026, 8, 19, 8, 30, n)).toISOString(),
    toestel: "demo",
    spelerId: null,
    tweedeSpelerId: null,
    verwijstNaar: null,
    ...extra,
  };
  return { ...d, gebeurtenissen: [...d.gebeurtenissen, g] };
}
const op = (d: Demo, minuut: number): Demo => ({ ...d, seconde: minuut * 60 });

/** De bezoeker valt halverwege de eerste helft in, met al iets op de tijdlijn. */
export function begin(): Demo {
  let d = met({ gebeurtenissen: [], periode: 1, seconde: 0 }, "periode_begonnen");
  d = met(op(d, 6), "doelpunt_voor", { spelerId: "s9", tweedeSpelerId: "s7" });
  d = met(op(d, 11), "wissel", { spelerId: "s11", tweedeSpelerId: "s10" });
  return op(d, 14);
}

export type Actie =
  | { doe: "tik" }
  | { doe: "voor"; speler: string | null }
  | { doe: "tegen" }
  | { doe: "wissel"; eruit: string; erin: string }
  | { doe: "terug" }
  | { doe: "helft" }
  | { doe: "opnieuw" };

export function bekijk(d: Demo) {
  const { geldig } = geldigeGebeurtenissen(d.gebeurtenissen);
  const tijd = speeltijd(BASIS, geldig, PERIODES, { periode: d.periode, seconde: d.seconde });
  const verstreken = (d.periode - 1) * PERIODE_SECONDEN + d.seconde;
  return {
    stand: stand(geldig, PERIODES),
    tijdlijn: geldig.filter((g) => g.soort === "wissel" || g.soort.startsWith("doelpunt")).reverse(),
    seconden: tijd.seconden,
    opVeld: new Set(tijd.opVeld),
    verstreken,
    rust: tijd.periodeBeeindigd && d.periode < PERIODES,
    afgelopen: tijd.periodeBeeindigd && d.periode === PERIODES,
  };
}

export function verder(d: Demo, a: Actie): Demo {
  const nu = bekijk(d);
  const stil = nu.rust || nu.afgelopen;
  switch (a.doe) {
    case "opnieuw":
      return begin();
    case "helft":
      return nu.rust ? met({ ...d, periode: d.periode + 1, seconde: 0 }, "periode_begonnen") : d;
    case "tik": {
      if (stil) return d;
      const seconde = Math.min(PERIODE_SECONDEN, d.seconde + VERSNELD);
      return seconde === PERIODE_SECONDEN ? met({ ...d, seconde }, "periode_beeindigd") : { ...d, seconde };
    }
    case "terug": {
      // TEL-LIVE-09: de laatste registratie intrekken; niets wordt gewist.
      const laatste = nu.tijdlijn[0];
      return laatste ? met(d, "ingetrokken", { verwijstNaar: laatste.id }) : d;
    }
    case "wissel":
      if (stil || !nu.opVeld.has(a.eruit) || nu.opVeld.has(a.erin)) return d;
      return met(d, "wissel", { spelerId: a.eruit, tweedeSpelerId: a.erin });
    case "voor":
      return stil ? d : met(d, "doelpunt_voor", { spelerId: a.speler });
    case "tegen":
      return stil ? d : met(d, "doelpunt_tegen");
  }
}

export const klok = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
