/**
 * Platformbeheer (D7, B12): Clubs (P01), Club aanmaken (P02) en KNVB-standaarden (P03), onder /v1/platform.
 *
 * Alleen voor een account met platformbeheerder; tweestapsverificatie is voor dat account altijd verplicht
 * (A5). De routes werken als de platformrol, die geen clubgegevens kan lezen; kerncijfers komen uit vaste
 * databasefuncties. Alleen club aanmaken en de uitnodiging opnieuw versturen werken verder als de api-rol in
 * de context van die ene club (B12, wisselNaarClub). Wijzigingen aan club en abonnement komen met reden in
 * het logboek van de club (kanaal platformbeheer).
 */
import {
  abonnementWijzigen,
  clubAangemaakt,
  clubAanmaken,
  clubArchiveren,
  clubbeheerderEmailGewijzigd,
  clubbeheerderEmailWijzigen,
  knvbRegelToevoegen,
  knvbRegelWijzigen,
  knvbStandaardAanmaken,
  knvbStandaardDetail,
  knvbStandaardKort,
  platformClubDetail,
  platformClubsAntwoord,
  platformClubsQuery,
  SPELVORMCATEGORIE,
  uitnodigingOpnieuwAntwoord,
  type Versie,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { alsPlatform, wisselNaarClub, type Database } from "../../db/verbinding.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { actiefSeizoen } from "../seizoen.js";
import { nodigUit } from "../stafleden.js";
import { rollenVoorMail, verstuurActivatie, verstuurMelding } from "../uitnodigingen.js";
import { hashSleutel, maakSleutel } from "../../auth/geheimen.js";
import { controleerVersie, versieVan, type Wijziging } from "../versie.js";

const tags = ["Platformbeheer"];
const clubParams = z.object({ clubId: z.uuid() });
const standaardParams = z.object({ standaardId: z.uuid() });
const regelParams = standaardParams.extend({ regelId: z.uuid() });

declare module "fastify" {
  interface FastifyRequest {
    /** Gezet voor routes onder /v1/platform: het account van de platformbeheerder. */
    platform?: { accountId: string };
  }
}

// --- P01 -----------------------------------------------------------------------------------------

type Clubrijdb = {
  id: string;
  naam: string;
  plaats: string;
  status: "actief" | "gearchiveerd";
  knvb_relatiecode: string | null;
  aangemaakt_op: Date;
  versie: Versie;
  abo_status: z.infer<typeof platformClubDetail>["abonnement"]["status"];
  ingangsdatum: string;
  einddatum: string | null;
  notitie: string | null;
  actieve_teams: number;
  actieve_gebruikers: number;
  open_uitnodigingen: number;
  objectversie: string;
};
type Beheerderdb = { club_id: string; account_id: string; voornaam: string; achternaam: string; email: string; status: "actief" | "niet_geactiveerd"; laatst_ingelogd_op: Date | null };

async function leesClubs(db: Database, waar = sql`true`) {
  const r = await db.execute<Clubrijdb>(sql`
    select c.id, c.naam, c.plaats, c.status, c.knvb_relatiecode, c.aangemaakt_op, a.versie, a.status as abo_status,
      a.ingangsdatum::text, a.einddatum::text, a.notitie, k.actieve_teams::int, k.actieve_gebruikers::int,
      k.open_uitnodigingen::int, ${versieVan(sql`a.gewijzigd_op`)} as objectversie
    from club c join abonnement a on a.club_id = c.id join platform_kerncijfers() k on k.club_id = c.id
    where ${waar}
    order by lower(c.naam)`);
  const b = await db.execute<Beheerderdb>(sql`
    select club_id, account_id, voornaam, achternaam, email, status, laatst_ingelogd_op from platform_clubbeheerders()
    order by voornaam, achternaam`);
  const beheerders = new Map<string, Beheerderdb[]>();
  for (const x of b.rows) beheerders.set(x.club_id, [...(beheerders.get(x.club_id) ?? []), x]);
  return r.rows.map((c) => {
    const cb = beheerders.get(c.id) ?? [];
    return {
      id: c.id,
      naam: c.naam,
      plaats: c.plaats,
      status:
        c.status === "gearchiveerd"
          ? ("gearchiveerd" as const)
          : cb.some((x) => x.status === "actief")
            ? ("actief" as const)
            : ("uitgenodigd" as const),
      abonnement: { versie: c.versie, status: c.abo_status, ingangsdatum: c.ingangsdatum, einddatum: c.einddatum },
      actieveTeams: c.actieve_teams,
      actieveGebruikers: c.actieve_gebruikers,
      openUitnodigingen: c.open_uitnodigingen,
      aangemaaktOp: new Date(c.aangemaakt_op).toISOString(),
      clubbeheerders: cb.map((x) => ({
        accountId: x.account_id,
        naam: `${x.voornaam} ${x.achternaam}`,
        email: x.email,
        status: x.status,
        laatstIngelogdOp: x.laatst_ingelogd_op ? new Date(x.laatst_ingelogd_op).toISOString() : null,
      })),
      // Alleen voor het detail.
      knvbRelatiecode: c.knvb_relatiecode,
      notitie: c.notitie,
      objectversie: c.objectversie,
    };
  });
}

const zonderDetail = <T extends { knvbRelatiecode: unknown; notitie: unknown; objectversie: unknown }>(c: T) => {
  const { knvbRelatiecode: _k, notitie: _n, objectversie: _o, ...rij } = c;
  return rij;
};

async function clubDetail(db: Database, clubId: string) {
  const c = (await leesClubs(db, sql`c.id = ${clubId}::uuid`))[0];
  if (!c) throw nietGevonden();
  const f = await db.execute<{ code: string; naam: string; in_versie: boolean; stand: "aan" | "uit" | null }>(sql`
    select f.code, f.naam, f.${sql.raw(c.abonnement.versie)} as in_versie, u.stand
    from functie f left join abonnement_uitzondering u on u.club_id = ${clubId}::uuid and u.functie_code = f.code
    order by f.volgorde`);
  return {
    ...zonderDetail(c),
    knvbRelatiecode: c.knvbRelatiecode,
    abonnement: { ...c.abonnement, notitie: c.notitie },
    functies: f.rows.map((x) => ({
      code: x.code,
      naam: x.naam,
      inVersie: x.in_versie,
      uitzondering: x.stand ?? ("volgens_versie" as const),
      aan: x.stand ? x.stand === "aan" : x.in_versie,
    })),
    objectversie: c.objectversie,
  };
}

const platformLog = (db: Database, clubId: string, actie: string, objecttype: "club" | "abonnement", w: Wijziging[]) =>
  db.execute(sql`select platform_log(${clubId}::uuid, ${actie}, ${objecttype}, ${JSON.stringify(w)}::jsonb)`);

/** P02: het lopende seizoen, 1 juli t/m 30 juni, waarin vandaag (Amsterdam) valt. */
export function lopendSeizoen(nu = new Date()) {
  const [j, m] = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit" })
    .format(nu)
    .split("-")
    .map(Number) as [number, number];
  const start = m >= 7 ? j : j - 1;
  return { naam: `${start}-${start + 1}`, startdatum: `${start}-07-01`, einddatum: `${start + 1}-06-30` };
}

// --- P03 -----------------------------------------------------------------------------------------

type Regeldb = {
  id: string;
  categorie: (typeof SPELVORMCATEGORIE)[number];
  spelvorm: number;
  periodes: number;
  minuten_per_periode: number;
  time_out: boolean;
  wisselregel: "doorlopend" | "maximaal";
  max_wissels: number | null;
  veldafmeting: "kwart" | "half" | "heel";
  bron_url: string | null;
  versie: string;
};

async function leesStandaarden(db: Database, waar = sql`true`) {
  const r = await db.execute<{ id: string; seizoen: string; status: "concept" | "gepubliceerd"; gepubliceerd_op: Date | null; regels: number; versie: string }>(sql`
    select k.id, k.seizoen, k.status, k.gepubliceerd_op, ${versieVan(sql`k.gewijzigd_op`)} as versie,
      (select count(*)::int from knvb_standaard_regel r where r.knvb_standaard_id = k.id) as regels
    from knvb_standaard k where ${waar} order by k.seizoen desc`);
  return r.rows.map((x) => ({
    id: x.id,
    seizoen: x.seizoen,
    status: x.status,
    gepubliceerdOp: x.gepubliceerd_op ? new Date(x.gepubliceerd_op).toISOString() : null,
    regels: x.regels,
    versie: x.versie,
  }));
}

async function standaardDetail(db: Database, id: string) {
  const k = (await leesStandaarden(db, sql`k.id = ${id}::uuid`))[0];
  if (!k) throw nietGevonden();
  const r = await db.execute<Regeldb>(sql`
    select id, categorie, spelvorm, periodes, minuten_per_periode, time_out, wisselregel, max_wissels, veldafmeting, bron_url,
      ${versieVan(sql`gewijzigd_op`)} as versie
    from knvb_standaard_regel where knvb_standaard_id = ${id}::uuid`);
  const volgorde = (c: string) => (SPELVORMCATEGORIE as readonly string[]).indexOf(c);
  return {
    ...k,
    items: r.rows
      .sort((a, b) => volgorde(a.categorie) - volgorde(b.categorie))
      .map((x) => ({
        id: x.id,
        categorie: x.categorie,
        spelvorm: x.spelvorm,
        periodes: x.periodes,
        minutenPerPeriode: x.minuten_per_periode,
        timeOut: x.time_out,
        wisselregel: x.wisselregel,
        maxWissels: x.max_wissels,
        veldafmeting: x.veldafmeting,
        bronUrl: x.bron_url,
        versie: x.versie,
      })),
  };
}

/** Alleen een concept kan worden gewijzigd; een gepubliceerde standaard ligt vast (clubs hebben hem al). */
async function conceptVoorWijzigen(db: Database, id: string) {
  const r = await db.execute<{ status: string }>(sql`select status from knvb_standaard where id = ${id}::uuid for update`);
  if (!r.rows[0]) throw nietGevonden();
  if (r.rows[0].status !== "concept") throw new ApiFout(409, "standaard_gepubliceerd");
}

function controleerWissels(w: { wisselregel?: string; maxWissels?: number | null }) {
  if (w.wisselregel === "maximaal" && (w.maxWissels === null || w.maxWissels === undefined)) {
    throw veldFout("maxWissels", "verplicht", "Vul het maximale aantal wissels in");
  }
}

// --- Routes --------------------------------------------------------------------------------------

export function registreerPlatformroutes(app: FastifyInstance, omg: AuthOmgeving): void {
  const { pool } = omg;
  const alsBeheerder = <T>(req: FastifyRequest, werk: (db: Database) => Promise<T>) =>
    alsPlatform(pool, { accountId: req.platform!.accountId }, werk);

  void app.register(
    async (p) => {
      p.addHook("preValidation", app.vereisSessie());
      p.addHook("preValidation", async (req: FastifyRequest, reply: FastifyReply) => {
        if (reply.sent) return;
        const accountId = req.sessie!.accountId;
        const ok = await alsPlatform(pool, { accountId }, async (db) => {
          const r = await db.execute<{ ja: boolean }>(sql`select is_platformbeheerder as ja from account where id = ${accountId}::uuid`);
          return r.rows[0]?.ja === true;
        });
        if (!ok) throw new ApiFout(403, "geen_recht");
        req.platform = { accountId };
      });
      const r = p.withTypeProvider<ZodTypeProvider>();

      // --- P01 Clubs -----------------------------------------------------------------------------

      r.get(
        "/clubs",
        { schema: { tags, summary: "Alle clubs met kerncijfers, alleen aantallen (P01, D7)", querystring: platformClubsQuery, response: { 200: platformClubsAntwoord } } },
        async (req) =>
          alsBeheerder(req, async (db) => {
            const alle = await leesClubs(db);
            const actief = alle.filter((c) => c.status !== "gearchiveerd");
            return {
              kerncijfers: {
                clubs: actief.length,
                actieveTeams: actief.reduce((n, c) => n + c.actieveTeams, 0),
                actieveGebruikers: actief.reduce((n, c) => n + c.actieveGebruikers, 0),
                openUitnodigingen: actief.reduce((n, c) => n + c.openUitnodigingen, 0),
              },
              items: (req.query.status === "actief" ? actief : alle.filter((c) => c.status === "gearchiveerd")).map(zonderDetail),
              tellers: { actief: actief.length, gearchiveerd: alle.length - actief.length },
            };
          }),
      );

      r.get(
        "/clubs/:clubId",
        { schema: { tags, summary: "Club met abonnement en uitzonderingen, voor het zijpaneel (P01)", params: clubParams, response: { 200: platformClubDetail } } },
        async (req) => alsBeheerder(req, (db) => clubDetail(db, req.params.clubId)),
      );

      r.patch(
        "/clubs/:clubId/abonnement",
        { schema: { tags, summary: "Versie, abonnementsstatus, einddatum en uitzonderingen wijzigen, met reden (P01)", params: clubParams, body: abonnementWijzigen, response: { 200: platformClubDetail } } },
        async (req) =>
          alsBeheerder(req, async (db) => {
            const clubId = req.params.clubId;
            await db.execute(sql`select 1 from abonnement where club_id = ${clubId}::uuid for update`);
            const huidig = await clubDetail(db, clubId);
            controleerVersie({ versie: huidig.objectversie }, req.body.objectversie, huidig);
            const b = req.body;
            const oud = huidig.abonnement;
            const nieuw = {
              versie: b.versie ?? oud.versie,
              status: b.status ?? oud.status,
              einddatum: b.einddatum === undefined ? oud.einddatum : b.einddatum,
              notitie: b.notitie === undefined ? oud.notitie : b.notitie,
            };
            if (["proef", "opgezegd"].includes(nieuw.status) && !nieuw.einddatum) {
              throw veldFout("einddatum", "verplicht", "Vul een einddatum in bij proef of opgezegd");
            }
            if (nieuw.einddatum && nieuw.einddatum < oud.ingangsdatum) {
              throw veldFout("einddatum", "ongeldig", "De einddatum ligt voor de ingangsdatum");
            }
            const w: Wijziging[] = [];
            for (const veld of ["versie", "status", "einddatum"] as const) {
              if (nieuw[veld] !== oud[veld]) w.push({ veld, oud: oud[veld], nieuw: nieuw[veld] });
            }
            if (w.length || nieuw.notitie !== oud.notitie) {
              await db.execute(sql`
                update abonnement set versie = ${nieuw.versie}, status = ${nieuw.status}, einddatum = ${nieuw.einddatum}::date,
                  notitie = ${nieuw.notitie}
                where club_id = ${clubId}::uuid`);
            }
            const codes = new Map(huidig.functies.map((f) => [f.code, f]));
            for (const [i, u] of (b.uitzonderingen ?? []).entries()) {
              const f = codes.get(u.functieCode);
              if (!f) throw veldFout(`uitzonderingen.${i}.functieCode`, "onbekend", "Deze functie bestaat niet");
              if (f.uitzondering === u.stand) continue;
              if (u.stand === "volgens_versie") {
                await db.execute(sql`delete from abonnement_uitzondering where club_id = ${clubId}::uuid and functie_code = ${u.functieCode}`);
              } else {
                await db.execute(sql`
                  insert into abonnement_uitzondering (club_id, functie_code, stand, reden)
                  values (${clubId}::uuid, ${u.functieCode}, ${u.stand}, ${b.reden})
                  on conflict (club_id, functie_code) do update set stand = excluded.stand, reden = excluded.reden`);
              }
              w.push({ veld: `uitzondering ${f.naam}`, oud: f.uitzondering, nieuw: u.stand });
            }
            // De notitie is alleen voor platformbeheer en komt niet in het logboek van de club.
            if (w.length) await platformLog(db, clubId, "gewijzigd", "abonnement", [...w, { veld: "reden", oud: null, nieuw: b.reden }]);
            return clubDetail(db, clubId);
          }),
      );

      for (const [pad, van, naar, actie] of [
        ["archiveren", "actief", "gearchiveerd", "gearchiveerd"],
        ["heractiveren", "gearchiveerd", "actief", "hersteld"],
      ] as const) {
        r.post(
          `/clubs/:clubId/${pad}`,
          {
            schema: {
              tags,
              summary: pad === "archiveren" ? "Club archiveren: niemand van de club kan nog inloggen in de club (P01)" : "Gearchiveerde club heractiveren (P01)",
              params: clubParams,
              body: clubArchiveren,
              response: { 200: platformClubDetail },
            },
          },
          async (req) =>
            alsBeheerder(req, async (db) => {
              const c = await db.execute<{ status: string }>(sql`select status from club where id = ${req.params.clubId}::uuid for update`);
              if (!c.rows[0]) throw nietGevonden();
              if (c.rows[0].status !== van) throw new ApiFout(409, van === "actief" ? "club_gearchiveerd" : "club_niet_gearchiveerd");
              await db.execute(sql`update club set status = ${naar} where id = ${req.params.clubId}::uuid`);
              await platformLog(db, req.params.clubId, actie, "club", [
                { veld: "status", oud: van, nieuw: naar },
                { veld: "reden", oud: null, nieuw: req.body.reden },
              ]);
              return clubDetail(db, req.params.clubId);
            }),
        );
      }

      r.post(
        "/clubs/:clubId/uitnodiging-opnieuw",
        { schema: { tags, summary: "E01 opnieuw naar de clubbeheerders die hun account nog niet hebben geactiveerd (P01, B12)", params: clubParams, response: { 200: uitnodigingOpnieuwAntwoord } } },
        async (req) => {
          const n = await alsBeheerder(req, async (db) => {
            const c = await db.execute<{ status: string }>(sql`select status from club where id = ${req.params.clubId}::uuid`);
            if (!c.rows[0]) throw nietGevonden();
            if (c.rows[0].status !== "actief") throw new ApiFout(409, "club_gearchiveerd");
            await wisselNaarClub(db, req.params.clubId);
            const seizoen = await actiefSeizoen(db);
            const s = await db.execute<{ id: string; uitnodiging_id: string | null }>(sql`
              select s.id, (select u.id from uitnodiging u where u.staflid_id = s.id and u.soort = 'activatie'
                order by u.aangemaakt_op desc limit 1) as uitnodiging_id
              from staflid s join account a on a.id = s.account_id
              where s.clubrol = 'clubbeheerder' and s.status = 'actief' and a.status = 'niet_geactiveerd'`);
            if (!s.rows.length || !seizoen) throw new ApiFout(409, "geen_uitnodiging");
            for (const x of s.rows) {
              await verstuurActivatie(db, { appUrl: omg.appUrl, clubId: req.params.clubId, staflidId: x.id, seizoenId: seizoen.id, uitnodigingId: x.uitnodiging_id });
            }
            return s.rows.length;
          });
          omg.naMail?.();
          return { verstuurd: n };
        },
      );

      r.post(
        "/clubs/:clubId/clubbeheerders/:accountId/email",
        {
          schema: {
            tags,
            summary: "E-mailadres van een clubbeheerder die nog niet is geactiveerd: nieuwe link naar het nieuwe adres (P01, B12)",
            params: clubParams.extend({ accountId: z.uuid() }),
            body: clubbeheerderEmailWijzigen,
            response: { 200: clubbeheerderEmailGewijzigd },
          },
        },
        async (req) => {
          const nieuw = req.body.email.trim().toLowerCase();
          const verstuurd = await alsBeheerder(req, async (db) => {
            const c = await db.execute<{ status: string }>(sql`select status from club where id = ${req.params.clubId}::uuid`);
            if (!c.rows[0]) throw nietGevonden();
            if (c.rows[0].status !== "actief") throw new ApiFout(409, "club_gearchiveerd");
            await wisselNaarClub(db, req.params.clubId);
            const seizoen = await actiefSeizoen(db);
            const b = await db.execute<{ staflid_id: string; email: string; voornaam: string; achternaam: string; status: string }>(sql`
              select s.id as staflid_id, a.email, a.voornaam, a.achternaam, a.status
              from staflid s join account a on a.id = s.account_id
              where s.account_id = ${req.params.accountId}::uuid and s.clubrol = 'clubbeheerder' and s.status = 'actief'`);
            const oud = b.rows[0];
            if (!oud) throw nietGevonden();
            if (oud.status !== "niet_geactiveerd") throw new ApiFout(409, "account_al_actief");
            if (!seizoen) throw new ApiFout(409, "geen_uitnodiging");
            if (oud.email.toLowerCase() === nieuw) throw veldFout("email", "ongeldig", "Dit is al het e-mailadres van deze clubbeheerder");
            const dubbel = await db.execute(sql`
              select 1 from staflid s join account a on a.id = s.account_id where lower(a.email) = ${nieuw}`);
            if (dubbel.rows.length) throw veldFout("email", "bestaat_al", "Deze persoon staat al bij de staf van deze club");

            // Het staflid gaat over op het account van het nieuwe adres (nieuw, of een bestaand account elders).
            const a = await db.execute<{ account_id: string }>(sql`
              select account_id from account_voor_uitnodiging(${nieuw}, ${oud.voornaam}, ${oud.achternaam})`);
            const nieuwAccount = a.rows[0]!.account_id;
            await db.execute(sql`update staflid set account_id = ${nieuwAccount}::uuid where id = ${oud.staflid_id}::uuid`);
            const st = await db.execute<{ status: string }>(sql`select status from account where id = ${nieuwAccount}::uuid`);
            const u = await db.execute<{ id: string }>(sql`
              select id from uitnodiging where staflid_id = ${oud.staflid_id}::uuid and soort = 'activatie'
              order by aangemaakt_op desc limit 1`);
            const uitnodigingId = u.rows[0]?.id ?? null;

            let soort: "uitnodiging" | "melding";
            if (st.rows[0]!.status === "niet_geactiveerd") {
              // E01 met een nieuwe sleutel naar het nieuwe adres; de oude link werkt niet meer.
              await verstuurActivatie(db, { appUrl: omg.appUrl, clubId: req.params.clubId, staflidId: oud.staflid_id, seizoenId: seizoen.id, uitnodigingId });
              soort = "uitnodiging";
            } else {
              // Het adres heeft al een actief account: geen activatie, de oude link vervalt, E02 over de nieuwe rol.
              await db.execute(sql`
                update uitnodiging set status = 'ingetrokken', token_hash = ${hashSleutel(maakSleutel())}
                where staflid_id = ${oud.staflid_id}::uuid and soort = 'activatie' and status in ('gepland', 'verstuurd', 'verlopen')`);
              const { clubrollen } = await rollenVoorMail(db, oud.staflid_id, seizoen.id);
              await verstuurMelding(db, { appUrl: omg.appUrl, clubId: req.params.clubId, staflidId: oud.staflid_id, seizoenId: seizoen.id, nieuweRollen: clubrollen });
              soort = "melding";
            }
            await db.execute(sql`select account_verwijder_indien_ongebruikt(${req.params.accountId}::uuid)`);
            await log(db, {
              actie: "gewijzigd",
              objecttype: "staflid",
              objectId: oud.staflid_id,
              staflidId: oud.staflid_id,
              wijzigingen: [
                { veld: "email", oud: oud.email, nieuw },
                { veld: "reden", oud: null, nieuw: req.body.reden },
              ],
            });
            return soort;
          });
          omg.naMail?.();
          return { verstuurd };
        },
      );

      // --- P02 Club aanmaken ---------------------------------------------------------------------

      r.post(
        "/clubs",
        { schema: { tags, summary: "Club aanmaken met het lopende seizoen en de eerste clubbeheerder, die E01 krijgt (P02, B12)", body: clubAanmaken, response: { 201: clubAangemaakt } } },
        async (req, reply) => {
          const b = req.body;
          const { clubId, seizoen } = await alsBeheerder(req, async (db) => {
            const c = await db.execute<{ id: string }>(sql`
              insert into club (naam, plaats, knvb_relatiecode) values (${b.naam}, ${b.plaats}, ${b.knvbRelatiecode}) returning id`);
            const clubId = c.rows[0]!.id;
            await db.execute(sql`
              insert into abonnement (club_id, versie, status, einddatum) values (${clubId}::uuid, ${b.versie}, ${b.status}, ${b.einddatum}::date)`);
            await platformLog(db, clubId, "aangemaakt", "abonnement", [
              { veld: "versie", oud: null, nieuw: b.versie },
              { veld: "status", oud: null, nieuw: b.status },
            ]);
            const lopend = lopendSeizoen();
            const std = await db.execute<{ id: string; seizoen: string }>(sql`
              select id, seizoen from knvb_standaard where status = 'gepubliceerd' and seizoen <= ${lopend.naam}
              order by seizoen desc limit 1`);
            const standaard = std.rows[0] ?? null;

            // B12: verder als de api-rol binnen de nieuwe club.
            await wisselNaarClub(db, clubId);
            await log(db, { actie: "aangemaakt", objecttype: "club", objectId: clubId, objectnaam: b.naam.slice(0, 120) });
            const z1 = await db.execute<{ id: string }>(sql`
              insert into seizoen (club_id, naam, startdatum, einddatum, status, knvb_standaard_id)
              values (huidige_club(), ${lopend.naam}, ${lopend.startdatum}::date, ${lopend.einddatum}::date, 'actief', ${standaard?.id ?? null}::uuid)
              returning id`);
            const seizoenId = z1.rows[0]!.id;
            await log(db, { actie: "aangemaakt", objecttype: "seizoen", objectId: seizoenId, objectnaam: lopend.naam });
            const sv = standaard
              ? await db.execute(sql`
                  insert into spelvorm (club_id, seizoen_id, categorie, spelvorm, periodes, minuten_per_periode, time_out,
                    wisselregel, max_wissels, veldafmeting, bron)
                  select huidige_club(), ${seizoenId}::uuid, r.categorie, r.spelvorm, r.periodes, r.minuten_per_periode, r.time_out,
                    r.wisselregel, r.max_wissels, r.veldafmeting, 'knvb'
                  from knvb_standaard_regel r where r.knvb_standaard_id = ${standaard.id}::uuid`)
              : null;
            await nodigUit(db, {
              appUrl: omg.appUrl,
              b: { clubId, staflidId: "" },
              invoer: {
                email: b.clubbeheerder.email,
                voornaam: b.clubbeheerder.voornaam,
                achternaam: b.clubbeheerder.achternaam,
                telefoon: null,
                rollen: [],
                clubrol: "clubbeheerder",
                boodschap: null,
              },
            });
            return {
              clubId,
              seizoen: { id: seizoenId, naam: lopend.naam, knvbStandaard: standaard?.seizoen ?? null, spelvormen: sv?.rowCount ?? 0 },
            };
          });
          omg.naMail?.();
          const club = await alsBeheerder(req, async (db) => zonderDetail((await leesClubs(db, sql`c.id = ${clubId}::uuid`))[0]!));
          return reply.code(201).send({ club, seizoen });
        },
      );

      // --- P03 KNVB-standaarden ------------------------------------------------------------------

      r.get(
        "/knvb-standaarden",
        { schema: { tags, summary: "KNVB-standaarden per seizoen, nieuwste bovenaan (P03)", response: { 200: z.object({ items: z.array(knvbStandaardKort) }) } } },
        async (req) => alsBeheerder(req, async (db) => ({ items: (await leesStandaarden(db)).map(({ versie: _v, ...k }) => k) })),
      );

      r.get(
        "/knvb-standaarden/:standaardId",
        { schema: { tags, summary: "Een KNVB-standaard met de regels per categorie (P03)", params: standaardParams, response: { 200: knvbStandaardDetail } } },
        async (req) => alsBeheerder(req, (db) => standaardDetail(db, req.params.standaardId)),
      );

      r.post(
        "/knvb-standaarden",
        { schema: { tags, summary: "Nieuwe seizoensversie als concept, een kopie van de vorige standaard (P03)", body: knvbStandaardAanmaken, response: { 201: knvbStandaardDetail } } },
        async (req, reply) => {
          const d = await alsBeheerder(req, async (db) => {
            const n = await db.execute<{ id: string }>(sql`
              insert into knvb_standaard (seizoen, status) values (${req.body.seizoen}, 'concept') returning id`);
            const id = n.rows[0]!.id;
            await db.execute(sql`
              insert into knvb_standaard_regel (knvb_standaard_id, categorie, spelvorm, periodes, minuten_per_periode, time_out,
                wisselregel, max_wissels, veldafmeting, bron_url)
              select ${id}::uuid, r.categorie, r.spelvorm, r.periodes, r.minuten_per_periode, r.time_out, r.wisselregel, r.max_wissels,
                r.veldafmeting, r.bron_url
              from knvb_standaard_regel r
              where r.knvb_standaard_id = (select k.id from knvb_standaard k where k.seizoen < ${req.body.seizoen} order by k.seizoen desc limit 1)`);
            return standaardDetail(db, id);
          });
          return reply.code(201).send(d);
        },
      );

      r.delete(
        "/knvb-standaarden/:standaardId",
        { schema: { tags, summary: "Een concept verwijderen (P03)", params: standaardParams, response: { 204: z.null() } } },
        async (req, reply) => {
          await alsBeheerder(req, async (db) => {
            await conceptVoorWijzigen(db, req.params.standaardId);
            await db.execute(sql`delete from knvb_standaard where id = ${req.params.standaardId}::uuid`);
          });
          return reply.code(204).send(null);
        },
      );

      r.post(
        "/knvb-standaarden/:standaardId/regels",
        { schema: { tags, summary: "Regel toevoegen aan een concept (P03)", params: standaardParams, body: knvbRegelToevoegen, response: { 201: knvbStandaardDetail } } },
        async (req, reply) => {
          const d = await alsBeheerder(req, async (db) => {
            await conceptVoorWijzigen(db, req.params.standaardId);
            const w = req.body;
            controleerWissels(w);
            await db.execute(sql`
              insert into knvb_standaard_regel (knvb_standaard_id, categorie, spelvorm, periodes, minuten_per_periode, time_out,
                wisselregel, max_wissels, veldafmeting, bron_url)
              values (${req.params.standaardId}::uuid, ${w.categorie}, ${w.spelvorm}, ${w.periodes}, ${w.minutenPerPeriode}, ${w.timeOut},
                ${w.wisselregel}, ${w.wisselregel === "maximaal" ? w.maxWissels : null}, ${w.veldafmeting}, ${w.bronUrl})`);
            return standaardDetail(db, req.params.standaardId);
          });
          return reply.code(201).send(d);
        },
      );

      r.patch(
        "/knvb-standaarden/:standaardId/regels/:regelId",
        { schema: { tags, summary: "Regel van een concept wijzigen (P03)", params: regelParams, body: knvbRegelWijzigen, response: { 200: knvbStandaardDetail } } },
        async (req) =>
          alsBeheerder(req, async (db) => {
            await conceptVoorWijzigen(db, req.params.standaardId);
            const d = await standaardDetail(db, req.params.standaardId);
            const regel = d.items.find((x) => x.id === req.params.regelId);
            if (!regel) throw nietGevonden();
            controleerVersie(regel, req.body.versie, regel);
            const { versie: _v, ...invoer } = req.body;
            const n = { ...regel, ...Object.fromEntries(Object.entries(invoer).filter(([, v]) => v !== undefined)) };
            controleerWissels(n);
            await db.execute(sql`
              update knvb_standaard_regel set spelvorm = ${n.spelvorm}, periodes = ${n.periodes}, minuten_per_periode = ${n.minutenPerPeriode},
                time_out = ${n.timeOut}, wisselregel = ${n.wisselregel}, max_wissels = ${n.wisselregel === "maximaal" ? n.maxWissels : null},
                veldafmeting = ${n.veldafmeting}, bron_url = ${n.bronUrl}
              where id = ${req.params.regelId}::uuid`);
            return standaardDetail(db, req.params.standaardId);
          }),
      );

      r.delete(
        "/knvb-standaarden/:standaardId/regels/:regelId",
        { schema: { tags, summary: "Regel uit een concept verwijderen (P03)", params: regelParams, response: { 200: knvbStandaardDetail } } },
        async (req) =>
          alsBeheerder(req, async (db) => {
            await conceptVoorWijzigen(db, req.params.standaardId);
            const d = await db.execute(sql`
              delete from knvb_standaard_regel where id = ${req.params.regelId}::uuid and knvb_standaard_id = ${req.params.standaardId}::uuid`);
            if (!d.rowCount) throw nietGevonden();
            return standaardDetail(db, req.params.standaardId);
          }),
      );

      r.post(
        "/knvb-standaarden/:standaardId/publiceren",
        { schema: { tags, summary: "Publiceren: nieuwe clubs krijgen deze waarden, bestaande clubs zien de banner in S26 (P03)", params: standaardParams, response: { 200: knvbStandaardDetail } } },
        async (req) =>
          alsBeheerder(req, async (db) => {
            await conceptVoorWijzigen(db, req.params.standaardId);
            const n = await db.execute<{ n: number }>(sql`
              select count(*)::int as n from knvb_standaard_regel where knvb_standaard_id = ${req.params.standaardId}::uuid`);
            if (!n.rows[0]!.n) throw new ApiFout(422, "standaard_leeg");
            await db.execute(sql`update knvb_standaard set status = 'gepubliceerd', gepubliceerd_op = now() where id = ${req.params.standaardId}::uuid`);
            return standaardDetail(db, req.params.standaardId);
          }),
      );
    },
    { prefix: "/v1/platform" },
  );
}
