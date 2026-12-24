/** Regels voor de opstelling (C07): plaatsen, ruilen en van formatie wisselen, los van het scherm. */
import { FORMATIES, formatiePast, verschuif } from "@langshetveld/shared";
import type { Concept } from "./regels";

/** De gekozen formatie, of de standaard van de spelvorm zolang er niets is gekozen. */
export function formatieVan(c: Pick<Concept, "formatie">, spelvorm: number): string {
  if (c.formatie && formatiePast(c.formatie, spelvorm)) return c.formatie;
  return FORMATIES[spelvorm as keyof typeof FORMATIES][0];
}

/** De keuzes, met de huidige erbij als die van buiten de lijst komt. */
export function formatiekeuzes(huidig: string, spelvorm: number): string[] {
  const lijst = [...FORMATIES[spelvorm as keyof typeof FORMATIES]];
  return lijst.includes(huidig) ? lijst : [huidig, ...lijst];
}

/** Zet een speler op een vak, of met null bij de wissels. Is het vak bezet, dan ruilen de twee spelers. */
export function plaats(c: Concept, spelerId: string, vak: number | null, spelvorm: number): Concept {
  const speler = c.spelers.find((x) => x.spelerId === spelerId);
  if (!speler || speler.vak === vak) return c;
  const naar = (v: number | null) => ({ vak: v, basis: v !== null });
  return {
    ...c,
    formatie: formatieVan(c, spelvorm),
    spelers: c.spelers.map((x) => {
      if (x.spelerId === spelerId) return { ...x, ...naar(vak) };
      return vak !== null && x.vak === vak ? { ...x, ...naar(speler.vak) } : x;
    }),
  };
}

export function kiesFormatie(c: Concept, formatie: string, spelvorm: number): Concept {
  const huidig = formatieVan(c, spelvorm);
  if (formatie === huidig) return c;
  const nieuw = verschuif(huidig, formatie, c.spelers.flatMap((x) => (x.vak !== null ? [x.vak] : [])));
  return { ...c, formatie, spelers: c.spelers.map((x) => (x.vak !== null ? { ...x, vak: nieuw.get(x.vak) ?? null, basis: nieuw.has(x.vak) } : x)) };
}

/** Wat is aangetikt: een speler op het veld, een wisselspeler (vak null) of een lege plek (speler null). */
export type Tik = { spelerId: string | null; vak: number | null };

/** Tikken als alternatief voor slepen: eerst de speler en dan de plek, of andersom. */
export function tik(c: Concept, eerst: Tik | null, dan: Tik, spelvorm: number): { concept: Concept; keuze: Tik | null } {
  if (!eerst) return { concept: c, keuze: dan };
  if (eerst.spelerId === dan.spelerId && eerst.vak === dan.vak) return { concept: c, keuze: null };
  if (eerst.spelerId && dan.vak !== null) return { concept: plaats(c, eerst.spelerId, dan.vak, spelvorm), keuze: null };
  if (dan.spelerId && eerst.vak !== null) return { concept: plaats(c, dan.spelerId, eerst.vak, spelvorm), keuze: null };
  return { concept: c, keuze: dan }; // Twee wissels of twee lege plekken: de laatste telt.
}

/** Voornamen voor op het veld; bij dezelfde voornaam komt de eerste letter van de achternaam erbij. */
export function korteNamen(spelers: { spelerId: string; naam: string }[]): Map<string, string> {
  const voor = (naam: string) => naam.split(" ")[0]!;
  return new Map(
    spelers.map(({ spelerId, naam }) => {
      const dubbel = spelers.filter((x) => voor(x.naam) === voor(naam)).length > 1;
      const achter = naam.split(" ").slice(1).at(-1);
      return [spelerId, dubbel && achter ? `${voor(naam)} ${achter[0]}.` : voor(naam)];
    }),
  );
}

/** Voor lijsten: de korte naam, of de hele naam als twee spelers anders niet te onderscheiden zijn. */
export function lijstnamen(spelers: { spelerId: string; naam: string }[]): Map<string, string> {
  const kort = korteNamen(spelers);
  const aantal = (naam: string) => [...kort.values()].filter((n) => n === naam).length;
  return new Map(spelers.map(({ spelerId, naam }) => [spelerId, aantal(kort.get(spelerId)!) > 1 ? naam : kort.get(spelerId)!]));
}
