/** Privacyverzoeken (S23) en het logboek (S22, D6). */
import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  jsonb,
  primaryKey,
  smallint,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  LOGBOEK_ACTIE,
  LOGBOEK_KANAAL,
  LOGBOEK_OBJECT,
  PERSOONSOORT,
  PRIVACYVERZOEK_INGEDIEND_DOOR,
  PRIVACYVERZOEK_SOORT,
  PRIVACYVERZOEK_STATUS,
} from "@langshetveld/shared";
import { clubId, clubSleutel, id, inLijst, technisch } from "./hulp.js";
import { club } from "./platform.js";

/**
 * S23 Privacyverzoek. De persoon staat als verwijzing zonder databaseverwijzing, zodat het
 * verzoek blijft bestaan na volledig verwijderen van de speler ("Verwijderde speler").
 */
export const privacyverzoek = pgTable(
  "privacyverzoek",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    persoonsoort: text("persoonsoort").notNull(),
    persoonId: uuid("persoon_id").notNull(),
    soort: text("soort").notNull(),
    ingediendDoor: text("ingediend_door").notNull(),
    ontvangenOp: date("ontvangen_op").notNull(),
    /** AVG: ontvangstdatum plus één maand. */
    uitersteDatum: date("uiterste_datum")
      .notNull()
      .generatedAlwaysAs(sql`(ontvangen_op + interval '1 month')::date`),
    status: text("status").notNull().default("open"),
    afgehandeldOp: timestamp("afgehandeld_op", { withTimezone: true }),
    uitgevoerdDoor: uuid("uitgevoerd_door"),
    uitkomst: varchar("uitkomst", { length: 500 }),
    ...technisch(),
  },
  (t) => [
    clubSleutel("privacyverzoek", t),
    index("privacyverzoek_status").on(t.clubId, t.status, t.ontvangenOp),
    check("privacyverzoek_persoonsoort", inLijst(t.persoonsoort, PERSOONSOORT)),
    check("privacyverzoek_soort", inLijst(t.soort, PRIVACYVERZOEK_SOORT)),
    check("privacyverzoek_ingediend_door", inLijst(t.ingediendDoor, PRIVACYVERZOEK_INGEDIEND_DOOR)),
    check("privacyverzoek_status", inLijst(t.status, PRIVACYVERZOEK_STATUS)),
    check(
      "privacyverzoek_afgehandeld_compleet",
      sql`(${t.status} = 'afgehandeld') = (${t.afgehandeldOp} is not null)`,
    ),
  ],
);

/**
 * S22 Logboek, met D6:
 * - geen namen van spelers of stafleden, alleen verwijzingen (speler_id, staflid_id, actor_staflid_id);
 *   objectnaam alleen bij objecten zonder persoonsgegevens (team, seizoen, veld, …);
 * - wijzigingen: lijst van { veld, oud, nieuw }; bij anonimiseren of verwijderen worden oud en nieuw
 *   van die persoon gewist via de databasefunctie logboek_wis_persoon;
 * - de api-rol mag alleen lezen en toevoegen; opruimen na 2 jaar via logboek_opschonen.
 * Bewust zonder databaseverwijzingen naar spelers en stafleden: regels blijven bestaan na verwijderen.
 */
export const logboek = pgTable(
  "logboek",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    tijd: timestamp("tijd", { withTimezone: true }).notNull().defaultNow(),
    /** Wie: het staflid; leeg bij het systeem. */
    actorStaflidId: uuid("actor_staflid_id"),
    kanaal: text("kanaal").notNull(),
    actie: text("actie").notNull(),
    objecttype: text("objecttype").notNull(),
    objectId: uuid("object_id"),
    objectnaam: varchar("objectnaam", { length: 120 }),
    /** De speler of het staflid over wie de regel gaat, ook als het object iets anders is (bijv. een teamlidmaatschap). */
    spelerId: uuid("speler_id"),
    staflidId: uuid("staflid_id"),
    wijzigingen: jsonb("wijzigingen"),
    /** Bijvoorbeeld de verwijzing naar een supportverzoek (D7). */
    referentie: varchar("referentie", { length: 120 }),
    importId: uuid("import_id"),
  },
  (t) => [
    index("logboek_tijd").on(t.clubId, t.tijd.desc()),
    index("logboek_speler").on(t.clubId, t.spelerId),
    index("logboek_staflid").on(t.clubId, t.staflidId),
    index("logboek_object").on(t.clubId, t.objecttype, t.objectId),
    check("logboek_kanaal", inLijst(t.kanaal, LOGBOEK_KANAAL)),
    check("logboek_actie", inLijst(t.actie, LOGBOEK_ACTIE)),
    check("logboek_objecttype", inLijst(t.objecttype, LOGBOEK_OBJECT)),
    check("logboek_wijzigingen_lijst", sql`${t.wijzigingen} is null or jsonb_typeof(${t.wijzigingen}) = 'array'`),
  ],
);

/**
 * Besluit B5d: sleutels tegen dubbele invoer (Idempotency-Key bij aanmaken). Een herhaald verzoek met
 * dezelfde sleutel krijgt het eerste antwoord terug. De nachtelijke taak ruimt sleutels na 24 uur op.
 */
export const idempotentie = pgTable(
  "idempotentie",
  {
    clubId: clubId().references(() => club.id),
    staflidId: uuid("staflid_id").notNull(),
    sleutel: varchar("sleutel", { length: 100 }).notNull(),
    route: varchar("route", { length: 200 }).notNull(),
    status: smallint("status"),
    antwoord: jsonb("antwoord"),
    aangemaaktOp: timestamp("aangemaakt_op", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "idempotentie_pk", columns: [t.clubId, t.staflidId, t.sleutel] }),
    index("idempotentie_aangemaakt").on(t.aangemaaktOp),
  ],
);
