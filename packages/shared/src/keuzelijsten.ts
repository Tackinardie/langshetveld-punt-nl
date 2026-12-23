/**
 * Keuzelijsten uit het gegevenswoordenboek (fase 1, hoofdstuk 4).
 *
 * Dezelfde lijsten staan als CHECK in de database (besluit D10h); de database
 * leest ze uit dit bestand, zodat er één bron is voor API, front-end en database.
 */

export const CLUB_STATUS = ["actief", "gearchiveerd"] as const;
export type ClubStatus = (typeof CLUB_STATUS)[number];

/** 4.2: bewaartermijn na vertrek van een speler, in seizoenen. */
export const BEWAARTERMIJN_SEIZOENEN = [1, 2, 3] as const;
export const BEWAARTERMIJN_STANDAARD = 2;

export const SEIZOEN_STATUS = ["in_voorbereiding", "actief", "afgesloten"] as const;
export type SeizoenStatus = (typeof SEIZOEN_STATUS)[number];

/** 4.5: categorie van een team. Veteranen zijn eigen categorieën van de club. */
export const TEAMCATEGORIE = ["JO", "MO", "heren", "vrouwen", "G", "veteranen"] as const;
export type Teamcategorie = (typeof TEAMCATEGORIE)[number];

export const LEEFTIJDSKLASSE_MIN = 7;
export const LEEFTIJDSKLASSE_MAX = 19;
export const VOLGNUMMER_MAX = 20;

/**
 * 4.10: categorie van een spelvorm. O7 t/m O19 gelden voor JO en MO samen;
 * eigen veteranencategorieën staan apart (verwijzing naar de veteranencategorie).
 */
export const SPELVORMCATEGORIE = [
  "O7", "O8", "O9", "O10", "O11", "O12", "O13", "O14", "O15", "O16", "O17", "O18", "O19",
  "heren", "vrouwen", "G",
] as const;
export type Spelvormcategorie = (typeof SPELVORMCATEGORIE)[number];

/** 4.10: spelvorm als aantal spelers op het veld, inclusief keeper (4-tegen-4 t/m 11-tegen-11). */
export const SPELVORM = [4, 6, 8, 9, 11] as const;
export type Spelvorm = (typeof SPELVORM)[number];

export const PERIODES = [1, 2, 4] as const;
export const MINUTEN_PER_PERIODE_MIN = 5;
export const MINUTEN_PER_PERIODE_MAX = 45;

export const WISSELREGEL = ["doorlopend", "maximaal"] as const;
export type Wisselregel = (typeof WISSELREGEL)[number];

export const VELDAFMETING = ["kwart", "half", "heel"] as const;
export type Veldafmeting = (typeof VELDAFMETING)[number];

export const SPELVORM_BRON = ["knvb", "aangepast"] as const;
export type SpelvormBron = (typeof SPELVORM_BRON)[number];

export const KNVB_STANDAARD_STATUS = ["concept", "gepubliceerd"] as const;

export const TEAM_STATUS = ["actief", "gearchiveerd"] as const;
export const LICHTING_STATUS = ["actief", "gearchiveerd"] as const;
export const VETERANENCATEGORIE_STATUS = ["actief", "gearchiveerd"] as const;
export const ACCOMMODATIE_STATUS = ["actief", "gearchiveerd"] as const;

/** 4.3 */
export const ONDERGROND = ["kunstgras", "natuurgras"] as const;
export const OPDELING = ["niet", "helften", "kwarten"] as const;
/** Deelvelden krijgen automatisch een letter: 2A, 2B (helften) of 2A t/m 2D (kwarten). */
export const DEELVELD = ["A", "B", "C", "D"] as const;
export const DRAAIING = [0, 90, 180, 270] as const;
export const MAX_VASTE_TRAININGEN = 5;

