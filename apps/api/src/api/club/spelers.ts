/**
 * Spelers: overzicht (S14), spelerdetail (S15), Speler toevoegen of bewerken (S16), Meerdere spelers
 * toevoegen (S24), beschikbaarheid (D4), vertrekken en terugzetten, en exporteren (CSV).
 *
 * Bereik (B2, B8): een technisch coördinator ziet en wijzigt alleen spelers binnen zijn bereik; een speler
 * die hij toevoegt moet daarbinnen vallen (via een team of via zijn leeftijdsklasse). Op vertrokken
 * zetten en terugzetten is voor de clubbeheerder.
 */
import {
  aantalAntwoord,
  beschikbaarheidVoorMeer,
  beschikbaarheidWijzigen,
  dubbelControle,
  dubbelControleAntwoord,
  FOUTMELDING,
  invoerrij,
  isVolwassen,
  leeftijdscategorie,
  meerdereSpelers,
  meerdereSpelersAntwoord,
  MAX_BESTAND,
  spelerAanmaken,
  spelerDetail,
  spelerExport,
  spelerPastBijTeam,
  spelersAntwoord,
  spelersQuery,
  spelerWijzigen,
  teamkeuze,
  terugzetten,
  uitsnedeQuery,
  veldfout,
  veldfoutenUitZod,
  vertrekGevolgen,
  vertrekken,
  vertrekkenVoorMeer,
  type BESCHIKBAARHEID_KEUZE,
  type EINDE_REDEN,
  type Geslacht,
  type LIDMAATSCHAP_TYPE,
  type LogboekActie,
  type LogboekObject,
  type ONBESCHIKBAARHEID,
  type POSITIE,
  type SPELER_STATUS,
  type SpelerDetail,
  type Spelersignaal,
  type Teamcategorie,
  type Veldfout,
  type VOORKEURSVOET,
} from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Database } from "../../db/verbinding.js";
import { inClub, spelerBinnenBereik, type Beheercontext } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout, vertaalPgFout } from "../fout.js";
import { anonimiseerDatum } from "../bewaartermijn.js";
import { log } from "../logboek.js";
import { kiesSeizoen, seizoenKort, type Seizoen } from "../seizoen.js";
import { lijstParam, metSavepoint } from "../sqlhulp.js";
import { naamVan, type Teamnaamrij } from "../teamnaam.js";
import { controleerVersie, verschillen, versieVan, type Wijziging } from "../versie.js";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { verwerkProfielfoto } from "../../opslag/beeld.js";
import { linkOfNull, verwijderStil, type Opslag } from "../../opslag/opslag.js";
import { bestandssleutel, ruweInhoud, vervangBestand } from "../../opslag/upload.js";
import { clubParams } from "./params.js";
import { voegSpelersToe } from "./selectie.js";
import { teamVoorWijzigen } from "./teamdetail.js";

const tags = ["Spelers"];
const spelerParams = clubParams.extend({ spelerId: z.uuid() });
type B = Pick<Beheercontext, "heleClub">;

type Teamjson = Teamnaamrij & { teamId: string; type: (typeof LIDMAATSCHAP_TYPE)[number]; rugnummer: number | null };
type Onbeschikbaar = { id: string; soort: (typeof ONBESCHIKBAARHEID)[number]; van: string; tot: string | null };

export type Spelerrij = {
  id: string;
  voornaam: string | null;
  tussenvoegsel: string | null;
  achternaam: string | null;
  geboortejaar: number;
  geslacht: Geslacht | null;
  knvbRelatienummer: string | null;
  voorkeursvoet: (typeof VOORKEURSVOET)[number] | null;
  voorkeursposities: (typeof POSITIE)[number][];
  status: (typeof SPELER_STATUS)[number];
  vertrekdatum: string | null;
  versie: string;
  teams: Teamjson[];
  onbeschikbaar: Onbeschikbaar | null;
  dubbel: boolean;
};

/** Mogelijk dubbel (S14, S16): dezelfde voornaam, achternaam en geboortejaar, hoofdletters en spaties genegeerd. */
const zelfdeSpeler = (a: string, b: string) => sql`
  lower(trim(${sql.raw(a)}.voornaam)) = lower(trim(${sql.raw(b)}.voornaam))
  and lower(trim(${sql.raw(a)}.achternaam)) = lower(trim(${sql.raw(b)}.achternaam))
  and ${sql.raw(a)}.geboortejaar = ${sql.raw(b)}.geboortejaar`;

export async function leesSpelers(db: Database, b: B, seizoen: Seizoen, filter: SQL, voorWijzigen = false): Promise<Spelerrij[]> {
  const r = await db.execute<Spelerrij>(sql`
    select sp.id, sp.voornaam, sp.tussenvoegsel, sp.achternaam, sp.geboortejaar, sp.geslacht,
      sp.knvb_relatienummer as "knvbRelatienummer", sp.voorkeursvoet, sp.voorkeursposities, sp.status,
      sp.vertrekdatum::text as vertrekdatum, ${versieVan(sql`sp.gewijzigd_op`)} as versie,
      coalesce((
        select json_agg(json_build_object('teamId', t.id, 'categorie', t.categorie, 'leeftijdsklasse', t.leeftijdsklasse,
            'volgnummer', t.volgnummer, 'veteranencategorie_naam', v.naam, 'type', tl.type, 'rugnummer', tl.rugnummer)
          order by (tl.type = 'vast') desc, t.categorie, t.leeftijdsklasse, t.volgnummer)
        from teamlidmaatschap tl
        join team t on t.club_id = tl.club_id and t.id = tl.team_id
        left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
        where tl.speler_id = sp.id and tl.seizoen_id = ${seizoen.id}::uuid and tl.beeindigd_op is null), '[]'::json) as teams,
      (select json_build_object('id', b.id, 'soort', b.soort, 'van', b.van, 'tot', b.tot) from beschikbaarheid b
        where b.speler_id = sp.id and b.van <= current_date and (b.tot is null or b.tot >= current_date)
        order by b.van desc limit 1) as onbeschikbaar,
      (sp.status <> 'geanonimiseerd' and exists (
        select 1 from speler d where d.id <> sp.id and d.status <> 'geanonimiseerd' and ${zelfdeSpeler("d", "sp")})) as dubbel
    from speler sp
    where ${filter} and ${spelerBinnenBereik(b, seizoen, "sp")}
    order by sp.achternaam, sp.voornaam, sp.id
    ${voorWijzigen ? sql`for update of sp` : sql``}`);
  return r.rows;
}

