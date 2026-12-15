import { useSyncExternalStore } from "react";

/** Of een media query nu geldt, bijvoorbeeld "(max-width: 699px)" voor een telefoon (S35). */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (l) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", l);
      return () => m.removeEventListener("change", l);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const TELEFOON = "(max-width: 699px)";
