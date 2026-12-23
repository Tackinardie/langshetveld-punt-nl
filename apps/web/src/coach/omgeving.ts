/** De coach-omgeving: account, club, het gekozen team en wat de gebruiker daar mag (besluit W2). */
import {
  contrast,
  STANDAARDKLEUREN,
  TEAMROL_LABEL,
  teamregel,
  teamrolMag,
  TEKST_DONKER,
  TEKST_LICHT,
  tekstOpKleur,
  type Clubcontext,
  type ClubcontextAntwoord,
  type IkAntwoord,
  type Teamactie,
  type Teamrol,
} from "@langshetveld/shared";
import { createContext, useContext, type CSSProperties } from "react";
import { clubkleuren } from "../componenten/club";

export type Coachteam = { id: string; naam: string; rollen: Teamrol[] };
export type Teamrecht = "ja" | "nee" | "niet_in_versie";

export type Coach = {
  ik: IkAntwoord;
  club: Clubcontext;
  context: ClubcontextAntwoord;
  teams: Coachteam[];
  team: Coachteam;
  mag: (actie: Teamactie) => Teamrecht;
};

export const CoachContext = createContext<Coach | null>(null);

export function useCoach(): Coach {
  const c = useContext(CoachContext);
  if (!c) throw new Error("useCoach buiten de coach-app");
  return c;
}

/** De teams met een lopende rol; wie in een team twee rollen heeft, ziet het team één keer. */
export function teamsVan(club: Pick<Clubcontext, "teamrollen">): Coachteam[] {
  const teams = new Map<string, Coachteam>();
  for (const t of club.teamrollen) {
    const team = teams.get(t.teamId) ?? { id: t.teamId, naam: t.team, rollen: [] };
    team.rollen.push(t.rol);
    teams.set(t.teamId, team);
  }
  return [...teams.values()];
}

export const rollabel = (rollen: Teamrol[]) => rollen.map((r) => TEAMROL_LABEL[r]).join(", ");

/** Dezelfde regels als de API (TEAMRECHTEN, teamToegang): teamrol of clubbeheerder, en de versie van de club. */
export function teamrecht(actie: Teamactie, rollen: Teamrol[], clubrol: Clubcontext["clubrol"], functies: string[]): Teamrecht {
  const regel = teamregel(actie);
  const magInzien = clubrol === "technisch_coordinator" && !!regel.inzien;
  if (!teamrolMag(actie, rollen) && clubrol !== "clubbeheerder" && !magInzien) return "nee";
  return regel.functie && !functies.includes(regel.functie) ? "niet_in_versie" : "ja";
}

const VLAK = "#161618";
/** Grote letters en vlakken moeten 3:1 halen (WCAG AA). */
const GROOT = 3;

/**
 * Clubkleuren in het donkere thema. Kleur 3 is de actiekleur: valt die weg tegen de donkere ondergrond,
 * dan geldt papier. Op een kopblok in kleur 2 staat het accent alleen in kleur 3 als dat leesbaar is.
 */
export function coachkleuren(club: Parameters<typeof clubkleuren>[0]): CSSProperties {
  const stijl = { ...clubkleuren(club) } as Record<string, string>;
  const kleur2 = stijl["--kleur-2"] ?? STANDAARDKLEUREN.kleur2;
  let kleur3 = stijl["--kleur-3"] ?? STANDAARDKLEUREN.kleur3;
  if (contrast(kleur3, VLAK) < GROOT) {
    kleur3 = TEKST_LICHT;
    stijl["--kleur-3"] = TEKST_LICHT;
    stijl["--op-kleur-3"] = TEKST_DONKER;
  }
  const accent = contrast(kleur3, kleur2) >= GROOT ? kleur3 : tekstOpKleur(kleur2).tekst;
  stijl["--accent-op-2"] = accent;
  stijl["--op-accent-op-2"] = tekstOpKleur(accent).tekst;
  return stijl as CSSProperties;
}
