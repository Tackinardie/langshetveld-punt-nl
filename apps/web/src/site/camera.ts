/**
 * Een kleine perspectiefcamera voor het veld op de website. Geen 3D-bibliotheek: het veld is vlak
 * getekend, in de stijl van het beeldmerk, en blijft zo licht om te laden.
 *
 * De wereld in meters: x langs het veld, y van de coach naar de overkant, z omhoog.
 */
export type Punt = readonly [number, number, number];

export type Camera = {
  x: number;
  y: number;
  z: number;
  /** Omlaag kijken in radialen: 0 is recht vooruit, π/2 is recht van boven. */
  hoek: number;
  /** Beeld draaien in radialen (op een staand scherm ligt het veld in de lengte). */
  rol: number;
  /** Brandpunt in pixels. */
  f: number;
  /** Het midden van het beeld in pixels. */
  mx: number;
  my: number;
};

const DICHTBIJ = 0.4;

export function projectie(c: Camera) {
  const cos = Math.cos(c.hoek);
  const sin = Math.sin(c.hoek);
  const rc = Math.cos(c.rol);
  const rs = Math.sin(c.rol);

  /** Naar camera-assen: rechts, omhoog, diepte. */
  const naarCamera = ([x, y, z]: Punt): Punt => {
    const dy = y - c.y;
    const dz = z - c.z;
    return [x - c.x, dy * sin + dz * cos, dy * cos - dz * sin];
  };
  const naarScherm = ([r, o, d]: Punt): [number, number] => {
    const sx = (c.f * r) / d;
    const sy = (-c.f * o) / d;
    return [c.mx + sx * rc - sy * rs, c.my + sx * rs + sy * rc];
  };

  return {
    diepte: (p: Punt) => naarCamera(p)[2],
    /** Pixels per meter op deze plek. */
    schaal: (p: Punt) => c.f / Math.max(DICHTBIJ, naarCamera(p)[2]),
    punt: (p: Punt): [number, number] | null => {
      const q = naarCamera(p);
      return q[2] < DICHTBIJ ? null : naarScherm(q);
    },
    /** Een vlak, afgesneden op wat voor de camera ligt. */
    vlak: (punten: readonly Punt[]): [number, number][] => {
      const q = punten.map(naarCamera);
      const uit: [number, number][] = [];
      q.forEach((a, i) => {
        const b = q[(i + 1) % q.length]!;
        if (a[2] >= DICHTBIJ) uit.push(naarScherm(a));
        if (a[2] >= DICHTBIJ !== b[2] >= DICHTBIJ) {
          const u = (DICHTBIJ - a[2]) / (b[2] - a[2]);
          uit.push(naarScherm([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, DICHTBIJ]));
        }
      });
      return uit;
    },
  };
}
export type Projectie = ReturnType<typeof projectie>;

export const klem = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const meng = (a: number, b: number, u: number) => a + (b - a) * u;
/** Vloeiend van 0 naar 1 tussen `van` en `tot`. */
export const vloei = (v: number, van: number, tot: number) => {
  const u = klem((v - van) / (tot - van));
  return u * u * (3 - 2 * u);
};

/** Van het ene naar het andere standpunt. De hoogte gaat in verhouding, zodat stijgen gelijkmatig voelt. */
export function tussen(a: Camera, b: Camera, u: number): Camera {
  const uit = { ...a };
  (Object.keys(a) as (keyof Camera)[]).forEach((k) => {
    uit[k] = k === "z" ? Math.exp(meng(Math.log(a.z), Math.log(b.z), u)) : meng(a[k], b[k], u);
  });
  return uit;
}

/** Waar in de opening je bent: 0 langs de lijn, 1 halverwege, 2 van boven. */
export function standVan(voortgang: number): number {
  return vloei(voortgang, 0.08, 0.4) + vloei(voortgang, 0.56, 0.86);
}

export const VELD = { lengte: 64, breedte: 42 } as const;

/** De drie standpunten, passend bij het scherm. `horizon` is de plek onder de tekst, in pixels. */
export function standpunten(b: number, h: number, horizon: number): [Camera, Camera, Camera] {
  const staand = b < 900;
  const f = staand ? Math.max(h * 0.85, b * 0.9) : h * 1.12;
  const vak = staand
    ? { x: b / 2, y: 64 + (h * 0.62 - 64) / 2, b, h: h * 0.62 - 64 }
    : { x: b * 0.655, y: 72 + (h - 72) / 2, b: b * 0.63, h: h - 72 };
  const perMeter = staand
    ? Math.min(vak.b / (VELD.breedte + 7), vak.h / (VELD.lengte + 7))
    : Math.min(vak.b / (VELD.lengte + 7), vak.h / (VELD.breedte + 8));
  return [
    { x: 0, y: -8.2, z: 2.15, hoek: 0, rol: 0, f, mx: b / 2, my: horizon },
    { x: staand ? -3 : 3, y: staand ? -17 : -13, z: staand ? 17 : 13, hoek: 0.62, rol: 0, f: f * 0.92, mx: b / 2, my: h * (staand ? 0.45 : 0.56) },
    { x: 0, y: VELD.breedte / 2, z: f / perMeter, hoek: Math.PI / 2, rol: staand ? -Math.PI / 2 : 0, f, mx: vak.x, my: vak.y },
  ];
}

export function camera(voortgang: number, b: number, h: number, horizon: number): Camera {
  const [a, m, c] = standpunten(b, h, horizon);
  const s = standVan(voortgang);
  return s <= 1 ? tussen(a, m, s) : tussen(m, c, s - 1);
}
