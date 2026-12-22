/**
 * Staf (hoofdmenu 06): stafoverzicht met tabblad Uitnodigingen (S18), staflid-detail (S19), Staf
 * uitnodigen (S20) en Staf voor een team (S29). De kern staat in ../stafleden.ts.
 *
 * Rechten: inzien voor clubbeheerder en technisch coördinator (die alleen binnen zijn bereik, B11);
 * alles wat wijzigt is voor de clubbeheerder. Exporteren volgt de functie Exporteren in de versie.
 */
import {
  clubrolWijzigen,
  mailVoorbeeld,
  stafAntwoord,
  stafExport,
  staflidDetail as staflidDetailSchema,
  staflidWijzigen,
  stafQuery,
  stafUitnodigen,
  teamrolInvoer,
  teamStafAntwoord,
  teamStafControle,
  teamStafInstellen,
  toegangIngetrokken,
  uitnodigenAntwoord,
  uitnodigenControle,
  uitnodigenControleAntwoord,
  uitnodigingenAntwoord,
  CLUBROL_LABEL,
  MAX_BESTAND,
  uitsnedeSeizoenQuery,
  type Teamrol,
  type TeamStafControle,
} from "@langshetveld/shared";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import type { Database } from "../../db/verbinding.js";
import { verwerkProfielfoto } from "../../opslag/beeld.js";
import { ruweInhoud, vervangBestand } from "../../opslag/upload.js";
import { inClub, teamBinnenBereik, type Beheercontext } from "../beheer.js";
import { ApiFout, nietGevonden, veldFout } from "../fout.js";
import { log } from "../logboek.js";
import { actiefSeizoen, kiesSeizoen, seizoenKort, type Seizoen } from "../seizoen.js";
import {
  eenStaflid,
  geefRollen,
  leesStaf,
  mailrollenVoor,
  meldStaflid,
  nodigUit,
  OPEN_ACTIVATIE,
  rijVan,
  situatieVoor,
  staflidDetail,
  staflidZichtbaar,
  teamsVoorRollen,
  trekRolIn,
  trekToegangIn,
  uitnodigingStatus,
  zetClubrol,
} from "../stafleden.js";
import { lijstParam } from "../sqlhulp.js";
import { naamVan, type Teamnaamrij } from "../teamnaam.js";
import { verstuurActivatie, voorbeeldActivatie } from "../uitnodigingen.js";
import { controleerVersie, verschillen } from "../versie.js";
import { clubParams } from "./params.js";
import { actueelDetail, teamVoorWijzigen } from "./teamdetail.js";

const tags = ["Staf"];
const staflidParams = clubParams.extend({ staflidId: z.uuid() });
const rolParams = staflidParams.extend({ stafrolId: z.uuid() });
const uitnodigingParams = clubParams.extend({ uitnodigingId: z.uuid() });
const teamParams = clubParams.extend({ teamId: z.uuid() });
const seizoenParam = z.object({ seizoen: z.uuid().optional() });

const csvVeld = (v: unknown) => {
  const t = v === null || v === undefined ? "" : String(v);
  // Ook tegen formules in een spreadsheet: een veld dat begint met = + - @ krijgt een apostrof.
  const veilig = /^[=+\-@]/.test(t) ? `'${t}` : t;
  return /[";\n\r]/.test(veilig) ? `"${veilig.replaceAll('"', '""')}"` : veilig;
};

type Uitnodigingrij = {
  id: string;
  staflid_id: string;
  email: string;
  status: "gepland" | "verstuurd" | "verlopen";
  verstuurd_op: Date | null;
  verloopt_op: Date | null;
  verstuurd_door: string | null;
  seizoen_id: string | null;
  seizoen_naam: string | null;
};

const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);

