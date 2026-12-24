/** C06 Wedstrijd · Selectie: spelerskaarten op rugnummer; wie niet kan, staat apart en is toch te kiezen (D4). */
import type { SeizoenSpeeltijd } from "@langshetveld/shared";
import { IconCheck, IconEye } from "@tabler/icons-react";
import { ICOON } from "../../componenten/formulier";
import { useSpeeltijd } from "./gegevens";
import { kaartgroepen, wissel, type Kaart } from "./regels";
import { Kaartinhoud } from "./Spelerskaart";
import { useWedstrijdscherm } from "./Wedstrijd";

export function Selectie() {
  const { wedstrijd, opgeslagen, concept, wijzig, magWijzigen } = useWedstrijdscherm();
  const cijfers = useSpeeltijd();
  const { beschikbaar, nietBeschikbaar, buitenTeam } = kaartgroepen(opgeslagen);
  const gekozen = new Set(concept.spelers.map((s) => s.spelerId));
  const kaarten = (lijst: Kaart[]) => (
    <div className="lhv-kaarten">
      {lijst.map((k) => (
        <Keuzekaart
          key={k.spelerId}
          kaart={k}
          gekozen={gekozen.has(k.spelerId)}
          cijfers={cijfers.data}
          bijKiezen={magWijzigen ? () => wijzig((c) => wissel(c, opgeslagen, k)) : undefined}
        />
      ))}
    </div>
  );
  return (
    <>
      {!magWijzigen && (
        <div className="lhv-cmelding">
          <IconEye {...ICOON} />
          {wedstrijd.status === "afgelast" ? "Deze wedstrijd is afgelast." : "Je kunt de selectie bekijken. Alleen de coach kan haar wijzigen."}
        </div>
      )}
      {!opgeslagen.kandidaten.length && !buitenTeam.length && (
        <div className="lhv-leeg" style={{ padding: "var(--ruimte-6) 0" }}>
          <h2 className="lhv-leeg__titel">Nog geen spelers in dit team</h2>
          <p className="lhv-leeg__tekst">De clubbeheerder deelt de spelers in. Daarna kies je hier de selectie.</p>
        </div>
      )}
      {beschikbaar.length > 0 && (
        <>
          <div className="lhv-c-groepkop">
            <h2 className="lhv-kop">Beschikbaar</h2>
            <span className="lhv-zacht" aria-live="polite">
              {beschikbaar.filter((k) => gekozen.has(k.spelerId)).length} van {beschikbaar.length} gekozen
            </span>
          </div>
          {kaarten(beschikbaar)}
        </>
      )}
      {nietBeschikbaar.length > 0 && (
        <>
          <div className="lhv-c-groepkop">
            <h2 className="lhv-kop">Niet beschikbaar</h2>
            {magWijzigen && <span className="lhv-zacht">Je kunt een speler toch kiezen</span>}
          </div>
          {kaarten(nietBeschikbaar)}
        </>
      )}
      {buitenTeam.length > 0 && (
        <>
          <div className="lhv-c-groepkop">
            <h2 className="lhv-kop">Van buiten het team</h2>
          </div>
          {kaarten(buitenTeam)}
        </>
      )}
    </>
  );
}

function Keuzekaart({ kaart, gekozen, cijfers, bijKiezen }: { kaart: Kaart; gekozen: boolean; cijfers?: SeizoenSpeeltijd; bijKiezen?: () => void }) {
  return (
    <button type="button" className="lhv-skaart" aria-pressed={gekozen} disabled={!bijKiezen} onClick={bijKiezen}>
      <Kaartinhoud kaart={kaart} cijfers={cijfers}>
        <span className="lhv-skaart__vink">
          <IconCheck {...ICOON} size={16} className="lhv-ico lhv-ico--16" />
        </span>
      </Kaartinhoud>
    </button>
  );
}
