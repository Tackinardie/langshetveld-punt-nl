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

const reeksen = (lks: number[]): string => {
  const delen: string[] = [];
  const s = [...new Set(lks)].sort((a, b) => a - b);
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j]! + 1) j++;
    delen.push(j - i >= 2 ? `${s[i]} t/m ${s[j]}` : s.slice(i, j + 1).join(", "));
    i = j + 1;
  }
  return delen.join(", ");
};

/**
 * S28: korte omschrijving van een lichting, bijv. "JO en MO 7 t/m 12" of "JO 13 t/m 15, MO 13 · Heren".
 * Volgorde: jeugd, Heren, Vrouwen, G, veteranencategorieën.
 */
export function lichtingomschrijving(
  categorieen: { categorie: Teamcategorie; leeftijdsklasse?: number | null; veteranencategorieNaam?: string | null }[],
): string {
  const jo = categorieen.filter((c) => c.categorie === "JO").map((c) => c.leeftijdsklasse!);
  const mo = categorieen.filter((c) => c.categorie === "MO").map((c) => c.leeftijdsklasse!);
  const delen: string[] = [];
  const zelfde = jo.length > 0 && reeksen(jo) === reeksen(mo);
  if (zelfde) delen.push(`JO en MO ${reeksen(jo)}`);
  else {
    if (jo.length) delen.push(`JO ${reeksen(jo)}`);
    if (mo.length) delen.push(`MO ${reeksen(mo)}`);
  }
  for (const soort of ["heren", "vrouwen", "G", "veteranen"] as const) {
    for (const c of categorieen.filter((x) => x.categorie === soort)) delen.push(categorienaam(c));
  }
  return delen.join(" · ");
}
