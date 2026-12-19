/**
 * Verbinding met de API (besluit B3): JSON, de sessie in een cookie (A2) en één foutvorm
 * `{ fout, melding, velden }`. Lokaal gaat alles via de proxy van Vite op /api.
 */
import { FOUTMELDING, type Veldfout } from "@langshetveld/shared";

export const API_BASIS: string = import.meta.env.VITE_API_URL ?? "/api";

export class ApiFout extends Error {
  constructor(
    readonly status: number,
    readonly fout: string,
    melding: string,
    readonly velden: Veldfout[] = [],
    readonly gegevens: Record<string, unknown> = {},
  ) {
    super(melding);
  }
  /** De melding bij een veld, voor de foutmelding onder het veld. */
  veld(naam: string): string | undefined {
    return this.velden.find((v) => v.veld === naam)?.melding;
  }
}

/** Zonder verbinding of bij een fout van de server: een melding die zegt wat je kunt doen (2.4). */
export const MELDING_GEEN_VERBINDING = "Er ging iets mis bij het verbinden. Controleer je internet en probeer het opnieuw.";

type Methode = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * `bestand`: een upload als ruwe inhoud (logo, achtergrond van de plattegrond), met het bestandstype als
 * content-type; de API leest het type uit de inhoud zelf (B6).
 */
export async function api<T>(
  pad: string,
  opties: { methode?: Methode; body?: unknown; bestand?: Blob; signal?: AbortSignal } = {},
): Promise<T> {
  const heeftInhoud = opties.body !== undefined || opties.bestand !== undefined;
  const methode = opties.methode ?? (heeftInhoud ? "POST" : "GET");
  let r: Response;
  try {
    r = await fetch(`${API_BASIS}${pad}`, {
      method: methode,
      credentials: "include",
      headers: opties.bestand
        ? { "content-type": opties.bestand.type || "application/octet-stream" }
        : opties.body === undefined
          ? {}
          : { "content-type": "application/json" },
      body: opties.bestand ?? (opties.body === undefined ? undefined : JSON.stringify(opties.body)),
      signal: opties.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiFout(0, "geen_verbinding", MELDING_GEEN_VERBINDING);
  }
  if (r.status === 204) return undefined as T;
  const tekst = await r.text();
  const gegevens = tekst ? (JSON.parse(tekst) as Record<string, unknown>) : {};
  if (!r.ok) {
    const fout = typeof gegevens.fout === "string" ? gegevens.fout : "onbekend";
    const melding =
      typeof gegevens.melding === "string"
        ? gegevens.melding
        : ((FOUTMELDING as Record<string, string>)[fout] ?? (r.status >= 500 ? MELDING_GEEN_VERBINDING : "Dit lukte niet."));
    throw new ApiFout(r.status, fout, melding, (gegevens.velden as Veldfout[] | undefined) ?? [], gegevens);
  }
  return gegevens as T;
}

export function wachttijd(seconden: number) {
  if (seconden < 60) return `${seconden} seconden`;
  const m = Math.ceil(seconden / 60);
  return m === 1 ? "1 minuut" : `${m} minuten`;
}

/** Een melding voor elke fout, ook bij te veel pogingen (429). */
export function foutmelding(f: ApiFout): string {
  if (f.fout === "geblokkeerd") return `Te veel pogingen. Je kunt over ${wachttijd(Number(f.gegevens.wachtSeconden ?? 60))} opnieuw proberen.`;
  return f.message;
}
