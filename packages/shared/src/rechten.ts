/**
 * Rechtenmatrix (fase 1, hoofdstuk 5) als gegevens, met besluit B2 (API).
 *
 * Per actie staat per clubrol het recht: ja, binnen bereik of nee. De API toetst elke route
 * op haar actie; de front-end gebruikt dezelfde matrix om menu's en knoppen te verbergen.
 * Binnen bereik betekent: de teams in het gekozen seizoen waarvan de categorie in een van de
 * lichtingen van de technisch coördinator valt, of de hele club (4.11).
 *
 * De kolommen coach, trainer en teammanager gelden in de coach-app (fase 2); in de beheermodule
 * werken alleen de clubbeheerder en de technisch coördinator (BEH-ID-12).
 */

export type Recht = "ja" | "bereik" | "nee";
export type Beheerrol = "clubbeheerder" | "technisch_coordinator";

type Regel = {
  clubbeheerder: Recht;
  technisch_coordinator: Recht;
  /** Functie uit de functiecatalogus (D8) die in de versie van de club moet zitten (API-08). */
  functie?: string;
  /** Regel in hoofdstuk 5 of het scherm waar het recht vandaan komt. */
  bron: string;
};

const cb = (bron: string, functie?: string): Regel => ({
  clubbeheerder: "ja",
  technisch_coordinator: "nee",
  bron,
  ...(functie ? { functie } : {}),
});
const beiden = (tc: Recht, bron: string, functie?: string): Regel => ({
  clubbeheerder: "ja",
  technisch_coordinator: tc,
  bron,
  ...(functie ? { functie } : {}),
});

export const RECHTEN = {
  // Club (S07, S30, S31)
  "club.inzien": cb("Clubgegevens, huisstijl en instellingen wijzigen"),
  "club.wijzigen": cb("Clubgegevens, huisstijl en instellingen wijzigen"),
  "club.logo": cb("Clubgegevens, huisstijl en instellingen wijzigen", "huisstijl.logo"),
  "club.kleuren": cb("Clubgegevens, huisstijl en instellingen wijzigen", "huisstijl.kleuren"),
  "abonnement.inzien": cb("Versie van de club (S07)"),
  // MCP-koppeling (S36): aan- en uitzetten, de clubsleutel en de instellingen
  "aikoppeling.beheren": cb("MCP-koppeling beheren", "koppeling.ai"),
  // Accommodaties en velden (S08)
  "accommodatie.inzien": cb("Accommodaties en velden beheren"),
  "accommodatie.beheren": cb("Accommodaties en velden beheren"),
  // Spelvormen en lichtingen (S26, S27)
  "spelvorm.inzien": beiden("ja", "Spelvormen en lichtingen"),
  "spelvorm.beheren": cb("Spelvormen en lichtingen"),
  "lichting.inzien": beiden("ja", "Spelvormen en lichtingen"),
  "lichting.beheren": cb("Spelvormen en lichtingen"),
  // Seizoenen (S09, S10); inzien is nodig voor de seizoenkiezer in de bovenbalk
  "seizoen.inzien": beiden("ja", "Seizoenkiezer (2.3)"),
  "seizoen.beheren": cb("Seizoenen voorbereiden en activeren"),
  // Teams (S11–S13, S25)
  "team.inzien": beiden("bereik", "Teams en selecties bekijken"),
  "team.beheren": cb("Teams aanmaken, wijzigen, archiveren"),
  // Spelers (S14–S17, S24)
  "speler.inzien": beiden("bereik", "Contactpersonen en noodcontacten inzien"),
  "speler.aanmaken": beiden("bereik", "Speler aanmaken"),
  "speler.wijzigen": beiden("bereik", "Spelergegevens wijzigen"),
  "speler.koppelen": beiden("bereik", "Spelers aan teams koppelen of verplaatsen"),
  "speler.beschikbaarheid": beiden("bereik", "Beschikbaarheid speler wijzigen"),
  "speler.exporteren": beiden("bereik", "Exporteren (S14)", "export"),
  "speler.importeren": cb("Spelers importeren (CSV of Excel)"),
  "speler.vertrekken": cb("Speler op vertrokken zetten"),
  // Staf (S18–S20, S29)
  "staf.inzien": beiden("bereik", "Staflijst bekijken"),
  "staf.beheren": cb("Staf uitnodigen en rollen toekennen"),
  "staf.exporteren": beiden("bereik", "Exporteren (S18)", "export"),
  // Analyse (S28)
  "analyse.inzien": beiden("bereik", "Analyse en ranglijsten", "analyse"),
  // Privacy en logboek (S22, S23, S32)
  "logboek.inzien": cb("Logboek inzien"),
  "privacy.beheren": cb("Privacyverzoeken en bewaartermijnen"),
  // Overzicht (S06)
  "overzicht.inzien": beiden("bereik", "Overzicht (3.1)"),
  // Eigen soorten gebeurtenis (BE-EVT-06, stap 4)
  "gebeurtenissoort.beheren": cb("Clubgegevens, huisstijl en instellingen wijzigen", "live.eigen-gebeurtenissen"),
} as const satisfies Record<string, Regel>;

export type Actie = keyof typeof RECHTEN;
export const ACTIES = Object.keys(RECHTEN) as Actie[];

/** Iedereen in de club met een clubrol heeft de beheermodule nodig; die functie moet in de versie zitten. */
export const FUNCTIE_BEHEER = "beheer";
/** Een technisch coördinator werkt alleen als de rol in de versie van de club zit. */
export const FUNCTIE_TECHNISCH_COORDINATOR = "rol.technisch-coordinator";

export function recht(actie: Actie, rol: Beheerrol): Recht {
  return RECHTEN[actie][rol];
}

export function functieVoor(actie: Actie): string | undefined {
  return (RECHTEN[actie] as Regel).functie;
}

/** Het recht van een rol op een actie, rekening houdend met de functies in de versie van de club. */
export function rechtMetVersie(actie: Actie, rol: Beheerrol, functies: ReadonlySet<string>): Recht | "niet_in_versie" {
  if (!functies.has(FUNCTIE_BEHEER)) return "niet_in_versie";
  if (rol === "technisch_coordinator" && !functies.has(FUNCTIE_TECHNISCH_COORDINATOR)) return "niet_in_versie";
  const r = recht(actie, rol);
  if (r === "nee") return r;
  const f = functieVoor(actie);
  return f && !functies.has(f) ? "niet_in_versie" : r;
}

/** Alle rechten van een rol, voor de front-end (API-08: vergrendelde onderdelen tonen of verbergen). */
export function rechtenVoor(rol: Beheerrol, functies: ReadonlySet<string>): Record<Actie, Recht | "niet_in_versie"> {
  return Object.fromEntries(ACTIES.map((a) => [a, rechtMetVersie(a, rol, functies)])) as Record<
    Actie,
    Recht | "niet_in_versie"
  >;
}
