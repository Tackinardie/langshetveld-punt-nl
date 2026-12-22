/**
 * Platformgegevens: horen niet bij één club. Club, abonnement, functiecatalogus (D8),
 * KNVB-standaarden (P03) en accounts (D1).
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  inet,
  integer,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  index,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  ABONNEMENT_STATUS,
  ACCOUNT_STATUS,
  ACCOUNT_TOKEN_SOORT,
  BEWAARTERMIJN_SEIZOENEN,
  BEWAARTERMIJN_STANDAARD,
  CLUB_STATUS,
  INLOGPOGING_SOORT,
  KNVB_STANDAARD_STATUS,
  MAIL_SOORT,
  SESSIE_FASE,
  SPELVORMCATEGORIE,
  UITZONDERING_STAND,
  VERSIE,
} from "@langshetveld/shared";
import { deelVan, id, inLijst, spelvormChecks, spelvormKolommen, technisch } from "./hulp.js";

/** Rollen waarvoor de club evaluaties zichtbaar kan maken (4.2, RBAC-03). */
const EVALUATIE_ROLLEN = ["coach", "trainer", "assistent", "teammanager", "technisch_coordinator", "clubbeheerder"];

/** 4.1 Club en 4.2 Clubinstellingen (de spelvormen staan apart, per seizoen). */
export const club = pgTable(
  "club",
  {
    id: id(),
    naam: varchar("naam", { length: 80 }).notNull(),
    korteNaam: varchar("korte_naam", { length: 20 }),
    plaats: varchar("plaats", { length: 60 }).notNull(),
    /** Verwijzing naar het bestand in Object Storage (D10m). */
    logo: text("logo"),
    kleur1: varchar("kleur_1", { length: 7 }),
    kleur2: varchar("kleur_2", { length: 7 }),
    kleur3: varchar("kleur_3", { length: 7 }),
    knvbRelatiecode: varchar("knvb_relatiecode", { length: 20 }),
    status: text("status").notNull().default("actief"),
    bewaartermijnSeizoenen: smallint("bewaartermijn_seizoenen").notNull().default(BEWAARTERMIJN_STANDAARD),
    evaluatiesZichtbaarVoor: text("evaluaties_zichtbaar_voor")
      .array()
      .notNull()
      .default(sql`array['coach', 'technisch_coordinator']::text[]`),
    profielfotosSpelers: boolean("profielfotos_spelers").notNull().default(false),
    /** S31: sinds wanneer profielfoto's van spelers uit staan; de nachtelijke taak verwijdert ze na 30 dagen. */
    profielfotosUitSinds: timestamp("profielfotos_uit_sinds", { withTimezone: true }),
    tweestapVerplichtStaf: boolean("tweestap_verplicht_staf").notNull().default(false),
    /** Flow 6.1: de welkomstchecklist is verborgen door de clubbeheerder. */
    welkomstchecklistVerborgen: boolean("welkomstchecklist_verborgen").notNull().default(false),
    ...technisch(),
  },
  (t) => [
    uniqueIndex("club_naam_uniek").on(sql`lower(${t.naam})`),
    check("club_status", inLijst(t.status, CLUB_STATUS)),
    check("club_kleur_1", sql`${t.kleur1} ~ '^#[0-9A-Fa-f]{6}$'`),
    check("club_kleur_2", sql`${t.kleur2} ~ '^#[0-9A-Fa-f]{6}$'`),
    check("club_kleur_3", sql`${t.kleur3} ~ '^#[0-9A-Fa-f]{6}$'`),
    check("club_bewaartermijn", inLijst(t.bewaartermijnSeizoenen, BEWAARTERMIJN_SEIZOENEN)),
    check("club_evaluaties_zichtbaar_voor", deelVan(t.evaluatiesZichtbaarVoor, EVALUATIE_ROLLEN)),
  ],
);

/** D8: functiecatalogus. Gevuld en gewijzigd via migraties, zonder scherm. */
export const functie = pgTable("functie", {
  code: varchar("code", { length: 60 }).primaryKey(),
  naam: varchar("naam", { length: 120 }).notNull(),
  volgorde: smallint("volgorde").notNull(),
  aftrap: boolean("aftrap").notNull(),
  selectie: boolean("selectie").notNull(),
  topklasse: boolean("topklasse").notNull(),
  ...technisch(),
});

