/**
 * Technische logs zonder persoonsgegevens (NFR-PRV, docs/juridisch/verschillen.md V3).
 *
 * - Een verzoek staat er met methode, pad en IP-adres in; nooit met het zoekdeel van het adres, want daar
 *   kan een naam in staan (?zoek=…).
 * - Een databasefout staat er met code, tabel en regel in; nooit met de ingevoerde waarden. Drizzle zet die
 *   achter "params:" in de melding, PostgreSQL in detail en soms in de melding zelf.
 * - Een clubsleutel van de MCP-koppeling wordt overal gemaskeerd (MCP-LOG-04).
 * - E-mailadressen in andere foutmeldingen (bijv. van de mailserver) worden gemaskeerd.
 */
import { AI_SLEUTEL_BEGIN } from "@langshetveld/shared";
import type { FastifyRequest } from "fastify";

const E_MAIL = /[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g;

const CLUBSLEUTEL = new RegExp(`${AI_SLEUTEL_BEGIN}[^\\s/?&#"']*`, "gi");
const zonderSleutel = (tekst: string): string => tekst.replace(CLUBSLEUTEL, "[clubsleutel]");

export const zonderAdressen = (tekst: string): string => zonderSleutel(tekst).replace(E_MAIL, "[e-mailadres]");

type Veiligefout = Record<string, unknown> & { type: string; message: string; stack: string };

const TECHNISCH = ["code", "severity", "schema", "table", "column", "constraint", "routine", "statusCode", "syscall", "command", "responseCode"] as const;

export function veiligeFout(fout: unknown, diepte = 0): Veiligefout {
  if (!(fout instanceof Error)) return { type: typeof fout, message: "Onbekende fout", stack: "" };
  const f = fout as Error & Record<string, unknown>;
  const uit: Veiligefout = { type: f.name === "Error" ? f.constructor.name : f.name, message: veiligeMelding(f), stack: "" };
  for (const veld of TECHNISCH) {
    if (typeof f[veld] === "string" || typeof f[veld] === "number") uit[veld] = f[veld];
  }
  // Alleen de regels met de plek in de code: de kop van de stack herhaalt de melding.
  const plek = (f.stack ?? "").split("\n").filter((r) => /^\s+at /.test(r));
  uit.stack = plek.join("\n");
  if (f.cause !== undefined && diepte < 3) uit.oorzaak = veiligeFout(f.cause, diepte + 1);
  return uit;
}

function veiligeMelding(f: Error & Record<string, unknown>): string {
  // Drizzle: de vraag heeft alleen plaatshouders ($1); de waarden staan apart in params.
  if (typeof f.query === "string" && "params" in f) return `Databasevraag mislukt: ${f.query.replace(/\s+/g, " ").slice(0, 500)}`;
  // PostgreSQL: alleen fouten in de vraag zelf of in de rechten (klasse 42) noemen nooit ingevoerde waarden.
  if (typeof f.code === "string" && typeof f.severity === "string" && !f.code.startsWith("42")) return `Databasefout ${f.code}`;
  return zonderAdressen(f.message);
}

/** Eén regel voor een verslag of een los logveld. */
export function foutregel(fout: unknown): string {
  const v = veiligeFout(fout);
  const oorzaak = v.oorzaak as Veiligefout | undefined;
  return oorzaak ? `${v.message} (${oorzaak.message})` : v.message;
}

export const logserializers = {
  req: (req: FastifyRequest) => ({ method: req.method, url: zonderSleutel(req.url.split("?", 1)[0]!), remoteAddress: req.ip }),
  err: (fout: unknown) => veiligeFout(fout),
};
