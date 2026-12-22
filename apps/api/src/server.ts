import { bouwApp, maakOpslag } from "./app.js";
import { verwerkImporten } from "./import/verwerking.js";
import { leesConfig } from "./config.js";
import { API_TIJDSLIMIETEN, maakPool } from "./db/verbinding.js";
import { smtpVerzender } from "./mail/verzender.js";
import { verstuurWachtrij } from "./mail/wachtrij.js";

const config = leesConfig();
const pool = config.DATABASE_URL ? maakPool(config.DATABASE_URL, config.DATABASE_CA, undefined, API_TIJDSLIMIETEN) : undefined;
const verzender = config.SMTP_URL ? smtpVerzender(config.SMTP_URL, config.MAIL_AFZENDER, { zonderTls: config.OMGEVING === "lokaal" }) : undefined;

const opslag = maakOpslag(config);

/** Besluit A7: de verzender kijkt elke 10 seconden en direct nadat een mail is klaargezet. */
let bezig = false;
let nogEens = false;
async function verstuur(): Promise<void> {
  if (!pool || !verzender) return;
  if (bezig) {
    nogEens = true;
    return;
  }
  bezig = true;
  try {
    do {
      nogEens = false;
      await verstuurWachtrij(pool, verzender, {
        maxPerUur: config.MAIL_MAX_PER_UUR,
        opslag,
        log: (bericht, gegevens) => app.log.warn(gegevens ?? {}, bericht),
      });
    } while (nogEens);
  } catch (fout) {
    app.log.error(fout, "Mailwachtrij");
  } finally {
    bezig = false;
  }
}

/** Besluit B7: imports op de achtergrond, net als de mail: elke 10 seconden en direct na het starten. */
let importBezig = false;
let importNogEens = false;
async function importeer(): Promise<void> {
  if (!pool) return;
  if (importBezig) {
    importNogEens = true;
    return;
  }
  importBezig = true;
  try {
    do {
      importNogEens = false;
      await verwerkImporten(pool, opslag, (fout) => app.log.error(fout, "Import"));
    } while (importNogEens);
  } catch (fout) {
    app.log.error(fout, "Imports");
  } finally {
    importBezig = false;
  }
}

const app = bouwApp(config, { pool, opslag, naMail: () => void verstuur(), naImport: () => void importeer() });
if (!config.S3_BUCKET) app.log.warn("Geen S3_BUCKET: bestanden staan alleen in het geheugen (lokaal)");

if (pool && !verzender) app.log.warn("Geen SMTP_URL: e-mails blijven in de wachtrij staan");
const timer = setInterval(() => {
  void verstuur();
  void importeer();
}, 10_000);
timer.unref();

app.listen({ port: config.PORT, host: "0.0.0.0" }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