/** 4.12 Abonnement: één per club. */
export const abonnement = pgTable(
  "abonnement",
  {
    clubId: uuid("club_id")
      .primaryKey()
      .references(() => club.id),
    versie: text("versie").notNull().default("topklasse"),
    status: text("status").notNull().default("pilot"),
    ingangsdatum: date("ingangsdatum").notNull().default(sql`current_date`),
    einddatum: date("einddatum"),
    /** Alleen zichtbaar voor platformbeheer: de api-rol heeft geen leesrecht op deze kolom. */
    notitie: varchar("notitie", { length: 500 }),
    ...technisch(),
  },
  (t) => [
    check("abonnement_versie", inLijst(t.versie, VERSIE)),
    check("abonnement_status", inLijst(t.status, ABONNEMENT_STATUS)),
    check(
      "abonnement_einddatum_verplicht",
      sql`${t.status} not in ('proef', 'opgezegd') or ${t.einddatum} is not null`,
    ),
    check("abonnement_einddatum_na_ingang", sql`${t.einddatum} is null or ${t.einddatum} >= ${t.ingangsdatum}`),
  ],
);

/** 4.12 Uitzonderingen per club. Geen regel betekent: volgens versie. */
export const abonnementUitzondering = pgTable(
  "abonnement_uitzondering",
  {
    clubId: uuid("club_id")
      .notNull()
      .references(() => club.id),
    functieCode: varchar("functie_code", { length: 60 })
      .notNull()
      .references(() => functie.code),
    stand: text("stand").notNull(),
    reden: varchar("reden", { length: 500 }).notNull(),
    ...technisch(),
  },
  (t) => [
    primaryKey({ name: "abonnement_uitzondering_pk", columns: [t.clubId, t.functieCode] }),
    check("abonnement_uitzondering_stand", inLijst(t.stand, UITZONDERING_STAND)),
  ],
);

/** P03: KNVB-standaard per seizoen, door de platformbeheerder bijgehouden. */
export const knvbStandaard = pgTable(
  "knvb_standaard",
  {
    id: id(),
    seizoen: varchar("seizoen", { length: 9 }).notNull(),
    status: text("status").notNull().default("concept"),
    gepubliceerdOp: timestamp("gepubliceerd_op", { withTimezone: true }),
    ...technisch(),
  },
  (t) => [
    unique("knvb_standaard_seizoen_uniek").on(t.seizoen),
    check("knvb_standaard_seizoen", sql`${t.seizoen} ~ '^[0-9]{4}-[0-9]{4}$'`),
    check("knvb_standaard_status", inLijst(t.status, KNVB_STANDAARD_STATUS)),
  ],
);

export const knvbStandaardRegel = pgTable(
  "knvb_standaard_regel",
  {
    id: id(),
    knvbStandaardId: uuid("knvb_standaard_id")
      .notNull()
      .references(() => knvbStandaard.id, { onDelete: "cascade" }),
    categorie: text("categorie").notNull(),
    ...spelvormKolommen(),
    bronUrl: text("bron_url"),
    ...technisch(),
  },
  (t) => [
    unique("knvb_standaard_regel_categorie_uniek").on(t.knvbStandaardId, t.categorie),
    check("knvb_standaard_regel_categorie", inLijst(t.categorie, SPELVORMCATEGORIE)),
    ...spelvormChecks("knvb_standaard_regel", t),
  ],
);

/**
 * D1: één account per persoon, platformbreed. Wachtwoord-hash en tweestapsgeheim zijn
 * niet leesbaar voor de api-rol; inloggen en wachtwoord wijzigen lopen via databasefuncties (stap 2).
 */
