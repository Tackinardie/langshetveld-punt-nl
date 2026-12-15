/**
 * Sleutels, hashes en versleuteling voor de inlogmodule (besluit A8).
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { hash as argonHash, verify as argonVerify } from "@node-rs/argon2";

/** A8d: een willekeurige sleutel van 256 bits, voor in een cookie of link. */
export function maakSleutel(): string {
  return randomBytes(32).toString("base64url");
}

/** De database bewaart alleen deze hash van een sleutel (sessie, apparaat, uitnodiging, link). */
export function hashSleutel(sleutel: string): string {
  return createHash("sha256").update(sleutel, "utf8").digest("hex");
}

/**
 * A8a: argon2id met minimaal de OWASP-instellingen (19 MiB, 2 rondes, 1 thread). De instellingen
 * staan in de hash; bij een verhoging krijgt een gebruiker na de volgende geslaagde inlog een nieuwe hash.
 */
export const ARGON2_INSTELLINGEN = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export function hashWachtwoord(wachtwoord: string): Promise<string> {
  return argonHash(wachtwoord, ARGON2_INSTELLINGEN);
}

export async function controleerWachtwoordHash(hash: string, wachtwoord: string): Promise<boolean> {
  try {
    return await argonVerify(hash, wachtwoord);
  } catch {
    return false;
  }
}

/** Of een hash met lagere instellingen is gemaakt dan de huidige. */
export function moetOpnieuwHashen(hash: string): boolean {
  const m = /\$argon2id\$v=\d+\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(hash);
  if (!m) return true;
  return (
    Number(m[1]) < ARGON2_INSTELLINGEN.memoryCost ||
    Number(m[2]) < ARGON2_INSTELLINGEN.timeCost ||
    Number(m[3]) < ARGON2_INSTELLINGEN.parallelism
  );
}

/**
 * A4 punt 3: bij een onbekend e-mailadres wordt toch een hash gecontroleerd, zodat het antwoord
 * even lang duurt. Eén keer per proces aangemaakt.
 */
let nepHash: Promise<string> | undefined;
export function nepWachtwoordHash(): Promise<string> {
  nepHash ??= hashWachtwoord(randomBytes(16).toString("hex"));
  return nepHash;
}

/** Vergelijking die altijd even lang duurt (A8i). */
export function gelijk(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

// --- Versleuteling van het tweestapsgeheim (A8c) ---------------------------------------------

export type Sleutelring = { actueel: { nummer: string; sleutel: Buffer }; alle: Map<string, Buffer> };

/** Leest "1:base64,2:base64"; de eerste sleutel versleutelt, alle sleutels ontsleutelen. */
export function leesSleutelring(waarde: string): Sleutelring {
  const alle = new Map<string, Buffer>();
  let actueel: Sleutelring["actueel"] | undefined;
  for (const deel of waarde.split(",")) {
    const [nummer, b64] = deel.trim().split(":");
    const sleutel = Buffer.from(b64 ?? "", "base64");
    if (!nummer || sleutel.length !== 32) throw new Error("TWEESTAP_SLEUTELS: verwacht nummer:sleutel van 32 bytes");
    alle.set(nummer, sleutel);
    actueel ??= { nummer, sleutel };
  }
  if (!actueel) throw new Error("TWEESTAP_SLEUTELS is leeg");
  return { actueel, alle };
}

/** AES-256-GCM. Uitkomst: "nummer:iv:tag:versleuteld", alles in base64url. */
export function versleutel(ring: Sleutelring, tekst: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", ring.actueel.sleutel, iv);
  const data = Buffer.concat([cipher.update(tekst, "utf8"), cipher.final()]);
  return [ring.actueel.nummer, iv, cipher.getAuthTag(), data]
    .map((d) => (typeof d === "string" ? d : d.toString("base64url")))
    .join(":");
}

export function ontsleutel(ring: Sleutelring, waarde: string): string {
  const [nummer, iv, tag, data] = waarde.split(":");
  const sleutel = nummer ? ring.alle.get(nummer) : undefined;
  if (!sleutel || !iv || !tag || data === undefined) throw new Error("Onbekende sleutel of ongeldige waarde");
  const decipher = createDecipheriv("aes-256-gcm", sleutel, Buffer.from(iv, "base64url"));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

// --- Herstelcodes (S04, A8d) -----------------------------------------------------------------

/** Zonder tekens die op elkaar lijken (0/O, 1/l/I). */
const HERSTELCODE_TEKENS = "abcdefghjkmnpqrstuvwxyz23456789";
export const HERSTELCODES_AANTAL = 10;

export function maakHerstelcode(): string {
  let code = "";
  for (let i = 0; i < 10; i++) code += HERSTELCODE_TEKENS[randomInt(HERSTELCODE_TEKENS.length)];
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

/** Hoofdletters, spaties en het streepje maken niet uit bij het invoeren. */
export function normaliseerHerstelcode(invoer: string): string {
  const schoon = invoer.toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${schoon.slice(0, 5)}-${schoon.slice(5)}`;
}

/** HMAC met een geheime serversleutel: een gelekte database is niet offline te kraken. */
export function hashHerstelcode(sleutel: Buffer, code: string): string {
  return createHmac("sha256", sleutel).update(normaliseerHerstelcode(code)).digest("hex");
}
