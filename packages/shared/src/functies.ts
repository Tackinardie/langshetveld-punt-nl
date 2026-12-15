/**
 * Versie van de club (4.12, API-08): welke functies uit de catalogus (D8) beschikbaar zijn.
 * Pilot en Proef geven alle functies van Topklasse; uitzonderingen gaan voor op de versie.
 */
import type { Versie } from "./keuzelijsten.js";

export type Functierij = { code: string; aftrap: boolean; selectie: boolean; topklasse: boolean };
export type Uitzondering = { functieCode: string; stand: "aan" | "uit" };

export function beschikbareFuncties(
  abonnement: { versie: Versie; status: string },
  catalogus: readonly Functierij[],
  uitzonderingen: readonly Uitzondering[] = [],
): Set<string> {
  const versie: Versie = abonnement.status === "pilot" || abonnement.status === "proef" ? "topklasse" : abonnement.versie;
  const aan = new Set(catalogus.filter((f) => f[versie]).map((f) => f.code));
  for (const u of uitzonderingen) {
    if (u.stand === "aan") aan.add(u.functieCode);
    else aan.delete(u.functieCode);
  }
  return aan;
}
