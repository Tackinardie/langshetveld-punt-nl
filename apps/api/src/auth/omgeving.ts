/**
 * Wat de inlogmodule nodig heeft: databaseverbinding, sleutels en het adres van de front-end.
 */
import type pg from "pg";
import type { Config } from "../config.js";
import type { Opslag } from "../opslag/opslag.js";
import { leesSleutelring, type Sleutelring } from "./geheimen.js";
import { tweestapUitgever } from "./tweestap.js";

export type AuthOmgeving = {
  pool: pg.Pool;
  ring: Sleutelring;
  herstelSleutel: Buffer;
  /** Adres van de front-end, voor links in e-mails. */
  appUrl: string;
  /** Naam in de authenticator-app (A8c); zonder waarde "langshetveld.nl". */
  tweestapUitgever?: string;
  /** Na elke klaargezette mail: de verzender direct laten kijken (in tests leeg). */
  naMail?: () => void;
  /** De privé bucket (T5, B6). */
  opslag: Opslag;
  /** Na het starten van een import: de achtergrondtaak direct laten kijken (B7; in tests leeg). */
  naImport?: () => void;
  /** De MCP-koppeling (S36): het adres van de MCP-server en of langshetveld.nl haar voor een club toestaat (MCP-BEH-08). */
  aiKoppeling: { adres: string; beschikbaar: (clubId: string) => boolean; /** MCP-VST-06. */ directPerUur: number };
};

export function maakAuthOmgeving(pool: pg.Pool, config: Config, opslag: Opslag, naMail?: () => void): AuthOmgeving {
  const herstelSleutel = Buffer.from(config.HERSTELCODE_SLEUTEL, "base64");
  if (herstelSleutel.length < 32) throw new Error("HERSTELCODE_SLEUTEL: verwacht minimaal 32 bytes in base64");
  return {
    pool,
    ring: leesSleutelring(config.TWEESTAP_SLEUTELS),
    herstelSleutel,
    appUrl: config.APP_URL.replace(/\/$/, ""),
    tweestapUitgever: tweestapUitgever(config.OMGEVING),
    naMail,
    opslag,
    aiKoppeling: {
      adres: `${config.API_URL.replace(/\/$/, "")}/mcp`,
      beschikbaar: (clubId) => config.AI_KOPPELING === "aan" && !config.AI_KOPPELING_UIT_VOOR.includes(clubId.toLowerCase()),
      directPerUur: config.AI_DIRECT_PER_UUR,
    },
  };
}
