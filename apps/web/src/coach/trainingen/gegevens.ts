/** Ophalen en verversen van trainingen in de coach-app. */
import type { AanwezigheidAntwoord, TrainingAntwoord, Trainingenlijst } from "@langshetveld/shared";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useCoach } from "../omgeving";
import { useClubpad } from "../wedstrijden/gegevens";

export function useTrainingen(van: string, tot: string) {
  const { team } = useCoach();
  const basis = useClubpad();
  return useQuery({
    queryKey: ["trainingen", team.id, van, tot],
    queryFn: () => api<Trainingenlijst>(`${basis}/teams/${team.id}/trainingskalender?van=${van}&tot=${tot}`),
    placeholderData: keepPreviousData,
  });
}

export function useTraining(id: string | undefined) {
  const basis = useClubpad();
  return useQuery({ queryKey: ["training", id], queryFn: () => api<TrainingAntwoord>(`${basis}/trainingen/${id}`), enabled: !!id });
}

export function useAanwezigheid(id: string) {
  const basis = useClubpad();
  return useQuery({ queryKey: ["aanwezigheid", id], queryFn: () => api<AanwezigheidAntwoord>(`${basis}/trainingen/${id}/aanwezigheid`) });
}

/** Na een wijziging: de kalender, het startscherm, de training en de opkomst per speler. */
export function useVerversTraining() {
  const client = useQueryClient();
  const { team } = useCoach();
  return (id?: string) =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["trainingen", team.id] }),
      client.invalidateQueries({ queryKey: ["speeltijd", team.id] }),
      ...(id ? [client.invalidateQueries({ queryKey: ["training", id] })] : []),
    ]);
}
