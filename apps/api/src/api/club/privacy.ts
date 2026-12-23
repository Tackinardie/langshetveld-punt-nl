/**
 * Privacy en logboek (hoofdmenu 08): Logboek (S22), Privacyverzoeken (S23) en Bewaartermijnen (S32).
 * Alleen voor de clubbeheerder. De kern van anonimiseren en verwijderen staat in ../privacy.ts.
 */
import {
  bewaartermijnenAntwoord,
  gegevensoverzicht,
  gegevensQuery,
  LOGBOEK_EXPORT_MAX,
  LOGBOEK_PER_KEER,
  LOGBOEK_SOORT,
  logboekAntwoord,
  logboekFilters,
  logboekQuery,
  nuAnonimiseren,
  persoonGevonden,
  personenQuery,
  PRIVACYVERZOEK_SIGNAAL_DAGEN,
  privacyverzoekAanmaken,
  privacyverzoekAfhandelen,
  privacyverzoekRij,
  privacyverzoekUitvoeren,
  type Logboekfilters,
  type Logboekrij,
} from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import type { Database } from "../../db/verbinding.js";
import { linkOfNull, verwijderStil, type Opslag } from "../../opslag/opslag.js";
import { anonimiseerDatum, vandaagNL } from "../bewaartermijn.js";
import { inClub } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { gegevensPdf, gegevensSpeler, gegevensStaflid } from "../gegevensoverzicht.js";
import { log } from "../logboek.js";
import {
  anonimiseerSpeler,
  anonimiseerStaflid,
  controleerBevestiging,
  naamVoorBevestiging,
  spelernaam,
  staflidnaam,
  verwijderSpeler,
} from "../privacy.js";
import { lijstParam } from "../sqlhulp.js";
import { clubParams } from "./params.js";

const tags = ["Privacy en logboek"];
const verzoekParams = clubParams.extend({ verzoekId: z.uuid() });
const spelerParams = clubParams.extend({ spelerId: z.uuid() });

// --- S22 Logboek ---------------------------------------------------------------------------------

export type Logboekrijdb = {
  id: string;
  tijd: string;
  actor_staflid_id: string | null;
  wie: string;
  actor_foto: string | null;
  actie: Logboekrij["actie"];
  objecttype: Logboekrij["objecttype"];
  object_id: string | null;
  objectnaam: string | null;
  speler_id: string | null;
  staflid_id: string | null;
  persoonnaam: string | null;
  kanaal: Logboekrij["kanaal"];
  wijzigingen: Logboekrij["wijzigingen"];
  referentie: string | null;
  import_id: string | null;
};

/** Getoonde naam van het object: bij een speler of staflid de (geanonimiseerde) naam, anders wat er staat. */
const objectnaam = sql`(case when l.objecttype = 'speler' and l.speler_id is not null then ${spelernaam("sp")}
  when l.objecttype = 'staflid' and l.staflid_id is not null then ${staflidnaam("ps", "pa")} else l.objectnaam end)`;
const persoonnaam = sql`(case when l.speler_id is not null then ${spelernaam("sp")}
  when l.staflid_id is not null then ${staflidnaam("ps", "pa")} end)`;

const zoekpatroon = (t: string) => `%${t.replace(/[\\%_]/g, (x) => `\\${x}`)}%`;
const dagstart = (d: string) => sql`(${d}::date::timestamp at time zone 'Europe/Amsterdam')`;

function logboekWaar(f: Logboekfilters): SQL {
  const delen: SQL[] = [sql`true`];
  if (f.van) delen.push(sql`l.tijd >= ${dagstart(f.van)}`);
  if (f.tot) delen.push(sql`l.tijd < (${f.tot}::date + 1)::timestamp at time zone 'Europe/Amsterdam'`);
  if (f.door) delen.push(sql`l.actor_staflid_id = ${f.door}::uuid`);
  if (f.speler) delen.push(sql`l.speler_id = ${f.speler}::uuid`);
  if (f.staflid) delen.push(sql`l.staflid_id = ${f.staflid}::uuid`);
  if (f.soort) delen.push(sql`l.objecttype = any(${lijstParam(LOGBOEK_SOORT[f.soort], "text")})`);
  if (f.actie) delen.push(sql`l.actie = ${f.actie}`);
  if (f.kanaal) delen.push(sql`l.kanaal = ${f.kanaal}`);
  if (f.zoek) {
    const p = zoekpatroon(f.zoek);
    delen.push(sql`(${objectnaam} ilike ${p} or ${persoonnaam} ilike ${p})`);
  }
  return sql.join(delen, sql` and `);
}

