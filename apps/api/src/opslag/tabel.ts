/**
 * Importbestanden lezen (S17, B7): CSV met herkenning van scheidingsteken en tekenset, of Excel (.xlsx).
 * De eerste regel bevat de kolomnamen; lege regels tellen niet mee, maar houden hun regelnummer.
 */
import { IMPORT_MAX_REGELS } from "@langshetveld/shared";
import ExcelJS from "exceljs";
import { ApiFout } from "../api/fout.js";

export type Tabel = { kolommen: string[]; regels: { regel: number; cellen: string[] }[]; soort: "csv" | "xlsx" };

const MAX_KOLOMMEN = 200;
/** Een .xlsx is een zip-bestand; uitgepakt groter dan dit weigeren we (bescherming tegen een zipbom). */
const MAX_UITGEPAKT = 60 * 1024 * 1024;

const onleesbaar = (melding: string) => new ApiFout(422, "bestand_onleesbaar", { melding });

export async function leesTabel(inhoud: Buffer): Promise<Tabel> {
  const isZip = inhoud.length > 4 && inhoud.readUInt32LE(0) === 0x04034b50;
  const tabel = isZip ? await leesXlsx(inhoud) : leesCsv(inhoud);
  if (tabel.kolommen.every((k) => !k)) throw onleesbaar("De eerste regel bevat geen kolomnamen. Zet de kolomnamen op de eerste regel en upload het bestand opnieuw.");
  if (tabel.regels.length === 0) throw onleesbaar("Het bestand bevat geen spelers onder de kolomnamen.");
  if (tabel.regels.length > IMPORT_MAX_REGELS) {
    throw new ApiFout(422, "te_veel_regels", {
      melding: `Het bestand heeft ${tabel.regels.length} regels; het maximum is ${IMPORT_MAX_REGELS}. Splits het bestand en importeer de delen na elkaar. Er is niets ingelezen.`,
    });
  }
  return tabel;
}

// --- CSV --------------------------------------------------------------------------------------------

/** UTF-8 (met of zonder BOM), UTF-16 met BOM, anders Windows-1252 (Excel op Windows). */
export function decodeer(inhoud: Buffer): string {
  if (inhoud[0] === 0xef && inhoud[1] === 0xbb && inhoud[2] === 0xbf) return inhoud.subarray(3).toString("utf8");
  if (inhoud[0] === 0xff && inhoud[1] === 0xfe) return new TextDecoder("utf-16le").decode(inhoud.subarray(2));
  if (inhoud[0] === 0xfe && inhoud[1] === 0xff) return new TextDecoder("utf-16be").decode(inhoud.subarray(2));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(inhoud);
  } catch {
    return new TextDecoder("windows-1252").decode(inhoud);
  }
}

/** Het scheidingsteken dat in de kopregel (buiten aanhalingstekens) het vaakst voorkomt. */
export function herkenScheidingsteken(tekst: string): string {
  const tellers: Record<string, number> = { ";": 0, ",": 0, "\t": 0, "|": 0 };
  let binnen = false;
  for (const t of tekst) {
    if (t === '"') binnen = !binnen;
    else if (!binnen && (t === "\n" || t === "\r")) break;
    else if (!binnen && t in tellers) tellers[t]!++;
  }
  const [teken, aantal] = Object.entries(tellers).sort((a, b) => b[1] - a[1])[0]!;
  return aantal > 0 ? teken : ";";
}

/** RFC 4180: velden tussen aanhalingstekens mogen het scheidingsteken, regeleinden en "" bevatten. */
function splitsCsv(tekst: string, scheiding: string): string[][] {
  const records: string[][] = [];
  let record: string[] = [];
  let veld = "";
  let binnen = false;
  for (let i = 0; i < tekst.length; i++) {
    const t = tekst[i]!;
    if (binnen) {
      if (t === '"') {
        if (tekst[i + 1] === '"') {
          veld += '"';
          i++;
        } else binnen = false;
      } else veld += t;
    } else if (t === '"' && veld === "") binnen = true;
    else if (t === scheiding) {
      record.push(veld);
      veld = "";
    } else if (t === "\n" || t === "\r") {
      if (t === "\r" && tekst[i + 1] === "\n") i++;
      record.push(veld);
      records.push(record);
      record = [];
      veld = "";
      if (records.length > IMPORT_MAX_REGELS + 1000) break;
    } else veld += t;
  }
  if (veld !== "" || record.length) {
    record.push(veld);
    records.push(record);
  }
  return records;
}

