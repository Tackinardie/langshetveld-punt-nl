/** Schema's voor het menu Club: S07, S30, S31, S08, S26 en S27, plus de clubcontext. */
import { z } from "zod";
import {
  BEWAARTERMIJN_SEIZOENEN,
  CLUBROL,
  DEELVELD,
  DRAAIING,
  LEEFTIJDSKLASSE_MAX,
  LEEFTIJDSKLASSE_MIN,
  MINUTEN_PER_PERIODE_MAX,
  MINUTEN_PER_PERIODE_MIN,
  ONDERGROND,
  OPDELING,
  PERIODES,
  SEIZOEN_STATUS,
  SPELVORM,
  SPELVORM_BRON,
  SPELVORMCATEGORIE,
  VELDAFMETING,
  WISSELREGEL,
} from "../keuzelijsten.js";
import { datum, kleur, optioneleTekst, tekst, tijd, tijdstip, uuid, versie } from "./algemeen.js";

// --- Clubcontext (S05, API-08) -------------------------------------------------------------------

export const seizoenKort = z.object({
  id: uuid(),
  naam: z.string(),
  startdatum: datum(),
  einddatum: datum(),
  status: z.enum(SEIZOEN_STATUS),
});
export type SeizoenKort = z.infer<typeof seizoenKort>;

export const clubcontextAntwoord = z.object({
  clubId: uuid(),
  staflidId: uuid(),
  clubrol: z.enum(CLUBROL),
  club: z.object({
    naam: z.string(),
    korteNaam: z.string().nullable(),
    logo: z.string().nullable(),
    kleur1: z.string().nullable(),
    kleur2: z.string().nullable(),
    kleur3: z.string().nullable(),
  }),
  actiefSeizoen: seizoenKort.nullable(),
  /** API-08: de functies in de versie van de club. */
  functies: z.array(z.string()),
  /** Per actie het recht van deze gebruiker: ja, bereik, nee of niet_in_versie (leeg zonder clubrol). */
  rechten: z.record(z.string(), z.enum(["ja", "bereik", "nee", "niet_in_versie"])),
});
export type ClubcontextAntwoord = z.infer<typeof clubcontextAntwoord>;

// --- S07 Clubgegevens ----------------------------------------------------------------------------

export const clubgegevens = z.object({
  id: uuid(),
  naam: z.string(),
  korteNaam: z.string().nullable(),
  plaats: z.string(),
  knvbRelatiecode: z.string().nullable(),
  versie: versie(),
  clubbeheerders: z.array(
    z.object({
      staflidId: uuid(),
      voornaam: z.string(),
      achternaam: z.string(),
      email: z.string(),
      laatstIngelogdOp: tijdstip().nullable(),
    }),
  ),
  abonnement: z.object({ versie: z.string(), status: z.string(), einddatum: datum().nullable() }),
});

export const clubgegevensWijzigen = z
  .object({
    versie: versie(),
    naam: tekst(80).optional(),
    korteNaam: optioneleTekst(20).optional(),
    plaats: tekst(60).optional(),
    knvbRelatiecode: optioneleTekst(20).optional(),
  })
  .strict();

// --- S30 Huisstijl -------------------------------------------------------------------------------

export const huisstijl = z.object({
  logo: z.string().nullable(),
  kleur1: z.string().nullable(),
  kleur2: z.string().nullable(),
  kleur3: z.string().nullable(),
  versie: versie(),
});

/** "Standaardkleuren herstellen" zet de kleuren op leeg. */
export const huisstijlWijzigen = z
  .object({
    versie: versie(),
    kleur1: kleur().nullable().optional(),
    kleur2: kleur().nullable().optional(),
    kleur3: kleur().nullable().optional(),
  })
  .strict();

// --- S31 Instellingen ----------------------------------------------------------------------------

