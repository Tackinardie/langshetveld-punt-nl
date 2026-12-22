/** Zelf proberen: een wedstrijd registreren zoals dat straks in de coach-app op de telefoon gaat. */
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { begin, bekijk, klok, PERIODE_SECONDEN, SELECTIE, spelerVan, verder } from "./demo";

type Keuze = null | { wat: "doelpunt" } | { wat: "eruit" } | { wat: "erin"; eruit: string };

export function Proefwedstrijd() {
  const [d, doe] = useReducer(verder, undefined, begin);
  const [keuze, setKeuze] = useState<Keuze>(null);
  const [loopt, setLoopt] = useState(true);
  const [inBeeld, setInBeeld] = useState(false);
  const plek = useRef<HTMLDivElement>(null);
  const v = useMemo(() => bekijk(d), [d]);
  const stil = v.rust || v.afgelopen;

  useEffect(() => {
    if (!plek.current) return;
    const o = new IntersectionObserver(([e]) => setInBeeld(!!e?.isIntersecting));
    o.observe(plek.current);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!loopt || !inBeeld || stil || keuze) return;
    const i = window.setInterval(() => doe({ doe: "tik" }), 1000);
    return () => window.clearInterval(i);
  }, [loopt, inBeeld, stil, keuze]);

  const kies = (id: string | null) => {
    if (!keuze) return;
    if (keuze.wat === "doelpunt") {
      doe({ doe: "voor", speler: id });
      setKeuze(null);
    } else if (keuze.wat === "eruit" && id) setKeuze({ wat: "erin", eruit: id });
    else if (keuze.wat === "erin" && id) {
      doe({ doe: "wissel", eruit: keuze.eruit, erin: id });
      setKeuze(null);
    }
  };
  const teKiezen = SELECTIE.filter((s) => (keuze?.wat === "erin" ? !v.opVeld.has(s.id) : v.opVeld.has(s.id)));
  const minuut = (g: { periode: number | null; seconde: number | null }) => `${Math.floor((((g.periode ?? 1) - 1) * PERIODE_SECONDEN + (g.seconde ?? 0)) / 60)}'`;

  return (
    <div className="site-proef" ref={plek} data-theme="coach">
      <div className="site-telefoon">
        <div className="site-telefoon__scherm">
          <div className="site-score">
            <span>WAT</span>
            <b key={`${v.stand.voor}-${v.stand.tegen}`} aria-live="polite" aria-label={`Stand: De Waterkant ${v.stand.voor}, SV Oostkade ${v.stand.tegen}`}>
              {v.stand.voor}–{v.stand.tegen}
            </b>
            <span>OOS</span>
            <time>{klok(d.seconde)}</time>
          </div>
          <div className="site-periode">
            <span>{v.afgelopen ? "Afgelopen" : v.rust ? "Rust" : `${d.periode}e helft`} · JO11-1</span>
            {!stil && (
              <button type="button" onClick={() => setLoopt(!loopt)}>
                {loopt ? "Pauze" : "Verder"}
              </button>
            )}
          </div>

          {keuze ? (
            <div className="site-kies" role="group" aria-label="Kies een speler">
              <h3>{keuze.wat === "doelpunt" ? "Wie scoorde?" : keuze.wat === "eruit" ? "Wie gaat eruit?" : `Wie komt erin voor ${spelerVan(keuze.eruit)?.naam}?`}</h3>
              <div>
                {teKiezen.map((s) => (
                  <button key={s.id} type="button" onClick={() => kies(s.id)}>
                    <b>{s.nr}</b>
                    {s.naam}
                  </button>
                ))}
              </div>
              <button type="button" className="site-kies__later" onClick={() => (keuze.wat === "doelpunt" ? kies(null) : setKeuze(null))}>
                {keuze.wat === "doelpunt" ? "Later invullen" : "Annuleren"}
              </button>
            </div>
          ) : (
            <>
              <div className="site-knoppen">
                {stil ? (
                  <button type="button" className="site-knoppen__goal" onClick={() => doe({ doe: v.rust ? "helft" : "opnieuw" })}>
                    {v.rust ? "Start 2e helft" : "Speel opnieuw"}
                  </button>
                ) : (
                  <>
                    <button type="button" className="site-knoppen__goal" onClick={() => setKeuze({ wat: "doelpunt" })}>
                      Doelpunt
                    </button>
                    <button type="button" onClick={() => setKeuze({ wat: "eruit" })}>
                      Wissel
                    </button>
                    <button type="button" onClick={() => doe({ doe: "tegen" })}>
                      Tegendoelpunt
                    </button>
                  </>
                )}
              </div>
              <ol className="site-tijdlijn" aria-label="Tijdlijn">
                {v.tijdlijn.slice(0, 4).map((g) => (
                  <li key={g.id} data-soort={g.soort}>
                    <b>{minuut(g)}</b>
                    {g.soort === "wissel" ? (
                      <span>
                        {spelerVan(g.tweedeSpelerId)?.naam} erin, {spelerVan(g.spelerId)?.naam} eruit
                      </span>
                    ) : g.soort === "doelpunt_voor" ? (
                      <span>Doelpunt{g.spelerId ? ` van ${spelerVan(g.spelerId)?.naam}` : ""}</span>
                    ) : (
                      <span>Tegendoelpunt</span>
                    )}
                  </li>
                ))}
              </ol>
              <button type="button" className="site-terug" disabled={!v.tijdlijn.length} onClick={() => doe({ doe: "terug" })}>
                Laatste ongedaan maken
              </button>
            </>
          )}
        </div>
      </div>

      <div className="site-speeltijd">
        <h3>Speeltijd, minuut {Math.floor(v.verstreken / 60)}</h3>
        <ul>
          {SELECTIE.map((s) => {
            const sec = v.seconden.get(s.id) ?? 0;
            const veld = v.opVeld.has(s.id);
            return (
              <li key={s.id} data-veld={veld || undefined}>
                <b>{s.nr}</b>
                <span>{s.naam}</span>
                <i>
                  <em style={{ width: `${(sec / Math.max(1, v.verstreken)) * 100}%` }} />
                </i>
                <span>{Math.floor(sec / 60)} min</span>
                <span>{veld ? "Veld" : "Bank"}</span>
              </li>
            );
          })}
        </ul>
        <p>Op rugnummer, niet op minuten: bij jeugd maken we geen ranglijst.</p>
      </div>
    </div>
  );
}
