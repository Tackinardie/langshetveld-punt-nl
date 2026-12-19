/** Gegevens van Teams: de teamlijst per status (S11) en het teamdetail (S12), met één set querysleutels. */
import type { TeamDetail, teamsAntwoord } from "@langshetveld/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { api } from "../../api/client";
import { useClubpad } from "../gegevens";

export type TeamsAntwoord = z.infer<typeof teamsAntwoord>;

export function useTeams(status: "actief" | "gearchiveerd") {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  return useQuery({
    queryKey: ["teams", clubId, seizoenId, status],
    queryFn: () => api<TeamsAntwoord>(metSeizoen(`/teams?status=${status}`)),
  });
}

export function useTeam(teamId: string) {
  const { pad, clubId } = useClubpad();
  return useQuery({ queryKey: ["team", clubId, teamId], queryFn: () => api<TeamDetail>(pad(`/teams/${teamId}`)) });
}

/**
 * Na een wijziging aan een team: het nieuwe teamdetail in de cache zetten en alles wat ervan afhangt
 * opnieuw laten ophalen (teamlijst, Overzicht met signalen en stippen, spelers, staf).
 */
export function useTeamBijgewerkt() {
  const { clubId } = useClubpad();
  const qc = useQueryClient();
  return (team?: TeamDetail) => {
    if (team) qc.setQueryData(["team", clubId, team.id], team);
    void qc.invalidateQueries({ predicate: (q) => !(q.queryKey[0] === "team" && q.queryKey[2] === team?.id) });
  };
}
