/**
 * Routes van de inlogmodule onder /v1/auth (stap 2, besluiten A1–A8).
 *
 * - De sessie zit in een cookie (A2); wijzigende verzoeken moeten van de eigen front-end komen (A8f).
 * - Eenmalige sleutels (uitnodiging, herstellink, bevestigingslink) gaan in de body, niet in de URL,
 *   zodat ze niet in logbestanden terechtkomen.
 * - Foutmeldingen zijn algemeen (A8i); de melding zegt nooit of een e-mailadres bestaat.
 */
import {
  eigenGegevensWijzigen as eigenGegevensSchema,
  FOUTMELDING,
  MAX_BESTAND,
  uitsnedeQuery,
  veldfoutenUitZod,
  WACHTWOORD_FOUTMELDING,
  type WachtwoordFout,
} from "@langshetveld/shared";
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import type { Config } from "../config.js";
import { beschrijfApparaat } from "./apparaat.js";
import {
  emailBevestigen,
  emailWijzigen,
  eigenGegevensWijzigen,
  eigenProfielfotoZetten,
  emailWijzigingAnnuleren,
  ik,
  sessieUitloggen,
  kiesContext,
  moetTweestapInstellen,
  nieuweHerstelcodes,
  overalUitloggen,
  sessies,
  tweestapBevestigen,
  tweestapStarten,
  tweestapUitzetten,
  uitloggen,
} from "./beveiliging.js";
import { alsAuth } from "../db/verbinding.js";
import { verwerkProfielfoto } from "../opslag/beeld.js";
import { registreerUploadtypen, ruweInhoud, vervangBestand } from "../opslag/upload.js";
import { inloggen, tweestapInvoeren, type Inlogresultaat, type Verzoekgegevens } from "./inloggen.js";
import type { AuthOmgeving } from "./omgeving.js";
import { SESSIE_MAXIMAAL_MS, APPARAAT_ONTHOUDEN_MS, sessieBijSleutel } from "./sessies.js";
import { activeren, nieuweUitnodigingAanvragen, uitnodigingBekijken } from "./uitnodiging.js";
import { herstellinkBekijken, wachtwoordHerstellen, wachtwoordVergeten, wachtwoordWijzigen } from "./wachtwoord.js";

declare module "fastify" {
  interface FastifyRequest {
    /** De ingelogde sessie, gezet door vereisSessie. */
    sessie?: { id: string; accountId: string };
  }
}

export const MELDING_ONJUIST = "E-mailadres of wachtwoord onjuist";
export const MELDING_CODE_ONJUIST = "Deze code klopt niet";

export type Cookienamen = { sessie: string; apparaat: string };

export function cookienamen(config: Config): Cookienamen {
  // __Host- vereist Secure: lokaal over http zonder voorvoegsel.
  return config.COOKIE_SECURE
    ? { sessie: "__Host-sessie", apparaat: "__Host-apparaat" }
    : { sessie: "sessie", apparaat: "apparaat" };
}

const email = z.string().trim().min(3).max(254).email();
const sleutel = z.string().min(20).max(100);
const wachtwoordInvoer = z.string().min(1).max(1024);
const naam = (max: number) => z.string().trim().min(1).max(max);

function verzoek(req: FastifyRequest): Verzoekgegevens {
  return { ip: req.ip || null, apparaat: beschrijfApparaat(req.headers["user-agent"]) };
}

function lees<T extends z.ZodTypeAny>(schema: T, req: FastifyRequest, reply: FastifyReply): z.infer<T> | undefined {
  const r = schema.safeParse(req.body ?? {});
  if (!r.success) {
    void reply.code(400).send({ fout: "ongeldig", melding: FOUTMELDING.ongeldig, velden: veldfoutenUitZod(r.error.issues) });
    return undefined;
  }
  return r.data;
}

function wachtwoordFouten(reply: FastifyReply, fouten: WachtwoordFout[]) {
  return reply.code(422).send({
    fout: "wachtwoord_ongeldig",
    melding: FOUTMELDING.wachtwoord_ongeldig,
    velden: fouten.map((f) => ({ veld: "wachtwoord", code: f, melding: WACHTWOORD_FOUTMELDING[f] })),
    regels: fouten,
  });
}

