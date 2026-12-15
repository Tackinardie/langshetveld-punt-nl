/** Hoofdmenu's die in een volgend deel van stap 5 komen (besluit V1). */
import { IconTools } from "@tabler/icons-react";
import { ICOON } from "../componenten/formulier";
import type { Menuitem } from "./menu";
import { menustand } from "./menu";
import { useBeheer } from "./omgeving";
import { NietGevonden } from "../schermen/toegang/GeenToegang";

export function Paginakop({ kicker, titel, meta }: { kicker: string; titel: string; meta?: string }) {
  return (
    <div className="lhv-paginakop lhv-paginakop--compact">
      <div>
        <div className="lhv-mono lhv-paginakop__kicker">{kicker}</div>
        <h1 className="lhv-paginakop__titel">{titel}</h1>
      </div>
      {meta && <span className="lhv-mono lhv-paginakop__meta">{meta}</span>}
    </div>
  );
}

export function Voorlopig({ item }: { item: Menuitem }) {
  const { mag, seizoen } = useBeheer();
  if (menustand(item, mag) === "verborgen") return <NietGevonden />;
  return (
    <>
      <Paginakop
        kicker={`${item.nr} · ${item.titel}`}
        titel={item.titel}
        meta={seizoen ? `Seizoen ${seizoen.naam}` : undefined}
      />
      <div className="lhv-leeg">
        <span style={{ color: "var(--inkt-zacht)" }}>
          <IconTools {...ICOON} className="lhv-ico lhv-ico--48" stroke={1} />
        </span>
        <h2 className="lhv-leeg__titel">Volgt in deel {item.deel}</h2>
        <p className="lhv-leeg__tekst">
          Dit scherm wordt gebouwd in deel {item.deel} van de beheermodule. De gegevens zijn er al via de API; alleen het scherm volgt nog.
        </p>
      </div>
    </>
  );
}