export async function stafroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  const r = app.withTypeProvider<ZodTypeProvider>();

  const detail = (db: Database, b: Beheercontext, seizoen: Seizoen, id: string) => staflidDetail(db, opslag, b, seizoen, id);

  // --- S18 Stafoverzicht -------------------------------------------------------------------------

  r.get(
    "/staf",
    {
      config: { actie: "staf.inzien" },
      schema: { tags, summary: "Alle staf met rollen in het seizoen, clubrol en uitnodiging (S18, B11)", params: clubParams, querystring: stafQuery, response: { 200: stafAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        const staf = await leesStaf(db, b, seizoen);
        const items = await Promise.all(staf.map((s) => rijVan(opslag, s)));
        const t = await db.execute<{ n: number }>(sql`
          select count(*)::int as n from uitnodiging u join staflid s on s.id = u.staflid_id
          where ${OPEN_ACTIVATIE} and s.status = 'actief' and ${staflidZichtbaar(b, seizoen.id)}`);
        return { seizoen: seizoenKort(seizoen), items, tellers: { stafleden: items.length, uitnodigingen: t.rows[0]!.n } };
      }),
  );

  r.get(
    "/staf/uitnodigingen",
    {
      config: { actie: "staf.inzien" },
      schema: { tags, summary: "Openstaande en verlopen uitnodigingen, verlopen bovenaan (S18)", params: clubParams, querystring: seizoenParam, response: { 200: uitnodigingenAntwoord } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        const u = await db.execute<Uitnodigingrij>(sql`
          select u.id, u.staflid_id, u.email, ${uitnodigingStatus} as status, u.verstuurd_op, u.verloopt_op,
            trim(va.voornaam || ' ' || va.achternaam) as verstuurd_door, u.seizoen_id, z.naam as seizoen_naam
          from uitnodiging u
          join staflid s on s.id = u.staflid_id
          left join staflid vs on vs.id = u.verstuurd_door
          left join account va on va.id = vs.account_id
          left join seizoen z on z.id = u.seizoen_id
          where ${OPEN_ACTIVATIE} and s.status = 'actief' and ${staflidZichtbaar(b, seizoen.id)}`);
        const ids = [...new Set(u.rows.map((x) => x.staflid_id))];
        const staf = new Map((await leesStaf(db, b, seizoen, sql`s.id = any(${lijstParam(ids, "uuid")})`)).map((s) => [s.id, s]));
        // De rollen in alle seizoenen die niet zijn afgesloten: een uitnodiging kan bij een seizoen in voorbereiding horen.
        const rollen = await db.execute<Teamnaamrij & { staflid_id: string; stafrol_id: string; team_id: string; rol: Teamrol; begonnen_op: string; seizoen_id: string; seizoen_naam: string }>(sql`
          select r.staflid_id, r.id as stafrol_id, t.id as team_id, r.rol, r.begonnen_op::text, z.id as seizoen_id, z.naam as seizoen_naam,
            t.categorie, t.leeftijdsklasse, t.volgnummer, v.naam as veteranencategorie_naam
          from stafrol r join team t on t.club_id = r.club_id and t.id = r.team_id
          join seizoen z on z.club_id = t.club_id and z.id = t.seizoen_id
          left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
          where r.staflid_id = any(${lijstParam(ids, "uuid")}) and r.beeindigd_op is null and z.status <> 'afgesloten'
            and ${teamBinnenBereik(b, "t")}
          order by z.startdatum, t.categorie, t.leeftijdsklasse, t.volgnummer`);
        const items = [];
        for (const x of u.rows) {
          const s = staf.get(x.staflid_id);
          if (!s) continue;
          const rij = await rijVan(opslag, s);
          items.push({
            id: x.id,
            staflidId: x.staflid_id,
            email: x.email,
            voornaam: s.voornaam,
            achternaam: s.achternaam,
            rollen: rollen.rows
              .filter((y) => y.staflid_id === x.staflid_id)
              .map((y) => ({ stafrolId: y.stafrol_id, teamId: y.team_id, teamnaam: naamVan(y), rol: y.rol, seizoen: { id: y.seizoen_id, naam: y.seizoen_naam }, begonnenOp: y.begonnen_op })),
            clubrol: rij.clubrol,
            status: x.status,
            verstuurdOp: iso(x.verstuurd_op),
            verstuurdDoor: x.verstuurd_door,
            verlooptOp: iso(x.verloopt_op),
            seizoen: x.seizoen_id ? { id: x.seizoen_id, naam: x.seizoen_naam! } : null,
          });
        }
        items.sort((a, c) => Number(c.status === "verlopen") - Number(a.status === "verlopen") || (c.verstuurdOp ?? "").localeCompare(a.verstuurdOp ?? ""));
        return {
          items,
          tellers: { open: items.filter((i) => i.status !== "verlopen").length, verlopen: items.filter((i) => i.status === "verlopen").length },
        };
      }),
  );

  r.post(
    "/staf/export",
    {
      config: { actie: "staf.exporteren" },
      schema: { tags, summary: "Gekozen stafleden exporteren als CSV, bijvoorbeeld voor een mailing (S18)", params: clubParams, body: stafExport, response: { 200: z.string() } },
    },
    async (req, reply) => {
      const csv = await inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db, req.body.seizoen);
        const staf = await leesStaf(db, b, seizoen, sql`s.id = any(${lijstParam(req.body.staflidIds, "uuid")})`);
        if (staf.length !== new Set(req.body.staflidIds).size) throw veldFout("staflidIds", "onbekend", "Niet alle stafleden bestaan (nog)");
        const kop = ["Achternaam", "Voornaam", "E-mailadres", "Telefoon", "Rollen", "Clubrol", "Account"];
        const regels = [];
        for (const s of staf) {
          const rij = await rijVan(opslag, s);
          await log(db, { actie: "geexporteerd", objecttype: "staflid", objectId: s.id, staflidId: s.id });
          const c = rij.clubrol;
          regels.push(
            [
              s.achternaam,
              s.voornaam,
              s.email,
              s.telefoon,
              rij.rollen.map((x) => `${x.rol} ${x.teamnaam}`).join(", "),
              c.clubrol === "geen" ? "" : `${CLUBROL_LABEL[c.clubrol]}${c.clubrol === "technisch_coordinator" ? ` (${c.heleClub ? "hele club" : c.lichtingen.map((l) => l.naam).join(", ")})` : ""}`,
              s.account_status === "actief" ? "Actief" : "Niet geactiveerd",
            ]
              .map(csvVeld)
              .join(";"),
          );
        }
        return `﻿${[kop.join(";"), ...regels].join("\r\n")}\r\n`;
      });
      void reply.header("content-type", "text/csv; charset=utf-8").header("content-disposition", `attachment; filename="staf.csv"`);
      return csv;
    },
  );

  // --- S20 Staf uitnodigen -----------------------------------------------------------------------

  r.post(
    "/staf/uitnodigen/controle",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Wat er gebeurt bij dit e-mailadres: nieuw account, bestaand account of openstaande uitnodiging (S20)", params: clubParams, body: uitnodigenControle, response: { 200: uitnodigenControleAntwoord } },
    },
    async (req) => inClub(pool, req, async (db) => situatieVoor(db, req.body.email)),
  );

  r.post(
    "/staf/uitnodigen/voorbeeld",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Voorbeeld van de uitnodigingsmail E01 (S20, sectie 04); legt niets vast", params: clubParams, body: stafUitnodigen, response: { 200: mailVoorbeeld } },
    },
    async (req) =>
      inClub(pool, req, async (db) =>
        voorbeeldActivatie(db, { appUrl: omg.appUrl, voornaam: req.body.voornaam, rollen: await mailrollenVoor(db, req.body), boodschap: req.body.boodschap, opslag: omg.opslag }),
      ),
  );

  r.post(
    "/staf/uitnodigen",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Eén persoon uitnodigen met rollen in teams en een clubrol (S20, flow 6.2)", params: clubParams, body: stafUitnodigen, response: { 201: uitnodigenAntwoord } },
    },
    async (req, reply) => {
      const antwoord = await inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const u = await nodigUit(db, { appUrl: omg.appUrl, b, invoer: req.body });
        return { situatie: u.situatie, verstuurd: u.verstuurd, staflid: await detail(db, b, await kiesSeizoen(db), u.staflidId) };
      });
      if (antwoord.verstuurd === "activatie" || antwoord.verstuurd === "melding") omg.naMail?.();
      void reply.code(201);
      return antwoord;
    },
  );

  r.post(
    "/staf/uitnodigingen/:uitnodigingId/opnieuw-versturen",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Uitnodiging opnieuw versturen met een nieuwe link, 14 dagen geldig (S18, S19)", params: uitnodigingParams, response: { 200: staflidDetailSchema } },
    },
    async (req) => {
      const antwoord = await inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const u = await openUitnodiging(db, req.params.uitnodigingId);
        if (u.status === "gepland") throw new ApiFout(409, "uitnodiging_niet_open");
        const seizoen = await actiefSeizoen(db);
        if (!seizoen) throw new ApiFout(409, "uitnodiging_niet_open");
        await verstuurActivatie(db, { appUrl: omg.appUrl, clubId: b.clubId, staflidId: u.staflid_id, seizoenId: seizoen.id, uitnodigingId: u.id });
        return detail(db, b, seizoen, u.staflid_id);
      });
      omg.naMail?.();
      return antwoord;
    },
  );

  r.post(
    "/staf/uitnodigingen/:uitnodigingId/intrekken",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Uitnodiging intrekken: rollen en staflid vervallen, en het account als het nergens anders hoort (D2)", params: uitnodigingParams, response: { 200: toegangIngetrokken } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const u = await openUitnodiging(db, req.params.uitnodigingId);
        await log(db, { actie: "verwijderd", objecttype: "staflid", objectId: u.staflid_id, staflidId: u.staflid_id });
        await db.execute(sql`delete from staflid where id = ${u.staflid_id}::uuid`);
        await db.execute(sql`select account_verwijder_indien_ongebruikt(${u.account_id}::uuid)`);
        return { verwijderd: true };
      }),
  );

  /** Een openstaande activatie-uitnodiging van een account dat nog niet is geactiveerd; anders 409. */
  async function openUitnodiging(db: Database, id: string) {
    const r = await db.execute<{ id: string; staflid_id: string; account_id: string; status: string; account_status: string }>(sql`
      select u.id, u.staflid_id, s.account_id, u.status, a.status as account_status
      from uitnodiging u join staflid s on s.id = u.staflid_id join account a on a.id = s.account_id
      where u.id = ${id}::uuid and u.soort = 'activatie' and s.status = 'actief'
      for update of u`);
    const u = r.rows[0];
    if (!u) throw nietGevonden();
    if (!["gepland", "verstuurd", "verlopen"].includes(u.status) || u.account_status === "actief") {
      throw new ApiFout(409, "uitnodiging_niet_open");
    }
    return u;
  }

  // --- S19 Staflid detail ------------------------------------------------------------------------

  r.get(
    "/staf/:staflidId",
    {
      config: { actie: "staf.inzien" },
      schema: { tags, summary: "Staflid-detail met rollen, clubrol, kwalificaties en eerdere rollen (S19, B11)", params: staflidParams, querystring: seizoenParam, response: { 200: staflidDetailSchema } },
    },
    async (req) => inClub(pool, req, async (db) => detail(db, req.beheer!, await kiesSeizoen(db, req.query.seizoen), req.params.staflidId)),
  );

  r.patch(
    "/staf/:staflidId",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Kwalificaties wijzigen: diploma's en toelichting (S19)", params: staflidParams, body: staflidWijzigen, response: { 200: staflidDetailSchema } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db);
        const huidig = await detail(db, b, seizoen, req.params.staflidId);
        controleerVersie(huidig, req.body.versie, huidig);
        const oud = { diplomas: [...huidig.diplomas].sort(), diplomaToelichting: huidig.diplomaToelichting };
        const nieuw = {
          diplomas: req.body.diplomas === undefined ? oud.diplomas : [...new Set(req.body.diplomas)].sort(),
          diplomaToelichting: req.body.diplomaToelichting === undefined ? oud.diplomaToelichting : req.body.diplomaToelichting,
        };
        const wijzigingen = verschillen(oud, nieuw);
        if (wijzigingen.length === 0) return huidig;
        await db.execute(sql`
          update account set diplomas = ${sql.param(nieuw.diplomas)}::text[], diploma_toelichting = ${nieuw.diplomaToelichting}
          where id = (select account_id from staflid where id = ${huidig.id}::uuid)`);
        await log(db, { actie: "gewijzigd", objecttype: "staflid", objectId: huidig.id, staflidId: huidig.id, wijzigingen });
        return detail(db, b, seizoen, huidig.id);
      }),
  );

  r.post(
    "/staf/:staflidId/rollen",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Rol toevoegen bij een team (S19); een geactiveerd account krijgt E02 (D2)", params: staflidParams, querystring: seizoenParam, body: teamrolInvoer, response: { 200: staflidDetailSchema } },
    },
    async (req) => {
      const { antwoord, verstuurd } = await inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        const s = await eenStaflid(db, b, seizoen, req.params.staflidId);
        const teams = await teamsVoorRollen(db, [req.body.teamId], () => "teamId");
        const nieuw = await geefRollen(db, s.id, [req.body], teams);
        if (nieuw.length === 0) throw veldFout("rol", "bestaat_al", "Dit staflid heeft deze rol al bij dit team");
        const verstuurd = await meldStaflid(db, { appUrl: omg.appUrl, clubId: b.clubId, staflidId: s.id, nieuweRollen: nieuw, nieuweClubrol: false });
        return { antwoord: await detail(db, b, seizoen, s.id), verstuurd };
      });
      if (verstuurd === "activatie" || verstuurd === "melding") omg.naMail?.();
      return antwoord;
    },
  );

  r.post(
    "/staf/:staflidId/rollen/:stafrolId/intrekken",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Rol intrekken (S19, S12); de historie blijft (D3)", params: rolParams, querystring: seizoenParam, response: { 200: staflidDetailSchema } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        const s = await eenStaflid(db, b, seizoen, req.params.staflidId);
        const rol = await db.execute<{ status: string }>(sql`
          select z.status from stafrol r join team t on t.club_id = r.club_id and t.id = r.team_id
          join seizoen z on z.club_id = t.club_id and z.id = t.seizoen_id
          where r.id = ${req.params.stafrolId}::uuid and r.staflid_id = ${s.id}::uuid and r.beeindigd_op is null`);
        if (!rol.rows[0]) throw nietGevonden();
        if (rol.rows[0].status === "afgesloten") throw new ApiFout(409, "seizoen_afgesloten");
        await trekRolIn(db, req.params.stafrolId);
        return detail(db, b, seizoen, s.id);
      }),
  );

  r.put(
    "/staf/:staflidId/clubrol",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Clubrol wijzigen met bereik (S19); niet de eigen clubrol en niet de laatste clubbeheerder", params: staflidParams, body: clubrolWijzigen, response: { 200: staflidDetailSchema } },
    },
    async (req) => {
      const { antwoord, verstuurd } = await inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db);
        const s = await eenStaflid(db, b, seizoen, req.params.staflidId);
        const { nieuweRol } = await zetClubrol(db, b, s.id, req.body.clubrol, req.body.bereik);
        const verstuurd = await meldStaflid(db, { appUrl: omg.appUrl, clubId: b.clubId, staflidId: s.id, nieuweRollen: [], nieuweClubrol: nieuweRol });
        return { antwoord: await detail(db, b, seizoen, s.id), verstuurd };
      });
      if (verstuurd === "activatie" || verstuurd === "melding") omg.naMail?.();
      return antwoord;
    },
  );

  r.post(
    "/staf/:staflidId/toegang-intrekken",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Toegang tot de club intrekken: alle rollen en de clubrol tegelijk (S19 › Meer)", params: staflidParams, response: { 200: toegangIngetrokken } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const s = await eenStaflid(db, b, await kiesSeizoen(db), req.params.staflidId);
        return { verwijderd: await trekToegangIn(db, b, s.id) };
      }),
  );

  // --- Profielfoto van een staflid (S19, B6): op het account, dus zichtbaar in elke club --------

  const zetFoto = (
    req: FastifyRequest<{ Params: { clubId: string; staflidId: string }; Querystring: { seizoen?: string } }>,
    sleutel: (accountId: string) => string | null,
  ) =>
    inClub(pool, req, async (db) => {
      const b = req.beheer!;
      const seizoen = await kiesSeizoen(db, req.query.seizoen);
      const s = await eenStaflid(db, b, seizoen, req.params.staflidId);
      const nieuw = sleutel(s.account_id);
      if (s.profielfoto !== nieuw) {
        await db.execute(sql`update account set profielfoto = ${nieuw} where id = ${s.account_id}::uuid`);
        await log(db, {
          actie: "gewijzigd",
          objecttype: "staflid",
          objectId: s.id,
          staflidId: s.id,
          wijzigingen: [{ veld: "profielfoto", oud: s.profielfoto ? "foto" : null, nieuw: nieuw ? "nieuwe foto" : null }],
        });
      }
      return { antwoord: await detail(db, b, seizoen, s.id), oud: s.profielfoto };
    });

  r.put(
    "/staf/:staflidId/profielfoto",
    {
      config: { actie: "staf.beheren" },
      bodyLimit: MAX_BESTAND.profielfoto,
      schema: {
        tags,
        summary: "Profielfoto van een staflid uploaden (S19): ruwe inhoud als image/png of image/jpeg, met het uitsnedevak in de query",
        params: staflidParams,
        querystring: uitsnedeSeizoenQuery,
        response: { 200: staflidDetailSchema },
      },
    },
    async (req) => {
      const { x, y, grootte } = req.query;
      const beeld = await verwerkProfielfoto(ruweInhoud(req), grootte === undefined ? undefined : { x: x!, y: y!, grootte });
      // De foto hoort bij het account (D1): een map per account, niet per club.
      const accountId = await inClub(pool, req, async (db) => (await eenStaflid(db, req.beheer!, await kiesSeizoen(db), req.params.staflidId)).account_id);
      const sleutel = `accounts/${accountId}/${randomUUID()}.${beeld.extensie}`;
      return vervangBestand(opslag, req, { sleutel, beeld }, () => zetFoto(req, () => sleutel));
    },
  );

  r.delete(
    "/staf/:staflidId/profielfoto",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Profielfoto van een staflid verwijderen; het bestand gaat direct weg (B6f)", params: staflidParams, querystring: seizoenParam, response: { 200: staflidDetailSchema } },
    },
    async (req) => vervangBestand(opslag, req, null, () => zetFoto(req, () => null)),
  );

  // --- S29 Staf voor een team --------------------------------------------------------------------

  r.post(
    "/teams/:teamId/staf/controle",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Staf voor een team controleren: status per rij en de samenvatting vóór versturen (S29)", params: teamParams, body: teamStafInstellen, response: { 200: teamStafControle } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const { team, seizoen } = await teamVoorWijzigen(db, req.beheer!, req.params.teamId);
        return (await planTeamstaf(db, team.id, seizoen, req.body)).controle;
      }),
  );

  r.put(
    "/teams/:teamId/staf",
    {
      config: { actie: "staf.beheren" },
      schema: { tags, summary: "Staf voor een team instellen: rollen toekennen, uitnodigen en intrekken in één handeling (S29)", params: teamParams, body: teamStafInstellen, response: { 200: teamStafAntwoord } },
    },
    async (req) => {
      const { antwoord, gemaild } = await inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const { team, seizoen } = await teamVoorWijzigen(db, b, req.params.teamId);
        const plan = await planTeamstaf(db, team.id, seizoen, req.body);
        const teams = await teamsVoorRollen(db, [team.id], () => "teamId");
        let gemaild = false;
        for (const id of plan.intrekken) await trekRolIn(db, id);
        for (const [staflidId, rollen] of plan.bestaand) {
          const nieuw = await geefRollen(db, staflidId, rollen.map((rol) => ({ teamId: team.id, rol })), teams);
          const v = await meldStaflid(db, { appUrl: omg.appUrl, clubId: b.clubId, staflidId, nieuweRollen: nieuw, nieuweClubrol: false });
          gemaild ||= v === "activatie" || v === "melding";
        }
        for (const n of plan.nieuw.values()) {
          const u = await nodigUit(db, {
            appUrl: omg.appUrl,
            b,
            invoer: { ...n, rollen: n.rollen.map((rol) => ({ teamId: team.id, rol })), clubrol: "geen" },
            teams,
          });
          gemaild ||= u.verstuurd === "activatie" || u.verstuurd === "melding";
        }
        return { antwoord: { samenvatting: plan.controle.samenvatting, team: await actueelDetail(db, b, team.id, seizoen) }, gemaild };
      });
      if (gemaild) omg.naMail?.();
      return antwoord;
    },
  );
}

