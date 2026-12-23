/**
 * Besluit B5d: dubbele invoer voorkomen. Een POST mag de header Idempotency-Key meesturen; een
 * herhaald verzoek met dezelfde sleutel (zelfde staflid en club) krijgt het eerste antwoord terug.
 * Tijdens de verwerking legt de sleutel de plek vast; een tweede verzoek in die tijd krijgt 409.
 * De nachtelijke taak ruimt sleutels na 24 uur op (ruimIdempotentieOp).
 */
import { sql } from "drizzle-orm";
import type { FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import type { Database } from "../db/verbinding.js";
import { ApiFout } from "./fout.js";
import { inClub } from "./beheer.js";

declare module "fastify" {
  interface FastifyRequest {
    idempotentieSleutel?: string;
  }
  interface FastifyContextConfig {
    /** Het antwoord bevat een geheim dat niet bewaard mag worden (clubsleutel, MCP-SLE-01): geen herhaalkenmerk. */
    geheimAntwoord?: boolean;
  }
}

const HEADER = "idempotency-key";
export const IDEMPOTENTIE_BEWAREN_UUR = 24;

/** preHandler: kijkt of de sleutel al is gebruikt en geeft dan het eerste antwoord terug. */
export async function controleerIdempotentie(pool: pg.Pool, req: FastifyRequest, reply: FastifyReply) {
  const sleutel = req.headers[HEADER];
  if (req.method !== "POST" || typeof sleutel !== "string" || req.routeOptions.config.geheimAntwoord) return;
  if (sleutel.length < 8 || sleutel.length > 100) {
    throw new ApiFout(400, "ongeldig", {
      velden: [{ veld: "Idempotency-Key", code: "ongeldig", melding: "Gebruik een sleutel van 8 tot 100 tekens" }],
    });
  }
  const route = `${req.method} ${req.routeOptions.url}`;
  const eerder = await inClub(pool, req, async (db) => {
    const nieuw = await db.execute(sql`
      insert into idempotentie (club_id, staflid_id, sleutel, route)
      values (huidige_club(), huidig_staflid(), ${sleutel}, ${route})
      on conflict do nothing returning sleutel`);
    if (nieuw.rows.length) return null;
    const r = await db.execute<{ route: string; status: number | null; antwoord: unknown }>(sql`
      select route, status, antwoord from idempotentie
      where club_id = huidige_club() and staflid_id = huidig_staflid() and sleutel = ${sleutel}`);
    return r.rows[0] ?? null;
  });
  if (!eerder) {
    req.idempotentieSleutel = sleutel;
    return;
  }
  if (eerder.route !== route) {
    throw new ApiFout(422, "ongeldig", {
      velden: [{ veld: "Idempotency-Key", code: "ongeldig", melding: "Deze sleutel is al gebruikt voor een ander verzoek" }],
    });
  }
  if (eerder.status === null) throw new ApiFout(409, "verzoek_loopt_nog");
  return reply.code(eerder.status).header("idempotent-replayed", "true").send(eerder.antwoord);
}

/** onSend: bewaart een geslaagd antwoord bij de sleutel; bij een fout komt de sleutel weer vrij. */
export async function bewaarIdempotentie(pool: pg.Pool, req: FastifyRequest, reply: FastifyReply, payload: unknown) {
  const sleutel = req.idempotentieSleutel;
  if (!sleutel) return payload;
  req.idempotentieSleutel = undefined;
  await inClub(pool, req, async (db) => {
    if (reply.statusCode < 300) {
      let antwoord: unknown = null;
      try {
        antwoord = typeof payload === "string" && payload ? JSON.parse(payload) : null;
      } catch {
        antwoord = null;
      }
      await db.execute(sql`
        update idempotentie set status = ${reply.statusCode}, antwoord = ${JSON.stringify(antwoord)}::jsonb
        where club_id = huidige_club() and staflid_id = huidig_staflid() and sleutel = ${sleutel}`);
    } else {
      await db.execute(sql`
        delete from idempotentie
        where club_id = huidige_club() and staflid_id = huidig_staflid() and sleutel = ${sleutel}`);
    }
  });
  return payload;
}

/** Nachtelijke taak: sleutels ouder dan 24 uur opruimen (voor de club uit de context). */
export async function ruimIdempotentieOp(db: Database): Promise<number> {
  const r = await db.execute(sql`
    delete from idempotentie
    where club_id = huidige_club() and aangemaakt_op < now() - make_interval(hours => ${IDEMPOTENTIE_BEWAREN_UUR})`);
  return r.rowCount ?? 0;
}
