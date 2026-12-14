import { z } from "zod";

/** Fase 1, S02/S03/S21: een wachtwoord heeft minimaal 10 tekens. */
export const WACHTWOORD_MIN_LENGTE = 10;

export const wachtwoordSchema = z
  .string()
  .min(WACHTWOORD_MIN_LENGTE, `Minimaal ${WACHTWOORD_MIN_LENGTE} tekens`)
  .max(200, "Maximaal 200 tekens");
