/** Maten en rekenhulpjes voor het veld van de website. */
export const VELD = { lengte: 64, breedte: 42 } as const;

export const klem = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const meng = (a: number, b: number, u: number) => a + (b - a) * u;
/** Vloeiend van 0 naar 1 tussen `van` en `tot`. */
export const vloei = (v: number, van: number, tot: number) => {
  const u = klem((v - van) / (tot - van));
  return u * u * (3 - 2 * u);
};

/** Waar in de opening je bent: 0 in het gras, 1 in de lucht achter de bal, 2 recht boven het veld. */
export const standVan = (voortgang: number) => vloei(voortgang, 0.04, 0.44) + vloei(voortgang, 0.56, 0.88);

/** Zichtbaarheid van de drie teksten bij een stand. */
export const zichtVan = (s: number): [number, number, number] => [1 - vloei(s, 0.03, 0.2), vloei(s, 0.86, 0.99) * (1 - vloei(s, 1.04, 1.25)), vloei(s, 1.72, 1.97)];

/** Hoe hoog de camera moet hangen om het hele veld te zien, en waar het veld in beeld ligt. `f` is het brandpunt in pixels. */
export function bovenaanzicht(b: number, h: number, f: number) {
  const staand = b < 900;
  const vak = staand ? { x: b / 2, y: 72 + (h * 0.64 - 72) / 2, b, h: h * 0.64 - 72 } : { x: b * 0.655, y: 72 + (h - 72) / 2, b: b * 0.64, h: h - 72 };
  const [breed, hoog] = staand ? [VELD.breedte, VELD.lengte] : [VELD.lengte, VELD.breedte];
  const perMeter = Math.min(vak.b / (breed + 6), vak.h / (hoog + 6));
  return { staand, x: vak.x, y: vak.y, hoogte: f / perMeter, perMeter };
}
