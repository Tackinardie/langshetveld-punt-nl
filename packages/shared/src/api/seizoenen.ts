/**
 * Schema's voor Seizoenen: het overzicht (S09) en de wizard Nieuw seizoen voorbereiden (S10).
 */
import { z } from "zod";
import { LEEFTIJDSKLASSE_MAX, LEEFTIJDSKLASSE_MIN, SEIZOEN_STATUS, SPELVORMCATEGORIE, TEAMCATEGORIE, TEAMROL, VOLGNUMMER_MAX } from "../keuzelijsten.js";
import { seizoenNaamSchema } from "../seizoen.js";
import { datum, tijdstip, uuid, versie } from "./algemeen.js";
import { seizoenKort, spelvormWaarden } from "./club.js";
import { signaal } from "./overzicht.js";

// --- S09 Seizoenen ------------------------------------------------------------------------------

export const seizoenAantallen = z.object({ teams: z.number().int(), spelers: z.number().int(), staf: z.number().int() });

export const seizoenOverzicht = seizoenKort.extend({
  versie: versie(),
  /** Alleen voor wie de hele club ziet; een technisch coördinator krijgt leeg. */
  aantallen: seizoenAantallen.nullable(),
});

export const seizoenenAntwoord = z.object({
  items: z.array(seizoenOverzicht),
  /** S09: "Verder met voorbereiden" als er een concept van de wizard is. */
  concept: z.object({ stap: z.number().int(), bijgewerktOp: tijdstip() }).nullable(),
});
export type SeizoenOverzicht = z.infer<typeof seizoenOverzicht>;
export type SeizoenenAntwoord = z.infer<typeof seizoenenAntwoord>;

export const seizoenWijzigen = z.strictObject({ versie: versie(), einddatum: datum() });

export const activerenGevolgen = z.object({
  seizoen: seizoenKort,
  /** Het seizoen dat wordt afgesloten. */
  vorig: seizoenKort.nullable(),
  aantallen: seizoenAantallen,
  /** Geplande uitnodigingen die bij activeren worden verstuurd. */
  uitnodigingen: z.number().int(),
  /** Dagen tot de startdatum; 0 of minder als de startdatum is bereikt. */
  dagenTotStart: z.number().int(),
  /** De openstaande signalen van het nieuwe seizoen (S06); ook na activeren op te lossen. */
  signalen: z.array(signaal),
});

export const seizoenActiveren = z.strictObject({
  /** S09: activeren vóór de startdatum vraagt een extra bevestiging. */
  voorStartdatumBevestigd: z.boolean().default(false),
});

export const seizoenActiverenAntwoord = z.object({
  seizoen: seizoenKort,
  vorig: seizoenKort.nullable(),
  uitnodigingenVerstuurd: z.number().int(),
});

// --- S10 Nieuw seizoen voorbereiden ---------------------------------------------------------------

export const TEAMKEUZE = ["doorschuiven", "behouden", "niet_meenemen"] as const;
export type Teamkeuze = (typeof TEAMKEUZE)[number];
export const SPELVORMEN_BRON = ["overnemen", "knvb"] as const;
export const NOG_IN_TE_DELEN_REDEN = ["team_niet_mee", "te_oud", "zonder_team", "niet_ingedeeld"] as const;

const volgnummer = () => z.number().int().min(1).max(VOLGNUMMER_MAX);

export const conceptSeizoen = z.strictObject({
  naam: seizoenNaamSchema,
  startdatum: datum(),
  einddatum: datum(),
  spelvormen: z.enum(SPELVORMEN_BRON),
});

export const conceptTeamkeuze = z.strictObject({
  teamId: uuid(),
  keuze: z.enum(TEAMKEUZE),
  /** Bij een naamconflict past de gebruiker het volgnummer aan; leeg is het huidige volgnummer. */
  volgnummer: volgnummer().nullable().default(null),
});

export const conceptNieuwTeam = z.strictObject({
  /** Door de front-end gekozen sleutel, waarmee spelers en staf naar dit team verwijzen. */
  sleutel: uuid(),
  categorie: z.enum(TEAMCATEGORIE),
  leeftijdsklasse: z.number().int().min(LEEFTIJDSKLASSE_MIN).max(LEEFTIJDSKLASSE_MAX).nullable().default(null),
  veteranencategorieId: uuid().nullable().default(null),
  volgnummer: volgnummer(),
});

