/**
 * Inrichting van een club: seizoenen, spelvormen, veteranencategorieën, lichtingen,
 * accommodaties en velden, teams en vaste trainingen. Elke tabel heeft club_id (D10c).
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  jsonb,
  pgTable,
  real,
  smallint,
  text,
  time,
  unique,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import {
  ACCOMMODATIE_STATUS,
  DEELVELD,
  DRAAIING,
  LEEFTIJDSKLASSE_MAX,
  LEEFTIJDSKLASSE_MIN,
  LICHTING_STATUS,
  ONDERGROND,
  OPDELING,
  SEIZOEN_STATUS,
  SPELVORM_BRON,
  SPELVORMCATEGORIE,
  TEAM_STATUS,
  TEAMCATEGORIE,
  VELDAFMETING,
  VETERANENCATEGORIE_STATUS,
  VOLGNUMMER_MAX,
} from "@langshetveld/shared";
import {
  clubId,
  clubSleutel,
  id,
  inLijst,
  spelvormChecks,
  spelvormKolommen,
  technisch,
} from "./hulp.js";
import { club, knvbStandaard } from "./platform.js";

/** Teamcategorie met leeftijdsklasse (JO en MO) of veteranencategorie (4.5, 4.11). */
const categorieChecks = (
  naam: string,
  t: { categorie: AnyPgColumn; leeftijdsklasse: AnyPgColumn; veteranencategorieId: AnyPgColumn },
) => [
  check(`${naam}_categorie`, inLijst(t.categorie, TEAMCATEGORIE)),
  check(
    `${naam}_leeftijdsklasse`,
    sql`(${t.categorie} in ('JO', 'MO')) = (${t.leeftijdsklasse} is not null)`,
  ),
  check(
    `${naam}_leeftijdsklasse_bereik`,
    sql`${t.leeftijdsklasse} between ${sql.raw(String(LEEFTIJDSKLASSE_MIN))} and ${sql.raw(String(LEEFTIJDSKLASSE_MAX))}`,
  ),
  check(
    `${naam}_veteranencategorie`,
    sql`(${t.categorie} = 'veteranen') = (${t.veteranencategorieId} is not null)`,
  ),
];

/**
 * 4.4 Seizoen. Per club maximaal één actief en één in voorbereiding; seizoenen overlappen
 * niet in datums (uitsluitingsregel in de migratie beveiliging, S09).
 */
export const seizoen = pgTable(
  "seizoen",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    naam: varchar("naam", { length: 9 }).notNull(),
    startdatum: date("startdatum").notNull(),
    einddatum: date("einddatum").notNull(),
    status: text("status").notNull().default("in_voorbereiding"),
    /** S26: de KNVB-standaard waarop de spelvormen van dit seizoen zijn gebaseerd (herstellen, nieuwere standaard). */
    knvbStandaardId: uuid("knvb_standaard_id").references(() => knvbStandaard.id),
    ...technisch(),
  },
  (t) => [
    clubSleutel("seizoen", t),
    unique("seizoen_naam_uniek").on(t.clubId, t.naam),
    uniqueIndex("seizoen_een_actief").on(t.clubId).where(sql`${t.status} = 'actief'`),
    uniqueIndex("seizoen_een_in_voorbereiding").on(t.clubId).where(sql`${t.status} = 'in_voorbereiding'`),
    check("seizoen_naam", sql`${t.naam} ~ '^[0-9]{4}-[0-9]{4}$'`),
    check("seizoen_status", inLijst(t.status, SEIZOEN_STATUS)),
    check("seizoen_einde_na_start", sql`${t.einddatum} > ${t.startdatum}`),
  ],
);

/** S10: het concept van de wizard Nieuw seizoen; maximaal één per club. */
export const seizoenConcept = pgTable("seizoen_concept", {
  clubId: uuid("club_id")
    .primaryKey()
    .references(() => club.id),
  stap: smallint("stap").notNull().default(1),
  gegevens: jsonb("gegevens").notNull().default(sql`'{}'::jsonb`),
  ...technisch(),
});

