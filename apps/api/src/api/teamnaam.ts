/** Teamnamen in SQL-resultaten: de naam wordt niet opgeslagen maar afgeleid (4.5). */
import { teamnaam, type Teamcategorie } from "@langshetveld/shared";
import { sql } from "drizzle-orm";

export type Teamnaamrij = {
  categorie: Teamcategorie;
  leeftijdsklasse: number | null;
  volgnummer: number;
  veteranencategorie_naam: string | null;
};

/** Kolommen voor een team met alias t; vereist een left join op veteranencategorie v. */
export const teamnaamKolommen = sql`t.categorie, t.leeftijdsklasse, t.volgnummer, v.naam as veteranencategorie_naam`;

export function naamVan(r: Teamnaamrij): string {
  return teamnaam({
    categorie: r.categorie,
    leeftijdsklasse: r.leeftijdsklasse,
    volgnummer: r.volgnummer,
    veteranencategorieNaam: r.veteranencategorie_naam,
  });
}
