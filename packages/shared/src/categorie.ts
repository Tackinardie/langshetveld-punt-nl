/** Namen van categorieën in schermen (4.5, 4.10, 4.11). */
import type { Spelvormcategorie, Teamcategorie } from "./keuzelijsten.js";

/** Spelvormcategorie: O11, Heren, Vrouwen, G. */
export function spelvormcategorienaam(c: Spelvormcategorie): string {
  if (c === "heren") return "Heren";
  if (c === "vrouwen") return "Vrouwen";
  return c;
}

/** Categorie van een team of lichting: JO11, MO13, Heren, Vrouwen, G of de naam van de veteranencategorie. */
export function categorienaam(c: {
  categorie: Teamcategorie;
  leeftijdsklasse?: number | null;
  veteranencategorieNaam?: string | null;
}): string {
  switch (c.categorie) {
    case "JO":
    case "MO":
      return `${c.categorie}${c.leeftijdsklasse}`;
    case "heren":
      return "Heren";
    case "vrouwen":
      return "Vrouwen";
    case "G":
      return "G";
    case "veteranen":
      return c.veteranencategorieNaam ?? "Veteranen";
  }
}

/** De spelvormcategorie bij een teamcategorie: JO11 en MO11 vallen onder O11 (4.10). */
export function spelvormcategorieVan(categorie: Teamcategorie, leeftijdsklasse: number | null): Spelvormcategorie | null {
  if (categorie === "JO" || categorie === "MO") return `O${leeftijdsklasse}` as Spelvormcategorie;
  if (categorie === "veteranen") return null;
  return categorie;
}