export function rijVan(s: Spelerrij, seizoen: Seizoen) {
  const teams = s.teams.map((t) => ({ teamId: t.teamId, naam: naamVan(t), type: t.type, rugnummer: t.rugnummer }));
  const vast = s.teams.find((t) => t.type === "vast");
  const signalen: Spelersignaal[] = [];
  if (s.status === "actief" && !vast) signalen.push("geen_team");
  if (vast && !spelerPastBijTeam(s, vast, seizoen.naam)) signalen.push("past_niet");
  if (s.dubbel) signalen.push("mogelijk_dubbel");
  return {
    id: s.id,
    voornaam: s.voornaam,
    tussenvoegsel: s.tussenvoegsel,
    achternaam: s.achternaam,
    geboortejaar: s.geboortejaar,
    geslacht: s.geslacht,
    leeftijdscategorie: leeftijdscategorie(s.geboortejaar, seizoen.naam),
    knvbRelatienummer: s.knvbRelatienummer,
    voorkeursvoet: s.voorkeursvoet,
    voorkeursposities: s.voorkeursposities,
    status: s.status,
    vertrekdatum: s.vertrekdatum,
    teams,
    onbeschikbaar: s.onbeschikbaar,
    signalen,
    versie: s.versie,
  };
}

export const zonderVast = (seizoenId: string) => sql`not exists (
  select 1 from teamlidmaatschap x where x.speler_id = sp.id and x.seizoen_id = ${seizoenId}::uuid
    and x.type = 'vast' and x.beeindigd_op is null)`;

/** Eén speler binnen het bereik; daarbuiten of onbekend: 404. */
export async function eenSpeler(db: Database, b: B, seizoen: Seizoen, id: string, voorWijzigen = false) {
  const [s] = await leesSpelers(db, b, seizoen, sql`sp.id = ${id}::uuid`, voorWijzigen);
  if (!s) throw nietGevonden();
  return s;
}

/** Het seizoen voor spelers: het gekozen, anders het actieve (of het laatste). */
const seizoenVoorSpelers = (db: Database, id?: string) => kiesSeizoen(db, id);

/** Alle teams van een speler, ook van eerdere seizoenen; het nieuwste eerst (S15). */
export async function teamhistorieVan(db: Database, spelerId: string): Promise<SpelerDetail["teamhistorie"]> {
  const historie = await db.execute<
    Teamnaamrij & {
      teamId: string;
      type: (typeof LIDMAATSCHAP_TYPE)[number];
      rugnummer: number | null;
      seizoen_id: string;
      seizoen_naam: string;
      begonnenOp: string;
      beeindigdOp: string | null;
      eindeReden: (typeof EINDE_REDEN)[number] | null;
    }
  >(sql`
    select t.id as "teamId", t.categorie, t.leeftijdsklasse, t.volgnummer, v.naam as veteranencategorie_naam,
      tl.type, tl.rugnummer, z.id as seizoen_id, z.naam as seizoen_naam, tl.begonnen_op::text as "begonnenOp",
      tl.beeindigd_op::text as "beeindigdOp", tl.einde_reden as "eindeReden"
    from teamlidmaatschap tl
    join team t on t.club_id = tl.club_id and t.id = tl.team_id
    join seizoen z on z.club_id = tl.club_id and z.id = tl.seizoen_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where tl.speler_id = ${spelerId}::uuid
    order by z.startdatum desc, tl.beeindigd_op desc nulls first, tl.begonnen_op desc, tl.aangemaakt_op desc`);
  return historie.rows.map((h) => ({
    teamId: h.teamId,
    naam: naamVan(h),
    type: h.type,
    rugnummer: h.rugnummer,
    seizoen: { id: h.seizoen_id, naam: h.seizoen_naam },
    begonnenOp: h.begonnenOp,
    beeindigdOp: h.beeindigdOp,
    eindeReden: h.eindeReden,
  }));
}

async function detailVan(opslag: Opslag, db: Database, b: Pick<Beheercontext, "heleClub" | "rol">, seizoen: Seizoen, s: Spelerrij): Promise<SpelerDetail> {
  const club = await db.execute<{ profielfotos_spelers: boolean; bewaartermijn_seizoenen: number }>(sql`
    select profielfotos_spelers, bewaartermijn_seizoenen from club where id = huidige_club()`);
  const extra = await db.execute<{
    foto_toestemming: boolean | null;
    foto_toestemming_datum: string | null;
    door: string | null;
    profielfoto: string | null;
    bewaartermijn_tot: string | null;
  }>(sql`
    select sp.foto_toestemming, sp.foto_toestemming_datum::text as foto_toestemming_datum,
      (select trim(a.voornaam || ' ' || a.achternaam) from staflid st join account a on a.id = st.account_id
        where st.id = sp.foto_toestemming_door) as door,
      sp.profielfoto,
      case when sp.status = 'vertrokken' then
        ${anonimiseerDatum("sp", club.rows[0]!.bewaartermijn_seizoenen)}::text end as bewaartermijn_tot
    from speler sp where sp.id = ${s.id}::uuid`);
  const e = extra.rows[0]!;
  const contacten = await db.execute<{ id: string; naam: string; relatie: string | null; email: string | null; telefoon: string | null }>(sql`
    select id, naam, relatie, email, telefoon from contactpersoon where speler_id = ${s.id}::uuid order by volgorde`);
  const teamhistorie = await teamhistorieVan(db, s.id);
  const perioden = await db.execute<Onbeschikbaar>(sql`
    select id, soort, van::text as van, tot::text as tot from beschikbaarheid
    where speler_id = ${s.id}::uuid and (tot is null or tot >= current_date) order by van`);
  // S15: de historie uit het logboek alleen voor de clubbeheerder.
  const logboek =
    b.rol === "clubbeheerder"
      ? (
          await db.execute<{ tijd: Date; wie: string | null; actie: LogboekActie; objecttype: LogboekObject; wijzigingen: Wijziging[] | null }>(sql`
            select l.tijd, (select trim(a.voornaam || ' ' || a.achternaam) from staflid st join account a on a.id = st.account_id
                where st.id = l.actor_staflid_id) as wie, l.actie, l.objecttype, l.wijzigingen
            from logboek l where l.speler_id = ${s.id}::uuid order by l.tijd desc, l.id desc limit 5`)
        ).rows.map((l) => ({
          tijd: new Date(l.tijd).toISOString(),
          wie: l.wie ?? "Systeem",
          actie: l.actie,
          objecttype: l.objecttype,
          wijzigingen: l.wijzigingen,
        }))
      : null;
  return {
    ...rijVan(s, seizoen),
    contacten: { label: isVolwassen(s.geboortejaar, seizoen.naam) ? "noodcontacten" : "contactpersonen", items: contacten.rows },
    toestemming: club.rows[0]!.profielfotos_spelers
      ? { foto: e.foto_toestemming, datum: e.foto_toestemming_datum, door: e.door }
      : null,
    // Alleen tonen als de club foto's toestaat en de toestemming is vastgelegd (4.6); na uitzetten blijft
    // het bestand nog 30 dagen bewaard (S31), maar is het niet meer te zien.
    profielfoto:
      club.rows[0]!.profielfotos_spelers && e.foto_toestemming === true ? await linkOfNull(opslag, e.profielfoto) : null,
    teamhistorie,
    beschikbaarheid: perioden.rows,
    historie: logboek,
    bewaartermijnTot: e.bewaartermijn_tot,
  };
}