/** 4.2: rollen waarvoor evaluaties zichtbaar kunnen zijn (RBAC-03). */
export const EVALUATIE_ROLLEN = [
  "coach",
  "trainer",
  "assistent",
  "teammanager",
  "technisch_coordinator",
  "clubbeheerder",
] as const;

export const instellingen = z.object({
  bewaartermijnSeizoenen: z.number().int(),
  profielfotosSpelers: z.boolean(),
  tweestapVerplichtStaf: z.boolean(),
  evaluatiesZichtbaarVoor: z.array(z.enum(EVALUATIE_ROLLEN)),
  versie: versie(),
});

export const instellingenWijzigen = z
  .object({
    versie: versie(),
    bewaartermijnSeizoenen: z
      .number()
      .int()
      .refine((n) => (BEWAARTERMIJN_SEIZOENEN as readonly number[]).includes(n), "Kies 1, 2 of 3 seizoenen")
      .optional(),
    profielfotosSpelers: z.boolean().optional(),
    tweestapVerplichtStaf: z.boolean().optional(),
    evaluatiesZichtbaarVoor: z.array(z.enum(EVALUATIE_ROLLEN)).optional(),
  })
  .strict();

/** S31 Gevolgen: wat een kortere bewaartermijn betekent, vóór het opslaan. */
export const bewaartermijnGevolgen = z.object({
  bewaartermijnSeizoenen: z.number().int(),
  /** Vertrokken spelers die door de nieuwe termijn eerder worden geanonimiseerd. */
  eerder: z.number().int(),
  /** Daarvan: binnen 30 dagen (S32: minimaal 30 dagen in de lijst). */
  binnen30Dagen: z.number().int(),
});

// --- S08 Accommodaties en velden -----------------------------------------------------------------

export const veld = z.object({
  id: uuid(),
  accommodatieId: uuid(),
  naam: z.string(),
  ondergrond: z.enum(ONDERGROND),
  afmeting: z.enum(VELDAFMETING),
  verlichting: z.boolean(),
  opdeling: z.enum(OPDELING),
  /** De namen van de deelvelden, bijvoorbeeld 2A en 2B. */
  deelvelden: z.array(z.object({ letter: z.enum(DEELVELD), naam: z.string() })),
  positieX: z.number().nullable(),
  positieY: z.number().nullable(),
  draaiing: z.number().int().nullable(),
  versie: versie(),
});

export const accommodatie = z.object({
  id: uuid(),
  naam: z.string(),
  straat: z.string().nullable(),
  huisnummer: z.string().nullable(),
  postcode: z.string().nullable(),
  plaats: z.string().nullable(),
  plattegrondAchtergrond: z.string().nullable(),
  status: z.enum(["actief", "gearchiveerd"]),
  velden: z.array(veld),
  versie: versie(),
});

const accommodatieVelden = {
  naam: tekst(60),
  straat: optioneleTekst(80).optional(),
  huisnummer: optioneleTekst(10).optional(),
  postcode: optioneleTekst(7).optional(),
  plaats: optioneleTekst(60).optional(),
};
export const accommodatieAanmaken = z.object(accommodatieVelden).strict();
export const accommodatieWijzigen = z
  .object({ versie: versie(), ...accommodatieVelden, naam: tekst(60).optional() })
  .strict();

const draaiing = z
  .number()
  .int()
  .refine((n) => (DRAAIING as readonly number[]).includes(n), "Draai per kwartslag: 0, 90, 180 of 270");
const positie = z.number().min(0).max(1).nullable();

const veldVelden = {
  naam: tekst(30),
  ondergrond: z.enum(ONDERGROND),
  afmeting: z.enum(VELDAFMETING),
  verlichting: z.boolean(),
  opdeling: z.enum(OPDELING).optional(),
};
export const veldAanmaken = z.object(veldVelden).strict();
export const veldWijzigen = z
  .object({
    versie: versie(),
    naam: tekst(30).optional(),
    ondergrond: z.enum(ONDERGROND).optional(),
    afmeting: z.enum(VELDAFMETING).optional(),
    verlichting: z.boolean().optional(),
    opdeling: z.enum(OPDELING).optional(),
  })
  .strict();