function leesCsv(inhoud: Buffer): Tabel {
  const tekst = decodeer(inhoud);
  // Een bestand met nultekens is geen tekst (bijv. een oud .xls of een afbeelding).
  if (tekst.includes("\u0000")) throw onleesbaar("Dit is geen CSV- of Excel-bestand (.xlsx). Sla het bestand op als CSV of .xlsx en upload het opnieuw.");
  const records = splitsCsv(tekst, herkenScheidingsteken(tekst));
  const [kop = [], ...rest] = records;
  return {
    soort: "csv",
    kolommen: kop.slice(0, MAX_KOLOMMEN).map((k) => k.trim()),
    regels: rest
      .map((cellen, i) => ({ regel: i + 2, cellen: cellen.slice(0, MAX_KOLOMMEN) }))
      .filter((r) => r.cellen.some((c) => c.trim() !== "")),
  };
}

// --- Excel (.xlsx) ----------------------------------------------------------------------------------

/** Telt de uitgepakte grootte uit de centrale map van het zip-bestand, zonder iets uit te pakken. */
export function uitgepakteGrootte(zip: Buffer): number {
  const zoekVanaf = Math.max(0, zip.length - 22 - 65535);
  let eocd = -1;
  for (let i = zip.length - 22; i >= zoekVanaf; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return Number.POSITIVE_INFINITY;
  const aantal = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  let totaal = 0;
  for (let n = 0; n < aantal; n++) {
    if (p + 46 > zip.length || zip.readUInt32LE(p) !== 0x02014b50) return Number.POSITIVE_INFINITY;
    totaal += zip.readUInt32LE(p + 24);
    p += 46 + zip.readUInt16LE(p + 28) + zip.readUInt16LE(p + 30) + zip.readUInt16LE(p + 32);
  }
  return totaal;
}

function celtekst(waarde: ExcelJS.CellValue): string {
  if (waarde === null || waarde === undefined) return "";
  if (waarde instanceof Date) return waarde.toISOString().slice(0, 10);
  if (typeof waarde === "object") {
    if ("richText" in waarde) return waarde.richText.map((r) => r.text).join("");
    if ("result" in waarde) return celtekst(waarde.result as ExcelJS.CellValue);
    if ("text" in waarde) return String(waarde.text);
    if ("error" in waarde) return "";
    return "";
  }
  return String(waarde);
}

async function leesXlsx(inhoud: Buffer): Promise<Tabel> {
  if (uitgepakteGrootte(inhoud) > MAX_UITGEPAKT) throw onleesbaar("Dit Excel-bestand is te groot of beschadigd. Sla het op als CSV en upload het opnieuw.");
  const boek = new ExcelJS.Workbook();
  try {
    await boek.xlsx.load(inhoud as unknown as ArrayBuffer);
  } catch {
    throw onleesbaar("Dit Excel-bestand kan niet worden gelezen. Sla het opnieuw op als .xlsx of als CSV en upload het opnieuw.");
  }
  const blad = boek.worksheets[0];
  if (!blad) throw onleesbaar("Dit Excel-bestand heeft geen werkblad.");
  const kolommen: string[] = [];
  const regels: Tabel["regels"] = [];
  let kopGevonden = false;
  // De eerste gevulde rij bevat de kolomnamen.
  blad.eachRow({ includeEmpty: false }, (rij, nummer) => {
    const cellen: string[] = [];
    rij.eachCell({ includeEmpty: true }, (cel, kolom) => {
      if (kolom <= MAX_KOLOMMEN) cellen[kolom - 1] = celtekst(cel.value);
    });
    const vol = Array.from(cellen, (c) => c ?? "");
    if (!kopGevonden) {
      kopGevonden = true;
      kolommen.push(...vol.map((k) => k.trim()));
    } else if (vol.some((c) => c.trim() !== "")) regels.push({ regel: nummer, cellen: vol });
  });
  return { soort: "xlsx", kolommen, regels };
}
