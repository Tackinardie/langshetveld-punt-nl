/**
 * Leesbare wijzigingen voor het logboek (S22). Sommige regels bewaren een hele lijst met verwijzingen,
 * zoals de selectie van een wedstrijd. Bij het tonen worden dat regels die een mens kan lezen, met de
 * namen die op dat moment gelden: in het logboek zelf staan nooit namen van spelers (D6).
 */
import { deelveldnaam, plekken, type DEELVELD } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { Database } from "../db/verbinding.js";
import { spelernaam } from "./privacy.js";
import { lijstParam } from "./sqlhulp.js";
import type { Wijziging } from "./versie.js";

type Selectiespeler = { spelerId: string; basis: boolean; vak: number | null; rugnummer: number | null };
type Onderdeel = { oefeningId: string | null; titel: string | null; duur: number | null };
type VasteTraining = { dag: number; begintijd: string; eindtijd: string; veld_id: string | null; deelveld: (typeof DEELVELD)[number] | null };
type Periode = { soort: string; van: string; tot: string | null };
export type Namen = Record<"spelers" | "oefeningen" | "velden", Map<string, string>>;

const DAG = ["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"];

const lijst = <T>(w: unknown): T[] => (Array.isArray(w) ? (w as T[]) : w && typeof w === "object" ? [w as T] : []);
const hoofdletter = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const datum = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).replace(".", "");

function plekTekst(s: Selectiespeler | undefined, formatie: unknown): string {
  if (!s) return "Niet in de selectie";
  const plek = s.vak === null ? null : ((typeof formatie === "string" ? plekken(formatie).find((p) => p.vak === s.vak)?.naam : null) ?? `plek ${s.vak}`);
  return [s.basis ? "Basis" : "Wissel", plek?.toLowerCase(), s.rugnummer === null ? null : `nr. ${s.rugnummer}`].filter(Boolean).join(", ");
}

/** De selectie als aantallen, en daaronder alleen de spelers bij wie iets is veranderd. */
function selectieregels(w: Wijziging, alle: Wijziging[], namen: Namen): Wijziging[] {
  const oud = new Map(lijst<Selectiespeler>(w.oud).map((s) => [s.spelerId, s]));
  const nieuw = new Map(lijst<Selectiespeler>(w.nieuw).map((s) => [s.spelerId, s]));
  // De formatie staat er alleen bij als die ook is gewijzigd; anders blijft het bij het nummer van de plek.
  const formatie = alle.find((x) => x.veld === "formatie");
  const basis = (m: typeof oud) => [...m.values()].filter((s) => s.basis).length;
  const spelers = [...new Set([...oud.keys(), ...nieuw.keys()])]
    .map((id) => ({
      veld: namen.spelers.get(id) ?? "Verwijderde speler",
      oud: plekTekst(oud.get(id), formatie?.oud),
      nieuw: plekTekst(nieuw.get(id), formatie?.nieuw),
    }))
    .filter((x) => x.oud !== x.nieuw)
    .sort((a, b) => a.veld.localeCompare(b.veld, "nl"));
  const aantallen = [
    { veld: "inDeSelectie", oud: oud.size, nieuw: nieuw.size },
    { veld: "inDeBasis", oud: basis(oud), nieuw: basis(nieuw) },
  ].filter((x) => x.oud !== x.nieuw);
  return [...aantallen, ...spelers];
}

const onderdeelTekst = (o: Onderdeel, namen: Namen) =>
  `${o.titel ?? (o.oefeningId ? namen.oefeningen.get(o.oefeningId) : null) ?? "Verwijderde oefening"}${o.duur ? ` (${o.duur} min)` : ""}`;

function trainingTekst(t: VasteTraining, namen: Namen): string {
  const veld = t.veld_id ? (namen.velden.get(t.veld_id) ?? "verwijderd veld") : null;
  const waar = veld && t.deelveld ? deelveldnaam(veld, t.deelveld) : veld;
  return `${hoofdletter(DAG[t.dag - 1] ?? "")} ${t.begintijd}–${t.eindtijd}${waar ? ` op ${waar}` : ""}`;
}

