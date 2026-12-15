/** 4.3: deelvelden krijgen automatisch een letter (2A, 2B, …), volgens de opdeling van het veld. */
import type { DEELVELD, OPDELING } from "./keuzelijsten.js";

type Deelveld = (typeof DEELVELD)[number];
type Opdeling = (typeof OPDELING)[number];

export function deelveldletters(opdeling: Opdeling): Deelveld[] {
  if (opdeling === "helften") return ["A", "B"];
  if (opdeling === "kwarten") return ["A", "B", "C", "D"];
  return [];
}

/** "Veld 2" met letter A heet 2A; een veld zonder nummer, bijvoorbeeld "Hoofdveld", heet "Hoofdveld A". */
export function deelveldnaam(veldnaam: string, letter: Deelveld): string {
  const nummer = /(\d+)\s*$/.exec(veldnaam);
  return nummer ? `${nummer[1]}${letter}` : `${veldnaam} ${letter}`;
}

/** Past een deelveld bij de opdeling van het veld? (A–B bij helften, A–D bij kwarten) */
export function deelveldPast(opdeling: Opdeling, letter: Deelveld | null): boolean {
  return letter === null || deelveldletters(opdeling).includes(letter);
}
