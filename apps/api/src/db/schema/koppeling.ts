/** MCP-koppeling (S36, docs/requirements/10-ai-koppeling.md): per club hoogstens één rij en één sleutel (M1). */
import { AI_GELDIGHEID, AI_GELDIGHEID_STANDAARD, AI_NIVEAU } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { boolean, check, date, pgTable, smallint, text, timestamp, unique, uuid, varchar } from "drizzle-orm/pg-core";
import { clubId, inLijst, technisch } from "./hulp.js";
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
