import { LEEFTIJDSKLASSE_MAX, type Geslacht, type Teamcategorie } from "./keuzelijsten.js";
import { leeftijdsklasse } from "./seizoen.js";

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

/**
 * S25 en S13 stap 03: past een speler bij het geboortejaar en geslacht van een team (het standaardfilter)?
 * JO: dezelfde leeftijdsklasse; MO: dezelfde leeftijdsklasse en geen jongen; Heren en Vrouwen: volwassen
 * (leeftijdsklasse boven 19) en niet het andere geslacht; veteranen: volwassen; G: iedereen.
 */
export function spelerPastBijTeam(
  speler: { geboortejaar: number; geslacht: Geslacht | null },
  team: { categorie: Teamcategorie; leeftijdsklasse: number | null },
  seizoenNaam: string,
): boolean {
  const lk = leeftijdsklasse(speler.geboortejaar, seizoenNaam);
  const volwassen = lk > LEEFTIJDSKLASSE_MAX;
  switch (team.categorie) {
    case "JO":
      return lk === team.leeftijdsklasse;
    case "MO":
      return lk === team.leeftijdsklasse && speler.geslacht !== "jongen_man";
    case "heren":
      return volwassen && speler.geslacht !== "meisje_vrouw";
    case "vrouwen":
      return volwassen && speler.geslacht !== "jongen_man";
    case "veteranen":
      return volwassen;
    case "G":
      return true;
  }
}
