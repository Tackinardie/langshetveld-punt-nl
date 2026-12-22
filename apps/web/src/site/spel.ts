/** Het spel op het veld van de website: 8 tegen 8, volledig bepaald door de tijd (dus zonder toestand). */
import { meng, VELD, vloei } from "./veldmaat";

export type Veldspeler = { nr: number; naam: string; x: number; y: number; minuten: number; keeper?: boolean };

/** JO11-1 van v.v. De Waterkant in 1-3-3-1. Verzonnen namen, zoals in alle ontwerpen. */
export const THUIS: Veldspeler[] = [
  { nr: 1, naam: "Bram", x: -29, y: 21, minuten: 41, keeper: true },
  { nr: 2, naam: "Noor", x: -16, y: 8, minuten: 33 },
  { nr: 4, naam: "Jesse", x: -19, y: 21, minuten: 41 },
  { nr: 5, naam: "Sem", x: -16, y: 34, minuten: 28 },
  { nr: 7, naam: "Daan", x: -1, y: 6.5, minuten: 36 },
  { nr: 6, naam: "Lotte", x: -5, y: 21, minuten: 31 },
  { nr: 11, naam: "Milan", x: -1, y: 36, minuten: 24 },
  { nr: 9, naam: "Finn", x: 11, y: 20, minuten: 35 },
];
export const UIT: Veldspeler[] = THUIS.map((s, i) => ({
  ...s,
  naam: "",
  x: -s.x + (s.keeper ? 0 : 3),
  y: VELD.breedte - s.y + (i % 2 ? 3 : -2),
}));

/** De bal gaat van speler naar speler; de volgorde herhaalt zich. */
const PASSES = [4, 5, 7, 4, 1, 2, 3, 6, 7, 5, 4, 7, 6, 5, 2, 1];
const PASSDUUR = 2.4;

function pass(t: number) {
  const n = Math.floor(t / PASSDUUR);
  const van = THUIS[PASSES[n % PASSES.length]!]!;
  const naar = THUIS[PASSES[(n + 1) % PASSES.length]!]!;
  return { van, naar, u: vloei(t / PASSDUUR - n, 0.5, 1) };
}

export function plek(s: Veldspeler, i: number, t: number): [number, number] {
  const p = pass(t);
  const spelX = meng(p.van.x, p.naar.x, p.u);
  const spelY = meng(p.van.y, p.naar.y, p.u);
  const mee = s.keeper ? 0.06 : 0.26;
  const vrij = s.keeper ? 0.7 : 3.1;
  return [
    s.x + spelX * mee + Math.sin(t * 0.55 + i * 2.1) * vrij + Math.sin(t * 0.23 + i) * vrij * 0.6,
    s.y + (spelY - VELD.breedte / 2) * mee * 0.45 + Math.cos(t * 0.47 + i * 1.7) * vrij * 0.6,
  ];
}

export function bal(t: number): [number, number, number] {
  const p = pass(t);
  const a = plek(p.van, THUIS.indexOf(p.van), t);
  const b = plek(p.naar, THUIS.indexOf(p.naar), t);
  const afstand = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [
    meng(a[0], b[0], p.u) + 0.45,
    meng(a[1], b[1], p.u) - 0.25,
    0.13 + Math.sin(p.u * Math.PI) * Math.max(0, afstand - 14) * 0.12,
  ];
}