function geblokkeerd(reply: FastifyReply, tot: Date) {
  const seconden = Math.max(1, Math.ceil((tot.getTime() - Date.now()) / 1000));
  return reply
    .code(429)
    .header("retry-after", String(seconden))
    .send({ fout: "geblokkeerd", tot: tot.toISOString(), wachtSeconden: seconden });
}

export function registreerAuthRoutes(app: FastifyInstance, omg: AuthOmgeving, config: Config): void {
  const namen = cookienamen(config);
  const cookie = { httpOnly: true, secure: config.COOKIE_SECURE, sameSite: "lax" as const, path: "/" };

  function zetSessie(reply: FastifyReply, waarde: string) {
    reply.setCookie(namen.sessie, waarde, { ...cookie, maxAge: SESSIE_MAXIMAAL_MS / 1000 });
  }
  function wisSessie(reply: FastifyReply) {
    reply.clearCookie(namen.sessie, cookie);
  }

  /** Vertaalt een inlogstap naar een antwoord en zet de cookies. */
  function inlogantwoord(reply: FastifyReply, r: Inlogresultaat, melding = MELDING_ONJUIST) {
    switch (r.soort) {
      case "klaar":
        zetSessie(reply, r.sessie);
        if (r.apparaat) reply.setCookie(namen.apparaat, r.apparaat, { ...cookie, maxAge: APPARAAT_ONTHOUDEN_MS / 1000 });
        return reply.send({
          stap: "klaar",
          tweestapInstellen: r.tweestapInstellen,
          ...(r.herstelcodesOver !== undefined ? { herstelcodesOver: r.herstelcodesOver } : {}),
        });
      case "tweestap":
        zetSessie(reply, r.sessie);
        return reply.send({ stap: "tweestap" });
      case "onjuist":
        // S01: vanaf de derde mislukte poging noemt de melding het aantal resterende pogingen.
        return reply.code(401).send({ fout: "onjuist", melding, ...(r.resterend <= 2 ? { resterend: r.resterend } : {}) });
      case "geblokkeerd":
        wisSessie(reply);
        return geblokkeerd(reply, r.tot);
    }
  }

  /**
   * Vereist een volledige sessie. Besluit A5 punt 3: als het account tweestapsverificatie moet
   * instellen, werkt alleen het instellen zelf (en ik, uitloggen).
   */
  function vereisSessie(opties: { ookZonderTweestap?: boolean } = {}) {
    return async (req: FastifyRequest, reply: FastifyReply) => {
      const waarde = req.cookies[namen.sessie];
      const s = waarde ? await alsAuth(omg.pool, null, (db) => sessieBijSleutel(db, waarde)) : null;
      if (!s || s.fase !== "actief") {
        return reply.code(401).send({ fout: "niet_ingelogd" });
      }
      req.sessie = { id: s.id, accountId: s.accountId };
      if (!opties.ookZonderTweestap && (await moetTweestapInstellen(omg, s.accountId))) {
        return reply.code(403).send({ fout: "tweestap_instellen_vereist" });
      }
    };
  }
  app.decorate("vereisSessie", vereisSessie);

  // --- S01 en S34 ---------------------------------------------------------------------------------

  app.post("/v1/auth/inloggen", async (req, reply) => {
    const b = lees(z.object({ email, wachtwoord: wachtwoordInvoer }), req, reply);
    if (!b) return;
    const r = await inloggen(omg, { ...b, apparaatSleutel: req.cookies[namen.apparaat], ...verzoek(req) });
    return inlogantwoord(reply, r);
  });

  app.post("/v1/auth/tweestap", async (req, reply) => {
    const b = lees(
      z
        .object({
          code: z.string().max(20).optional(),
          herstelcode: z.string().max(20).optional(),
          onthouden: z.boolean().default(true),
        })
        .refine((x) => !!x.code !== !!x.herstelcode),
      req,
      reply,
    );
    if (!b) return;
    const sessie = req.cookies[namen.sessie];
    if (!sessie) return reply.code(401).send({ fout: "terug_naar_inloggen" });
    const r = await tweestapInvoeren(omg, { sessie, ...b, ...verzoek(req) });
    if (r.soort === "sessie_ongeldig") {
      wisSessie(reply);
      return reply.code(401).send({ fout: "terug_naar_inloggen" });
    }
    return inlogantwoord(reply, r, MELDING_CODE_ONJUIST);
  });

  app.post("/v1/auth/uitloggen", { preHandler: vereisSessie({ ookZonderTweestap: true }) }, async (req, reply) => {
    await uitloggen(omg, req.sessie!.accountId, req.sessie!.id);
    wisSessie(reply);
    return reply.code(204).send();
  });

  app.post("/v1/auth/overal-uitloggen", { preHandler: vereisSessie() }, async (req, reply) => {
    await overalUitloggen(omg, req.sessie!.accountId);
    wisSessie(reply);
    reply.clearCookie(namen.apparaat, cookie);
    return reply.code(204).send();
  });

  // --- S05 en S21 ---------------------------------------------------------------------------------

  app.get("/v1/auth/ik", { preHandler: vereisSessie({ ookZonderTweestap: true }) }, async (req) =>
    ik(omg, req.sessie!.accountId),
  );

  app.put("/v1/auth/keuze", { preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(z.union([z.object({ staflidId: z.string().uuid() }), z.object({ platform: z.literal(true) })]), req, reply);
    if (!b) return;
    const gelukt = await kiesContext(omg, req.sessie!.accountId, b);
    return gelukt ? reply.code(204).send() : reply.code(404).send({ fout: "niet_gevonden" });
  });

  app.patch("/v1/auth/ik", { preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(eigenGegevensSchema, req, reply);
    if (!b) return;
    await eigenGegevensWijzigen(omg, req.sessie!.accountId, b);
    return ik(omg, req.sessie!.accountId);
  });

  // S21 profielfoto (B6): PNG of JPG tot 2 MB, 400 × 400 px in zwart-wit. Eigen scope voor de
  // uploadtypen, zoals in de clubroutes. De foto hoort bij het account (D1): een map per account.
  void app.register(async (upload) => {
    registreerUploadtypen(upload);
    upload.put("/v1/auth/profielfoto", { preHandler: vereisSessie(), bodyLimit: MAX_BESTAND.profielfoto }, async (req, reply) => {
      const q = uitsnedeQuery.safeParse(req.query);
      if (!q.success) return reply.code(400).send({ fout: "ongeldig", melding: FOUTMELDING.ongeldig, velden: veldfoutenUitZod(q.error.issues) });
      const { x, y, grootte } = q.data;
      const beeld = await verwerkProfielfoto(ruweInhoud(req), grootte === undefined ? undefined : { x: x!, y: y!, grootte });
      const accountId = req.sessie!.accountId;
      const sleutel = `accounts/${accountId}/${randomUUID()}.${beeld.extensie}`;
      await vervangBestand(omg.opslag, req, { sleutel, beeld }, async () => ({ antwoord: null, oud: await eigenProfielfotoZetten(omg, accountId, sleutel) }));
      return ik(omg, accountId);
    });
    upload.delete("/v1/auth/profielfoto", { preHandler: vereisSessie() }, async (req) => {
      const accountId = req.sessie!.accountId;
      await vervangBestand(omg.opslag, req, null, async () => ({ antwoord: null, oud: await eigenProfielfotoZetten(omg, accountId, null) }));
      return ik(omg, accountId);
    });
  });

  app.delete("/v1/auth/sessies/:id", { preHandler: vereisSessie() }, async (req, reply) => {
    const id = z.string().uuid().safeParse((req.params as { id?: string }).id);
    const gelukt = id.success && (await sessieUitloggen(omg, req.sessie!.accountId, req.sessie!.id, id.data));
    return gelukt ? reply.code(204).send() : reply.code(404).send({ fout: "niet_gevonden" });
  });

  app.get("/v1/auth/sessies", { preHandler: vereisSessie() }, async (req) =>
    sessies(omg, req.sessie!.accountId, req.sessie!.id),
  );

  // --- S02 uitnodiging ----------------------------------------------------------------------------

  app.post("/v1/auth/uitnodiging", async (req, reply) => {
    const b = lees(z.object({ sleutel }), req, reply);
    if (!b) return;
    return uitnodigingBekijken(omg, b.sleutel);
  });

  app.post("/v1/auth/uitnodiging/activeren", async (req, reply) => {
    const b = lees(
      z.object({ sleutel, voornaam: naam(40), achternaam: naam(60), wachtwoord: wachtwoordInvoer, akkoord: z.boolean() }),
      req,
      reply,
    );
    if (!b) return;
    const r = await activeren(omg, { ...b, ...verzoek(req) });
    switch (r.soort) {
      case "onbekend":
        return reply.code(404).send({ fout: "onbekend" });
      case "gebruikt":
        return reply.code(410).send({ fout: "gebruikt" });
      case "verlopen":
        return reply.code(410).send({ fout: "verlopen" });
      case "geen_akkoord":
        return reply.code(422).send({ fout: "geen_akkoord" });
      case "wachtwoord_ongeldig":
        return wachtwoordFouten(reply, r.fouten);
      default:
        return inlogantwoord(reply, r);
    }
  });

  app.post("/v1/auth/uitnodiging/aanvragen", async (req, reply) => {
    const b = lees(z.object({ sleutel }), req, reply);
    if (!b) return;
    const r = await nieuweUitnodigingAanvragen(omg, b.sleutel);
    if (r === "onbekend") return reply.code(404).send({ fout: "onbekend" });
    if (r === "niet_verlopen") return reply.code(409).send({ fout: "niet_verlopen" });
    return reply.code(202).send({ status: "aangevraagd" });
  });

  // --- S03 wachtwoord vergeten ----------------------------------------------------------------------

  app.post("/v1/auth/wachtwoord-vergeten", async (req, reply) => {
    const b = lees(z.object({ email }), req, reply);
    if (!b) return;
    await wachtwoordVergeten(omg, b.email);
    return reply.code(202).send({ melding: "Als dit adres bij ons bekend is, ontvang je een e-mail" });
  });

  app.post("/v1/auth/wachtwoord-herstel", async (req, reply) => {
    const b = lees(z.object({ sleutel }), req, reply);
    if (!b) return;
    return { status: await herstellinkBekijken(omg, b.sleutel) };
  });

  app.post("/v1/auth/wachtwoord-herstel/instellen", async (req, reply) => {
    const b = lees(z.object({ sleutel, wachtwoord: wachtwoordInvoer }), req, reply);
    if (!b) return;
    const r = await wachtwoordHerstellen(omg, { ...b, apparaatSleutel: req.cookies[namen.apparaat], ...verzoek(req) });
    if (r.soort === "verlopen") return reply.code(410).send({ fout: "verlopen" });
    if (r.soort === "gebruikt") return reply.code(410).send({ fout: "gebruikt" });
    if (r.soort === "wachtwoord_ongeldig") return wachtwoordFouten(reply, r.fouten);
    return inlogantwoord(reply, r);
  });

  // --- S21 wachtwoord, tweestap, herstelcodes, e-mailadres -------------------------------------------

  const huidigeFout = (reply: FastifyReply, r: { soort: "huidig_onjuist"; resterend: number } | { soort: "geblokkeerd"; tot: Date }) =>
    r.soort === "geblokkeerd"
      ? geblokkeerd(reply, r.tot)
      : reply.code(401).send({ fout: "huidig_onjuist", melding: "Je huidige wachtwoord klopt niet", ...(r.resterend <= 2 ? { resterend: r.resterend } : {}) });

  app.post("/v1/auth/wachtwoord", { preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(z.object({ huidig: wachtwoordInvoer, nieuw: wachtwoordInvoer }), req, reply);
    if (!b) return;
    const r = await wachtwoordWijzigen(omg, { accountId: req.sessie!.accountId, sessieId: req.sessie!.id, ...b, ...verzoek(req) });
    if (r.soort === "gewijzigd") return reply.code(204).send();
    if (r.soort === "wachtwoord_ongeldig") return wachtwoordFouten(reply, r.fouten);
    return huidigeFout(reply, r);
  });

  app.post("/v1/auth/tweestap/instellen", { preHandler: vereisSessie({ ookZonderTweestap: true }) }, async (req) =>
    tweestapStarten(omg, req.sessie!.accountId),
  );

  app.post("/v1/auth/tweestap/bevestigen", { preHandler: vereisSessie({ ookZonderTweestap: true }) }, async (req, reply) => {
    const b = lees(z.object({ code: z.string().max(20) }), req, reply);
    if (!b) return;
    const r = await tweestapBevestigen(omg, { accountId: req.sessie!.accountId, code: b.code, apparaat: verzoek(req).apparaat });
    if (r.soort === "niet_gestart") return reply.code(409).send({ fout: "niet_gestart" });
    if (r.soort === "onjuist") return reply.code(422).send({ fout: "onjuist", melding: MELDING_CODE_ONJUIST });
    return { herstelcodes: r.herstelcodes };
  });

  app.post("/v1/auth/tweestap/uitzetten", { preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(z.object({ wachtwoord: wachtwoordInvoer }), req, reply);
    if (!b) return;
    const r = await tweestapUitzetten(omg, { accountId: req.sessie!.accountId, ...b, ...verzoek(req) });
    if (r.soort === "uitgezet") return reply.code(204).send();
    if (r.soort === "verplicht" || r.soort === "niet_actief") return reply.code(409).send({ fout: r.soort });
    return huidigeFout(reply, r);
  });

  app.post("/v1/auth/herstelcodes", { preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(z.object({ wachtwoord: wachtwoordInvoer }), req, reply);
    if (!b) return;
    const r = await nieuweHerstelcodes(omg, { accountId: req.sessie!.accountId, ...b, ...verzoek(req) });
    if (r.soort === "gemaakt") return { herstelcodes: r.herstelcodes };
    if (r.soort === "niet_actief") return reply.code(409).send({ fout: r.soort });
    return huidigeFout(reply, r);
  });

  app.post("/v1/auth/email", { preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(z.object({ nieuwEmail: email, wachtwoord: wachtwoordInvoer }), req, reply);
    if (!b) return;
    const r = await emailWijzigen(omg, { accountId: req.sessie!.accountId, ...b, ...verzoek(req) });
    if (r.soort === "verstuurd") return reply.code(202).send({ status: "verstuurd" });
    if (r.soort === "zelfde" || r.soort === "in_gebruik") {
      const melding = r.soort === "zelfde" ? "Dit is al je e-mailadres" : "Dit e-mailadres is al in gebruik";
      return reply.code(409).send({ fout: r.soort, melding, velden: [{ veld: "nieuwEmail", code: r.soort, melding }] });
    }
    return huidigeFout(reply, r);
  });

  app.delete("/v1/auth/email", { preHandler: vereisSessie() }, async (req, reply) => {
    await emailWijzigingAnnuleren(omg, req.sessie!.accountId);
    return reply.code(204).send();
  });

  app.post("/v1/auth/email/bevestigen", async (req, reply) => {
    const b = lees(z.object({ sleutel }), req, reply);
    if (!b) return;
    const r = await emailBevestigen(omg, b.sleutel);
    if (r === "bevestigd") return { status: r };
    return reply
      .code(r === "in_gebruik" ? 409 : 410)
      .send(r === "in_gebruik" ? { fout: r, melding: "Dit e-mailadres is al in gebruik" } : { fout: r });
  });
}

declare module "fastify" {
  interface FastifyInstance {
    vereisSessie: (opties?: { ookZonderTweestap?: boolean }) => (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  }
}