type Teamstafinvoer = z.infer<typeof teamStafInstellen>;

/**
 * S29: controleert de invoer en bepaalt per rij wat er gebeurt. Een bestaand staflid kan met zijn id of
 * met zijn e-mailadres komen; een nieuw adres wordt een uitnodiging (flow 6.2).
 */
async function planTeamstaf(db: Database, teamId: string, seizoen: Seizoen, invoer: Teamstafinvoer) {
  const lopend = await db.execute<{ id: string; staflid_id: string; rol: Teamrol }>(sql`
    select id, staflid_id, rol from stafrol where team_id = ${teamId}::uuid and beeindigd_op is null`);
  const intrekken = [...new Set(invoer.intrekken)];
  intrekken.forEach((id, i) => {
    if (!lopend.rows.some((x) => x.id === id)) throw veldFout(`intrekken.${i}`, "onbekend", "Deze rol bestaat niet (meer) bij dit team");
  });
  const blijft = lopend.rows.filter((x) => !intrekken.includes(x.id));

  const idsIn = invoer.rijen.flatMap((x) => (x.staflidId ? [x.staflidId] : []));
  const emails = invoer.rijen.flatMap((x) => (!x.staflidId && x.email ? [x.email.trim().toLowerCase()] : []));
  const bekend = await db.execute<{ id: string; email: string }>(sql`
    select s.id, lower(a.email) as email from staflid s join account a on a.id = s.account_id
    where s.status = 'actief' and (s.id = any(${lijstParam(idsIn, "uuid")}) or lower(a.email) = any(${lijstParam(emails, "text")}))`);

  const rijen: TeamStafControle["rijen"] = [];
  const bestaand = new Map<string, Teamrol[]>();
  const nieuw = new Map<string, { email: string; voornaam: string; achternaam: string; rollen: Teamrol[] }>();
  const gezien = new Set<string>();
  for (const [i, rij] of invoer.rijen.entries()) {
    const email = rij.email?.trim().toLowerCase();
    const staflidId = rij.staflidId ?? bekend.rows.find((x) => x.email === email)?.id ?? null;
    if (rij.staflidId && !bekend.rows.some((x) => x.id === rij.staflidId)) {
      throw veldFout(`rijen.${i}.staflidId`, "onbekend", "Dit staflid bestaat niet (meer)");
    }
    const sleutel = `${staflidId ?? email}|${rij.rol}`;
    if (gezien.has(sleutel)) throw veldFout(`rijen.${i}.rol`, "bestaat_al", "Deze persoon staat er al met deze rol");
    gezien.add(sleutel);
    if (staflidId) {
      const heeftAl = blijft.some((x) => x.staflid_id === staflidId && x.rol === rij.rol);
      rijen.push({ status: heeftAl ? "heeft_rol_al" : "bestaand_staflid", staflidId, bestaandAccount: true });
      if (!heeftAl) bestaand.set(staflidId, [...(bestaand.get(staflidId) ?? []), rij.rol]);
      continue;
    }
    if (!rij.voornaam) throw veldFout(`rijen.${i}.voornaam`, "verplicht");
    if (!rij.achternaam) throw veldFout(`rijen.${i}.achternaam`, "verplicht");
    const a = await db.execute<{ status: string | null }>(sql`select account_status_bij_email(${email!}) as status`);
    rijen.push({ status: "nieuwe_uitnodiging", staflidId: null, bestaandAccount: a.rows[0]?.status === "actief" });
    const n = nieuw.get(email!) ?? { email: email!, voornaam: rij.voornaam, achternaam: rij.achternaam, rollen: [] };
    n.rollen.push(rij.rol);
    nieuw.set(email!, n);
  }
  const coaches = blijft.filter((x) => x.rol === "coach").length + invoer.rijen.filter((x) => x.rol === "coach").length;
  const controle: TeamStafControle = {
    rijen,
    samenvatting: { rollen: bestaand.size, uitnodigingen: nieuw.size, ingetrokken: intrekken.length },
    geenCoach: coaches === 0,
    seizoenInVoorbereiding: seizoen.status === "in_voorbereiding",
  };
  return { controle, intrekken, bestaand, nieuw };
}

