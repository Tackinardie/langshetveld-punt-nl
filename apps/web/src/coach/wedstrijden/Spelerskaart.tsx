/** De spelerskaart (LF-03): rugnummer, positie, foto of silhouet, naam en kerncijfers; nooit een oordeel (LF-10). */
import type { SeizoenSpeeltijd } from "@langshetveld/shared";
import { IconAlertTriangle } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { ICOON } from "../../componenten/formulier";
import { opkomst, positielabel, REDEN, type Kaart } from "./regels";

/** De binnenkant van een kaart: in een knop bij de selectie (C06), in een link bij het team (C13). */
export function Kaartinhoud({ kaart: k, cijfers, children }: { kaart: Kaart; cijfers?: SeizoenSpeeltijd; children?: ReactNode }) {
  const c = cijfers?.spelers.find((s) => s.spelerId === k.spelerId);
  return (
    <>
      <span className="lhv-skaart__kop">
        <span className="lhv-skaart__nr">{k.rugnummer ?? "–"}</span>
        <span className="lhv-skaart__pos">{positielabel(k)}</span>
        {k.profielfoto ? <img className="lhv-skaart__foto" src={k.profielfoto} alt="" /> : <Silhouet className="lhv-skaart__sil" />}
        {children}
      </span>
      <span className="lhv-skaart__naam">{k.naam}</span>
      {k.onbeschikbaar ? (
        <span className="lhv-skaart__status">
          <IconAlertTriangle {...ICOON} size={16} className="lhv-ico lhv-ico--16" />
          {REDEN[k.onbeschikbaar]}
        </span>
      ) : (
        c && (
          <span className="lhv-skaart__cijfers">
            <Cijfer n={Math.round(c.seconden / 60)} tekst="min" />
            <Cijfer n={c.doelpunten} tekst="doelp." />
            <Cijfer n={c.assists} tekst="assists" />
            <Cijfer n={opkomst(c)} tekst="opk." />
          </span>
        )
      )}
    </>
  );
}

export const Silhouet = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 104 120" fill="currentColor" aria-hidden="true">
    <circle cx="52" cy="38" r="22" />
    <path d="M8 120c2-28 20-44 44-44s42 16 44 44z" />
  </svg>
);

const Cijfer = ({ n, tekst }: { n: number | string; tekst: string }) => (
  <span>
    <b>{n}</b>
    {tekst}
  </span>
);