/** Een regel van het logboek zoals S22 en Overzicht (S06) hem tonen. */
export async function logboekrijVan(opslag: Opslag, x: Logboekrijdb) {
  return {
    id: x.id,
    tijd: x.tijd,
    wie: { staflidId: x.actor_staflid_id, naam: x.wie, profielfoto: await linkOfNull(opslag, x.actor_foto) },
    actie: x.actie,
    objecttype: x.objecttype,
    objectId: x.object_id,
    objectnaam: x.objectnaam,
    persoon: x.speler_id
      ? { soort: "speler" as const, id: x.speler_id, naam: x.persoonnaam! }
      : x.staflid_id
        ? { soort: "staflid" as const, id: x.staflid_id, naam: x.persoonnaam! }
        : null,
    kanaal: x.kanaal,
    wijzigingen: x.wijzigingen,
    referentie: x.referentie,
    importId: x.import_id,
  };
}

export function leesLogboek(db: Database, waar: SQL, limiet: number) {
  return db.execute<Logboekrijdb>(sql`
    select l.id, to_char(l.tijd at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as tijd, l.actor_staflid_id,
      case when l.actor_staflid_id is not null then ${staflidnaam("ast", "aa")} when l.kanaal = 'support' then 'Support' when l.kanaal = 'platformbeheer' then 'Platformbeheer' when l.kanaal = 'ai_koppeling' then 'MCP-koppeling (clubsleutel)' else 'Systeem' end as wie,
      aa.profielfoto as actor_foto, l.actie, l.objecttype, l.object_id, ${objectnaam} as objectnaam,
      l.speler_id, l.staflid_id, ${persoonnaam} as persoonnaam, l.kanaal, l.wijzigingen, l.referentie, l.import_id
    from logboek l
    left join staflid ast on ast.id = l.actor_staflid_id left join account aa on aa.id = ast.account_id
    left join speler sp on sp.id = l.speler_id
    left join staflid ps on ps.id = l.staflid_id left join account pa on pa.id = ps.account_id
    where ${waar}
    order by l.tijd desc, l.id desc
    limit ${limiet}`);
}

// De cursor is de tijd (op de microseconde) en het id van de laatste regel.
const maakCursor = (r: Logboekrijdb) => Buffer.from(`${r.tijd}|${r.id}`).toString("base64url");
function leesCursor(na: string): SQL {
  const [tijd, id] = Buffer.from(na, "base64url").toString().split("|");
  const geldig =
    tijd && id && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(tijd) && z.uuid().safeParse(id).success;
  if (!geldig) throw veldFout("na", "ongeldig", "Deze cursor klopt niet; begin opnieuw bovenaan");
  return sql`(l.tijd, l.id) < (${tijd}::timestamptz, ${id}::uuid)`;
}

