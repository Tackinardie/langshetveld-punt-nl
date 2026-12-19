/** Gegevens van Staf: het overzicht (S18), de uitnodigingen en het staflid-detail (S19), met één set querysleutels. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useClubpad } from "../gegevens";
import type { StafAntwoord, StaflidDetail, UitnodigingenAntwoord } from "./regels";

export function useStaf() {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  return useQuery({ queryKey: ["staf", clubId, seizoenId], queryFn: () => api<StafAntwoord>(metSeizoen("/staf")) });
}

export function useUitnodigingen() {
  const { pad, clubId } = useClubpad();
  return useQuery({ queryKey: ["staf", clubId, "uitnodigingen"], queryFn: () => api<UitnodigingenAntwoord>(pad("/staf/uitnodigingen")) });
}

export function useStaflid(staflidId: string | undefined) {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  return useQuery({
    queryKey: ["staflid", clubId, seizoenId, staflidId],
    queryFn: () => api<StaflidDetail>(metSeizoen(`/staf/${staflidId}`)),
    enabled: !!staflidId,
  });
}

/**
 * Na een wijziging aan staf: het nieuwe detail in de cache zetten en alles wat ervan afhangt opnieuw laten
 * ophalen (staflijst, uitnodigingen, teams, Overzicht en de eigen context bij een gewijzigde clubrol).
 */
export function useStafBijgewerkt() {
  const { clubId, seizoenId } = useClubpad();
  const qc = useQueryClient();
  return (staflid?: StaflidDetail) => {
    if (staflid) qc.setQueryData(["staflid", clubId, seizoenId, staflid.id], staflid);
    void qc.invalidateQueries({ predicate: (q) => !(q.queryKey[0] === "staflid" && q.queryKey[3] === staflid?.id) });
  };
}