export const conceptPlaatsing = z.strictObject({
  spelerId: uuid(),
  /** Sleutel van het team in het nieuwe seizoen (het id van het huidige team, of de sleutel van een nieuw team); leeg is Nog in te delen. */
  team: uuid().nullable(),
});

export const conceptStafrol = z.strictObject({ team: uuid(), staflidId: uuid(), rol: z.enum(TEAMROL) });

/** Bewaren na een stap: alleen de onderdelen die meekomen worden vervangen. */
export const conceptWijzigen = z.strictObject({
  versie: versie(),
  stap: z.number().int().min(1).max(5).optional(),
  seizoen: conceptSeizoen.optional(),
  teams: z.array(conceptTeamkeuze).optional(),
  nieuweTeams: z.array(conceptNieuwTeam).max(100).optional(),
  /** Afwijkingen van de standaardindeling van stap 03. */
  plaatsingen: z.array(conceptPlaatsing).optional(),
  /** Alle stafrollen in het nieuwe seizoen (stap 04); standaard leeg, want staf gaat niet vanzelf mee. */
  staf: z.array(conceptStafrol).optional(),
});

const conceptSpeler = z.object({
  spelerId: uuid(),
  naam: z.string(),
  geboortejaar: z.number().int(),
  /** Het huidige vaste team. */
  vanTeam: z.string().nullable(),
});

export const conceptTeam = z.object({
  sleutel: uuid(),
  /** Het team in het huidige seizoen; leeg bij een nieuw team. */
  bronTeamId: uuid().nullable(),
  huidigeNaam: z.string().nullable(),
  naam: z.string(),
  categorie: z.enum(TEAMCATEGORIE),
  leeftijdsklasse: z.number().int().nullable(),
  veteranencategorieId: uuid().nullable(),
  volgnummer: z.number().int(),
  keuze: z.enum([...TEAMKEUZE, "nieuw"]),
  /** Vaste spelers nu in het team. */
  aantalSpelers: z.number().int(),
  /** Let op: twee teams krijgen dezelfde naam; pas het volgnummer aan. */
  letOp: z.array(z.enum(["naamconflict"])),
});

export const conceptAntwoord = z.object({
  stap: z.number().int(),
  versie: versie(),
  vorigSeizoen: seizoenKort,
  seizoen: conceptSeizoen,
  /** Een nieuwere KNVB-standaard, met de verschillen ten opzichte van de spelvormen van het huidige seizoen. */
  knvb: z
    .object({
      seizoen: z.string(),
      verschillen: z.array(z.object({ categorie: z.enum(SPELVORMCATEGORIE), huidig: spelvormWaarden.nullable(), nieuw: spelvormWaarden })),
    })
    .nullable(),
  teams: z.array(conceptTeam),
  spelers: z.object({
    perTeam: z.array(z.object({ team: uuid(), spelers: z.array(conceptSpeler) })),
    nogInTeDelen: z.array(conceptSpeler.extend({ reden: z.enum(NOG_IN_TE_DELEN_REDEN) })),
  }),
  staf: z.array(
    z.object({
      team: uuid(),
      rollen: z.array(
        z.object({
          staflidId: uuid(),
          naam: z.string(),
          rol: z.enum(TEAMROL),
          /** De rol in het huidige team. */
          huidig: z.boolean(),
          blijft: z.boolean(),
        }),
      ),
      zonderCoach: z.boolean(),
    }),
  ),
  samenvatting: z.object({
    teams: z.object({ doorgeschoven: z.number().int(), behouden: z.number().int(), nieuw: z.number().int(), nietMeegenomen: z.number().int() }),
    spelers: z.object({ meegenomen: z.number().int(), nogInTeDelen: z.number().int() }),
    staf: z.object({ rollen: z.number().int(), stafleden: z.number().int() }),
    teamsZonderCoach: z.number().int(),
    naamconflicten: z.number().int(),
  }),
});
export type ConceptAntwoord = z.infer<typeof conceptAntwoord>;