async function actueelDetail(opslag: Opslag, db: Database, b: Pick<Beheercontext, "heleClub" | "rol">, seizoen: Seizoen, id: string) {
  return detailVan(opslag, db, b, seizoen, await eenSpeler(db, b, seizoen, id));
}

/** Mogelijk dubbele spelers voor naam en geboortejaar; een coördinator ziet alleen namen binnen zijn bereik. */
async function dubbele(db: Database, b: B, seizoen: Seizoen, r: { voornaam: string; achternaam: string; geboortejaar: number }, behalve?: string) {
  const d = await db.execute<{ id: string; voornaam: string; tussenvoegsel: string | null; achternaam: string; geboortejaar: number; status: (typeof SPELER_STATUS)[number] }>(sql`
    with nieuw as (select ${r.voornaam}::text as voornaam, ${r.achternaam}::text as achternaam, ${r.geboortejaar}::int as geboortejaar)
    select sp.id, sp.voornaam, sp.tussenvoegsel, sp.achternaam, sp.geboortejaar, sp.status
    from speler sp, nieuw n
    where sp.status <> 'geanonimiseerd' and ${zelfdeSpeler("sp", "n")} and ${spelerBinnenBereik(b, seizoen, "sp")}
      ${behalve ? sql`and sp.id <> ${behalve}::uuid` : sql``}
    order by sp.achternaam`);
  return d.rows.map((x) => ({
    id: x.id,
    naam: [x.voornaam, x.tussenvoegsel, x.achternaam].filter(Boolean).join(" "),
    geboortejaar: x.geboortejaar,
    status: x.status,
  }));
}

type Contact = { naam: string; relatie: string | null; email: string | null; telefoon: string | null };

async function zetContacten(db: Database, spelerId: string, contacten: Contact[]) {
  await db.execute(sql`delete from contactpersoon where speler_id = ${spelerId}::uuid`);
  for (const [i, c] of contacten.entries()) {
    await db.execute(sql`
      insert into contactpersoon (club_id, speler_id, volgorde, naam, relatie, email, telefoon)
      values (huidige_club(), ${spelerId}::uuid, ${i + 1}, ${c.naam}, ${c.relatie}, ${c.email}, ${c.telefoon})`);
  }
}

async function fotosToegestaan(db: Database): Promise<boolean> {
  const r = await db.execute<{ ja: boolean }>(sql`select profielfotos_spelers as ja from club where id = huidige_club()`);
  return r.rows[0]!.ja;
}

/**
 * B8: een coördinator mag geen speler achterlaten buiten zijn bereik (bij toevoegen zonder team of bij
 * een ander geboortejaar). De transactie wordt dan teruggedraaid.
 */
async function vereisBinnenBereik(db: Database, b: B, seizoen: Seizoen, spelerId: string, veld = "geboortejaar") {
  if (b.heleClub) return;
  const r = await db.execute(sql`select 1 from speler sp where sp.id = ${spelerId}::uuid and ${spelerBinnenBereik(b, seizoen, "sp")}`);
  if (r.rows.length === 0) {
    throw new ApiFout(422, "buiten_bereik", {
      melding: FOUTMELDING.ongeldig,
      velden: [veldfout(veld, "buiten_bereik", "Deze speler valt buiten je lichtingen. Kies een team in je bereik of vraag de clubbeheerder.")],
    });
  }
}

type Nieuwespeler = {
  voornaam: string;
  tussenvoegsel: string | null;
  achternaam: string;
  geboortejaar: number;
  geslacht: Geslacht | null;
  knvbRelatienummer: string | null;
  voorkeursvoet?: (typeof VOORKEURSVOET)[number] | null;
  voorkeursposities?: (typeof POSITIE)[number][];
  fotoToestemming?: boolean | null;
};

async function maakSpeler(db: Database, p: Nieuwespeler): Promise<string> {
  const foto = p.fotoToestemming ?? null;
  const r = await db.execute<{ id: string }>(sql`
    insert into speler (club_id, voornaam, tussenvoegsel, achternaam, geboortejaar, geslacht, knvb_relatienummer,
      voorkeursvoet, voorkeursposities, foto_toestemming, foto_toestemming_datum, foto_toestemming_door)
    values (huidige_club(), ${p.voornaam}, ${p.tussenvoegsel}, ${p.achternaam}, ${p.geboortejaar}, ${p.geslacht},
      ${p.knvbRelatienummer}, ${p.voorkeursvoet ?? null}, ${lijstParam(p.voorkeursposities ?? [], "text")}, ${foto},
      ${foto === null ? null : sql`current_date`}, ${foto === null ? null : sql`huidig_staflid()`})
    returning id`);
  const id = r.rows[0]!.id;
  await log(db, { actie: "aangemaakt", objecttype: "speler", objectId: id, spelerId: id });
  return id;
}

// --- Beschikbaarheid (D4) -------------------------------------------------------------------------

const dag = (d: string, plus: number) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + plus);
  return t.toISOString().slice(0, 10);
};

