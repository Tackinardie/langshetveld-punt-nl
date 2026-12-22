/**
 * Routes van de inlogmodule onder /v1/auth (stap 2, besluiten A1–A8).
 *
 * - De sessie zit in een cookie (A2); wijzigende verzoeken moeten van de eigen front-end komen (A8f).
 * - Eenmalige sleutels (uitnodiging, herstellink, bevestigingslink) gaan in de body, niet in de URL,
 *   zodat ze niet in logbestanden terechtkomen.
 * - Foutmeldingen zijn algemeen (A8i); de melding zegt nooit of een e-mailadres bestaat.
 */
import {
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
import { antwoord, invoer, maakBeschrijver } from "./documentatie.js";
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
  const beschrijf = maakBeschrijver(config.NODE_ENV === "test");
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

  app.post("/v1/auth/inloggen", { ...beschrijf("Inloggen met e-mailadres en wachtwoord (S01); zet de sessiecookie", { body: invoer.inloggen, goed: { 200: antwoord.inlogstap }, fouten: [400, 401, 429] }) }, async (req, reply) => {
    const b = lees(invoer.inloggen, req, reply);
    if (!b) return;
    const r = await inloggen(omg, { ...b, apparaatSleutel: req.cookies[namen.apparaat], ...verzoek(req) });
    return inlogantwoord(reply, r);
  });

  app.post("/v1/auth/tweestap", { ...beschrijf("Tweestapscode of herstelcode invoeren (S34)", { body: invoer.tweestap, goed: { 200: antwoord.inlogstap }, fouten: [400, 401, 429] }) }, async (req, reply) => {
    const b = lees(invoer.tweestap, req, reply);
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

  app.post("/v1/auth/uitloggen", { ...beschrijf("Uitloggen op dit apparaat", { goed: { 204: antwoord.leeg }, fouten: [401] }), preHandler: vereisSessie({ ookZonderTweestap: true }) }, async (req, reply) => {
    await uitloggen(omg, req.sessie!.accountId, req.sessie!.id);
    wisSessie(reply);
    return reply.code(204).send();
  });

  app.post("/v1/auth/overal-uitloggen", { ...beschrijf("Uitloggen op alle apparaten; onthouden apparaten worden vergeten (S21)", { goed: { 204: antwoord.leeg }, fouten: [401, 403] }), preHandler: vereisSessie() }, async (req, reply) => {
    await overalUitloggen(omg, req.sessie!.accountId);
    wisSessie(reply);
    reply.clearCookie(namen.apparaat, cookie);
    return reply.code(204).send();
  });

  // --- S05 en S21 ---------------------------------------------------------------------------------

  app.get("/v1/auth/ik", { ...beschrijf("Het eigen account met rollen per club (S05, S21)", { goed: { 200: antwoord.ik }, fouten: [401] }), preHandler: vereisSessie({ ookZonderTweestap: true }) }, async (req) =>
    ik(omg, req.sessie!.accountId),
  );

  app.put("/v1/auth/keuze", { ...beschrijf("De gekozen club of platformbeheer onthouden (S05)", { body: invoer.keuze, goed: { 204: antwoord.leeg }, fouten: [400, 401, 403, 404] }), preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(invoer.keuze, req, reply);
    if (!b) return;
    const gelukt = await kiesContext(omg, req.sessie!.accountId, b);
    return gelukt ? reply.code(204).send() : reply.code(404).send({ fout: "niet_gevonden" });
  });

  app.patch("/v1/auth/ik", { ...beschrijf("Eigen gegevens wijzigen (S21)", { body: invoer.eigenGegevens, goed: { 200: antwoord.ik }, fouten: [400, 401, 403] }), preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(invoer.eigenGegevens, req, reply);
    if (!b) return;
    await eigenGegevensWijzigen(omg, req.sessie!.accountId, b);
    return ik(omg, req.sessie!.accountId);
  });

  // S21 profielfoto (B6): PNG of JPG tot 2 MB, 400 × 400 px in zwart-wit. Eigen scope voor de
  // uploadtypen, zoals in de clubroutes. De foto hoort bij het account (D1): een map per account.
  void app.register(async (upload) => {
    registreerUploadtypen(upload);
    upload.put("/v1/auth/profielfoto", { ...beschrijf("Eigen profielfoto uploaden (S21): ruwe inhoud als image/png of image/jpeg, met het uitsnedevak in de query", { querystring: uitsnedeQuery, goed: { 200: antwoord.ik }, fouten: [400, 401, 403, 413, 415, 422] }), preHandler: vereisSessie(), bodyLimit: MAX_BESTAND.profielfoto }, async (req, reply) => {
      const q = uitsnedeQuery.safeParse(req.query);
      if (!q.success) return reply.code(400).send({ fout: "ongeldig", melding: FOUTMELDING.ongeldig, velden: veldfoutenUitZod(q.error.issues) });
      const { x, y, grootte } = q.data;
      const beeld = await verwerkProfielfoto(ruweInhoud(req), grootte === undefined ? undefined : { x: x!, y: y!, grootte });
      const accountId = req.sessie!.accountId;
      const sleutel = `accounts/${accountId}/${randomUUID()}.${beeld.extensie}`;
      await vervangBestand(omg.opslag, req, { sleutel, beeld }, async () => ({ antwoord: null, oud: await eigenProfielfotoZetten(omg, accountId, sleutel) }));
      return ik(omg, accountId);
    });
    upload.delete("/v1/auth/profielfoto", { ...beschrijf("Eigen profielfoto verwijderen (S21)", { goed: { 200: antwoord.ik }, fouten: [401, 403] }), preHandler: vereisSessie() }, async (req) => {
      const accountId = req.sessie!.accountId;
      await vervangBestand(omg.opslag, req, null, async () => ({ antwoord: null, oud: await eigenProfielfotoZetten(omg, accountId, null) }));
      return ik(omg, accountId);
    });
  });

  app.delete("/v1/auth/sessies/:id", { ...beschrijf("Eén ander apparaat uitloggen (S21)", { goed: { 204: antwoord.leeg }, fouten: [401, 403, 404] }), preHandler: vereisSessie() }, async (req, reply) => {
    const id = z.string().uuid().safeParse((req.params as { id?: string }).id);
    const gelukt = id.success && (await sessieUitloggen(omg, req.sessie!.accountId, req.sessie!.id, id.data));
    return gelukt ? reply.code(204).send() : reply.code(404).send({ fout: "niet_gevonden" });
  });

  app.get("/v1/auth/sessies", { ...beschrijf("Actieve sessies van het account (S21)", { goed: { 200: antwoord.sessies }, fouten: [401, 403] }), preHandler: vereisSessie() }, async (req) =>
    sessies(omg, req.sessie!.accountId, req.sessie!.id),
  );

  // --- S02 uitnodiging ----------------------------------------------------------------------------

  app.post("/v1/auth/uitnodiging", { ...beschrijf("Uitnodiging bekijken met de sleutel uit de e-mail (S02)", { body: invoer.sleutel, goed: { 200: antwoord.uitnodiging }, fouten: [400] }) }, async (req, reply) => {
    const b = lees(invoer.sleutel, req, reply);
    if (!b) return;
    return uitnodigingBekijken(omg, b.sleutel);
  });

  app.post("/v1/auth/uitnodiging/activeren", { ...beschrijf("Account activeren; daarna ingelogd (S02)", { body: invoer.activeren, goed: { 200: antwoord.inlogstap }, fouten: [400, 404, 410, 422] }) }, async (req, reply) => {
    const b = lees(invoer.activeren, req, reply);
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

  app.post("/v1/auth/uitnodiging/aanvragen", { ...beschrijf("Nieuwe uitnodiging vragen bij een verlopen link (S02)", { body: invoer.sleutel, goed: { 202: antwoord.status }, fouten: [400, 404, 409] }) }, async (req, reply) => {
    const b = lees(invoer.sleutel, req, reply);
    if (!b) return;
    const r = await nieuweUitnodigingAanvragen(omg, b.sleutel);
    if (r === "onbekend") return reply.code(404).send({ fout: "onbekend" });
    if (r === "niet_verlopen") return reply.code(409).send({ fout: "niet_verlopen" });
    return reply.code(202).send({ status: "aangevraagd" });
  });

  // --- S03 wachtwoord vergeten ----------------------------------------------------------------------

  app.post("/v1/auth/wachtwoord-vergeten", { ...beschrijf("Herstellink aanvragen (S03); het antwoord is altijd gelijk", { body: invoer.wachtwoordVergeten, goed: { 202: antwoord.melding }, fouten: [400] }) }, async (req, reply) => {
    const b = lees(invoer.wachtwoordVergeten, req, reply);
    if (!b) return;
    await wachtwoordVergeten(omg, b.email);
    return reply.code(202).send({ melding: "Als dit adres bij ons bekend is, ontvang je een e-mail" });
  });

  app.post("/v1/auth/wachtwoord-herstel", { ...beschrijf("Herstellink controleren (S03)", { body: invoer.sleutel, goed: { 200: antwoord.status }, fouten: [400] }) }, async (req, reply) => {
    const b = lees(invoer.sleutel, req, reply);
    if (!b) return;
    return { status: await herstellinkBekijken(omg, b.sleutel) };
  });

  app.post("/v1/auth/wachtwoord-herstel/instellen", { ...beschrijf("Nieuw wachtwoord instellen met de herstellink (S03)", { body: invoer.wachtwoordInstellen, goed: { 200: antwoord.inlogstap }, fouten: [400, 410, 422] }) }, async (req, reply) => {
    const b = lees(invoer.wachtwoordInstellen, req, reply);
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

  app.post("/v1/auth/wachtwoord", { ...beschrijf("Wachtwoord wijzigen (S21)", { body: invoer.wachtwoordWijzigen, goed: { 204: antwoord.leeg }, fouten: [400, 401, 403, 422, 429] }), preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(invoer.wachtwoordWijzigen, req, reply);
    if (!b) return;
    const r = await wachtwoordWijzigen(omg, { accountId: req.sessie!.accountId, sessieId: req.sessie!.id, ...b, ...verzoek(req) });
    if (r.soort === "gewijzigd") return reply.code(204).send();
    if (r.soort === "wachtwoord_ongeldig") return wachtwoordFouten(reply, r.fouten);
    return huidigeFout(reply, r);
  });

  app.post("/v1/auth/tweestap/instellen", { ...beschrijf("Tweestapsverificatie starten: geheim voor de QR-code (S04)", { goed: { 200: antwoord.tweestapGeheim }, fouten: [401] }), preHandler: vereisSessie({ ookZonderTweestap: true }) }, async (req) =>
    tweestapStarten(omg, req.sessie!.accountId),
  );

  app.post("/v1/auth/tweestap/bevestigen", { ...beschrijf("Tweestapsverificatie bevestigen met de eerste code; geeft herstelcodes (S04)", { body: invoer.code, goed: { 200: antwoord.herstelcodes }, fouten: [400, 401, 409, 422] }), preHandler: vereisSessie({ ookZonderTweestap: true }) }, async (req, reply) => {
    const b = lees(invoer.code, req, reply);
    if (!b) return;
    const r = await tweestapBevestigen(omg, { accountId: req.sessie!.accountId, code: b.code, apparaat: verzoek(req).apparaat });
    if (r.soort === "niet_gestart") return reply.code(409).send({ fout: "niet_gestart" });
    if (r.soort === "onjuist") return reply.code(422).send({ fout: "onjuist", melding: MELDING_CODE_ONJUIST });
    return { herstelcodes: r.herstelcodes };
  });

  app.post("/v1/auth/tweestap/uitzetten", { ...beschrijf("Tweestapsverificatie uitzetten, als die niet verplicht is (S21)", { body: invoer.wachtwoord, goed: { 204: antwoord.leeg }, fouten: [400, 401, 403, 409, 429] }), preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(invoer.wachtwoord, req, reply);
    if (!b) return;
    const r = await tweestapUitzetten(omg, { accountId: req.sessie!.accountId, ...b, ...verzoek(req) });
    if (r.soort === "uitgezet") return reply.code(204).send();
    if (r.soort === "verplicht" || r.soort === "niet_actief") return reply.code(409).send({ fout: r.soort });
    return huidigeFout(reply, r);
  });

  app.post("/v1/auth/herstelcodes", { ...beschrijf("Nieuwe herstelcodes maken; de oude vervallen (S21)", { body: invoer.wachtwoord, goed: { 200: antwoord.herstelcodes }, fouten: [400, 401, 403, 409, 429] }), preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(invoer.wachtwoord, req, reply);
    if (!b) return;
    const r = await nieuweHerstelcodes(omg, { accountId: req.sessie!.accountId, ...b, ...verzoek(req) });
    if (r.soort === "gemaakt") return { herstelcodes: r.herstelcodes };
    if (r.soort === "niet_actief") return reply.code(409).send({ fout: r.soort });
    return huidigeFout(reply, r);
  });

  app.post("/v1/auth/email", { ...beschrijf("E-mailadres wijzigen; geldt pas na bevestigen (S21)", { body: invoer.emailWijzigen, goed: { 202: antwoord.status }, fouten: [400, 401, 403, 409, 429] }), preHandler: vereisSessie() }, async (req, reply) => {
    const b = lees(invoer.emailWijzigen, req, reply);
    if (!b) return;
    const r = await emailWijzigen(omg, { accountId: req.sessie!.accountId, ...b, ...verzoek(req) });
    if (r.soort === "verstuurd") return reply.code(202).send({ status: "verstuurd" });
    if (r.soort === "zelfde" || r.soort === "in_gebruik") {
      const melding = r.soort === "zelfde" ? "Dit is al je e-mailadres" : "Dit e-mailadres is al in gebruik";
      return reply.code(409).send({ fout: r.soort, melding, velden: [{ veld: "nieuwEmail", code: r.soort, melding }] });
    }
    return huidigeFout(reply, r);
  });

  app.delete("/v1/auth/email", { ...beschrijf("Wijziging van het e-mailadres annuleren (S21)", { goed: { 204: antwoord.leeg }, fouten: [401, 403] }), preHandler: vereisSessie() }, async (req, reply) => {
    await emailWijzigingAnnuleren(omg, req.sessie!.accountId);
    return reply.code(204).send();
  });

  app.post("/v1/auth/email/bevestigen", { ...beschrijf("Nieuw e-mailadres bevestigen met de link uit de e-mail (S21)", { body: invoer.sleutel, goed: { 200: antwoord.status }, fouten: [400, 409, 410] }) }, async (req, reply) => {
    const b = lees(invoer.sleutel, req, reply);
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
