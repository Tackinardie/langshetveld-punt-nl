/** Op een telefoon: de coach-app voor telefoon volgt in fase 3 (US-12.01). */
import type { Clubcontext } from "@langshetveld/shared";
import { IconDeviceTablet, IconUserCircle } from "@tabler/icons-react";
import { Link, useNavigate } from "react-router";
import { ICOON } from "../componenten/formulier";
import { useUitloggen } from "../sessie/sessie";
import { coachkleuren } from "./omgeving";

export function CoachTelefoon({ club }: { club: Clubcontext }) {
  const uitloggen = useUitloggen();
  const navigate = useNavigate();
  return (
    <div className="lhv lhv-app lhv-coach" data-theme="coach" style={coachkleuren(club.club)}>
      <main className="lhv-telefoon__inhoud" style={{ justifyContent: "center", flex: 1 }}>
        <span style={{ color: "var(--kleur-3)" }}>
          <IconDeviceTablet {...ICOON} size={48} />
        </span>
        <h1 className="lhv-kop" style={{ fontSize: 40 }}>De coach-app werkt op je tablet</h1>
        <p className="lhv-zacht" style={{ lineHeight: "24px" }}>
          Open langshetveld.nl op een tablet of computer. Een versie voor je telefoon, voor langs het veld, volgt later.
        </p>
        <Link to="/profiel" className="lhv-knop lhv-knop--secundair" style={{ justifyContent: "center" }}>
          <IconUserCircle {...ICOON} />
          Mijn profiel
        </Link>
        <button type="button" className="lhv-knop lhv-knop--tekst" style={{ justifyContent: "center" }} onClick={() => void navigate("/kiezen")}>
          Andere rol kiezen
        </button>
        <button type="button" className="lhv-knop lhv-knop--tekst" style={{ justifyContent: "center" }} onClick={() => void uitloggen()}>
          Uitloggen
        </button>
      </main>
    </div>
  );
}