/** 4.6 */
export const GESLACHT = ["jongen_man", "meisje_vrouw", "anders"] as const;
export type Geslacht = (typeof GESLACHT)[number];
export const VOORKEURSVOET = ["links", "rechts", "beide"] as const;
export const POSITIE = ["keeper", "verdediger", "middenvelder", "aanvaller"] as const;
export const SPELER_STATUS = ["actief", "vertrokken", "geanonimiseerd"] as const;
export type SpelerStatus = (typeof SPELER_STATUS)[number];
export const GEBOORTEJAAR_MIN = 1940;
export const RUGNUMMER_MIN = 1;
export const RUGNUMMER_MAX = 99;
/** Besluit D5: maximaal 2 contactpersonen of noodcontacten per speler. */
export const MAX_CONTACTEN = 2;

/** Besluit D4: beschikbaar is geen periode maar het ontbreken ervan. */
export const ONBESCHIKBAARHEID = ["geblesseerd", "geschorst", "afwezig"] as const;
export type Onbeschikbaarheid = (typeof ONBESCHIKBAARHEID)[number];

/** 4.7 */
export const LIDMAATSCHAP_TYPE = ["vast", "invaller"] as const;
/** Besluit D3: reden waarom een teamlidmaatschap of stafrol is beëindigd. */
export const EINDE_REDEN = [
  "uit_team_gehaald",
  "verplaatst",
  "team_gearchiveerd",
  "vertrokken",
  "ingetrokken",
] as const;
export type EindeReden = (typeof EINDE_REDEN)[number];

/** 4.8 */
export const ACCOUNT_STATUS = ["niet_geactiveerd", "actief"] as const;
export const CLUBROL = ["geen", "clubbeheerder", "technisch_coordinator"] as const;
export type Clubrol = (typeof CLUBROL)[number];
export const TEAMROL = ["coach", "trainer", "assistent", "teammanager"] as const;
export type Teamrol = (typeof TEAMROL)[number];
/** Een staflid is voormalig na anonimiseren: de koppeling met het account is weg (D1). */
export const STAFLID_STATUS = ["actief", "voormalig"] as const;

/** 4.9, met besluit D2 (status gepland). */
export const UITNODIGING_STATUS = ["gepland", "verstuurd", "geaccepteerd", "verlopen", "ingetrokken"] as const;
export type UitnodigingStatus = (typeof UITNODIGING_STATUS)[number];
/** Activatie: nieuw account (E01). Melding: bestaand account krijgt een nieuwe rol (E02). */
export const UITNODIGING_SOORT = ["activatie", "melding"] as const;
export const UITNODIGING_GELDIG_DAGEN = 14;
export const PERSOONLIJKE_BOODSCHAP_MAX = 500;

/** S19 Blok Kwalificaties: trainersdiploma's (meerkeuze), daarnaast vrije tekst. */
export const DIPLOMA = ["pupillentrainer", "juniorentrainer", "uefa_c", "uefa_b", "uefa_a", "uefa_pro", "keeperstrainer"] as const;
export type Diploma = (typeof DIPLOMA)[number];
export const DIPLOMA_TOELICHTING_MAX = 200;

/** 4.12 */
export const VERSIE = ["aftrap", "selectie", "topklasse"] as const;
export type Versie = (typeof VERSIE)[number];
export const ABONNEMENT_STATUS = ["pilot", "proef", "actief", "opgezegd", "verlopen"] as const;
export const UITZONDERING_STAND = ["aan", "uit"] as const;

/** S23 */
export const PRIVACYVERZOEK_SOORT = ["inzage", "export", "correctie", "anonimiseren", "verwijderen"] as const;
export const PRIVACYVERZOEK_INGEDIEND_DOOR = ["persoon", "ouder_verzorger", "anders"] as const;
export const PRIVACYVERZOEK_STATUS = ["open", "afgehandeld"] as const;
export const PERSOONSOORT = ["speler", "staflid"] as const;