/** S08 Plattegrond bewerken: plek en draaiing van de velden in één keer opslaan. Posities van 0 tot 1. */
export const plattegrondOpslaan = z
  .object({
    velden: z
      .array(z.object({ id: uuid(), positieX: positie, positieY: positie, draaiing: draaiing.nullable() }).strict())
      .min(1),
  })
  .strict();

export const bezetting = z.object({
  seizoen: seizoenKort,
  velden: z.array(z.object({ id: uuid(), naam: z.string(), opdeling: z.enum(OPDELING) })),
  blokken: z.array(
    z.object({
      trainingId: uuid(),
      teamId: uuid(),
      teamnaam: z.string(),
      veldId: uuid(),
      /** Leeg: het hele veld. */
      deelveld: z.enum(DEELVELD).nullable(),
      /** 1 = maandag … 7 = zondag. */
      dag: z.number().int(),
      begintijd: tijd(),
      eindtijd: tijd(),
      /** S08: overlappende blokken worden oranje gemarkeerd. */
      conflict: z.boolean(),
    }),
  ),
});

// --- S26 Spelvormen ------------------------------------------------------------------------------

export const spelvormWaarden = z.object({
  spelvorm: z.number().int(),
  periodes: z.number().int(),
  minutenPerPeriode: z.number().int(),
  timeOut: z.boolean(),
  wisselregel: z.enum(WISSELREGEL),
  maxWissels: z.number().int().nullable(),
  veldafmeting: z.enum(VELDAFMETING),
});

export const spelvormRegel = spelvormWaarden.extend({
  id: uuid(),
  categorie: z.enum(SPELVORMCATEGORIE).nullable(),
  veteranencategorieId: uuid().nullable(),
  /** O11, Heren, Heren 35+. */
  naam: z.string(),
  bron: z.enum(SPELVORM_BRON),
  actieveTeams: z.number().int(),
  versie: versie(),
});

export const veteranencategorieAntwoord = z.object({
  id: uuid(),
  naam: z.string(),
  status: z.enum(["actief", "gearchiveerd"]),
  actieveTeams: z.number().int(),
  versie: versie(),
});

export const spelvormen = z.object({
  seizoen: seizoenKort,
  items: z.array(spelvormRegel),
  veteranencategorieen: z.array(veteranencategorieAntwoord),
  knvb: z.object({
    /** De KNVB-standaard waarop de spelvormen van dit seizoen zijn gebaseerd. */
    huidig: z.object({ id: uuid(), seizoen: z.string() }).nullable(),
    /** S26: een nieuwere gepubliceerde standaard, met de verschillen per categorie. */
    nieuwer: z
      .object({
        id: uuid(),
        seizoen: z.string(),
        verschillen: z.array(
          z.object({ categorie: z.enum(SPELVORMCATEGORIE), huidig: spelvormWaarden.nullable(), nieuw: spelvormWaarden }),
        ),
      })
      .nullable(),
  }),
});

export const spelvormKeuze = z
  .number()
  .int()
  .refine((n) => (SPELVORM as readonly number[]).includes(n), "Kies 4, 6, 8, 9 of 11 spelers");
export const periodesKeuze = z
  .number()
  .int()
  .refine((n) => (PERIODES as readonly number[]).includes(n), "Kies 1, 2 of 4 periodes");

/** Invoer van spelvormwaarden, ook gebruikt bij teams (S13). */
export const spelvormInvoer = {
  spelvorm: spelvormKeuze.optional(),
  periodes: periodesKeuze.optional(),
  minutenPerPeriode: z.number().int().min(MINUTEN_PER_PERIODE_MIN).max(MINUTEN_PER_PERIODE_MAX).optional(),
  timeOut: z.boolean().optional(),
  wisselregel: z.enum(WISSELREGEL).optional(),
  maxWissels: z.number().int().min(1).max(20).nullable().optional(),
  veldafmeting: z.enum(VELDAFMETING).optional(),
};

