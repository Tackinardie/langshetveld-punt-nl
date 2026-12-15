/**
 * Schema's voor Teams: het overzicht (S11), het teamdetail (S12), Team toevoegen of bewerken (S13)
 * en Spelers aan team toevoegen (S25).
 */
import { z } from "zod";
import {
  ACCOUNT_STATUS,
  DEELVELD,
  GESLACHT,
  LEEFTIJDSKLASSE_MAX,
  LEEFTIJDSKLASSE_MIN,
  LIDMAATSCHAP_TYPE,
  MAX_VASTE_TRAININGEN,
  ONBESCHIKBAARHEID,
  POSITIE,
  RUGNUMMER_MAX,
  RUGNUMMER_MIN,
  TEAM_STATUS,
  TEAMCATEGORIE,
  TEAMROL,
  UITNODIGING_STATUS,
  VOLGNUMMER_MAX,
  VOORKEURSVOET,
} from "../keuzelijsten.js";
import { datum, optioneleTekst, tijd, uuid, versie } from "./algemeen.js";
import { seizoenKort, spelvormInvoer, spelvormWaarden } from "./club.js";

/** S11: signalen per team (oranje stip). */
export const TEAMSIGNAAL = ["geen_coach", "geen_spelers", "te_weinig_spelers"] as const;
export type Teamsignaal = (typeof TEAMSIGNAAL)[number];

export const MAX_SPELERS_PER_KEER = 50;

const leeftijdsklasse = () => z.number().int().min(LEEFTIJDSKLASSE_MIN).max(LEEFTIJDSKLASSE_MAX);
const volgnummer = () => z.number().int().min(1).max(VOLGNUMMER_MAX);
const rugnummer = () => z.number().int().min(RUGNUMMER_MIN).max(RUGNUMMER_MAX);

export const teamKort = z.object({ id: uuid(), naam: z.string() });

const persoon = z.object({ staflidId: uuid(), voornaam: z.string().nullable(), achternaam: z.string().nullable() });

// --- S11 Teamoverzicht ---------------------------------------------------------------------------

export const teamOverzicht = spelvormWaarden.extend({
  id: uuid(),
  naam: z.string(),
  categorie: z.enum(TEAMCATEGORIE),
  leeftijdsklasse: z.number().int().nullable(),
  veteranencategorieId: uuid().nullable(),
  volgnummer: z.number().int(),
  /** De groep in S11: JO, MO, Heren, Vrouwen, G of de naam van de veteranencategorie. */
  groep: z.string(),
  /** Label Afwijkend: het team wijkt af van Club › Spelvormen. */
  spelvormAfwijkend: z.boolean(),
  niveau: z.string().nullable(),
  status: z.enum(TEAM_STATUS),
  aantalVast: z.number().int(),
  aantalInvallers: z.number().int(),
  coaches: z.array(persoon),
  /** Staf met een andere rol dan coach (aantal personen). */
  overigeStaf: z.number().int(),
  /** Dagen van de vaste trainingen, 1 = maandag … 7 = zondag. */
  trainingdagen: z.array(z.number().int()),
  signalen: z.array(z.enum(TEAMSIGNAAL)),
  versie: versie(),
});

export const teamsQuery = z.object({
  seizoen: uuid().optional(),
  status: z.enum(TEAM_STATUS).default("actief"),
});

export const teamsAntwoord = z.object({
  seizoen: seizoenKort,
  /** Gesorteerd per groep, dan numeriek op leeftijdsklasse en volgnummer. */
  items: z.array(teamOverzicht),
  /** Paginakop: het aantal actieve teams binnen het bereik. */
  aantalActief: z.number().int(),
  /** Lege staat: "Teams overnemen uit vorig seizoen" als een vorig seizoen teams had. */
  vorigSeizoenHeeftTeams: z.boolean(),
});

// --- S12 Teamdetail ------------------------------------------------------------------------------

