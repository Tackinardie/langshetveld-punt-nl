/**
 * Schema's voor Spelers: het overzicht (S14), het spelerdetail (S15), Speler toevoegen of bewerken (S16)
 * en Meerdere spelers toevoegen (S24). Importeren (S17) en foto's komen met de bestandsmodule.
 */
import { z } from "zod";
import {
  EINDE_REDEN,
  GEBOORTEJAAR_MIN,
  GESLACHT,
  LIDMAATSCHAP_TYPE,
  LOGBOEK_ACTIE,
  LOGBOEK_OBJECT,
  MAX_CONTACTEN,
  ONBESCHIKBAARHEID,
  POSITIE,
  RUGNUMMER_MAX,
  RUGNUMMER_MIN,
  SPELER_STATUS,
  VOORKEURSVOET,
} from "../keuzelijsten.js";
import { datum, optioneleTekst, tekst, tijdstip, uuid, versie } from "./algemeen.js";
import { seizoenKort } from "./club.js";

/** S14: signalen in de rij (oranje stip). */
export const SPELERSIGNAAL = ["geen_team", "past_niet", "mogelijk_dubbel"] as const;
export type Spelersignaal = (typeof SPELERSIGNAAL)[number];

/** S14: tabbladen. Zonder team: actief en zonder vaste selectie in het gekozen seizoen. */
export const SPELERS_TABBLAD = ["actief", "zonder_team", "vertrokken"] as const;

export const MAX_RIJEN_PER_KEER = 50;

/** 4.6: geboortejaar tussen 1940 en het huidige jaar. */
export const geboortejaar = () =>
  z
    .number()
    .int()
    .min(GEBOORTEJAAR_MIN)
    .refine((j) => j <= new Date().getFullYear(), "Het geboortejaar ligt in de toekomst");

const rugnummer = () => z.number().int().min(RUGNUMMER_MIN).max(RUGNUMMER_MAX);

// --- S14 Spelersoverzicht ------------------------------------------------------------------------

export const spelerTeam = z.object({
  teamId: uuid(),
  naam: z.string(),
  type: z.enum(LIDMAATSCHAP_TYPE),
  rugnummer: z.number().int().nullable(),
});

export const onbeschikbaarheid = z.object({
  id: uuid(),
  soort: z.enum(ONBESCHIKBAARHEID),
  van: datum(),
  tot: datum().nullable(),
});

export const spelerRij = z.object({
  id: uuid(),
  voornaam: z.string().nullable(),
  tussenvoegsel: z.string().nullable(),
  achternaam: z.string().nullable(),
  geboortejaar: z.number().int(),
  geslacht: z.enum(GESLACHT).nullable(),
  /** O11, of Senioren vanaf leeftijdsklasse 20 (in het gekozen seizoen). */
  leeftijdscategorie: z.string(),
  knvbRelatienummer: z.string().nullable(),
  voorkeursvoet: z.enum(VOORKEURSVOET).nullable(),
  voorkeursposities: z.array(z.enum(POSITIE)),
  status: z.enum(SPELER_STATUS),
  vertrekdatum: datum().nullable(),
  /** Lopende teams in het gekozen seizoen, vast eerst. */
  teams: z.array(spelerTeam),
  /** Onbeschikbaarheid die vandaag geldt; leeg is beschikbaar. */
  onbeschikbaar: onbeschikbaarheid.nullable(),
  signalen: z.array(z.enum(SPELERSIGNAAL)),
  versie: versie(),
});

export const spelersQuery = z.object({
  seizoen: uuid().optional(),
  tabblad: z.enum(SPELERS_TABBLAD).default("actief"),
});

export const spelersAntwoord = z.object({
  seizoen: seizoenKort,
  /** Alle spelers van het tabblad binnen het bereik; zoeken, filteren en sorteren doet de front-end. */
  items: z.array(spelerRij),
  tellers: z.object({ actief: z.number().int(), zonderTeam: z.number().int(), vertrokken: z.number().int() }),
});

// --- S15 Spelerdetail ----------------------------------------------------------------------------

export const contact = z.object({
  naam: tekst(80),
  relatie: optioneleTekst(30).default(null),
  email: z.email("Vul een geldig e-mailadres in").max(254).nullable().default(null),
  telefoon: optioneleTekst(20).default(null),
});

