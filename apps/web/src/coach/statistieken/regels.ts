/** Regels voor het teamdashboard (C16), los van het scherm. */
import type { Teamdashboard, WedstrijdAntwoord } from "@langshetveld/shared";

/** Hoogte van de hoogste kolom; daarboven en daaronder is plaats voor het getal en het bijschrift. */
export const KOLOM_MAX = 108;
export const TRAININGEN_IN_BEELD = 10;

/** "+3", "0" of "−2", met een echt minteken. */
export const saldo = (voor: number, tegen: number) => (voor > tegen ? `+${voor - tegen}` : voor < tegen ? `−${tegen - voor}` : "0");

export function doelpuntkolommen(delen: Teamdashboard["perPeriode"]) {
  const hoogste = Math.max(0, ...delen.flatMap((d) => [d.voor, d.tegen]));
  const hoogte = (n: number) => (hoogste ? Math.round((KOLOM_MAX * n) / hoogste) : 0);
  return delen.map((d) => ({ ...d, hoogteVoor: hoogte(d.voor), hoogteTegen: hoogte(d.tegen) }));
}

/**
 * De laatste ingevulde trainingen. De schaal is het grootste aantal spelers waarvoor iets is ingevuld, zodat een
 * volle kolom betekent dat iedereen er was. Het gemiddelde gaat over de trainingen in beeld.
 */
export function trainingkolommen(trainingen: NonNullable<Teamdashboard["trainingen"]>) {
  const beeld = trainingen.slice(-TRAININGEN_IN_BEELD);
  const vol = Math.max(1, ...beeld.map((t) => t.vastgelegd));
  const gemiddeld = (f: (t: (typeof beeld)[number]) => number) => (beeld.length ? Math.round(beeld.reduce((n, t) => n + f(t), 0) / beeld.length) : 0);
  return {
    kolommen: beeld.map((t) => ({ ...t, hoogte: Math.round((KOLOM_MAX * t.aanwezig) / vol), dag: `${Number(t.datum.slice(8))}/${Number(t.datum.slice(5, 7))}` })),
    aanwezig: gemiddeld((t) => t.aanwezig),
    van: gemiddeld((t) => t.vastgelegd),
    meer: trainingen.length > beeld.length,
  };
}

/** De twee laatste wedstrijden met een uitslag, de laatste bovenaan. */
export const laatsteWedstrijden = (items: WedstrijdAntwoord[]) =>
  items
    .filter((w) => w.status === "gespeeld" && w.stand)
    .sort((a, b) => b.aanvang.localeCompare(a.aanvang))
    .slice(0, 2);
