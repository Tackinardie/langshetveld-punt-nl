/**
 * Schema's en types van de inlogmodule (/v1/auth) die de front-end gebruikt: het eigen account
 * (S05, S21), sessies en eigen gegevens. De invoer van inloggen en activeren staat in de API zelf.
 */
import { z } from "zod";
import { CLUBROL, DIPLOMA, DIPLOMA_TOELICHTING_MAX, TEAMROL } from "../keuzelijsten.js";
import { optioneleTekst } from "./algemeen.js";

export const teamrolcontext = z.object({ teamId: z.string(), team: z.string(), rol: z.enum(TEAMROL), label: z.string() });

export const clubcontext = z.object({
  staflidId: z.string(),
  club: z.object({
    id: z.string(),
    naam: z.string(),
    korteNaam: z.string().nullable(),
    logo: z.string().nullable(),
    kleur1: z.string().nullable(),
    kleur2: z.string().nullable(),
    kleur3: z.string().nullable(),
  }),
  clubrol: z.enum(CLUBROL),
  tcHeleClub: z.boolean(),
  /** Technisch coördinator met een deel van de club: de namen van de lichtingen. */
  tcLichtingen: z.array(z.string()),
  teamrollen: z.array(teamrolcontext),
  tweestapVerplichtStaf: z.boolean(),
});
export type Clubcontext = z.infer<typeof clubcontext>;

/** Het bereik van een technisch coördinator in woorden: "Hele club" of "Onderbouw, Middenbouw"; anders null. */
export function tcBereik(c: Pick<Clubcontext, "clubrol" | "tcHeleClub" | "tcLichtingen">): string | null {
  if (c.clubrol !== "technisch_coordinator") return null;
  return c.tcHeleClub ? "Hele club" : c.tcLichtingen.join(", ") || null;
}

export const ikAntwoord = z.object({
  account: z.object({
    id: z.string(),
    email: z.string(),
    voornaam: z.string(),
    achternaam: z.string(),
    telefoon: z.string().nullable(),
    diplomas: z.array(z.enum(DIPLOMA)),
    diplomaToelichting: z.string().nullable(),
    profielfoto: z.string().nullable(),
    wachtwoordGewijzigdOp: z.string().nullable(),
    isPlatformbeheerder: z.boolean(),
  }),
  tweestap: z.object({ actief: z.boolean(), verplicht: z.boolean(), herstelcodesOver: z.number().int() }),
  tweestapInstellenVereist: z.boolean(),
  emailInBehandeling: z.string().nullable(),
  contexten: z.array(clubcontext),
  laatsteKeuze: z.union([z.object({ staflidId: z.string() }), z.object({ platform: z.literal(true) })]).nullable(),
});
export type IkAntwoord = z.infer<typeof ikAntwoord>;

/** S21 Mijn gegevens: naam, telefoon en diploma's van het eigen account. */
export const eigenGegevensWijzigen = z.strictObject({
  voornaam: z.string().trim().min(1).max(40).optional(),
  achternaam: z.string().trim().min(1).max(60).optional(),
  telefoon: optioneleTekst(20).optional(),
  diplomas: z.array(z.enum(DIPLOMA)).max(DIPLOMA.length).optional(),
  diplomaToelichting: optioneleTekst(DIPLOMA_TOELICHTING_MAX).optional(),
});
export type EigenGegevensWijzigen = z.infer<typeof eigenGegevensWijzigen>;

export const sessieAntwoord = z.object({
  id: z.string(),
  apparaat: z.string().nullable(),
  laatstGebruiktOp: z.string(),
  aangemaaktOp: z.string(),
  huidig: z.boolean(),
});
export type SessieAntwoord = z.infer<typeof sessieAntwoord>;
