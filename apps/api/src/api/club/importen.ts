/**
 * S17 Spelers importeren (besluit B7): uploaden (stap 01), controleren met kolommen en teams (stap 02–04),
 * uitvoeren op de achtergrond met voortgang, en binnen 24 uur ongedaan maken. Alleen de clubbeheerder.
 */
import { randomUUID } from "node:crypto";
import {
  IMPORT_MAX_BYTES,
  IMPORTSJABLOON_KOLOMMEN,
  importAnalyse,
  importControle,
  importKeuzes,
  importOngedaan,
  importStatus,
  importUploadQuery,
  stelKoppelingVoor,
  type ImportKeuzes,
  type ImportStatus,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import type { Database } from "../../db/verbinding.js";
import { controleer, maakOngedaan } from "../../import/spelerimport.js";
import { verwijderStil } from "../../opslag/opslag.js";
import { leesTabel } from "../../opslag/tabel.js";
import { ruweInhoud } from "../../opslag/upload.js";
import { inClub } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { kiesSeizoen, vereisOpenSeizoen } from "../seizoen.js";
import { clubParams } from "./params.js";

const ONGEDAAN_MAKEN_UREN = 24;

const importParams = clubParams.extend({ importId: z.uuid() });
const seizoenQuery = z.object({ seizoen: z.uuid().optional() });

type Importrij = {
  id: string;
  bestandsnaam: string;
  status: ImportStatus["status"];
  bestand: string | null;
  aantal_regels: number;
  verwerkt: number;
  aantal_nieuw: number;
  aantal_bijgewerkt: number;
  aantal_ongewijzigd: number;
  aantal_fout: number;
  fouten: { regel: number; reden: string }[] | null;
  aangemaakt_op: Date;
  afgerond_op: Date | null;
  ongedaan_tot: Date | null;
};

async function leesImport(db: Database, id: string, voorWijzigen = false): Promise<Importrij> {
  const r = await db.execute<Importrij>(sql`
    select id, bestandsnaam, status, bestand, aantal_regels, verwerkt, aantal_nieuw, aantal_bijgewerkt,
      aantal_ongewijzigd, aantal_fout, fouten, aangemaakt_op, afgerond_op,
      case when status in ('afgerond', 'mislukt') and afgerond_op > now() - make_interval(hours => ${ONGEDAAN_MAKEN_UREN})
        then afgerond_op + make_interval(hours => ${ONGEDAAN_MAKEN_UREN}) end as ongedaan_tot
    from spelerimport where id = ${id}::uuid ${voorWijzigen ? sql`for update` : sql``}`);
  if (!r.rows[0]) throw nietGevonden();
  return r.rows[0];
}

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

function statusVan(i: Importrij): ImportStatus {
  return {
    id: i.id,
    bestandsnaam: i.bestandsnaam,
    status: i.status,
    aantalRegels: i.aantal_regels,
    verwerkt: i.verwerkt,
    nieuw: i.aantal_nieuw,
    bijgewerkt: i.aantal_bijgewerkt,
    ongewijzigd: i.aantal_ongewijzigd,
    fout: i.aantal_fout,
    fouten: i.fouten ?? [],
    gestartOp: iso(i.aangemaakt_op)!,
    afgerondOp: iso(i.afgerond_op),
    ongedaanMakenTot: iso(i.ongedaan_tot),
  };
}

/** Stap 02: voornaam, achternaam en geboortejaar of geboortedatum zijn verplicht. */
function vereisVerplichteKolommen(k: ImportKeuzes) {
  const velden = new Set(k.kolommen.map((x) => x.veld));
  if (!velden.has("voornaam") || !velden.has("achternaam") || !(velden.has("geboortejaar") || velden.has("geboortedatum"))) {
    throw veldFout("kolommen", "verplicht", "Koppel kolommen aan voornaam, achternaam en geboortejaar of geboortedatum");
  }
}

const CSV_TYPE = "text/csv";
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function importroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["Spelers importeren"];
  const actie = { actie: "speler.importeren" } as const;
  const waarschuw = (req: { log: { warn: (o: object, m: string) => void } }) => (fout: unknown) =>
    req.log.warn({ err: fout }, "Importbestand niet verwijderd");

  /** Het bestand van een import in concept; daarna is het weg. */
  const leesBestand = async (i: Importrij) => {
    if (i.status !== "concept") throw new ApiFout(409, "import_gestart");
    const inhoud = i.bestand ? await opslag.lees(i.bestand) : null;
    if (!inhoud) throw new ApiFout(409, "bestand_onleesbaar", { melding: "Het bestand is niet meer beschikbaar. Upload het opnieuw." });
    return leesTabel(inhoud);
  };

  r.get(
    "/spelers/importen/sjabloon",
    { config: actie, schema: { tags, summary: "CSV-sjabloon voor een import (S17), met een voorbeeldregel", params: clubParams } },
    async (_req, reply) => {
      const regels = [IMPORTSJABLOON_KOLOMMEN.join(";"), "Daan;van der;Berg;15-03-2016;M;;rechts;JO11-2;7"];
      void reply
        .header("content-type", "text/csv; charset=utf-8")
        .header("content-disposition", 'attachment; filename="spelers-importeren-sjabloon.csv"');
      return `﻿${regels.join("\r\n")}\r\n`;
    },
  );

  r.post(
    "/spelers/importen",
    {
      config: actie,
      bodyLimit: IMPORT_MAX_BYTES,
      schema: {
        tags,
        summary: "Stap 01: bestand uploaden (CSV of .xlsx, ruwe inhoud); geeft de kolommen met een voorgesteld veld",
        params: clubParams,
        querystring: importUploadQuery,
        response: { 201: importAnalyse },
      },
    },
    async (req, reply) => {
      const tabel = await leesTabel(ruweInhoud(req));
      const id = randomUUID();
      const sleutel = `clubs/${req.params.clubId}/importen/${id}.${tabel.soort}`;
      await opslag.schrijf(sleutel, req.body as Buffer, tabel.soort === "csv" ? CSV_TYPE : XLSX_TYPE);
      let oudeBestanden: string[] = [];
      try {
        oudeBestanden = await inClub(pool, req, async (db) => {
          const bezig = await db.execute(sql`select 1 from spelerimport where status = 'bezig'`);
          if (bezig.rows.length) throw new ApiFout(409, "import_bezig");
          // Een eerder concept van dezelfde persoon vervalt; een nieuw bestand begint opnieuw bij stap 01.
          const oud = await db.execute<{ bestand: string | null }>(sql`
            delete from spelerimport where status = 'concept' and door_staflid_id = huidig_staflid() returning bestand`);
          await db.execute(sql`
            insert into spelerimport (id, club_id, bestandsnaam, status, bestand, door_staflid_id, aantal_regels)
            values (${id}::uuid, huidige_club(), ${req.query.bestandsnaam}, 'concept', ${sleutel}, huidig_staflid(), ${tabel.regels.length})`);
          return oud.rows.map((o) => o.bestand).filter((b): b is string => !!b);
        });
      } catch (fout) {
        await verwijderStil(opslag, sleutel, waarschuw(req));
        throw fout;
      }
      for (const b of oudeBestanden) await verwijderStil(opslag, b, waarschuw(req));
      const voorstel = stelKoppelingVoor(tabel.kolommen);
      void reply.code(201);
      return {
        id,
        bestandsnaam: req.query.bestandsnaam,
        aantalRegels: tabel.regels.length,
        kolommen: tabel.kolommen.map((naam, index) => ({
          index,
          naam,
          voorstel: voorstel[index] ?? null,
          // Privacy bij import: van kolommen zonder veld wordt niets getoond of gelezen.
          voorbeelden: voorstel[index]
            ? tabel.regels
                .map((x) => (x.cellen[index] ?? "").trim())
                .filter(Boolean)
                .slice(0, 3)
            : [],
        })),
      };
    },
  );

  r.get(
    "/spelers/importen/:importId",
    { config: actie, schema: { tags, summary: "Status en voortgang van een import", params: importParams, response: { 200: importStatus } } },
    async (req) => inClub(pool, req, async (db) => statusVan(await leesImport(db, req.params.importId))),
  );

  r.post(
    "/spelers/importen/:importId/controle",
    {
      config: actie,
      schema: {
        tags,
        summary: "Stap 03 en 04: tellers nieuw, bijgewerkt en fout, foutregels en de teams; er wordt niets opgeslagen",
        params: importParams,
        querystring: seizoenQuery,
        body: importKeuzes,
        response: { 200: importControle },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        vereisVerplichteKolommen(req.body);
        const tabel = await leesBestand(await leesImport(db, req.params.importId));
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        return controleer(db, tabel, req.body, seizoen.id);
      }),
  );

  r.post(
    "/spelers/importen/:importId/uitvoeren",
    {
      config: actie,
      schema: {
        tags,
        summary: "Importeren: de import start op de achtergrond; volg de voortgang met GET (S17)",
        params: importParams,
        querystring: seizoenQuery,
        body: importKeuzes,
        response: { 202: importStatus },
      },
    },
    async (req, reply) => {
      const status = await inClub(pool, req, async (db) => {
        vereisVerplichteKolommen(req.body);
        const i = await leesImport(db, req.params.importId, true);
        if (i.status !== "concept") throw new ApiFout(409, "import_gestart");
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        if (req.body.kolommen.some((k) => k.veld === "team")) vereisOpenSeizoen(seizoen);
        // Eén import tegelijk per club: de unieke index op status 'bezig' bewaakt dat (409 import_bezig).
        const bezig = await db.execute(sql`select 1 from spelerimport where status = 'bezig'`);
        if (bezig.rows.length) throw new ApiFout(409, "import_bezig");
        await db.execute(sql`
          update spelerimport set status = 'bezig', keuzes = ${JSON.stringify(req.body)}::jsonb, seizoen_id = ${seizoen.id}::uuid,
            door_staflid_id = huidig_staflid(), verwerkt = 0
          where id = ${i.id}::uuid`);
        return statusVan(await leesImport(db, i.id));
      });
      omg.naImport?.();
      void reply.code(202);
      return status;
    },
  );

  r.post(
    "/spelers/importen/:importId/ongedaan-maken",
    {
      config: actie,
      schema: {
        tags,
        summary: "Import ongedaan maken binnen 24 uur: nieuwe spelers weg, bijgewerkte velden terug, tenzij daarna met de hand gewijzigd",
        params: importParams,
        response: { 200: importOngedaan },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const i = await leesImport(db, req.params.importId, true);
        if (!i.ongedaan_tot) throw new ApiFout(409, "ongedaan_maken_niet_mogelijk");
        const uitslag = await maakOngedaan(db, i.id);
        await db.execute(sql`update spelerimport set status = 'ongedaan_gemaakt', ongedaan_gemaakt_op = now() where id = ${i.id}::uuid`);
        await log(db, {
          actie: "import_ongedaan_gemaakt",
          objecttype: "import",
          objectId: i.id,
          objectnaam: i.bestandsnaam.slice(0, 120),
          importId: i.id,
          wijzigingen: Object.entries(uitslag).map(([veld, n]) => ({ veld, oud: null, nieuw: n })),
        });
        return uitslag;
      }),
  );
}
