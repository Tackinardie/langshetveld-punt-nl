/**
 * Rekenregels van Staf (S18–S20, S29) zonder React: namen, labels, zoeken, filteren en sorteren van het
 * stafoverzicht, tijden als "2 dagen" en de invoertabel van Staf voor een team.
 */
import {
  CLUBROL_LABEL,
  TEAMROL,
  TEAMROL_LABEL,
  type stafAntwoord,
  type StafRij,
  type StaflidDetail,
  type Teamrol,
  type uitnodigingenAntwoord,
} from "@langshetveld/shared";
import type { z } from "zod";

export type { StafRij, StaflidDetail };
export type StafAntwoord = z.infer<typeof stafAntwoord>;
export type UitnodigingenAntwoord = z.infer<typeof uitnodigingenAntwoord>;
export type UitnodigingRij = UitnodigingenAntwoord["items"][number];

type Naam = { voornaam: string | null; achternaam: string | null };

export function stafnaam(s: Naam): string {
  return [s.voornaam, s.achternaam].filter(Boolean).join(" ") || "Voormalig staflid";
}

export function stafinitialen(s: Naam): string {
  if (!s.voornaam && !s.achternaam) return "?";
  return `${s.voornaam?.charAt(0) ?? ""}${s.achternaam?.charAt(0) ?? ""}`.toUpperCase();
}

type Clubrol = StafRij["clubrol"];

/** "Technisch coördinator · Onderbouw", "Clubbeheerder" of null. */
export function clubrolTekst(c: Clubrol): string | null {
  if (c.clubrol === "geen") return null;
  if (c.clubrol !== "technisch_coordinator") return CLUBROL_LABEL[c.clubrol];
  const bereik = c.heleClub ? "Hele club" : c.lichtingen.map((l) => l.naam).join(", ");
  return `${CLUBROL_LABEL.technisch_coordinator}${bereik ? ` · ${bereik}` : ""}`;
}

/** Korte vorm in de smalle lijst: "TC Onderbouw", "Clubbeheerder". */
export function clubrolKort(c: Clubrol): string | null {
  if (c.clubrol === "geen") return null;
  if (c.clubrol === "clubbeheerder") return "Clubbeheerder";
  return `TC ${c.heleClub ? "hele club" : c.lichtingen.map((l) => l.naam).join(", ")}`.trim();
}

/** De regel onder de naam in de smalle lijst: "Coach MO11-1 · TC Onderbouw". */
export function stafMeta(s: Pick<StafRij, "rollen" | "clubrol" | "geenRolInSeizoen">, seizoen: string): string {
  const delen = [...s.rollen.map((r) => `${TEAMROL_LABEL[r.rol]} ${r.teamnaam}`), clubrolKort(s.clubrol)].filter(Boolean);
  if (delen.length) return delen.join(" · ");
  return s.geenRolInSeizoen ? `Geen rol in ${seizoen}` : "—";
}

/** "Nu", "Vandaag", "Gisteren", "3 dagen", "1 week", "3 mnd" (S18 Ingelogd). */
export function geledenTekst(tijd: string | null, nu = new Date()): string {
  if (!tijd) return "—";
  const t = new Date(tijd);
  const minuten = (nu.getTime() - t.getTime()) / 60000;
  if (minuten < 15) return "Nu";
  const dag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const dagen = Math.round((dag(nu) - dag(t)) / 86400000);
  if (dagen <= 0) return "Vandaag";
  if (dagen === 1) return "Gisteren";
  if (dagen < 7) return `${dagen} dagen`;
  if (dagen < 30) return Math.floor(dagen / 7) === 1 ? "1 week" : `${Math.floor(dagen / 7)} weken`;
  if (dagen < 365) return `${Math.floor(dagen / 30)} mnd`;
  return Math.floor(dagen / 365) === 1 ? "1 jaar" : `${Math.floor(dagen / 365)} jaar`;
}

/** "25 nov" */
export function korteDatum(tijd: string): string {
  return new Date(tijd).toLocaleDateString("nl-NL", { day: "numeric", month: "short" }).replace(".", "");
}

export const stafTekst = (n: number) => (n === 1 ? "1 staflid" : `${n} stafleden`);

// --- Zoeken en filteren (S18) ----------------------------------------------------------------------

export type Stafilters = {
  zoek: string;
  rol: Teamrol | null;
  team: string | null;
  lichting: string | null;
  clubrol: "clubbeheerder" | "technisch_coordinator" | "geen" | null;
  geenRol: boolean;
};

export const GEEN_STAFILTERS: Stafilters = { zoek: "", rol: null, team: null, lichting: null, clubrol: null, geenRol: false };

export const heeftStafilters = (f: Stafilters) =>
  f.zoek.trim().length >= 2 || f.rol !== null || f.team !== null || f.lichting !== null || f.clubrol !== null || f.geenRol;

