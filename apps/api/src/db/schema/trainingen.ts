/**
 * Stap 4, deel 2 (`docs/requirements/07-wedstrijden-en-trainingen.md`): trainingen (ook de reeks uit de
 * vaste trainingen, W6), onderdelen, de oefeningenbibliotheek van de club en aanwezigheid.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  pgTable,
  smallint,
  text,
  time,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  AANWEZIGHEID,
  AANWEZIGHEID_REDEN_MAX,
  BESCHRIJVING_MAX,
  DEELVELD,
  OEFENING_NAAM_MAX,
  OEFENING_STATUS,
  ONDERDEEL_DUUR_MAX,
  ONDERDEEL_TITEL_MAX,
  THEMA_MAX,
  TRAINING_STATUS,
} from "@langshetveld/shared";
import { team, veld } from "./club.js";
import { clubId, clubSleutel, id, inLijst, technisch } from "./hulp.js";
import { club } from "./platform.js";
import { speler } from "./spelers.js";
import { wedstrijd } from "./wedstrijden.js";

/**
 * BE-EVT-02, TAB-TRN-01. Uit de reeks (W6): aangemaakt uit de vaste trainingen van het team; aangepast
 * betekent dat iemand deze training zelf heeft gewijzigd, zodat een nieuwe reeks haar niet meer aanpast.
 */
export const training = pgTable(
  "training",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    teamId: uuid("team_id").notNull(),
    datum: date("datum").notNull(),
    begintijd: time("begintijd").notNull(),
    eindtijd: time("eindtijd").notNull(),
    veldId: uuid("veld_id"),
    deelveld: varchar("deelveld", { length: 1 }),
    thema: varchar("thema", { length: THEMA_MAX }),
    status: text("status").notNull().default("gepland"),
    uitReeks: boolean("uit_reeks").notNull().default(false),
    aangepast: boolean("aangepast").notNull().default(false),
    /** De dag in de reeks waar deze training voor staat, als iemand haar naar een andere dag heeft verplaatst (W6). */
    reeksdatum: date("reeksdatum"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("training", t),
    foreignKey({
      name: "training_team_fk",
      columns: [t.clubId, t.teamId],
      foreignColumns: [team.clubId, team.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "training_veld_fk",
      columns: [t.clubId, t.veldId],
      foreignColumns: [veld.clubId, veld.id],
    }),
    check("training_tijd", sql`${t.eindtijd} > ${t.begintijd}`),
    check("training_status", inLijst(t.status, TRAINING_STATUS)),
    check("training_deelveld", inLijst(t.deelveld, DEELVELD)),
    check("training_deelveld_heeft_veld", sql`${t.deelveld} is null or ${t.veldId} is not null`),
    index("training_team_datum").on(t.clubId, t.teamId, t.datum),
  ],
);

/** TAB-TRN-04: de oefeningenbibliotheek van de club. De tekening volgt met het scherm in fase 2. */
export const oefening = pgTable(
  "oefening",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    naam: varchar("naam", { length: OEFENING_NAAM_MAX }).notNull(),
    thema: varchar("thema", { length: THEMA_MAX }),
    duur: smallint("duur"),
    beschrijving: varchar("beschrijving", { length: BESCHRIJVING_MAX }),
    status: text("status").notNull().default("actief"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("oefening", t),
    uniqueIndex("oefening_naam_uniek").on(t.clubId, sql`lower(${t.naam})`),
    check("oefening_status", inLijst(t.status, OEFENING_STATUS)),
    check("oefening_duur", sql`${t.duur} is null or ${t.duur} between 1 and ${sql.raw(String(ONDERDEEL_DUUR_MAX))}`),
  ],
);

/** TAB-TRN-03: de onderdelen van een training op volgorde, uit de bibliotheek of met een eigen titel. */
export const trainingsonderdeel = pgTable(
  "trainingsonderdeel",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    trainingId: uuid("training_id").notNull(),
    volgorde: smallint("volgorde").notNull(),
    oefeningId: uuid("oefening_id"),
    titel: varchar("titel", { length: ONDERDEEL_TITEL_MAX }),
    duur: smallint("duur").notNull(),
    thema: varchar("thema", { length: THEMA_MAX }),
    beschrijving: varchar("beschrijving", { length: BESCHRIJVING_MAX }),
    ...technisch(),
  },
  (t) => [
    clubSleutel("trainingsonderdeel", t),
    foreignKey({
      name: "trainingsonderdeel_training_fk",
      columns: [t.clubId, t.trainingId],
      foreignColumns: [training.clubId, training.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "trainingsonderdeel_oefening_fk",
      columns: [t.clubId, t.oefeningId],
      foreignColumns: [oefening.clubId, oefening.id],
    }),
    uniqueIndex("trainingsonderdeel_volgorde_uniek").on(t.trainingId, t.volgorde),
    check("trainingsonderdeel_titel", sql`${t.oefeningId} is not null or ${t.titel} is not null`),
    check("trainingsonderdeel_duur", sql`${t.duur} between 1 and ${sql.raw(String(ONDERDEEL_DUUR_MAX))}`),
  ],
);

/** TAB-TRN-02, domeinmodel: aanwezigheid per speler bij een training of een wedstrijd. */
export const aanwezigheid = pgTable(
  "aanwezigheid",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    trainingId: uuid("training_id"),
    wedstrijdId: uuid("wedstrijd_id"),
    spelerId: uuid("speler_id").notNull(),
    status: text("status").notNull(),
    reden: varchar("reden", { length: AANWEZIGHEID_REDEN_MAX }),
    ...technisch(),
  },
  (t) => [
    clubSleutel("aanwezigheid", t),
    foreignKey({
      name: "aanwezigheid_training_fk",
      columns: [t.clubId, t.trainingId],
      foreignColumns: [training.clubId, training.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "aanwezigheid_wedstrijd_fk",
      columns: [t.clubId, t.wedstrijdId],
      foreignColumns: [wedstrijd.clubId, wedstrijd.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "aanwezigheid_speler_fk",
      columns: [t.clubId, t.spelerId],
      foreignColumns: [speler.clubId, speler.id],
    }).onDelete("cascade"),
    uniqueIndex("aanwezigheid_training_uniek").on(t.trainingId, t.spelerId).where(sql`${t.trainingId} is not null`),
    uniqueIndex("aanwezigheid_wedstrijd_uniek").on(t.wedstrijdId, t.spelerId).where(sql`${t.wedstrijdId} is not null`),
    check("aanwezigheid_een_van", sql`(${t.trainingId} is null) <> (${t.wedstrijdId} is null)`),
    check("aanwezigheid_status", inLijst(t.status, AANWEZIGHEID)),
    check("aanwezigheid_reden", sql`${t.reden} is null or ${t.status} = 'afgemeld'`),
  ],
);
