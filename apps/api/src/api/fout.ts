/**
 * Foutstructuur (API-05, besluit B3): elke fout gaat als { fout, melding, velden? } naar de client.
 *
 * - ApiFout: een fout die een route bewust geeft (404, 409, 422, …).
 * - Validatie van zod-schema's: 400 ongeldig met veldfouten.
 * - Fouten uit PostgreSQL: unieke sleutels, verwijzingen en controles worden vertaald naar een
 *   fout met de juiste code; al het andere wordt 500 intern (en gelogd).
 * - Een vangnet (preSerialization) vult de melding aan bij antwoorden die alleen een code hebben.
 */
import {
  FOUTMELDING,
  veldfout,
  veldfoutenUitZod,
  type Foutcode,
  type Veldfout,
} from "@langshetveld/shared";
import type { FastifyError, FastifyInstance } from "fastify";
import { hasZodFastifySchemaValidationErrors } from "fastify-type-provider-zod";
import type { z } from "zod";

export class ApiFout extends Error {
  constructor(
    public status: number,
    public fout: Foutcode | (string & {}),
    public extra: { melding?: string; velden?: Veldfout[] } & Record<string, unknown> = {},
  ) {
    super(extra.melding ?? (FOUTMELDING as Record<string, string>)[fout] ?? fout);
  }

  antwoord() {
    const { melding, ...rest } = this.extra;
    return { fout: this.fout, melding: melding ?? this.message, ...rest };
  }
}

export const nietGevonden = () => new ApiFout(404, "niet_gevonden");

/** 422 met één veldfout, bijvoorbeeld een naam die al bestaat. */
export function veldFout(veld: string, code: Parameters<typeof veldfout>[1], melding?: string): ApiFout {
  const v = veldfout(veld, code, melding);
  return new ApiFout(422, code === "bestaat_al" ? "bestaat_al" : "ongeldig", {
    melding: FOUTMELDING.ongeldig,
    velden: [v],
  });
}

/**
 * Unieke sleutels in de database met het veld in de API. Een sleutel die hier niet staat, geeft een
 * algemene 409 bestaat_al.
 */
const UNIEKE_VELDEN: Record<string, { veld: string; melding: string }> = {
  club_naam_uniek: { veld: "naam", melding: "Er is al een club met deze naam" },
  veld_naam_uniek: { veld: "naam", melding: "Deze accommodatie heeft al een veld met deze naam" },
  lichting_naam_uniek: { veld: "naam", melding: "Er is al een lichting met deze naam" },
  veteranencategorie_naam_uniek: { veld: "naam", melding: "Er is al een veteranencategorie met deze naam" },
  lichting_categorie_uniek: { veld: "categorieen", melding: "Een categorie staat er twee keer in" },
  speler_knvb_relatienummer_uniek: { veld: "knvbRelatienummer", melding: "Dit KNVB-relatienummer hoort al bij een andere speler" },
  team_naam_uniek: { veld: "volgnummer", melding: "Er is al een team met deze naam in dit seizoen" },
  knvb_standaard_seizoen_uniek: { veld: "seizoen", melding: "Er is al een KNVB-standaard voor dit seizoen" },
  knvb_standaard_regel_categorie_uniek: { veld: "categorie", melding: "Deze categorie staat al in de standaard" },
  wedstrijdspeler_vak_uniek: { veld: "spelers", melding: "Dit vak is al bezet" },
  gebeurtenissoort_naam_uniek: { veld: "naam", melding: "Deze soort bestaat al" },
  oefening_naam_uniek: { veld: "naam", melding: "Er is al een oefening met deze naam" },
  teamlidmaatschap_rugnummer_uniek: { veld: "rugnummer", melding: "Dit rugnummer is al vergeven in dit team" },
};

type PgFout = { code?: string; constraint?: string; detail?: string };

function pgFout(fout: unknown): PgFout | undefined {
  // Drizzle verpakt de fout van node-postgres in cause.
  for (let f: unknown = fout, i = 0; f && i < 3; f = (f as { cause?: unknown }).cause, i++) {
    const c = (f as PgFout).code;
    if (typeof c === "string" && /^[0-9A-Z]{5}$/.test(c)) return f as PgFout;
  }
  return undefined;
}

