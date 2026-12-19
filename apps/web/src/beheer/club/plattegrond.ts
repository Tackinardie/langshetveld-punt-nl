/**
 * Rekenwerk voor de plattegrond (S08). De plattegrond is een vlak van 620 × 440; een veld staat met zijn
 * midden op (positieX, positieY), als deel van breedte en hoogte (0 tot 1), en draait per kwartslag.
 * Een veld zonder plek krijgt er een op een vrije rij, zodat niets over elkaar valt.
 */
import { VELDMATEN } from "./teksten";

export const VLAK = { breedte: 620, hoogte: 440 } as const;
/** Pixels per meter: een heel veld (105 m) is 270 breed. */
export const SCHAAL = 270 / 105;
/** Rand rond de velden waarbinnen een veld blijft. */
const RAND = 8;

export type Afmeting = keyof typeof VELDMATEN;
export type Plek = { x: number; y: number; draaiing: number };

/** Breedte en hoogte van een veld op het vlak, na draaien. */
export function maat(afmeting: Afmeting, draaiing: number): { b: number; h: number } {
  const [l, br] = VELDMATEN[afmeting];
  const b = l * SCHAAL;
  const h = br * SCHAAL;
  return draaiing % 180 === 0 ? { b, h } : { b: h, h: b };
}

/** Houdt het midden zo dat het hele veld op het vlak blijft. */
export function binnenVlak(p: Plek, afmeting: Afmeting): Plek {
  const { b, h } = maat(afmeting, p.draaiing);
  const minX = (b / 2 + RAND) / VLAK.breedte;
  const minY = (h / 2 + RAND) / VLAK.hoogte;
  const klem = (v: number, lo: number) => Math.min(Math.max(v, lo), 1 - lo);
  return { ...p, x: klem(p.x, Math.min(minX, 0.5)), y: klem(p.y, Math.min(minY, 0.5)) };
}

/** Plekken voor alle velden: opgeslagen plekken blijven, de rest komt op een vrije rij linksboven (S08). */
export function plekkenVoor(velden: { id: string; afmeting: Afmeting; positieX: number | null; positieY: number | null; draaiing: number | null }[]): Map<string, Plek> {
  const uit = new Map<string, Plek>();
  let x = RAND;
  let y = RAND;
  let rij = 0;
  for (const v of velden) {
    const draaiing = v.draaiing ?? 0;
    if (v.positieX !== null && v.positieY !== null && v.positieX >= 0 && v.positieX <= 1 && v.positieY >= 0 && v.positieY <= 1) {
      uit.set(v.id, binnenVlak({ x: v.positieX, y: v.positieY, draaiing }, v.afmeting));
      continue;
    }
    const { b, h } = maat(v.afmeting, draaiing);
    if (x + b > VLAK.breedte - RAND) {
      x = RAND;
      y += rij + RAND * 2;
      rij = 0;
    }
    uit.set(v.id, binnenVlak({ x: (x + b / 2) / VLAK.breedte, y: (y + h / 2) / VLAK.hoogte, draaiing }, v.afmeting));
    x += b + RAND * 2;
    rij = Math.max(rij, h);
  }
  return uit;
}

/** Afronden op vier decimalen, zodat dezelfde plek niet als wijziging telt. */
export const rond = (n: number) => Math.round(n * 10_000) / 10_000;
