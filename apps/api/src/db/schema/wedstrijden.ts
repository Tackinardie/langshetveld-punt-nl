/**
 * Stap 4 (`docs/requirements/07-wedstrijden-en-trainingen.md`): wedstrijden, selectie en opstelling,
 * gebeurtenissen en eigen soorten gebeurtenis. Uitslag, speeltijd en statistieken worden berekend
 * uit selectie en gebeurtenissen (packages/shared, wedstrijdregels.ts) en nooit opgeslagen.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  FORMATIE_MAX,
  GEBEURTENIS_SOORT,
  GEBEURTENIS_TOELICHTING_MAX,
  GEBEURTENIS_VERWIJZEND,
  GEBEURTENIS_ZONDER_TOELICHTING,
  GEBEURTENISSOORT_NAAM_MAX,
  GEBEURTENISSOORT_STATUS,
  LOCATIE_MAX,
  RUGNUMMER_MAX,
  RUGNUMMER_MIN,
  TEGENSTANDER_MAX,
  THUIS_UIT,
  WEDSTRIJD_SOORT,
  WEDSTRIJD_STATUS,
} from "@langshetveld/shared";
import { team, veld } from "./club.js";
import { club } from "./platform.js";
import { clubId, clubSleutel, id, inLijst, spelvormChecks, spelvormKolommen, technisch } from "./hulp.js";
import { speler } from "./spelers.js";

/**
 * BE-EVT-01. De wedstrijdduur (spelvorm, periodes, minuten, wisselregel) wordt bij aanmaken van het
 * team overgenomen en is per wedstrijd aan te passen. De app mag zelf de sleutel kiezen (offline).
 */
export const wedstrijd = pgTable(
  "wedstrijd",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    teamId: uuid("team_id").notNull(),
    aanvang: timestamp("aanvang", { withTimezone: true }).notNull(),
    tegenstander: varchar("tegenstander", { length: TEGENSTANDER_MAX }).notNull(),
    thuisUit: text("thuis_uit").notNull(),
    soort: text("soort").notNull(),
    veldId: uuid("veld_id"),
    locatie: varchar("locatie", { length: LOCATIE_MAX }),
    status: text("status").notNull().default("gepland"),
    formatie: varchar("formatie", { length: FORMATIE_MAX }),
    ...spelvormKolommen(),
    ...technisch(),
  },
  (t) => [
    clubSleutel("wedstrijd", t),
    foreignKey({
      name: "wedstrijd_team_fk",
      columns: [t.clubId, t.teamId],
      foreignColumns: [team.clubId, team.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "wedstrijd_veld_fk",
      columns: [t.clubId, t.veldId],
      foreignColumns: [veld.clubId, veld.id],
    }),
    check("wedstrijd_thuis_uit", inLijst(t.thuisUit, THUIS_UIT)),
    check("wedstrijd_soort", inLijst(t.soort, WEDSTRIJD_SOORT)),
    check("wedstrijd_status", inLijst(t.status, WEDSTRIJD_STATUS)),
    ...spelvormChecks("wedstrijd", t),
    index("wedstrijd_team_aanvang").on(t.clubId, t.teamId, t.aanvang),
  ],
);

/**
 * TAB-WVB-02, 03: de selectie van een wedstrijd. Alleen geselecteerde spelers staan erin; basis of
 * wissel, met het vak in de formatie (1 = keeper) en het rugnummer voor deze wedstrijd.
 */
