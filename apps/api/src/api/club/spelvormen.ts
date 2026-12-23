/**
 * Club › Spelvormen (S26): spelvorm per categorie per seizoen, herstellen naar de KNVB-standaard,
 * een nieuwere standaard overnemen en de eigen veteranencategorieën.
 *
 * Een veteranencategorie heeft geen eigen KNVB-standaard: een nieuwe veteranencategorie krijgt de
 * waarden van Heren in elk open seizoen, en herstellen gebruikt de KNVB-standaard voor Heren.
 */
import {
  knvbOvernemen,
  SPELVORMCATEGORIE,
  seizoenQuery,
  spelvormcategorienaam,
  spelvormen,
  spelvormenBijwerkenAntwoord,
  spelvormenHerstellen,
  spelvormWijzigen,
  spelvormWijzigenAntwoord,
  veteranencategorieAanmaken,
  veteranencategorieAntwoord,
  veteranencategorieWijzigen,
  type Spelvormcategorie,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type pg from "pg";
import { z } from "zod";
import type { Database } from "../../db/verbinding.js";
import { inClub } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { kiesSeizoen, seizoenKort, vereisOpenSeizoen, type Seizoen } from "../seizoen.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "../teamnaam.js";
import { controleerVersie, verschillen } from "../versie.js";
import { lijstParam } from "../sqlhulp.js";
import { voegToeAanLichtingen } from "./lichtingen.js";
import { clubParams } from "./params.js";

export type Spelvormwaarden = {
  spelvorm: number;
  periodes: number;
  minutenPerPeriode: number;
  timeOut: boolean;
  wisselregel: "doorlopend" | "maximaal";
  maxWissels: number | null;
  veldafmeting: "kwart" | "half" | "heel";
};
const WAARDEN = ["spelvorm", "periodes", "minutenPerPeriode", "timeOut", "wisselregel", "maxWissels", "veldafmeting"] as const;

/** Standaardwaarden als er niets is om van over te nemen (11-tegen-11, 2 × 45 minuten). */
export const ELFTAL: Spelvormwaarden = {
  spelvorm: 11,
  periodes: 2,
  minutenPerPeriode: 45,
  timeOut: false,
  wisselregel: "doorlopend",
  maxWissels: null,
  veldafmeting: "heel",
};

type Regelrij = Spelvormwaarden & {
  id: string;
  categorie: Spelvormcategorie | null;
  veteranencategorieId: string | null;
  veteranencategorieNaam: string | null;
  bron: "knvb" | "aangepast";
  actieveTeams: number;
  versie: string;
};

export const waardenKolommen = (alias: string) => {
  const a = sql.raw(alias);
  return sql`${a}.spelvorm, ${a}.periodes, ${a}.minuten_per_periode as "minutenPerPeriode", ${a}.time_out as "timeOut",
    ${a}.wisselregel, ${a}.max_wissels as "maxWissels", ${a}.veldafmeting`;
};

/** Voorwaarde: team t valt in de categorie van spelvormregel sv (JO11 en MO11 vallen onder O11). */
const teamInCategorie = sql`(
  (sv.categorie is not null and sv.categorie = case
    when t.categorie in ('JO', 'MO') then 'O' || t.leeftijdsklasse
    when t.categorie = 'veteranen' then null else t.categorie end)
  or (sv.veteranencategorie_id is not null and sv.veteranencategorie_id = t.veteranencategorie_id))`;

export async function leesRegels(db: Database, seizoenId: string, filter = sql`true`, voorWijzigen = false): Promise<Regelrij[]> {
  const r = await db.execute<Regelrij>(sql`
    select sv.id, sv.categorie, sv.veteranencategorie_id as "veteranencategorieId", v.naam as "veteranencategorieNaam",
      ${waardenKolommen("sv")}, sv.bron,
      (select count(*)::int from team t where t.seizoen_id = sv.seizoen_id and t.status = 'actief' and ${teamInCategorie}) as "actieveTeams",
      ((extract(epoch from sv.gewijzigd_op) * 1000000)::bigint)::text as versie
    from spelvorm sv
    left join veteranencategorie v on v.club_id = sv.club_id and v.id = sv.veteranencategorie_id
    where sv.seizoen_id = ${seizoenId}::uuid and ${filter}
    ${voorWijzigen ? sql`for update of sv` : sql``}`);
  const volgorde = (c: Regelrij) =>
    c.categorie ? (SPELVORMCATEGORIE as readonly string[]).indexOf(c.categorie) : SPELVORMCATEGORIE.length;
  return r.rows.sort(
    (a, b) => volgorde(a) - volgorde(b) || (a.veteranencategorieNaam ?? "").localeCompare(b.veteranencategorieNaam ?? "", "nl"),
  );
}

const naamVanRegel = (r: Pick<Regelrij, "categorie" | "veteranencategorieNaam">) =>
  r.categorie ? spelvormcategorienaam(r.categorie) : (r.veteranencategorieNaam ?? "Veteranen");

export const regelVan = (r: Regelrij) => {
  const { veteranencategorieNaam: _, ...rest } = r;
  return { ...rest, naam: naamVanRegel(r) };
};

const waardenVan = (w: Spelvormwaarden): Spelvormwaarden =>
  Object.fromEntries(WAARDEN.map((k) => [k, w[k]])) as Spelvormwaarden;

/** De regels van een KNVB-standaard, per categorie. */
async function standaardregels(db: Database, standaardId: string): Promise<Map<Spelvormcategorie, Spelvormwaarden>> {
  const r = await db.execute<Spelvormwaarden & { categorie: Spelvormcategorie }>(sql`
    select r.categorie, ${waardenKolommen("r")} from knvb_standaard_regel r where r.knvb_standaard_id = ${standaardId}::uuid`);
  return new Map(r.rows.map((x) => [x.categorie, waardenVan(x)]));
}

async function standaard(db: Database, id: string) {
  const r = await db.execute<{ id: string; seizoen: string; status: string }>(sql`
    select id, seizoen, status from knvb_standaard where id = ${id}::uuid`);
  return r.rows[0] ?? null;
}

/** S26: een nieuwere gepubliceerde KNVB-standaard die bij dit seizoen past, met de verschillen. */
async function knvbStand(db: Database, seizoen: Seizoen, regels: Regelrij[]) {
  const huidig = seizoen.knvbStandaardId ? await standaard(db, seizoen.knvbStandaardId) : null;
  const n = await db.execute<{ id: string; seizoen: string }>(sql`
    select id, seizoen from knvb_standaard
    where status = 'gepubliceerd' and seizoen <= ${seizoen.naam}
      ${huidig ? sql`and seizoen > ${huidig.seizoen}` : sql``}
    order by seizoen desc limit 1`);
  const nieuwer = seizoen.status === "afgesloten" ? undefined : n.rows[0];
  let verschillen: { categorie: Spelvormcategorie; huidig: Spelvormwaarden | null; nieuw: Spelvormwaarden }[] = [];
  if (nieuwer) {
    const nieuw = await standaardregels(db, nieuwer.id);
    verschillen = [...nieuw]
      .map(([categorie, w]) => {
        const r = regels.find((x) => x.categorie === categorie);
        return { categorie, huidig: r ? waardenVan(r) : null, nieuw: w };
      })
      .filter((v) => JSON.stringify(v.huidig) !== JSON.stringify(v.nieuw));
  }
  return {
    huidig: huidig ? { id: huidig.id, seizoen: huidig.seizoen } : null,
    nieuwer: nieuwer ? { ...nieuwer, verschillen } : null,
  };
}

async function overzicht(db: Database, seizoen: Seizoen) {
  const regels = await leesRegels(db, seizoen.id);
  return {
    seizoen: seizoenKort(seizoen),
    items: regels.map(regelVan),
    veteranencategorieen: await leesVeteranen(db, seizoen.id),
    knvb: await knvbStand(db, seizoen, regels),
  };
}

/**
 * Zet nieuwe waarden op een regel en (als gevraagd) op de actieve teams in die categorie in hetzelfde
 * seizoen. Teams met het label Afwijkend worden nooit aangepast (S26). Geeft het aantal teams terug.
 */
async function zetWaarden(db: Database, seizoen: Seizoen, regel: Regelrij, w: Spelvormwaarden, bron: "knvb" | "aangepast", ookTeams: boolean) {
  const wijzigingen = verschillen(waardenVan(regel) as Record<string, unknown>, w as Record<string, unknown>);
  if (wijzigingen.length === 0 && regel.bron === bron) return 0;
  await db.execute(sql`
    update spelvorm set spelvorm = ${w.spelvorm}, periodes = ${w.periodes}, minuten_per_periode = ${w.minutenPerPeriode},
      time_out = ${w.timeOut}, wisselregel = ${w.wisselregel}, max_wissels = ${w.maxWissels},
      veldafmeting = ${w.veldafmeting}, bron = ${bron}
    where id = ${regel.id}::uuid`);
  if (regel.bron !== bron) wijzigingen.push({ veld: "bron", oud: regel.bron, nieuw: bron });
  await log(db, {
    actie: "gewijzigd",
    objecttype: "spelvorm",
    objectId: regel.id,
    objectnaam: `${naamVanRegel(regel)} ${seizoen.naam}`,
    wijzigingen,
  });
  if (!ookTeams) return 0;
  const teams = await db.execute<Teamnaamrij & { id: string } & Spelvormwaarden>(sql`
    select t.id, ${teamnaamKolommen}, ${waardenKolommen("t")}
    from team t
    join spelvorm sv on sv.id = ${regel.id}::uuid
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where t.seizoen_id = ${seizoen.id}::uuid and t.status = 'actief' and not t.spelvorm_afwijkend and ${teamInCategorie}
    for update of t`);
  for (const t of teams.rows) {
    const tw = verschillen(waardenVan(t) as Record<string, unknown>, w as Record<string, unknown>);
    if (tw.length === 0) continue;
    await db.execute(sql`
      update team set spelvorm = ${w.spelvorm}, periodes = ${w.periodes}, minuten_per_periode = ${w.minutenPerPeriode},
        time_out = ${w.timeOut}, wisselregel = ${w.wisselregel}, max_wissels = ${w.maxWissels}, veldafmeting = ${w.veldafmeting}
      where id = ${t.id}::uuid`);
    await log(db, { actie: "gewijzigd", objecttype: "team", objectId: t.id, objectnaam: naamVan(t), wijzigingen: tw });
  }
  return teams.rows.length;
}

/** Controleert de samenhang van de waarden: bij maximaal wisselen een aantal, anders geen. */
export function samenhangend(w: Spelvormwaarden): Spelvormwaarden {
  if (w.wisselregel === "doorlopend") return { ...w, maxWissels: null };
  if (w.maxWissels === null) throw veldFout("maxWissels", "verplicht", "Vul het maximale aantal wissels in");
  return w;
}

// --- Veteranencategorieën ------------------------------------------------------------------------

type Veteranenrij = { id: string; naam: string; status: "actief" | "gearchiveerd"; actieveTeams: number; versie: string };

async function leesVeteranen(db: Database, seizoenId: string, filter = sql`true`, voorWijzigen = false): Promise<Veteranenrij[]> {
  const r = await db.execute<Veteranenrij>(sql`
    select v.id, v.naam, v.status,
      (select count(*)::int from team t where t.veteranencategorie_id = v.id and t.status = 'actief'
        and t.seizoen_id = ${seizoenId}::uuid) as "actieveTeams",
      ((extract(epoch from v.gewijzigd_op) * 1000000)::bigint)::text as versie
    from veteranencategorie v where ${filter}
    order by v.naam ${voorWijzigen ? sql`for update` : sql``}`);
  return r.rows;
}

async function eenVeteranencategorie(db: Database, seizoenId: string, id: string) {
  const [v] = await leesVeteranen(db, seizoenId, sql`v.id = ${id}::uuid`);
  if (!v) throw nietGevonden();
  return v;
}

/** Een nieuwe veteranencategorie krijgt in elk open seizoen een spelvorm met de waarden van Heren. */
async function spelvormVoorVeteranen(db: Database, veteranencategorieId: string) {
  const seizoenen = await db.execute<{ id: string }>(sql`select id from seizoen where status <> 'afgesloten'`);
  for (const s of seizoenen.rows) {
    const heren = (await leesRegels(db, s.id, sql`sv.categorie = 'heren'`))[0];
    const w = heren ? waardenVan(heren) : ELFTAL;
    await db.execute(sql`
      insert into spelvorm (club_id, seizoen_id, veteranencategorie_id, spelvorm, periodes, minuten_per_periode,
        time_out, wisselregel, max_wissels, veldafmeting, bron)
      values (huidige_club(), ${s.id}::uuid, ${veteranencategorieId}::uuid, ${w.spelvorm}, ${w.periodes}, ${w.minutenPerPeriode},
        ${w.timeOut}, ${w.wisselregel}, ${w.maxWissels}, ${w.veldafmeting}, 'knvb')
      on conflict do nothing`);
  }
}

const regelParams = clubParams.extend({ spelvormId: z.uuid() });
const veteranenParams = clubParams.extend({ veteranencategorieId: z.uuid() });

export async function spelvormroutes(app: FastifyInstance, pool: pg.Pool) {
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["Spelvormen"];
  const inzien = { actie: "spelvorm.inzien" } as const;
  const beheren = { actie: "spelvorm.beheren" } as const;

  r.get(
    "/spelvormen",
    {
      config: inzien,
      schema: {
        tags,
        summary: "Spelvormen per categorie, veteranencategorieën en KNVB-standaard (S26)",
        params: clubParams,
        querystring: seizoenQuery,
        response: { 200: spelvormen },
      },
    },
    async (req) => inClub(pool, req, async (db) => overzicht(db, await kiesSeizoen(db, req.query.seizoen))),
  );

  r.patch(
    "/spelvormen/:spelvormId",
    {
      config: beheren,
      schema: {
        tags,
        summary: "Spelvorm van een categorie wijzigen, optioneel ook voor bestaande teams (S26)",
        params: regelParams,
        body: spelvormWijzigen,
        response: { 200: spelvormWijzigenAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const sv = await db.execute<{ seizoen_id: string }>(sql`select seizoen_id from spelvorm where id = ${req.params.spelvormId}::uuid`);
        if (!sv.rows[0]) throw nietGevonden();
        const seizoen = await kiesSeizoen(db, sv.rows[0].seizoen_id);
        vereisOpenSeizoen(seizoen);
        const [regel] = await leesRegels(db, seizoen.id, sql`sv.id = ${req.params.spelvormId}::uuid`, true);
        const { versie, ookBestaandeTeams, ...nieuw } = req.body;
        controleerVersie(regel!, versie, regelVan(regel!));
        const w = samenhangend({ ...waardenVan(regel!), ...Object.fromEntries(Object.entries(nieuw).filter(([, v]) => v !== undefined)) });
        const anders = verschillen(waardenVan(regel!) as Record<string, unknown>, w as Record<string, unknown>).length > 0;
        const aangepasteTeams = anders ? await zetWaarden(db, seizoen, regel!, w, "aangepast", ookBestaandeTeams) : 0;
        const [na] = await leesRegels(db, seizoen.id, sql`sv.id = ${regel!.id}::uuid`);
        return { regel: regelVan(na!), aangepasteTeams };
      }),
  );

  r.post(
    "/spelvormen/herstellen",
    {
      config: beheren,
      schema: {
        tags,
        summary: "Herstel naar de KNVB-standaard, per regel of voor alles (S26)",
        params: clubParams,
        querystring: seizoenQuery,
        body: spelvormenHerstellen,
        response: { 200: spelvormenBijwerkenAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        vereisOpenSeizoen(seizoen);
        if (!seizoen.knvbStandaardId) {
          throw new ApiFout(409, "geen_knvb_standaard", { melding: "Dit seizoen is niet gebaseerd op een KNVB-standaard" });
        }
        const std = await standaardregels(db, seizoen.knvbStandaardId);
        const ids = req.body.ids;
        const regels = await leesRegels(db, seizoen.id, ids ? sql`sv.id = any(${lijstParam(ids, "uuid")})` : sql`true`, true);
        if (ids && regels.length !== new Set(ids).size) throw nietGevonden();
        let bijgewerkt = 0;
        let aangepasteTeams = 0;
        for (const regel of regels) {
          const w = std.get(regel.categorie ?? "heren");
          if (!w) continue;
          const teams = await zetWaarden(db, seizoen, regel, w, "knvb", req.body.ookBestaandeTeams);
          if (regel.bron !== "knvb" || JSON.stringify(waardenVan(regel)) !== JSON.stringify(w)) bijgewerkt++;
          aangepasteTeams += teams;
        }
        return { bijgewerkt, aangepasteTeams };
      }),
  );

  r.post(
    "/spelvormen/knvb-overnemen",
    {
      config: beheren,
      schema: {
        tags,
        summary: "Een nieuwere KNVB-standaard overnemen voor de gekozen categorieën (S26)",
        params: clubParams,
        querystring: seizoenQuery,
        body: knvbOvernemen,
        response: { 200: spelvormenBijwerkenAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        vereisOpenSeizoen(seizoen);
        const s = await standaard(db, req.body.standaardId);
        if (!s || s.status !== "gepubliceerd" || s.seizoen > seizoen.naam) throw nietGevonden();
        const std = await standaardregels(db, s.id);
        const regels = await leesRegels(db, seizoen.id, sql`sv.categorie = any(${lijstParam(req.body.categorieen, "text")})`, true);
        let bijgewerkt = 0;
        let aangepasteTeams = 0;
        for (const regel of regels) {
          const w = std.get(regel.categorie!);
          if (!w) continue;
          bijgewerkt++;
          aangepasteTeams += await zetWaarden(db, seizoen, regel, w, "knvb", req.body.ookBestaandeTeams);
        }
        await db.execute(sql`update seizoen set knvb_standaard_id = ${s.id}::uuid where id = ${seizoen.id}::uuid`);
        await log(db, {
          actie: "gewijzigd",
          objecttype: "seizoen",
          objectId: seizoen.id,
          objectnaam: seizoen.naam,
          wijzigingen: [{ veld: "knvbStandaard", oud: null, nieuw: s.seizoen }],
        });
        return { bijgewerkt, aangepasteTeams };
      }),
  );

  // --- Veteranencategorieën ---------------------------------------------------------------------
  r.post(
    "/veteranencategorieen",
    {
      config: beheren,
      schema: {
        tags,
        summary: "Veteranencategorie toevoegen, desgewenst meteen in een of meer lichtingen; krijgt in elk open seizoen de spelvorm van Heren (S26)",
        params: clubParams,
        body: veteranencategorieAanmaken,
        response: { 201: veteranencategorieAntwoord },
      },
    },
    async (req, reply) =>
      inClub(pool, req, async (db) => {
        const n = await db.execute<{ id: string }>(sql`
          insert into veteranencategorie (club_id, naam) values (huidige_club(), ${req.body.naam}) returning id`);
        const id = n.rows[0]!.id;
        await spelvormVoorVeteranen(db, id);
        await log(db, { actie: "aangemaakt", objecttype: "veteranencategorie", objectId: id, objectnaam: req.body.naam });
        const seizoen = await kiesSeizoen(db);
        await voegToeAanLichtingen(db, req.beheer!, seizoen.id, id, req.body.lichtingIds);
        void reply.code(201);
        return await eenVeteranencategorie(db, seizoen.id, id);
      }),
  );

  r.patch(
    "/veteranencategorieen/:veteranencategorieId",
    {
      config: beheren,
      schema: {
        tags,
        summary: "Veteranencategorie hernoemen (S26); de teamnamen veranderen mee",
        params: veteranenParams,
        body: veteranencategorieWijzigen,
        response: { 200: veteranencategorieAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const seizoen = await kiesSeizoen(db);
        const id = req.params.veteranencategorieId;
        const [v] = await leesVeteranen(db, seizoen.id, sql`v.id = ${id}::uuid`, true);
        if (!v) throw nietGevonden();
        controleerVersie(v, req.body.versie, v);
        if (v.naam !== req.body.naam) {
          await db.execute(sql`update veteranencategorie set naam = ${req.body.naam} where id = ${id}::uuid`);
          await log(db, {
            actie: "gewijzigd",
            objecttype: "veteranencategorie",
            objectId: id,
            objectnaam: req.body.naam,
            wijzigingen: [{ veld: "naam", oud: v.naam, nieuw: req.body.naam }],
          });
        }
        return eenVeteranencategorie(db, seizoen.id, id);
      }),
  );

  for (const [pad, status, actie] of [
    ["archiveren", "gearchiveerd", "gearchiveerd"],
    ["herstellen", "actief", "hersteld"],
  ] as const) {
    r.post(
      `/veteranencategorieen/:veteranencategorieId/${pad}`,
      {
        config: beheren,
        schema: {
          tags,
          summary:
            pad === "archiveren"
              ? "Veteranencategorie archiveren; niet zolang er actieve teams in zitten (4.10)"
              : "Gearchiveerde veteranencategorie herstellen",
          params: veteranenParams,
          response: { 200: veteranencategorieAntwoord },
        },
      },
      async (req) =>
        inClub(pool, req, async (db) => {
          const seizoen = await kiesSeizoen(db);
          const id = req.params.veteranencategorieId;
          const [v] = await leesVeteranen(db, seizoen.id, sql`v.id = ${id}::uuid`, true);
          if (!v) throw nietGevonden();
          if (v.status === status) {
            throw new ApiFout(409, pad === "archiveren" ? "al_gearchiveerd" : "niet_gearchiveerd", {
              melding: pad === "archiveren" ? "Deze categorie is al gearchiveerd" : "Deze categorie is niet gearchiveerd",
            });
          }
          if (pad === "archiveren") {
            const teams = await db.execute<Teamnaamrij>(sql`
              select ${teamnaamKolommen} from team t
              join seizoen s on s.id = t.seizoen_id and s.status <> 'afgesloten'
              left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
              where t.veteranencategorie_id = ${id}::uuid and t.status = 'actief'`);
            if (teams.rows.length) {
              const namen = teams.rows.map(naamVan);
              throw new ApiFout(409, "in_gebruik", { melding: `Deze categorie heeft nog actieve teams: ${namen.join(", ")}`, teams: namen });
            }
          } else {
            await spelvormVoorVeteranen(db, id);
          }
          await db.execute(sql`update veteranencategorie set status = ${status} where id = ${id}::uuid`);
          await log(db, { actie, objecttype: "veteranencategorie", objectId: id, objectnaam: v.naam });
          return eenVeteranencategorie(db, seizoen.id, id);
        }),
    );
  }
}
