/**
 * Clubkleuren en clublogo (fase 1, 2.2). Een club overschrijft alleen kleur-1..3 en op-kleur-1..3.
 * De tekstkleur op een clubkleur kiest het systeem; haalt een kleur geen 4,5:1, dan geldt voor die
 * kleur het standaardpalet.
 */
import { STANDAARDKLEUREN, tekstOpKleur } from "@langshetveld/shared";
import type { CSSProperties } from "react";

type Kleuren = { kleur1: string | null; kleur2: string | null; kleur3: string | null };

export function clubkleuren(club: Kleuren | null | undefined): CSSProperties {
  if (!club) return {};
  const stijl: Record<string, string> = {};
  (["kleur1", "kleur2", "kleur3"] as const).forEach((k, i) => {
    const hex = club[k];
    if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    const t = tekstOpKleur(hex);
    const kleur = t.voldoende ? hex : STANDAARDKLEUREN[k];
    stijl[`--kleur-${i + 1}`] = kleur;
    stijl[`--op-kleur-${i + 1}`] = tekstOpKleur(kleur).tekst;
  });
  return stijl as CSSProperties;
}

/** Achterdelen van samengestelde plaats- en clubnamen, voor initialen als "WK" bij Waterkant. */
const ACHTERDEEL = /(kant|veld|wijk|dijk|burg|berg|dam|hoven|horst|meer|oord|laan|stad|sloot|vliet|woude|zijl|recht)$/i;

/** Twee letters voor het logo zonder afbeelding: "v.v. De Waterkant" → "WK", "VV Rietveld" → "RV". */
export function initialen(naam: string, korteNaam?: string | null): string {
  const woorden = (korteNaam || naam)
    .split(/\s+/)
    .filter((w) => w && !/^(v\.?v\.?|s\.?v\.?|r\.?k\.?|c\.?v\.?|de|het|fc|vv|sv)$/i.test(w));
  const bron = woorden.length ? woorden : naam.split(/\s+/).filter(Boolean);
  if (bron.length > 1) return (bron[0]![0]! + bron[1]![0]!).toUpperCase();
  const w = bron[0] ?? "?";
  const deel = w.match(ACHTERDEEL);
  return (w[0]! + (deel && deel.index! > 1 ? deel[1]![0]! : (w[1] ?? ""))).toUpperCase();
}

export function Clublogo({ naam, korteNaam, logo }: { naam: string; korteNaam?: string | null; logo?: string | null }) {
  return (
    <span className="lhv-clublogo" aria-hidden="true">
      {logo ? <img src={logo} alt="" /> : initialen(naam, korteNaam)}
    </span>
  );
}
