/** Ophalen en verversen van wedstrijden in de coach-app. */
import type { SeizoenSpeeltijd, WedstrijdAntwoord, Wedstrijdlijst } from "@langshetveld/shared";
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

/** Speeltijd en kerncijfers over het seizoen. Een extra: lukt het laden niet, dan werkt het scherm gewoon door. */
export function useSpeeltijd() {
  const { team, mag } = useCoach();
  const basis = useClubpad();
  return useQuery({
    queryKey: ["speeltijd", team.id],
    queryFn: () => api<SeizoenSpeeltijd>(`${basis}/teams/${team.id}/speeltijd`),
    enabled: isJa(mag("seizoen.speeltijd")),
  });
}

/** Na een wijziging: het programma, het startscherm, de speeltijd, de wedstrijd met haar verslag en de selectie (beschikbaarheid hangt af van de datum). */
export function useVerversWedstrijd() {
  const client = useQueryClient();
  const { team } = useCoach();
  return (id?: string) =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["wedstrijden", team.id] }),
      client.invalidateQueries({ queryKey: ["speeltijd", team.id] }),
      ...(id ? ["wedstrijd", "selectie", "verslag"].map((soort) => client.invalidateQueries({ queryKey: [soort, id] })) : []),
    ]);
}

export function useMagWedstrijd() {
  const { mag } = useCoach();
  return {
    selectie: isJa(mag("wedstrijd.selectie")),
    registreren: isJa(mag("wedstrijd.registreren")),
    beheren: isJa(mag("wedstrijd.beheren")),
    verslag: isJa(mag("wedstrijd.verslag")),
  };
}
