/** C14 Spelersprofiel: het seizoen van één speler (TAB-ONT-01), alleen uit teams waar de gebruiker een rol heeft. */
import type { Spelerseizoen } from "@langshetveld/shared";
import { IconAlertTriangle, IconArrowLeft } from "@tabler/icons-react";
import { Link, useParams } from "react-router";
import type { ApiFout } from "../../api/client";
import { ICOON } from "../../componenten/formulier";
import { Laadmelding } from "../Shell";
import { dagmaand } from "../start/regels";
import { Volgt } from "../Volgt";
import { POSITIE, REDEN } from "../wedstrijden/regels";
import { Silhouet } from "../wedstrijden/Spelerskaart";
import { useSpelerseizoen } from "./gegevens";
import { bijzonderheden, minuten, plekInTeams, posities, totalen, trainingtekst } from "./regels";

export function Speler() {
  const { spelerId = "" } = useParams();
  const vraag = useSpelerseizoen(spelerId);
  if (vraag.data) return <Profiel s={vraag.data} />;
  const status = (vraag.error as ApiFout | null)?.status;
  if (status === 404 || status === 400) return <Volgt titel="Niet gevonden" tekst="Deze speler bestaat niet (meer) of hoort bij een ander team." />;
  return (
    <main className="lhv-cinhoud" id="inhoud" aria-busy={vraag.isPending} aria-label={vraag.isError ? undefined : "Laden"}>
      {vraag.isError ? (
        <Laadmelding opnieuw={() => void vraag.refetch()} />
      ) : (
        <>
          <div className="lhv-cskelet" style={{ height: 48, width: 320, marginBottom: 24 }} />
          <div className="lhv-profiel">
            <div className="lhv-cskelet" style={{ height: 360 }} />
            <div className="lhv-cskelet" style={{ height: 360 }} />
          </div>
        </>
      )}
    </main>
  );
}

function Profiel({ s }: { s: Spelerseizoen }) {
  const t = totalen(s.wedstrijden);
  const training = trainingtekst(s.trainingen);
  const plekken = posities(s.wedstrijden);
  const teamnaam = new Map(s.teams.map((x) => [x.id, x.naam]));
  const [voornaam, ...rest] = s.naam.split(" ");
  const positie = s.voorkeursposities[0];
  return (
    <main className="lhv-cinhoud" id="inhoud">
      <div className="lhv-ckop">
        <Link to="/coach/team" className="lhv-terug" aria-label="Terug naar het team">
          <IconArrowLeft {...ICOON} />
        </Link>
        <div>
          <h1 className="lhv-kop">{s.naam}</h1>
          <p className="lhv-zacht">{plekInTeams(s.teams)}</p>
        </div>
        <div className="lhv-ckop__acties">
          {s.teams.length > 1 && <span className="lhv-zacht">Cijfers van {s.teams.length} teams samen</span>}
          {s.onbeschikbaar && (
            <span className="lhv-cstatus">
              <IconAlertTriangle {...ICOON} />
              {REDEN[s.onbeschikbaar]}
            </span>
          )}
        </div>
      </div>
      <div className="lhv-profiel">
        <div className="lhv-pkaart" aria-hidden="true">
          <b>{s.teams[0]?.rugnummer ?? "–"}</b>
          {positie && POSITIE[positie]}
          {s.profielfoto ? <img src={s.profielfoto} alt="" /> : <Silhouet />}
          <p>
            {voornaam}
            {rest.length > 0 && <br />}
            {rest.join(" ")}
          </p>
        </div>
        <div className="lhv-cstapel">
          <div className="lhv-cijferrij">
            <Cijfer n={t.minuten} tekst={t.minuten === 1 ? "minuut" : "minuten"} />
            <Cijfer n={`${t.basis}×`} tekst="basis" />
            <Cijfer n={t.doelpunten} tekst={t.doelpunten === 1 ? "doelpunt" : "doelpunten"} />
            <Cijfer n={t.assists} tekst={t.assists === 1 ? "assist" : "assists"} />
            <Cijfer n={t.kaarten} tekst={t.kaarten === 1 ? "kaart" : "kaarten"} />
          </div>
          <section className="lhv-cblok">
            <h2 className="lhv-kop" style={{ marginBottom: 12 }}>
              Wedstrijden
            </h2>
            {s.wedstrijden.length ? (
              <table className="lhv-ctabel lhv-ctabel--ruim">
                <thead>
                  <tr>
                    <th>Datum</th>
                    <th>Tegenstander</th>
                    <th style={{ width: "26%" }}>Speeltijd</th>
                    <th className="r">Minuten</th>
                    <th>
                      <span className="lhv-visueel-verborgen">Bijzonderheden</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {s.wedstrijden.map((w) => (
                    <tr key={w.wedstrijdId}>
                      <td>{dagmaand(w.aanvang)}</td>
                      <td>
                        <b>{w.tegenstander}</b>
                        {w.teamId !== s.teams[0]?.id && <small>met {teamnaam.get(w.teamId)}</small>}
                      </td>
                      <td>
                        {w.opstelling && (
                          <div className="lhv-staaf" aria-hidden="true">
                            <i style={{ width: `${w.speelduur ? Math.min(100, (100 * w.seconden) / w.speelduur) : 0}%` }} />
                          </div>
                        )}
                      </td>
                      <td className="r">{w.opstelling ? minuten(w.seconden) : "–"}</td>
                      <td>{bijzonderheden(w)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="lhv-zacht">Nog geen gespeelde wedstrijden in de selectie.</p>
            )}
          </section>
        </div>
      </div>
      <div className="lhv-c2" style={{ marginTop: 24 }}>
        <section className="lhv-cblok">
          <h2 className="lhv-kop" style={{ marginBottom: 12 }}>
            Trainingen
          </h2>
          {training.totaal ? (
            <>
              <div className="lhv-kern" style={{ marginBottom: 12 }}>
                <span>
                  <strong>
                    {training.aanwezig} van {training.totaal}
                  </strong>
                  aanwezig
                </span>
              </div>
              <div className="lhv-staaf" aria-hidden="true">
                <i style={{ width: `${(100 * training.aanwezig) / training.totaal}%` }} />
              </div>
              {training.uitleg.map((regel, i) => (
                <p key={regel} className="lhv-zacht" style={{ marginTop: i ? 4 : 12 }}>
                  {regel}
                </p>
              ))}
            </>
          ) : (
            <p className="lhv-zacht">Nog geen aanwezigheid ingevuld.</p>
          )}
        </section>
        <section className="lhv-cblok">
          <h2 className="lhv-kop" style={{ marginBottom: 12 }}>
            Posities
          </h2>
          {plekken.map((p) => (
            <div key={p.naam} className="lhv-regel">
              <span>{p.naam}</span>
              <b>{p.keer}×</b>
            </div>
          ))}
          {!plekken.length && <p className="lhv-zacht">Nog niet in een opstelling gespeeld.</p>}
        </section>
      </div>
    </main>
  );
}

const Cijfer = ({ n, tekst }: { n: number | string; tekst: string }) => (
  <div>
    <strong>{n}</strong>
    <span>{tekst}</span>
  </div>
);
