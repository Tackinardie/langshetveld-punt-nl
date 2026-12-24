/** Wat Verloop invullen (C11) en Verslag (C12) delen: het laden, de kop, het scorebord en de tijdlijn. */
import type { WedstrijdAntwoord } from "@langshetveld/shared";
import { IconAlertTriangle, IconArrowLeft, IconArrowsExchange, IconBallFootball, IconBandage, IconNote, IconRectangleVerticalFilled } from "@tabler/icons-react";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { ApiFout } from "../../api/client";
import { ICOON } from "../../componenten/formulier";
import { useCoach } from "../omgeving";
import { Laadmelding } from "../Shell";
import { dagkort, datum, klok, uitslag } from "../start/regels";
import { Volgt } from "../Volgt";
import { plaatsVan } from "../wedstrijden/regels";
import { tekstVan, type Tijdlijndeel, type Tijdlijnregel } from "./regels";

/** Het scherm zolang niet alles er is: laden, een fout, of een wedstrijd die niet bij dit team hoort. Anders null. */
export function Wachten({ vragen, wedstrijd }: { vragen: UseQueryResult<unknown, Error>[]; wedstrijd: WedstrijdAntwoord | undefined }) {
  const { team } = useCoach();
  const fout = vragen.find((v) => v.isError && !v.data)?.error as ApiFout | undefined;
  if (fout?.status === 404 || fout?.status === 400 || (wedstrijd && wedstrijd.team.id !== team.id)) {
    return <Volgt titel="Niet gevonden" tekst="Deze wedstrijd bestaat niet (meer) of hoort bij een ander team." />;
  }
  return (
    <main className="lhv-cinhoud" id="inhoud" aria-busy={!fout} aria-label={fout ? undefined : "Laden"}>
      {fout ? (
        <Laadmelding opnieuw={() => vragen.forEach((v) => v.isError && void v.refetch())} />
      ) : (
        <>
          <div className="lhv-cskelet" style={{ height: 48, width: 320, marginBottom: 24 }} />
          <div className="lhv-cskelet" style={{ height: 104, marginBottom: 24 }} />
          <div className="lhv-cskelet" style={{ height: 420 }} />
        </>
      )}
    </main>
  );
}

export function Kop({ w, children }: { w: WedstrijdAntwoord; children?: ReactNode }) {
  return (
    <div className="lhv-ckop">
      <Link to="/coach/wedstrijden" className="lhv-terug" aria-label="Terug naar wedstrijden">
        <IconArrowLeft {...ICOON} />
      </Link>
      <div>
        <h1 className="lhv-kop">{w.tegenstander}</h1>
        <p className="lhv-zacht">
          {dagkort(w.aanvang)} {datum(w.aanvang)}, {klok(w.aanvang)}, {plaatsVan(w)}
        </p>
      </div>
      <div className="lhv-ckop__acties">{children}</div>
    </div>
  );
}

export function useClubnaam() {
  const { club } = useCoach().club;
  return club.korteNaam ?? club.naam;
}

export function Scorebord({ w, stand }: { w: WedstrijdAntwoord; stand: { voor: number; tegen: number } }) {
  const club = useClubnaam();
  const wij = (
    <span className="lhv-score__team">
      {club}
      <br />
      {w.team.naam}
    </span>
  );
  const zij = <span className="lhv-score__team">{w.tegenstander}</span>;
  return (
    <div className="lhv-score">
      {w.thuisUit === "thuis" ? wij : zij}
      <span className="lhv-score__stand" role="status" aria-label={`Stand ${uitslag({ thuisUit: w.thuisUit, stand })}`}>
        {uitslag({ thuisUit: w.thuisUit, stand })}
      </span>
      {w.thuisUit === "thuis" ? zij : wij}
    </div>
  );
}

function Soorticoon({ soort }: { soort: Tijdlijnregel["soort"] }) {
  const maat = { ...ICOON, size: 24, className: "lhv-ico lhv-ico--24" };
  switch (soort) {
    case "doelpunt_voor":
    case "doelpunt_tegen":
      return <IconBallFootball {...maat} />;
    case "wissel":
      return <IconArrowsExchange {...maat} />;
    case "gele_kaart":
    case "rode_kaart":
      return <IconRectangleVerticalFilled {...maat} className={`${maat.className} lhv-${soort === "gele_kaart" ? "geel" : "rood"}`} />;
    case "blessure":
      return <IconBandage {...maat} />;
    default:
      return <IconNote {...maat} />;
  }
}

export function Tijdlijn({
  delen,
  w,
  minuut,
  fout,
  actie,
}: {
  delen: Tijdlijndeel[];
  w: WedstrijdAntwoord;
  minuut: (r: Tijdlijnregel) => string;
  /** Wissels die niet (meer) kunnen. */
  fout?: Set<string>;
  /** Wat er rechts staat; zonder actie is dat de stand na een doelpunt. */
  actie?: (r: Tijdlijnregel, omschrijving: string) => ReactNode;
}) {
  const club = useClubnaam();
  return (
    <ul className="lhv-tijdlijn">
      {delen.map((d, i) => [
        <li key={d.naam} className="lhv-tijdlijn__helft" style={i ? undefined : { border: 0 }}>
          <span>{d.naam}</span>
          <span>{d.stand}</span>
        </li>,
        ...(d.regels.length
          ? d.regels.map((r) => {
              const { tekst, klein } = tekstVan(r, club, w.tegenstander);
              const m = minuut(r);
              return (
                <li key={r.id}>
                  <b>{m}</b>
                  <Soorticoon soort={r.soort} />
                  <span>
                    {tekst}
                    {klein && <small>{klein}</small>}
                    {fout?.has(r.id) && (
                      <small className="lhv-tijdlijn__let">
                        <IconAlertTriangle {...ICOON} size={16} /> Deze wissel klopt niet
                      </small>
                    )}
                  </span>
                  {actie ? actie(r, `${tekst}, ${m === "Rust" ? "in de rust" : `minuut ${m.replace("'", "")}`}`) : <span className="lhv-tijdlijn__stand">{r.stand}</span>}
                </li>
              );
            })
          : [
              <li key={`${d.naam}-leeg`} className="lhv-tijdlijn__leeg">
                <span className="lhv-zacht">Niets vastgelegd</span>
              </li>,
            ]),
      ])}
    </ul>
  );
}
