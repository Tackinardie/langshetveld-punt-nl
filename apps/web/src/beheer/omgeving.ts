/**
 * De beheeromgeving van een club: account, clubcontext met rechten (API-08) en het gekozen seizoen.
 * Besluit V5: het seizoen staat alleen in het adres (?seizoen=2025-2026) als het niet het actieve is.
 */
import type { Actie, Clubcontext, ClubcontextAntwoord, IkAntwoord, SeizoenOverzicht } from "@langshetveld/shared";
import { createContext, useContext } from "react";
import { useSearchParams, type To } from "react-router";

export type Recht = "ja" | "bereik" | "nee" | "niet_in_versie";

export type Beheer = {
  ik: IkAntwoord;
  club: Clubcontext;
  context: ClubcontextAntwoord;
  seizoenen: SeizoenOverzicht[];
  /** Het seizoen dat alle schermen tonen. */
  seizoen: SeizoenOverzicht | null;
  /** Afgesloten seizoen: alles alleen-lezen. */
  alleenLezen: boolean;
  mag: (actie: Actie) => Recht;
};

export const BeheerContext = createContext<Beheer | null>(null);

export function useBeheer(): Beheer {
  const b = useContext(BeheerContext);
  if (!b) throw new Error("useBeheer buiten de beheeromgeving");
  return b;
}

/** Het actieve seizoen, of anders het nieuwste (bijvoorbeeld een nieuwe club met alleen een seizoen in voorbereiding). */
export function standaardSeizoen(seizoenen: SeizoenOverzicht[]): SeizoenOverzicht | null {
  return seizoenen.find((s) => s.status === "actief") ?? [...seizoenen].sort((a, b) => b.startdatum.localeCompare(a.startdatum))[0] ?? null;
}

export function gekozenSeizoen(seizoenen: SeizoenOverzicht[], naam: string | null): SeizoenOverzicht | null {
  return (naam && seizoenen.find((s) => s.naam === naam)) || standaardSeizoen(seizoenen);
}

/** Een link binnen beheer die het gekozen seizoen meeneemt. */
export function useBeheerLink() {
  const [zoek] = useSearchParams();
  const seizoen = zoek.get("seizoen");
  return (pad: string): To => {
    // Een pad mag zelf een query hebben, bijv. "/beheer/spelers?filter=zonder_team".
    const [pathname, query = ""] = pad.split("?");
    const z = new URLSearchParams(query);
    if (seizoen) z.set("seizoen", seizoen);
    const search = z.toString();
    return { pathname, search: search ? `?${search}` : "" };
  };
}

export const SEIZOEN_STATUS_LABEL = { in_voorbereiding: "In voorbereiding", actief: "Actief", afgesloten: "Afgesloten" } as const;
export const SEIZOEN_STATUS_KLASSE = { in_voorbereiding: " lhv-status--aandacht", actief: " lhv-status--succes", afgesloten: "" } as const;
