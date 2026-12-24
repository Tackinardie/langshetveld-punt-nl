/**
 * Schema's voor wedstrijden, selectie, gebeurtenissen en verslag (stap 4,
 * `docs/requirements/07-wedstrijden-en-trainingen.md`). Gebruikt door de coach-app (fase 2 en 3).
 */
import { z } from "zod";
import {
  AANWEZIGHEID,
  FORMATIE_MAX,
  GEBEURTENIS_SOORT,
  GEBEURTENIS_TOELICHTING_MAX,
  GEBEURTENISSOORT_NAAM_MAX,
  GEBEURTENISSOORT_STATUS,
  LOCATIE_MAX,
  ONBESCHIKBAARHEID,
  POSITIE,
  RUGNUMMER_MAX,
  RUGNUMMER_MIN,
  SYNC_MAX_GEBEURTENISSEN,
  TEGENSTANDER_MAX,
  THUIS_UIT,
  WEDSTRIJD_SOORT,
  WEDSTRIJD_STATUS,
  LIDMAATSCHAP_TYPE,
} from "../keuzelijsten.js";
import { optioneleTekst, tekst, tijdstip, uuid, versie } from "./algemeen.js";
import { seizoenKort, spelvormInvoer, spelvormWaarden } from "./club.js";

const rugnummer = () => z.number().int().min(RUGNUMMER_MIN).max(RUGNUMMER_MAX);

export const wedstrijdQuery = z.object({
  /** Standaard het seizoen van het team. */
  van: tijdstip().optional(),
  tot: tijdstip().optional(),
});

const wedstrijdVelden = {
  aanvang: tijdstip(),
  tegenstander: tekst(TEGENSTANDER_MAX),
  thuisUit: z.enum(THUIS_UIT),
  soort: z.enum(WEDSTRIJD_SOORT),
  /** Een veld van de eigen club (bij thuis), of een locatie als tekst (bij uit). */
  veldId: uuid().nullable().optional(),
  locatie: optioneleTekst(LOCATIE_MAX).optional(),
  formatie: optioneleTekst(FORMATIE_MAX).optional(),
};

/** TAB-WVB-01. Zonder wedstrijdduur gelden de waarden van het team. De app mag zelf de sleutel kiezen. */
export const wedstrijdAanmaken = z.strictObject({ id: uuid().optional(), ...wedstrijdVelden, ...spelvormInvoer });

export const wedstrijdWijzigen = z.strictObject({
  versie: versie(),
  aanvang: wedstrijdVelden.aanvang.optional(),
  tegenstander: wedstrijdVelden.tegenstander.optional(),
  thuisUit: wedstrijdVelden.thuisUit.optional(),
  soort: wedstrijdVelden.soort.optional(),
  veldId: wedstrijdVelden.veldId,
  locatie: wedstrijdVelden.locatie,
  formatie: wedstrijdVelden.formatie,
  /** Afgelasten, of terug naar gepland. Bezig en gespeeld volgen uit de gebeurtenissen. */
  status: z.enum(["gepland", "afgelast"]).optional(),
  ...spelvormInvoer,
});

export const standKort = z.object({ voor: z.number().int(), tegen: z.number().int() });

export const wedstrijdAntwoord = spelvormWaarden.extend({
  id: uuid(),
  team: z.object({ id: uuid(), naam: z.string() }),
  aanvang: tijdstip(),
  tegenstander: z.string(),
  thuisUit: z.enum(THUIS_UIT),
  soort: z.enum(WEDSTRIJD_SOORT),
  veld: z.object({ id: uuid(), naam: z.string() }).nullable(),
  locatie: z.string().nullable(),
  formatie: z.string().nullable(),
  status: z.enum(WEDSTRIJD_STATUS),
  /** Leeg zolang er niets is geregistreerd. */
  stand: standKort.nullable(),
  /** C01, C04: hoe ver de voorbereiding is. */
  selectie: z.object({ gekozen: z.number().int(), opgesteld: z.number().int() }),
  versie: versie(),
});
export type WedstrijdAntwoord = z.infer<typeof wedstrijdAntwoord>;

export const wedstrijdlijst = z.object({ seizoen: seizoenKort, items: z.array(wedstrijdAntwoord) });
export type Wedstrijdlijst = z.infer<typeof wedstrijdlijst>;

