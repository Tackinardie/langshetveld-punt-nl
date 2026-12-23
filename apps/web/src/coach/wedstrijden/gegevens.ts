/** Ophalen en verversen van wedstrijden in de coach-app. */
import type { WedstrijdAntwoord, Wedstrijdlijst } from "@langshetveld/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client";
import { isJa } from "../start/regels";
import { useCoach } from "../omgeving";

export function useClubpad() {
  const { context } = useCoach();
  return `/v1/clubs/${context.clubId}`;
}

export function useWedstrijden() {
  const { team } = useCoach();
  const basis = useClubpad();
  return useQuery({
    queryKey: ["wedstrijden", team.id],
    queryFn: () => api<Wedstrijdlijst>(`${basis}/teams/${team.id}/wedstrijden`),
  });
}

export function useWedstrijd(id: string | undefined) {
  const basis = useClubpad();
  return useQuery({
    queryKey: ["wedstrijd", id],
    queryFn: () => api<WedstrijdAntwoord>(`${basis}/wedstrijden/${id}`),
    enabled: !!id,
  });
}

/** Na een wijziging: het programma, het startscherm, de wedstrijd en de selectie (beschikbaarheid hangt af van de datum). */
export function useVerversWedstrijd() {
  const client = useQueryClient();
  const { team } = useCoach();
  return (id?: string) =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["wedstrijden", team.id] }),
      ...(id ? [client.invalidateQueries({ queryKey: ["wedstrijd", id] }), client.invalidateQueries({ queryKey: ["selectie", id] })] : []),
    ]);
}

export function useMagWedstrijd() {
  const { mag } = useCoach();
  return { selectie: isJa(mag("wedstrijd.selectie")), registreren: isJa(mag("wedstrijd.registreren")), beheren: isJa(mag("wedstrijd.beheren")) };
}
