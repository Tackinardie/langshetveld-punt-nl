/** Als een werkplek niet laadt, bijvoorbeeld zonder verbinding: een uitleg en een knop om het opnieuw te proberen. */
import { IconRefresh } from "@tabler/icons-react";
import { ICOON } from "../../componenten/formulier";
import { Toegang } from "../../componenten/toegang";

export function Laadfout() {
  return (
    <Toegang kicker="Geen verbinding" titel="Laden lukte niet">
      <p style={{ margin: 0 }}>Controleer je verbinding en probeer het opnieuw. Wat je eerder hebt opgeslagen, is bewaard.</p>
      <button type="button" className="lhv-knop lhv-knop--primair" style={{ alignSelf: "flex-start" }} onClick={() => window.location.reload()}>
        <IconRefresh {...ICOON} />
        Opnieuw proberen
      </button>
    </Toegang>
  );
}
