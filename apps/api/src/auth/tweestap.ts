/**
 * Tweestapscode (T2, besluit A8c): TOTP volgens RFC 6238, 6 cijfers, 30 seconden,
 * één tijdvak speling naar voren en naar achteren. Een code werkt maar één keer.
 */
import { Secret, TOTP } from "otpauth";

const PERIODE = 30;

/** De naam in de authenticator-app; buiten productie met de omgeving erbij, zodat test en productie uit elkaar te houden zijn. */
export function tweestapUitgever(omgeving: "lokaal" | "test" | "prod"): string {
  return omgeving === "prod" ? "langshetveld.nl" : `langshetveld.nl (${omgeving})`;
}

function totp(geheim: string, label = "langshetveld.nl", uitgever = "langshetveld.nl"): TOTP {
  return new TOTP({
    issuer: uitgever,
    label,
    algorithm: "SHA1",
    digits: 6,
    period: PERIODE,
    secret: Secret.fromBase32(geheim),
  });
}

/** Een nieuw geheim (160 bits, base32), zoals authenticator-apps verwachten. */
export function maakTweestapGeheim(): string {
  return new Secret({ size: 20 }).base32;
}

/** Voor de QR-code en de handmatige sleutel in S04. */
export function otpauthAdres(geheim: string, email: string, uitgever = "langshetveld.nl"): string {
  return totp(geheim, email, uitgever).toString();
}

export function tijdvak(tijd: number): number {
  return Math.floor(tijd / 1000 / PERIODE);
}

/**
 * Controleert een code. Geeft het tijdvak van de code terug, of null als de code niet klopt of
 * als dat tijdvak (of een eerder) al is gebruikt.
 */
export function controleerCode(
  geheim: string,
  code: string,
  laatstGebruiktTijdvak: number | null,
  nu = Date.now(),
): number | null {
  const schoon = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(schoon)) return null;
  const delta = totp(geheim).validate({ token: schoon, timestamp: nu, window: 1 });
  if (delta === null) return null;
  const vak = tijdvak(nu) + delta;
  if (laatstGebruiktTijdvak !== null && vak <= laatstGebruiktTijdvak) return null;
  return vak;
}

/** Alleen voor tests: de code van een geheim op een tijdstip. */
export function codeVoor(geheim: string, nu = Date.now()): string {
  return totp(geheim).generate({ timestamp: nu });
}
