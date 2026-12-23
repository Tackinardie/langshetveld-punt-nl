/** MCP-koppeling (S36, docs/requirements/10-ai-koppeling.md): per club hoogstens één rij en één sleutel (M1), de voorstellen (S37) en de wijzigingen. */
import { AI_GELDIGHEID, AI_GELDIGHEID_STANDAARD, AI_NIVEAU, AI_VERVALREDEN, AI_VOORSTEL_STATUS } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { boolean, check, date, index, jsonb, pgTable, smallint, text, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { clubId, id, inLijst, technisch } from "./hulp.js";
import { club } from "./platform.js";

/**
 * Zonder rij staat de koppeling uit (MCP-BEH-01). Stafleden staan er zonder databaseverwijzing in, zoals in
 * het logboek: de rij blijft kloppen als het staflid wordt verwijderd.
 */
export const aiKoppeling = pgTable(
  "ai_koppeling",
  {
    clubId: clubId()
      .primaryKey()
      .references(() => club.id),
    aan: boolean("aan").notNull().default(false),
    /** MCP-BEH-02: wie wanneer welke versie van de tekst bevestigde. */
    akkoordOp: timestamp("akkoord_op", { withTimezone: true }),
    akkoordDoor: uuid("akkoord_door"),
    akkoordVersie: varchar("akkoord_versie", { length: 20 }),
    niveau: text("niveau").notNull().default("lezen"),
    geldigheidDagen: smallint("geldigheid_dagen").notNull().default(AI_GELDIGHEID_STANDAARD),
    /** MCP-SLE-01: alleen de hash. Leeg na verlopen, zodat de sleutel ook na langer instellen niet meer werkt. */
    sleutelHash: text("sleutel_hash"),
    sleutelGemaaktOp: timestamp("sleutel_gemaakt_op", { withTimezone: true }),
    sleutelGemaaktDoor: uuid("sleutel_gemaakt_door"),
    /** De laatste dag waarop de sleutel werkt, in Nederlandse tijd. */
    sleutelGeldigTot: date("sleutel_geldig_tot"),
    sleutelGebruiktOp: timestamp("sleutel_gebruikt_op", { withTimezone: true }),
    /** MCP-BEH-07: gezet door een trigger op staflid; leeg na vervangen of uitzetten. */
    vervangStaflidId: uuid("vervang_staflid_id"),
    vervangRol: text("vervang_rol"),
    vervangOp: timestamp("vervang_op", { withTimezone: true }),
    ...technisch(),
  },
  (t) => [
    unique("ai_koppeling_sleutel_uniek").on(t.sleutelHash),
    check("ai_koppeling_niveau", inLijst(t.niveau, AI_NIVEAU)),
    check("ai_koppeling_geldigheid", inLijst(t.geldigheidDagen, AI_GELDIGHEID)),
    check("ai_koppeling_aan_met_akkoord", sql`not ${t.aan} or (${t.akkoordOp} is not null and ${t.akkoordVersie} is not null)`),
    check("ai_koppeling_sleutel_alleen_aan", sql`${t.sleutelHash} is null or (${t.aan} and ${t.sleutelGemaaktOp} is not null and ${t.sleutelGeldigTot} is not null)`),
    check("ai_koppeling_vervang", sql`(${t.vervangStaflidId} is null) = (${t.vervangRol} is null) and (${t.vervangStaflidId} is null) = (${t.vervangOp} is null)`),
  ],
);

/**
 * MCP-VST: een voorstel bewaart de aanroep (handeling met invoer) en wat de clubbeheerder ziet (inhoud). Goedkeuren
 * voert dezelfde handeling alsnog uit. Namen van spelers staan niet in de inhoud, alleen hun id; velden die zelf
 * een naam bevatten (speler toevoegen of wijzigen) gaan met de rest weg bij wissen (MCP-VST-04, MCP-PRV-02).
 */
export const aiVoorstel = pgTable(
  "ai_voorstel",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    handeling: varchar("handeling", { length: 64 }).notNull(),
    /** Zonder persoonsgegevens: "8 spelers in een team zetten". */
    titel: varchar("titel", { length: 200 }).notNull(),
    invoer: jsonb("invoer"),
    inhoud: jsonb("inhoud"),
    /** De spelers in het voorstel, voor inzage en anonimiseren. */
    spelerIds: uuid("speler_ids").array().notNull().default(sql`'{}'`),
    status: text("status").notNull().default("open"),
    vervalreden: text("vervalreden"),
    vervaltOp: timestamp("vervalt_op", { withTimezone: true }).notNull(),
    afgehandeldOp: timestamp("afgehandeld_op", { withTimezone: true }),
    afgehandeldDoor: uuid("afgehandeld_door"),
    ...technisch(),
  },
  (t) => [
    index("ai_voorstel_club_status").on(t.clubId, t.status),
    check("ai_voorstel_status", inLijst(t.status, AI_VOORSTEL_STATUS)),
    check("ai_voorstel_vervalreden", inLijst(t.vervalreden, AI_VERVALREDEN)),
    check("ai_voorstel_vervallen", sql`(${t.status} = 'vervallen') = (${t.vervalreden} is not null)`),
    check("ai_voorstel_afgehandeld", sql`(${t.status} = 'open') = (${t.afgehandeldOp} is null)`),
    check("ai_voorstel_beoordeeld", sql`(${t.status} in ('goedgekeurd', 'afgewezen')) = (${t.afgehandeldDoor} is not null)`),
    check("ai_voorstel_open_met_inhoud", sql`${t.status} <> 'open' or (${t.invoer} is not null and ${t.inhoud} is not null)`),
  ],
);

/**
 * Elke wijzigende aanroep met de clubsleutel, 24 uur bewaard: voor het herhaalkenmerk (MCP-GEB-08) en om de
 * directe wijzigingen in een uur te tellen (MCP-VST-06). Het antwoord staat er alleen in bij een herhaalkenmerk.
 */
export const aiWijziging = pgTable(
  "ai_wijziging",
  {
    id: id(),
    clubId: clubId().references(() => club.id),
    direct: boolean("direct").notNull(),
    herhaalkenmerk: varchar("herhaalkenmerk", { length: 100 }),
    /** Versleuteld kenmerk van de handeling en de invoer: hetzelfde herhaalkenmerk hoort bij dezelfde aanroep. */
    aanroep: text("aanroep").notNull(),
    antwoord: jsonb("antwoord"),
    spelerIds: uuid("speler_ids").array().notNull().default(sql`'{}'`),
    aangemaaktOp: timestamp("aangemaakt_op", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("ai_wijziging_herhaalkenmerk_uniek").on(t.clubId, t.herhaalkenmerk),
    index("ai_wijziging_club_tijd").on(t.clubId, t.aangemaaktOp),
  ],
);
