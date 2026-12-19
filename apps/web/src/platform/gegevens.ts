/** Gegevens van platformbeheer (/v1/platform): clubs met kerncijfers, een club met abonnement, KNVB-standaarden. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";
import type { Clubdetail, ClubsAntwoord, Standaard, StandaardDetail } from "./regels";

export const PLATFORM = "/v1/platform";

export function useClubs(status: "actief" | "gearchiveerd") {
  return useQuery({ queryKey: ["platform", "clubs", status], queryFn: () => api<ClubsAntwoord>(`${PLATFORM}/clubs?status=${status}`) });
}

export function useClub(clubId: string | null) {
  return useQuery({
    queryKey: ["platform", "club", clubId],
    queryFn: () => api<Clubdetail>(`${PLATFORM}/clubs/${clubId}`),
    enabled: clubId !== null,
  });
}

/** Na een wijziging aan een club: lijst, tellers en het detail opnieuw ophalen. */
export function useClubsBijgewerkt() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ["platform", "clubs"] });
    void qc.invalidateQueries({ queryKey: ["platform", "club"] });
  };
}

export function useStandaarden() {
  return useQuery({ queryKey: ["platform", "knvb"], queryFn: () => api<{ items: Standaard[] }>(`${PLATFORM}/knvb-standaarden`) });
}

export function useStandaard(id: string | null) {
  return useQuery({
    queryKey: ["platform", "knvb", id],
    queryFn: () => api<StandaardDetail>(`${PLATFORM}/knvb-standaarden/${id}`),
    enabled: id !== null,
  });
}