export const spelvormWijzigen = z
  .object({
    versie: versie(),
    ...spelvormInvoer,
    /** S26: "Ook toepassen op de bestaande teams in deze categorie?" Teams met Afwijkend nooit. */
    ookBestaandeTeams: z.boolean().default(false),
  })
  .strict();

export const spelvormWijzigenAntwoord = z.object({ regel: spelvormRegel, aangepasteTeams: z.number().int() });

/** S26: herstel naar de KNVB-standaard, per regel of voor alles (zonder ids). */
export const spelvormenHerstellen = z
  .object({ ids: z.array(uuid()).min(1).optional(), ookBestaandeTeams: z.boolean().default(false) })
  .strict();

/** S26: een nieuwere KNVB-standaard overnemen, voor de gekozen categorieën. */
export const knvbOvernemen = z
  .object({
    standaardId: uuid(),
    categorieen: z.array(z.enum(SPELVORMCATEGORIE)).min(1),
    ookBestaandeTeams: z.boolean().default(false),
  })
  .strict();

export const spelvormenBijwerkenAntwoord = z.object({ bijgewerkt: z.number().int(), aangepasteTeams: z.number().int() });

export const veteranencategorieAanmaken = z
  .object({
    naam: tekst(20),
    /** De lichtingen waar de nieuwe categorie bij komt; leeg = in geen lichting. */
    lichtingIds: z.array(uuid()).max(50).default([]),
  })
  .strict();
export const veteranencategorieWijzigen = z.object({ versie: versie(), naam: tekst(20) }).strict();

// --- S27 Lichtingen ------------------------------------------------------------------------------

/** 4.11: een categorie in een lichting: JO of MO met leeftijdsklasse, heren, vrouwen, G of een veteranencategorie. */
export const lichtingCategorie = z.union([
  z
    .object({
      categorie: z.enum(["JO", "MO"]),
      leeftijdsklasse: z.number().int().min(LEEFTIJDSKLASSE_MIN).max(LEEFTIJDSKLASSE_MAX),
    })
    .strict(),
  z.object({ categorie: z.enum(["heren", "vrouwen", "G"]) }).strict(),
  z.object({ categorie: z.literal("veteranen"), veteranencategorieId: uuid() }).strict(),
]);
export type LichtingCategorie = z.infer<typeof lichtingCategorie>;

export const lichtingAntwoord = z.object({
  id: uuid(),
  naam: z.string(),
  status: z.enum(["actief", "gearchiveerd"]),
  categorieen: z.array(
    z.object({
      categorie: z.string(),
      leeftijdsklasse: z.number().int().nullable(),
      veteranencategorieId: uuid().nullable(),
      naam: z.string(),
    }),
  ),
  /** Aantal teams en vaste spelers in het gekozen seizoen; voor een technisch coördinator alleen binnen zijn bereik. */
  teams: z.number().int(),
  spelers: z.number().int(),
  technischCoordinatoren: z.array(z.object({ staflidId: uuid(), voornaam: z.string().nullable(), achternaam: z.string().nullable() })),
  versie: versie(),
});

export const lichtingen = z.object({ seizoen: seizoenKort, items: z.array(lichtingAntwoord) });

export const lichtingAanmaken = z
  .object({ naam: tekst(30), categorieen: z.array(lichtingCategorie).min(1, "Kies minimaal één categorie") })
  .strict();
export const lichtingWijzigen = z
  .object({
    versie: versie(),
    naam: tekst(30).optional(),
    categorieen: z.array(lichtingCategorie).min(1, "Kies minimaal één categorie").optional(),
  })
  .strict();
