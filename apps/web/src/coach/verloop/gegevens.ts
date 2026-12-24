/** Ophalen en vastleggen van het verloop (C11) en ophalen van het verslag (C12). */
import type { GebeurtenisInvoer, GebeurtenissenAntwoord, WedstrijdselectieAntwoord, Wedstrijdverslag } from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiFout } from "../../api/client";
import { useClubpad, useVerversWedstrijd } from "../wedstrijden/gegevens";

const SLEUTEL = "lhv.toestel";
let toestel: string | null = null;

/** Een willekeurige sleutel per installatie: de API ziet daaraan of twee toestellen hetzelfde vastlegden (W5). */
export function dezeInstallatie(): string {
  if (toestel) return toestel;
  try {
    toestel = localStorage.getItem(SLEUTEL);
    if (!toestel) {
      toestel = crypto.randomUUID();
      localStorage.setItem(SLEUTEL, toestel);
    }
  } catch {
    toestel ??= crypto.randomUUID(); // Zonder opslag geldt de sleutel tot de app sluit.
  }
  return toestel;
}

export function useSelectie(id: string) {
  const basis = useClubpad();
  return useQuery({ queryKey: ["selectie", id], queryFn: () => api<WedstrijdselectieAntwoord>(`${basis}/wedstrijden/${id}/selectie`) });
}

export function useVerloop(id: string) {
  const basis = useClubpad();
  return useQuery({ queryKey: ["verloop", id], queryFn: () => api<GebeurtenissenAntwoord>(`${basis}/wedstrijden/${id}/gebeurtenissen`) });
}

/** Legt gebeurtenissen vast. Het antwoord bevat het hele verloop, ook van andere toestellen. */
export function useVastleggen(id: string) {
  const basis = useClubpad();
  const client = useQueryClient();
  const ververs = useVerversWedstrijd();
  return useMutation<GebeurtenissenAntwoord, ApiFout, GebeurtenisInvoer[]>({
    mutationFn: (gebeurtenissen) => api(`${basis}/wedstrijden/${id}/gebeurtenissen`, { methode: "POST", body: { toestel: dezeInstallatie(), sinds: 0, gebeurtenissen } }),
    onSuccess: (antwoord) => {
      client.setQueryData(["verloop", id], antwoord);
      void ververs(id);
    },
    // Misschien is het toch aangekomen; haal op wat er echt staat.
    onError: () => void client.invalidateQueries({ queryKey: ["verloop", id] }),
  });
}

export function useVerslag(id: string, aan: boolean) {
  const basis = useClubpad();
  return useQuery({ queryKey: ["verslag", id], queryFn: () => api<Wedstrijdverslag>(`${basis}/wedstrijden/${id}/verslag`), enabled: aan });
}
