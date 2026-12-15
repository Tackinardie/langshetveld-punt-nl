/** Staf (D1), clubrollen met bereik, rollen per team (D3) en uitnodigingen (D2). */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  jsonb,
  foreignKey,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  CLUBROL,
  EINDE_REDEN,
  PERSOONLIJKE_BOODSCHAP_MAX,
  STAFLID_STATUS,
  TEAMROL,
  UITNODIGING_SOORT,
  UITNODIGING_STATUS,
} from "@langshetveld/shared";
import { clubId, clubSleutel, id, inLijst, technisch } from "./hulp.js";
import { account, club } from "./platform.js";
import { lichting, seizoen, team } from "./club.js";

/**
 * D1: de plek van een account in één club. Alle gegevens van de club verwijzen naar het staflid.
 * Na anonimiseren is de koppeling met het account weg en heet het staflid "Voormalig staflid".
 * Een account met een staflid in een andere club kan niet worden verwijderd (verwijzing zonder cascade).
 */
export const staflid = pgTable(
  "staflid",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    accountId: uuid("account_id").references(() => account.id),
    clubrol: text("clubrol").notNull().default("geen"),
    /** 4.8: bereik van een technisch coördinator: hele club, anders de gekoppelde lichtingen. */
    tcHeleClub: boolean("tc_hele_club").notNull().default(false),
    status: text("status").notNull().default("actief"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("staflid", t),
    unique("staflid_account_uniek").on(t.clubId, t.accountId),
    check("staflid_clubrol", inLijst(t.clubrol, CLUBROL)),
    check("staflid_status", inLijst(t.status, STAFLID_STATUS)),
    check("staflid_actief_heeft_account", sql`(${t.status} = 'actief') = (${t.accountId} is not null)`),
    check("staflid_bereik_alleen_tc", sql`not ${t.tcHeleClub} or ${t.clubrol} = 'technisch_coordinator'`),
  ],
);

/** 4.8 en 4.11: de lichtingen in het bereik van een technisch coördinator. */
export const staflidLichting = pgTable(
  "staflid_lichting",
  {
    clubId: clubId().references(() => club.id),
    staflidId: uuid("staflid_id").notNull(),
    lichtingId: uuid("lichting_id").notNull(),
    ...technisch(),
  },
  (t) => [
    primaryKey({ name: "staflid_lichting_pk", columns: [t.staflidId, t.lichtingId] }),
    foreignKey({
      name: "staflid_lichting_staflid_fk",
      columns: [t.clubId, t.staflidId],
      foreignColumns: [staflid.clubId, staflid.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "staflid_lichting_lichting_fk",
      columns: [t.clubId, t.lichtingId],
      foreignColumns: [lichting.clubId, lichting.id],
    }),
  ],
);

/** 4.8 Rol per team, met D3: een rol wordt beëindigd (ingetrokken), niet verwijderd. */
export const stafrol = pgTable(
  "stafrol",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    staflidId: uuid("staflid_id").notNull(),
    teamId: uuid("team_id").notNull(),
    rol: text("rol").notNull(),
    begonnenOp: date("begonnen_op").notNull().default(sql`current_date`),
    beeindigdOp: date("beeindigd_op"),
    eindeReden: text("einde_reden"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("stafrol", t),
    foreignKey({
      name: "stafrol_staflid_fk",
      columns: [t.clubId, t.staflidId],
      foreignColumns: [staflid.clubId, staflid.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "stafrol_team_fk",
      columns: [t.clubId, t.teamId],
      foreignColumns: [team.clubId, team.id],
    }).onDelete("cascade"),
    uniqueIndex("stafrol_uniek")
      .on(t.teamId, t.staflidId, t.rol)
      .where(sql`${t.beeindigdOp} is null`),
    check("stafrol_rol", inLijst(t.rol, TEAMROL)),
    check("stafrol_einde_reden", inLijst(t.eindeReden, EINDE_REDEN)),
    check("stafrol_einde_compleet", sql`(${t.beeindigdOp} is null) = (${t.eindeReden} is null)`),
    check("stafrol_einde_na_begin", sql`${t.beeindigdOp} is null or ${t.beeindigdOp} >= ${t.begonnenOp}`),
  ],
);

/**
 * 4.9 met D2: de rollen staan op het staflid; de uitnodiging is alleen de activatiesleutel
 * (soort activatie, E01) of de melding van een nieuwe rol aan een bestaand account (soort melding, E02).
 * Status gepland: wacht op het activeren van een seizoen in voorbereiding.
 */
export const uitnodiging = pgTable(
  "uitnodiging",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    staflidId: uuid("staflid_id").notNull(),
    soort: text("soort").notNull().default("activatie"),
    email: varchar("email", { length: 254 }).notNull(),
    tokenHash: text("token_hash").unique("uitnodiging_token_uniek"),
    status: text("status").notNull(),
    /** Bij status gepland: het seizoen bij welks activering de uitnodiging wordt verstuurd. */
    seizoenId: uuid("seizoen_id"),
    verstuurdOp: timestamp("verstuurd_op", { withTimezone: true }),
    verstuurdDoor: uuid("verstuurd_door"),
    verlooptOp: timestamp("verloopt_op", { withTimezone: true }),
    persoonlijkeBoodschap: varchar("persoonlijke_boodschap", { length: PERSOONLIJKE_BOODSCHAP_MAX }),
    /** S02: "Vraag een nieuwe uitnodiging aan"; een tweede aanvraag binnen 24 uur geeft geen nieuw signaal. */
    nieuweAanvraagOp: timestamp("nieuwe_aanvraag_op", { withTimezone: true }),
    ...technisch(),
  },
  (t) => [
    clubSleutel("uitnodiging", t),
    foreignKey({
      name: "uitnodiging_staflid_fk",
      columns: [t.clubId, t.staflidId],
      foreignColumns: [staflid.clubId, staflid.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "uitnodiging_seizoen_fk",
      columns: [t.clubId, t.seizoenId],
      foreignColumns: [seizoen.clubId, seizoen.id],
    }).onDelete("cascade"),
    check("uitnodiging_soort", inLijst(t.soort, UITNODIGING_SOORT)),
    check("uitnodiging_status", inLijst(t.status, UITNODIGING_STATUS)),
    check("uitnodiging_gepland_heeft_seizoen", sql`${t.status} <> 'gepland' or ${t.seizoenId} is not null`),
    check(
      "uitnodiging_verstuurd_compleet",
      sql`${t.status} = 'gepland' or ${t.verstuurdOp} is not null`,
    ),
    check(
      "uitnodiging_activatie_heeft_token",
      sql`${t.soort} <> 'activatie' or ${t.status} = 'gepland' or (${t.tokenHash} is not null and ${t.verlooptOp} is not null)`,
    ),
  ],
);

/** S28: de laatst gekozen filters van Analyse, per staflid onthouden. Gaat weg met het staflid. */
export const analysefilter = pgTable(
  "analysefilter",
  {
    clubId: clubId().references(() => club.id),
    staflidId: uuid("staflid_id").notNull(),
    filters: jsonb("filters").notNull(),
    ...technisch(),
  },
  (t) => [
    primaryKey({ name: "analysefilter_pk", columns: [t.clubId, t.staflidId] }),
    foreignKey({
      name: "analysefilter_staflid_fk",
      columns: [t.clubId, t.staflidId],
      foreignColumns: [staflid.clubId, staflid.id],
    }).onDelete("cascade"),
  ],
);
