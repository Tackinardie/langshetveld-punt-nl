/**
 * Rekenregels voor Seizoenen (S09) en de wizard Nieuw seizoen (S10), los van de schermen zodat ze te testen zijn.
 * De voorstellen zelf (welke teams doorschuiven, welke spelers meegaan) berekent de API; hier alleen wat de
 * schermen daaruit afleiden.
 */
import { spelvormcategorienaam, type ConceptAntwoord, type SeizoenOverzicht, type Teamkeuze, type Teamrol } from "@langshetveld/shared";
import { speeltijdTekst, spelvormTekst, VELDAFMETING_LABEL, wisselTekst } from "../club/teksten";

type Team = ConceptAntwoord["teams"][number];
type Speler = ConceptAntwoord["spelers"]["nogInTeDelen"][number];

// --- S09 ---------------------------------------------------------------------------------------------

/** De seizoenen op de tijdlijn: hoogstens de drie nieuwste, oud naar nieuw. Bij één seizoen geen tijdlijn. */
export function tijdlijnSeizoenen(seizoenen: SeizoenOverzicht[]): SeizoenOverzicht[] {
  const lijst = [...seizoenen].sort((a, b) => a.startdatum.localeCompare(b.startdatum)).slice(-3);
  return lijst.length > 1 ? lijst : [];
}

const dag = (d: string) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));

/**
 * Plek van "Vandaag" op de tijdlijn, in procenten van de breedte. Elk seizoen heeft een even breed deel;
 * binnen een seizoen naar rato van de dagen. Buiten de getoonde seizoenen: geen markering.
 */
export function vandaagPositie(lijst: SeizoenOverzicht[], vandaag: string): number | null {
  const n = lijst.length;
  for (let i = 0; i < n; i++) {
    const s = lijst[i]!;
    if (vandaag < s.startdatum || vandaag > s.einddatum) continue;
    const deel = (dag(vandaag) - dag(s.startdatum)) / Math.max(1, dag(s.einddatum) - dag(s.startdatum));
    return Math.round(((i + deel) / n) * 1000) / 10;
  }
  return null;
}

/** "1 actief · 1 in voorbereiding · 1 afgesloten" in de paginakop. */
export function statusTelling(seizoenen: SeizoenOverzicht[]): string {
  const tel = (s: SeizoenOverzicht["status"]) => seizoenen.filter((x) => x.status === s).length;
  return (
    [
      [tel("actief"), "actief"],
      [tel("in_voorbereiding"), "in voorbereiding"],
      [tel("afgesloten"), "afgesloten"],
    ] as const
  )
    .filter(([n]) => n > 0)
    .map(([n, t]) => `${n} ${t}`)
    .join(" · ");
}

/** "Start over 17 dagen", "Start morgen" of "Startdatum bereikt". */
export function startTekst(dagen: number): string {
  if (dagen <= 0) return "Startdatum bereikt";
  if (dagen === 1) return "Start morgen";
  return `Start over ${dagen} dagen`;
}