export const spelerDetail = spelerRij.extend({
  /** D5: Contactpersonen bij een minderjarige speler, Noodcontacten vanaf 18 jaar. */
  contacten: z.object({
    label: z.enum(["contactpersonen", "noodcontacten"]),
    items: z.array(contact.extend({ id: uuid(), relatie: z.string().nullable(), email: z.string().nullable(), telefoon: z.string().nullable() })),
  }),
  /** Alleen als de club profielfoto's van spelers toestaat. */
  toestemming: z
    .object({ foto: z.boolean().nullable(), datum: datum().nullable(), door: z.string().nullable() })
    .nullable(),
  /** Tijdelijke link (B6e); alleen als de club foto's toestaat en de toestemming is vastgelegd. */
  profielfoto: z.string().nullable(),
  /** Teamhistorie, nieuwste seizoen bovenaan. */
  teamhistorie: z.array(
    spelerTeam.extend({
      seizoen: z.object({ id: uuid(), naam: z.string() }),
      begonnenOp: datum(),
      beeindigdOp: datum().nullable(),
      eindeReden: z.enum(EINDE_REDEN).nullable(),
    }),
  ),
  /** Lopende en komende perioden van onbeschikbaarheid. */
  beschikbaarheid: z.array(onbeschikbaarheid),
  /** De laatste 5 wijzigingen uit het logboek; alleen voor de clubbeheerder. */
  historie: z
    .array(
      z.object({
        tijd: tijdstip(),
        wie: z.string(),
        actie: z.enum(LOGBOEK_ACTIE),
        objecttype: z.enum(LOGBOEK_OBJECT),
        wijzigingen: z.array(z.object({ veld: z.string(), oud: z.unknown(), nieuw: z.unknown() })).nullable(),
      }),
    )
    .nullable(),
  /** Bij een vertrokken speler: de datum waarop hij wordt geanonimiseerd. */
  bewaartermijnTot: datum().nullable(),
});
export type SpelerDetail = z.infer<typeof spelerDetail>;

// --- S16 Speler toevoegen of bewerken ------------------------------------------------------------

const kenmerken = {
  geslacht: z.enum(GESLACHT).nullable(),
  knvbRelatienummer: optioneleTekst(20),
  voorkeursvoet: z.enum(VOORKEURSVOET).nullable(),
  voorkeursposities: z.array(z.enum(POSITIE)).max(POSITIE.length),
  contacten: z.array(contact).max(MAX_CONTACTEN),
  /** Alleen als de club profielfoto's van spelers toestaat. */
  fotoToestemming: z.boolean().nullable(),
};

export const teamkeuze = z.strictObject({
  teamId: uuid(),
  type: z.enum(LIDMAATSCHAP_TYPE).default("vast"),
  rugnummer: rugnummer().nullable().default(null),
});

export const spelerAanmaken = z.strictObject({
  voornaam: tekst(40),
  tussenvoegsel: optioneleTekst(15).default(null),
  achternaam: tekst(60),
  geboortejaar: geboortejaar(),
  geslacht: kenmerken.geslacht.default(null),
  knvbRelatienummer: kenmerken.knvbRelatienummer.default(null),
  voorkeursvoet: kenmerken.voorkeursvoet.default(null),
  voorkeursposities: kenmerken.voorkeursposities.default([]),
  contacten: kenmerken.contacten.default([]),
  fotoToestemming: kenmerken.fotoToestemming.default(null),
  /** Tabblad 02: een team in het seizoen van dat team. */
  team: teamkeuze.nullable().default(null),
  /** "Toch toevoegen" na de melding over een mogelijk dubbele speler. */
  dubbelBevestigd: z.boolean().default(false),
});

export const spelerWijzigen = z.strictObject({
  versie: versie(),
  voornaam: tekst(40).optional(),
  tussenvoegsel: optioneleTekst(15).optional(),
  achternaam: tekst(60).optional(),
  geboortejaar: geboortejaar().optional(),
  geslacht: kenmerken.geslacht.optional(),
  knvbRelatienummer: kenmerken.knvbRelatienummer.optional(),
  voorkeursvoet: kenmerken.voorkeursvoet.optional(),
  voorkeursposities: kenmerken.voorkeursposities.optional(),
  /** Vervangt alle contacten. */
  contacten: kenmerken.contacten.optional(),
  fotoToestemming: kenmerken.fotoToestemming.optional(),
});

