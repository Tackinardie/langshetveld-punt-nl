import { sql, type SQL } from "drizzle-orm";
import {
  boolean,
  check,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import {
  PERIODES,
  SPELVORM,
  VELDAFMETING,
  WISSELREGEL,
  MINUTEN_PER_PERIODE_MAX,
  MINUTEN_PER_PERIODE_MIN,
} from "@langshetveld/shared";

/** D10a: elke regel krijgt een UUID versie 7, aangemaakt door de database (of door de app zelf). */
export const id = () => uuid("id").primaryKey().default(sql`uuid_v7()`);

/**
 * Hoofdstuk 4: technische velden op elk object. De trigger zet_technische_velden vult
 * "door" met het staflid (clubtabellen) of het account (platformtabellen) uit de context (D10g).
 */
export const technisch = () => ({
  aangemaaktOp: timestamp("aangemaakt_op", { withTimezone: true }).notNull().defaultNow(),
  aangemaaktDoor: uuid("aangemaakt_door"),
  gewijzigdOp: timestamp("gewijzigd_op", { withTimezone: true }).notNull().defaultNow(),
  gewijzigdDoor: uuid("gewijzigd_door"),
});

/** D10c: club_id op elke clubtabel. De verwijzing naar club wordt per tabel gelegd. */
export const clubId = () => uuid("club_id").notNull();

/** D10c: (club_id, id) is uniek, zodat andere tabellen via beide kolommen kunnen verwijzen. */
export const clubSleutel = (naam: string, t: { clubId: AnyPgColumn; id: AnyPgColumn }) =>
  unique(`${naam}_club_id_id_uniek`).on(t.clubId, t.id);

function waarde(w: string | number): string {
  return typeof w === "number" ? String(w) : `'${w.replaceAll("'", "''")}'`;
}

/** D10h: CHECK op een keuzelijst uit packages/shared. */
export function inLijst(kolom: AnyPgColumn, lijst: readonly (string | number)[]): SQL {
  return sql`${kolom} in (${sql.raw(lijst.map(waarde).join(", "))})`;
}

/** D10h: CHECK dat een tekstlijst (text[]) alleen waarden uit een keuzelijst bevat. */
export function deelVan(kolom: AnyPgColumn, lijst: readonly string[]): SQL {
  return sql`${kolom} <@ array[${sql.raw(lijst.map(waarde).join(", "))}]::text[]`;
}

/** 4.10: de velden van een spelvorm; gedeeld door KNVB-standaard, club en team. */
export const spelvormKolommen = () => ({
  spelvorm: smallint("spelvorm").notNull(),
  periodes: smallint("periodes").notNull(),
  minutenPerPeriode: smallint("minuten_per_periode").notNull(),
  timeOut: boolean("time_out").notNull(),
  wisselregel: text("wisselregel").notNull(),
  maxWissels: smallint("max_wissels"),
  veldafmeting: text("veldafmeting").notNull(),
});

type SpelvormKolommen = {
  spelvorm: AnyPgColumn;
  periodes: AnyPgColumn;
  minutenPerPeriode: AnyPgColumn;
  wisselregel: AnyPgColumn;
  maxWissels: AnyPgColumn;
  veldafmeting: AnyPgColumn;
};

/** 4.10: controles op de spelvormvelden. */
export const spelvormChecks = (naam: string, t: SpelvormKolommen) => [
  check(`${naam}_spelvorm`, inLijst(t.spelvorm, SPELVORM)),
  check(`${naam}_periodes`, inLijst(t.periodes, PERIODES)),
  check(
    `${naam}_minuten`,
    sql`${t.minutenPerPeriode} between ${sql.raw(String(MINUTEN_PER_PERIODE_MIN))} and ${sql.raw(String(MINUTEN_PER_PERIODE_MAX))}`,
  ),
  check(`${naam}_wisselregel`, inLijst(t.wisselregel, WISSELREGEL)),
  check(`${naam}_max_wissels`, sql`(${t.wisselregel} = 'maximaal') = (${t.maxWissels} is not null)`),
  check(`${naam}_veldafmeting`, inLijst(t.veldafmeting, VELDAFMETING)),
];
