/**
 * Gegevens ophalen en opslaan binnen beheer: paden met de club, het gekozen seizoen als query, en één
 * manier om fouten van een opslagactie te melden (2.4). Bij "gewijzigd_door_ander" (B5) worden de
 * gegevens opnieuw opgehaald, zodat de gebruiker op de nieuwste versie verder werkt.
 */
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useState } from "react";
import { ApiFout, foutmelding } from "../api/client";
import { useToast } from "../componenten/toast";
import { useBeheer } from "./omgeving";

/** Het pad van een clubroute, eventueel met het gekozen seizoen (`?seizoen=<id>`). */
export function useClubpad() {
  const { context, seizoen } = useBeheer();
  const clubId = context.clubId;
  return {
    clubId,
    seizoenId: seizoen?.id ?? null,
    pad: (p: string) => `/v1/clubs/${clubId}${p}`,
    metSeizoen: (p: string) => `/v1/clubs/${clubId}${p}${seizoen ? `${p.includes("?") ? "&" : "?"}seizoen=${seizoen.id}` : ""}`,
  };
}

/** Meldt een fout als toast; bij een versieconflict ook de gegevens verversen. Geeft de ApiFout terug. */
export function useMeldFout(...sleutels: QueryKey[]) {
  const toast = useToast();
  const qc = useQueryClient();
  return (e: unknown): ApiFout | null => {
      if (!(e instanceof ApiFout)) {
        toast("Er ging iets mis. Probeer het opnieuw.", "fout");
        return null;
      }
      if (e.fout === "gewijzigd_door_ander") {
        toast("Iemand anders heeft dit intussen gewijzigd. We hebben de nieuwste gegevens opgehaald; controleer ze en probeer het opnieuw.", "fout");
        for (const s of sleutels) void qc.invalidateQueries({ queryKey: s });
      } else if (e.fout !== "ongeldig" || e.velden.length === 0) {
        toast(foutmelding(e), "fout");
      }
      return e;
  };
}

/**
 * Concept van een formulier (B5): de waarden van de server plus de wijzigingen van de gebruiker. Zolang
 * er niets is gewijzigd, volgt het concept de server; Opslaan is pas actief na een wijziging.
 */
export function wijzigingenVan<T extends Record<string, unknown>>(bron: T, concept: Partial<T>): Partial<T> {
  const uit: Partial<T> = {};
  for (const k of Object.keys(concept) as (keyof T)[]) {
    if (JSON.stringify(concept[k]) !== JSON.stringify(bron[k])) uit[k] = concept[k];
  }
  return uit;
}

/** Formulierconcept boven de gegevens van de server; `wis` na opslaan of annuleren. */
export function useConcept<T extends Record<string, unknown>>(bron: T | undefined) {
  const [concept, setConcept] = useState<Partial<T>>({});
  const wijzigingen = bron ? wijzigingenVan(bron, concept) : {};
  return {
    waarden: bron ? ({ ...bron, ...concept } as T) : undefined,
    zet: <K extends keyof T>(k: K, v: T[K]) => setConcept((c) => ({ ...c, [k]: v })),
    wijzigingen,
    gewijzigd: Object.keys(wijzigingen).length > 0,
    wis: () => setConcept({}),
  };
}