/** C05: wat de app nodig heeft om een wedstrijd toe te voegen of te wijzigen. */
export const wedstrijdopties = z.object({
  seizoen: seizoenKort,
  /** De wedstrijdduur en spelvorm van het team, die een nieuwe wedstrijd overneemt. */
  team: spelvormWaarden,
  /** De velden van de actieve accommodaties. */
  velden: z.array(z.object({ id: uuid(), naam: z.string(), accommodatie: z.string() })),
});
export type Wedstrijdopties = z.infer<typeof wedstrijdopties>;

/** Wat op een spelerskaart staat (LF-03). Een foto alleen als de club die toestaat en er toestemming is. */
const spelerskaart = {
  voorkeursposities: z.array(z.enum(POSITIE)),
  profielfoto: z.string().nullable(),
};

/** TAB-WVB-02, 03: selectie en opstelling. */
export const wedstrijdselectieSpeler = z.object({
  spelerId: uuid(),
  basis: z.boolean(),
  /** Vak in de formatie (1 = keeper); alleen bij basis. */
  vak: z.number().int().min(1).max(11).nullable(),
  rugnummer: rugnummer().nullable(),
});

export const wedstrijdselectieOpslaan = z.strictObject({
  versie: versie(),
  formatie: optioneleTekst(FORMATIE_MAX).optional(),
  spelers: z.array(wedstrijdselectieSpeler).max(40),
});

export const wedstrijdselectieAntwoord = z.object({
  wedstrijdId: uuid(),
  formatie: z.string().nullable(),
  spelvorm: z.number().int(),
  spelers: z.array(wedstrijdselectieSpeler.extend({ naam: z.string(), ...spelerskaart })),
  /** Spelers van het team als voorstel, met hun beschikbaarheid op de dag van de wedstrijd (D4). */
  kandidaten: z.array(
    z.object({
      spelerId: uuid(),
      naam: z.string(),
      type: z.enum(LIDMAATSCHAP_TYPE),
      rugnummer: z.number().int().nullable(),
      onbeschikbaar: z.enum(ONBESCHIKBAARHEID).nullable(),
      ...spelerskaart,
    }),
  ),
  /** Wie de selectie het laatst heeft opgeslagen, voor de melding bij gelijktijdig wijzigen (B5). */
  opgeslagen: z.object({ door: z.string().nullable(), op: tijdstip() }).nullable(),
  versie: versie(),
});

export type WedstrijdselectieAntwoord = z.infer<typeof wedstrijdselectieAntwoord>;

/** BE-EVT-03, 04: een gebeurtenis zoals de app haar vastlegt. */
export const gebeurtenisInvoer = z.strictObject({
  id: uuid(),
  soort: z.enum(GEBEURTENIS_SOORT),
  gebeurtenissoortId: uuid().nullable().optional(),
  periode: z.number().int().min(1).max(4).nullable().optional(),
  seconde: z.number().int().min(0).max(4 * 60 * 60).nullable().optional(),
  tijdstip: tijdstip(),
  spelerId: uuid().nullable().optional(),
  tweedeSpelerId: uuid().nullable().optional(),
  toelichting: optioneleTekst(GEBEURTENIS_TOELICHTING_MAX).optional(),
  verwijstNaar: uuid().nullable().optional(),
});
export type GebeurtenisInvoer = z.infer<typeof gebeurtenisInvoer>;

export const gebeurtenisAntwoord = z.object({
  id: uuid(),
  volgnummer: z.number().int(),
  soort: z.enum(GEBEURTENIS_SOORT),
  gebeurtenissoortId: uuid().nullable(),
  periode: z.number().int().nullable(),
  seconde: z.number().int().nullable(),
  tijdstip: tijdstip(),
  toestel: z.string(),
  spelerId: uuid().nullable(),
  tweedeSpelerId: uuid().nullable(),
  toelichting: z.string().nullable(),
  verwijstNaar: uuid().nullable(),
});

/**
 * TEL-SYN-01, 02: synchroniseren. Het toestel stuurt wat het nog niet heeft afgeleverd en krijgt alles
 * terug wat sinds zijn laatste volgnummer is binnengekomen, ook van andere toestellen.
 */
