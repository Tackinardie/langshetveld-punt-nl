/**
 * Clubkleuren (fase 1, 2.2): de tekstkleur op een clubkleur kiest het systeem, donker of licht,
 * welke het meeste contrast geeft. Haalt ook die geen 4,5:1 (WCAG AA), dan is de kleur niet
 * geschikt als vlak met tekst.
 */
export const TEKST_DONKER = "#161618";
export const TEKST_LICHT = "#EDEEF1";
export const CONTRAST_MINIMUM = 4.5;

/** Standaardpalet van langshetveld.nl (inkt, grasgroen, limoen). */
export const STANDAARDKLEUREN = { kleur1: "#222225", kleur2: "#1F6B3A", kleur3: "#C8F03C" } as const;

function kanaal(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminantie(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * kanaal(r!) + 0.7152 * kanaal(g!) + 0.0722 * kanaal(b!);
}

export function contrast(a: string, b: string): number {
  const [x, y] = [luminantie(a), luminantie(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

/** De tekstkleur op een clubkleur en of die 4,5:1 haalt. */
export function tekstOpKleur(hex: string): { tekst: string; contrast: number; voldoende: boolean } {
  const donker = contrast(hex, TEKST_DONKER);
  const licht = contrast(hex, TEKST_LICHT);
  const tekst = donker >= licht ? TEKST_DONKER : TEKST_LICHT;
  const c = Math.max(donker, licht);
  return { tekst, contrast: c, voldoende: c >= CONTRAST_MINIMUM };
}
