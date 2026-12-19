/** Gegevens van Analyse (S28): filterkeuzes, Bezetting, Doorstroom en de spelers achter een staaf of getal. */
import type { analyseFilterkeuzes, analyseSpelersAntwoord, BezettingAntwoord, DoorstroomAntwoord, DoorstroomKolom } from "@langshetveld/shared";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import type { z } from "zod";
import { api } from "../../api/client";
import { useClubpad } from "../gegevens";
import { analyseQuery, type Filters } from "./regels";

export type Filterkeuzes = z.infer<typeof analyseFilterkeuzes>;
export type AnalyseSpeler = z.infer<typeof analyseSpelersAntwoord>["items"][number];

export function useFilterkeuzes(seizoen: string | null, lichting: string | null, aan = true) {
  const { pad, clubId } = useClubpad();
  return useQuery({
    queryKey: ["analyse", clubId, "filters", seizoen, lichting],
    queryFn: () => api<Filterkeuzes>(pad(`/analyse/filters${analyseQuery(seizoen, { lichting })}`)),
    placeholderData: keepPreviousData,
    enabled: aan,
  });
}

export function useBezetting(seizoen: string | null, f: Filters, aan: boolean) {
  const { pad, clubId } = useClubpad();
  return useQuery({
    queryKey: ["analyse", clubId, "bezetting", seizoen, f],
    queryFn: () => api<BezettingAntwoord>(pad(`/analyse/bezetting${analyseQuery(seizoen, f)}`)),
    placeholderData: keepPreviousData,
    enabled: aan,
  });
}

export function useDoorstroom(seizoen: string | null, f: Filters, aan: boolean) {
  const { pad, clubId } = useClubpad();
  // Het teamfilter telt bij Doorstroom niet (API); zonder team in de sleutel geen dubbele opvraag.
  const zonderTeam = { ...f, team: null };
  return useQuery({
    queryKey: ["analyse", clubId, "doorstroom", seizoen, zonderTeam],
    queryFn: () => api<DoorstroomAntwoord>(pad(`/analyse/doorstroom${analyseQuery(seizoen, zonderTeam)}`)),
    placeholderData: keepPreviousData,
    enabled: aan,
  });
}

export type Doorklik = { geboortejaar: number; doorstroom?: DoorstroomKolom };

export function useAnalyseSpelers(seizoen: string | null, f: Filters, klik: Doorklik | null) {
  const { pad, clubId } = useClubpad();
  const filters = klik?.doorstroom ? { ...f, team: null } : f;
  return useQuery({
    queryKey: ["analyse", clubId, "spelers", seizoen, filters, klik],
    queryFn: () =>
      api<{ items: AnalyseSpeler[] }>(
        pad(`/analyse/spelers${analyseQuery(seizoen, filters, { geboortejaar: klik!.geboortejaar, doorstroom: klik!.doorstroom })}`),
      ),
    enabled: klik !== null,
  });
}

/** De gekozen filters onthouden; stil: lukt het niet, dan blijft het scherm gewoon werken. */
export function useFiltersOnthouden() {
  const { pad } = useClubpad();
  return useMutation({
    mutationFn: (body: Filters & { seizoen: string | null }) => api(pad("/analyse/filters"), { methode: "PUT", body }),
    meta: { stil: true },
  });
}
