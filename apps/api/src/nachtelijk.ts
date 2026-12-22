/**
 * Startpunt van de nachtelijke taak als Scaleway Serverless Job (zie infra/terraform): `node dist/nachtelijk.js`.
 * Heeft alleen de database en de bucket nodig; stopt met code 1 als er iets is misgegaan.
 */
import { z } from "zod";
import { maakPool } from "./db/verbinding.js";
import { foutregel } from "./logging.js";
import { geheugenOpslag, s3Opslag } from "./opslag/opslag.js";
import { nachtelijkeTaak } from "./taken/nachtelijk.js";

const config = z
  .object({
    DATABASE_URL: z.string().url(),
    DATABASE_CA: z.string().optional(),
    S3_BUCKET: z.string().optional(),
    S3_REGIO: z.string().default("nl-ams"),
    S3_ENDPOINT: z.string().url().default("https://s3.nl-ams.scw.cloud"),
    S3_TOEGANGSSLEUTEL: z.string().optional(),
    S3_GEHEIM: z.string().optional(),
  })
  .parse(process.env);

const schrijf = (bericht: string, gegevens: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ tijd: new Date().toISOString(), bericht, ...gegevens }));

const pool = maakPool(config.DATABASE_URL, config.DATABASE_CA);
const opslag =
  config.S3_BUCKET && config.S3_TOEGANGSSLEUTEL && config.S3_GEHEIM
    ? s3Opslag({
        bucket: config.S3_BUCKET,
        regio: config.S3_REGIO,
        endpoint: config.S3_ENDPOINT,
        toegangssleutel: config.S3_TOEGANGSSLEUTEL,
        geheim: config.S3_GEHEIM,
      })
    : geheugenOpslag();
if (!config.S3_BUCKET) schrijf("Geen S3_BUCKET: bestanden worden niet uit een bucket verwijderd");

try {
  const verslag = await nachtelijkeTaak(pool, opslag, schrijf);
  schrijf("Nachtelijke taak klaar", verslag);
  process.exitCode = verslag.fouten.length ? 1 : 0;
} catch (fout) {
  schrijf("Nachtelijke taak mislukt", { fout: foutregel(fout) });
  process.exitCode = 1;
} finally {
  await pool.end();
}