/**
 * Zet een periode: overlappende perioden worden ingekort of gesplitst, zodat perioden nooit overlappen.
 * Beschikbaar maakt de periode leeg; na een einddatum is de speler vanzelf weer beschikbaar.
 */
async function zetBeschikbaarheid(
  db: Database,
  spelerId: string,
  p: { soort: (typeof BESCHIKBAARHEID_KEUZE)[number]; van: string; tot: string | null },
) {
  const overlap = await db.execute<Onbeschikbaar>(sql`
    select id, soort, van::text as van, tot::text as tot from beschikbaarheid
    where speler_id = ${spelerId}::uuid and van <= coalesce(${p.tot}::date, 'infinity'::date)
      and coalesce(tot, 'infinity'::date) >= ${p.van}::date
    for update`);
  const oud = overlap.rows.map(({ soort, van, tot }) => ({ soort, van, tot }));
  for (const o of overlap.rows) {
    await db.execute(sql`delete from beschikbaarheid where id = ${o.id}::uuid`);
    const delen: { van: string; tot: string | null }[] = [];
    if (o.van < p.van) delen.push({ van: o.van, tot: dag(p.van, -1) });
    if (p.tot !== null && (o.tot === null || o.tot > p.tot)) delen.push({ van: dag(p.tot, 1), tot: o.tot });
    for (const d of delen) {
      await db.execute(sql`
        insert into beschikbaarheid (club_id, speler_id, soort, van, tot)
        values (huidige_club(), ${spelerId}::uuid, ${o.soort}, ${d.van}::date, ${d.tot}::date)`);
    }
  }
  if (p.soort !== "beschikbaar") {
    await db.execute(sql`
      insert into beschikbaarheid (club_id, speler_id, soort, van, tot)
      values (huidige_club(), ${spelerId}::uuid, ${p.soort}, ${p.van}::date, ${p.tot}::date)`);
  }
  await log(db, {
    actie: "gewijzigd",
    objecttype: "beschikbaarheid",
    objectId: spelerId,
    spelerId,
    wijzigingen: [{ veld: "beschikbaarheid", oud, nieuw: { soort: p.soort, van: p.van, tot: p.tot } }],
  });
}

// --- Vertrekken -----------------------------------------------------------------------------------

/** Lopende lidmaatschappen in seizoenen die niet zijn afgesloten: die vervallen bij vertrek (S15). */
const lopendInOpenSeizoen = (spelerId: string) => sql`
  from teamlidmaatschap tl
  join seizoen z on z.club_id = tl.club_id and z.id = tl.seizoen_id and z.status <> 'afgesloten'
  where tl.speler_id = ${spelerId}::uuid and tl.beeindigd_op is null`;

async function vertrek(db: Database, s: Spelerrij, vertrekdatum: string) {
  if (s.status !== "actief") throw new ApiFout(409, "speler_niet_actief");
  const leden = await db.execute<{ id: string; team_id: string }>(sql`
    update teamlidmaatschap set beeindigd_op = greatest(current_date, begonnen_op), einde_reden = 'vertrokken'
    where id in (select tl.id ${lopendInOpenSeizoen(s.id)}) returning id, team_id`);
  for (const l of leden.rows) {
    await log(db, {
      actie: "gewijzigd",
      objecttype: "teamlidmaatschap",
      objectId: l.id,
      spelerId: s.id,
      wijzigingen: [{ veld: "eindeReden", oud: null, nieuw: "vertrokken" }],
    });
  }
  await db.execute(sql`update speler set status = 'vertrokken', vertrekdatum = ${vertrekdatum}::date, vertrokken_op = now() where id = ${s.id}::uuid`);
  await log(db, {
    actie: "gewijzigd",
    objecttype: "speler",
    objectId: s.id,
    spelerId: s.id,
    wijzigingen: [
      { veld: "status", oud: "actief", nieuw: "vertrokken" },
      { veld: "vertrekdatum", oud: null, nieuw: vertrekdatum },
    ],
  });
}

// --- Wijzigen: gedeeld door de routes en de MCP-koppeling (MCP-GEB-01) ------------------------------

/** Speler toevoegen, met controle op dubbel, team en bereik (S16). Ook voor de MCP-koppeling. */
export async function voegSpelerToe(db: Database, b: B, body: z.output<typeof spelerAanmaken>): Promise<{ id: string; seizoen: Seizoen }> {
  if (body.fotoToestemming !== null && !(await fotosToegestaan(db))) {
    throw veldFout("fotoToestemming", "ongeldig", "Profielfoto's van spelers staan uit bij deze club");
  }
  const doel = body.team ? await teamVoorWijzigen(db, b, body.team.teamId).catch(alsVeldfout("team.teamId")) : null;
  const seizoen = doel?.seizoen ?? (await seizoenVoorSpelers(db));
  if (!body.dubbelBevestigd) {
    const d = await dubbele(db, b, seizoen, body);
    if (d.length) {
      const naam = `${d[0]!.naam} uit ${d[0]!.geboortejaar}`;
      throw new ApiFout(409, "mogelijk_dubbel", { melding: `Er is al een speler ${naam}`, spelers: d });
    }
  }
  const id = await maakSpeler(db, body);
  await zetContacten(db, id, body.contacten);
  if (doel && body.team) {
    await voegSpelersToe(db, b, doel.team, doel.seizoen, [{ spelerId: id, type: body.team.type, rugnummer: body.team.rugnummer }]).catch(
      (f: unknown) => {
        throw herschrijfVeld(f, "spelers.0.", "team.");
      },
    );
  }
  await vereisBinnenBereik(db, b, seizoen, id);
  return { id, seizoen };
}

/** De actuele gegevens voor de melding dat iemand anders intussen iets wijzigde (B5). */
type Actueel = (s: Spelerrij, seizoen: Seizoen) => Promise<unknown>;

