/**
 * Formaties per spelvorm (TAB-WVB-03, LF-04). De keeper telt mee, dus de som is altijd gelijk aan de spelvorm.
 * Vak 1 is de keeper; daarna tellen de vakken van achter naar voren en van links naar rechts, gezien in de
 * aanvalsrichting. Bij 4-tegen-4 speelt niemand op doel: vak 1 is dan de achterste speler.
 */
import type { SPELVORM } from "./keuzelijsten.js";

type Spelvorm = (typeof SPELVORM)[number];

/** De keuzes per spelvorm; de eerste is de standaard. */
export const FORMATIES: Record<Spelvorm, readonly [string, ...string[]]> = {
  4: ["1-2-1", "1-1-2"],
  6: ["1-2-1-2", "1-2-2-1", "1-3-2", "1-2-3"],
  8: ["1-3-2-2", "1-3-1-3", "1-2-3-2", "1-3-3-1"],
  9: ["1-3-2-3", "1-3-3-2", "1-4-3-1", "1-3-4-1"],
  11: ["1-4-3-3", "1-4-4-2", "1-3-4-3", "1-4-2-3-1"],
};

/** Hoort deze formatie bij de spelvorm? Ook een formatie buiten de keuzes mag, als het aantal spelers klopt. */
export function formatiePast(formatie: string, spelvorm: number): boolean {
  if (!/^1(-[1-9])+$/.test(formatie)) return false;
  return linies(formatie).reduce((a, b) => a + b, 0) === spelvorm;
}

const linies = (formatie: string) => formatie.split("-").map(Number);

export type Plek = {
  vak: number;
  /** Afstand tot het eigen doel, 0 tot 100. */
  diepte: number;
  /** Van links naar rechts, 0 tot 100. */
  breedte: number;
  naam: string;
};

const BREEDTE: Record<number, number[]> = { 1: [50], 2: [33, 67], 3: [20, 50, 80], 4: [14, 38, 62, 86] };
const KANT: Record<number, string[]> = {
  1: [""],
  2: [" links", " rechts"],
  3: [" links", " centraal", " rechts"],
  4: [" links", " links centraal", " rechts centraal", " rechts"],
};

/** Waar de vakken van een formatie op het veld liggen. */
export function plekken(formatie: string): Plek[] {
  const [, ...veld] = linies(formatie);
  const zonderKeeper = linies(formatie).reduce((a, b) => a + b, 0) === 4;
  const uit: Plek[] = [{ vak: 1, diepte: 9, breedte: 50, naam: zonderKeeper ? "Achterste speler" : "Keeper" }];
  const [achter, voor] = veld.length > 2 ? [28, 80] : [36, 74];
  veld.forEach((aantal, linie) => {
    const eerste = linie === 0;
    const laatste = linie === veld.length - 1;
    const diepte = veld.length === 1 ? 60 : achter + ((voor - achter) * linie) / (veld.length - 1);
    const rol = zonderKeeper ? (laatste ? "Voor" : "Midden") : laatste ? "Aanvaller" : eerste ? "Verdediger" : "Middenvelder";
    for (let i = 0; i < aantal; i++) {
      // De centrale verdedigers staan iets dieper dan de vleugels.
      const centraal = eerste && !zonderKeeper && aantal > 2 && i > 0 && i < aantal - 1;
      uit.push({
        vak: uit.length + 1,
        diepte: centraal ? diepte - 3 : diepte,
        breedte: BREEDTE[aantal]?.[i] ?? 8 + (84 * i) / (aantal - 1),
        naam: `${rol}${KANT[aantal]?.[i] ?? ` ${i + 1}`}`,
      });
    }
  });
  return uit;
}

/**
 * Van de ene formatie naar de andere met zo min mogelijk verschuiving: elk bezet vak krijgt een nieuw vak,
 * zo dat de spelers samen de kortste afstand afleggen. De keeper blijft keeper.
 */
export function verschuif(van: string, naar: string, bezet: number[]): Map<number, number> {
  const oud = plekken(van);
  const nieuw = plekken(naar).slice(1);
  const uit = new Map<number, number>();
  if (bezet.includes(1)) uit.set(1, 1);
  const spelers = bezet.filter((v) => v > 1).sort((a, b) => a - b).flatMap((v) => oud.find((p) => p.vak === v) ?? []);
  // Een veld is ongeveer anderhalf keer zo lang als breed.
  const afstand = (a: Plek, b: Plek) => ((a.diepte - b.diepte) * 1.5) ** 2 + (a.breedte - b.breedte) ** 2;
  // Per verzameling gebruikte vakken de beste verdeling van de eerste spelers (hoogstens 10 spelers, 1024 stappen).
  let beste = new Map<number, { som: number; vakken: number[] }>([[0, { som: 0, vakken: [] }]]);
  for (const s of spelers) {
    const volgende: typeof beste = new Map();
    for (const [gebruikt, { som, vakken }] of beste) {
      nieuw.forEach((p, i) => {
        if (gebruikt & (1 << i)) return;
        const sleutel = gebruikt | (1 << i);
        const totaal = som + afstand(s, p);
        if (totaal < (volgende.get(sleutel)?.som ?? Infinity)) volgende.set(sleutel, { som: totaal, vakken: [...vakken, p.vak] });
      });
    }
    beste = volgende;
  }
  const winnaar = [...beste.values()].reduce((a, b) => (b.som < a.som ? b : a), { som: Infinity, vakken: [] as number[] });
  spelers.forEach((s, i) => winnaar.vakken[i] !== undefined && uit.set(s.vak, winnaar.vakken[i]));
  return uit;
}
