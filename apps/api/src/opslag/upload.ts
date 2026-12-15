/**
 * Uploaden via de API (B6a): de afbeelding komt als ruwe inhoud (Content-Type image/png, image/jpeg of
 * image/svg+xml), met het uitsnedevak in de query. Eerst verwerken en in de bucket zetten, dan pas de
 * verwijzing in de database; het oude bestand gaat weg nadat de wijziging is opgeslagen.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { ApiFout } from "../api/fout.js";
import type { Beeld } from "./beeld.js";
import { verwijderStil, type Opslag } from "./opslag.js";

const BEELDTYPEN = ["image/png", "image/jpeg", "image/svg+xml"];

/** Importbestanden (S17): CSV of Excel; de controle op de inhoud doet tabel.ts. */
const IMPORTTYPEN = [
  "text/csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
  "application/octet-stream",
];

/** Ruwe inhoud voor afbeeldingen en importbestanden; de controle op het echte type volgt in de route. */
export function registreerUploadtypen(app: FastifyInstance): void {
  app.addContentTypeParser([...BEELDTYPEN, ...IMPORTTYPEN], { parseAs: "buffer" }, (_req, inhoud, klaar) => klaar(null, inhoud));
}

export function ruweInhoud(req: FastifyRequest): Buffer {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) throw new ApiFout(415, "ongeldig_bestandstype");
  return req.body;
}

/** Sleutel in de bucket: per club een map, per upload een nieuwe naam (een oude link toont nooit de nieuwe foto). */
export const bestandssleutel = (clubId: string, map: string, extensie: string) =>
  `clubs/${clubId}/${map}/${randomUUID()}.${extensie}`;

/**
 * Zet `nieuw` in de bucket, voert `werk` uit (de wijziging in de database) en ruimt daarna het oude bestand op.
 * Mislukt de wijziging, dan gaat het nieuwe bestand weer weg. Bij verwijderen is `nieuw` null.
 */
export async function vervangBestand<T>(
  opslag: Opslag,
  req: FastifyRequest,
  nieuw: { sleutel: string; beeld: Beeld } | null,
  werk: () => Promise<{ antwoord: T; oud: string | null }>,
): Promise<T> {
  const waarschuw = (fout: unknown) => req.log.warn({ err: fout }, "Bestand niet verwijderd uit de bucket");
  if (nieuw) await opslag.schrijf(nieuw.sleutel, nieuw.beeld.inhoud, nieuw.beeld.type);
  let uitkomst: { antwoord: T; oud: string | null };
  try {
    uitkomst = await werk();
  } catch (fout) {
    if (nieuw) await verwijderStil(opslag, nieuw.sleutel, waarschuw);
    throw fout;
  }
  if (uitkomst.oud && uitkomst.oud !== nieuw?.sleutel) await verwijderStil(opslag, uitkomst.oud, waarschuw);
  return uitkomst.antwoord;
}
