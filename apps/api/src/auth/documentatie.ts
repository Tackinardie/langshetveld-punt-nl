/**
 * OpenAPI-beschrijving van de inlogroutes (API-06). De invoer staat hier één keer: de routes lezen hem met
 * dezelfde schema's als waarmee de specificatie wordt gemaakt.
 *
 * De inlogroutes controleren hun invoer zelf, ná de sessie, en geven eigen foutcodes. De schema's beschrijven
 * hier dus alleen: Fastify controleert en filtert er niets mee, zodat inloggen precies zo blijft werken. In de
 * tests wordt elk antwoord wel naast de beschrijving gelegd, zodat die niet ongemerkt gaat afwijken.
 */
import { eigenGegevensWijzigen, ikAntwoord, sessieAntwoord } from "@langshetveld/shared";
import type { RouteShorthandOptions } from "fastify";
import { z } from "zod";

const email = z.string().trim().min(3).max(254).email();
const sleutel = z.string().min(20).max(100);
const wachtwoord = z.string().min(1).max(1024);
const naam = (max: number) => z.string().trim().min(1).max(max);

export const invoer = {
  inloggen: z.object({ email, wachtwoord }),
  tweestap: z
    .object({
      code: z.string().max(20).optional(),
      herstelcode: z.string().max(20).optional(),
      onthouden: z.boolean().default(true),
    })
    .refine((x) => !!x.code !== !!x.herstelcode),
  keuze: z.union([z.object({ staflidId: z.string().uuid() }), z.object({ platform: z.literal(true) })]),
  eigenGegevens: eigenGegevensWijzigen,
  sleutel: z.object({ sleutel }),
  activeren: z.object({ sleutel, voornaam: naam(40), achternaam: naam(60), wachtwoord, akkoord: z.boolean() }),
  wachtwoordVergeten: z.object({ email }),
  wachtwoordInstellen: z.object({ sleutel, wachtwoord }),
  wachtwoordWijzigen: z.object({ huidig: wachtwoord, nieuw: wachtwoord }),
  code: z.object({ code: z.string().max(20) }),
  wachtwoord: z.object({ wachtwoord }),
  emailWijzigen: z.object({ nieuwEmail: email, wachtwoord }),
};

/** API-05; sommige fouten hebben extra velden, zoals het aantal resterende pogingen. */
const fout = z.looseObject({ fout: z.string(), melding: z.string() });
const kleur = z.string().nullable();

export const antwoord = {
  leeg: z.null(),
  ik: ikAntwoord,
  sessies: z.array(sessieAntwoord),
  inlogstap: z.union([
    z.object({ stap: z.literal("klaar"), tweestapInstellen: z.boolean(), herstelcodesOver: z.number().int().optional() }),
    z.object({ stap: z.literal("tweestap") }),
  ]),
  uitnodiging: z.union([
    z.object({ status: z.enum(["onbekend", "gebruikt", "verlopen"]) }),
    z.object({
      status: z.literal("geldig"),
      email: z.string(),
      voornaam: z.string(),
      achternaam: z.string(),
      club: z.object({ naam: z.string(), kleur1: kleur, kleur2: kleur, kleur3: kleur }),
      rollen: z.array(z.object({ rol: z.string(), bij: z.string().nullish() })),
    }),
  ]),
  status: z.object({ status: z.string() }),
  melding: z.object({ melding: z.string() }),
  tweestapGeheim: z.object({ geheim: z.string(), otpauth: z.string() }),
  herstelcodes: z.object({ herstelcodes: z.array(z.string()) }),
};

type Beschrijving = {
  body?: z.ZodType;
  querystring?: z.ZodType;
  /** Het antwoord als het lukt, per statuscode. */
  goed: Record<number, z.ZodType>;
  /** Statuscodes van fouten die deze route geeft. */
  fouten?: number[];
};

export function maakBeschrijver(controleerAntwoorden: boolean) {
  return (summary: string, { body, querystring, goed, fouten = [] }: Beschrijving) =>
    ({
      schema: {
        tags: ["Inloggen en account"],
        summary,
        ...(body ? { body } : {}),
        ...(querystring ? { querystring } : {}),
        response: { ...goed, ...Object.fromEntries(fouten.map((c) => [c, fout])) },
      },
      validatorCompiler: () => () => true,
      serializerCompiler: ({ schema }: { schema: unknown }) => (gegevens: unknown) => {
        const json = JSON.stringify(gegevens);
        if (controleerAntwoorden) (schema as z.ZodType).parse(JSON.parse(json));
        return json;
      },
    }) satisfies RouteShorthandOptions;
}
