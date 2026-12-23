/**
 * Voorstellen van de MCP-koppeling (MCP-VST, S37): maken door de AI-app, tonen, goedkeuren en afwijzen door een
 * clubbeheerder. Een open voorstel wordt bij elk openen opnieuw geprobeerd (proef). Lukt dat niet meer, of zou er
 * iets anders gebeuren dan is voorgesteld, dan is het verouderd en kan goedkeuren niet (MCP-VST-03).
 */
import {
  AI_VOORSTEL_DAGEN,
  AI_VOORSTEL_MAX_OPEN,
  type AiVervalreden,
  type AiVoorstel,
  type AiVoorstelStatus,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { Beheercontext } from "../api/beheer.js";
import { VOORSTEL_OPEN, type Voorstelinhoud } from "../api/aivoorstel.js";
import { ApiFout, nietGevonden, vertaalPgFout } from "../api/fout.js";
import { log } from "../api/logboek.js";
import { spelernaam, staflidnaam } from "../api/privacy.js";
import { lijstParam } from "../api/sqlhulp.js";
import type { Database } from "../db/verbinding.js";
import { WIJZIGINGEN } from "./handelingen/wijzigen.js";
import { alsVoorstel, magWijziging, proef, type Regel, type Resultaat, type Wijzighandeling } from "./wijziging.js";

const inhoudVan = (r: Resultaat): Voorstelinhoud => ({
  seizoen: r.seizoen?.naam ?? null,
  kenmerken: r.kenmerken,
  // De naam van een bestaande speler komt bij het tonen uit de speler zelf (MCP-PRV-02).
  regels: r.regels.map((x) => (x.object.soort === "speler" && x.object.id ? { ...x, object: { ...x.object, naam: "" } } : x)),
  links: r.links,
});

export async function maakVoorstel(db: Database, h: Wijzighandeling, invoer: Record<string, unknown>, r: Resultaat): Promise<{ id: string; vervaltOp: string }> {
  const open = await db.execute<{ n: number }>(sql`select count(*)::int as n from ai_voorstel v where ${VOORSTEL_OPEN}`);
  if (open.rows[0]!.n >= AI_VOORSTEL_MAX_OPEN) throw new ApiFout(409, "ai_voorstel_te_veel");
  const n = await db.execute<{ id: string; vervalt_op: Date }>(sql`
    insert into ai_voorstel (club_id, handeling, titel, invoer, inhoud, speler_ids, vervalt_op)
    values (huidige_club(), ${h.naam}, ${r.titel}, ${JSON.stringify(invoer)}::jsonb, ${JSON.stringify(inhoudVan(r))}::jsonb,
      ${lijstParam(r.spelerIds, "uuid")}, now() + make_interval(days => ${AI_VOORSTEL_DAGEN}::int))
    returning id, vervalt_op`);
  return { id: n.rows[0]!.id, vervaltOp: new Date(n.rows[0]!.vervalt_op).toISOString() };
}

type Rij = {
  id: string;
  handeling: string;
  titel: string;
  invoer: Record<string, unknown> | null;
  inhoud: Voorstelinhoud | null;
  status: AiVoorstelStatus;
  vervalreden: AiVervalreden | null;
  gemaakt: Date;
  vervalt: Date;
  afgehandeld: Date | null;
  door: string | null;
};

async function leesRij(db: Database, id: string, voorWijzigen = false): Promise<Rij> {
  const r = await db.execute<Rij>(sql`
    select v.id, v.handeling, v.titel, v.invoer, v.inhoud,
      case when v.status = 'open' and not ${VOORSTEL_OPEN} then 'vervallen' else v.status end as status,
      case when v.status = 'open' and not ${VOORSTEL_OPEN} then 'verlopen' else v.vervalreden end as vervalreden,
      v.aangemaakt_op as gemaakt, v.vervalt_op as vervalt, v.afgehandeld_op as afgehandeld,
      case when v.afgehandeld_door is not null then ${staflidnaam("s", "a")} end as door
    from ai_voorstel v
    left join staflid s on s.id = v.afgehandeld_door left join account a on a.id = s.account_id
    where v.id = ${id}::uuid ${voorWijzigen ? sql`for update of v` : sql``}`);
  if (!r.rows[0]) throw nietGevonden();
  return r.rows[0];
}

type Uitvoerder = Pick<Beheercontext, "heleClub" | "rol" | "functies">;

/** Voert de bewaarde aanroep uit, met de regels en het recht van dit moment. */
async function voer(db: Database, b: Uitvoerder, v: Rij): Promise<Resultaat> {
  const h = WIJZIGINGEN.find((x) => x.naam === v.handeling);
  const p = h?.invoer.safeParse(v.invoer);
  if (!h || !p?.success) throw new ApiFout(409, "ai_voorstel_verouderd");
  if (!magWijziging(h, b.functies)) throw new ApiFout(403, "functie_niet_in_versie");
  return h.voer({ db, b }, p.data);
}

/** Wat er gebeurt, zonder namen: die mogen intussen anders zijn geschreven. Een nieuw object heeft nog geen id. */
const kern = (r: Regel, metId: boolean) => JSON.stringify([metId ? r.object.id : null, r.veld, r.nu.tekst, r.nu.sub, r.wordt.tekst, r.wordt.sub]);
const zelfde = (bewaard: Regel, nu: Regel | undefined) => !!nu && kern(bewaard, bewaard.object.id !== null) === kern(nu, bewaard.object.id !== null);

type Afwijking = { melding: string | null; perRegel: Map<number, string> };

function vergelijk(bewaard: Regel[], nu: Regel[]): Afwijking | null {
  const perRegel = new Map<number, string>();
  bewaard.forEach((r, i) => {
    if (!zelfde(r, nu[i])) perRegel.set(i, nu[i] ? `Nu: ${[nu[i].nu.tekst, nu[i].nu.sub].filter(Boolean).join(" · ")}` : "Verandert niet meer");
  });
  return perRegel.size || nu.length !== bewaard.length ? { melding: null, perRegel } : null;
}

/** Een fout bij het proberen betekent dat het voorstel niet meer past; een storing gaat gewoon door als fout. */
function afwijkingUit(fout: unknown): Afwijking {
  const f = fout instanceof ApiFout ? fout : vertaalPgFout(fout);
  if (!f || f.status >= 500) throw fout;
  const regels = (f.extra.regels ?? []) as { index: number; tekst: string }[];
  const velden = f.extra.velden?.map((v) => v.melding).join(" ");
  return { melding: regels.length ? null : velden || f.message, perRegel: new Map(regels.map((r) => [r.index, r.tekst])) };
}

async function spelersMetNaam(db: Database, regels: Regel[]): Promise<Regel[]> {
  const ids = regels.flatMap((r) => (r.object.soort === "speler" && r.object.id ? [r.object.id] : []));
  if (!ids.length) return regels;
  const n = await db.execute<{ id: string; naam: string }>(sql`select sp.id, ${spelernaam("sp")} as naam from speler sp where sp.id = any(${lijstParam(ids, "uuid")})`);
  const namen = new Map(n.rows.map((x) => [x.id, x.naam]));
  return regels.map((r) => (r.object.soort === "speler" && r.object.id ? { ...r, object: { ...r.object, naam: namen.get(r.object.id) ?? "Verwijderde speler" } } : r));
}

const kleineLetter = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

export async function leesVoorstel(db: Database, b: Uitvoerder, id: string): Promise<AiVoorstel> {
  const v = await leesRij(db, id);
  const regels = v.inhoud ? await spelersMetNaam(db, v.inhoud.regels) : null;
  let afwijking: Afwijking | null = null;
  /** De waarschuwingen van nu, bijvoorbeeld een overlap die er na het voorstel bij kwam. */
  let nu: Regel[] = [];
  if (v.status === "open") {
    try {
      nu = alsVoorstel(await proef(db, () => voer(db, b, v))).regels;
      afwijking = vergelijk(v.inhoud!.regels, nu);
    } catch (fout) {
      afwijking = afwijkingUit(fout);
    }
  }
  const eerste = afwijking && [...afwijking.perRegel][0];
  const uitleg = afwijking && (afwijking.melding ?? (eerste ? `${regels![eerste[0]]?.object.naam ?? ""}: ${kleineLetter(eerste[1])}.` : "Er zou nu iets anders gebeuren dan is voorgesteld."));
  return {
    id: v.id,
    titel: v.titel,
    gemaaktOp: new Date(v.gemaakt).toISOString(),
    vervaltOp: new Date(v.vervalt).toISOString(),
    status: v.status,
    vervalreden: v.vervalreden,
    seizoen: v.inhoud?.seizoen ?? null,
    kenmerken: v.inhoud?.kenmerken ?? [],
    regels: regels?.map((r, i) => ({ ...r, letOp: !afwijking && nu[i] ? nu[i].letOp : r.letOp, gewijzigd: afwijking?.perRegel.get(i) ?? null })) ?? null,
    verouderd: uitleg,
    afgehandeld: v.door !== null && v.afgehandeld ? { door: v.door, op: new Date(v.afgehandeld).toISOString() } : null,
    links: v.inhoud?.links ?? [],
  };
}

async function rondAf(db: Database, v: Rij, status: "goedgekeurd" | "afgewezen", r?: Resultaat) {
  await db.execute(sql`
    update ai_voorstel set status = ${status}, afgehandeld_op = now(), afgehandeld_door = huidig_staflid()
      ${r ? sql`, inhoud = ${JSON.stringify(inhoudVan(r))}::jsonb, speler_ids = ${lijstParam(r.spelerIds, "uuid")}` : sql``}
    where id = ${v.id}::uuid`);
  // MCP-LOG-03: het besluit zelf staat er als handeling in de beheermodule, bij de clubbeheerder.
  await log(db, {
    actie: "gewijzigd",
    objecttype: "ai_koppeling",
    kanaal: "beheermodule",
    wijzigingen: [
      { veld: "voorstel", oud: "open", nieuw: status },
      { veld: "onderwerp", oud: null, nieuw: v.titel },
    ],
  });
}

async function openVoorstel(db: Database, id: string): Promise<Rij> {
  const v = await leesRij(db, id, true);
  if (v.status !== "open") throw new ApiFout(409, "ai_voorstel_niet_open");
  return v;
}

/** MCP-VST-03: alles of niets, met de gegevens en rechten van nu. De wijzigingen staan op naam van de clubbeheerder. */
export async function keurGoed(db: Database, b: Uitvoerder, id: string): Promise<AiVoorstel> {
  const v = await openVoorstel(db, id);
  await db.execute(sql`select set_config('app.kanaal', 'ai_koppeling', true)`);
  let r: Resultaat;
  try {
    r = await voer(db, b, v);
  } catch (fout) {
    afwijkingUit(fout);
    throw new ApiFout(409, "ai_voorstel_verouderd");
  }
  if (vergelijk(v.inhoud!.regels, r.regels)) throw new ApiFout(409, "ai_voorstel_verouderd");
  await rondAf(db, v, "goedgekeurd", r);
  return leesVoorstel(db, b, id);
}

/** MCP-VST-05: de stand voor de AI-app, zonder namen. */
export async function standVan(db: Database, b: Uitvoerder, id: string) {
  const v = await leesVoorstel(db, b, id);
  return { id: v.id, titel: v.titel, status: v.status, verouderd: v.verouderd !== null, vervaltOp: v.vervaltOp, afgehandeldOp: v.afgehandeld?.op ?? null };
}

/** Afwijzen, of een verouderd voorstel sluiten. */
export async function wijsAf(db: Database, b: Uitvoerder, id: string): Promise<AiVoorstel> {
  await rondAf(db, await openVoorstel(db, id), "afgewezen");
  return leesVoorstel(db, b, id);
}
