/** C03: uitleg om de app op het beginscherm te zetten, per soort apparaat. */
import { IconCheck, IconDotsVertical, IconShare2, IconSquarePlus } from "@tabler/icons-react";
import { ICOON } from "../componenten/formulier";
import { Venster } from "../componenten/venster";
import { kanDirectInstalleren, vraagInstallatie } from "../sessie/installatie";

export const isGeinstalleerd = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** iPadOS geeft zich uit voor een Mac; alleen het aantal aanraakpunten verraadt het verschil. */
export const isApple = (n: Pick<Navigator, "userAgent" | "maxTouchPoints"> = navigator) =>
  /iPad|iPhone/.test(n.userAgent) || (/Macintosh/.test(n.userAgent) && n.maxTouchPoints > 1);

const APPLE = [
  { tekst: "Tik in Safari op Deel", icoon: IconShare2 },
  { tekst: "Kies Zet op beginscherm", icoon: IconSquarePlus },
  { tekst: "Tik op Voeg toe", icoon: IconCheck },
];
const ANDERS = [
  { tekst: "Open het menu van je browser", icoon: IconDotsVertical },
  { tekst: "Kies App installeren of Toevoegen aan startscherm", icoon: IconSquarePlus },
  { tekst: "Bevestig met Installeren", icoon: IconCheck },
];

export function Installeren({ bijSluiten }: { bijSluiten: () => void }) {
  const direct = kanDirectInstalleren();
  const stappen = isApple() ? APPLE : ANDERS;
  return (
    <Venster
      titel="Op het beginscherm zetten"
      bijSluiten={bijSluiten}
      voet={
        direct ? (
          <>
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
              Niet nu
            </button>
            <button
              type="button"
              className="lhv-knop lhv-knop--primair"
              onClick={() => {
                bijSluiten();
                void vraagInstallatie();
              }}
            >
              Installeren
            </button>
          </>
        ) : (
          <button type="button" className="lhv-knop lhv-knop--primair" onClick={bijSluiten}>
            Begrepen
          </button>
        )
      }
    >
      <p>Dan open je de coach-app met één tik, op het hele scherm.</p>
      {!direct && (
        <ol className="lhv-installeer">
          {stappen.map(({ tekst, icoon: Icoon }, i) => (
            <li key={tekst}>
              <b>{i + 1}</b>
              {tekst}
              <Icoon {...ICOON} />
            </li>
          ))}
        </ol>
      )}
    </Venster>
  );
}
