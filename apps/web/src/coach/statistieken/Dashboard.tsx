/** C16 Teamdashboard: resultaten, doelpunten per helft, opkomst per training en de laatste wedstrijden (TAB-ANA-01). */
import type { Teamdashboard } from "@langshetveld/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../api/client";
import { useCoach } from "../omgeving";
import { Laadmelding } from "../Shell";
import { dagkort, datum } from "../start/regels";
import { periodenaam } from "../verloop/regels";
import { useClubpad, useMagWedstrijd, useWedstrijden } from "../wedstrijden/gegevens";
import { Wedstrijdrij } from "../wedstrijden/Programma";
import { doelpuntkolommen, laatsteWedstrijden, saldo, trainingkolommen } from "./regels";

/** De sleutel begint met "speeltijd": na het opslaan van een wedstrijd of aanwezigheid ververst dit mee. */
function useDashboard() {
  const { team } = useCoach();
  const basis = useClubpad();
  return useQuery({ queryKey: ["speeltijd", team.id, "dashboard"], queryFn: () => api<Teamdashboard>(`${basis}/teams/${team.id}/dashboard`) });
}

export function Dashboard() {
  const vraag = useDashboard();
  if (vraag.data) return <Overzicht d={vraag.data} />;
  if (vraag.isError) return <Laadmelding opnieuw={() => void vraag.refetch()} />;
  return (
    <div role="status" aria-label="Laden">
      <div className="lhv-cskelet" style={{ height: 100, marginBottom: 24 }} />
      <div className="lhv-c2">
        <div className="lhv-cskelet" style={{ height: 256 }} />
        <div className="lhv-cskelet" style={{ height: 256 }} />
      </div>
    </div>
  );
}

function Overzicht({ d }: { d: Teamdashboard }) {
  const laatste = laatsteWedstrijden(useWedstrijden().data?.items ?? []);
  const mag = useMagWedstrijd();
  if (!d.gespeeld && !d.trainingen?.length) {
    return (
      <div className="lhv-leeg" style={{ padding: "var(--ruimte-7) 0" }}>
        <h2 className="lhv-leeg__titel">Nog geen cijfers</h2>
        <p className="lhv-leeg__tekst">Vul na een wedstrijd het verloop in en bij een training de aanwezigheid. Dan zie je hier hoe het seizoen loopt.</p>
      </div>
    );
  }
  return (
    <>
      {d.gespeeld > 0 && (
        <div className="lhv-cijferrij lhv-cijferrij--team">
          <Cijfer n={d.gewonnen} tekst="gewonnen" />
          <Cijfer n={d.gelijk} tekst="gelijk" />
          <Cijfer n={d.verloren} tekst="verloren" />
          <Cijfer n={`${d.voor} – ${d.tegen}`} tekst="doelpunten" />
          <Cijfer n={saldo(d.voor, d.tegen)} tekst="doelsaldo" />
        </div>
      )}
      <div className="lhv-c2">
        <Doelpunten d={d} />
        {d.trainingen && <Trainingen trainingen={d.trainingen} />}
      </div>
      {laatste.length > 0 && (
        <section className="lhv-cblok" style={{ marginTop: 24 }}>
          <h2 className="lhv-kop" style={{ marginBottom: 12 }}>
            Laatste wedstrijden
          </h2>
          {laatste.map((w) => (
            <Wedstrijdrij key={w.id} w={w} nu={Date.now()} mag={mag} />
          ))}
        </section>
      )}
    </>
  );
}

function Doelpunten({ d }: { d: Teamdashboard }) {
  const kolommen = doelpuntkolommen(d.perPeriode);
  const naam = (periode: number) => periodenaam(periode, kolommen.length);
  const titel = `Doelpunten per ${kolommen.length === 4 ? "kwart" : "helft"}`;
  const leeg = !d.gespeeld ? "Nog geen gespeelde wedstrijden." : !kolommen.length ? "De wedstrijden zijn zonder helften gespeeld." : d.voor + d.tegen === 0 ? "Er is nog niet gescoord." : null;
  return (
    <section className="lhv-cblok">
      <div className="lhv-c-groepkop">
        <h2 className="lhv-kop">{titel}</h2>
        {!leeg && (
          <span className="lhv-legenda" aria-hidden="true">
            <span>
              <i />
              Voor
            </span>
            <span>
              <i className="tegen" />
              Tegen
            </span>
          </span>
        )}
      </div>
      {leeg ? (
        <p className="lhv-zacht">{leeg}</p>
      ) : (
        <>
          <div className="lhv-kolommen" aria-hidden="true">
            {kolommen.map((k) => (
              <div key={k.periode}>
                <div className="lhv-kolommen__paar">
                  <span>
                    {k.voor}
                    <i style={{ height: k.hoogteVoor }} />
                  </span>
                  <span>
                    {k.tegen}
                    <i className="tegen" style={{ height: k.hoogteTegen }} />
                  </span>
                </div>
                {naam(k.periode)}
              </div>
            ))}
          </div>
          <table className="lhv-visueel-verborgen">
            <caption>{titel}</caption>
            <thead>
              <tr>
                <th>Periode</th>
                <th>Voor</th>
                <th>Tegen</th>
              </tr>
            </thead>
            <tbody>
              {kolommen.map((k) => (
                <tr key={k.periode}>
                  <th scope="row">{naam(k.periode)}</th>
                  <td>{k.voor}</td>
                  <td>{k.tegen}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

function Trainingen({ trainingen }: { trainingen: NonNullable<Teamdashboard["trainingen"]> }) {
  const { kolommen, aanwezig, van, meer } = trainingkolommen(trainingen);
  return (
    <section className="lhv-cblok">
      <div className="lhv-c-groepkop">
        <h2 className="lhv-kop">Aanwezig bij trainingen</h2>
        {kolommen.length > 0 && (
          <span className="lhv-zacht">
            {meer ? `Laatste ${kolommen.length}, gemiddeld` : "Gemiddeld"} {aanwezig} van {van}
          </span>
        )}
      </div>
      {kolommen.length ? (
        <>
          <div className="lhv-kolommen" aria-hidden="true">
            {kolommen.map((k) => (
              <div key={k.trainingId} title={`${dagkort(k.datum)} ${datum(k.datum)}: ${k.aanwezig} van ${k.vastgelegd}`}>
                {k.aanwezig}
                <i style={{ height: k.hoogte }} />
                {k.dag}
              </div>
            ))}
          </div>
          <table className="lhv-visueel-verborgen">
            <caption>Aanwezig bij trainingen</caption>
            <tbody>
              {kolommen.map((k) => (
                <tr key={k.trainingId}>
                  <th scope="row">{datum(k.datum)}</th>
                  <td>
                    {k.aanwezig} van {k.vastgelegd}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="lhv-zacht">Nog geen aanwezigheid ingevuld.</p>
      )}
    </section>
  );
}

const Cijfer = ({ n, tekst }: { n: number | string; tekst: string }) => (
  <div>
    <strong>{n}</strong>
    <span>{tekst}</span>
  </div>
);