export const gebeurtenissenSync = z.strictObject({
  /** Een sleutel die de app per installatie kiest. */
  toestel: z.string().trim().min(1).max(64),
  sinds: z.number().int().min(0).default(0),
  gebeurtenissen: z.array(gebeurtenisInvoer).max(SYNC_MAX_GEBEURTENISSEN).default([]),
});

export const gebeurtenissenQuery = z.object({ sinds: z.coerce.number().int().min(0).default(0) });

export const gebeurtenissenAntwoord = z.object({
  gebeurtenissen: z.array(gebeurtenisAntwoord),
  /** Het hoogste volgnummer; stuur dit de volgende keer mee als sinds. */
  tot: z.number().int(),
  status: z.enum(WEDSTRIJD_STATUS),
  stand: standKort,
});
export type GebeurtenissenAntwoord = z.infer<typeof gebeurtenissenAntwoord>;

const spelerKort = z.object({ id: uuid(), naam: z.string() }).nullable();

/** TAB-ANA-02: wedstrijdverslag. */
export const wedstrijdverslag = z.object({
  wedstrijd: wedstrijdAntwoord,
  stand: z.object({
    voor: z.number().int(),
    tegen: z.number().int(),
    perPeriode: z.array(z.object({ periode: z.number().int(), voor: z.number().int(), tegen: z.number().int() })),
  }),
  tijdlijn: z.array(
    z.object({
      id: uuid(),
      soort: z.enum(GEBEURTENIS_SOORT),
      /** Naam van een eigen soort. */
      soortnaam: z.string().nullable(),
      periode: z.number().int().nullable(),
      seconde: z.number().int().nullable(),
      speler: spelerKort,
      tweedeSpeler: spelerKort,
      toelichting: z.string().nullable(),
      /** W5: de gebeurtenissen van andere toestellen die hiermee zijn samengevoegd. */
      samengevoegd: z.array(uuid()),
    }),
  ),
  spelers: z.array(
    z.object({
      spelerId: uuid(),
      naam: z.string(),
      basis: z.boolean(),
      vak: z.number().int().nullable(),
      rugnummer: z.number().int().nullable(),
      seconden: z.number().int(),
      doelpunten: z.number().int(),
      assists: z.number().int(),
      eigenDoelpunten: z.number().int(),
      geleKaarten: z.number().int(),
      rodeKaarten: z.number().int(),
    }),
  ),
});

export type Wedstrijdverslag = z.infer<typeof wedstrijdverslag>;

/** TAB-WVB-05, TAB-ONT-01: speeltijd en statistieken over het seizoen, per speler van het team. */
export const seizoenSpeeltijd = z.object({
  seizoen: seizoenKort,
  /** Gespeelde wedstrijden van het team in het seizoen. */
  wedstrijden: z.number().int(),
  /** Daarvan met een opstelling; alleen daarvan is de speeltijd bekend. */
  metOpstelling: z.number().int(),
  /** Wat iemand gespeeld heeft die in al die wedstrijden met opstelling steeds op het veld stond. */
  speelduur: z.number().int(),
  /** Gehouden trainingen: tot en met vandaag en niet afgelast (TAB-ANA-01). */
  trainingen: z.number().int(),
  spelers: z.array(
    z.object({
      spelerId: uuid(),
      naam: z.string(),
      /** De plek in het team nu; leeg voor wie van buiten het team meedeed of niet meer in het team zit. */
      type: z.enum(LIDMAATSCHAP_TYPE).nullable(),
      rugnummer: z.number().int().nullable(),
      inSelectie: z.number().int(),
      basisplaatsen: z.number().int(),
      seconden: z.number().int(),
      doelpunten: z.number().int(),
      assists: z.number().int(),
      geleKaarten: z.number().int(),
      rodeKaarten: z.number().int(),
      /** Gehouden trainingen waarbij de speler aanwezig was. */
      aanwezigTrainingen: z.number().int(),
      /** Gehouden trainingen waarbij voor deze speler iets is ingevuld; hierover wordt de opkomst berekend. */
      vastgelegdTrainingen: z.number().int(),
    }),
  ),
});

export type SeizoenSpeeltijd = z.infer<typeof seizoenSpeeltijd>;