const periodeTekst = (p: Periode) => `${hoofdletter(p.soort)} ${p.tot === p.van ? `op ${datum(p.van)}` : `vanaf ${datum(p.van)}${p.tot ? ` tot en met ${datum(p.tot)}` : ""}`}`;

/** De wijzigingen van één regel, leesbaar. Gewone velden blijven zoals ze zijn. */
export function leesbaar(objecttype: string, wijzigingen: Wijziging[], namen: Namen): Wijziging[] {
  return wijzigingen.flatMap((w) => {
    const beide = <T>(tekst: (x: T) => string): Wijziging[] => [{ veld: w.veld, oud: lijst<T>(w.oud).map(tekst), nieuw: lijst<T>(w.nieuw).map(tekst) }];
    if (objecttype === "wedstrijdselectie" && w.veld === "spelers") return selectieregels(w, wijzigingen, namen);
    if (objecttype === "trainingsonderdeel" && w.veld === "onderdelen") return beide<Onderdeel>((o) => onderdeelTekst(o, namen));
    if (objecttype === "vaste_training" && w.veld === "trainingen") return beide<VasteTraining>((t) => trainingTekst(t, namen));
    if (objecttype === "beschikbaarheid" && w.veld === "beschikbaarheid") return beide<Periode>(periodeTekst);
    if (w.veld === "veldId") {
      const veld = (id: unknown) => (typeof id === "string" ? (namen.velden.get(id) ?? "Verwijderd veld") : null);
      return [{ veld: "veld", oud: veld(w.oud), nieuw: veld(w.nieuw) }];
    }
    return [w];
  });
}

/** Maakt de wijzigingen van een reeks logboekregels leesbaar; zoekt de namen in één keer op. */
export async function maakLeesbaar<T extends { objecttype: string; wijzigingen: Wijziging[] | null }>(db: Database, rijen: T[]): Promise<T[]> {
  const ids = { spelers: new Set<string>(), oefeningen: new Set<string>(), velden: new Set<string>() };
  const erbij = (set: Set<string>, id: unknown) => void (typeof id === "string" && set.add(id));
  for (const r of rijen) {
    for (const w of r.wijzigingen ?? []) {
      for (const kant of [w.oud, w.nieuw]) {
        if (w.veld === "veldId") erbij(ids.velden, kant);
        else if (r.objecttype === "wedstrijdselectie" && w.veld === "spelers") lijst<Selectiespeler>(kant).forEach((s) => erbij(ids.spelers, s.spelerId));
        else if (r.objecttype === "trainingsonderdeel" && w.veld === "onderdelen") lijst<Onderdeel>(kant).forEach((o) => erbij(ids.oefeningen, o.oefeningId));
        else if (r.objecttype === "vaste_training" && w.veld === "trainingen") lijst<VasteTraining>(kant).forEach((t) => erbij(ids.velden, t.veld_id));
      }
    }
  }
  const zoek = async (set: Set<string>, tabel: "speler" | "oefening" | "veld") => {
    if (!set.size) return new Map<string, string>();
    const naam = tabel === "speler" ? spelernaam("x") : sql`x.naam`;
    const r = await db.execute<{ id: string; naam: string }>(sql`
      select x.id, ${naam} as naam from ${sql.raw(tabel)} x where x.id = any(${lijstParam([...set], "uuid")})`);
    return new Map(r.rows.map((x) => [x.id, x.naam]));
  };
  const namen: Namen = {
    spelers: await zoek(ids.spelers, "speler"),
    oefeningen: await zoek(ids.oefeningen, "oefening"),
    velden: await zoek(ids.velden, "veld"),
  };
  return rijen.map((r) => (r.wijzigingen ? { ...r, wijzigingen: leesbaar(r.objecttype, r.wijzigingen, namen) } : r));
}

/** Een oude of nieuwe waarde als tekst, voor de CSV-export en het gegevensoverzicht. */
export function logwaarde(v: unknown): string {
  if (v === null || v === undefined || (Array.isArray(v) && v.length === 0)) return "leeg";
  if (Array.isArray(v)) return v.map(logwaarde).join(", ");
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}
