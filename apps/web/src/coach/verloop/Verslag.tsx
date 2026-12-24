/** C12 Verslag: uitslag, tijdlijn, speeltijd per speler en de opstelling waarmee het team begon (TAB-ANA-02). */
import { plekken, wedstrijdminuut, type Wedstrijdverslag } from "@langshetveld/shared";
import { IconInfoCircle, IconPencil } from "@tabler/icons-react";
import { Link, Navigate, useParams } from "react-router";
import { ICOON } from "../../componenten/formulier";
import { useCoach } from "../omgeving";
import { useMagWedstrijd } from "../wedstrijden/gegevens";
import { Lijnen } from "../wedstrijden/Opstelling";
import { formatieVan, lijstnamen } from "../wedstrijden/plaatsen";
import { opRugnummer } from "../wedstrijden/regels";
import { Kop, Scorebord, Tijdlijn, Wachten } from "./delen";
import { useVerslag } from "./gegevens";
import { kanVerloop, tijdlijn } from "./regels";

export function Verslag() {
  const { wedstrijdId = "" } = useParams();
  const mag = useMagWedstrijd();
  const { team } = useCoach();
  const verslag = useVerslag(wedstrijdId, mag.verslag);
  const v = verslag.data;
  if (!mag.verslag) return <Navigate to="/coach/wedstrijden" replace />;
  if (!v || v.wedstrijd.team.id !== team.id) return <Wachten vragen={[verslag]} wedstrijd={v?.wedstrijd} />;
  return <Inhoud v={v} />;
}

function Inhoud({ v }: { v: Wedstrijdverslag }) {
  const w = v.wedstrijd;
  const mag = useMagWedstrijd();
  const pad = `/coach/wedstrijden/${w.id}`;
  const kan = kanVerloop(w, Date.now());
  const spelers = [...v.spelers].sort(opRugnummer);
  // Ook wie niet in de selectie stond maar wel in de tijdlijn voorkomt, telt mee voor een korte naam zonder verwarring.
  const personen = new Map(
    [...spelers.map((s) => ({ spelerId: s.spelerId, naam: s.naam })), ...v.tijdlijn.flatMap((t) => [t.speler, t.tweedeSpeler].flatMap((p) => (p ? [{ spelerId: p.id, naam: p.naam }] : [])))].map((p) => [
      p.spelerId,
      p,
    ]),
  );
  const namen = lijstnamen([...personen.values()]);
  const delen = tijdlijn(
    v.tijdlijn.map((t) => ({ ...t, speler: t.speler && namen.get(t.speler.id)!, tweede: t.tweedeSpeler && namen.get(t.tweedeSpeler.id)! })),
    w,
  );
  const basis = spelers.filter((s) => s.vak !== null);
  const speeltijdBekend = spelers.some((s) => s.basis);
  const formatie = formatieVan(w, w.spelvorm);
  const opstellingWijzigen = mag.selectie && (
    <Link to={`${pad}/opstelling`} className="lhv-knop lhv-knop--tekst">
      {basis.length ? "Wijzigen" : "Opstelling maken"}
    </Link>
  );
  return (
    <main className="lhv-cinhoud" id="inhoud">
      <Kop w={w}>
        {mag.registreren && kan && (
          <Link to={`${pad}/verloop`} className="lhv-knop lhv-knop--secundair">
            <IconPencil {...ICOON} />
            {w.status === "gespeeld" ? "Verloop wijzigen" : "Verloop invullen"}
          </Link>
        )}
      </Kop>
      {w.status !== "gespeeld" && (
        <div className="lhv-cmelding">
          <IconInfoCircle {...ICOON} />
          {w.status === "afgelast" ? "Deze wedstrijd is afgelast." : kan ? "Het verloop is nog niet klaar. Deze stand en speeltijd zijn voorlopig." : "Deze wedstrijd is nog niet gespeeld."}
        </div>
      )}
      <Scorebord w={w} stand={v.stand} />
      <div className="lhv-c2">
        <section className="lhv-cblok">
          <h2 className="lhv-kop">Verloop</h2>
          <Tijdlijn delen={delen} w={w} minuut={(r) => wedstrijdminuut(r, w.minutenPerPeriode)} />
        </section>
        <section className="lhv-cblok">
          <h2 className="lhv-kop" style={{ marginBottom: 12 }}>
            Speeltijd
          </h2>
          {speeltijdBekend ? (
            <table className="lhv-ctabel">
              <thead>
                <tr>
                  <th>Speler</th>
                  <th>
                    <span className="lhv-visueel-verborgen">Begon als</span>
                  </th>
                  <th className="r">Minuten</th>
                </tr>
              </thead>
              <tbody>
                {spelers.map((s) => (
                  <tr key={s.spelerId}>
                    <td title={s.naam}>
                      <span className="lhv-zacht" style={{ display: "inline-block", width: 28 }}>
                        {s.rugnummer ?? "–"}
                      </span>
                      {namen.get(s.spelerId)}
                    </td>
                    <td>{s.basis ? "Basis" : <span className="lhv-zacht">Wissel</span>}</td>
                    <td className="r">{Math.round(s.seconden / 60)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="lhv-zacht">Zonder opstelling is de speeltijd niet bekend.</p>
          )}
          {(basis.length > 0 || mag.selectie) && (
            <div className="lhv-regel" style={{ margin: "24px 0 8px", padding: 0, border: 0 }}>
              <h2 className="lhv-kop">Opstelling{basis.length ? ` ${formatie}` : ""}</h2>
              {opstellingWijzigen}
            </div>
          )}
          {basis.length > 0 && (
            <div className="lhv-c-veld lhv-c-veld--klein" role="list" aria-label="Opstelling">
              <Lijnen portret={false} />
              {plekken(formatie).map((p) => {
                const s = basis.find((x) => x.vak === p.vak);
                return (
                  s && (
                    <span key={p.vak} role="listitem" className="lhv-fiche lhv-fiche--klein" style={{ left: `${p.diepte}%`, top: `${p.breedte}%` }} title={s.naam} aria-label={`${s.naam}, ${p.naam.toLowerCase()}`}>
                      <i aria-hidden="true">{s.rugnummer ?? namen.get(s.spelerId)!.slice(0, 2)}</i>
                    </span>
                  )
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
