/**
 * Weggaan met wijzigingen die nog niet zijn opgeslagen (toestand "Niet opgeslagen"): opslaan, niet opslaan,
 * of blijven met Escape. Ook bij wisselen van team of werkplek, en bij het sluiten van het tabblad.
 */
import { useEffect, useState } from "react";
import { useBlocker } from "react-router";
import { Venster } from "../componenten/venster";

export function Opslaanvraag({
  gewijzigd,
  tekst,
  opslaan,
  binnen,
}: {
  /** Een functie, zodat het scherm zelf mag weggaan direct na het opslaan. */
  gewijzigd: () => boolean;
  tekst: string;
  /** Geeft true als het opslaan is gelukt; dan gaat het weggaan door. */
  opslaan: () => Promise<boolean>;
  /** Adressen waar de wijzigingen bewaard blijven, zoals een ander tabblad van dezelfde wedstrijd. */
  binnen?: (pad: string) => boolean;
}) {
  const [bezig, setBezig] = useState(false);
  const blokkade = useBlocker(
    ({ currentLocation: nu, nextLocation: straks }) =>
      gewijzigd() && nu.pathname + nu.search !== straks.pathname + straks.search && !binnen?.(straks.pathname),
  );
  useEffect(() => {
    const voorVertrek = (e: BeforeUnloadEvent) => {
      if (gewijzigd()) e.preventDefault();
    };
    window.addEventListener("beforeunload", voorVertrek);
    return () => window.removeEventListener("beforeunload", voorVertrek);
  }, [gewijzigd]);
  if (blokkade.state !== "blocked") return null;
  const bewaar = async () => {
    setBezig(true);
    const gelukt = await opslaan();
    setBezig(false);
    if (gelukt) blokkade.proceed();
    else blokkade.reset();
  };
  return (
    <Venster
      titel="Wijzigingen opslaan?"
      bijSluiten={() => blokkade.reset()}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" disabled={bezig} onClick={() => blokkade.proceed()}>
            Niet opslaan
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={bezig} onClick={() => void bewaar()}>
            Opslaan
          </button>
        </>
      }
    >
      <p>{tekst}</p>
    </Venster>
  );
}
