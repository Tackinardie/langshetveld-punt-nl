/**
 * Rekenregels voor Teams (S11, S12, S13, S25), los van de schermen zodat ze te testen zijn. Wat de API al
 * berekent (signalen, groepen, de vlag "past") wordt hier alleen gefilterd en opgemaakt.
 */
import type { kandidaat, selectiespeler, teamOverzicht, Teamcategorie, Teamsignaal, training } from "@langshetveld/shared";
import type { z } from "zod";
import { speeltijdTekst, spelvormTekst, VELDAFMETING_LABEL } from "../club/teksten";

export type TeamRij = z.infer<typeof teamOverzicht>;
export type Selectiespeler = z.infer<typeof selectiespeler>;
export type Kandidaat = z.infer<typeof kandidaat>;
export type Training = z.infer<typeof training>;

export const CATEGORIE_LABEL: Record<Teamcategorie, string> = {
  JO: "JO (jongens en gemengd)",
  MO: "MO (meisjes)",
  heren: "Heren",
  vrouwen: "Vrouwen",
  G: "G-voetbal",
  veteranen: "Veteranen",
};

export const SIGNAAL_LABEL: Record<Teamsignaal, string> = {
  geen_coach: "Geen coach",
  geen_spelers: "Geen spelers",
  te_weinig_spelers: "Te weinig spelers",
};

export const DAG_KORT = ["", "ma", "di", "wo", "do", "vr", "za", "zo"] as const;
export const DAG_LANG = ["", "Maandag", "Dinsdag", "Woensdag", "Donderdag", "Vrijdag", "Zaterdag", "Zondag"] as const;
/** Dag 1–7 als woord: "Maandag". */
export const dagnaam = (dag: number): string => DAG_LANG[dag] ?? "";

/** "Daan van der Berg" uit voornaam, tussenvoegsel en achternaam; een geanonimiseerde speler zonder naam heet "Onbekend". */
export function volledigeNaam(p: { voornaam: string | null; tussenvoegsel?: string | null; achternaam: string | null }): string {
  return [p.voornaam, p.tussenvoegsel, p.achternaam].filter(Boolean).join(" ") || "Onbekend";
}

// --- S11 ---------------------------------------------------------------------------------------------

/** "12 + 1": vaste spelers plus invallers. */
export const spelersTekst = (t: Pick<TeamRij, "aantalVast" | "aantalInvallers">) => `${t.aantalVast} + ${t.aantalInvallers}`;

/** "di, do" uit de trainingsdagen; zonder trainingen een streepje. */
export function dagenTekst(dagen: number[]): string {
  const uniek = [...new Set(dagen)].sort((a, b) => a - b);
  return uniek.length ? uniek.map((d) => DAG_KORT[d]).join(", ") : "—";
}

export type Teamfilter = { zoek: string; categorie: string | null; signaal: Teamsignaal | null };

/** Zoeken op teamnaam (hoofdletters en spaties tellen niet), filteren op groep en signaal. */
export function filterTeams(teams: TeamRij[], f: Teamfilter): TeamRij[] {
  const zoek = f.zoek.toLowerCase().replace(/\s+/g, "");
  return teams.filter(
    (t) =>
      (!zoek || t.naam.toLowerCase().replace(/\s+/g, "").includes(zoek)) &&
      (!f.categorie || t.groep === f.categorie) &&
      (!f.signaal || t.signalen.includes(f.signaal)),
  );
}

/** De groepen in de volgorde van de API (die al per groep en numeriek sorteert), met het aantal spelers. */
export function teamgroepen(teams: TeamRij[]): { naam: string; teams: TeamRij[]; spelers: number }[] {
  const uit: { naam: string; teams: TeamRij[]; spelers: number }[] = [];
  for (const t of teams) {
    let g = uit.find((x) => x.naam === t.groep);
    if (!g) uit.push((g = { naam: t.groep, teams: [], spelers: 0 }));
    g.teams.push(t);
    g.spelers += t.aantalVast + t.aantalInvallers;
  }
  return uit;
}

// --- S12 ---------------------------------------------------------------------------------------------

/** De kop onder de teamnaam: "JO · O11 · 8-tegen-8 · 2 × 30 min · Halve veld 64 × 42 m · Niveau 3e klasse". */
export function kopregel(t: TeamRij): string[] {
  const categorie = t.categorie === "JO" || t.categorie === "MO" ? [t.categorie, `O${t.leeftijdsklasse}`] : [];
  return [
    ...categorie,
    spelvormTekst(t.spelvorm),
    speeltijdTekst(t),
    VELDAFMETING_LABEL[t.veldafmeting],
    ...(t.niveau ? [`Niveau ${t.niveau}`] : []),
  ];
}

/** Selectie op rugnummer; spelers zonder rugnummer achteraan, op naam. */
export function opRugnummer(lijst: Selectiespeler[]): Selectiespeler[] {
  return [...lijst].sort(
    (a, b) => (a.rugnummer ?? 1000) - (b.rugnummer ?? 1000) || volledigeNaam(a).localeCompare(volledigeNaam(b), "nl"),
  );
}

/** Een rugnummer dat al bij een andere speler in het team hoort (rugnummers zijn uniek binnen een team). */
export function rugnummerBezet(nummer: number, selectie: Selectiespeler[], behalve?: string): Selectiespeler | undefined {
  return selectie.find((s) => s.rugnummer === nummer && s.spelerId !== behalve);
}