export const account = pgTable(
  "account",
  {
    id: id(),
    email: varchar("email", { length: 254 }).notNull(),
    voornaam: varchar("voornaam", { length: 40 }).notNull(),
    achternaam: varchar("achternaam", { length: 60 }).notNull(),
    telefoon: varchar("telefoon", { length: 20 }),
    diplomas: text("diplomas").array().notNull().default(sql`'{}'::text[]`),
    diplomaToelichting: varchar("diploma_toelichting", { length: 200 }),
    profielfoto: text("profielfoto"),
    /** D2: een uitgenodigd account is niet geactiveerd en heeft nog geen wachtwoord. */
    status: text("status").notNull().default("niet_geactiveerd"),
    wachtwoordHash: text("wachtwoord_hash"),
    wachtwoordGewijzigdOp: timestamp("wachtwoord_gewijzigd_op", { withTimezone: true }),
    tweestapGeheim: text("tweestap_geheim"),
    tweestapActiefSinds: timestamp("tweestap_actief_sinds", { withTimezone: true }),
    /** S04: het nieuwe geheim tijdens het instellen, tot de eerste code is bevestigd. */
    tweestapNieuwGeheim: text("tweestap_nieuw_geheim"),
    /** A8c: het tijdvak (30 seconden) van de laatst gebruikte code; een code werkt maar één keer. */
    tweestapLaatsteTijdvak: integer("tweestap_laatste_tijdvak"),
    isPlatformbeheerder: boolean("is_platformbeheerder").notNull().default(false),
    laatstIngelogdOp: timestamp("laatst_ingelogd_op", { withTimezone: true }),
    /** S02: akkoord met gebruiksvoorwaarden en privacyverklaring bij activeren. */
    voorwaardenAkkoordOp: timestamp("voorwaarden_akkoord_op", { withTimezone: true }),
    /**
     * S05 en besluit A8g: de laatst gekozen context, onthouden voor de volgende keer. Een staflid,
     * of leeg met laatsteKeuzePlatform voor de kaart Platformbeheer.
     */
    laatsteStaflidId: uuid("laatste_staflid_id"),
    laatsteKeuzePlatform: boolean("laatste_keuze_platform").notNull().default(false),
    ...technisch(),
  },
  (t) => [
    uniqueIndex("account_email_uniek").on(sql`lower(${t.email})`),
    check("account_status", inLijst(t.status, ACCOUNT_STATUS)),
    check("account_actief_heeft_wachtwoord", sql`${t.status} <> 'actief' or ${t.wachtwoordHash} is not null`),
  ],
);

/**
 * Sessies (T2, besluiten A2 en A3; S21 actieve sessies en overal uitloggen).
 * De sessiesleutel zelf wordt nooit opgeslagen, alleen de hash.
 */