export const selectiespeler = z.object({
  spelerId: uuid(),
  voornaam: z.string().nullable(),
  tussenvoegsel: z.string().nullable(),
  achternaam: z.string().nullable(),
  geboortejaar: z.number().int(),
  voorkeursposities: z.array(z.enum(POSITIE)),
  voorkeursvoet: z.enum(VOORKEURSVOET).nullable(),
  type: z.enum(LIDMAATSCHAP_TYPE),
  rugnummer: z.number().int().nullable(),
  /** Onbeschikbaarheid die vandaag geldt. */
  onbeschikbaar: z.object({ soort: z.enum(ONBESCHIKBAARHEID), van: datum(), tot: datum().nullable() }).nullable(),
  /** Bij een invaller: het team waar hij vast in speelt. */
  vastTeam: teamKort.nullable(),
  /** Versie van het teamlidmaatschap (B5). */
  versie: versie(),
});

export const STAF_IN_TEAM_STATUS = ["actief", ...UITNODIGING_STATUS, "geen_uitnodiging"] as const;

export const teamstaf = persoon.extend({
  stafrolId: uuid(),
  rol: z.enum(TEAMROL),
  /** Actief account, of de status van de laatste uitnodiging. */
  status: z.enum(STAF_IN_TEAM_STATUS),
  accountStatus: z.enum(ACCOUNT_STATUS).nullable(),
  email: z.string().nullable(),
  telefoon: z.string().nullable(),
  profielfoto: z.boolean(),
});

export const training = z.object({
  id: uuid(),
  dag: z.number().int(),
  begintijd: tijd(),
  eindtijd: tijd(),
  veldId: uuid().nullable(),
  /** "Veld 2", of leeg als er geen veld is gekozen. */
  veldnaam: z.string().nullable(),
  deelveld: z.enum(DEELVELD).nullable(),
  /** Niet blokkerend: andere teams die op dat moment hetzelfde veld of deelveld gebruiken. */
  conflicten: z.array(teamKort),
});

export const teamDetail = teamOverzicht.extend({
  seizoen: seizoenKort,
  /** De waarden uit Club › Spelvormen, voor "Terugzetten" bij Afwijkend. */
  clubwaarden: spelvormWaarden.nullable(),
  aantalStaf: z.number().int(),
  selectie: z.object({ vast: z.array(selectiespeler), invallers: z.array(selectiespeler) }),
  staf: z.array(teamstaf),
  trainingen: z.array(training),
});
export type TeamDetail = z.infer<typeof teamDetail>;

// --- S13 Team toevoegen of bewerken --------------------------------------------------------------

const teamcategorieVelden = {
  categorie: z.enum(TEAMCATEGORIE),
  leeftijdsklasse: leeftijdsklasse().nullable().default(null),
  veteranencategorieId: uuid().nullable().default(null),
};

export const teamVoorstelQuery = z.object({
  seizoen: uuid().optional(),
  categorie: z.enum(TEAMCATEGORIE),
  leeftijdsklasse: z.coerce.number().int().min(LEEFTIJDSKLASSE_MIN).max(LEEFTIJDSKLASSE_MAX).optional(),
  veteranencategorieId: uuid().optional(),
});

export const teamVoorstel = z.object({
  /** Het eerste vrije volgnummer in deze categorie. */
  volgnummer: z.number().int(),
  naam: z.string(),
  /** De waarden uit Club › Spelvormen. */
  spelvorm: spelvormWaarden.nullable(),
});

export const spelerToevoegen = z.strictObject({
  spelerId: uuid(),
  type: z.enum(LIDMAATSCHAP_TYPE).default("vast"),
  rugnummer: rugnummer().nullable().default(null),
});

export const teamAanmaken = z.strictObject({
  seizoen: uuid().optional(),
  ...teamcategorieVelden,
  volgnummer: volgnummer(),
  /** Leeg: de waarden uit Club › Spelvormen. Een andere waarde geeft het label Afwijkend. */
  ...spelvormInvoer,
  niveau: optioneleTekst(30).default(null),
  /** Stap 02: bestaande stafleden; nieuwe uitnodigingen komen met Staf (S29). */
  staf: z.array(z.strictObject({ staflidId: uuid(), rol: z.enum(TEAMROL) })).max(20).default([]),
  /** Stap 03. */
  spelers: z.array(spelerToevoegen).max(MAX_SPELERS_PER_KEER).default([]),
});

