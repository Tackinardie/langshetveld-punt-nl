/**
 * Afbeeldingen controleren en verwerken (besluit B6). De API kijkt naar de inhoud, niet naar de naam of het
 * opgegeven type; alles gaat opnieuw door sharp, zodat er nooit een onbewerkt bestand in de bucket komt.
 * sharp neemt geen metadata (GPS, camera) mee, tenzij daarom gevraagd wordt (B6b).
 */
import type { Uitsnede } from "@langshetveld/shared";
import sharp from "sharp";
import { veldFout } from "../api/fout.js";

export type Beeldsoort = "png" | "jpeg" | "svg";

/** Grootste afbeelding die sharp mag openen: 40 miljoen pixels (bijv. 8000 × 5000). */
const MAX_PIXELS = 40_000_000;

/** Het echte type aan de hand van de eerste bytes. */
export function herkenBeeld(inhoud: Buffer): Beeldsoort | null {
  if (inhoud.length >= 8 && inhoud.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "png";
  if (inhoud.length >= 3 && inhoud[0] === 0xff && inhoud[1] === 0xd8 && inhoud[2] === 0xff) return "jpeg";
  const begin = inhoud.subarray(0, 1024).toString("utf8").replace(/^﻿/, "").trimStart();
  if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(begin)) return "svg";
  return null;
}

/**
 * Een SVG wordt omgezet naar PNG (B6d). Verwijzingen naar andere bestanden en entiteiten worden geweigerd,
 * zodat het omzetten nooit iets van buiten de SVG kan ophalen.
 */
function controleerSvg(inhoud: Buffer): void {
  const tekst = inhoud.toString("utf8");
  const extern =
    /<!DOCTYPE|<!ENTITY|<xi:include|<script|<foreignObject/i.test(tekst) ||
    /\b(?:xlink:)?href\s*=\s*["']\s*(?!#|data:image\/(?:png|jpeg);)/i.test(tekst) ||
    /url\(\s*["']?\s*(?!#)/i.test(tekst) ||
    /@import/i.test(tekst);
  if (extern) throw veldFout("bestand", "ongeldig_bestand", "Dit SVG-bestand verwijst naar andere bestanden. Sla het op zonder koppelingen of kies een PNG.");
}

function ongeldig(soorten: string): never {
  throw veldFout("bestand", "ongeldig_bestand", `Kies een afbeelding als ${soorten}.`);
}

/** Opent het bestand, draait het volgens de EXIF-stand en snijdt het vierkant bij. */
async function vierkant(inhoud: Buffer, soort: Beeldsoort, maat: number, uitsnede?: Uitsnede) {
  let invoer = inhoud;
  if (soort === "svg") {
    controleerSvg(inhoud);
    // Een SVG eerst groot genoeg tekenen, zodat het logo scherp blijft.
    const meta = await sharp(inhoud, { limitInputPixels: MAX_PIXELS }).metadata();
    const kleinste = Math.max(1, Math.min(meta.width ?? maat, meta.height ?? maat));
    const dichtheid = Math.min(2400, Math.max(72, Math.ceil((72 * maat * 2) / kleinste)));
    invoer = await sharp(inhoud, { density: dichtheid, limitInputPixels: MAX_PIXELS }).png().toBuffer();
  }
  const gedraaid = await sharp(invoer, { limitInputPixels: MAX_PIXELS, failOn: "error" }).rotate().toBuffer({
    resolveWithObject: true,
  });
  const { width: b, height: h } = gedraaid.info;
  let vak: { left: number; top: number; width: number; height: number };
  if (uitsnede) {
    if (uitsnede.x + uitsnede.grootte > b || uitsnede.y + uitsnede.grootte > h) {
      throw veldFout("uitsnede", "buiten_afbeelding", "Het uitsnedevak valt buiten de afbeelding.");
    }
    vak = { left: uitsnede.x, top: uitsnede.y, width: uitsnede.grootte, height: uitsnede.grootte };
  } else {
    // Zonder uitsnede: het grootste vierkant in het midden.
    const z = Math.min(b, h);
    vak = { left: Math.floor((b - z) / 2), top: Math.floor((h - z) / 2), width: z, height: z };
  }
  return sharp(gedraaid.data).extract(vak).resize(maat, maat, { fit: "fill" });
}

async function veilig<T>(werk: () => Promise<T>, soorten: string): Promise<T> {
  try {
    return await werk();
  } catch (fout) {
    if ((fout as { status?: number }).status) throw fout;
    // sharp kan het bestand niet lezen: beschadigd of geen echte afbeelding.
    return ongeldig(soorten);
  }
}

export type Beeld = { inhoud: Buffer; type: "image/png" | "image/jpeg"; extensie: "png" | "jpg" };

/** Clublogo (S30): PNG, JPG of SVG; 512 × 512 px. Doorzichtigheid blijft bewaard, daarom altijd PNG. */
export async function verwerkLogo(inhoud: Buffer, uitsnede?: Uitsnede): Promise<Beeld> {
  const soort = herkenBeeld(inhoud);
  if (!soort) ongeldig("PNG, JPG of SVG");
  return veilig(async () => {
    const beeld = await vierkant(inhoud, soort, 512, uitsnede);
    return { inhoud: await beeld.png({ compressionLevel: 9 }).toBuffer(), type: "image/png", extensie: "png" };
  }, "PNG, JPG of SVG");
}

/** Het opgeslagen clublogo klein voor in een e-mail (B6e): 44 px op het scherm, drie keer zo groot voor scherpe schermen. */
export async function logoVoorMail(inhoud: Buffer): Promise<Buffer> {
  return sharp(inhoud, { limitInputPixels: MAX_PIXELS }).resize(132, 132, { fit: "inside" }).png({ compressionLevel: 9 }).toBuffer();
}

/** Profielfoto: PNG of JPG; 400 × 400 px, in zwart-wit (B6c). */
export async function verwerkProfielfoto(inhoud: Buffer, uitsnede?: Uitsnede): Promise<Beeld> {
  const soort = herkenBeeld(inhoud);
  if (soort !== "png" && soort !== "jpeg") ongeldig("PNG of JPG");
  return veilig(async () => {
    const beeld = await vierkant(inhoud, soort, 400, uitsnede);
    return {
      inhoud: await beeld.flatten({ background: "#ffffff" }).grayscale().toColourspace("b-w").jpeg({ quality: 85, mozjpeg: true }).toBuffer(),
      type: "image/jpeg",
      extensie: "jpg",
    };
  }, "PNG of JPG");
}

/** Achtergrond van de plattegrond (S08): PNG of JPG; maximaal 2.400 px breed, het type blijft gelijk. */
export async function verwerkPlattegrond(inhoud: Buffer): Promise<Beeld> {
  const soort = herkenBeeld(inhoud);
  if (soort !== "png" && soort !== "jpeg") ongeldig("PNG of JPG");
  return veilig(async () => {
    const beeld = sharp(inhoud, { limitInputPixels: MAX_PIXELS, failOn: "error" })
      .rotate()
      .resize({ width: 2400, withoutEnlargement: true });
    return soort === "png"
      ? { inhoud: await beeld.png({ compressionLevel: 9 }).toBuffer(), type: "image/png", extensie: "png" }
      : { inhoud: await beeld.jpeg({ quality: 85, mozjpeg: true }).toBuffer(), type: "image/jpeg", extensie: "jpg" };
  }, "PNG of JPG");
}
