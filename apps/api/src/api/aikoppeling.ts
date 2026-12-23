/**
 * De MCP-koppeling van een club (S36, docs/requirements/10-ai-koppeling.md): aan- en uitzetten, de clubsleutel,
 * de instellingen, de signalen op Overzicht en het opruimen. Wie met een sleutel binnenkomt, controleert
 * src/mcp/toegang.ts; wat de AI-app kan, staat in src/mcp/handelingen.
 *
 * Alle functies draaien binnen de club uit de context (alsClub).
 */
import {
  AI_AKKOORD_VERSIE,
  AI_GELDIGHEID_STANDAARD,
  AI_NIVEAU_LABEL,
  AI_SLEUTEL_BEGIN,
  AI_SLEUTEL_SIGNAAL_DAGEN,
  aiGeldigTot,
  CLUBROL_LABEL,
  functieVoor,
  type AiGeldigheid,
  type AiKoppeling,
  type AiNiveau,
  type AiVervalreden,
  type OverzichtSignaal,
  type Signaal,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { hashSleutel, maakSleutel } from "../auth/geheimen.js";
import type { AuthOmgeving } from "../auth/omgeving.js";
import type { Database } from "../db/verbinding.js";
import { e05Clubsleutel } from "../mail/sjablonen.js";
import { zetInWachtrij } from "../mail/wachtrij.js";
import { openVoorstellen, ruimVoorstellenOp, vervalVoorstellen } from "./aivoorstel.js";
import { laadFuncties } from "./beheer.js";
import { ApiFout } from "./fout.js";
import { log } from "./logboek.js";
import { staflidnaam } from "./privacy.js";
import { controleerVersie, type Wijziging } from "./versie.js";

/** De functie in de versie van de club (M8). */
export const FUNCTIE_AI = functieVoor("aikoppeling.beheren")!;

/** Vandaag in Nederland; een sleutel werkt tot en met zijn laatste dag. */
const VANDAAG = sql`(now() at time zone 'Europe/Amsterdam')::date`;
/** MCP-SLE-05: aan, met een sleutel die nog niet is verlopen. */
export const SLEUTEL_GELDIG = sql`(k.aan and k.sleutel_hash is not null and k.sleutel_geldig_tot >= ${VANDAAG})`;

type Rij = {
  aan: boolean;
  geldig: boolean;
  niveau: AiNiveau;
  geldigheid: AiGeldigheid;
  heeft_sleutel: boolean;
  gemaakt_op: Date | null;
  gemaakt_dag: string | null;
  door: string;
  geldig_tot: string | null;
  gebruikt_op: Date | null;
  vervang_id: string | null;
  vervang_naam: string;
  vervang_rol: "clubbeheerder" | "technisch_coordinator" | null;
  vervang_dag: string | null;
  vandaag: string;
  versie: string;
};

async function leesRij(db: Database, voorWijzigen = false): Promise<Rij | null> {
  const r = await db.execute<Rij>(sql`
    select k.aan, ${SLEUTEL_GELDIG} as geldig, k.niveau, k.geldigheid_dagen as geldigheid, k.sleutel_hash is not null as heeft_sleutel,
      k.sleutel_gemaakt_op as gemaakt_op, (k.sleutel_gemaakt_op at time zone 'Europe/Amsterdam')::date::text as gemaakt_dag,
      ${staflidnaam("ds", "da")} as door, k.sleutel_geldig_tot::text as geldig_tot, k.sleutel_gebruikt_op as gebruikt_op,
      k.vervang_staflid_id as vervang_id, ${staflidnaam("vs", "va")} as vervang_naam, k.vervang_rol,
      (k.vervang_op at time zone 'Europe/Amsterdam')::date::text as vervang_dag, ${VANDAAG}::text as vandaag,
      -- Niet gewijzigd_op: dat verandert ook als de AI-app de sleutel gebruikt.
      md5(concat_ws('|', k.aan, k.niveau, k.geldigheid_dagen, k.sleutel_gemaakt_op, k.sleutel_geldig_tot)) as versie
    from ai_koppeling k
    left join staflid ds on ds.id = k.sleutel_gemaakt_door left join account da on da.id = ds.account_id
    left join staflid vs on vs.id = k.vervang_staflid_id left join account va on va.id = vs.account_id
    where k.club_id = huidige_club() ${voorWijzigen ? sql`for update of k` : sql``}`);
  return r.rows[0] ?? null;
}

type Aikoppelingomgeving = AuthOmgeving["aiKoppeling"];

function weergave(ai: Aikoppelingomgeving, clubId: string, k: Rij | null, openVoorstellen: AiKoppeling["openVoorstellen"]): AiKoppeling {
  const stand = !k?.aan ? "uit" : k.geldig ? "actief" : "verlopen";
  return {
    stand,
    beschikbaar: ai.beschikbaar(clubId),
    adres: ai.adres,
    niveau: k?.niveau ?? "lezen",
    geldigheidDagen: k?.geldigheid ?? AI_GELDIGHEID_STANDAARD,
    sleutel:
      k && stand !== "uit" && k.gemaakt_op
        ? {
            gemaaktDoor: k.door,
            gemaaktOp: new Date(k.gemaakt_op).toISOString(),
            gemaaktDag: k.gemaakt_dag!,
            geldigTot: k.geldig_tot!,
            laatstGebruiktOp: k.gebruikt_op ? new Date(k.gebruikt_op).toISOString() : null,
          }
        : null,
    vervangen:
      k && stand === "actief" && k.vervang_id ? { staflidId: k.vervang_id, naam: k.vervang_naam, rol: k.vervang_rol!, sinds: k.vervang_dag! } : null,
    openVoorstellen,
    versie: k?.versie ?? "nieuw",
  };
}

export async function leesKoppeling(db: Database, ai: Aikoppelingomgeving, clubId: string): Promise<AiKoppeling> {
  return weergave(ai, clubId, await leesRij(db), await openVoorstellen(db));
}

async function logKoppeling(db: Database, wijzigingen: Wijziging[], kanaal?: "systeem") {
  await log(db, { actie: "gewijzigd", objecttype: "ai_koppeling", wijzigingen, ...(kanaal ? { kanaal } : {}) });
}

/** MCP-BEH-05 en 06: de open voorstellen vervallen, met het aantal in dezelfde logboekregel. */
async function vervallen(db: Database, reden: AiVervalreden): Promise<Wijziging[]> {
  const n = await vervalVoorstellen(db, reden);
  return n ? [{ veld: "openVoorstellen", oud: n, nieuw: 0 }] : [];
}

const sleutelstand = (k: Rij | null) => (!k?.aan ? null : k.geldig ? "actief" : "verlopen");

/** Of er een sleutel gemaakt mag worden: niet uitgezet door langshetveld.nl en, bij aanzetten, met akkoord. */
export async function controleerSleutelMaken(db: Database, ai: Aikoppelingomgeving, clubId: string, akkoord: string | undefined, k?: Rij | null) {
  if (!ai.beschikbaar(clubId)) throw new ApiFout(409, "ai_koppeling_niet_beschikbaar");
  const rij = k === undefined ? await leesRij(db) : k;
  if (!rij?.aan && akkoord !== AI_AKKOORD_VERSIE) {
    throw new ApiFout(422, "ongeldig", { velden: [{ veld: "akkoord", code: "verplicht", melding: "Bevestig dit om de MCP-koppeling aan te zetten" }] });
  }
}

/**
 * MCP-SLE-01 t/m 04, MCP-BEH-05: zet de koppeling zo nodig aan en maakt een sleutel; een vorige sleutel is
 * daarmee ongeldig. De tweestapscode is vooraf gecontroleerd. Geeft de sleutel, die nergens wordt bewaard.
 */
export async function maakClubsleutel(
  db: Database,
  ai: Aikoppelingomgeving,
  clubId: string,
  p: { niveau: AiNiveau; geldigheidDagen: AiGeldigheid; akkoord?: string },
): Promise<{ sleutel: string; koppeling: AiKoppeling }> {
  await db.execute(sql`insert into ai_koppeling (club_id) values (huidige_club()) on conflict do nothing`);
  const oud = await leesRij(db, true);
  await controleerSleutelMaken(db, ai, clubId, p.akkoord, oud);
  const sleutel = `${AI_SLEUTEL_BEGIN}${maakSleutel()}`;
  const aanzetten = !oud!.aan;
  const geldigTot = aiGeldigTot(oud!.vandaag, p.geldigheidDagen);
  await db.execute(sql`
    update ai_koppeling set aan = true, niveau = ${p.niveau}, geldigheid_dagen = ${p.geldigheidDagen},
      ${aanzetten ? sql`akkoord_op = now(), akkoord_door = huidig_staflid(), akkoord_versie = ${AI_AKKOORD_VERSIE},` : sql``}
      sleutel_hash = ${hashSleutel(sleutel)}, sleutel_gemaakt_op = now(), sleutel_gemaakt_door = huidig_staflid(),
      sleutel_geldig_tot = ${geldigTot}::date, sleutel_gebruikt_op = null,
      vervang_staflid_id = null, vervang_rol = null, vervang_op = null
    where club_id = huidige_club()`);
  if (aanzetten) {
    await logKoppeling(db, [
      { veld: "aan", oud: false, nieuw: true },
      { veld: "akkoord", oud: null, nieuw: `Tekst van ${AI_AKKOORD_VERSIE}` },
    ]);
  }
  const vervangen = sleutelstand(oud) === "actief";
  await logKoppeling(db, [
    { veld: "sleutel", oud: sleutelstand(oud), nieuw: vervangen ? "vervangen" : "gemaakt" },
    { veld: "niveau", oud: aanzetten ? null : AI_NIVEAU_LABEL[oud!.niveau], nieuw: AI_NIVEAU_LABEL[p.niveau] },
    { veld: "geldigTot", oud: aanzetten ? null : oud!.geldig_tot, nieuw: geldigTot },
    ...(await vervallen(db, "sleutel_vervangen")),
  ]);
  const nieuw = await leesRij(db);
  await meldNieuweSleutel(db, clubId, nieuw!, vervangen ? "vervangen" : "gemaakt");
  return { sleutel, koppeling: weergave(ai, clubId, nieuw, await openVoorstellen(db)) };
}

/** MCP-SLE-08: alle clubbeheerders met een actief account, ook degene die de sleutel maakte. */
async function meldNieuweSleutel(db: Database, clubId: string, k: Rij, soort: "gemaakt" | "vervangen") {
  const c = (
    await db.execute<{ naam: string; korteNaam: string | null; logo: string | null; kleur1: string | null; kleur2: string | null; kleur3: string | null }>(sql`
      select naam, korte_naam as "korteNaam", logo, kleur_1 as "kleur1", kleur_2 as "kleur2", kleur_3 as "kleur3" from club where id = huidige_club()`)
  ).rows[0]!;
  const beheerders = await db.execute<{ voornaam: string; email: string }>(sql`
    select a.voornaam, a.email from staflid s join account a on a.id = s.account_id
    where s.club_id = huidige_club() and s.status = 'actief' and s.clubrol = 'clubbeheerder' and a.status = 'actief'
    order by a.email`);
  for (const b of beheerders.rows) {
    const mail = e05Clubsleutel({
      club: c,
      voornaam: b.voornaam,
      soort,
      door: k.door,
      tijd: new Date(k.gemaakt_op!),
      niveau: AI_NIVEAU_LABEL[k.niveau],
      geldigTot: new Date(`${k.geldig_tot}T12:00:00Z`),
    });
    await zetInWachtrij(db, mail, b.email, { clubId });
  }
}

/** Trekt de sleutel in omdat hij is verlopen; wie hem maakte en tot wanneer hij gold, blijft te zien op S36. */
const wisSleutel = (db: Database) => db.execute(sql`
  update ai_koppeling set sleutel_hash = null, vervang_staflid_id = null, vervang_rol = null, vervang_op = null
  where club_id = huidige_club()`);

/**
 * MCP-BEH-06 en MCP-SLE-10: een lager niveau en een kortere geldigheid gelden direct voor de huidige sleutel.
 * Langer geldt pas voor een nieuwe sleutel; een hoger niveau kan alleen met een nieuwe sleutel.
 */
export async function wijzigKoppeling(
  db: Database,
  ai: Aikoppelingomgeving,
  clubId: string,
  p: { versie: string; niveau?: AiNiveau; geldigheidDagen?: AiGeldigheid; vervaltBevestigd: boolean },
): Promise<AiKoppeling> {
  const oud = await leesRij(db, true);
  if (!oud?.aan) throw new ApiFout(409, "ai_koppeling_staat_uit");
  controleerVersie(oud, p.versie, weergave(ai, clubId, oud, await openVoorstellen(db)));
  const niveau = p.niveau ?? oud.niveau;
  if (niveau === "bewerken" && oud.niveau === "lezen") {
    throw new ApiFout(422, "ongeldig", { velden: [{ veld: "niveau", code: "ongeldige_keuze", melding: "Van Lezen naar bewerken vraagt een nieuwe sleutel" }] });
  }
  const dagen = p.geldigheidDagen ?? oud.geldigheid;
  const nieuwTot = aiGeldigTot(oud.gemaakt_dag!, dagen);
  const korter = oud.geldig && p.geldigheidDagen !== undefined && nieuwTot < oud.geldig_tot!;
  const vervalt = korter && nieuwTot < oud.vandaag;
  if (vervalt && !p.vervaltBevestigd) throw new ApiFout(409, "ai_sleutel_vervalt", { geldigTot: nieuwTot });
  await db.execute(sql`
    update ai_koppeling set niveau = ${niveau}, geldigheid_dagen = ${dagen} ${korter ? sql`, sleutel_geldig_tot = ${nieuwTot}::date` : sql``}
    where club_id = huidige_club()`);
  const w: Wijziging[] = [];
  if (niveau !== oud.niveau) w.push({ veld: "niveau", oud: AI_NIVEAU_LABEL[oud.niveau], nieuw: AI_NIVEAU_LABEL[niveau] });
  if (dagen !== oud.geldigheid) w.push({ veld: "geldigheidDagen", oud: oud.geldigheid, nieuw: dagen });
  // Een sleutel die alleen mag lezen, doet geen voorstellen; wat er nog open staat, vervalt mee.
  if (niveau === "lezen" && oud.niveau !== "lezen") w.push(...(await vervallen(db, "niveau_lager")));
  if (korter) w.push({ veld: "geldigTot", oud: oud.geldig_tot, nieuw: nieuwTot });
  await logKoppeling(db, w);
  if (vervalt) {
    await wisSleutel(db);
    await logKoppeling(db, [{ veld: "sleutel", oud: "actief", nieuw: "verlopen" }]);
  }
  return leesKoppeling(db, ai, clubId);
}

/** MCP-BEH-05: de sleutel vervalt direct; weer aanzetten vraagt een nieuwe sleutel en een nieuw akkoord. */
async function zetUit(db: Database, kanaal?: "systeem"): Promise<boolean> {
  const oud = await leesRij(db, true);
  if (!oud?.aan) return false;
  await db.execute(sql`
    update ai_koppeling set aan = false, sleutel_hash = null, sleutel_gemaakt_op = null, sleutel_gemaakt_door = null,
      sleutel_geldig_tot = null, sleutel_gebruikt_op = null, vervang_staflid_id = null, vervang_rol = null, vervang_op = null
    where club_id = huidige_club()`);
  await logKoppeling(
    db,
    [
      { veld: "aan", oud: true, nieuw: false },
      { veld: "sleutel", oud: sleutelstand(oud), nieuw: "ingetrokken" },
      ...(await vervallen(db, "uitgezet")),
    ],
    kanaal,
  );
  return true;
}

export async function zetKoppelingUit(db: Database, ai: Aikoppelingomgeving, clubId: string): Promise<AiKoppeling> {
  await zetUit(db);
  return leesKoppeling(db, ai, clubId);
}

/**
 * Nachtelijke taak: voorstellen opruimen (MCP-VST-04) en een verlopen sleutel wissen, met een logboekregel (MCP-LOG-03). Zit de functie niet meer in
 * de versie van de club (M8), dan gaat de koppeling uit, zodat een oude sleutel na opwaarderen niet terugkomt.
 */
export async function ruimKoppelingOp(db: Database): Promise<number> {
  const voorstellen = await ruimVoorstellenOp(db);
  return voorstellen + (await ruimSleutelOp(db));
}

async function ruimSleutelOp(db: Database): Promise<number> {
  const k = await leesRij(db, true);
  if (!k?.aan) return 0;
  if (!(await laadFuncties(db)).has(FUNCTIE_AI)) return Number(await zetUit(db, "systeem"));
  if (k.geldig || !k.heeft_sleutel) return 0;
  await wisSleutel(db);
  await logKoppeling(db, [{ veld: "sleutel", oud: "actief", nieuw: "verlopen" }], "systeem");
  return 1;
}

/** Een dag (JJJJ-MM-DD) of tijdstip als "30 december", in Nederlandse tijd. */
const dagMaand = (d: string) => new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "long" }).format(new Date(d.length === 10 ? `${d}T12:00:00Z` : d));

