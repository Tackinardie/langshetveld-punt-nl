/**
 * De ingelogde gebruiker en de gekozen werkplek.
 *
 * Besluit V4: de club staat niet in het adres, maar geldt per tabblad (sessionStorage). Bij een
 * nieuw tabblad geldt de laatste keuze van het account (A8g). Platformbeheer en een club zijn nooit
 * tegelijk open in hetzelfde tabblad (BEH-ID-11).
 */
import type { Clubcontext, IkAntwoord } from "@langshetveld/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { api, ApiFout } from "../api/client";

/** Een club (met de werkplek bij de gekozen rol, S05, en in de coach-app het team) of platformbeheer. */
export type Keuze = { staflidId: string; werkplek?: "beheer" | "coach_app"; teamId?: string } | { platform: true };

export const IK_SLEUTEL = ["ik"] as const;

/** Het eigen account, of null als je niet bent ingelogd. */
export function useIk() {
  return useQuery({
    queryKey: IK_SLEUTEL,
    queryFn: async () => {
      try {
        return await api<IkAntwoord>("/v1/auth/ik");
      } catch (e) {
        if (e instanceof ApiFout && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 60_000,
  });
}

/** Opnieuw ophalen na inloggen, uitloggen of een wijziging van het account. */
export function useVerversIk() {
  const qc = useQueryClient();
  return useCallback(async () => {
    await qc.invalidateQueries({ queryKey: IK_SLEUTEL });
    return qc.fetchQuery({ queryKey: IK_SLEUTEL, queryFn: () => api<IkAntwoord>("/v1/auth/ik").catch(() => null) });
  }, [qc]);
}

// --- Keuze per tabblad ----------------------------------------------------------------------------

const OPSLAG = "lhv-keuze";
const luisteraars = new Set<() => void>();

function leesKeuze(): Keuze | null {
  try {
    const w = sessionStorage.getItem(OPSLAG);
    return w ? (JSON.parse(w) as Keuze) : null;
  } catch {
    return null;
  }
}
let huidig = leesKeuze();

export function zetKeuze(k: Keuze | null) {
  huidig = k;
  if (k) sessionStorage.setItem(OPSLAG, JSON.stringify(k));
  else sessionStorage.removeItem(OPSLAG);
  luisteraars.forEach((l) => l());
}

export function useKeuzeInTabblad(): Keuze | null {
  return useSyncExternalStore(
    (l) => {
      luisteraars.add(l);
      return () => luisteraars.delete(l);
    },
    () => huidig,
  );
}

/** De keuze die nu geldt: die van dit tabblad als die nog bestaat, anders de laatste van het account. */
export function geldigeKeuze(ik: IkAntwoord, inTabblad: Keuze | null): Keuze | null {
  const bestaat = (k: Keuze | null) =>
    !!k && ("platform" in k ? ik.account.isPlatformbeheerder : ik.contexten.some((c) => c.staflidId === k.staflidId));
  if (bestaat(inTabblad)) return inTabblad;
  if (bestaat(ik.laatsteKeuze)) return ik.laatsteKeuze;
  // Eén club met alleen teamrollen of alleen een clubrol: ook dan is er niets te kiezen (S05).
  // Met precies één mogelijkheid is er niets te kiezen.
  const mogelijk: Keuze[] = [
    ...ik.contexten.map((c) => ({ staflidId: c.staflidId })),
    ...(ik.account.isPlatformbeheerder ? [{ platform: true } as const] : []),
  ];
  return mogelijk.length === 1 ? mogelijk[0]! : null;
}

export const heeftBeheerrol = (c: Clubcontext) => c.clubrol === "clubbeheerder" || c.clubrol === "technisch_coordinator";

/**
 * Waar de gebruiker na inloggen heen gaat (BEH-ID-08, S05, S33): eerst tweestap instellen als dat moet
 * (A5), dan kiezen bij meer mogelijkheden, anders beheer, de coach-app, platformbeheer of (zonder rol) het wachtscherm.
 */
export function bestemming(ik: IkAntwoord, inTabblad: Keuze | null): string {
  if (ik.tweestapInstellenVereist) return "/tweestap-instellen";
  const k = geldigeKeuze(ik, inTabblad);
  if (!k) return ik.contexten.length || ik.account.isPlatformbeheerder ? "/kiezen" : "/wachten";
  if ("platform" in k) return "/platform";
  const c = ik.contexten.find((x) => x.staflidId === k.staflidId)!;
  if (heeftBeheerrol(c) && !(k.werkplek === "coach_app" && c.teamrollen.length)) return "/beheer";
  return c.teamrollen.length ? "/coach" : "/wachten";
}

/** Uitloggen (S21, S33, S35): sessie weg, keuze van dit tabblad weg, alle gegevens uit het geheugen. */
export function useUitloggen() {
  const qc = useQueryClient();
  return useCallback(async () => {
    try {
      await api("/v1/auth/uitloggen", { methode: "POST", body: {} });
    } catch {
      // Ook zonder verbinding ruimen we hier op; de sessie verloopt dan vanzelf.
    }
    zetKeuze(null);
    qc.clear();
    window.location.assign("/inloggen?uitgelogd");
  }, [qc]);
}

/** De gekozen club voor dit tabblad, als het een club is. */
export function gekozenClub(ik: IkAntwoord, inTabblad: Keuze | null): Clubcontext | null {
  const k = geldigeKeuze(ik, inTabblad);
  if (!k || "platform" in k) return null;
  return ik.contexten.find((c) => c.staflidId === k.staflidId) ?? null;
}

/**
 * De club in wiens kleuren een scherm buiten de beheermodule staat (Mijn profiel, S21): de gekozen club,
 * anders de eerste. In platformbeheer geen club: daar blijft het standaardpalet (BEH-ID-09).
 */
export function stijlclub(ik: IkAntwoord, inTabblad: Keuze | null): Clubcontext | null {
  const k = geldigeKeuze(ik, inTabblad);
  if (k && "platform" in k) return null;
  return gekozenClub(ik, inTabblad) ?? ik.contexten[0] ?? null;
}
