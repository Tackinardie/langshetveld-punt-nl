/** C15 Speeltijd van het team: op rugnummer, met een streep voor het gemiddelde (TAB-WVB-05, LF-10). */
import type { SeizoenSpeeltijd } from "@langshetveld/shared";
import { Laadmelding } from "../Shell";
import { minuten, speeltijdtabel } from "../team/regels";
import { useSpeeltijd } from "../wedstrijden/gegevens";

export function Speeltijd() {
  const vraag = useSpeeltijd();
  if (vraag.data) return <Tabel s={vraag.data} />;
  if (vraag.isError) return <Laadmelding opnieuw={() => void vraag.refetch()} />;
  return <div className="lhv-cskelet" style={{ height: 520 }} role="status" aria-label="Laden" />;
}

function Tabel({ s }: { s: SeizoenSpeeltijd }) {
  const { team, overig, gemiddeld, streep } = speeltijdtabel(s);
  if (!s.metOpstelling) {
    return (
      <div className="lhv-leeg" style={{ padding: "var(--ruimte-7) 0" }}>
        <h2 className="lhv-leeg__titel">Nog geen speeltijd</h2>
        <p className="lhv-leeg__tekst">Maak een opstelling en vul na de wedstrijd het verloop in. Dan zie je hier hoeveel elke speler heeft gespeeld.</p>
      </div>
    );
  }
  const zonder = s.wedstrijden - s.metOpstelling;
  const rij = ({ speler, minuten: m, deel }: (typeof team)[number]) => (
    <tr key={speler.spelerId}>
      <td>
        <span className="lhv-zacht lhv-ctabel__nr">{speler.rugnummer ?? "–"}</span>
        {speler.naam}
      </td>
      <td>
        <div className="lhv-staaf" aria-hidden="true">
          <i style={{ width: `${deel}%` }} />
          <u style={{ left: `${streep}%` }} />
        </div>
      </td>
      <td className="r">{m}</td>
      <td className="r">{speler.basisplaatsen}×</td>
      <td className="r">{speler.vastgelegdTrainingen ? `${speler.aanwezigTrainingen} van ${speler.vastgelegdTrainingen}` : "–"}</td>
    </tr>
  );
  return (
    <section className="lhv-cblok">
      <div className="lhv-c-groepkop">
        <h2 className="lhv-kop">Speeltijd per speler</h2>
        <span className="lhv-legenda">
          <span>
            <i className="streep" />
            Gemiddeld {gemiddeld} {gemiddeld === 1 ? "minuut" : "minuten"}
          </span>
        </span>
      </div>
      <table className="lhv-ctabel">
        <thead>
          <tr>
            <th>Speler</th>
            <th style={{ width: "36%" }}>Van de {minuten(s.speelduur)} minuten</th>
            <th className="r">Minuten</th>
            <th className="r">Basis</th>
            <th className="r">Trainingen</th>
          </tr>
        </thead>
        <tbody>{team.map(rij)}</tbody>
        {overig.length > 0 && (
          <tbody>
            <tr>
              <th colSpan={5} scope="rowgroup" className="lhv-ctabel__groep">
                Nu niet in het team
              </th>
            </tr>
            {overig.map(rij)}
          </tbody>
        )}
      </table>
      {zonder > 0 && (
        <p className="lhv-zacht" style={{ marginTop: 12 }}>
          {zonder === 1 ? "Eén wedstrijd telt" : `${zonder} wedstrijden tellen`} niet mee voor de speeltijd: er was geen opstelling.
        </p>
      )}
    </section>
  );
}
