/** Spelers met contacten, beschikbaarheid (D4), teamlidmaatschappen (D3) en imports (S17). */
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import {
  EINDE_REDEN,
  GEBOORTEJAAR_MIN,
  GESLACHT,
  IMPORT_REGEL_SOORT,
  IMPORT_STATUS,
  LIDMAATSCHAP_TYPE,
  MAX_CONTACTEN,
  ONBESCHIKBAARHEID,
  POSITIE,
  RUGNUMMER_MAX,
  RUGNUMMER_MIN,
  SPELER_STATUS,
  VOORKEURSVOET,
} from "@langshetveld/shared";
import { clubId, clubSleutel, deelVan, id, inLijst, technisch } from "./hulp.js";
import { club } from "./platform.js";
import { team } from "./club.js";

/**
 * 4.6 Speler. Na anonimiseren (S23) zijn naam, KNVB-relatienummer, foto en contacten gewist;
 * geboortejaar en teamhistorie blijven, zodat team- en wedstrijdcijfers blijven kloppen.
 * Het rugnummer hoort bij het teamlidmaatschap (4.7).
 */
export const speler = pgTable(
  "speler",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    voornaam: varchar("voornaam", { length: 40 }),
    tussenvoegsel: varchar("tussenvoegsel", { length: 15 }),
    achternaam: varchar("achternaam", { length: 60 }),
    geboortejaar: smallint("geboortejaar").notNull(),
    geslacht: text("geslacht"),
    knvbRelatienummer: varchar("knvb_relatienummer", { length: 20 }),
    voorkeursvoet: text("voorkeursvoet"),
    voorkeursposities: text("voorkeursposities").array().notNull().default(sql`'{}'::text[]`),
    status: text("status").notNull().default("actief"),
    vertrekdatum: date("vertrekdatum"),
    /** S32: wanneer de speler op vertrokken is gezet; automatisch anonimiseren nooit binnen 30 dagen daarna. */
    vertrokkenOp: timestamp("vertrokken_op", { withTimezone: true }),
    geanonimiseerdOp: timestamp("geanonimiseerd_op", { withTimezone: true }),
    /** In Object Storage (D10m); alleen met toestemming en als de club foto's toestaat. */
    profielfoto: text("profielfoto"),
    fotoToestemming: boolean("foto_toestemming"),
    fotoToestemmingDatum: date("foto_toestemming_datum"),
    fotoToestemmingDoor: uuid("foto_toestemming_door"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("speler", t),
    uniqueIndex("speler_knvb_relatienummer_uniek")
      .on(t.clubId, t.knvbRelatienummer)
      .where(sql`${t.knvbRelatienummer} is not null`),
    index("speler_naam").on(t.clubId, t.achternaam, t.voornaam),
    check("speler_geboortejaar", sql`${t.geboortejaar} >= ${sql.raw(String(GEBOORTEJAAR_MIN))}`),
    check("speler_geslacht", inLijst(t.geslacht, GESLACHT)),
    check("speler_voorkeursvoet", inLijst(t.voorkeursvoet, VOORKEURSVOET)),
    check("speler_voorkeursposities", deelVan(t.voorkeursposities, POSITIE)),
    check("speler_status", inLijst(t.status, SPELER_STATUS)),
    check(
      "speler_naam_verplicht",
      sql`${t.status} = 'geanonimiseerd' or (${t.voornaam} is not null and ${t.achternaam} is not null)`,
    ),
    check(
      "speler_geanonimiseerd_zonder_gegevens",
      sql`${t.status} <> 'geanonimiseerd' or (${t.voornaam} is null and ${t.tussenvoegsel} is null and ${t.achternaam} is null and ${t.knvbRelatienummer} is null and ${t.profielfoto} is null and ${t.geanonimiseerdOp} is not null)`,
    ),
    check("speler_vertrekdatum", sql`${t.status} = 'actief' or ${t.vertrekdatum} is not null`),
    check("speler_foto_alleen_met_toestemming", sql`${t.profielfoto} is null or ${t.fotoToestemming} = true`),
  ],
);