/** TAB-ANA-01, C16: het teamdashboard over het seizoen van het team. */
export const teamdashboard = z.object({
  seizoen: seizoenKort,
  gespeeld: z.number().int(),
  gewonnen: z.number().int(),
  gelijk: z.number().int(),
  verloren: z.number().int(),
  voor: z.number().int(),
  tegen: z.number().int(),
  /** Per helft of per kwart; leeg als geen wedstrijd in delen is gespeeld. */
  perPeriode: z.array(z.object({ periode: z.number().int(), voor: z.number().int(), tegen: z.number().int() })),
  /**
   * Gehouden trainingen waarbij de aanwezigheid is ingevuld (minstens één speler aanwezig), van vroeg naar laat.
   * Leeg (null) als aanwezigheid niet in de versie van de club zit.
   */
  trainingen: z.array(z.object({ trainingId: uuid(), datum: z.string(), aanwezig: z.number().int(), vastgelegd: z.number().int() })).nullable(),
});
export type Teamdashboard = z.infer<typeof teamdashboard>;

/**
 * TAB-ONT-01, C14: het seizoen van één speler, met een regel per wedstrijd en per training. Alleen uit teams
 * waarvan de gebruiker de speeltijd mag zien (W2). De app telt de regels op.
 */
export const spelerseizoen = z.object({
  spelerId: uuid(),
  naam: z.string(),
  ...spelerskaart,
  onbeschikbaar: z.enum(ONBESCHIKBAARHEID).nullable(),
  seizoen: seizoenKort,
  /** Het gevraagde team staat vooraan. Zonder type zit de speler nu niet (meer) in dat team. */
  teams: z.array(z.object({ id: uuid(), naam: z.string(), type: z.enum(LIDMAATSCHAP_TYPE).nullable(), rugnummer: z.number().int().nullable() })),
  /** Gespeelde wedstrijden waarvoor de speler in de selectie zat, van vroeg naar laat. */
  wedstrijden: z.array(
    z.object({
      wedstrijdId: uuid(),
      teamId: uuid(),
      aanvang: z.string(),
      tegenstander: z.string(),
      /** Zonder opstelling zijn de speeltijd en de plek niet bekend. */
      opstelling: z.boolean(),
      basis: z.boolean(),
      vak: z.number().int().nullable(),
      formatie: z.string().nullable(),
      spelvorm: z.number().int(),
      seconden: z.number().int(),
      /** De gespeelde tijd van de hele wedstrijd, in seconden. */
      speelduur: z.number().int(),
      doelpunten: z.number().int(),
      assists: z.number().int(),
      geleKaarten: z.number().int(),
      rodeKaarten: z.number().int(),
    }),
  ),
  /** Gehouden trainingen waarbij voor deze speler iets is ingevuld, van vroeg naar laat; nooit een reden (W3). */
  trainingen: z.array(z.object({ trainingId: uuid(), teamId: uuid(), datum: z.string(), status: z.enum(AANWEZIGHEID) })),
});
export type Spelerseizoen = z.infer<typeof spelerseizoen>;

/** Fase 2, C01 en C13: de spelers van een team voor de coach-app, met hun beschikbaarheid vandaag. */
export const teamspelersAntwoord = z.object({
  team: z.object({ id: uuid(), naam: z.string() }),
  spelers: z.array(
    z.object({
      spelerId: uuid(),
      naam: z.string(),
      type: z.enum(LIDMAATSCHAP_TYPE),
      rugnummer: z.number().int().nullable(),
      onbeschikbaar: z.enum(ONBESCHIKBAARHEID).nullable(),
      ...spelerskaart,
    }),
  ),
});
export type TeamspelersAntwoord = z.infer<typeof teamspelersAntwoord>;

/** BE-EVT-06: eigen soorten gebeurtenis. */
export const gebeurtenissoortAntwoord = z.object({
  id: uuid(),
  naam: z.string(),
  status: z.enum(GEBEURTENISSOORT_STATUS),
  versie: versie(),
});
export const gebeurtenissoortAanmaken = z.strictObject({ naam: tekst(GEBEURTENISSOORT_NAAM_MAX) });
export const gebeurtenissoortWijzigen = z.strictObject({
  versie: versie(),
  naam: tekst(GEBEURTENISSOORT_NAAM_MAX).optional(),
  status: z.enum(GEBEURTENISSOORT_STATUS).optional(),
});
