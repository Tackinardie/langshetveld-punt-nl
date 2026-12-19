/** Gegevens van Spelers: de lijst per tabblad (S14) en het spelerdetail (S15), met één set querysleutels. */
import type { instellingen, SpelerDetail } from "@langshetveld/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import { api, API_BASIS, ApiFout, MELDING_GEEN_VERBINDING } from "../../api/client";
import { useClubpad } from "../gegevens";
import type { SpelersAntwoord, Tabblad } from "./regels";

export function useSpelers(tabblad: Tabblad) {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  return useQuery({
    queryKey: ["spelers", clubId, seizoenId, tabblad],
    queryFn: () => api<SpelersAntwoord>(metSeizoen(`/spelers?tabblad=${tabblad}`)),
  });
}

export function useSpeler(spelerId: string | undefined) {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  return useQuery({
    queryKey: ["speler", clubId, seizoenId, spelerId],
    queryFn: () => api<SpelerDetail>(metSeizoen(`/spelers/${spelerId}`)),
    enabled: !!spelerId,
  });
}

/** Of de club profielfoto's van spelers toestaat (S31); bepaalt het tabblad Toestemming in S16. */
export function useFotosToegestaan(): boolean | undefined {
  const { pad, clubId } = useClubpad();
  const q = useQuery({
    queryKey: ["instellingen", clubId],
    queryFn: () => api<z.infer<typeof instellingen>>(pad("/club/instellingen")),
    retry: false,
  });
  return q.isError ? false : q.data?.profielfotosSpelers;
}

/**
 * Na een wijziging aan een speler: het nieuwe detail in de cache zetten en alles wat ervan afhangt
 * opnieuw laten ophalen (spelerlijsten, teams, Overzicht met signalen).
 */
export function useSpelerBijgewerkt() {
  const { clubId, seizoenId } = useClubpad();
  const qc = useQueryClient();
  return (speler?: SpelerDetail) => {
    if (speler) qc.setQueryData(["speler", clubId, seizoenId, speler.id], speler);
    void qc.invalidateQueries({ predicate: (q) => !(q.queryKey[0] === "speler" && q.queryKey[3] === speler?.id) });
  };
}

/** Een bestand van de API downloaden (CSV-export, sjabloon), met dezelfde foutvorm als api(). */
export async function downloaden(pad: string, bestandsnaam: string, body?: unknown): Promise<void> {
  let r: Response;
  try {
    r = await fetch(`${API_BASIS}${pad}`, {
      method: body === undefined ? "GET" : "POST",
      credentials: "include",
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiFout(0, "geen_verbinding", MELDING_GEEN_VERBINDING);
  }
  if (!r.ok) {
    const g = (await r.json().catch(() => ({}))) as { fout?: string; melding?: string };
    throw new ApiFout(r.status, g.fout ?? "onbekend", g.melding ?? "Downloaden lukte niet.");
  }
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = bestandsnaam;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
