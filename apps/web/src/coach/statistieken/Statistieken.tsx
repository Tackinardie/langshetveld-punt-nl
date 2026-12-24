/** Statistieken: de kop en de tabbladen. Het teamdashboard (C16) komt er in stap A8 bij. */
import { NavLink, Outlet } from "react-router";
import { useSpeeltijd } from "../wedstrijden/gegevens";

export function Statistieken() {
  const s = useSpeeltijd().data;
  return (
    <main className="lhv-cinhoud" id="inhoud">
      <div className="lhv-ckop">
        <h1 className="lhv-kop">Statistieken</h1>
      </div>
      <nav className="lhv-ctabs" aria-label="Statistieken">
        <NavLink to="/coach/statistieken/speeltijd">Speeltijd</NavLink>
        {s && (
          <p className="lhv-zacht">
            Seizoen {s.seizoen.naam}, {s.wedstrijden} {s.wedstrijden === 1 ? "wedstrijd" : "wedstrijden"}
          </p>
        )}
      </nav>
      <Outlet />
    </main>
  );
}
