/**
 * Waarschuwing bij onopgeslagen wijzigingen (Club, 2.1): wie een tabblad of scherm verlaat met
 * wijzigingen die nog niet zijn opgeslagen, krijgt eerst de vraag of hij ze wil weggooien. Ook bij
 * het sluiten of verversen van het tabblad van de browser.
 */
import { useEffect } from "react";
import { useBlocker } from "react-router";
import { Venster } from "./venster";

export function Onopgeslagen({ gewijzigd }: { gewijzigd: boolean }) {
  const blokkade = useBlocker(
    ({ currentLocation: nu, nextLocation: straks }) => gewijzigd && nu.pathname + nu.search !== straks.pathname + straks.search,
  );
  useEffect(() => {
    if (!gewijzigd) return;
    const voorVertrek = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", voorVertrek);
    return () => window.removeEventListener("beforeunload", voorVertrek);
  }, [gewijzigd]);
  if (blokkade.state !== "blocked") return null;
  return (
    <Venster
      titel="Wijzigingen niet opgeslagen"
      bijSluiten={() => blokkade.reset()}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => blokkade.reset()}>
            Blijven
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" onClick={() => blokkade.proceed()}>
            Wijzigingen weggooien
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>Je hebt wijzigingen die nog niet zijn opgeslagen. Als je weggaat, ben je ze kwijt.</p>
    </Venster>
  );
}
