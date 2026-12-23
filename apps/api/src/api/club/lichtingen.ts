/**
 * Club › Lichtingen (S27): groepen van categorieën, het bereik van technisch coördinatoren (4.11).
 * Een technisch coördinator ziet de lijst, maar de aantallen teams en spelers alleen binnen zijn bereik.
 */
import {
  categorienaam,
  lichtingAanmaken,
  lichtingAntwoord,
  lichtingen,
  lichtingWijzigen,
  seizoenQuery,
  type LichtingCategorie,
  type Teamcategorie,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type pg from "pg";
import { z } from "zod";
import type { Database } from "../../db/verbinding.js";
import { inClub, teamBinnenBereik, type Beheercontext } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { kiesSeizoen, seizoenKort } from "../seizoen.js";
import { controleerVersie } from "../versie.js";
import { lijstParam } from "../sqlhulp.js";
import { clubParams } from "./params.js";

type Lichtingrij = { id: string; naam: string; status: "actief" | "gearchiveerd"; teams: number; spelers: number; versie: string };
type Categorierij = {
  lichting_id: string;
  categorie: Teamcategorie;
  leeftijdsklasse: number | null;
  veteranencategorie_id: string | null;
  veteranencategorie_naam: string | null;
};

export async function leesLichtingen(db: Database, b: Pick<Beheercontext, "heleClub">, seizoenId: string, filter = sql`true`, voorWijzigen = false) {
  const teamInLichting = sql`exists (select 1 from lichting_categorie lc where lc.lichting_id = l.id
    and lc.categorie = t.categorie and lc.leeftijdsklasse is not distinct from t.leeftijdsklasse
    and lc.veteranencategorie_id is not distinct from t.veteranencategorie_id)`;
  const teams = sql`from team t where t.seizoen_id = ${seizoenId}::uuid and t.status = 'actief' and ${teamInLichting} and ${teamBinnenBereik(b)}`;
  const r = await db.execute<Lichtingrij>(sql`
    select l.id, l.naam, l.status,
      (select count(*)::int ${teams}) as teams,
      (select count(distinct tl.speler_id)::int from teamlidmaatschap tl
        where tl.type = 'vast' and tl.beeindigd_op is null and tl.team_id in (select t.id ${teams})) as spelers,
      ((extract(epoch from l.gewijzigd_op) * 1000000)::bigint)::text as versie
    from lichting l where ${filter}
    order by l.status, l.naam ${voorWijzigen ? sql`for update of l` : sql``}`);
  const cats = await db.execute<Categorierij>(sql`
    select lc.lichting_id, lc.categorie, lc.leeftijdsklasse, lc.veteranencategorie_id, v.naam as veteranencategorie_naam
    from lichting_categorie lc
    left join veteranencategorie v on v.club_id = lc.club_id and v.id = lc.veteranencategorie_id
    order by lc.categorie, lc.leeftijdsklasse, v.naam`);
  const tcs = await db.execute<{ lichting_id: string; staflidId: string; voornaam: string | null; achternaam: string | null }>(sql`
    select sl.lichting_id, s.id as "staflidId", a.voornaam, a.achternaam
    from staflid_lichting sl
    join staflid s on s.club_id = sl.club_id and s.id = sl.staflid_id and s.clubrol = 'technisch_coordinator'
    left join account a on a.id = s.account_id
    order by a.achternaam, a.voornaam`);
  return r.rows.map((l) => ({
    ...l,
    categorieen: cats.rows
      .filter((c) => c.lichting_id === l.id)
      .map((c) => ({
        categorie: c.categorie,
        leeftijdsklasse: c.leeftijdsklasse,
        veteranencategorieId: c.veteranencategorie_id,
        naam: categorienaam({ ...c, veteranencategorieNaam: c.veteranencategorie_naam }),
      })),
    technischCoordinatoren: tcs.rows
      .filter((t) => t.lichting_id === l.id)
      .map(({ staflidId, voornaam, achternaam }) => ({ staflidId, voornaam, achternaam })),
  }));
}

async function eenLichting(db: Database, b: Beheercontext, seizoenId: string, id: string) {
  const [l] = await leesLichtingen(db, b, seizoenId, sql`l.id = ${id}::uuid`);
  if (!l) throw nietGevonden();
  return l;
}

const sleutel = (c: LichtingCategorie) =>
  `${c.categorie}|${"leeftijdsklasse" in c ? c.leeftijdsklasse : ""}|${"veteranencategorieId" in c ? c.veteranencategorieId : ""}`;

/** Vervangt de categorieën van een lichting; dubbele worden samengevoegd, veteranencategorieën gecontroleerd. */
async function zetCategorieen(db: Database, lichtingId: string, categorieen: LichtingCategorie[]) {
  const uniek = [...new Map(categorieen.map((c) => [sleutel(c), c])).values()];
  const vets = uniek.flatMap((c) => ("veteranencategorieId" in c ? [c.veteranencategorieId] : []));
  if (vets.length) {
    const r = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from veteranencategorie where id = any(${lijstParam(vets, "uuid")})`);
    if (r.rows[0]!.n !== vets.length) throw veldFout("categorieen", "ongeldige_keuze", "Deze veteranencategorie bestaat niet");
  }
  await db.execute(sql`delete from lichting_categorie where lichting_id = ${lichtingId}::uuid`);
  for (const c of uniek) {
    await db.execute(sql`
      insert into lichting_categorie (club_id, lichting_id, categorie, leeftijdsklasse, veteranencategorie_id)
      values (huidige_club(), ${lichtingId}::uuid, ${c.categorie},
        ${"leeftijdsklasse" in c ? c.leeftijdsklasse : null}, ${"veteranencategorieId" in c ? c.veteranencategorieId : null}::uuid)`);
  }
}

/** Zet een nieuwe veteranencategorie in de gekozen actieve lichtingen (S26), met een logboekregel per lichting. */
export async function voegToeAanLichtingen(db: Database, b: Beheercontext, seizoenId: string, veteranencategorieId: string, lichtingIds: string[]) {
  const ids = [...new Set(lichtingIds)];
  if (ids.length === 0) return;
  const filter = sql`l.id = any(${lijstParam(ids, "uuid")})`;
  const voor = await leesLichtingen(db, b, seizoenId, sql`${filter} and l.status = 'actief'`, true);
  if (voor.length !== ids.length) throw veldFout("lichtingIds", "ongeldige_keuze", "Een of meer lichtingen bestaan niet of zijn gearchiveerd");
  await db.execute(sql`
    insert into lichting_categorie (club_id, lichting_id, categorie, veteranencategorie_id)
    select huidige_club(), l.id, 'veteranen', ${veteranencategorieId}::uuid from lichting l where ${filter}`);
  // De versie verandert ook als alleen de categorieën wijzigen.
  await db.execute(sql`update lichting l set gewijzigd_op = now() where ${filter}`);
  const na = await leesLichtingen(db, b, seizoenId, filter);
  for (const l of voor) {
    const nieuw = na.find((x) => x.id === l.id)!.categorieen.map((c) => c.naam);
    await log(db, {
      actie: "gewijzigd",
      objecttype: "lichting",
      objectId: l.id,
      objectnaam: l.naam,
      wijzigingen: [{ veld: "categorieen", oud: l.categorieen.map((c) => c.naam), nieuw }],
    });
  }
}

async function maakLichting(db: Database, naam: string, categorieen: LichtingCategorie[]): Promise<string> {
  const n = await db.execute<{ id: string }>(sql`
    insert into lichting (club_id, naam) values (huidige_club(), ${naam}) returning id`);
  const id = n.rows[0]!.id;
  await zetCategorieen(db, id, categorieen);
  await log(db, { actie: "aangemaakt", objecttype: "lichting", objectId: id, objectnaam: naam });
  return id;
}

const reeks = (van: number, tot: number) => Array.from({ length: tot - van + 1 }, (_, i) => van + i);
const jeugd = (van: number, tot: number): LichtingCategorie[] =>
  reeks(van, tot).flatMap((leeftijdsklasse) => [
    { categorie: "JO" as const, leeftijdsklasse },
    { categorie: "MO" as const, leeftijdsklasse },
  ]);

const lichtingParams = clubParams.extend({ lichtingId: z.uuid() });

export async function lichtingroutes(app: FastifyInstance, pool: pg.Pool) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["Lichtingen"];
  const inzien = { actie: "lichting.inzien" } as const;
  const beheren = { actie: "lichting.beheren" } as const;

  r.get(
    "/lichtingen",
    {
      config: inzien,
      schema: { tags, summary: "Lichtingen met categorieën en aantallen in het seizoen (S27)", params: clubParams, querystring: seizoenQuery, response: { 200: lichtingen } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        return { seizoen: seizoenKort(seizoen), items: await leesLichtingen(db, req.beheer!, seizoen.id) };
      }),
  );

  r.post(
    "/lichtingen",
    {
      config: beheren,
      schema: { tags, summary: "Lichting toevoegen (S27)", params: clubParams, body: lichtingAanmaken, response: { 201: lichtingAntwoord } },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const id = await maakLichting(db, req.body.naam, req.body.categorieen);
        void reply.code(201);
        return await eenLichting(db, req.beheer!, (await kiesSeizoen(db)).id, id);
      }),
  );

  r.post(
    "/lichtingen/standaardindeling",
    {
      config: beheren,
      schema: {
        tags,
        summary: "Standaardindeling gebruiken: Onderbouw, Bovenbouw en Senioren (S27, 4.11)",
        params: clubParams,
        response: { 201: z.object({ items: z.array(lichtingAntwoord) }) },
      },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const n = await db.execute<{ n: number }>(sql`select count(*)::int as n from lichting`);
        if (n.rows[0]!.n > 0) {
          throw new ApiFout(409, "bestaat_al", { melding: "De club heeft al lichtingen; de standaardindeling is alleen voor een lege lijst" });
        }
        const vets = await db.execute<{ id: string }>(sql`select id from veteranencategorie where status = 'actief' order by naam`);
        await maakLichting(db, "Onderbouw", jeugd(7, 12));
        await maakLichting(db, "Bovenbouw", jeugd(13, 19));
        await maakLichting(db, "Senioren", [
          { categorie: "heren" },
          { categorie: "vrouwen" },
          { categorie: "G" },
          ...vets.rows.map((v) => ({ categorie: "veteranen" as const, veteranencategorieId: v.id })),
        ]);
        const seizoen = await kiesSeizoen(db);
        void reply.code(201);
        return { items: await leesLichtingen(db, req.beheer!, seizoen.id) };
      }),
  );

  r.patch(
    "/lichtingen/:lichtingId",
    {
      config: beheren,
      schema: { tags, summary: "Lichting wijzigen; geldt direct voor de technisch coördinatoren (S27)", params: lichtingParams, body: lichtingWijzigen, response: { 200: lichtingAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const id = req.params.lichtingId;
        const seizoen = await kiesSeizoen(db);
        const [l] = await leesLichtingen(db, req.beheer!, seizoen.id, sql`l.id = ${id}::uuid`, true);
        if (!l) throw nietGevonden();
        controleerVersie(l, req.body.versie, l);
        const wijzigingen = [];
        if (req.body.naam !== undefined && req.body.naam !== l.naam) {
          await db.execute(sql`update lichting set naam = ${req.body.naam} where id = ${id}::uuid`);
          wijzigingen.push({ veld: "naam", oud: l.naam, nieuw: req.body.naam });
        }
        if (req.body.categorieen) {
          await zetCategorieen(db, id, req.body.categorieen);
          const na = await eenLichting(db, req.beheer!, seizoen.id, id);
          const oud = l.categorieen.map((c) => c.naam);
          const nieuw = na.categorieen.map((c) => c.naam);
          if (JSON.stringify(oud) !== JSON.stringify(nieuw)) {
            wijzigingen.push({ veld: "categorieen", oud, nieuw });
            // De versie verandert ook als alleen de categorieën wijzigen.
            await db.execute(sql`update lichting set gewijzigd_op = now() where id = ${id}::uuid`);
          }
        }
        await log(db, { actie: "gewijzigd", objecttype: "lichting", objectId: id, objectnaam: req.body.naam ?? l.naam, wijzigingen });
        return eenLichting(db, req.beheer!, seizoen.id, id);
      }),
  );

  for (const [pad, status, actie] of [
    ["archiveren", "gearchiveerd", "gearchiveerd"],
    ["herstellen", "actief", "hersteld"],
  ] as const) {
    r.post(
      `/lichtingen/:lichtingId/${pad}`,
      {
        config: beheren,
        schema: {
          tags,
          summary:
            pad === "archiveren"
              ? "Lichting archiveren; niet zolang een technisch coördinator geen ander bereik heeft (S27)"
              : "Gearchiveerde lichting herstellen",
          params: lichtingParams,
          response: { 200: lichtingAntwoord },
        },
      },
      async (req) =>
        inClub(pool, req, async (db) => {
          const id = req.params.lichtingId;
          const seizoen = await kiesSeizoen(db);
          const [l] = await leesLichtingen(db, req.beheer!, seizoen.id, sql`l.id = ${id}::uuid`, true);
          if (!l) throw nietGevonden();
          if (l.status === status) {
            throw new ApiFout(409, pad === "archiveren" ? "al_gearchiveerd" : "niet_gearchiveerd", {
              melding: pad === "archiveren" ? "Deze lichting is al gearchiveerd" : "Deze lichting is niet gearchiveerd",
            });
          }
          if (pad === "archiveren") {
            // 4.11: niet zolang een technisch coördinator alleen deze lichting als bereik heeft.
            const enige = await db.execute<{ voornaam: string | null; achternaam: string | null }>(sql`
              select a.voornaam, a.achternaam
              from staflid s
              left join account a on a.id = s.account_id
              where s.clubrol = 'technisch_coordinator' and s.status = 'actief' and not s.tc_hele_club
                and exists (select 1 from staflid_lichting sl where sl.staflid_id = s.id and sl.lichting_id = ${id}::uuid)
                and not exists (
                  select 1 from staflid_lichting sl join lichting o on o.id = sl.lichting_id
                  where sl.staflid_id = s.id and o.id <> ${id}::uuid and o.status = 'actief')`);
            if (enige.rows.length) {
              const namen = enige.rows.map((p) => `${p.voornaam ?? ""} ${p.achternaam ?? ""}`.trim());
              throw new ApiFout(422, "enige_bereik", {
                melding: `Deze lichting is het enige bereik van ${namen.join(", ")}. Geef eerst een ander bereik.`,
                technischCoordinatoren: namen,
              });
            }
          }
          await db.execute(sql`update lichting set status = ${status} where id = ${id}::uuid`);
          await log(db, { actie, objecttype: "lichting", objectId: id, objectnaam: l.naam });
          return eenLichting(db, req.beheer!, seizoen.id, id);
        }),
    );
  }
}
