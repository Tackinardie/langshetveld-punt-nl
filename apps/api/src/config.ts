import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  OMGEVING: z.enum(["lokaal", "test", "prod"]).default("lokaal"),
  PORT: z.coerce.number().int().positive().default(8080),
  DATABASE_URL: z.string().url().optional(),
});

export type Config = z.infer<typeof schema>;

export function leesConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return schema.parse(env);
}