/**
 * S17. concept: bestand geüpload, de wizard loopt nog (stap 01–04); bezig: na "importeren" tot het klaar is
 * (één tegelijk per club); afgerond of mislukt; ongedaan_gemaakt binnen 24 uur.
 */
export const IMPORT_STATUS = ["concept", "bezig", "afgerond", "mislukt", "ongedaan_gemaakt"] as const;
export const IMPORT_REGEL_SOORT = ["nieuw", "bijgewerkt"] as const;
export const IMPORT_MAX_REGELS = 2000;
/** Grootste importbestand: ruim genoeg voor 2.000 regels met alle kolommen van een ledenadministratie. */
export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

/** S22, met besluit D7 (kanaal support) en B12 (kanaal platformbeheer). */
export const LOGBOEK_KANAAL = ["beheermodule", "coach_app", "import", "systeem", "support", "platformbeheer", "ai_koppeling"] as const;
export type LogboekKanaal = (typeof LOGBOEK_KANAAL)[number];
export const LOGBOEK_ACTIE = [
  "aangemaakt",
  "gewijzigd",
  "gearchiveerd",
  "hersteld",
  "verwijderd",
  "ingezien",
  "geimporteerd",
  "import_ongedaan_gemaakt",
  "geexporteerd",
  "rol_toegekend",
  "rol_ingetrokken",
  "ingelogd",
  "inloggen_mislukt",
  "privacyverzoek",
  "geanonimiseerd",
  "persoonsgegevens_gewist",
  /** Besluit A7: een e-mail kon na 24 uur nog niet worden verstuurd. */
  "mail_niet_bezorgd",
] as const;
export type LogboekActie = (typeof LOGBOEK_ACTIE)[number];
export const LOGBOEK_OBJECT = [
  "club",
  "clubinstellingen",
  "abonnement",
  "seizoen",
  "spelvorm",
  "veteranencategorie",
  "lichting",
  "accommodatie",
  "veld",
  "team",
  "vaste_training",
  "speler",
  "teamlidmaatschap",
  "beschikbaarheid",
  "contactpersoon",
  "staflid",
  "stafrol",
  "uitnodiging",
  "import",
  "privacyverzoek",
  "wedstrijd",
  "wedstrijdselectie",
  "gebeurtenis",
  "gebeurtenissoort",
  "training",
  "trainingsonderdeel",
  "oefening",
  "aanwezigheid",
  "ai_koppeling",
] as const;
export type LogboekObject = (typeof LOGBOEK_OBJECT)[number];
/** S22: het logboek wordt 2 jaar bewaard. */
export const LOGBOEK_BEWAREN_JAREN = 2;

/** Account-tokens (wachtwoord herstellen E03, e-mailadres bevestigen E04). */
export const ACCOUNT_TOKEN_SOORT = ["wachtwoord_herstel", "email_bevestigen"] as const;

/**
 * Besluit A2: een sessie is eerst in de fase tweestap (wachtwoord goed, code nog nodig) en daarna actief.
 * Een sessie in de fase tweestap geeft alleen toegang tot het invoeren van de code.
 */
export const SESSIE_FASE = ["tweestap", "actief"] as const;
export type SessieFase = (typeof SESSIE_FASE)[number];

/**
 * S01 en besluit A4: soorten inlogpogingen. Alle mislukte pogingen tellen mee voor de blokkade;
 * een geslaagde poging (ook een nieuw wachtwoord via de herstellink) zet de teller terug.
 */
export const INLOGPOGING_SOORT = ["wachtwoord", "tweestap", "herstelcode", "wachtwoord_herstel"] as const;
export type InlogpogingSoort = (typeof INLOGPOGING_SOORT)[number];

/** E01–E05 (fase 1, 7.4). */
export const MAIL_SOORT = ["E01", "E02", "E03", "E04", "E05"] as const;
export type MailSoort = (typeof MAIL_SOORT)[number];