/** 4.6 en D5: maximaal 2 contacten per speler; het label (contactpersoon of noodcontact) volgt de leeftijd. */
export const contactpersoon = pgTable(
  "contactpersoon",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    spelerId: uuid("speler_id").notNull(),
    volgorde: smallint("volgorde").notNull(),
    naam: varchar("naam", { length: 80 }).notNull(),
    relatie: varchar("relatie", { length: 30 }),
    email: varchar("email", { length: 254 }),
    telefoon: varchar("telefoon", { length: 20 }),
    ...technisch(),
  },
  (t) => [
    clubSleutel("contactpersoon", t),
    foreignKey({
      name: "contactpersoon_speler_fk",
      columns: [t.clubId, t.spelerId],
      foreignColumns: [speler.clubId, speler.id],
    }).onDelete("cascade"),
    unique("contactpersoon_volgorde_uniek").on(t.spelerId, t.volgorde),
    check("contactpersoon_volgorde", sql`${t.volgorde} between 1 and ${sql.raw(String(MAX_CONTACTEN))}`),
  ],
);

/**
 * D4: perioden van onbeschikbaarheid. Perioden van één speler overlappen niet
 * (uitsluitingsregel in de migratie beveiliging). Geen toelichting (NFR-PRV-02).
 */
export const beschikbaarheid = pgTable(
  "beschikbaarheid",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    spelerId: uuid("speler_id").notNull(),
    soort: text("soort").notNull(),
    van: date("van").notNull(),
    tot: date("tot"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("beschikbaarheid", t),
    foreignKey({
      name: "beschikbaarheid_speler_fk",
      columns: [t.clubId, t.spelerId],
      foreignColumns: [speler.clubId, speler.id],
    }).onDelete("cascade"),
    check("beschikbaarheid_soort", inLijst(t.soort, ONBESCHIKBAARHEID)),
    check("beschikbaarheid_periode", sql`${t.tot} is null or ${t.tot} >= ${t.van}`),
  ],
);

/**
 * 4.7 Teamlidmaatschap, met D3: een lidmaatschap wordt beëindigd, niet verwijderd.
 * seizoen_id volgt het team (samengestelde verwijzing), zodat "één vaste selectie per seizoen"
 * in de database kan worden afgedwongen.
 */
export const teamlidmaatschap = pgTable(
  "teamlidmaatschap",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    teamId: uuid("team_id").notNull(),
    seizoenId: uuid("seizoen_id").notNull(),
    spelerId: uuid("speler_id").notNull(),
    type: text("type").notNull().default("vast"),
    rugnummer: smallint("rugnummer"),
    begonnenOp: date("begonnen_op").notNull().default(sql`current_date`),
    beeindigdOp: date("beeindigd_op"),
    eindeReden: text("einde_reden"),
    ...technisch(),
  },
  (t) => [
    clubSleutel("teamlidmaatschap", t),
    foreignKey({
      name: "teamlidmaatschap_team_fk",
      columns: [t.clubId, t.teamId, t.seizoenId],
      foreignColumns: [team.clubId, team.id, team.seizoenId],
    }).onDelete("cascade"),
    foreignKey({
      name: "teamlidmaatschap_speler_fk",
      columns: [t.clubId, t.spelerId],
      foreignColumns: [speler.clubId, speler.id],
    }).onDelete("cascade"),
    uniqueIndex("teamlidmaatschap_een_vaste_selectie")
      .on(t.spelerId, t.seizoenId)
      .where(sql`${t.type} = 'vast' and ${t.beeindigdOp} is null`),
    uniqueIndex("teamlidmaatschap_een_keer_in_team")
      .on(t.teamId, t.spelerId)
      .where(sql`${t.beeindigdOp} is null`),
    uniqueIndex("teamlidmaatschap_rugnummer_uniek")
      .on(t.teamId, t.rugnummer)
      .where(sql`${t.beeindigdOp} is null and ${t.rugnummer} is not null`),
    index("teamlidmaatschap_speler").on(t.clubId, t.spelerId),
    check("teamlidmaatschap_type", inLijst(t.type, LIDMAATSCHAP_TYPE)),
    check(
      "teamlidmaatschap_rugnummer",
      sql`${t.rugnummer} between ${sql.raw(String(RUGNUMMER_MIN))} and ${sql.raw(String(RUGNUMMER_MAX))}`,
    ),
    check("teamlidmaatschap_einde_reden", inLijst(t.eindeReden, EINDE_REDEN)),
    check("teamlidmaatschap_einde_compleet", sql`(${t.beeindigdOp} is null) = (${t.eindeReden} is null)`),
    check("teamlidmaatschap_einde_na_begin", sql`${t.beeindigdOp} is null or ${t.beeindigdOp} >= ${t.begonnenOp}`),
  ],
);

