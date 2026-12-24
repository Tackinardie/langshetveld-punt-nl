/** Regels voor het spelersprofiel (C14) en de speeltijd van het team (C15), los van de schermen. */
import { plekken, type Aanwezigheid, type SeizoenSpeeltijd, type Spelerseizoen } from "@langshetveld/shared";
import { datum } from "../start/regels";
import { formatieVan } from "../wedstrijden/plaatsen";
import { opRugnummer } from "../wedstrijden/regels";

type Wedstrijdregel = Spelerseizoen["wedstrijden"][number];

export const minuten = (seconden: number) => Math.round(seconden / 60);
const aantal = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`;
const hoofdletter = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function totalen(wedstrijden: Wedstrijdregel[]) {
  const som = (f: (w: Wedstrijdregel) => number) => wedstrijden.reduce((n, w) => n + f(w), 0);
  return {
    minuten: minuten(som((w) => w.seconden)),
    basis: som((w) => (w.basis ? 1 : 0)),
    doelpunten: som((w) => w.doelpunten),
    assists: som((w) => w.assists),
    kaarten: som((w) => w.geleKaarten + w.rodeKaarten),
  };
}

/** "Basis, 1 doelpunt": hoe de speler begon en wat er in de wedstrijd gebeurde. */
export function bijzonderheden(w: Wedstrijdregel): string {
  const rol = !w.opstelling ? "Zonder opstelling" : w.basis ? "Basis" : w.seconden ? "Wissel" : "Niet ingevallen";
  return [
    rol,
    w.doelpunten && aantal(w.doelpunten, "doelpunt", "doelpunten"),
    w.assists && aantal(w.assists, "assist", "assists"),
    w.geleKaarten && aantal(w.geleKaarten, "gele kaart", "gele kaarten"),
    w.rodeKaarten && aantal(w.rodeKaarten, "rode kaart", "rode kaarten"),
  ]
    .filter(Boolean)
    .join(", ");
}

/** Hoe vaak de speler op elke plek begon, de meeste keren bovenaan; daaronder het invallen. */
export function posities(wedstrijden: Wedstrijdregel[]): { naam: string; keer: number }[] {
  const keren = new Map<string, number>();
  for (const w of wedstrijden) {
    if (!w.basis) continue;
    const plek = w.vak !== null && plekken(formatieVan(w, w.spelvorm)).find((p) => p.vak === w.vak);
    const naam = plek ? plek.naam : "Basis, plek niet vastgelegd";
    keren.set(naam, (keren.get(naam) ?? 0) + 1);
  }
  const ingevallen = wedstrijden.filter((w) => !w.basis && w.seconden > 0).length;
  return [
    ...[...keren].map(([naam, keer]) => ({ naam, keer })).sort((a, b) => b.keer - a.keer || a.naam.localeCompare(b.naam, "nl")),
    ...(ingevallen ? [{ naam: "Ingevallen als wissel", keer: ingevallen }] : []),
  ];
}

const AFWEZIG: [Aanwezigheid, string][] = [
  ["afgemeld", "afgemeld"],
  ["afwezig_zonder_bericht", "afwezig zonder bericht"],
  ["geblesseerd", "geblesseerd"],
];

/** "Eén keer afgemeld, op 21 september": per soort afwezigheid een zin; de reden staat er nooit bij (W3). */
export function trainingtekst(trainingen: Spelerseizoen["trainingen"]) {
  return {
    aanwezig: trainingen.filter((t) => t.status === "aanwezig").length,
    totaal: trainingen.length,
    uitleg: AFWEZIG.flatMap(([status, tekst]) => {
      const keren = trainingen.filter((t) => t.status === status);
      return keren.length ? [keren.length === 1 ? `Eén keer ${tekst}, op ${datum(keren[0]!.datum)}` : `${keren.length} keer ${tekst}`] : [];
    }),
  };
}

/** "Vaste speler van JO11-1, invaller bij JO13-1" */
export const plekInTeams = (teams: Spelerseizoen["teams"]) =>
  hoofdletter(
    teams
      .map((t) => (t.type === "vast" ? `vaste speler van ${t.naam}` : t.type === "invaller" ? `invaller bij ${t.naam}` : `nu niet in ${t.naam}`))
      .join(", "),
  );

/**
 * De tabel van C15: het team op rugnummer (LF-10), daaronder wie nu niet in het team zit. Het gemiddelde gaat
 * over het team zelf, zodat een gastspeler of vertrokken speler de streep niet verschuift.
 */
export function speeltijdtabel(s: Pick<SeizoenSpeeltijd, "spelers" | "speelduur">) {
  const team = s.spelers.filter((x) => x.type).sort(opRugnummer);
  const deel = (seconden: number) => (s.speelduur ? Math.min(100, (100 * seconden) / s.speelduur) : 0);
  const gemiddeld = team.length ? team.reduce((n, x) => n + x.seconden, 0) / team.length : 0;
  const rijen = (lijst: typeof team) => lijst.map((speler) => ({ speler, minuten: minuten(speler.seconden), deel: deel(speler.seconden) }));
  return { team: rijen(team), overig: rijen(s.spelers.filter((x) => !x.type).sort(opRugnummer)), gemiddeld: minuten(gemiddeld), streep: deel(gemiddeld) };
}
