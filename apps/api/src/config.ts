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
    /** Adres van de front-end: voor links in e-mails en als enige toegestane Origin (A8f). */
    APP_URL: z.string().url().default("http://localhost:5173"),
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
  })
  .transform((c, ctx) => {
    const lokaal = c.OMGEVING === "lokaal";
    const ontbreekt = (naam: string) =>
      ctx.addIssue({ code: "custom", message: `${naam} ontbreekt (verplicht buiten lokaal)`, path: [naam] });
    if (!lokaal && !c.TWEESTAP_SLEUTELS) ontbreekt("TWEESTAP_SLEUTELS");
    if (!lokaal && !c.HERSTELCODE_SLEUTEL) ontbreekt("HERSTELCODE_SLEUTEL");
    // A7: zonder SMTP start de productie niet; in de testomgeving blijven mails in de wachtrij.
    if (c.OMGEVING === "prod" && !c.SMTP_URL) ontbreekt("SMTP_URL");
    return {
      ...c,
      COOKIE_SECURE: c.COOKIE_SECURE ?? !lokaal,
      TRUST_PROXY: c.TRUST_PROXY ?? !lokaal,
      TWEESTAP_SLEUTELS: c.TWEESTAP_SLEUTELS ?? ONTWIKKELSLEUTEL_TWEESTAP,
      HERSTELCODE_SLEUTEL: c.HERSTELCODE_SLEUTEL ?? ONTWIKKELSLEUTEL_HERSTELCODE,
      SMTP_URL: c.SMTP_URL ?? (lokaal ? "smtp://localhost:1025" : undefined),
    };
  });

export type Config = z.infer<typeof schema>;

export function leesConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return schema.parse(env);
}