/** S17 Spelers importeren: per club hooguit één import tegelijk; ongedaan maken binnen 24 uur. */
export const spelerimport = pgTable(
  "spelerimport",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    bestandsnaam: varchar("bestandsnaam", { length: 200 }).notNull(),
    status: text("status").notNull().default("concept"),
    /** Het bestand in de bucket (B7); leeg zodra het is verwijderd (na uitvoeren, of na 24 uur). */
    bestand: text("bestand"),
    /** Het seizoen voor de teams (stap 04). */
    seizoenId: uuid("seizoen_id"),
    /** Wie de import startte; de achtergrondtaak werkt namens dit staflid (logboek). */
    doorStaflidId: uuid("door_staflid_id"),
    aantalRegels: integer("aantal_regels").notNull().default(0),
    /** Keuzes uit de wizard bij "importeren": kolommen, teams en over te slaan regels. */
    keuzes: jsonb("keuzes"),
    /** Voortgang: het aantal verwerkte regels van het bestand. */
    verwerkt: integer("verwerkt").notNull().default(0),
    /** De achtergrondtaak die de import verwerkt, houdt hem tot dit tijdstip vast. */
    geclaimdTot: timestamp("geclaimd_tot", { withTimezone: true }),
    aantalNieuw: integer("aantal_nieuw").notNull().default(0),
    aantalBijgewerkt: integer("aantal_bijgewerkt").notNull().default(0),
    aantalFout: integer("aantal_fout").notNull().default(0),
    aantalOngewijzigd: integer("aantal_ongewijzigd").notNull().default(0),
    /** Foutregels voor de samenvatting: [{ regel, reden }]; verdwijnt met de import na 24 uur. */
    fouten: jsonb("fouten"),
    afgerondOp: timestamp("afgerond_op", { withTimezone: true }),
    ongedaanGemaaktOp: timestamp("ongedaan_gemaakt_op", { withTimezone: true }),
    ...technisch(),
  },
  (t) => [
    clubSleutel("spelerimport", t),
    uniqueIndex("spelerimport_een_tegelijk").on(t.clubId).where(sql`${t.status} = 'bezig'`),
    check("spelerimport_status", inLijst(t.status, IMPORT_STATUS)),
  ],
);

/**
 * Per geïmporteerde speler wat er is gebeurd, om de import ongedaan te kunnen maken.
 * Bevat persoonsgegevens; wordt na 24 uur door de nachtelijke taak opgeruimd.
 * Geen verwijzing naar speler: bij ongedaan maken worden nieuwe spelers verwijderd.
 */
export const spelerimportRegel = pgTable(
  "spelerimport_regel",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    importId: uuid("import_id").notNull(),
    spelerId: uuid("speler_id").notNull(),
    soort: text("soort").notNull(),
    oudeWaarden: jsonb("oude_waarden"),
    nieuweWaarden: jsonb("nieuwe_waarden").notNull(),
    ...technisch(),
  },
  (t) => [
    clubSleutel("spelerimport_regel", t),
    foreignKey({
      name: "spelerimport_regel_import_fk",
      columns: [t.clubId, t.importId],
      foreignColumns: [spelerimport.clubId, spelerimport.id],
    }).onDelete("cascade"),
    check("spelerimport_regel_soort", inLijst(t.soort, IMPORT_REGEL_SOORT)),
  ],
);
