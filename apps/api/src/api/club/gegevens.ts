/** Club › Clubgegevens (S07), Huisstijl (S30, met het logo: B6) en Instellingen (S31). */
import {
  bewaartermijnGevolgen,
  BEWAARTERMIJN_SEIZOENEN,
  clubgegevens,
  clubgegevensWijzigen,
  huisstijl,
  huisstijlWijzigen,
  instellingen,
  instellingenWijzigen,
  MAX_BESTAND,
  uitsnedeQuery,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Database } from "../../db/verbinding.js";
import { inClub } from "../beheer.js";
import { log } from "../logboek.js";
import { alleenGewijzigd, controleerVersie, verschillen } from "../versie.js";
import { lijstParam } from "../sqlhulp.js";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import { verwerkLogo } from "../../opslag/beeld.js";
import { linkOfNull, type Opslag } from "../../opslag/opslag.js";
import { bestandssleutel, ruweInhoud, vervangBestand } from "../../opslag/upload.js";
import { clubParams } from "./params.js";
import { anonimiseerDatum } from "../bewaartermijn.js";

type Clubrij = {
  id: string;
  naam: string;
  korteNaam: string | null;
  plaats: string;
  knvbRelatiecode: string | null;
  logo: string | null;
  kleur1: string | null;
  kleur2: string | null;
  kleur3: string | null;
  bewaartermijnSeizoenen: number;
  profielfotosSpelers: boolean;
  tweestapVerplichtStaf: boolean;
  evaluatiesZichtbaarVoor: string[];
  versie: string;
};

async function leesClub(db: Database, voorWijzigen = false): Promise<Clubrij> {
  const r = await db.execute<Clubrij>(sql`
    select id, naam, korte_naam as "korteNaam", plaats, knvb_relatiecode as "knvbRelatiecode", logo,
      kleur_1 as "kleur1", kleur_2 as "kleur2", kleur_3 as "kleur3",
      bewaartermijn_seizoenen as "bewaartermijnSeizoenen", profielfotos_spelers as "profielfotosSpelers",
      tweestap_verplicht_staf as "tweestapVerplichtStaf", evaluaties_zichtbaar_voor as "evaluatiesZichtbaarVoor",
      ((extract(epoch from gewijzigd_op) * 1000000)::bigint)::text as versie
    from club where id = huidige_club()
    ${voorWijzigen ? sql`for update` : sql``}`);
  return r.rows[0]!;
}

async function gegevens(db: Database) {
  const c = await leesClub(db);
  const beheerders = await db.execute<{
    staflidId: string;
    voornaam: string;
    achternaam: string;
    email: string;
    laatstIngelogdOp: Date | null;
  }>(sql`
    select s.id as "staflidId", a.voornaam, a.achternaam, a.email, a.laatst_ingelogd_op as "laatstIngelogdOp"
    from staflid s join account a on a.id = s.account_id
    where s.clubrol = 'clubbeheerder' and s.status = 'actief'
    order by a.achternaam, a.voornaam`);
  const ab = await db.execute<{ versie: string; status: string; einddatum: string | null }>(sql`
    select versie, status, einddatum::text from abonnement where club_id = huidige_club()`);
  return {
    id: c.id,
    naam: c.naam,
    korteNaam: c.korteNaam,
    plaats: c.plaats,
    knvbRelatiecode: c.knvbRelatiecode,
    versie: c.versie,
    clubbeheerders: beheerders.rows.map((b) => ({
      ...b,
      laatstIngelogdOp: b.laatstIngelogdOp ? new Date(b.laatstIngelogdOp).toISOString() : null,
    })),
    abonnement: ab.rows[0] ?? { versie: "topklasse", status: "pilot", einddatum: null },
  };
}

const huisstijlVan = async (opslag: Opslag, c: Clubrij) => ({
  logo: await linkOfNull(opslag, c.logo),
  kleur1: c.kleur1,
  kleur2: c.kleur2,
  kleur3: c.kleur3,
  versie: c.versie,
});

const instellingenVan = (c: Clubrij) => ({
  bewaartermijnSeizoenen: c.bewaartermijnSeizoenen,
  profielfotosSpelers: c.profielfotosSpelers,
  tweestapVerplichtStaf: c.tweestapVerplichtStaf,
  evaluatiesZichtbaarVoor: c.evaluatiesZichtbaarVoor as z.infer<typeof instellingen>["evaluatiesZichtbaarVoor"],
  versie: c.versie,
});

