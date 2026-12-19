/**
 * Hoofdmenu van de beheermodule (fase 1, hoofdstuk 3): acht hoofdmenu's, zichtbaar per recht
 * (hoofdstuk 5). Een functie buiten de versie van de club toont een slotje (API-08).
 */
import type { Actie } from "@langshetveld/shared";
import {
  IconCalendar,
  IconChartBar,
  IconHome,
  IconLock,
  IconShield,
  IconShirtSport,
  IconUsers,
  IconUserStar,
  type Icon,
} from "@tabler/icons-react";
import type { Recht } from "./omgeving";

export type Menuitem = {
  nr: string;
  label: string;
  /** Volledige naam voor paginakop en documenttitel. */
  titel: string;
  pad: string;
  icoon: Icon;
  /** Het item staat er als een van deze acties niet "nee" is. */
  acties: Actie[];
  /** Het deel van stap 5 waarin het scherm komt. */
  deel: number;
};

export const HOOFDMENU: Menuitem[] = [
  { nr: "01", label: "Overzicht", titel: "Overzicht", pad: "/beheer", icoon: IconHome, acties: ["overzicht.inzien"], deel: 2 },
  { nr: "02", label: "Spelers", titel: "Spelers", pad: "/beheer/spelers", icoon: IconUsers, acties: ["speler.inzien"], deel: 5 },
  { nr: "03", label: "Teams", titel: "Teams", pad: "/beheer/teams", icoon: IconShirtSport, acties: ["team.inzien"], deel: 4 },
  { nr: "04", label: "Analyse", titel: "Analyse", pad: "/beheer/analyse", icoon: IconChartBar, acties: ["analyse.inzien"], deel: 8 },
  { nr: "05", label: "Seizoenen", titel: "Seizoenen", pad: "/beheer/seizoenen", icoon: IconCalendar, acties: ["seizoen.beheren"], deel: 3 },
  { nr: "06", label: "Staf", titel: "Staf", pad: "/beheer/staf", icoon: IconUserStar, acties: ["staf.inzien"], deel: 6 },
  { nr: "07", label: "Club", titel: "Club", pad: "/beheer/club", icoon: IconShield, acties: ["club.inzien", "spelvorm.inzien"], deel: 2 },
  { nr: "08", label: "Privacy", titel: "Privacy en logboek", pad: "/beheer/privacy", icoon: IconLock, acties: ["logboek.inzien"], deel: 7 },
];

/** "ja"/"bereik" → zichtbaar; alleen "niet_in_versie" → zichtbaar met slot; anders verborgen. */
export function menustand(item: Menuitem, mag: (a: Actie) => Recht): "open" | "slot" | "verborgen" {
  const rechten = item.acties.map(mag);
  if (rechten.some((r) => r === "ja" || r === "bereik")) return "open";
  if (rechten.some((r) => r === "niet_in_versie")) return "slot";
  return "verborgen";
}
