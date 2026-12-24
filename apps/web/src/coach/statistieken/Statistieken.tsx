/** Statistieken: de kop en de tabbladen Teamdashboard (C16) en Speeltijd (C15). */
import { Navigate, NavLink, Outlet, useLocation } from "react-router";
import { useCoach } from "../omgeving";
import { isJa } from "../start/regels";
import { useSpeeltijd } from "../wedstrijden/gegevens";

const BASIS = "/coach/statistieken";

export function Statistieken() {
  const { mag } = useCoach();
  const { pathname } = useLocation();
  const s = useSpeeltijd().data;
  const tabs = ([
    { pad: `${BASIS}/dashboard`, label: "Teamdashboard", actie: "team.dashboard" },
    { pad: `${BASIS}/speeltijd`, label: "Speeltijd", actie: "seizoen.speeltijd" },
  ] as const).filter((t) => isJa(mag(t.actie)));
  if (tabs[0] && !tabs.some((t) => pathname.startsWith(t.pad))) return <Navigate to={tabs[0].pad} replace />;
  return (
    <main className="lhv-cinhoud" id="inhoud">
      <div className="lhv-ckop">
        <h1 className="lhv-kop">Statistieken</h1>
      </div>
      {tabs.length ? (
        <>
          <nav className="lhv-ctabs" aria-label="Statistieken">
            {tabs.map((t) => (
              <NavLink key={t.pad} to={t.pad}>
                {t.label}
              </NavLink>
            ))}
            {s && (
              <p className="lhv-zacht">
                Seizoen {s.seizoen.naam}, {s.wedstrijden} {s.wedstrijden === 1 ? "wedstrijd" : "wedstrijden"}
              </p>
            )}
          </nav>
          <Outlet />
        </>
      ) : (
        <p className="lhv-zacht">Statistieken zitten niet in de versie van je club.</p>
      )}
    </main>
  );
}
