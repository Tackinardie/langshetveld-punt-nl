/** C06 Wedstrijd · Selectie: spelerskaarten op rugnummer; wie niet kan, staat apart en is toch te kiezen (D4). */
import type { SeizoenSpeeltijd } from "@langshetveld/shared";
import { IconAlertTriangle, IconCheck, IconEye } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { ICOON } from "../../componenten/formulier";
import { useCoach } from "../omgeving";
import { isJa } from "../start/regels";
import { useClubpad } from "./gegevens";
import { kaartgroepen, positielabel, wissel, type Kaart } from "./regels";
import { useWedstrijdscherm } from "./Wedstrijd";

const REDEN = { geblesseerd: "Geblesseerd", geschorst: "Geschorst", afwezig: "Afwezig" } as const;

export function Selectie() {
  const { team, mag } = useCoach();
  const basis = useClubpad();
  const { wedstrijd, opgeslagen, concept, wijzig, magWijzigen } = useWedstrijdscherm();
  // De kerncijfers zijn een extra: lukt het laden niet, dan is kiezen nog steeds mogelijk.
  const cijfers = useQuery({
    queryKey: ["speeltijd", team.id],
    queryFn: () => api<SeizoenSpeeltijd>(`${basis}/teams/${team.id}/speeltijd`),
    enabled: isJa(mag("seizoen.speeltijd")),
  });
  const { beschikbaar, nietBeschikbaar, buitenTeam } = kaartgroepen(opgeslagen);
  const gekozen = new Set(concept.spelers.map((s) => s.spelerId));
  const kaarten = (lijst: Kaart[]) => (
    <div className="lhv-kaarten">
      {lijst.map((k) => (
        <Spelerskaart
          key={k.spelerId}
          kaart={k}
          gekozen={gekozen.has(k.spelerId)}
          cijfers={cijfers.data}
          bijKiezen={magWijzigen ? () => wijzig((c) => wissel(c, opgeslagen.spelers, k)) : undefined}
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

function Spelerskaart({ kaart: k, gekozen, cijfers, bijKiezen }: { kaart: Kaart; gekozen: boolean; cijfers?: SeizoenSpeeltijd; bijKiezen?: () => void }) {
  const c = cijfers?.spelers.find((s) => s.spelerId === k.spelerId);
  return (
    <button type="button" className="lhv-skaart" aria-pressed={gekozen} disabled={!bijKiezen} onClick={bijKiezen}>
      <span className="lhv-skaart__kop">
        <span className="lhv-skaart__nr">{k.rugnummer ?? "–"}</span>
        <span className="lhv-skaart__pos">{positielabel(k)}</span>
        {k.profielfoto ? (
          <img className="lhv-skaart__foto" src={k.profielfoto} alt="" />
        ) : (
          <svg className="lhv-skaart__sil" viewBox="0 0 104 120" fill="currentColor" aria-hidden="true">
            <circle cx="52" cy="38" r="22" />
            <path d="M8 120c2-28 20-44 44-44s42 16 44 44z" />
          </svg>
        )}
        <span className="lhv-skaart__vink">
          <IconCheck {...ICOON} size={16} className="lhv-ico lhv-ico--16" />
        </span>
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
            <Cijfer n={cijfers!.trainingen ? `${Math.round((100 * c.aanwezigTrainingen) / cijfers!.trainingen)}%` : "–"} tekst="opk." />
          </span>
        )
      )}
    </button>
  );
}

const Cijfer = ({ n, tekst }: { n: number | string; tekst: string }) => (
  <span>
    <b>{n}</b>
    {tekst}
  </span>
);