export const dubbeleSpeler = z.object({ id: uuid(), naam: z.string(), geboortejaar: z.number().int(), status: z.enum(SPELER_STATUS) });

const naamEnJaar = z.object({
  voornaam: z.string().trim().min(1).max(40),
  achternaam: z.string().trim().min(1).max(60),
  geboortejaar: z.number().int(),
});

/** S16 en S24: controle op dubbele spelers, per rij. */
export const dubbelControle = z.strictObject({ rijen: z.array(naamEnJaar).min(1).max(MAX_RIJEN_PER_KEER) });
export const dubbelControleAntwoord = z.object({
  rijen: z.array(z.object({ index: z.number().int(), spelers: z.array(dubbeleSpeler) })),
});

// --- S24 Meerdere spelers toevoegen --------------------------------------------------------------

/** Eén rij van de invoertabel; de server controleert per rij, zodat goede rijen worden opgeslagen. */
export const invoerrij = z.strictObject({
  voornaam: tekst(40),
  tussenvoegsel: optioneleTekst(15).default(null),
  achternaam: tekst(60),
  geboortejaar: geboortejaar(),
  geslacht: z.enum(GESLACHT).nullable().default(null),
  knvbRelatienummer: optioneleTekst(20).default(null),
  /** Overschrijft het team bovenaan. */
  teamId: uuid().nullable().default(null),
});

export const meerdereSpelers = z.strictObject({
  /** Optioneel één team voor alle rijen, als vaste selectie. */
  teamId: uuid().nullable().default(null),
  /** Ruw, per rij gecontroleerd met invoerrij. */
  rijen: z.array(z.record(z.string(), z.unknown())).min(1).max(MAX_RIJEN_PER_KEER),
});

export const meerdereSpelersAntwoord = z.object({
  opgeslagen: z.array(z.object({ index: z.number().int(), spelerId: uuid() })),
  /** Rijen met fouten blijven staan; per rij de veldfouten. */
  fouten: z.array(
    z.object({ index: z.number().int(), velden: z.array(z.object({ veld: z.string(), code: z.string(), melding: z.string() })) }),
  ),
});

// --- S15 Acties ----------------------------------------------------------------------------------

export const BESCHIKBAARHEID_KEUZE = ["beschikbaar", ...ONBESCHIKBAARHEID] as const;

const periode = {
  soort: z.enum(BESCHIKBAARHEID_KEUZE),
  van: datum(),
  /** Leeg: tot nader order. Na de einddatum is de speler vanzelf weer beschikbaar. */
  tot: datum().nullable().default(null),
};
const totNaVan = (p: { van: string; tot: string | null }) => p.tot === null || p.tot >= p.van;

export const beschikbaarheidWijzigen = z
  .strictObject(periode)
  .refine(totNaVan, { message: "De einddatum ligt vóór de begindatum", path: ["tot"] });

export const beschikbaarheidVoorMeer = z
  .strictObject({ spelerIds: z.array(uuid()).min(1).max(500), ...periode })
  .refine(totNaVan, { message: "De einddatum ligt vóór de begindatum", path: ["tot"] });

export const vertrekken = z.strictObject({ versie: versie(), vertrekdatum: datum() });
export const vertrekkenVoorMeer = z.strictObject({ spelerIds: z.array(uuid()).min(1).max(500), vertrekdatum: datum() });
export const vertrekGevolgen = z.object({
  /** Teamlidmaatschappen in het actieve seizoen (en een seizoen in voorbereiding) die vervallen. */
  teams: z.array(z.object({ teamId: uuid(), naam: z.string(), type: z.enum(LIDMAATSCHAP_TYPE) })),
  bewaartermijnTot: datum(),
});

export const terugzetten = z.strictObject({ versie: versie() });

export const spelerExport = z.strictObject({ spelerIds: z.array(uuid()).min(1).max(2000), seizoen: uuid().optional() });

export const aantalAntwoord = z.object({ aantal: z.number().int() });