export function vertaalPgFout(fout: unknown): ApiFout | undefined {
  const pg = pgFout(fout);
  if (!pg) return undefined;
  switch (pg.code) {
    case "23505": {
      const v = pg.constraint ? UNIEKE_VELDEN[pg.constraint] : undefined;
      return v ? veldFout(v.veld, "bestaat_al", v.melding) : new ApiFout(409, "bestaat_al");
    }
    case "23503":
      return new ApiFout(409, "in_gebruik");
    case "23514":
    case "23P01":
    case "22001":
    case "22003":
    case "22P02":
      return new ApiFout(422, "ongeldig", { melding: FOUTMELDING.ongeldig, regel: pg.constraint ?? null });
    case "40001":
    case "40P01":
      return new ApiFout(409, "gewijzigd_door_ander");
    // Tijdslimiet van de API (API_TIJDSLIMIETEN): wachten op een slot of een te lange vraag.
    case "55P03":
    case "57014":
      return new ApiFout(503, "database_bezet");
    default:
      return undefined;
  }
}

export function registreerFoutafhandeling(app: FastifyInstance): void {
  app.setErrorHandler((fout: FastifyError, req, reply) => {
    if (fout instanceof ApiFout) return reply.code(fout.status).send(fout.antwoord());
    // S35: een ongeldige sleutel in het pad is hetzelfde als een onbekend object.
    if (hasZodFastifySchemaValidationErrors(fout) && fout.validationContext === "params") {
      return reply.code(404).send({ fout: "niet_gevonden", melding: FOUTMELDING.niet_gevonden });
    }
    if (hasZodFastifySchemaValidationErrors(fout)) {
      // De provider geeft per fout keyword (code), instancePath (pad) en de overige velden in params.
      const issues = fout.validation.map(
        (v) =>
          ({
            ...(v.params as object),
            code: v.keyword,
            message: v.message,
            path: v.instancePath.split("/").filter(Boolean),
          }) as unknown as z.core.$ZodIssue,
      );
      const plek = fout.validationContext && fout.validationContext !== "body" ? `${fout.validationContext}.` : "";
      return reply.code(400).send({
        fout: "ongeldig",
        melding: FOUTMELDING.ongeldig,
        velden: veldfoutenUitZod(issues).map((v) => ({ ...v, veld: plek + v.veld })),
      });
    }
    const vertaald = vertaalPgFout(fout);
    if (vertaald) return reply.code(vertaald.status).send(vertaald.antwoord());
    // B6: een te groot of niet ondersteund bestand krijgt een eigen melding ("er is niets opgeslagen").
    if (fout.code === "FST_ERR_CTP_BODY_TOO_LARGE") {
      return reply.code(413).send({ fout: "bestand_te_groot", melding: FOUTMELDING.bestand_te_groot });
    }
    if (fout.code === "FST_ERR_CTP_INVALID_MEDIA_TYPE") {
      return reply.code(415).send({ fout: "ongeldig_bestandstype", melding: FOUTMELDING.ongeldig_bestandstype });
    }
    if (fout.statusCode && fout.statusCode >= 400 && fout.statusCode < 500) {
      // Fouten van Fastify zelf: ongeldige JSON, te groot verzoek, onbekend type inhoud.
      return reply.code(fout.statusCode).send({ fout: "ongeldig", melding: FOUTMELDING.ongeldig });
    }
    req.log.error({ err: fout }, "onverwachte fout");
    return reply.code(500).send({ fout: "intern", melding: FOUTMELDING.intern });
  });

  // Een onbekend adres. De standaard van Fastify zet het hele adres in het log, met zoekdeel en al (logging.ts).
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ fout: "niet_gevonden", melding: FOUTMELDING.niet_gevonden }));

  // Vangnet: elk foutantwoord met een code krijgt ook een melding (API-05).
  app.addHook("preSerialization", async (_req, reply, payload) => {
    if (reply.statusCode < 400 || !payload || typeof payload !== "object") return payload;
    const p = payload as Record<string, unknown>;
    if (typeof p.fout === "string" && typeof p.melding !== "string") {
      return { ...p, melding: (FOUTMELDING as Record<string, string>)[p.fout] ?? FOUTMELDING.intern };
    }
    return payload;
  });
}
