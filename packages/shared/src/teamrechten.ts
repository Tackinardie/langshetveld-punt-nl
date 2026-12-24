/**
 * Besluit W2 (`docs/requirements/07-wedstrijden-en-trainingen.md`): rechten op wedstrijden,
 * trainingen en aanwezigheid van een team. Anders dan de rechtenmatrix van de beheermodule
 * (rechten.ts) gelden deze ook voor de teamrollen in de coach-app.
 *
 * - Teamrollen hebben het recht alleen voor een team waarin ze een lopende rol hebben.
 * - De clubbeheerder heeft alle rechten voor alle teams.
 * - De technisch coördinator mag alles inzien binnen zijn bereik, en niets wijzigen.
 * - Elke teamrol ziet alles van het eigen team (inzien).
 */
import type { Teamrol } from "./keuzelijsten.js";

type Teamregel = {
  rollen: readonly Teamrol[];
  /** Functie uit de functiecatalogus (D8) die in de versie van de club moet zitten. */
  functie?: string;
  /** Alleen inzien: dan mag ook de technisch coördinator binnen bereik. */
  inzien?: true;
};

const ALLE: readonly Teamrol[] = ["coach", "trainer", "assistent", "teammanager"];

export const TEAMRECHTEN = {
  /** De spelers van het team, met rugnummer en beschikbaarheid (C01, C13). */
  "team.spelers": { rollen: ALLE, inzien: true },
  "wedstrijd.inzien": { rollen: ALLE, inzien: true },
  /** Wedstrijdprogramma: aanmaken, wijzigen, afgelasten, verwijderen (TAB-WVB-01). */
  "wedstrijd.beheren": { rollen: ["coach", "teammanager"] },
  /** Selectie en opstelling (TAB-WVB-02, 03). */
  "wedstrijd.selectie": { rollen: ["coach"] },
  /** Live registreren en corrigeren (TEL-LIVE, TAB-ANA-03). */
  "wedstrijd.registreren": { rollen: ["coach", "assistent", "teammanager"], functie: "live.registratie" },
  /** Wedstrijdverslag (TAB-ANA-02). */
  "wedstrijd.verslag": { rollen: ALLE, functie: "wedstrijd.verslag", inzien: true },
  /** Speeltijd en statistieken over het seizoen (TAB-WVB-05, TAB-ONT-01). */
  "seizoen.speeltijd": { rollen: ALLE, functie: "seizoen.speeltijd", inzien: true },
  /** Teamdashboard met resultaten en opkomst (TAB-ANA-01); zelfde functie als het verslag. */
  "team.dashboard": { rollen: ALLE, functie: "wedstrijd.verslag", inzien: true },
  /** Trainingen zien (ook de reeks uit de vaste trainingen, in elke versie). */
  "training.inzien": { rollen: ALLE, inzien: true },
  /** Trainingen plannen en wijzigen, onderdelen samenstellen (TAB-TRN-01, 03). */
  "training.beheren": { rollen: ["coach", "trainer"], functie: "trainingen" },
  /** Eén training afgelasten of terugzetten; ook zonder trainingsplanning in de versie. */
  "training.afgelasten": { rollen: ["coach", "trainer"] },
  /** De oefeningenbibliotheek van de club: met deze rol in een team van de club, of als clubbeheerder. */
  "oefening.beheren": { rollen: ["coach", "trainer"], functie: "trainingen" },
  /** Aanwezigheid bij trainingen en wedstrijden (TAB-TRN-02, TEL-OVR-01). */
  "aanwezigheid.registreren": { rollen: ALLE, functie: "seizoen.speeltijd" },
} as const satisfies Record<string, Teamregel>;

export type Teamactie = keyof typeof TEAMRECHTEN;
export const TEAMACTIES = Object.keys(TEAMRECHTEN) as Teamactie[];

export function teamregel(actie: Teamactie): Teamregel {
  return TEAMRECHTEN[actie];
}

/** Mag een staflid met deze rollen in het team de actie doen? (Zonder functiecontrole.) */
export function teamrolMag(actie: Teamactie, rollen: readonly Teamrol[]): boolean {
  const regel = teamregel(actie);
  return rollen.some((r) => regel.rollen.includes(r));
}
