/** Rekenregels van S13 Team toevoegen en bewerken, los van de schermen zodat ze te testen zijn. */
import type { spelvormWaarden, Teamcategorie, Teamrol } from "@langshetveld/shared";
import type { z } from "zod";

export type Waarden = z.infer<typeof spelvormWaarden>;

/** De velden van stap 01 en van Team bewerken. */
export type Teamvelden = {
  categorie: Teamcategorie;
  leeftijdsklasse: number | null;
  veteranencategorieId: string | null;
  volgnummer: number;
  waarden: Waarden;
  niveau: string;
};

/** Een rij in stap 02: een bestaand staflid, of een nieuwe uitnodiging op e-mailadres. */
export type Stafkeuze = { sleutel: string; staflidId: string | null; email: string; voornaam: string; achternaam: string; rol: Teamrol; meta: string };

/** Zonder regel in Club › Spelvormen: 11-tegen-11 (zoals de API). */
export const STANDAARD: Waarden = { spelvorm: 11, periodes: 2, minutenPerPeriode: 45, timeOut: false, wisselregel: "doorlopend", maxWissels: null, veldafmeting: "heel" };

export const metLeeftijd = (c: Teamcategorie) => c === "JO" || c === "MO";

/** De spelvormvelden die afwijken van de clubwaarden: alleen die gaan naar de API. */
export function afwijkingen(w: Waarden, club: Waarden | null): Partial<Waarden> {
  const basis = club ?? STANDAARD;
  const uit: Partial<Waarden> = {};
  for (const k of Object.keys(w) as (keyof Waarden)[]) if (w[k] !== basis[k]) (uit as Record<string, unknown>)[k] = w[k];
  return uit;
}

/** Keuzes voor Speeltijd: gangbare combinaties, plus de huidige waarde en die van de club. */
export function speeltijdOpties(...extra: (Pick<Waarden, "periodes" | "minutenPerPeriode"> | null | undefined)[]): string[] {
  const basis = [
    [1, 20], [1, 30], [2, 15], [2, 20], [2, 25], [2, 30], [2, 35], [2, 40], [2, 45], [4, 10], [4, 12], [4, 15],
  ].map(([p, m]) => `${p}x${m}`);
  for (const e of extra) if (e) basis.push(`${e.periodes}x${e.minutenPerPeriode}`);
  return [...new Set(basis)].sort((a, b) => {
    const [pa = 0, ma = 0] = a.split("x").map(Number);
    const [pb = 0, mb = 0] = b.split("x").map(Number);
    return pa - pb || ma - mb;
  });
}

/** Rol voor een nieuwe rij: eerst een coach, daarna trainer. */
export const volgendeRol = (rijen: Pick<Stafkeuze, "rol">[]): Teamrol => (rijen.some((r) => r.rol === "coach") ? "trainer" : "coach");

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

/** De wijzigingen voor PATCH: alleen wat anders is dan nu; categorie, leeftijdsklasse en veteranencategorie samen. */
export function teamWijzigingen(bron: Teamvelden, nu: Teamvelden): Record<string, unknown> {
  const uit: Record<string, unknown> = {};
  if (bron.categorie !== nu.categorie || bron.leeftijdsklasse !== nu.leeftijdsklasse || bron.veteranencategorieId !== nu.veteranencategorieId) {
    Object.assign(uit, { categorie: nu.categorie, leeftijdsklasse: nu.leeftijdsklasse, veteranencategorieId: nu.veteranencategorieId });
  }
  if (bron.volgnummer !== nu.volgnummer) uit.volgnummer = nu.volgnummer;
  for (const k of Object.keys(nu.waarden) as (keyof Waarden)[]) if (bron.waarden[k] !== nu.waarden[k]) uit[k] = nu.waarden[k];
  if (bron.niveau.trim() !== nu.niveau.trim()) uit.niveau = nu.niveau.trim() || null;
  return uit;
}

/** Het aantal wijzigingen zoals de gebruiker ze ziet: speeltijd en wisselregel tellen als één. */
export function aantalWijzigingen(w: Record<string, unknown>): number {
  const k = new Set(Object.keys(w).map((x) => (x === "minutenPerPeriode" ? "periodes" : x === "maxWissels" ? "wisselregel" : x === "leeftijdsklasse" || x === "veteranencategorieId" ? "categorie" : x)));
  return k.size;
}