export const wedstrijdspeler = pgTable(
  "wedstrijdspeler",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    wedstrijdId: uuid("wedstrijd_id").notNull(),
    spelerId: uuid("speler_id").notNull(),
    basis: boolean("basis").notNull(),
    vak: smallint("vak"),
    rugnummer: smallint("rugnummer"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("wedstrijdspeler", t),
    foreignKey({
      name: "wedstrijdspeler_wedstrijd_fk",
      columns: [t.clubId, t.wedstrijdId],
      foreignColumns: [wedstrijd.clubId, wedstrijd.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "wedstrijdspeler_speler_fk",
      columns: [t.clubId, t.spelerId],
      foreignColumns: [speler.clubId, speler.id],
    }).onDelete("cascade"),
    unique("wedstrijdspeler_uniek").on(t.wedstrijdId, t.spelerId),
    uniqueIndex("wedstrijdspeler_vak_uniek").on(t.wedstrijdId, t.vak).where(sql`${t.vak} is not null`),
    check("wedstrijdspeler_vak", sql`${t.vak} is null or (${t.basis} and ${t.vak} between 1 and 11)`),
    check(
      "wedstrijdspeler_rugnummer",
      sql`${t.rugnummer} between ${sql.raw(String(RUGNUMMER_MIN))} and ${sql.raw(String(RUGNUMMER_MAX))}`,
    ),
  ],
);

/** BE-EVT-06: eigen soorten gebeurtenis van de club (bijv. balverovering in de opbouw). */
export const gebeurtenissoort = pgTable(
  "gebeurtenissoort",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    naam: varchar("naam", { length: GEBEURTENISSOORT_NAAM_MAX }).notNull(),
    status: text("status").notNull().default("actief"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("gebeurtenissoort", t),
    uniqueIndex("gebeurtenissoort_naam_uniek").on(t.clubId, sql`lower(${t.naam})`),
    check("gebeurtenissoort_status", inLijst(t.status, GEBEURTENISSOORT_STATUS)),
  ],
);

/**
 * BE-EVT-03, 04, TECH-03: een gebeurtenis in een wedstrijd. Alleen toevoegen, nooit wijzigen:
 * ongedaan maken en corrigeren zijn zelf gebeurtenissen (ingetrokken, niet_samenvoegen).
 * De sleutel maakt de app (UUID v7); volgnummer is de volgorde van ontvangst, voor synchroniseren.
 * De verwijzingen naar spelers staan in de migratie (ON DELETE SET NULL op alleen die kolom, W4).
 */
export const gebeurtenis = pgTable(
  "gebeurtenis",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    wedstrijdId: uuid("wedstrijd_id").notNull(),
    volgnummer: bigint("volgnummer", { mode: "number" }).notNull().generatedAlwaysAsIdentity(),
    soort: text("soort").notNull(),
    gebeurtenissoortId: uuid("gebeurtenissoort_id"),
    /** Periode (1 t/m 4) en seconden sinds het begin van die periode, volgens de wedstrijdklok. */
    periode: smallint("periode"),
    seconde: integer("seconde"),
    /** Tijdstip op het toestel, en het toestel zelf (een sleutel die de app per installatie kiest). */
    tijdstip: timestamp("tijdstip", { withTimezone: true }).notNull(),
    toestel: varchar("toestel", { length: 64 }).notNull(),
    spelerId: uuid("speler_id"),
    /** Assist bij een doelpunt; de speler erin bij een wissel. */
    tweedeSpelerId: uuid("tweede_speler_id"),
    toelichting: varchar("toelichting", { length: GEBEURTENIS_TOELICHTING_MAX }),
    verwijstNaar: uuid("verwijst_naar"),
    ontvangenOp: timestamp("ontvangen_op", { withTimezone: true }).notNull().defaultNow(),
    ...technisch(),
  },
  (t) => [
    clubSleutel("gebeurtenis", t),
    foreignKey({
      name: "gebeurtenis_wedstrijd_fk",
      columns: [t.clubId, t.wedstrijdId],
      foreignColumns: [wedstrijd.clubId, wedstrijd.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "gebeurtenis_gebeurtenissoort_fk",
      columns: [t.clubId, t.gebeurtenissoortId],
      foreignColumns: [gebeurtenissoort.clubId, gebeurtenissoort.id],
    }),
    check("gebeurtenis_soort", inLijst(t.soort, GEBEURTENIS_SOORT)),
    check("gebeurtenis_eigen", sql`(${t.soort} = 'eigen') = (${t.gebeurtenissoortId} is not null)`),
    check(
      "gebeurtenis_verwijzing",
      sql`(${t.soort} in (${sql.raw(GEBEURTENIS_VERWIJZEND.map((s) => `'${s}'`).join(", "))})) = (${t.verwijstNaar} is not null)`,
    ),
    check(
      "gebeurtenis_periode",
      sql`(${t.periode} is null or ${t.periode} between 1 and 4) and (${t.seconde} is null or ${t.seconde} >= 0)`,
    ),
    check(
      "gebeurtenis_periodesoort",
      sql`${t.soort} not in ('periode_begonnen', 'periode_beeindigd') or (${t.periode} is not null and ${t.seconde} is not null)`,
    ),
    check(
      "gebeurtenis_zonder_toelichting",
      sql`${t.soort} not in (${sql.raw(GEBEURTENIS_ZONDER_TOELICHTING.map((s) => `'${s}'`).join(", "))}) or ${t.toelichting} is null`,
    ),
    index("gebeurtenis_wedstrijd_volgnummer").on(t.clubId, t.wedstrijdId, t.volgnummer),
    index("gebeurtenis_speler").on(t.clubId, t.spelerId),
  ],
);