const KOLOM: Record<string, string> = {
  naam: "naam",
  korteNaam: "korte_naam",
  plaats: "plaats",
  knvbRelatiecode: "knvb_relatiecode",
  kleur1: "kleur_1",
  kleur2: "kleur_2",
  kleur3: "kleur_3",
  bewaartermijnSeizoenen: "bewaartermijn_seizoenen",
  profielfotosSpelers: "profielfotos_spelers",
  tweestapVerplichtStaf: "tweestap_verplicht_staf",
  evaluatiesZichtbaarVoor: "evaluaties_zichtbaar_voor",
};

/** Wijzigt kolommen van de eigen club; alleen de velden die echt anders zijn (B5b). */
async function wijzigClub(db: Database, w: Record<string, unknown>, extra = sql``) {
  const delen = Object.entries(w).map(([k, v]) =>
    k === "evaluatiesZichtbaarVoor"
      ? sql`${sql.identifier(KOLOM[k]!)} = ${lijstParam(v as string[], "text")}`
      : sql`${sql.identifier(KOLOM[k]!)} = ${v}`,
  );
  if (delen.length === 0) return;
  await db.execute(sql`update club set ${sql.join(delen, sql`, `)} ${extra} where id = huidige_club()`);
}

/** S31: hoeveel spelers door een kortere termijn eerder worden geanonimiseerd (rekenregel in bewaartermijn.ts). */
export async function gevolgenBewaartermijn(db: Database, nieuw: number, huidig: number) {
  if (nieuw >= huidig) return { bewaartermijnSeizoenen: nieuw, eerder: 0, binnen30Dagen: 0 };
  const r = await db.execute<{ eerder: number; binnen30: number }>(sql`
    select count(*)::int as eerder,
      count(*) filter (where ${anonimiseerDatum("sp", nieuw)} <= current_date + 30)::int as binnen30
    from speler sp where sp.status = 'vertrokken' and ${anonimiseerDatum("sp", nieuw)} < ${anonimiseerDatum("sp", huidig)}`);
  return { bewaartermijnSeizoenen: nieuw, eerder: r.rows[0]!.eerder, binnen30Dagen: r.rows[0]!.binnen30 };
}