/** S06: open voorstellen (S37), "Vervang de sleutel" na vertrek van een beheerder (MCP-BEH-07) en bijna of net verlopen (MCP-SLE-04). */
export async function signalenVanKoppeling(db: Database, functies: ReadonlySet<string>): Promise<{ soort: OverzichtSignaal; regel: Signaal["regels"][number] }[]> {
  if (!functies.has(FUNCTIE_AI)) return [];
  const k = await leesRij(db);
  if (!k?.aan) return [];
  const uit: Awaited<ReturnType<typeof signalenVanKoppeling>> = (await openVoorstellen(db)).map((v) => ({
    soort: "ai_voorstel_open",
    regel: { id: v.id, naam: v.titel, toelichting: `vervalt op ${dagMaand(v.vervaltOp)}` },
  }));
  if (!k.geldig_tot) return uit;
  if (k.geldig && k.vervang_id) {
    uit.push({
      soort: "ai_sleutel_vervangen",
      regel: { id: null, naam: k.vervang_naam, toelichting: `is sinds ${dagMaand(k.vervang_dag!)} geen ${CLUBROL_LABEL[k.vervang_rol!].toLowerCase()} meer` },
    });
  }
  if (k.geldig_tot <= aiGeldigTot(k.vandaag, AI_SLEUTEL_SIGNAAL_DAGEN)) {
    const verlopen = !k.geldig;
    uit.push({
      soort: "ai_sleutel_verloopt",
      regel: { id: null, naam: "Clubsleutel", toelichting: verlopen ? `verlopen op ${dagMaand(k.geldig_tot)}` : `werkt tot en met ${dagMaand(k.geldig_tot)}` },
    });
  }
  return uit;
}
