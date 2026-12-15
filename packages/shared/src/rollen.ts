import type { Clubrol, Diploma, Teamrol } from "./keuzelijsten.js";

/** Namen van rollen zoals ze in schermen en e-mails staan (4.8, S05, E01, E02). */
export const CLUBROL_LABEL: Record<Exclude<Clubrol, "geen">, string> = {
  clubbeheerder: "Clubbeheerder",
  technisch_coordinator: "Technisch coördinator",
};

export const TEAMROL_LABEL: Record<Teamrol, string> = {
  coach: "Coach",
  trainer: "Trainer",
  assistent: "Assistent",
  teammanager: "Teammanager",
};

/** S05: de werkplek bij een rol. Een clubrol werkt in Beheer, een teamrol in de coach-app. */
export type Werkplek = "beheer" | "coach_app";

export const DIPLOMA_LABEL: Record<Diploma, string> = {
  pupillentrainer: "Pupillentrainer",
  juniorentrainer: "Juniorentrainer",
  uefa_c: "UEFA C",
  uefa_b: "UEFA B",
  uefa_a: "UEFA A",
  uefa_pro: "UEFA Pro",
  keeperstrainer: "Keeperstrainer",
};
