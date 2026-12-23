import { z } from "zod";

/**
 * Sleutels alleen voor lokaal en tests. Geen geheim: buiten lokaal weigert de API te starten
 * zonder eigen sleutels (die staan als geheime omgevingsvariabelen in Scaleway, zie infra/terraform).
 */
const ONTWIKKELSLEUTEL_TWEESTAP = `1:${Buffer.alloc(32, 1).toString("base64")}`;
const ONTWIKKELSLEUTEL_HERSTELCODE = Buffer.alloc(32, 2).toString("base64");

const jaNee = z
  .enum(["true", "false"])
  .transform((w) => w === "true")
  .optional();

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    OMGEVING: z.enum(["lokaal", "test", "prod"]).default("lokaal"),
    PORT: z.coerce.number().int().positive().default(8080),
    DATABASE_URL: z.string().url().optional(),
    /** Certificaat (PEM) van de database-instantie bij Scaleway; zie sslInstellingen in db/verbinding. */
    DATABASE_CA: z.string().optional(),
    /** Adres van de front-end: voor links in e-mails en als enige toegestane Origin (A8f). */
    APP_URL: z.string().url().default("http://localhost:5173"),
    /** Adres van de API zelf: het adres van de MCP-koppeling op S36 (MCP-TEC-01). */
    API_URL: z.string().url().default("http://localhost:8080"),
    /**
     * MCP-BEH-08: de MCP-koppeling voor alle clubs aan of uit. Buiten lokaal staat ze uit, tenzij de omgeving
     * haar aanzet; in productie pas na de juridische controle.
     */
    AI_KOPPELING: z.enum(["aan", "uit"]).optional(),
    /** MCP-BEH-08: de koppeling uit voor losse clubs: club-id's, gescheiden door komma's. */
    AI_KOPPELING_UIT_VOOR: z
      .string()
      .default("")
      .transform((t) => t.split(",").map((id) => id.trim().toLowerCase()).filter(Boolean))
      .pipe(z.array(z.uuid())),
    /** MCP-VST-06: na zoveel directe wijzigingen met de clubsleutel in een uur wordt de volgende een voorstel. */
    AI_DIRECT_PER_UUR: z.coerce.number().int().min(0).default(20),
    /** Besluit A2: cookies alleen over https. Lokaal over http uit te zetten. */
    COOKIE_SECURE: jaNee,
    /** Achter de load balancer van Scaleway: IP-adres uit X-Forwarded-For. */
    TRUST_PROXY: jaNee,
    /** A8c: "nummer:sleutel-in-base64", meerdere gescheiden door komma's; de eerste versleutelt. */
    TWEESTAP_SLEUTELS: z.string().optional(),
    /** A8d: geheime sleutel (base64) voor de hash van herstelcodes. */
    HERSTELCODE_SLEUTEL: z.string().optional(),
    /** A7: bijv. smtp://gebruiker:wachtwoord@smtp.voorbeeld.nl:587. Lokaal: Mailpit. */
    SMTP_URL: z.string().optional(),
    MAIL_AFZENDER: z.string().default("langshetveld.nl <noreply@langshetveld.nl>"),
    MAIL_MAX_PER_UUR: z.coerce.number().int().positive().default(100),
    /**
     * T5, B6: de privé bucket. Bij Scaleway endpoint https://s3.nl-ams.scw.cloud en regio nl-ams;
     * lokaal MinIO uit docker-compose. Zonder S3_BUCKET bewaart de API lokaal alles in het geheugen.
     */
    S3_BUCKET: z.string().optional(),
    S3_REGIO: z.string().default("nl-ams"),
    S3_ENDPOINT: z.string().url().default("https://s3.nl-ams.scw.cloud"),
    S3_TOEGANGSSLEUTEL: z.string().optional(),
    S3_GEHEIM: z.string().optional(),
  })
  .transform((c, ctx) => {
    const lokaal = c.OMGEVING === "lokaal";
    const ontbreekt = (naam: string) =>
      ctx.addIssue({ code: "custom", message: `${naam} ontbreekt (verplicht buiten lokaal)`, path: [naam] });
    if (!lokaal && !c.TWEESTAP_SLEUTELS) ontbreekt("TWEESTAP_SLEUTELS");
    if (!lokaal && !c.HERSTELCODE_SLEUTEL) ontbreekt("HERSTELCODE_SLEUTEL");
    // A7: zonder SMTP start de productie niet; in de testomgeving blijven mails in de wachtrij.
    if (c.OMGEVING === "prod" && !c.SMTP_URL) ontbreekt("SMTP_URL");
    if (!lokaal && !c.S3_BUCKET) ontbreekt("S3_BUCKET");
    if (c.S3_BUCKET && !c.S3_TOEGANGSSLEUTEL) ontbreekt("S3_TOEGANGSSLEUTEL");
    if (c.S3_BUCKET && !c.S3_GEHEIM) ontbreekt("S3_GEHEIM");
    return {
      ...c,
      COOKIE_SECURE: c.COOKIE_SECURE ?? !lokaal,
      TRUST_PROXY: c.TRUST_PROXY ?? !lokaal,
      TWEESTAP_SLEUTELS: c.TWEESTAP_SLEUTELS ?? ONTWIKKELSLEUTEL_TWEESTAP,
      HERSTELCODE_SLEUTEL: c.HERSTELCODE_SLEUTEL ?? ONTWIKKELSLEUTEL_HERSTELCODE,
      AI_KOPPELING: c.AI_KOPPELING ?? (lokaal ? "aan" : "uit"),
      SMTP_URL: c.SMTP_URL ?? (lokaal ? "smtp://localhost:1025" : undefined),
    };
  });

export type Config = z.infer<typeof schema>;

export function leesConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return schema.parse(env);
}
