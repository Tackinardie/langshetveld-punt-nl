/**
 * Inlogblokkade (S01 en besluit A4). Pure rekenregels; de pogingen komen uit de tabel inlogpoging.
 *
 * - Na 5 mislukte pogingen binnen 15 minuten volgt een wachttijd: 1, 5, 15 en daarna steeds 60 minuten.
 * - Foute wachtwoorden, tweestapscodes en herstelcodes tellen allemaal mee.
 * - Een geslaagde poging (ook een nieuw wachtwoord via de herstellink) zet alles terug.
 * - Na 24 uur zonder mislukte poging begint de oplopende wachttijd opnieuw bij 1 minuut.
 * - Pogingen tijdens een blokkade worden niet gecontroleerd en niet vastgelegd.
 */
export const POGINGEN_PER_REEKS = 5;
export const REEKS_VENSTER_MS = 15 * 60 * 1000;
export const WACHTTIJDEN_MINUTEN = [1, 5, 15, 60] as const;
export const OPNIEUW_NA_MS = 24 * 60 * 60 * 1000;
/** Hoe ver terug de pogingen moeten worden opgehaald om de stand te berekenen. */
export const TERUGKIJKEN_MS = 48 * 60 * 60 * 1000;

/** A4 punt 5: per IP-adres. */
export const IP_MAX_FOUTEN_PER_UUR = 50;
export const IP_VENSTER_MS = 60 * 60 * 1000;

export type Poging = { tijd: Date; gelukt: boolean };

export type Stand = {
  /** Tot wanneer inloggen met dit e-mailadres geblokkeerd is; null als dat niet zo is. */
  geblokkeerdTot: Date | null;
  /** Aantal pogingen dat nog over is in de lopende reeks van 15 minuten. */
  resterend: number;
};

export function berekenStand(pogingen: readonly Poging[], nu: Date): Stand {
  const gesorteerd = [...pogingen].sort((a, b) => a.tijd.getTime() - b.tijd.getTime());
  let niveau = 0;
  let reeks: number[] = [];
  let geblokkeerdTot: number | null = null;
  let vorige: number | null = null;

  for (const p of gesorteerd) {
    const t = p.tijd.getTime();
    if (p.gelukt) {
      niveau = 0;
      reeks = [];
      geblokkeerdTot = null;
      vorige = null;
      continue;
    }
    if (vorige !== null && t - vorige >= OPNIEUW_NA_MS) {
      niveau = 0;
      reeks = [];
    }
    reeks = reeks.filter((r) => t - r < REEKS_VENSTER_MS);
    reeks.push(t);
    if (reeks.length >= POGINGEN_PER_REEKS) {
      niveau += 1;
      const minuten = WACHTTIJDEN_MINUTEN[Math.min(niveau, WACHTTIJDEN_MINUTEN.length) - 1]!;
      geblokkeerdTot = t + minuten * 60 * 1000;
      reeks = [];
    }
    vorige = t;
  }

  const n = nu.getTime();
  const lopend = reeks.filter((r) => n - r < REEKS_VENSTER_MS).length;
  return {
    geblokkeerdTot: geblokkeerdTot !== null && geblokkeerdTot > n ? new Date(geblokkeerdTot) : null,
    resterend: POGINGEN_PER_REEKS - lopend,
  };
}

/**
 * A4 punt 5: meer dan 50 mislukte pogingen in een uur vanaf één IP-adres (over alle e-mailadressen)
 * blokkeert dat IP-adres tot een uur na de laatste daarvan. `fouten` zijn de tijden van mislukte pogingen.
 */
export function ipGeblokkeerdTot(fouten: readonly Date[], nu: Date): Date | null {
  const n = nu.getTime();
  const binnenUur = fouten.map((f) => f.getTime()).filter((t) => n - t < IP_VENSTER_MS);
  if (binnenUur.length < IP_MAX_FOUTEN_PER_UUR) return null;
  return new Date(Math.max(...binnenUur) + IP_VENSTER_MS);
}