export const sessie = pgTable(
  "sessie",
  {
    id: id(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique("sessie_token_uniek"),
    fase: text("fase").notNull().default("actief"),
    /** Apparaat en browser, bijv. "Chrome op Windows" (besluit A6). */
    apparaat: varchar("apparaat", { length: 200 }),
    ipAdres: inet("ip_adres"),
    aangemaaktOp: timestamp("aangemaakt_op", { withTimezone: true }).notNull().defaultNow(),
    laatstGebruiktOp: timestamp("laatst_gebruikt_op", { withTimezone: true }).notNull().defaultNow(),
    verlooptOp: timestamp("verloopt_op", { withTimezone: true }).notNull(),
    ingetrokkenOp: timestamp("ingetrokken_op", { withTimezone: true }),
  },
  (t) => [index("sessie_account").on(t.accountId), check("sessie_fase", inLijst(t.fase, SESSIE_FASE))],
);

/** S34: dit apparaat 30 dagen onthouden. */
export const vertrouwdApparaat = pgTable("vertrouwd_apparaat", {
  id: id(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => account.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique("vertrouwd_apparaat_token_uniek"),
  aangemaaktOp: timestamp("aangemaakt_op", { withTimezone: true }).notNull().defaultNow(),
  verlooptOp: timestamp("verloopt_op", { withTimezone: true }).notNull(),
  ingetrokkenOp: timestamp("ingetrokken_op", { withTimezone: true }),
});

/** S04: 10 herstelcodes, elk één keer bruikbaar; alleen de hash wordt bewaard. */
export const herstelcode = pgTable("herstelcode", {
  id: id(),
  accountId: uuid("account_id")
    .notNull()
    .references(() => account.id, { onDelete: "cascade" }),
  codeHash: text("code_hash").notNull(),
  aangemaaktOp: timestamp("aangemaakt_op", { withTimezone: true }).notNull().defaultNow(),
  gebruiktOp: timestamp("gebruikt_op", { withTimezone: true }),
});

/** E03 wachtwoord herstellen (1 uur) en E04 e-mailadres bevestigen (24 uur). */
export const accountToken = pgTable(
  "account_token",
  {
    id: id(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    soort: text("soort").notNull(),
    tokenHash: text("token_hash").notNull().unique("account_token_uniek"),
    nieuwEmail: varchar("nieuw_email", { length: 254 }),
    aangemaaktOp: timestamp("aangemaakt_op", { withTimezone: true }).notNull().defaultNow(),
    verlooptOp: timestamp("verloopt_op", { withTimezone: true }).notNull(),
    gebruiktOp: timestamp("gebruikt_op", { withTimezone: true }),
  },
  (t) => [
    check("account_token_soort", inLijst(t.soort, ACCOUNT_TOKEN_SOORT)),
    check(
      "account_token_nieuw_email",
      sql`(${t.soort} = 'email_bevestigen') = (${t.nieuwEmail} is not null)`,
    ),
  ],
);

/**
 * S01 en D6: alle inlogpogingen, ook op onbekende e-mailadressen, voor de oplopende wachttijd.
 * Hoort bij geen club; de api-rol heeft er geen rechten op.
 */
export const inlogpoging = pgTable(
  "inlogpoging",
  {
    id: id(),
    email: varchar("email", { length: 254 }).notNull(),
    soort: text("soort").notNull().default("wachtwoord"),
    gelukt: boolean("gelukt").notNull(),
    ipAdres: inet("ip_adres"),
    tijd: timestamp("tijd", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("inlogpoging_email_tijd").on(sql`lower(${t.email})`, t.tijd),
    index("inlogpoging_ip_tijd").on(t.ipAdres, t.tijd),
    check("inlogpoging_soort", inLijst(t.soort, INLOGPOGING_SOORT)),
  ],
);

/**
 * Besluit A7: wachtrij voor uitgaande e-mail. Een mail wordt in dezelfde transactie als de handeling
 * klaargezet en na versturen direct verwijderd, omdat hij een eenmalige link kan bevatten.
 */
export const uitgaandeMail = pgTable(
  "uitgaande_mail",
  {
    id: id(),
    soort: text("soort").notNull(),
    /** Bij E01 en E02: de club, voor de logboekregel als de mail niet kan worden bezorgd. */
    clubId: uuid("club_id").references(() => club.id, { onDelete: "cascade" }),
    /** Bij E01 en E02: de uitnodiging. */
    uitnodigingId: uuid("uitnodiging_id"),
    /** Bijv. "v.v. De Waterkant via langshetveld.nl" (ontwerp Mail-E01). */
    afzenderNaam: varchar("afzender_naam", { length: 120 }).notNull(),
    ontvanger: varchar("ontvanger", { length: 254 }).notNull(),
    onderwerp: varchar("onderwerp", { length: 200 }).notNull(),
    html: text("html").notNull(),
    tekst: text("tekst").notNull(),
    /** Sleutel van het clublogo in de bucket; bij het versturen inline in de mail (B6e). */
    logo: text("logo"),
    pogingen: integer("pogingen").notNull().default(0),
    volgendePogingOp: timestamp("volgende_poging_op", { withTimezone: true }).notNull().defaultNow(),
    laatsteFout: text("laatste_fout"),
    aangemaaktOp: timestamp("aangemaakt_op", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("uitgaande_mail_volgende").on(t.volgendePogingOp),
    check("uitgaande_mail_soort", inLijst(t.soort, MAIL_SOORT)),
  ],
);

/** Besluit A7: aantal verstuurde mails per uur, voor het maximum van het mailpakket. */
export const mailteller = pgTable("mailteller", {
  uur: timestamp("uur", { withTimezone: true }).primaryKey(),
  aantal: integer("aantal").notNull().default(0),
});