const csvVeld = (v: unknown) => {
  const t = v === null || v === undefined ? "" : String(v);
  const veilig = /^[=+\-@]/.test(t) ? `'${t}` : t;
  return /[";\n\r]/.test(veilig) ? `"${veilig.replaceAll('"', '""')}"` : veilig;
};
const waardeTekst = (v: unknown) => (v === null || v === undefined ? "leeg" : typeof v === "object" ? JSON.stringify(v) : String(v));

// --- S23 Privacyverzoeken ------------------------------------------------------------------------

type Verzoekrijdb = {
  id: string;
  persoonsoort: "speler" | "staflid";
  persoon_id: string;
  naam: string;
  soort: z.infer<typeof privacyverzoekRij>["soort"];
  ingediend_door: z.infer<typeof privacyverzoekRij>["ingediendDoor"];
  ontvangen_op: string;
  uiterste_datum: string;
  status: "open" | "afgehandeld";
  afgehandeld_op: Date | null;
  uitgevoerd_door: string | null;
  uitkomst: string | null;
  signaal: boolean;
};

async function leesVerzoeken(db: Database, waar: SQL = sql`true`) {
  const r = await db.execute<Verzoekrijdb>(sql`
    select v.id, v.persoonsoort, v.persoon_id,
      case when v.persoonsoort = 'speler' then ${spelernaam("sp")} else ${staflidnaam("ps", "pa")} end as naam,
      v.soort, v.ingediend_door, v.ontvangen_op::text, v.uiterste_datum::text, v.status, v.afgehandeld_op, v.uitkomst,
      case when v.uitgevoerd_door is null then null else ${staflidnaam("us", "ua")} end as uitgevoerd_door,
      (v.status = 'open' and v.uiterste_datum <= current_date + ${PRIVACYVERZOEK_SIGNAAL_DAGEN}::int) as signaal
    from privacyverzoek v
    left join speler sp on v.persoonsoort = 'speler' and sp.id = v.persoon_id
    left join staflid ps on v.persoonsoort = 'staflid' and ps.id = v.persoon_id left join account pa on pa.id = ps.account_id
    left join staflid us on us.id = v.uitgevoerd_door left join account ua on ua.id = us.account_id
    where ${waar}
    order by (v.status = 'open') desc, case when v.status = 'open' then v.uiterste_datum end, v.ontvangen_op desc, v.aangemaakt_op desc`);
  return r.rows.map((x) => ({
    id: x.id,
    persoon: { soort: x.persoonsoort, id: x.persoon_id, naam: x.naam },
    soort: x.soort,
    ingediendDoor: x.ingediend_door,
    ontvangenOp: x.ontvangen_op,
    uitersteDatum: x.uiterste_datum,
    status: x.status,
    afgehandeldOp: x.afgehandeld_op ? new Date(x.afgehandeld_op).toISOString() : null,
    uitgevoerdDoor: x.uitgevoerd_door,
    uitkomst: x.uitkomst,
    signaal: x.signaal,
  }));
}

async function eenVerzoek(db: Database, id: string, opslot = false) {
  if (opslot) await db.execute(sql`select 1 from privacyverzoek where id = ${id}::uuid for update`);
  const v = (await leesVerzoeken(db, sql`v.id = ${id}::uuid`))[0];
  if (!v) throw nietGevonden();
  return v;
}

/** Zet een verzoek op afgehandeld en legt de uitkomst vast in het logboek (S23 Acceptatie). */
async function rondAf(db: Database, v: Awaited<ReturnType<typeof eenVerzoek>>, uitkomst: string | null) {
  await db.execute(sql`
    update privacyverzoek set status = 'afgehandeld', afgehandeld_op = now(), uitgevoerd_door = huidig_staflid(),
      uitkomst = ${uitkomst}, gewijzigd_op = now(), gewijzigd_door = huidig_staflid()
    where id = ${v.id}::uuid`);
  await log(db, {
    actie: "privacyverzoek",
    objecttype: "privacyverzoek",
    objectId: v.id,
    spelerId: v.persoon.soort === "speler" ? v.persoon.id : null,
    staflidId: v.persoon.soort === "staflid" ? v.persoon.id : null,
    wijzigingen: [
      { veld: "status", oud: "open", nieuw: "afgehandeld" },
      { veld: "soort", oud: null, nieuw: v.soort },
      ...(uitkomst ? [{ veld: "uitkomst", oud: null, nieuw: uitkomst }] : []),
    ],
  });
}

function vereisOpen(v: { status: string }) {
  if (v.status !== "open") throw new ApiFout(409, "verzoek_afgehandeld");
}

export async function privacyroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  const r = app.withTypeProvider<ZodTypeProvider>();
  const ruimOp = (sleutel: string | null) => verwijderStil(opslag, sleutel, (f) => app.log.warn({ err: f }, "bestand niet verwijderd"));

  // --- S22 Logboek -------------------------------------------------------------------------------

  r.get(
    "/logboek",
    {
      config: { actie: "logboek.inzien" },
      schema: { tags, summary: "Logboek, nieuwste bovenaan, per 50 regels (S22, B3e)", params: clubParams, querystring: logboekQuery, response: { 200: logboekAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { na, ...filters } = req.query;
        const waar = na ? sql`${logboekWaar(filters)} and ${leesCursor(na)}` : logboekWaar(filters);
        const rijen = (await leesLogboek(db, waar, LOGBOEK_PER_KEER + 1)).rows;
        const meer = rijen.length > LOGBOEK_PER_KEER;
        const pagina = rijen.slice(0, LOGBOEK_PER_KEER);
        const items = await Promise.all(pagina.map((x) => logboekrijVan(opslag, x)));
        return { items, volgende: meer ? maakCursor(pagina.at(-1)!) : null };
      }),
  );

  r.post(
    "/logboek/export",
    {
      config: { actie: "logboek.inzien" },
      schema: { tags, summary: "Logboek als CSV, met de actieve filters (S22)", params: clubParams, body: logboekFilters, response: { 200: z.string() } },
    },
    async (req, reply) => {
      const csv = await inClub(pool, req, async (db) => {
        const rijen = (await leesLogboek(db, logboekWaar(req.body), LOGBOEK_EXPORT_MAX + 1)).rows;
        if (rijen.length > LOGBOEK_EXPORT_MAX) throw new ApiFout(422, "export_te_groot", { maximum: LOGBOEK_EXPORT_MAX });
        const lokaal = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam", dateStyle: "short", timeStyle: "medium" });
        const kop = ["Tijd", "Wie", "Actie", "Soort object", "Object", "Persoon", "Kanaal", "Wijzigingen", "Referentie"];
        const regels = rijen.map((x) =>
          [
            lokaal.format(new Date(x.tijd)),
            x.wie,
            x.actie,
            x.objecttype,
            x.objectnaam,
            x.persoonnaam,
            x.kanaal,
            (x.wijzigingen ?? []).map((w) => `${w.veld}: ${waardeTekst(w.oud)} → ${waardeTekst(w.nieuw)}`).join("; "),
            x.referentie,
          ]
            .map(csvVeld)
            .join(";"),
        );
        await log(db, {
          actie: "geexporteerd",
          objecttype: "club",
          objectId: req.beheer!.clubId,
          objectnaam: "Logboek",
          wijzigingen: [{ veld: "regels", oud: null, nieuw: rijen.length }],
        });
        return `\uFEFF${[kop.join(";"), ...regels].join("\r\n")}\r\n`;
      });
      void reply.header("content-type", "text/csv; charset=utf-8").header("content-disposition", `attachment; filename="logboek.csv"`);
      return csv;
    },
  );

  // --- S23 Privacyverzoeken ----------------------------------------------------------------------

  r.get(
    "/privacyverzoeken",
    {
      config: { actie: "privacy.beheren" },
      schema: { tags, summary: "Privacyverzoeken, open bovenaan (S23)", params: clubParams, response: { 200: z.object({ items: z.array(privacyverzoekRij) }) } },
    },
    async (req) => inClub(pool, req, async (db) => ({ items: await leesVerzoeken(db) })),
  );

  r.get(
    "/privacyverzoeken/personen",
    {
      config: { actie: "privacy.beheren" },
      schema: { tags, summary: "Persoon zoeken voor een nieuw verzoek: spelers (ook vertrokken) en staf (S23 stap 01)", params: clubParams, querystring: personenQuery, response: { 200: z.object({ items: z.array(persoonGevonden) }) } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const p = zoekpatroon(req.query.zoek);
        const res = await db.execute<{ soort: "speler" | "staflid"; id: string; naam: string; toelichting: string }>(sql`
          (select 'speler' as soort, sp.id, ${spelernaam("sp")} as naam,
             sp.geboortejaar || case when sp.status = 'vertrokken' then ' · vertrokken' else '' end as toelichting
           from speler sp
           where sp.status <> 'geanonimiseerd' and ${spelernaam("sp")} ilike ${p})
          union all
          (select 'staflid', s.id, ${staflidnaam("s", "a")}, 'Staflid · ' || a.email
           from staflid s join account a on a.id = s.account_id
           where s.status = 'actief' and (${staflidnaam("s", "a")} ilike ${p} or a.email ilike ${p}))
          order by naam limit 20`);
        return { items: res.rows };
      }),
  );

  r.post(
    "/privacyverzoeken",
    {
      config: { actie: "privacy.beheren" },
      schema: { tags, summary: "Nieuw privacyverzoek vastleggen (S23 stap 01–02)", params: clubParams, body: privacyverzoekAanmaken, response: { 201: privacyverzoekRij } },
    },
    async (req, reply) => {
      const v = await inClub(pool, req, async (db) => {
        const b = req.body;
        try {
          await naamVoorBevestiging(db, b.persoonsoort, b.persoonId);
        } catch (f) {
          if (f instanceof ApiFout && f.status === 404) throw veldFout("persoonId", "onbekend");
          throw f;
        }
        const n = await db.execute<{ id: string }>(sql`
          insert into privacyverzoek (club_id, persoonsoort, persoon_id, soort, ingediend_door, ontvangen_op, aangemaakt_door, gewijzigd_door)
          values (huidige_club(), ${b.persoonsoort}, ${b.persoonId}::uuid, ${b.soort}, ${b.ingediendDoor}, ${b.ontvangenOp}::date,
            huidig_staflid(), huidig_staflid())
          returning id`);
        const id = n.rows[0]!.id;
        await log(db, {
          actie: "aangemaakt",
          objecttype: "privacyverzoek",
          objectId: id,
          spelerId: b.persoonsoort === "speler" ? b.persoonId : null,
          staflidId: b.persoonsoort === "staflid" ? b.persoonId : null,
          wijzigingen: [
            { veld: "soort", oud: null, nieuw: b.soort },
            { veld: "ingediendDoor", oud: null, nieuw: b.ingediendDoor },
            { veld: "ontvangenOp", oud: null, nieuw: b.ontvangenOp },
          ],
        });
        return eenVerzoek(db, id);
      });
      return reply.code(201).send(v);
    },
  );

  r.get(
    "/privacyverzoeken/:verzoekId/gegevens",
    {
      config: { actie: "privacy.beheren" },
      schema: {
        tags,
        summary: "Alle gegevens over de persoon, als JSON of PDF (S23 Inzage en Export)",
        params: verzoekParams,
        querystring: gegevensQuery,
        response: { 200: z.union([gegevensoverzicht, z.instanceof(Buffer)]) },
      },
    },
    async (req, reply) => {
      const overzicht = await inClub(pool, req, async (db) => {
        const v = await eenVerzoek(db, req.params.verzoekId);
        const o = v.persoon.soort === "speler" ? await gegevensSpeler(db, v.persoon.id) : await gegevensStaflid(db, v.persoon.id);
        await log(db, {
          actie: v.soort === "inzage" ? "ingezien" : "geexporteerd",
          objecttype: v.persoon.soort,
          objectId: v.persoon.id,
          spelerId: v.persoon.soort === "speler" ? v.persoon.id : null,
          staflidId: v.persoon.soort === "staflid" ? v.persoon.id : null,
          wijzigingen: [{ veld: "formaat", oud: null, nieuw: req.query.formaat }],
        });
        return o;
      });
      if (req.query.formaat === "json") return overzicht;
      const pdf = await gegevensPdf(overzicht);
      void reply.header("content-type", "application/pdf").header("content-disposition", `attachment; filename="gegevensoverzicht.pdf"`);
      return pdf;
    },
  );

  r.post(
    "/privacyverzoeken/:verzoekId/afhandelen",
    {
      config: { actie: "privacy.beheren" },
      schema: { tags, summary: "Inzage, export of correctie afhandelen met een uitkomst (S23)", params: verzoekParams, body: privacyverzoekAfhandelen, response: { 200: privacyverzoekRij } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const v = await eenVerzoek(db, req.params.verzoekId, true);
        vereisOpen(v);
        if (v.soort === "anonimiseren" || v.soort === "verwijderen") throw new ApiFout(409, "verkeerde_soort");
        await rondAf(db, v, req.body.uitkomst);
        return eenVerzoek(db, v.id);
      }),
  );

  for (const soort of ["anonimiseren", "verwijderen"] as const) {
    r.post(
      `/privacyverzoeken/:verzoekId/${soort}`,
      {
        config: { actie: "privacy.beheren" },
        schema: {
          tags,
          summary:
            soort === "anonimiseren"
              ? "Persoon anonimiseren, met de naam overgetypt (S23)"
              : "Persoon volledig verwijderen, met de naam overgetypt (S23)",
          params: verzoekParams,
          body: privacyverzoekUitvoeren,
          response: { 200: privacyverzoekRij },
        },
      },
      async (req) => {
        const { v, foto } = await inClub(pool, req, async (db) => {
          const v = await eenVerzoek(db, req.params.verzoekId, true);
          vereisOpen(v);
          if (v.soort !== soort) throw new ApiFout(409, "verkeerde_soort");
          const p = v.persoon;
          controleerBevestiging(await naamVoorBevestiging(db, p.soort, p.id), req.body.bevestiging);
          let foto: string | null;
          if (p.soort === "speler") foto = soort === "anonimiseren" ? await anonimiseerSpeler(db, p.id) : await verwijderSpeler(db, p.id);
          else foto = await anonimiseerStaflid(db, req.beheer!, p.id, soort === "verwijderen");
          await rondAf(db, v, req.body.uitkomst);
          return { v: await eenVerzoek(db, v.id), foto };
        });
        await ruimOp(foto);
        return v;
      },
    );
  }

  // --- S32 Bewaartermijnen -----------------------------------------------------------------------

  r.get(
    "/bewaartermijnen",
    {
      config: { actie: "privacy.beheren" },
      schema: { tags, summary: "Vertrokken spelers met de datum van anonimiseren, eerstvolgende bovenaan (S32)", params: clubParams, response: { 200: bewaartermijnenAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const c = await db.execute<{ termijn: number }>(sql`select bewaartermijn_seizoenen as termijn from club where id = huidige_club()`);
        const res = await db.execute<{ id: string; naam: string; geboortejaar: number; vertrekdatum: string; anonimiseer_op: string; binnen30: boolean }>(sql`
          select sp.id, ${spelernaam("sp")} as naam, sp.geboortejaar, sp.vertrekdatum::text,
            ${anonimiseerDatum("sp", c.rows[0]!.termijn)}::text as anonimiseer_op,
            ${anonimiseerDatum("sp", c.rows[0]!.termijn)} <= ${vandaagNL} + 30 as binnen30
          from speler sp where sp.status = 'vertrokken'
          order by ${anonimiseerDatum("sp", c.rows[0]!.termijn)}, sp.achternaam, sp.voornaam`);
        const items = res.rows.map((x) => ({
          spelerId: x.id,
          naam: x.naam,
          geboortejaar: x.geboortejaar,
          vertrekdatum: x.vertrekdatum,
          anonimiseerOp: x.anonimiseer_op,
          binnen30Dagen: x.binnen30,
        }));
        return { bewaartermijnSeizoenen: c.rows[0]!.termijn, items, binnen30Dagen: items.filter((i) => i.binnen30Dagen).length };
      }),
  );

  r.post(
    "/bewaartermijnen/:spelerId/anonimiseren",
    {
      config: { actie: "privacy.beheren" },
      schema: { tags, summary: "Vertrokken speler nu anonimiseren, met de naam overgetypt (S32)", params: spelerParams, body: nuAnonimiseren, response: { 204: z.null() } },
    },
    async (req, reply) => {
      const foto = await inClub(pool, req, async (db) => {
        const s = await db.execute<{ status: string }>(sql`select status from speler where id = ${req.params.spelerId}::uuid for update`);
        if (!s.rows[0]) throw nietGevonden();
        if (s.rows[0].status !== "vertrokken") throw new ApiFout(409, "niet_vertrokken");
        controleerBevestiging(await naamVoorBevestiging(db, "speler", req.params.spelerId), req.body.bevestiging);
        return anonimiseerSpeler(db, req.params.spelerId);
      });
      await ruimOp(foto);
      return reply.code(204).send(null);
    },
  );
}