/** BE-EVT-01: wedstrijden (stap 4, `docs/requirements/07-wedstrijden-en-trainingen.md`). */
export const WEDSTRIJD_SOORT = ["competitie", "beker", "oefen"] as const;
export type WedstrijdSoort = (typeof WEDSTRIJD_SOORT)[number];
export const THUIS_UIT = ["thuis", "uit"] as const;
export type ThuisUit = (typeof THUIS_UIT)[number];
/** Bezig en gespeeld zet de synchronisatie van gebeurtenissen; afgelast zet de coach of teammanager. */
export const WEDSTRIJD_STATUS = ["gepland", "bezig", "gespeeld", "afgelast"] as const;
export type WedstrijdStatus = (typeof WEDSTRIJD_STATUS)[number];
export const TEGENSTANDER_MAX = 80;
export const LOCATIE_MAX = 120;
export const FORMATIE_MAX = 20;

/**
 * BE-EVT-03, TEL-LIVE-01 t/m 09: de vaste soorten gebeurtenis. "eigen" is een soort van de club
 * (BE-EVT-06). Een doelpunt tegen met een speler is een eigen doelpunt van die speler.
 * Ingetrokken en niet_samenvoegen zijn technisch: ze verwijzen naar een eerdere gebeurtenis
 * (ongedaan maken, corrigeren, en W5: samenvoegen terugdraaien).
 */
export const GEBEURTENIS_SOORT = [
  "periode_begonnen",
  "periode_beeindigd",
  "doelpunt_voor",
  "doelpunt_tegen",
  "wissel",
  "gele_kaart",
  "rode_kaart",
  "tijdstraf",
  "blessure",
  "schot",
  "kans",
  "corner",
  "balverovering",
  "notitie",
  "eigen",
  "ingetrokken",
  "niet_samenvoegen",
] as const;
export type GebeurtenisSoort = (typeof GEBEURTENIS_SOORT)[number];
/** Soorten die naar een eerdere gebeurtenis verwijzen. */
export const GEBEURTENIS_VERWIJZEND = ["ingetrokken", "niet_samenvoegen"] as const;
/** Soorten met een verplichte speler. Bij een wissel is de speler eruit en de tweede speler erin. */
export const GEBEURTENIS_MET_SPELER = ["wissel", "gele_kaart", "rode_kaart", "tijdstraf", "blessure"] as const;
/** W3: bij een blessure nooit een toelichting (geen gezondheidsgegevens). */
export const GEBEURTENIS_ZONDER_TOELICHTING = ["blessure"] as const;
export const GEBEURTENIS_TOELICHTING_MAX = 200;
/** Ten hoogste zoveel gebeurtenissen in één synchronisatie. */
export const SYNC_MAX_GEBEURTENISSEN = 500;
export const GEBEURTENISSOORT_STATUS = ["actief", "gearchiveerd"] as const;
export const GEBEURTENISSOORT_NAAM_MAX = 40;

/** BE-EVT-02, TAB-TRN-01, W6: trainingen. Een gehouden training is een training in het verleden die niet is afgelast. */
export const TRAINING_STATUS = ["gepland", "afgelast"] as const;
export type TrainingStatus = (typeof TRAINING_STATUS)[number];
export const THEMA_MAX = 80;
export const ONDERDEEL_TITEL_MAX = 80;
export const BESCHRIJVING_MAX = 2000;
export const ONDERDEEL_DUUR_MAX = 180;
export const MAX_ONDERDELEN = 20;
export const OEFENING_NAAM_MAX = 80;
export const OEFENING_STATUS = ["actief", "gearchiveerd"] as const;

/** TAB-TRN-02: aanwezigheid bij een training of wedstrijd. W3: bij geblesseerd nooit een reden. */
export const AANWEZIGHEID = ["aanwezig", "afgemeld", "afwezig_zonder_bericht", "geblesseerd"] as const;
export type Aanwezigheid = (typeof AANWEZIGHEID)[number];
export const AANWEZIGHEID_REDEN_MAX = 120;
