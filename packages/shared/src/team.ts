import type { Teamcategorie } from "./keuzelijsten.js";

/**
 * Naam van een team volgens 4.5 (naamgeving van teams).
 * De naam wordt niet opgeslagen maar steeds hieruit afgeleid, zodat hij meeverandert
 * met de leeftijdsklasse bij doorschuiven en met de naam van een veteranencategorie.
 */
export function teamnaam(team: {
  categorie: Teamcategorie;
  leeftijdsklasse?: number | null;
  volgnummer: number;
  veteranencategorieNaam?: string | null;
}): string {
  switch (team.categorie) {
    case "JO":
    case "MO":
      return `${team.categorie}${team.leeftijdsklasse}-${team.volgnummer}`;
    case "heren":
      return `Heren ${team.volgnummer}`;
    case "vrouwen":
      return `Vrouwen ${team.volgnummer}`;
    case "G":
      return `G${team.volgnummer}`;
    case "veteranen":
      return `${team.veteranencategorieNaam ?? "Veteranen"} ${team.volgnummer}`;
  }
}