/** Spelergegevens wijzigen (S16). De aanroeper haalt een vervallen foto (fotoWeg) na de transactie uit de opslag. */
export async function wijzigSpeler(db: Database, b: B, spelerId: string, body: z.output<typeof spelerWijzigen>, actueel: Actueel) {
  const seizoen = await seizoenVoorSpelers(db);
  const s = await eenSpeler(db, b, seizoen, spelerId, true);
  if (s.status === "geanonimiseerd") throw new ApiFout(409, "geanonimiseerd");
  controleerVersie(s, body.versie, await actueel(s, seizoen));
  const { versie: _, contacten, fotoToestemming, ...velden } = body;
  let fotoWeg: string | null = null;
  const huidig = await db.execute<{ foto_toestemming: boolean | null; profielfoto: string | null }>(
    sql`select foto_toestemming, profielfoto from speler where id = ${s.id}::uuid`,
  );
  const oud = {
    voornaam: s.voornaam,
    tussenvoegsel: s.tussenvoegsel,
    achternaam: s.achternaam,
    geboortejaar: s.geboortejaar,
    geslacht: s.geslacht,
    knvbRelatienummer: s.knvbRelatienummer,
    voorkeursvoet: s.voorkeursvoet,
    voorkeursposities: s.voorkeursposities,
    fotoToestemming: huidig.rows[0]!.foto_toestemming,
  };
  if (fotoToestemming !== undefined && fotoToestemming !== oud.fotoToestemming && !(await fotosToegestaan(db))) {
    throw veldFout("fotoToestemming", "ongeldig", "Profielfoto's van spelers staan uit bij deze club");
  }
  const wijzigingen = verschillen(oud as Record<string, unknown>, { ...velden, fotoToestemming } as Record<string, unknown>);
  const n = { ...oud, ...Object.fromEntries(wijzigingen.map((w) => [w.veld, w.nieuw])) } as typeof oud;
  if (wijzigingen.length) {
    const foto = wijzigingen.some((w) => w.veld === "fotoToestemming");
    await db.execute(sql`
      update speler set voornaam = ${n.voornaam}, tussenvoegsel = ${n.tussenvoegsel}, achternaam = ${n.achternaam},
        geboortejaar = ${n.geboortejaar}, geslacht = ${n.geslacht}, knvb_relatienummer = ${n.knvbRelatienummer},
        voorkeursvoet = ${n.voorkeursvoet}, voorkeursposities = ${lijstParam(n.voorkeursposities, "text")}
        ${foto ? sql`, foto_toestemming = ${n.fotoToestemming}, foto_toestemming_datum = ${n.fotoToestemming === null ? null : sql`current_date`},
          foto_toestemming_door = ${n.fotoToestemming === null ? null : sql`huidig_staflid()`}` : sql``}
        ${foto && n.fotoToestemming !== true ? sql`, profielfoto = null` : sql``}
      where id = ${s.id}::uuid`);
    if (foto && n.fotoToestemming !== true) fotoWeg = huidig.rows[0]!.profielfoto;
  }
  if (contacten !== undefined) {
    const oudeContacten = await db.execute<Contact>(sql`
      select naam, relatie, email, telefoon from contactpersoon where speler_id = ${s.id}::uuid order by volgorde`);
    if (JSON.stringify(oudeContacten.rows) !== JSON.stringify(contacten)) {
      await zetContacten(db, s.id, contacten);
      await db.execute(sql`update speler set gewijzigd_op = now() where id = ${s.id}::uuid`);
      // Contactgegevens zelf komen niet in het logboek; alleen dat ze zijn gewijzigd.
      wijzigingen.push({ veld: "contacten", oud: oudeContacten.rows.length, nieuw: contacten.length });
    }
  }
  await log(db, { actie: "gewijzigd", objecttype: "speler", objectId: s.id, spelerId: s.id, wijzigingen });
  await vereisBinnenBereik(db, b, seizoen, s.id);
  return { oud: s, seizoen, wijzigingen, fotoWeg };
}

/** Op vertrokken zetten (S15). */
export async function zetVertrokken(db: Database, b: B, spelerId: string, body: z.output<typeof vertrekken>, actueel: Actueel) {
  const seizoen = await seizoenVoorSpelers(db);
  const s = await eenSpeler(db, b, seizoen, spelerId, true);
  controleerVersie(s, body.versie, await actueel(s, seizoen));
  await vertrek(db, s, body.vertrekdatum);
  return { oud: s, seizoen };
}

/** Een vertrokken speler terugzetten (S15, D3). */
export async function zetTerug(db: Database, b: B, spelerId: string, versie: string, actueel: Actueel) {
  const seizoen = await seizoenVoorSpelers(db);
  const s = await eenSpeler(db, b, seizoen, spelerId, true);
  controleerVersie(s, versie, await actueel(s, seizoen));
  if (s.status !== "vertrokken") throw new ApiFout(409, "niet_vertrokken", { melding: "Deze speler is niet vertrokken" });
  await db.execute(sql`update speler set status = 'actief', vertrekdatum = null, vertrokken_op = null where id = ${s.id}::uuid`);
  await log(db, {
    actie: "gewijzigd",
    objecttype: "speler",
    objectId: s.id,
    spelerId: s.id,
    wijzigingen: [
      { veld: "status", oud: "vertrokken", nieuw: "actief" },
      { veld: "vertrekdatum", oud: s.vertrekdatum, nieuw: null },
    ],
  });
  return { oud: s, seizoen };
}

// --- Export ---------------------------------------------------------------------------------------

