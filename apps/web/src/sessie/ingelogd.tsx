import type { IkAntwoord } from "@langshetveld/shared";
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useIk } from "./sessie";

/** Laat de gebruiker inloggen of tweestap instellen voordat iets anders zichtbaar is. */
export function useIngelogd(): { ik: IkAntwoord | undefined; omleiding: ReactNode | null } {
  const ik = useIk();
  const plek = useLocation();
  if (ik.data === null) {
    const terug = plek.pathname + plek.search;
    return { ik: undefined, omleiding: <Navigate to={`/inloggen?terug=${encodeURIComponent(terug)}`} replace /> };
  }
  if (ik.data?.tweestapInstellenVereist) return { ik: undefined, omleiding: <Navigate to="/tweestap-instellen" replace /> };
  return { ik: ik.data, omleiding: null };
}
