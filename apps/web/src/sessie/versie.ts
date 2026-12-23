/**
 * Nieuwe versies (US-12.04). Een geïnstalleerde app blijft soms dagen open. Bij terugkeren naar de app kijken
 * we of er een nieuwe versie staat; die laden we pas bij het openen van een volgend scherm, dus na de vraag
 * over niet-opgeslagen wijzigingen. Verwijst een oude versie naar code die weg is, dan herladen we direct.
 */
import { useEffect, useRef } from "react";

const HERLADEN = "lhv-herladen";
const MINUUT = 60_000;

/** De naam van het startbestand; die verandert bij elke nieuwe versie. */
export const startbestand = (html: string): string | null => /\/assets\/index-[\w-]+\.js/.exec(html)?.[0] ?? null;

export function herlaadBijOudeCode() {
  window.addEventListener("vite:preloadError", (e) => {
    // Hoogstens één keer per minuut, anders blijft een app zonder verbinding herladen.
    if (Date.now() - Number(sessionStorage.getItem(HERLADEN) ?? 0) < MINUUT || !navigator.onLine) return;
    sessionStorage.setItem(HERLADEN, String(Date.now()));
    e.preventDefault();
    window.location.reload();
  });
}

export function useVersiewissel(pad: string) {
  const nieuw = useRef(false);
  const vorig = useRef(pad);
  useEffect(() => {
    const huidig = startbestand(document.documentElement.innerHTML);
    if (!huidig) return; // Lokaal, met de ontwikkelserver.
    let laatst = Date.now();
    const controleer = async () => {
      if (document.visibilityState !== "visible" || Date.now() - laatst < 5 * MINUUT) return;
      laatst = Date.now();
      try {
        const r = await fetch("/", { cache: "no-store" });
        const straks = r.ok ? startbestand(await r.text()) : null;
        if (straks && straks !== huidig) nieuw.current = true;
      } catch {
        // Zonder verbinding proberen we het de volgende keer.
      }
    };
    document.addEventListener("visibilitychange", controleer);
    return () => document.removeEventListener("visibilitychange", controleer);
  }, []);
  useEffect(() => {
    if (vorig.current === pad) return;
    vorig.current = pad;
    if (nieuw.current) window.location.reload();
  }, [pad]);
}
