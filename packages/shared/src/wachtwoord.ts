import { z } from "zod";
import { VEELGEBRUIKTE_WACHTWOORDEN_LIJST } from "./veelgebruikte-wachtwoorden.js";

/** Fase 1, S02/S03/S21: een wachtwoord heeft minimaal 10 tekens. */
export const WACHTWOORD_MIN_LENGTE = 10;
/** Besluit A8b: maximaal 128 tekens. */
export const WACHTWOORD_MAX_LENGTE = 128;

/**
 * Woorden die in Nederland en in het voetbal vaak de basis van een wachtwoord zijn, als aanvulling
 * op de Engelstalige lijst. Een wachtwoord dat alleen uit zo'n woord met cijfers of tekens erachter
 * bestaat (bijv. "Wachtwoord1", "voetbal123") wordt geweigerd.
 */
const NEDERLANDSE_BASISWOORDEN = [
  "wachtwoord",
  "welkom",
  "voetbal",
  "voetballen",
  "voetbalclub",
  "langshetveld",
  "geheim",
  "zomer",
  "winter",
  "lente",
  "herfst",
  "januari",
  "februari",
  "maart",
  "april",
  "mei",
  "juni",
  "juli",
  "augustus",
  "september",
  "oktober",
  "november",
  "december",
  "maandag",
  "dinsdag",
  "woensdag",
  "donderdag",
  "vrijdag",
  "zaterdag",
  "zondag",
  "ajax",
  "feyenoord",
  "psv",
  "oranje",
  "nederland",
  "holland",
  "amsterdam",
  "rotterdam",
  "utrecht",
  "schatje",
  "liefde",
  "hallo",
  "trainer",
  "coach",
  "keeper",
];

let lijst: Set<string> | undefined;
function veelgebruikt(): Set<string> {
  lijst ??= new Set([...VEELGEBRUIKTE_WACHTWOORDEN_LIJST.split("\n"), ...NEDERLANDSE_BASISWOORDEN]);
  return lijst;
}

/** Het woord zonder cijfers en leestekens aan begin en eind, in kleine letters. */
function basiswoord(wachtwoord: string): string {
  return wachtwoord
    .toLowerCase()
    .replace(/^[\d\W_]+/u, "")
    .replace(/[\d\W_]+$/u, "");
}

export type WachtwoordFout = "te_kort" | "te_lang" | "veelgebruikt" | "gelijk_aan_email";

export const WACHTWOORD_FOUTMELDING: Record<WachtwoordFout, string> = {
  te_kort: `Gebruik minimaal ${WACHTWOORD_MIN_LENGTE} tekens`,
  te_lang: `Gebruik maximaal ${WACHTWOORD_MAX_LENGTE} tekens`,
  veelgebruikt: "Dit wachtwoord wordt te vaak gebruikt; kies een ander",
  gelijk_aan_email: "Gebruik niet je e-mailadres als wachtwoord",
};

/**
 * Besluit A8b: controleert een nieuw wachtwoord. Geeft de fouten terug; leeg betekent goed.
 * Dezelfde regels gelden in de API en in de sterktemeter van de schermen.
 */
export function controleerWachtwoord(wachtwoord: string, email?: string | null): WachtwoordFout[] {
  const fouten: WachtwoordFout[] = [];
  const lengte = [...wachtwoord].length;
  if (lengte < WACHTWOORD_MIN_LENGTE) fouten.push("te_kort");
  if (lengte > WACHTWOORD_MAX_LENGTE) fouten.push("te_lang");

  const klein = wachtwoord.toLowerCase();
  const basis = basiswoord(wachtwoord);
  if (veelgebruikt().has(klein) || basis.length === 0 || (basis.length >= 3 && veelgebruikt().has(basis))) {
    fouten.push("veelgebruikt");
  }

  if (email) {
    const adres = email.trim().toLowerCase();
    const lokaal = adres.split("@")[0] ?? "";
    if (klein === adres || (lokaal.length > 0 && (klein === lokaal || basis === basiswoord(lokaal)))) {
      fouten.push("gelijk_aan_email");
    }
  }
  return fouten;
}

/** Alleen de lengte; de volledige controle (met e-mailadres) doet controleerWachtwoord. */
export const wachtwoordSchema = z
  .string()
  .min(WACHTWOORD_MIN_LENGTE, WACHTWOORD_FOUTMELDING.te_kort)
  .max(WACHTWOORD_MAX_LENGTE, WACHTWOORD_FOUTMELDING.te_lang);

/** Sterktemeter (S02, S03, S21): 0 voldoet niet, 1 tot 4 steeds sterker; alleen een hulp, de regels hierboven beslissen. */
export const WACHTWOORD_STERKTE_LABEL = ["Te zwak", "Zwak", "Redelijk", "Sterk", "Heel sterk"] as const;

export function wachtwoordSterkte(wachtwoord: string, email?: string | null): 0 | 1 | 2 | 3 | 4 {
  if (controleerWachtwoord(wachtwoord, email).length) return 0;
  const soorten = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((r) => r.test(wachtwoord)).length;
  let s = 1;
  if (wachtwoord.length >= 14) s++;
  if (soorten >= 3 || wachtwoord.includes(" ")) s++;
  if (wachtwoord.length >= 20) s++;
  return Math.min(4, s) as 1 | 2 | 3 | 4;
}