export const teamWijzigen = z.strictObject({
  versie: versie(),
  categorie: z.enum(TEAMCATEGORIE).optional(),
  leeftijdsklasse: leeftijdsklasse().nullable().optional(),
  veteranencategorieId: uuid().nullable().optional(),
  volgnummer: volgnummer().optional(),
  ...spelvormInvoer,
  niveau: optioneleTekst(30).optional(),
});

export const teamVersie = z.strictObject({ versie: versie() });

export const archiverenGevolgen = z.object({
  /** Vaste spelers die Zonder team worden. */
  spelersZonderTeam: z.number().int(),
  invallers: z.number().int(),
  stafrollen: z.number().int(),
  trainingen: z.number().int(),
  /** Openstaande of verlopen uitnodigingen die vervallen. */
  uitnodigingen: z.number().int(),
});

export const herstellenAntwoord = z.object({
  team: teamDetail,
  /** Spelers die niet terugkomen: intussen vast in een ander team of niet meer actief (D3). */
  nietTerug: z.array(z.object({ spelerId: uuid(), reden: z.enum(["vast_elders", "niet_actief"]) })),
});

// --- S12 Selectie en S25 Spelers aan team toevoegen ------------------------------------------------

export const spelersToevoegen = z.strictObject({
  spelers: z.array(spelerToevoegen).min(1).max(MAX_SPELERS_PER_KEER),
});

export const selectieAntwoord = z.object({
  team: teamDetail,
  /** Spelers die van hun vaste team naar dit team zijn verhuisd. */
  verhuisd: z.array(z.object({ spelerId: uuid(), vanTeam: teamKort })),
});

export const selectiespelerWijzigen = z.strictObject({
  versie: versie(),
  type: z.enum(LIDMAATSCHAP_TYPE).optional(),
  rugnummer: rugnummer().nullable().optional(),
});

export const spelersUitTeam = z.strictObject({ spelerIds: z.array(uuid()).min(1).max(MAX_SPELERS_PER_KEER) });

export const spelersVerplaatsen = z.strictObject({
  spelerIds: z.array(uuid()).min(1).max(MAX_SPELERS_PER_KEER),
  naarTeamId: uuid(),
});

export const kandidatenQuery = z.object({
  seizoen: uuid().optional(),
  /** Spelers voor een bestaand team (S25): spelers die er al in zitten vallen weg. */
  team: uuid().optional(),
  /** Of, voor een nieuw team (S13 stap 03): de categorie. */
  categorie: z.enum(TEAMCATEGORIE).optional(),
  leeftijdsklasse: z.coerce.number().int().min(LEEFTIJDSKLASSE_MIN).max(LEEFTIJDSKLASSE_MAX).optional(),
});

export const KANDIDAAT_GROEP = ["zonder_team", "invaller_elders", "vast_elders"] as const;

export const kandidaat = z.object({
  spelerId: uuid(),
  voornaam: z.string().nullable(),
  tussenvoegsel: z.string().nullable(),
  achternaam: z.string().nullable(),
  geboortejaar: z.number().int(),
  geslacht: z.enum(GESLACHT).nullable(),
  groep: z.enum(KANDIDAAT_GROEP),
  /** Het vaste team, of bij een invaller het team waarin hij invalt. */
  huidigTeam: teamKort.nullable(),
  /** Past bij geboortejaar en geslacht van het team (het standaardfilter). */
  past: z.boolean(),
});

export const kandidatenAntwoord = z.object({ items: z.array(kandidaat) });

// --- S12 Trainingen ------------------------------------------------------------------------------

export const trainingInvoer = z
  .strictObject({
    dag: z.number().int().min(1).max(7),
    begintijd: tijd(),
    eindtijd: tijd(),
    veldId: uuid().nullable().default(null),
    deelveld: z.enum(DEELVELD).nullable().default(null),
  })
  .refine((t) => t.eindtijd > t.begintijd, { message: "De eindtijd ligt na de begintijd", path: ["eindtijd"] })
  .refine((t) => t.deelveld === null || t.veldId !== null, { message: "Kies eerst een veld", path: ["veldId"] });

export const trainingenOpslaan = z.strictObject({
  versie: versie(),
  trainingen: z.array(trainingInvoer).max(MAX_VASTE_TRAININGEN),
});
