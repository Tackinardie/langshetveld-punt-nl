/** C13 Team: alle spelers als kaart, op rugnummer; nooit gesorteerd op prestaties (LF-03, LF-10). */
import { Link } from "react-router";
import { useCoach } from "../omgeving";
import { Laadmelding } from "../Shell";
import { isJa } from "../start/regels";
import { useSpeeltijd } from "../wedstrijden/gegevens";
import { opRugnummer } from "../wedstrijden/regels";
import { Kaartinhoud } from "../wedstrijden/Spelerskaart";
import { useTeamspelers } from "./gegevens";

export function Team() {
  const { mag } = useCoach();
  const team = useTeamspelers();
  const cijfers = useSpeeltijd();
  const spelers = [...(team.data?.spelers ?? [])].sort(opRugnummer);
  const vast = spelers.filter((s) => s.type === "vast").length;
  const invallers = spelers.length - vast;
  return (
    <main className="lhv-cinhoud" id="inhoud" aria-busy={team.isPending}>
      <div className="lhv-ckop">
        <h1 className="lhv-kop">Team</h1>
        {spelers.length > 0 && (
          <div className="lhv-ckop__acties">
            <span className="lhv-zacht">
              {vast} {vast === 1 ? "vaste speler" : "vaste spelers"}
              {invallers > 0 && `, ${invallers} ${invallers === 1 ? "invaller" : "invallers"}`}
            </span>
          </div>
        )}
      </div>
      {!team.data ? (
        team.isError ? (
          <Laadmelding opnieuw={() => void team.refetch()} />
        ) : (
          <div className="lhv-kaarten" aria-label="Laden">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="lhv-cskelet" style={{ height: 172 }} />
            ))}
          </div>
        )
      ) : spelers.length ? (
        <div className="lhv-kaarten">
          {spelers.map((s) =>
            isJa(mag("seizoen.speeltijd")) ? (
              <Link key={s.spelerId} to={`/coach/team/${s.spelerId}`} className="lhv-skaart lhv-skaart--team">
                <Kaartinhoud kaart={s} cijfers={cijfers.data} />
              </Link>
            ) : (
              <div key={s.spelerId} className="lhv-skaart lhv-skaart--team">
                <Kaartinhoud kaart={s} />
              </div>
            ),
          )}
        </div>
      ) : (
        <div className="lhv-leeg" style={{ padding: "var(--ruimte-7) 0" }}>
          <h2 className="lhv-leeg__titel">Nog geen spelers in dit team</h2>
          <p className="lhv-leeg__tekst">De clubbeheerder deelt de spelers in. Daarna zie je ze hier.</p>
        </div>
      )}
    </main>
  );
}