/** 4.10: eigen veteranencategorieën van de club, bijvoorbeeld "Heren 35+". */
export const veteranencategorie = pgTable(
  "veteranencategorie",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    naam: varchar("naam", { length: 20 }).notNull(),
    status: text("status").notNull().default("actief"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("veteranencategorie", t),
    uniqueIndex("veteranencategorie_naam_uniek").on(t.clubId, sql`lower(${t.naam})`),
    check("veteranencategorie_status", inLijst(t.status, VETERANENCATEGORIE_STATUS)),
  ],
);

/** 4.10 Spelvorm per categorie, per club en seizoen. */
export const spelvorm = pgTable(
  "spelvorm",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    seizoenId: uuid("seizoen_id").notNull(),
    /** O7 t/m O19, heren, vrouwen of G; leeg bij een veteranencategorie. */
    categorie: text("categorie"),
    veteranencategorieId: uuid("veteranencategorie_id"),
    ...spelvormKolommen(),
    bron: text("bron").notNull().default("knvb"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("spelvorm", t),
    foreignKey({
      name: "spelvorm_seizoen_fk",
      columns: [t.clubId, t.seizoenId],
      foreignColumns: [seizoen.clubId, seizoen.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "spelvorm_veteranencategorie_fk",
      columns: [t.clubId, t.veteranencategorieId],
      foreignColumns: [veteranencategorie.clubId, veteranencategorie.id],
    }),
    unique("spelvorm_categorie_uniek").on(t.seizoenId, t.categorie),
    unique("spelvorm_veteranencategorie_uniek").on(t.seizoenId, t.veteranencategorieId),
    check("spelvorm_categorie", inLijst(t.categorie, SPELVORMCATEGORIE)),
    check("spelvorm_een_categorie", sql`(${t.categorie} is null) <> (${t.veteranencategorieId} is null)`),
    check("spelvorm_bron", inLijst(t.bron, SPELVORM_BRON)),
    ...spelvormChecks("spelvorm", t),
  ],
);

/** 4.11 Lichting: een groep categorieën, als bereik voor technisch coördinatoren. */
export const lichting = pgTable(
  "lichting",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    naam: varchar("naam", { length: 30 }).notNull(),
    status: text("status").notNull().default("actief"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("lichting", t),
    uniqueIndex("lichting_naam_uniek").on(t.clubId, sql`lower(${t.naam})`),
    check("lichting_status", inLijst(t.status, LICHTING_STATUS)),
  ],
);

/** 4.11: de categorieën van een lichting (JO en MO per leeftijdsklasse, heren, vrouwen, G, veteranen). */
export const lichtingCategorie = pgTable(
  "lichting_categorie",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    lichtingId: uuid("lichting_id").notNull(),
    categorie: text("categorie").notNull(),
    leeftijdsklasse: smallint("leeftijdsklasse"),
    veteranencategorieId: uuid("veteranencategorie_id"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("lichting_categorie", t),
    foreignKey({
      name: "lichting_categorie_lichting_fk",
      columns: [t.clubId, t.lichtingId],
      foreignColumns: [lichting.clubId, lichting.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "lichting_categorie_veteranencategorie_fk",
      columns: [t.clubId, t.veteranencategorieId],
      foreignColumns: [veteranencategorie.clubId, veteranencategorie.id],
    }),
    unique("lichting_categorie_uniek")
      .on(t.lichtingId, t.categorie, t.leeftijdsklasse, t.veteranencategorieId)
      .nullsNotDistinct(),
    ...categorieChecks("lichting_categorie", t),
  ],
);

/** 4.3 Accommodatie. */
export const accommodatie = pgTable(
  "accommodatie",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    naam: varchar("naam", { length: 60 }).notNull(),
    straat: varchar("straat", { length: 80 }),
    huisnummer: varchar("huisnummer", { length: 10 }),
    postcode: varchar("postcode", { length: 7 }),
    plaats: varchar("plaats", { length: 60 }),
    /** Achtergrond van de plattegrond, in Object Storage (D10m). */
    plattegrondAchtergrond: text("plattegrond_achtergrond"),
    status: text("status").notNull().default("actief"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("accommodatie", t),
    check("accommodatie_status", inLijst(t.status, ACCOMMODATIE_STATUS)),
  ],
);

/** 4.3 Veld. Deelvelden (2A, 2B, …) volgen uit de opdeling en worden niet apart opgeslagen. */
export const veld = pgTable(
  "veld",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    accommodatieId: uuid("accommodatie_id").notNull(),
    naam: varchar("naam", { length: 30 }).notNull(),
    ondergrond: text("ondergrond").notNull(),
    afmeting: text("afmeting").notNull(),
    verlichting: boolean("verlichting").notNull(),
    opdeling: text("opdeling").notNull().default("niet"),
    positieX: real("positie_x"),
    positieY: real("positie_y"),
    draaiing: smallint("draaiing"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("veld", t),
    foreignKey({
      name: "veld_accommodatie_fk",
      columns: [t.clubId, t.accommodatieId],
      foreignColumns: [accommodatie.clubId, accommodatie.id],
    }),
    uniqueIndex("veld_naam_uniek").on(t.accommodatieId, sql`lower(${t.naam})`),
    check("veld_ondergrond", inLijst(t.ondergrond, ONDERGROND)),
    check("veld_afmeting", inLijst(t.afmeting, VELDAFMETING)),
    check("veld_opdeling", inLijst(t.opdeling, OPDELING)),
    check("veld_draaiing", inLijst(t.draaiing, DRAAIING)),
  ],
);

/**
 * 4.5 Team. De naam wordt niet opgeslagen maar afgeleid (teamnaam in packages/shared).
 * De spelvorm wordt bij aanmaken overgenomen uit de club; spelvorm_afwijkend geeft het label Afwijkend.
 */
export const team = pgTable(
  "team",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    seizoenId: uuid("seizoen_id").notNull(),
    categorie: text("categorie").notNull(),
    leeftijdsklasse: smallint("leeftijdsklasse"),
    veteranencategorieId: uuid("veteranencategorie_id"),
    volgnummer: smallint("volgnummer").notNull(),
    ...spelvormKolommen(),
    spelvormAfwijkend: boolean("spelvorm_afwijkend").notNull().default(false),
    niveau: varchar("niveau", { length: 30 }),
    status: text("status").notNull().default("actief"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("team", t),
    /** Voor teamlidmaatschap: het seizoen van het lidmaatschap is altijd dat van het team. */
    unique("team_club_id_id_seizoen_uniek").on(t.clubId, t.id, t.seizoenId),
    foreignKey({
      name: "team_seizoen_fk",
      columns: [t.clubId, t.seizoenId],
      foreignColumns: [seizoen.clubId, seizoen.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "team_veteranencategorie_fk",
      columns: [t.clubId, t.veteranencategorieId],
      foreignColumns: [veteranencategorie.clubId, veteranencategorie.id],
    }),
    unique("team_naam_uniek")
      .on(t.seizoenId, t.categorie, t.leeftijdsklasse, t.veteranencategorieId, t.volgnummer)
      .nullsNotDistinct(),
    check("team_volgnummer", sql`${t.volgnummer} between 1 and ${sql.raw(String(VOLGNUMMER_MAX))}`),
    check("team_status", inLijst(t.status, TEAM_STATUS)),
    ...categorieChecks("team", t),
    ...spelvormChecks("team", t),
    index("team_seizoen").on(t.clubId, t.seizoenId),
  ],
);

/** 4.5 en S12: vaste trainingen, maximaal 5 per team (gecontroleerd in de migratie beveiliging). */
export const vasteTraining = pgTable(
  "vaste_training",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    teamId: uuid("team_id").notNull(),
    /** 1 = maandag … 7 = zondag (ISO). */
    dag: smallint("dag").notNull(),
    begintijd: time("begintijd").notNull(),
    eindtijd: time("eindtijd").notNull(),
    veldId: uuid("veld_id"),
    deelveld: varchar("deelveld", { length: 1 }),
    ...technisch(),
  },
  (t) => [
    clubSleutel("vaste_training", t),
    foreignKey({
      name: "vaste_training_team_fk",
      columns: [t.clubId, t.teamId],
      foreignColumns: [team.clubId, team.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "vaste_training_veld_fk",
      columns: [t.clubId, t.veldId],
      foreignColumns: [veld.clubId, veld.id],
    }),
    check("vaste_training_dag", sql`${t.dag} between 1 and 7`),
    check("vaste_training_tijd", sql`${t.eindtijd} > ${t.begintijd}`),
    check("vaste_training_deelveld", inLijst(t.deelveld, DEELVELD)),
    check("vaste_training_deelveld_heeft_veld", sql`${t.deelveld} is null or ${t.veldId} is not null`),
  ],
);
