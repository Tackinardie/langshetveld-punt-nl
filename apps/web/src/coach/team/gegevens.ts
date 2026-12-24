/** Ophalen van het team en het seizoen van een speler. */
import type { Spelerseizoen, TeamspelersAntwoord } from "@langshetveld/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useCoach } from "../omgeving";
import { useClubpad } from "../wedstrijden/gegevens";

export function useTeamspelers() {
  const { team } = useCoach();
  const basis = useClubpad();
  return useQuery({ queryKey: ["teamspelers", team.id], queryFn: () => api<TeamspelersAntwoord>(`${basis}/teams/${team.id}/spelers`) });
}

/** De sleutel begint met "speeltijd": na het opslaan van een wedstrijd of aanwezigheid ververst dit mee. */
export function useSpelerseizoen(spelerId: string) {
  const { team } = useCoach();
  const basis = useClubpad();
  return useQuery({
    queryKey: ["speeltijd", team.id, spelerId],
    queryFn: () => api<Spelerseizoen>(`${basis}/teams/${team.id}/spelers/${spelerId}/seizoen`),
  });
}