const normaal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Zoeken vanaf 2 tekens op naam (in elke volgorde) of e-mailadres. */
export function staftreffer(s: Pick<StafRij, "voornaam" | "achternaam" | "email">, zoek: string): boolean {
  const z = normaal(zoek);
  if (z.length < 2) return true;
  if (normaal(s.email).includes(z.replace(/ /g, ""))) return true;
  const naam = normaal(`${s.voornaam} ${s.achternaam}`);
  return z.split(" ").every((deel) => naam.includes(deel));
}

/**
 * Filteren. Lichting: een rol bij een team in die lichting (teamsPerLichting) of technisch coördinator met
 * die lichting (of de hele club) als bereik.
 */
export function filterStaf(items: StafRij[], f: Stafilters, teamsPerLichting: Map<string, Set<string>> = new Map()): StafRij[] {
  return items.filter((s) => {
    if (!staftreffer(s, f.zoek)) return false;
    if (f.rol && !s.rollen.some((r) => r.rol === f.rol)) return false;
    if (f.team && !s.rollen.some((r) => r.teamId === f.team)) return false;
    if (f.clubrol && s.clubrol.clubrol !== f.clubrol) return false;
    if (f.geenRol && !s.geenRolInSeizoen) return false;
    if (f.lichting) {
      const teams = teamsPerLichting.get(f.lichting) ?? new Set<string>();
      const tc = s.clubrol.clubrol === "technisch_coordinator" && (s.clubrol.heleClub || s.clubrol.lichtingen.some((l) => l.id === f.lichting));
      if (!tc && !s.rollen.some((r) => teams.has(r.teamId))) return false;
    }
    return true;
  });
}

/** De teams in de filterknop Team: alleen teams waar staf een rol heeft, op naam. */
export function stafteams(items: StafRij[]): { id: string; naam: string }[] {
  const teams = new Map<string, string>();
  for (const s of items) for (const r of s.rollen) teams.set(r.teamId, r.teamnaam);
  return [...teams].map(([id, naam]) => ({ id, naam })).sort((a, b) => a.naam.localeCompare(b.naam, "nl", { numeric: true }));
}

export const STAF_SORTEERKOLOM = ["naam", "rollen", "clubrol", "ingelogd", "account"] as const;
export type StafSorteerkolom = (typeof STAF_SORTEERKOLOM)[number];
export type StafSortering = { kolom: StafSorteerkolom; oplopend: boolean };

function sorteerwaarde(s: StafRij, kolom: StafSorteerkolom): string | number {
  switch (kolom) {
    case "naam":
      return normaal(`${s.achternaam} ${s.voornaam}`);
    case "rollen":
      return s.rollen.length ? s.rollen.map((r) => r.teamnaam).sort().join(" ") : "\uffff";
    case "clubrol":
      return s.clubrol.clubrol === "clubbeheerder" ? 0 : s.clubrol.clubrol === "technisch_coordinator" ? 1 : 2;
    case "ingelogd":
      // Laatst ingelogd eerst bij oplopend; nooit ingelogd achteraan.
      return s.laatstIngelogdOp ? -new Date(s.laatstIngelogdOp).getTime() : Number.MAX_SAFE_INTEGER;
    case "account":
      return s.accountStatus === "actief" ? 0 : 1;
  }
}

export function sorteerStaf(items: StafRij[], { kolom, oplopend }: StafSortering): StafRij[] {
  const vergelijk = (a: string | number, b: string | number) =>
    typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "nl", { numeric: true });
  return [...items].sort((a, b) => {
    const v = vergelijk(sorteerwaarde(a, kolom), sorteerwaarde(b, kolom));
    return (oplopend ? v : -v) || vergelijk(sorteerwaarde(a, "naam"), sorteerwaarde(b, "naam"));
  });
}

// --- S20 Staf uitnodigen ---------------------------------------------------------------------------

export type Rolregel = { sleutel: number; teamId: string; rol: Teamrol | "" };

let volgende = 0;
export const legeRolregel = (): Rolregel => ({ sleutel: ++volgende, teamId: "", rol: "" });

/** Alleen volledige regels gaan mee; een half ingevulde regel geeft een melding. */
export function rolregelsNaarInvoer(regels: Rolregel[]): { teamId: string; rol: Teamrol }[] {
  return regels.filter((r) => r.teamId && r.rol).map((r) => ({ teamId: r.teamId, rol: r.rol as Teamrol }));
}

export function rolregelFout(r: Rolregel, alle: Rolregel[]): string | null {
  if (!r.teamId && !r.rol) return null;
  if (!r.teamId) return "Kies een team";
  if (!r.rol) return "Kies een rol";
  const eerder = alle.findIndex((x) => x.teamId === r.teamId && x.rol === r.rol);
  if (alle[eerder] && alle[eerder] !== r) return "Deze rol bij dit team staat er al";
  return null;
}