const csvVeld = (v: unknown) => {
  const t = v === null || v === undefined ? "" : String(v);
  // Ook tegen formules in een spreadsheet: een veld dat begint met = + - @ krijgt een apostrof.
  const veilig = /^[=+\-@]/.test(t) ? `'${t}` : t;
  return /[";\n\r]/.test(veilig) ? `"${veilig.replaceAll('"', '""')}"` : veilig;
};

const VOET: Record<string, string> = { links: "Links", rechts: "Rechts", beide: "Beide" };
const BESCHIKBAAR: Record<string, string> = { geblesseerd: "Geblesseerd", geschorst: "Geschorst", afwezig: "Afwezig" };

/** De kolommen van S14 (de lijst), zonder contactgegevens. Puntkomma als scheidingsteken, voor Excel in het Nederlands. */
function csvVan(rijen: ReturnType<typeof rijVan>[]): string {
  const kop = ["Achternaam", "Tussenvoegsel", "Voornaam", "Geboortejaar", "Leeftijdscategorie", "Team(s)", "Rugnummer", "Posities", "Voorkeursvoet", "Beschikbaarheid", "KNVB-relatienummer"];
  const regels = rijen.map((r) => {
    const vast = r.teams.find((t) => t.type === "vast");
    return [
      r.achternaam,
      r.tussenvoegsel,
      r.voornaam,
      r.geboortejaar,
      r.leeftijdscategorie,
      r.teams.map((t) => `${t.naam} (${t.type})`).join(", "),
      vast?.rugnummer ?? "",
      r.voorkeursposities.join(", "),
      r.voorkeursvoet ? VOET[r.voorkeursvoet] : "",
      r.onbeschikbaar ? `${BESCHIKBAAR[r.onbeschikbaar.soort]}${r.onbeschikbaar.tot ? ` t/m ${r.onbeschikbaar.tot}` : ""}` : "Beschikbaar",
      r.knvbRelatienummer,
    ].map(csvVeld).join(";");
  });
  return `﻿${[kop.join(";"), ...regels].join("\r\n")}\r\n`;
}

export async function spelerroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  const r = app.withTypeProvider<ZodTypeProvider>();

  r.get(
    "/spelers",
    {
      config: { actie: "speler.inzien" },
      schema: { tags, summary: "Spelers per tabblad binnen het bereik, met teams, beschikbaarheid en signalen (S14)", params: clubParams, querystring: spelersQuery, response: { 200: spelersAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await seizoenVoorSpelers(db, req.query.seizoen);
        const filter =
          req.query.tabblad === "vertrokken"
            ? sql`sp.status = 'vertrokken'`
            : req.query.tabblad === "zonder_team"
              ? sql`sp.status = 'actief' and ${zonderVast(seizoen.id)}`
              : sql`sp.status = 'actief'`;
        const items = (await leesSpelers(db, b, seizoen, filter)).map((s) => rijVan(s, seizoen));
        const t = await db.execute<{ actief: number; zonder_team: number; vertrokken: number }>(sql`
          select count(*) filter (where sp.status = 'actief')::int as actief,
            count(*) filter (where sp.status = 'actief' and ${zonderVast(seizoen.id)})::int as zonder_team,
            count(*) filter (where sp.status = 'vertrokken')::int as vertrokken
          from speler sp where ${spelerBinnenBereik(b, seizoen, "sp")}`);
        const tel = t.rows[0]!;
        return { seizoen: seizoenKort(seizoen), items, tellers: { actief: tel.actief, zonderTeam: tel.zonder_team, vertrokken: tel.vertrokken } };
      }),
  );

  r.post(
    "/spelers/dubbel",
    {
      config: { actie: "speler.aanmaken" },
      schema: { tags, summary: "Controle op mogelijk dubbele spelers, per rij (S16, S24)", params: clubParams, body: dubbelControle, response: { 200: dubbelControleAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await seizoenVoorSpelers(db);
        const rijen = [];
        for (const [index, rij] of req.body.rijen.entries()) {
          const spelers = await dubbele(db, req.beheer!, seizoen, rij);
          if (spelers.length) rijen.push({ index, spelers });
        }
        return { rijen };
      }),
  );

  r.post(
    "/spelers",
    {
      config: { actie: "speler.aanmaken" },
      schema: { tags, summary: "Speler toevoegen, optioneel met team, kenmerken, contacten en toestemming (S16)", params: clubParams, body: spelerAanmaken, response: { 201: spelerDetail } },
    },
    async (req, reply) => {
      const detail = await inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { id, seizoen } = await voegSpelerToe(db, b, req.body);
        return actueelDetail(opslag, db, b, seizoen, id);
      });
      void reply.code(201);
      return detail;
    },
  );

  r.post(
    "/spelers/meerdere",
    {
      config: { actie: "speler.aanmaken" },
      schema: { tags, summary: "Meerdere spelers in één keer toevoegen; rijen met fouten blijven staan (S24)", params: clubParams, body: meerdereSpelers, response: { 200: meerdereSpelersAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const opgeslagen: { index: number; spelerId: string }[] = [];
        const fouten: { index: number; velden: Veldfout[] }[] = [];
        const teams = new Map<string, Awaited<ReturnType<typeof teamVoorWijzigen>> | null>();
        const teamVan = async (teamId: string) => {
          if (!teams.has(teamId)) teams.set(teamId, await teamVoorWijzigen(db, b, teamId).catch(() => null));
          return teams.get(teamId)!;
        };
        if (req.body.teamId && !(await teamVan(req.body.teamId))) throw veldFout("teamId", "onbekend", "Dit team bestaat niet (meer) of is gearchiveerd");
        const standaard = await seizoenVoorSpelers(db);
        for (const [index, ruw] of req.body.rijen.entries()) {
          const p = invoerrij.safeParse(ruw);
          if (!p.success) {
            fouten.push({ index, velden: veldfoutenUitZod(p.error.issues) });
            continue;
          }
          const rij = p.data;
          const teamId = rij.teamId ?? req.body.teamId;
          const doel = teamId ? await teamVan(teamId) : null;
          if (teamId && !doel) {
            fouten.push({ index, velden: [veldfout("teamId", "onbekend", "Dit team bestaat niet (meer) of is gearchiveerd")] });
            continue;
          }
          try {
            // Elke rij in een eigen savepoint: een fout in één rij laat de andere rijen staan.
            const id = await metSavepoint(db, async () => {
              const id = await maakSpeler(db, rij);
              if (doel) await voegSpelersToe(db, b, doel.team, doel.seizoen, [{ spelerId: id, type: "vast", rugnummer: null }]);
              await vereisBinnenBereik(db, b, doel?.seizoen ?? standaard, id);
              return id;
            });
            opgeslagen.push({ index, spelerId: id });
          } catch (f) {
            const a = f instanceof ApiFout ? f : vertaalPgFout(f);
            if (!a) throw f;
            const velden = (a.extra.velden ?? [veldfout("(rij)", "ongeldig", a.message)]).map((v) =>
              v.veld.startsWith("spelers.0.") ? { ...v, veld: "teamId" } : v,
            );
            fouten.push({ index, velden });
          }
        }
        return { opgeslagen, fouten };
      }),
  );

  r.post(
    "/spelers/beschikbaarheid",
    {
      config: { actie: "speler.beschikbaarheid" },
      schema: { tags, summary: "Beschikbaarheid van meerdere spelers wijzigen (S14 actiebalk)", params: clubParams, body: beschikbaarheidVoorMeer, response: { 200: aantalAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await seizoenVoorSpelers(db);
        const { spelerIds, ...p } = req.body;
        const spelers = await leesSpelers(db, b, seizoen, sql`sp.id = any(${lijstParam(spelerIds, "uuid")}) and sp.status = 'actief'`, true);
        if (spelers.length !== new Set(spelerIds).size) throw veldFout("spelerIds", "onbekend", "Niet alle spelers bestaan (nog) of zijn actief");
        for (const s of spelers) await zetBeschikbaarheid(db, s.id, p);
        return { aantal: spelers.length };
      }),
  );

  r.post(
    "/spelers/vertrekken",
    {
      config: { actie: "speler.vertrekken" },
      schema: { tags, summary: "Meerdere spelers op vertrokken zetten (S14 actiebalk)", params: clubParams, body: vertrekkenVoorMeer, response: { 200: aantalAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await seizoenVoorSpelers(db);
        const spelers = await leesSpelers(db, req.beheer!, seizoen, sql`sp.id = any(${lijstParam(req.body.spelerIds, "uuid")}) and sp.status = 'actief'`, true);
        if (spelers.length !== new Set(req.body.spelerIds).size) throw veldFout("spelerIds", "onbekend", "Niet alle spelers bestaan (nog) of zijn actief");
        for (const s of spelers) await vertrek(db, s, req.body.vertrekdatum);
        return { aantal: spelers.length };
      }),
  );

  r.post(
    "/spelers/export",
    {
      config: { actie: "speler.exporteren" },
      schema: { tags, summary: "Gekozen spelers exporteren als CSV, met de kolommen van de lijst (S14)", params: clubParams, body: spelerExport, response: { 200: z.string() } },
    },
    async (req, reply) => {
      const csv = await inClub(pool, req, async (db) => {
        const seizoen = await seizoenVoorSpelers(db, req.body.seizoen);
        const spelers = await leesSpelers(db, req.beheer!, seizoen, sql`sp.id = any(${lijstParam(req.body.spelerIds, "uuid")}) and sp.status <> 'geanonimiseerd'`);
        if (spelers.length !== new Set(req.body.spelerIds).size) throw veldFout("spelerIds", "onbekend", "Niet alle spelers bestaan (nog)");
        for (const s of spelers) await log(db, { actie: "geexporteerd", objecttype: "speler", objectId: s.id, spelerId: s.id });
        return csvVan(spelers.map((s) => rijVan(s, seizoen)));
      });
      void reply
        .header("content-type", "text/csv; charset=utf-8")
        .header("content-disposition", `attachment; filename="spelers.csv"`);
      return csv;
    },
  );

  r.get(
    "/spelers/:spelerId",
    {
      config: { actie: "speler.inzien" },
      schema: { tags, summary: "Spelerdetail met teams, contacten, beschikbaarheid en historie (S15)", params: spelerParams, querystring: z.object({ seizoen: z.uuid().optional() }), response: { 200: spelerDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => actueelDetail(opslag, db, req.beheer!, await seizoenVoorSpelers(db, req.query.seizoen), req.params.spelerId)),
  );

  r.patch(
    "/spelers/:spelerId",
    {
      config: { actie: "speler.wijzigen" },
      schema: { tags, summary: "Spelergegevens wijzigen (S16 bewerken)", params: spelerParams, body: spelerWijzigen, response: { 200: spelerDetail } },
    },
    async (req) => {
      // Toestemming ingetrokken: de foto gaat na het opslaan ook uit de bucket (B6f).
      let fotoWeg: string | null = null;
      const detail = await inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const r = await wijzigSpeler(db, b, req.params.spelerId, req.body, (s, seizoen) => detailVan(opslag, db, b, seizoen, s));
        fotoWeg = r.fotoWeg;
        return actueelDetail(opslag, db, b, r.seizoen, req.params.spelerId);
      });
      await verwijderStil(opslag, fotoWeg, (f) => req.log.warn({ err: f }, "Profielfoto niet verwijderd"));
      return detail;
    },
  );

  // --- Profielfoto (B6): PNG of JPG tot 2 MB; 400 × 400 px in zwart-wit ----------------------------
  const zetProfielfoto = (req: FastifyRequest<{ Params: { clubId: string; spelerId: string } }>, sleutel: string | null) =>
    inClub(pool, req, async (db) => {
      const b = req.beheer!;
      const seizoen = await seizoenVoorSpelers(db);
      const s = await eenSpeler(db, b, seizoen, req.params.spelerId, true);
      const huidig = await db.execute<{ foto_toestemming: boolean | null; profielfoto: string | null }>(
        sql`select foto_toestemming, profielfoto from speler where id = ${s.id}::uuid`,
      );
      const { foto_toestemming, profielfoto: oud } = huidig.rows[0]!;
      if (sleutel) {
        // 4.6: alleen als de club foto's toestaat en de toestemming is vastgelegd.
        if (s.status !== "actief") throw new ApiFout(409, "speler_niet_actief");
        if (!(await fotosToegestaan(db))) throw new ApiFout(409, "fotos_uit");
        if (foto_toestemming !== true) throw new ApiFout(409, "geen_toestemming");
      }
      if (oud !== sleutel) {
        await db.execute(sql`update speler set profielfoto = ${sleutel} where id = ${s.id}::uuid`);
        await log(db, {
          actie: "gewijzigd",
          objecttype: "speler",
          objectId: s.id,
          spelerId: s.id,
          wijzigingen: [{ veld: "profielfoto", oud: oud ? "foto" : null, nieuw: sleutel ? "nieuwe foto" : null }],
        });
      }
      return { antwoord: await actueelDetail(opslag, db, b, seizoen, s.id), oud };
    });

  r.put(
    "/spelers/:spelerId/profielfoto",
    {
      config: { actie: "speler.wijzigen" },
      bodyLimit: MAX_BESTAND.profielfoto,
      schema: {
        tags,
        summary: "Profielfoto uploaden (S16): ruwe inhoud als image/png of image/jpeg, met het uitsnedevak in de query",
        params: spelerParams,
        querystring: uitsnedeQuery,
        response: { 200: spelerDetail },
      },
    },
    async (req) => {
      const { x, y, grootte } = req.query;
      const beeld = await verwerkProfielfoto(ruweInhoud(req), grootte === undefined ? undefined : { x: x!, y: y!, grootte });
      const sleutel = bestandssleutel(req.params.clubId, `spelers/${req.params.spelerId}`, beeld.extensie);
      return vervangBestand(opslag, req, { sleutel, beeld }, () => zetProfielfoto(req, sleutel));
    },
  );

  r.delete(
    "/spelers/:spelerId/profielfoto",
    {
      config: { actie: "speler.wijzigen" },
      schema: { tags, summary: "Profielfoto verwijderen; het bestand gaat direct weg (B6f)", params: spelerParams, response: { 200: spelerDetail } },
    },
    async (req) => vervangBestand(opslag, req, null, () => zetProfielfoto(req, null)),
  );

  r.post(
    "/spelers/:spelerId/beschikbaarheid",
    {
      config: { actie: "speler.beschikbaarheid" },
      schema: { tags, summary: "Beschikbaarheid wijzigen: beschikbaar, geblesseerd, geschorst of afwezig, met periode (S15, D4)", params: spelerParams, body: beschikbaarheidWijzigen, response: { 200: spelerDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await seizoenVoorSpelers(db);
        const s = await eenSpeler(db, b, seizoen, req.params.spelerId, true);
        if (s.status !== "actief") throw new ApiFout(409, "speler_niet_actief");
        await zetBeschikbaarheid(db, s.id, req.body);
        return actueelDetail(opslag, db, b, seizoen, s.id);
      }),
  );

  r.post(
    "/spelers/:spelerId/team",
    {
      config: { actie: "speler.koppelen" },
      schema: { tags, summary: "Naar ander team: een nieuwe vaste selectie vervangt de oude, invallers komen erbij (S15)", params: spelerParams, body: teamkeuze, response: { 200: spelerDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const doel = await teamVoorWijzigen(db, b, req.body.teamId).catch(alsVeldfout("teamId"));
        const s = await eenSpeler(db, b, doel.seizoen, req.params.spelerId, true);
        if (s.status !== "actief") throw new ApiFout(409, "speler_niet_actief");
        await voegSpelersToe(db, b, doel.team, doel.seizoen, [{ spelerId: s.id, type: req.body.type, rugnummer: req.body.rugnummer }]).catch(
          (f: unknown) => {
            throw herschrijfVeld(f, "spelers.0.", "");
          },
        );
        return actueelDetail(opslag, db, b, doel.seizoen, s.id);
      }),
  );

  r.get(
    "/spelers/:spelerId/vertrekken",
    {
      config: { actie: "speler.vertrekken" },
      schema: {
        tags,
        summary: "Gevolgen van op vertrokken zetten, voor de bevestiging (S15)",
        params: spelerParams,
        querystring: z.object({ vertrekdatum: z.iso.date().optional() }),
        response: { 200: vertrekGevolgen },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await seizoenVoorSpelers(db);
        const s = await eenSpeler(db, req.beheer!, seizoen, req.params.spelerId);
        const lijst = await db.execute<Teamnaamrij & { teamId: string; type: (typeof LIDMAATSCHAP_TYPE)[number] }>(sql`
          select t.id as "teamId", tl.type, t.categorie, t.leeftijdsklasse, t.volgnummer, v.naam as veteranencategorie_naam
          from teamlidmaatschap tl
          join seizoen z on z.club_id = tl.club_id and z.id = tl.seizoen_id and z.status <> 'afgesloten'
          join team t on t.club_id = tl.club_id and t.id = tl.team_id
          left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
          where tl.speler_id = ${s.id}::uuid and tl.beeindigd_op is null
          order by z.startdatum, (tl.type = 'vast') desc`);
        const termijn = await db.execute<{ tot: string }>(sql`
          select (${req.query.vertrekdatum ?? null}::date + make_interval(months => bewaartermijn_seizoenen * 12))::date::text as tot
          from club where id = huidige_club()`);
        const vandaag = await db.execute<{ tot: string }>(sql`
          select (current_date + make_interval(months => bewaartermijn_seizoenen * 12))::date::text as tot from club where id = huidige_club()`);
        return {
          teams: lijst.rows.map((t) => ({ teamId: t.teamId, naam: naamVan(t), type: t.type })),
          bewaartermijnTot: req.query.vertrekdatum ? termijn.rows[0]!.tot : vandaag.rows[0]!.tot,
        };
      }),
  );

  r.post(
    "/spelers/:spelerId/vertrekken",
    {
      config: { actie: "speler.vertrekken" },
      schema: { tags, summary: "Op vertrokken zetten: lidmaatschappen in open seizoenen vervallen, de bewaartermijn start (S15)", params: spelerParams, body: vertrekken, response: { 200: spelerDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { seizoen } = await zetVertrokken(db, b, req.params.spelerId, req.body, (s, seizoen) => detailVan(opslag, db, b, seizoen, s));
        return actueelDetail(opslag, db, b, seizoen, req.params.spelerId);
      }),
  );

  r.post(
    "/spelers/:spelerId/terugzetten",
    {
      config: { actie: "speler.vertrekken" },
      schema: { tags, summary: "Vertrokken speler terugzetten naar actief; hij komt bij Zonder team (S15, D3)", params: spelerParams, body: terugzetten, response: { 200: spelerDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { seizoen } = await zetTerug(db, b, req.params.spelerId, req.body.versie, (s, seizoen) => detailVan(opslag, db, b, seizoen, s));
        return actueelDetail(opslag, db, b, seizoen, req.params.spelerId);
      }),
  );

}

/** Een onbekend of gearchiveerd team in de invoer is een veldfout, geen 404 van de hele pagina. */
function alsVeldfout(veld: string) {
  return (f: unknown): never => {
    if (f instanceof ApiFout && (f.status === 404 || f.fout === "team_gearchiveerd")) {
      throw veldFout(veld, "onbekend", "Dit team bestaat niet (meer) of is gearchiveerd");
    }
    throw f;
  };
}

/** Veldnamen uit voegSpelersToe (spelers.0.rugnummer) omzetten naar die van dit verzoek. */
function herschrijfVeld(f: unknown, van: string, naar: string): unknown {
  if (f instanceof ApiFout && f.extra.velden) {
    f.extra.velden = f.extra.velden.map((v) => (v.veld.startsWith(van) ? { ...v, veld: naar + v.veld.slice(van.length) } : v));
  }
  return f;
}
