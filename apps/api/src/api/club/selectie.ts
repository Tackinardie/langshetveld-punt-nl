/**
 * De selectie van een team (S12) en Spelers aan team toevoegen (S25). Een technisch coördinator mag dit
 * binnen zijn bereik (speler.koppelen). Besluit B8: hij ziet spelers in teams binnen zijn bereik en
 * spelers zonder vaste selectie uit zijn leeftijdsgroepen; een speler die vast speelt in een team buiten
 * zijn bereik verplaatst alleen de clubbeheerder (of een coördinator met beide lichtingen).
 *
 * Teamlidmaatschappen worden beëindigd, niet verwijderd (D3); een speler heeft per seizoen hooguit één
 * vaste selectie en een rugnummer is uniek binnen het team.
 */
import {
  kandidatenAntwoord,
  kandidatenQuery,
  selectieAntwoord,
  selectiespelerWijzigen,
  spelerPastBijTeam,
  spelersToevoegen,
  spelersUitTeam,
  spelersVerplaatsen,
  teamDetail,
  type Geslacht,
  type Teamcategorie,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type pg from "pg";
import { z } from "zod";
import type { Database } from "../../db/verbinding.js";
import { inClub, spelerBinnenBereik, teamBinnenBereik, type Beheercontext } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { kiesSeizoen, type Seizoen } from "../seizoen.js";
import { lijstParam } from "../sqlhulp.js";
import { naamVan, type Teamnaamrij } from "../teamnaam.js";
import { controleerVersie, verschillen } from "../versie.js";
import { clubParams } from "./params.js";
import { actueelDetail, detailVan, leesTeam, teamVoorWijzigen, type Teamrij } from "./teamdetail.js";

const tags = ["Teams"];
const teamParams = clubParams.extend({ teamId: z.uuid() });
const spelerParams = teamParams.extend({ spelerId: z.uuid() });

type Toevoeging = { spelerId: string; type: "vast" | "invaller"; rugnummer: number | null };
type Verhuizing = { spelerId: string; vanTeam: { id: string; naam: string } };
type B = Pick<Beheercontext, "heleClub">;

/** De lopende vaste selectie van spelers in een seizoen, met of het team binnen het bereik valt. */
async function vasteTeams(db: Database, b: B, seizoenId: string, spelerIds: string[]) {
  const r = await db.execute<Teamnaamrij & { id: string; lid_id: string; speler_id: string; rugnummer: number | null; binnen: boolean }>(sql`
    select tl.id as lid_id, tl.speler_id, tl.rugnummer, t.id, t.categorie, t.leeftijdsklasse, t.volgnummer,
      v.naam as veteranencategorie_naam, ${teamBinnenBereik(b)} as binnen
    from teamlidmaatschap tl
    join team t on t.club_id = tl.club_id and t.id = tl.team_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where tl.speler_id = any(${lijstParam(spelerIds, "uuid")}) and tl.seizoen_id = ${seizoenId}::uuid
      and tl.type = 'vast' and tl.beeindigd_op is null
    for update of tl`);
  return new Map(r.rows.map((x) => [x.speler_id, x]));
}

const VERPLAATSEN_BUITEN_BEREIK =
  "Deze speler speelt vast in een team buiten je bereik. Vraag de clubbeheerder om hem te verplaatsen.";

async function beeindig(db: Database, lidId: string, spelerId: string, reden: "verplaatst" | "uit_team_gehaald", teamnaam: string) {
  await db.execute(sql`
    update teamlidmaatschap set beeindigd_op = greatest(current_date, begonnen_op), einde_reden = ${reden}
    where id = ${lidId}::uuid`);
  await log(db, {
    actie: "gewijzigd",
    objecttype: "teamlidmaatschap",
    objectId: lidId,
    objectnaam: teamnaam,
    spelerId,
    wijzigingen: [{ veld: "eindeReden", oud: null, nieuw: reden }],
  });
}

/**
 * Voegt spelers toe aan een team (S25, S13 stap 03). Een speler die als vast wordt toegevoegd en elders
 * vast speelt, verhuist. Gebruikt door de selectie en door Team toevoegen.
 */
export async function voegSpelersToe(db: Database, b: B, team: Teamrij, seizoen: Seizoen, spelers: Toevoeging[]): Promise<Verhuizing[]> {
  const ids = spelers.map((s) => s.spelerId);
  const dubbel = ids.findIndex((id, i) => ids.indexOf(id) !== i);
  if (dubbel >= 0) throw veldFout(`spelers.${dubbel}.spelerId`, "bestaat_al", "Deze speler staat er twee keer in");

  const bekend = await db.execute<{ id: string; in_team: boolean }>(sql`
    select sp.id, exists (select 1 from teamlidmaatschap tl where tl.team_id = ${team.id}::uuid
      and tl.speler_id = sp.id and tl.beeindigd_op is null) as in_team
    from speler sp
    where sp.id = any(${lijstParam(ids, "uuid")}) and sp.status = 'actief' and ${spelerBinnenBereik(b, seizoen, "sp")}`);
  const gevonden = new Map(bekend.rows.map((x) => [x.id, x]));
  spelers.forEach((s, i) => {
    const g = gevonden.get(s.spelerId);
    if (!g) throw veldFout(`spelers.${i}.spelerId`, "onbekend", "Deze speler bestaat niet (meer)");
    if (g.in_team) throw veldFout(`spelers.${i}.spelerId`, "bestaat_al", "Deze speler zit al in het team");
  });

  const bezet = await db.execute<{ rugnummer: number }>(sql`
    select rugnummer from teamlidmaatschap where team_id = ${team.id}::uuid and beeindigd_op is null and rugnummer is not null`);
  const nummers = new Set(bezet.rows.map((x) => x.rugnummer));
  spelers.forEach((s, i) => {
    if (s.rugnummer === null) return;
    if (nummers.has(s.rugnummer)) {
      throw veldFout(`spelers.${i}.rugnummer`, "bestaat_al", `Rugnummer ${s.rugnummer} is al vergeven in dit team`);
    }
    nummers.add(s.rugnummer);
  });

  const naam = naamVan(team);
  const vast = await vasteTeams(db, b, seizoen.id, spelers.filter((s) => s.type === "vast").map((s) => s.spelerId));
  const verhuisd: Verhuizing[] = [];
  for (const s of spelers) {
    const elders = s.type === "vast" ? vast.get(s.spelerId) : undefined;
    if (elders) {
      if (!elders.binnen) throw new ApiFout(403, "buiten_bereik", { melding: VERPLAATSEN_BUITEN_BEREIK, spelerId: s.spelerId });
      await beeindig(db, elders.lid_id, s.spelerId, "verplaatst", naamVan(elders));
      verhuisd.push({ spelerId: s.spelerId, vanTeam: { id: elders.id, naam: naamVan(elders) } });
    }
    const n = await db.execute<{ id: string }>(sql`
      insert into teamlidmaatschap (club_id, team_id, seizoen_id, speler_id, type, rugnummer)
      values (huidige_club(), ${team.id}::uuid, ${seizoen.id}::uuid, ${s.spelerId}::uuid, ${s.type}, ${s.rugnummer})
      returning id`);
    await log(db, { actie: "aangemaakt", objecttype: "teamlidmaatschap", objectId: n.rows[0]!.id, objectnaam: naam, spelerId: s.spelerId });
  }
  return verhuisd;
}

type Lidrij = { id: string; speler_id: string; type: "vast" | "invaller"; rugnummer: number | null; versie: string };

/** Lopende lidmaatschappen van spelers in het team; een onbekende speler geeft een veldfout. */
async function ledenInTeam(db: Database, teamId: string, spelerIds: string[], veld: string): Promise<Lidrij[]> {
  const dubbel = spelerIds.findIndex((id, i) => spelerIds.indexOf(id) !== i);
  if (dubbel >= 0) throw veldFout(`${veld}.${dubbel}`, "bestaat_al", "Deze speler staat er twee keer in");
  const r = await db.execute<Lidrij>(sql`
    select id, speler_id, type, rugnummer, ((extract(epoch from gewijzigd_op) * 1000000)::bigint)::text as versie
    from teamlidmaatschap
    where team_id = ${teamId}::uuid and speler_id = any(${lijstParam(spelerIds, "uuid")}) and beeindigd_op is null
    for update`);
  const per = new Map(r.rows.map((x) => [x.speler_id, x]));
  const i = spelerIds.findIndex((id) => !per.has(id));
  if (i >= 0) throw veldFout(`${veld}.${i}`, "onbekend", "Deze speler zit niet (meer) in het team");
  return spelerIds.map((id) => per.get(id)!);
}

/** Vast of invaller en het rugnummer wijzigen (S12). Ook voor de MCP-koppeling. */
export async function wijzigSelectiespeler(db: Database, b: B, teamId: string, spelerId: string, body: z.output<typeof selectiespelerWijzigen>) {
  const { team, seizoen } = await teamVoorWijzigen(db, b, teamId);
  const [lid] = await ledenInTeam(db, team.id, [spelerId], "spelerId");
  if (!lid) throw nietGevonden();
  controleerVersie(lid, body.versie, await detailVan(db, team, seizoen));
  const type = body.type ?? lid.type;
  const rugnummer = body.rugnummer !== undefined ? body.rugnummer : lid.rugnummer;
  const verhuisd: Verhuizing[] = [];
  if (type === "vast" && lid.type === "invaller") {
    const elders = (await vasteTeams(db, b, seizoen.id, [lid.speler_id])).get(lid.speler_id);
    if (elders) {
      if (!elders.binnen) throw new ApiFout(403, "buiten_bereik", { melding: VERPLAATSEN_BUITEN_BEREIK });
      await beeindig(db, elders.lid_id, lid.speler_id, "verplaatst", naamVan(elders));
      verhuisd.push({ spelerId: lid.speler_id, vanTeam: { id: elders.id, naam: naamVan(elders) } });
    }
  }
  if (rugnummer !== null && rugnummer !== lid.rugnummer) {
    const bezet = await db.execute(sql`
      select 1 from teamlidmaatschap where team_id = ${team.id}::uuid and beeindigd_op is null
        and rugnummer = ${rugnummer} and id <> ${lid.id}::uuid`);
    if (bezet.rows.length) throw veldFout("rugnummer", "bestaat_al", `Rugnummer ${rugnummer} is al vergeven in dit team`);
  }
  const wijzigingen = verschillen({ type: lid.type, rugnummer: lid.rugnummer }, { type, rugnummer });
  if (wijzigingen.length) {
    await db.execute(sql`update teamlidmaatschap set type = ${type}, rugnummer = ${rugnummer} where id = ${lid.id}::uuid`);
    await log(db, { actie: "gewijzigd", objecttype: "teamlidmaatschap", objectId: lid.id, objectnaam: naamVan(team), spelerId: lid.speler_id, wijzigingen });
  }
  return { team, seizoen, oud: lid, nieuw: { type, rugnummer }, verhuisd };
}

/** Spelers uit het team halen; ze blijven speler van de club (S12). Ook voor de MCP-koppeling. */
export async function haalUitTeam(db: Database, b: B, teamId: string, spelerIds: string[]) {
  const { team, seizoen } = await teamVoorWijzigen(db, b, teamId);
  const leden = await ledenInTeam(db, team.id, spelerIds, "spelerIds");
  for (const l of leden) await beeindig(db, l.id, l.speler_id, "uit_team_gehaald", naamVan(team));
  return { team, seizoen, leden };
}

type Kandidaatrij = {
  id: string;
  voornaam: string | null;
  tussenvoegsel: string | null;
  achternaam: string | null;
  geboortejaar: number;
  geslacht: Geslacht | null;
  team_id: string | null;
  team_type: "vast" | "invaller" | null;
  categorie: Teamcategorie | null;
  leeftijdsklasse: number | null;
  volgnummer: number | null;
  veteranencategorie_naam: string | null;
};

const GROEP = { zonder_team: 0, invaller_elders: 1, vast_elders: 2 } as const;

export async function selectieroutes(app: FastifyInstance, pool: pg.Pool) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const koppelen = { actie: "speler.koppelen" } as const;

  r.get(
    "/teams/kandidaten",
    {
      config: koppelen,
      schema: {
        tags,
        summary: "Spelers om aan een team toe te voegen, met het standaardfilter op geboortejaar en geslacht (S25, S13 stap 03)",
        params: clubParams,
        querystring: kandidatenQuery,
        response: { 200: kandidatenAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const q = req.query;
        const team = q.team ? await leesTeam(db, b, q.team) : null;
        const seizoen = await kiesSeizoen(db, team?.seizoen_id ?? q.seizoen);
        const doel = team
          ? { categorie: team.categorie, leeftijdsklasse: team.leeftijdsklasse }
          : q.categorie
            ? { categorie: q.categorie, leeftijdsklasse: q.leeftijdsklasse ?? null }
            : null;
        const k = await db.execute<Kandidaatrij>(sql`
          select sp.id, sp.voornaam, sp.tussenvoegsel, sp.achternaam, sp.geboortejaar, sp.geslacht,
            h.team_id, h.type as team_type, h.categorie, h.leeftijdsklasse, h.volgnummer, h.veteranencategorie_naam
          from speler sp
          left join lateral (
            select tl.team_id, tl.type, t.categorie, t.leeftijdsklasse, t.volgnummer, v.naam as veteranencategorie_naam
            from teamlidmaatschap tl
            join team t on t.club_id = tl.club_id and t.id = tl.team_id
            left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
            where tl.speler_id = sp.id and tl.seizoen_id = ${seizoen.id}::uuid and tl.beeindigd_op is null
              ${team ? sql`and tl.team_id <> ${team.id}::uuid` : sql``}
            order by (tl.type = 'vast') desc, t.categorie, t.leeftijdsklasse, t.volgnummer
            limit 1) h on true
          where sp.status = 'actief' and ${spelerBinnenBereik(b, seizoen, "sp")}
            ${team ? sql`and not exists (select 1 from teamlidmaatschap x where x.team_id = ${team.id}::uuid and x.speler_id = sp.id and x.beeindigd_op is null)` : sql``}
          order by sp.achternaam, sp.voornaam, sp.id`);
        const items = k.rows.map((x) => ({
          spelerId: x.id,
          voornaam: x.voornaam,
          tussenvoegsel: x.tussenvoegsel,
          achternaam: x.achternaam,
          geboortejaar: x.geboortejaar,
          geslacht: x.geslacht,
          groep: x.team_type === "vast" ? ("vast_elders" as const) : x.team_type === "invaller" ? ("invaller_elders" as const) : ("zonder_team" as const),
          huidigTeam: x.team_id ? { id: x.team_id, naam: naamVan(x as Teamnaamrij) } : null,
          past: doel ? spelerPastBijTeam(x, doel, seizoen.naam) : true,
        }));
        items.sort((a, c) => GROEP[a.groep] - GROEP[c.groep]);
        return { items };
      }),
  );

  r.post(
    "/teams/:teamId/spelers",
    {
      config: koppelen,
      schema: { tags, summary: "Spelers aan het team toevoegen; vaste spelers uit een ander team verhuizen (S25)", params: teamParams, body: spelersToevoegen, response: { 200: selectieAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { team, seizoen } = await teamVoorWijzigen(db, b, req.params.teamId);
        const verhuisd = await voegSpelersToe(db, b, team, seizoen, req.body.spelers);
        return { team: await actueelDetail(db, b, team.id, seizoen), verhuisd };
      }),
  );

  r.patch(
    "/teams/:teamId/spelers/:spelerId",
    {
      config: koppelen,
      schema: { tags, summary: "Vast of invaller en rugnummer van een speler in het team wijzigen (S12)", params: spelerParams, body: selectiespelerWijzigen, response: { 200: selectieAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { team, seizoen, verhuisd } = await wijzigSelectiespeler(db, b, req.params.teamId, req.params.spelerId, req.body);
        return { team: await actueelDetail(db, b, team.id, seizoen), verhuisd };
      }),
  );

  r.post(
    "/teams/:teamId/spelers/uit-team",
    {
      config: koppelen,
      schema: { tags, summary: "Spelers uit het team halen; ze blijven speler van de club (S12)", params: teamParams, body: spelersUitTeam, response: { 200: teamDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { team, seizoen } = await haalUitTeam(db, b, req.params.teamId, req.body.spelerIds);
        return actueelDetail(db, b, team.id, seizoen);
      }),
  );

  r.post(
    "/teams/:teamId/spelers/verplaatsen",
    {
      config: koppelen,
      schema: { tags, summary: "Spelers naar een ander team verplaatsen, als vast of invaller zoals nu (S12)", params: teamParams, body: spelersVerplaatsen, response: { 200: teamDetail } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { team, seizoen } = await teamVoorWijzigen(db, b, req.params.teamId);
        const naar = await leesTeam(db, b, req.body.naarTeamId, true).catch((f: unknown) => {
          if (f instanceof ApiFout && f.status === 404) throw veldFout("naarTeamId", "onbekend", "Dit team bestaat niet (meer)");
          throw f;
        });
        if (naar.id === team.id || naar.seizoen_id !== team.seizoen_id || naar.status !== "actief") {
          throw veldFout("naarTeamId", "ongeldige_keuze", "Kies een ander actief team in dit seizoen");
        }
        const leden = await ledenInTeam(db, team.id, req.body.spelerIds, "spelerIds");
        const alDaar = await db.execute<{ speler_id: string }>(sql`
          select speler_id from teamlidmaatschap where team_id = ${naar.id}::uuid and beeindigd_op is null
            and speler_id = any(${lijstParam(req.body.spelerIds, "uuid")})`);
        if (alDaar.rows.length) {
          const i = req.body.spelerIds.indexOf(alDaar.rows[0]!.speler_id);
          throw veldFout(`spelerIds.${i}`, "bestaat_al", `Deze speler zit al in ${naamVan(naar)}`);
        }
        const bezet = await db.execute<{ rugnummer: number }>(sql`
          select rugnummer from teamlidmaatschap where team_id = ${naar.id}::uuid and beeindigd_op is null and rugnummer is not null`);
        const nummers = new Set(bezet.rows.map((x) => x.rugnummer));
        for (const l of leden) {
          await beeindig(db, l.id, l.speler_id, "verplaatst", naamVan(team));
          // Het rugnummer gaat mee als het in het nieuwe team nog vrij is.
          const rugnummer = l.rugnummer !== null && !nummers.has(l.rugnummer) ? l.rugnummer : null;
          if (rugnummer !== null) nummers.add(rugnummer);
          const n = await db.execute<{ id: string }>(sql`
            insert into teamlidmaatschap (club_id, team_id, seizoen_id, speler_id, type, rugnummer)
            values (huidige_club(), ${naar.id}::uuid, ${seizoen.id}::uuid, ${l.speler_id}::uuid, ${l.type}, ${rugnummer})
            returning id`);
          await log(db, { actie: "aangemaakt", objecttype: "teamlidmaatschap", objectId: n.rows[0]!.id, objectnaam: naamVan(naar), spelerId: l.speler_id });
        }
        return actueelDetail(db, b, team.id, seizoen);
      }),
  );
}