export const ROL_OPTIES = TEAMROL.map((r) => ({ waarde: r, label: TEAMROL_LABEL[r] }));

// --- S29 Staf voor een team ------------------------------------------------------------------------

export type Stafregel = {
  sleutel: number;
  /** Een gekozen bestaand staflid; anders een e-mailadres met naam. */
  staflidId: string | null;
  naam: string;
  email: string;
  voornaam: string;
  achternaam: string;
  rol: Teamrol | "";
};

let volgendeRegel = 0;
export const legeStafregel = (): Stafregel => ({
  sleutel: ++volgendeRegel,
  staflidId: null,
  naam: "",
  email: "",
  voornaam: "",
  achternaam: "",
  rol: "",
});

export const isLegeStafregel = (r: Stafregel) => !r.staflidId && !r.email.trim() && !r.voornaam.trim() && !r.achternaam.trim() && !r.rol;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** De fout in een rij, of null; een lege rij telt niet mee. */
export function stafregelFout(r: Stafregel, alle: Stafregel[]): string | null {
  if (isLegeStafregel(r)) return null;
  if (!r.staflidId) {
    if (!r.email.trim()) return "Kies een staflid of vul een e-mailadres in";
    if (!EMAIL.test(r.email.trim())) return "Vul een geldig e-mailadres in";
    if (!r.voornaam.trim() || !r.achternaam.trim()) return "Vul voornaam en achternaam in";
  }
  if (!r.rol) return "Kies een rol";
  const sleutel = (x: Stafregel) => `${x.staflidId ?? normaal(x.email)}|${x.rol}`;
  const eerste = alle.find((x) => !isLegeStafregel(x) && sleutel(x) === sleutel(r));
  if (eerste && eerste !== r) return "Deze persoon staat er al met deze rol";
  return null;
}

export function stafregelNaarInvoer(r: Stafregel) {
  if (r.staflidId) return { staflidId: r.staflidId, rol: r.rol as Teamrol };
  return { email: r.email.trim(), voornaam: r.voornaam.trim(), achternaam: r.achternaam.trim(), rol: r.rol as Teamrol };
}

/** Rol uit tekst: "Coach", "trainer", "TM" en dergelijke. */
export function rolUitTekst(tekst: string): Teamrol | "" {
  const t = normaal(tekst);
  if (!t) return "";
  if (t.startsWith("coach")) return "coach";
  if (t.startsWith("train")) return "trainer";
  if (t.startsWith("assist")) return "assistent";
  if (t === "tm" || t.startsWith("teamman") || t.startsWith("manager")) return "teammanager";
  return "";
}

/**
 * Plakken uit een spreadsheet: e-mailadres, voornaam, achternaam en rol per regel, vanaf de rij waarin
 * wordt geplakt. Een e-mailadres van een bekend staflid wordt meteen dat staflid.
 */
export function plakStaf(
  regels: Stafregel[],
  start: number,
  tekst: string,
  bekend: { id: string; email: string; naam: string }[],
  max: number,
): Stafregel[] {
  const rijen = tekst.replace(/\r/g, "").replace(/\n+$/, "").split("\n").map((r) => r.split("\t"));
  const uit = regels.map((r) => ({ ...r }));
  rijen.forEach((cellen, i) => {
    const n = start + i;
    if (n >= max) return;
    while (uit.length <= n) uit.push(legeStafregel());
    const [email = "", voornaam = "", achternaam = "", rol = ""] = cellen.map((c) => c.trim());
    const staflid = bekend.find((b) => normaal(b.email) === normaal(email));
    uit[n] = {
      ...uit[n]!,
      staflidId: staflid?.id ?? null,
      naam: staflid?.naam ?? "",
      email,
      voornaam: staflid ? "" : voornaam,
      achternaam: staflid ? "" : achternaam,
      rol: rolUitTekst(rol),
    };
  });
  return uit;
}

/** "2 stafleden krijgen een rol · 2 nieuwe uitnodigingen · 1 rol wordt ingetrokken" */
export function samenvattingTekst(s: { rollen: number; uitnodigingen: number; ingetrokken: number }): string[] {
  const delen: string[] = [];
  if (s.rollen) delen.push(s.rollen === 1 ? "1 staflid krijgt een rol" : `${s.rollen} stafleden krijgen een rol`);
  if (s.uitnodigingen) delen.push(s.uitnodigingen === 1 ? "1 nieuwe uitnodiging" : `${s.uitnodigingen} nieuwe uitnodigingen`);
  if (s.ingetrokken) delen.push(s.ingetrokken === 1 ? "1 rol wordt ingetrokken" : `${s.ingetrokken} rollen worden ingetrokken`);
  return delen;
}