export async function gegevensroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["Club"];

  // --- S07 Clubgegevens -------------------------------------------------------------------------
  r.get(
    "/club",
    { config: { actie: "club.inzien" }, schema: { tags, summary: "Clubgegevens (S07)", params: clubParams, response: { 200: clubgegevens } } },
    async (req) => inClub(pool, req, gegevens),
  );

  r.patch(
    "/club",
    {
      config: { actie: "club.wijzigen" },
      schema: { tags, summary: "Clubgegevens wijzigen (S07)", params: clubParams, body: clubgegevensWijzigen, response: { 200: clubgegevens } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { versie, ...nieuw } = req.body;
        const huidig = await leesClub(db, true);
        controleerVersie(huidig, versie, await gegevens(db));
        const w = alleenGewijzigd(huidig, nieuw);
        await wijzigClub(db, w);
        await log(db, { actie: "gewijzigd", objecttype: "club", objectId: huidig.id, objectnaam: w.naam ?? huidig.naam, wijzigingen: verschillen(huidig, nieuw) });
        return gegevens(db);
      }),
  );

  // --- S30 Huisstijl ----------------------------------------------------------------------------
  r.get(
    "/club/huisstijl",
    { config: { actie: "club.inzien" }, schema: { tags, summary: "Huisstijl (S30)", params: clubParams, response: { 200: huisstijl } } },
    async (req) => inClub(pool, req, async (db) => huisstijlVan(opslag, await leesClub(db))),
  );

  r.patch(
    "/club/huisstijl",
    {
      config: { actie: "club.kleuren" },
      schema: {
        tags,
        summary: "Clubkleuren wijzigen of herstellen naar standaard (S30)",
        params: clubParams,
        body: huisstijlWijzigen,
        response: { 200: huisstijl },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { versie, ...nieuw } = req.body;
        const huidig = await leesClub(db, true);
        controleerVersie(huidig, versie, await huisstijlVan(opslag, huidig));
        await wijzigClub(db, alleenGewijzigd(huidig, nieuw));
        await log(db, { actie: "gewijzigd", objecttype: "club", objectId: huidig.id, objectnaam: huidig.naam, wijzigingen: verschillen(huidig, nieuw) });
        return await huisstijlVan(opslag, await leesClub(db));
      }),
  );

  // --- S30 Logo (B6): PNG, JPG of SVG tot 2 MB; opgeslagen als PNG van 512 × 512 px -------------
  r.put(
    "/club/huisstijl/logo",
    {
      config: { actie: "club.logo" },
      bodyLimit: MAX_BESTAND.logo,
      schema: {
        tags,
        summary: "Logo uploaden (S30): ruwe inhoud als image/png, image/jpeg of image/svg+xml, met het uitsnedevak in de query",
        params: clubParams,
        querystring: uitsnedeQuery,
        response: { 200: huisstijl },
      },
    },
    async (req) => {
      const { x, y, grootte } = req.query;
      const beeld = await verwerkLogo(ruweInhoud(req), grootte === undefined ? undefined : { x: x!, y: y!, grootte });
      const sleutel = bestandssleutel(req.params.clubId, "logo", beeld.extensie);
      return vervangBestand(opslag, req, { sleutel, beeld }, () =>
        inClub(pool, req, async (db) => {
          const huidig = await leesClub(db, true);
          await db.execute(sql`update club set logo = ${sleutel} where id = huidige_club()`);
          await log(db, {
            actie: "gewijzigd",
            objecttype: "club",
            objectId: huidig.id,
            objectnaam: huidig.naam,
            wijzigingen: [{ veld: "logo", oud: huidig.logo ? "logo" : null, nieuw: "nieuw logo" }],
          });
          return { antwoord: await huisstijlVan(opslag, await leesClub(db)), oud: huidig.logo };
        }),
      );
    },
  );

  r.delete(
    "/club/huisstijl/logo",
    {
      config: { actie: "club.logo" },
      schema: { tags, summary: "Logo verwijderen (S30); het bestand gaat direct weg (B6f)", params: clubParams, response: { 200: huisstijl } },
    },
    async (req) =>
      vervangBestand(opslag, req, null, () =>
        inClub(pool, req, async (db) => {
          const huidig = await leesClub(db, true);
          if (huidig.logo) {
            await db.execute(sql`update club set logo = null where id = huidige_club()`);
            await log(db, {
              actie: "gewijzigd",
              objecttype: "club",
              objectId: huidig.id,
              objectnaam: huidig.naam,
              wijzigingen: [{ veld: "logo", oud: "logo", nieuw: null }],
            });
          }
          return { antwoord: await huisstijlVan(opslag, await leesClub(db)), oud: huidig.logo };
        }),
      ),
  );

  // --- S31 Instellingen -------------------------------------------------------------------------
  r.get(
    "/club/instellingen",
    { config: { actie: "club.inzien" }, schema: { tags, summary: "Instellingen (S31)", params: clubParams, response: { 200: instellingen } } },
    async (req) => inClub(pool, req, async (db) => instellingenVan(await leesClub(db))),
  );

  r.get(
    "/club/instellingen/bewaartermijn-gevolgen",
    {
      config: { actie: "club.inzien" },
      schema: {
        tags,
        summary: "Gevolgen van een kortere bewaartermijn, vóór opslaan (S31)",
        params: clubParams,
        querystring: z.object({
          bewaartermijnSeizoenen: z.coerce
            .number()
            .int()
            .refine((n) => (BEWAARTERMIJN_SEIZOENEN as readonly number[]).includes(n), "Kies 1, 2 of 3 seizoenen"),
        }),
        response: { 200: bewaartermijnGevolgen },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) =>
        gevolgenBewaartermijn(db, req.query.bewaartermijnSeizoenen, (await leesClub(db)).bewaartermijnSeizoenen),
      ),
  );

  r.patch(
    "/club/instellingen",
    {
      config: { actie: "club.wijzigen" },
      schema: { tags, summary: "Instellingen wijzigen (S31)", params: clubParams, body: instellingenWijzigen, response: { 200: instellingen } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { versie, ...nieuw } = req.body;
        const huidig = await leesClub(db, true);
        controleerVersie(huidig, versie, instellingenVan(huidig));
        const w = alleenGewijzigd(huidig, nieuw);
        if (w.evaluatiesZichtbaarVoor) w.evaluatiesZichtbaarVoor = [...new Set(w.evaluatiesZichtbaarVoor)];
        // S31: foto's uitzetten verbergt ze direct; de nachtelijke taak verwijdert ze na 30 dagen.
        const fotos =
          w.profielfotosSpelers === false
            ? sql`, profielfotos_uit_sinds = now()`
            : w.profielfotosSpelers === true
              ? sql`, profielfotos_uit_sinds = null`
              : sql``;
        await wijzigClub(db, w, fotos);
        await log(db, { actie: "gewijzigd", objecttype: "clubinstellingen", objectId: huidig.id, objectnaam: huidig.naam, wijzigingen: verschillen(huidig, nieuw) });
        return instellingenVan(await leesClub(db));
      }),
  );
}
