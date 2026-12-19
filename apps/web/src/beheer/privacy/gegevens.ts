/** Gegevens van Privacy en logboek: logboek per 50 regels (S22), privacyverzoeken (S23) en bewaartermijnen (S32). */
import type { Logboekfilters, logboekAntwoord } from "@langshetveld/shared";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { api } from "../../api/client";
import { useClubpad } from "../gegevens";
import { logboekQuery, type Bewaartermijnen, type Verzoek } from "./regels";

export type LogboekAntwoord = z.infer<typeof logboekAntwoord>;

export function useLogboek(f: Logboekfilters) {
  const { pad, clubId } = useClubpad();
  return useInfiniteQuery({
    queryKey: ["logboek", clubId, f],
    queryFn: ({ pageParam }) => api<LogboekAntwoord>(pad(`/logboek${logboekQuery(f, pageParam)}`)),
    initialPageParam: null as string | null,
    getNextPageParam: (laatste) => laatste.volgende,
  });
}

export function useVerzoeken() {
  const { pad, clubId } = useClubpad();
  return useQuery({ queryKey: ["privacyverzoeken", clubId], queryFn: () => api<{ items: Verzoek[] }>(pad("/privacyverzoeken")) });
}

export function useBewaartermijnen() {
  const { pad, clubId } = useClubpad();
  return useQuery({ queryKey: ["bewaartermijnen", clubId], queryFn: () => api<Bewaartermijnen>(pad("/bewaartermijnen")) });
}

/**
 * Na anonimiseren, verwijderen of terugzetten: alles opnieuw ophalen (spelers, staf, teams, Overzicht
 * met signalen, logboek), want de persoon kan overal voorkomen.
 */
export function usePrivacyBijgewerkt() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries();
}