/** "Te weinig spelers voor 8-tegen-8 (6 van 8)", of niets als er genoeg vaste spelers zijn. */
export function tekortTekst(t: Pick<TeamRij, "spelvorm" | "aantalVast" | "signalen">): string | null {
  if (!t.signalen.includes("te_weinig_spelers")) return null;
  return `Te weinig spelers voor ${spelvormTekst(t.spelvorm)} (${t.aantalVast} van ${t.spelvorm})`;
}

/** Een conflict bij een vaste training: "Op woensdag 17:30–18:45 traint MO11-1 ook op Veld 2A." */
export function conflictTekst(t: Pick<Training, "dag" | "begintijd" | "eindtijd" | "conflicten">, veldnaam: string): string | null {
  if (t.conflicten.length === 0) return null;
  const teams = t.conflicten.map((c) => c.naam);
  const wie = teams.length === 1 ? teams[0] : `${teams.slice(0, -1).join(", ")} en ${teams.at(-1)}`;
  return `Op ${dagnaam(t.dag).toLowerCase()} ${t.begintijd.slice(0, 5)}–${t.eindtijd.slice(0, 5)} traint ${wie} ook op ${veldnaam}. Je kunt dit zo laten.`;
}

// --- S25 en S13 stap 03 ------------------------------------------------------------------------------

const GROEP_VOLGORDE = { zonder_team: 0, invaller_elders: 1, vast_elders: 2 } as const;

/**
 * De lijst van S25: zoeken op naam, standaard alleen wie past bij het team (filter uit te zetten);
 * eerst zonder team, dan invallers elders, dan vaste spelers elders, en binnen een groep op naam.
 */
export function kandidatenlijst(items: Kandidaat[], f: { zoek: string; alleenPassend: boolean }): Kandidaat[] {
  const zoek = f.zoek.trim().toLowerCase();
  return items
    .filter((k) => (!f.alleenPassend || k.past) && (!zoek || volledigeNaam(k).toLowerCase().includes(zoek)))
    .sort((a, b) => GROEP_VOLGORDE[a.groep] - GROEP_VOLGORDE[b.groep] || volledigeNaam(a).localeCompare(volledigeNaam(b), "nl"));
}

/** "Geen team", "JO12-1 · vast" of "JO10-1 · invaller". */
export function huidigTekst(k: Pick<Kandidaat, "groep" | "huidigTeam">): string {
  if (k.groep === "zonder_team" || !k.huidigTeam) return "Geen team";
  return `${k.huidigTeam.naam} · ${k.groep === "vast_elders" ? "vast" : "invaller"}`;
}

export type Keuze = { spelerId: string; type: "vast" | "invaller"; rugnummer: number | null };

/** Wat er met een gekozen speler gebeurt, voor de regel onder de speler: verhuizen of erbij invallen. */
export function gevolgTekst(k: Pick<Kandidaat, "groep" | "huidigTeam">, type: Keuze["type"], teamnaam: string): string | null {
  if (!k.huidigTeam || k.groep === "zonder_team") return null;
  if (k.groep === "vast_elders" && type === "vast") return `Verhuist van ${k.huidigTeam.naam} naar ${teamnaam}`;
  if (k.groep === "vast_elders") return `Wordt invaller in ${teamnaam}; blijft vast in ${k.huidigTeam.naam}`;
  return null;
}

/** Rugnummers die dubbel zijn: tussen gekozen spelers onderling of met de huidige selectie. */
export function dubbeleRugnummers(keuzes: Keuze[], bezet: number[] = []): Set<string> {
  const dubbel = new Set<string>();
  for (const k of keuzes) {
    if (k.rugnummer === null) continue;
    const anderen = keuzes.filter((x) => x.spelerId !== k.spelerId && x.rugnummer === k.rugnummer);
    if (anderen.length > 0 || bezet.includes(k.rugnummer)) dubbel.add(k.spelerId);
  }
  return dubbel;
}

/** Spelers die verhuizen: vast gekozen terwijl ze vast in een ander team spelen. */
export function verhuizers(keuzes: Keuze[], kandidaten: Kandidaat[]): Kandidaat[] {
  return keuzes
    .filter((k) => k.type === "vast")
    .map((k) => kandidaten.find((x) => x.spelerId === k.spelerId))
    .filter((k): k is Kandidaat => !!k && k.groep === "vast_elders");
}

/** "Geboren in 2016" bij een leeftijdsklasse in een seizoen (O11 in 2026-2027). */
export function geborenIn(leeftijdsklasse: number, seizoenNaam: string): number {
  return Number(seizoenNaam.slice(5, 9)) - leeftijdsklasse;
}

/** De tekst van het standaardfilter (S25): "Geboren 2016 · meisjes", of niets bij G (daar past iedereen). */
export function pastTekst(team: { categorie: Teamcategorie; leeftijdsklasse: number | null }, seizoenNaam: string): string | null {
  switch (team.categorie) {
    case "JO":
      return `Geboren ${geborenIn(team.leeftijdsklasse ?? 0, seizoenNaam)} · jongens en meisjes`;
    case "MO":
      return `Geboren ${geborenIn(team.leeftijdsklasse ?? 0, seizoenNaam)} · meisjes`;
    case "heren":
      return "Volwassen · mannen";
    case "vrouwen":
      return "Volwassen · vrouwen";
    case "veteranen":
      return "Volwassen";
    case "G":
      return null;
  }
}

/** "Veld 2A" uit veld "Veld 2" en deelveld A; zonder veld "Geen veld". */
export function veldTekst(veldnaam: string | null, deelveld: string | null): string {
  if (!veldnaam) return "Geen veld";
  if (!deelveld) return veldnaam;
  return /\d\s*$/.test(veldnaam) ? veldnaam.replace(/(\d+)\s*$/, `$1${deelveld}`) : `${veldnaam} ${deelveld}`;
}