const MAANDEN = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
/** "1 jul 2027" uit "2027-07-01". */
export function korteDatum(d: string): string {
  return `${Number(d.slice(8, 10))} ${MAANDEN[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
}
const MAANDEN_LANG = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];
/** "1 juli 2027" uit "2027-07-01". */
export function langeDatum(d: string): string {
  return `${Number(d.slice(8, 10))} ${MAANDEN_LANG[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}`;
}

// --- S10 stap 01: spelvormen -------------------------------------------------------------------------

type Verschil = NonNullable<ConceptAntwoord["knvb"]>["verschillen"][number];

/** Per categorie de onderdelen die verschillen tussen de eigen spelvormen en de nieuwere KNVB-standaard. */
export function spelvormVerschillen(verschillen: Verschil[]): { categorie: string; onderdeel: string; huidig: string; nieuw: string }[] {
  const onderdelen = [
    ["Spelvorm", (w: Verschil["nieuw"]) => spelvormTekst(w.spelvorm)],
    ["Speeltijd", (w: Verschil["nieuw"]) => speeltijdTekst(w)],
    ["Veldafmeting", (w: Verschil["nieuw"]) => VELDAFMETING_LABEL[w.veldafmeting]],
    ["Wisselregel", (w: Verschil["nieuw"]) => wisselTekst(w)],
    ["Time-out", (w: Verschil["nieuw"]) => (w.timeOut ? "Ja" : "Nee")],
  ] as const;
  return verschillen.flatMap((v) =>
    onderdelen
      .map(([onderdeel, tekst]) => ({
        categorie: spelvormcategorienaam(v.categorie),
        onderdeel,
        huidig: v.huidig ? tekst(v.huidig) : "Geen",
        nieuw: tekst(v.nieuw),
      }))
      .filter((r) => r.huidig !== r.nieuw),
  );
}

// --- S10 stap 02: teams -----------------------------------------------------------------------------

export type Teamgroep = { naam: string; teams: Team[] };

/** Groepen in de tabel van stap 02: JO, MO, Senioren (heren, vrouwen, G, veteranen) en Nieuw. */
export function teamgroepen(teams: Team[]): Teamgroep[] {
  const groep = (t: Team) => (t.keuze === "nieuw" ? "Nieuw" : t.categorie === "JO" || t.categorie === "MO" ? t.categorie : "Senioren");
  const volgorde = ["JO", "MO", "Senioren", "Nieuw"];
  return volgorde
    .map((naam) => ({ naam, teams: teams.filter((t) => groep(t) === naam) }))
    .filter((g) => g.teams.length > 0);
}

/** Doorschuiven kan alleen bij JO en MO onder O19 (S10: een O19-team kan niet worden doorgeschoven). */
export function kanDoorschuiven(t: Team): boolean {
  if (t.categorie !== "JO" && t.categorie !== "MO") return false;
  // Bij doorschuiven is de leeftijdsklasse al verhoogd; terugrekenen naar die van het huidige team.
  const huidig = t.keuze === "doorschuiven" ? (t.leeftijdsklasse ?? 0) - 1 : (t.leeftijdsklasse ?? 0);
  return huidig < 19;
}

/** De naam zonder volgnummer ("JO12-"), voor het invoervak bij een naamconflict; leeg als de naam niet op een getal eindigt. */
export function naamZonderVolgnummer(t: Team): string | null {
  const m = /^(.*?)(\d+)$/.exec(t.naam);
  return m && Number(m[2]) === t.volgnummer ? m[1]! : null;
}

/** Het eerste vrije volgnummer voor een team met dezelfde categorie en leeftijdsklasse. */
export function vrijVolgnummer(t: Team, teams: Team[]): number {
  const bezet = new Set(
    teams
      .filter(
        (x) =>
          x.sleutel !== t.sleutel &&
          x.keuze !== "niet_meenemen" &&
          x.categorie === t.categorie &&
          x.leeftijdsklasse === t.leeftijdsklasse &&
          x.veteranencategorieId === t.veteranencategorieId,
      )
      .map((x) => x.volgnummer),
  );
  let n = 1;
  while (bezet.has(n)) n++;
  return n;
}

/** Spelers van dit team die te oud zijn voor de nieuwe leeftijdsklasse (kolom Let op). */
export function teOud(t: Team, nogInTeDelen: Speler[]): number {
  return t.huidigeNaam ? nogInTeDelen.filter((s) => s.reden === "te_oud" && s.vanTeam === t.huidigeNaam).length : 0;
}

/** Alle teamkeuzes voor PATCH (het concept vervangt de lijst), met één gewijzigde keuze of volgnummer. */
export function teamkeuzes(
  teams: Team[],
  wijziging?: { sleutel: string; keuze?: Teamkeuze; volgnummer?: number },
): { teamId: string; keuze: Teamkeuze; volgnummer: number }[] {
  return teams
    .filter((t) => t.bronTeamId && t.keuze !== "nieuw")
    .map((t) => {
      const w = wijziging?.sleutel === t.sleutel ? wijziging : undefined;
      const keuze = w?.keuze ?? (t.keuze as Teamkeuze);
      // Van keuze wisselen: het volgnummer uit de huidige naam blijft, behalve als de gebruiker het zelf aanpast.
      return { teamId: t.bronTeamId!, keuze, volgnummer: w?.volgnummer ?? t.volgnummer };
    });
}

/** De nieuwe teams voor PATCH. */
export function nieuweTeams(teams: Team[]) {
  return teams
    .filter((t) => t.keuze === "nieuw")
    .map((t) => ({ sleutel: t.sleutel, categorie: t.categorie, leeftijdsklasse: t.leeftijdsklasse, veteranencategorieId: t.veteranencategorieId, volgnummer: t.volgnummer }));
}

/** "11 doorschuiven · 7 behouden · 1 nieuw". */
export function keuzeTelling(teams: Team[]): string {
  const tel = (k: Team["keuze"]) => teams.filter((t) => t.keuze === k).length;
  return [
    [tel("doorschuiven"), "doorschuiven"],
    [tel("behouden"), "behouden"],
    [tel("niet_meenemen"), "niet meenemen"],
    [tel("nieuw"), "nieuw"],
  ]
    .filter(([n]) => Number(n) > 0)
    .map(([n, t]) => `${n} ${t}`)
    .join(" · ");
}

// --- S10 stap 03: spelers ---------------------------------------------------------------------------

export type InTeDelen = Speler & { team: string | null };

/**
 * De lijst "Nog in te delen": wie nog geen plek heeft, plus wie in stap 03 al is ingedeeld (zodat die
 * zichtbaar blijft). Ingedeeld is: in een nieuw team dat niet de opvolger van het eigen team is.
 */
export function inTeDelen(c: ConceptAntwoord): InTeDelen[] {
  const opvolgerVan = new Map(c.teams.filter((t) => t.huidigeNaam && t.keuze !== "niet_meenemen").map((t) => [t.huidigeNaam!, t.sleutel]));
  const meegaand = new Set(c.teams.filter((t) => t.keuze !== "niet_meenemen").map((t) => t.huidigeNaam));
  const ingedeeld: InTeDelen[] = [];
  for (const p of c.spelers.perTeam) {
    for (const s of p.spelers) {
      if (s.vanTeam && opvolgerVan.get(s.vanTeam) === p.team) continue;
      const reden: Speler["reden"] = !s.vanTeam ? "zonder_team" : meegaand.has(s.vanTeam) ? "te_oud" : "team_niet_mee";
      ingedeeld.push({ ...s, reden, team: p.team });
    }
  }
  return [...c.spelers.nogInTeDelen.map((s) => ({ ...s, team: null })), ...ingedeeld];
}

/** De plaatsingen voor PATCH: de handmatige indeling uit de lijst, met één wijziging. */
export function plaatsingen(lijst: InTeDelen[], wijziging?: { spelerId: string; team: string | null }) {
  return lijst
    .map((s) => ({ spelerId: s.spelerId, team: wijziging?.spelerId === s.spelerId ? wijziging.team : s.team }))
    .filter((p, i) => p.team !== null || lijst[i]!.reden === "niet_ingedeeld" || wijziging?.spelerId === p.spelerId);
}

/** Per nieuw team: hoeveel spelers meegaan en hoeveel in stap 03 zijn toegevoegd ("15 mee · +1"). */
export function teamtelling(c: ConceptAntwoord): Map<string, { mee: number; erbij: number }> {
  const uit = new Map<string, { mee: number; erbij: number }>();
  const naam = new Map(c.teams.map((t) => [t.sleutel, t.huidigeNaam]));
  for (const p of c.spelers.perTeam) {
    const erbij = p.spelers.filter((s) => !s.vanTeam || s.vanTeam !== naam.get(p.team)).length;
    uit.set(p.team, { mee: p.spelers.length - erbij, erbij });
  }
  return uit;
}

// --- S10 stap 04: staf ------------------------------------------------------------------------------

export type Stafrol = { team: string; staflidId: string; rol: Teamrol };

/** Alle rollen die in het nieuwe seizoen blijven of erbij komen: de lijst voor PATCH. */
export function gekozenStaf(c: ConceptAntwoord): Stafrol[] {
  return c.staf.flatMap((t) => t.rollen.filter((r) => r.blijft).map((r) => ({ team: t.team, staflidId: r.staflidId, rol: r.rol })));
}

export const zelfdeRol = (a: Stafrol, b: Stafrol) => a.team === b.team && a.staflidId === b.staflidId && a.rol === b.rol;

/** Blijft aan of uit voor één rol. */
export function wisselStaf(lijst: Stafrol[], rol: Stafrol, blijft: boolean): Stafrol[] {
  const zonder = lijst.filter((r) => !zelfdeRol(r, rol));
  return blijft ? [...zonder, rol] : zonder;
}

/** "Iedereen blijft": alle huidige rollen aan, de toegevoegde blijven staan. */
export function iedereenBlijft(c: ConceptAntwoord): Stafrol[] {
  const lijst = gekozenStaf(c);
  for (const t of c.staf) {
    for (const r of t.rollen) {
      const rol = { team: t.team, staflidId: r.staflidId, rol: r.rol };
      if (!lijst.some((x) => zelfdeRol(x, rol))) lijst.push(rol);
    }
  }
  return lijst;
}
