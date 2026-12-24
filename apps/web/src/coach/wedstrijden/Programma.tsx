/** C04 Programma: komende en gespeelde wedstrijden van het team, met de volgende stap of de uitslag. */
import type { WedstrijdAntwoord } from "@langshetveld/shared";
import { IconAlertTriangle, IconCheck, IconPlus } from "@tabler/icons-react";
import { Link, Outlet } from "react-router";
import { ICOON } from "../../componenten/formulier";
import { Laadmelding } from "../Shell";
import { dagkort, dagmaand, klok } from "../start/regels";
import { useMagWedstrijd, useWedstrijden } from "./gegevens";
import { programma, rijstatus } from "./regels";

const SOORT = { competitie: "competitie", beker: "beker", oefen: "oefen" } as const;

export function Programma() {
  const wedstrijden = useWedstrijden();
  const mag = useMagWedstrijd();
  const nu = Date.now();
  if (wedstrijden.isError && !wedstrijden.data) {
    return (
      <main className="lhv-cinhoud" id="inhoud">
        <Laadmelding opnieuw={() => void wedstrijden.refetch()} />
      </main>
    );
  }
  const groepen = wedstrijden.data && programma(wedstrijden.data.items, nu);
  const rijen = (lijst: WedstrijdAntwoord[]) => lijst.map((w) => <Wedstrijdrij key={w.id} w={w} nu={nu} mag={mag} />);
  return (
    <>
      <main className="lhv-cinhoud" id="inhoud" aria-busy={!groepen || undefined}>
        <div className="lhv-ckop">
          <h1 className="lhv-kop">Wedstrijden</h1>
          {mag.beheren && (
            <div className="lhv-ckop__acties">
              <Link to="/coach/wedstrijden/nieuw" className="lhv-knop lhv-knop--primair">
                <IconPlus {...ICOON} />
                Wedstrijd toevoegen
              </Link>
            </div>
          )}
        </div>
        {groepen ? (
          <div className="lhv-c2">
            <section className="lhv-cblok">
              <h2 className="lhv-kop" style={{ marginBottom: 12 }}>
                Komend
              </h2>
              {rijen(groepen.komend)}
              {!groepen.komend.length && (
                <p className="lhv-zacht">
                  Geen wedstrijden gepland.{mag.beheren ? " Voeg de volgende wedstrijd toe." : " De coach of teammanager vult het programma."}
                </p>
              )}
            </section>
            <section className="lhv-cblok">
              <h2 className="lhv-kop" style={{ marginBottom: 12 }}>
                Gespeeld
              </h2>
              {rijen(groepen.gespeeld)}
              {!groepen.gespeeld.length && <p className="lhv-zacht">Nog geen gespeelde wedstrijden dit seizoen.</p>}
            </section>
          </div>
        ) : (
          <div className="lhv-c2" aria-label="Laden">
            <div className="lhv-cskelet" style={{ height: 480 }} />
            <div className="lhv-cskelet" style={{ height: 400 }} />
          </div>
        )}
      </main>
      <Outlet />
    </>
  );
}

/** Een wedstrijd als rij: datum, tegenstander en de volgende stap of de uitslag (ook in C16). */
export function Wedstrijdrij({ w, nu, mag }: { w: WedstrijdAntwoord; nu: number; mag: ReturnType<typeof useMagWedstrijd> }) {
  const s = rijstatus(w, nu, mag);
  return (
    <Link to={s.pad} className={`lhv-wrij${w.status === "afgelast" ? " lhv-wrij--weg" : ""}`}>
      <span className="lhv-wrij__datum">
        <b>{dagmaand(w.aanvang)}</b>
        <span className="lhv-zacht">
          {dagkort(w.aanvang).toLowerCase()} {klok(w.aanvang)}
        </span>
      </span>
      <span>
        <span className="lhv-wrij__naam">{w.tegenstander}</span>
        <span className="lhv-zacht">
          {w.thuisUit === "thuis" ? "Thuis" : "Uit"}, {SOORT[w.soort]}
        </span>
      </span>
      {s.soort === "uitslag" ? (
        <span className="lhv-wrij__uitslag">
          {s.uitslag}
          <small>{s.tekst}</small>
        </span>
      ) : (
        <span className={`lhv-clabel ${{ let: "lhv-clabel--let", goed: "lhv-clabel--goed", zacht: "lhv-zacht" }[s.soort]}`}>
          {s.soort === "let" && <IconAlertTriangle {...ICOON} size={16} className="lhv-ico lhv-ico--16" />}
          {s.soort === "goed" && <IconCheck {...ICOON} size={16} className="lhv-ico lhv-ico--16" />}
          {s.tekst}
        </span>
      )}
    </Link>
  );
}
