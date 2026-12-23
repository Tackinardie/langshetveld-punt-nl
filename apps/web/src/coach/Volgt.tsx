/** Onderdelen van de coach-app die in een volgende bouwstap komen (backlog E13–E18), en onbekende adressen. */
import { Link } from "react-router";

export function Volgt({ titel, tekst }: { titel: string; tekst: string }) {
  return (
    <main className="lhv-cinhoud" id="inhoud">
      <div className="lhv-ckop">
        <h1 className="lhv-kop">{titel}</h1>
      </div>
      <div className="lhv-leeg" style={{ padding: "var(--ruimte-7) 0" }}>
        <h2 className="lhv-leeg__titel">{titel === "Niet gevonden" ? "Ga terug naar Start" : "Dit onderdeel wordt nog gebouwd"}</h2>
        <p className="lhv-leeg__tekst">{tekst}</p>
        <Link to="/coach" className="lhv-knop lhv-knop--secundair">
          Naar Start
        </Link>
      </div>
    </main>
  );
}
