/** C10 Aanwezigheid bij een training: iedereen aanwezig, en daarna de uitzonderingen. */
import { AANWEZIGHEID_REDEN_MAX, type AanwezigheidAntwoord } from "@langshetveld/shared";
import { IconArrowLeft } from "@tabler/icons-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { api, foutmelding, type ApiFout } from "../../api/client";
import { PORTRET, useMediaQuery } from "../../beheer/useSchermbreedte";
import { ICOON, MeldingFout } from "../../componenten/formulier";
import { useToast } from "../../componenten/toast";
import { useCoach } from "../omgeving";
import { Opslaanvraag } from "../Opslaanvraag";
import { Laadmelding } from "../Shell";
import { dagkort, datum as datumtekst, isJa } from "../start/regels";
import { useClubpad } from "../wedstrijden/gegevens";
import { korteNamen } from "../wedstrijden/plaatsen";
import { opRugnummer } from "../wedstrijden/regels";
import { useAanwezigheid, useTraining, useVerversTraining } from "./gegevens";
import { invullingVan, kies, restAanwezig, STATUSSEN, teBewaren, tellers, veldVan, type Wijzigingen } from "./regels";

type Speler = AanwezigheidAntwoord["spelers"][number];

export function AanwezigheidPagina() {
  const { trainingId = "" } = useParams();
  const { team, mag } = useCoach();
  const training = useTraining(trainingId);
  const aanwezigheid = useAanwezigheid(trainingId);
  const vragen = [training, aanwezigheid];
  const fout = vragen.find((v) => v.isError && !v.data)?.error as ApiFout | undefined;
  if (fout?.status === 404 || (training.data && training.data.team.id !== team.id)) {
    return (
      <main className="lhv-cinhoud" id="inhoud">
        <div className="lhv-leeg" style={{ padding: "var(--ruimte-7) 0" }}>
          <h1 className="lhv-leeg__titel">Deze training bestaat niet (meer)</h1>
          <Link to="/coach/trainingen" className="lhv-knop lhv-knop--primair">
            Naar de kalender
          </Link>
        </div>
      </main>
    );
  }
  if (fout) {
    return (
      <main className="lhv-cinhoud" id="inhoud">
        <Laadmelding opnieuw={() => vragen.forEach((v) => v.isError && void v.refetch())} />
      </main>
    );
  }
  const t = training.data;
  if (!t || !aanwezigheid.data) {
    return (
      <main className="lhv-cinhoud" id="inhoud" aria-busy="true" aria-label="Laden">
        <div className="lhv-cskelet" style={{ height: 48, width: 320, marginBottom: 24 }} />
        <div className="lhv-cskelet" style={{ height: 520 }} />
      </main>
    );
  }
  return (
    <Invullen
      key={t.id}
      id={t.id}
      dag={t.datum}
      kop={`${dagkort(t.datum)} ${datumtekst(t.datum)}`}
      onder={["Training", `${t.begintijd} – ${t.eindtijd}`, veldVan(t)].filter(Boolean).join(", ")}
      afgelast={t.status === "afgelast"}
      magInvullen={isJa(mag("aanwezigheid.registreren"))}
      spelers={aanwezigheid.data.spelers}
    />
  );
}

function Invullen(p: { id: string; dag: string; kop: string; onder: string; afgelast: boolean; magInvullen: boolean; spelers: Speler[] }) {
  const { id, kop } = p;
  const basis = useClubpad();
  const client = useQueryClient();
  const ververs = useVerversTraining();
  const toast = useToast();
  const portret = useMediaQuery(PORTRET);
  const [wijzigingen, setWijzigingen] = useState<Wijzigingen>({});
  const klaar = useRef(false);
  const spelers = [...p.spelers].sort(opRugnummer);
  const kort = korteNamen(spelers);
  /** Voornamen, zoals op het veld; is dat niet genoeg om twee spelers te onderscheiden, dan de hele naam. */
  const naamVan = (s: Speler) => {
    const naam = kort.get(s.spelerId)!;
    return [...kort.values()].filter((n) => n === naam).length > 1 ? s.naam : naam;
  };
  const open = teBewaren(spelers, wijzigingen);
  const aantal = tellers(spelers, wijzigingen);
  const anders = open.length > 0;
  const gewijzigd = useCallback(() => anders && !klaar.current, [anders]);
  const bewerkbaar = p.magInvullen && !p.afgelast;

  const bewaren = useMutation<AanwezigheidAntwoord, ApiFout>({
    mutationFn: () => api(`${basis}/trainingen/${id}/aanwezigheid`, { methode: "PUT", body: { spelers: open } }),
    onSuccess: (antwoord) => {
      client.setQueryData(["aanwezigheid", id], antwoord);
      setWijzigingen({});
      void ververs(id);
      toast("Aanwezigheid opgeslagen");
    },
  });
  const opslaan = () =>
    bewaren.mutateAsync().then(
      () => (klaar.current = true),
      () => false,
    );
  const wijzig = (nieuw: Wijzigingen) => {
    klaar.current = false;
    setWijzigingen(nieuw);
  };

  const helft = Math.ceil(spelers.length / 2);
  const kolommen = portret ? [spelers] : [spelers.slice(0, helft), spelers.slice(helft)];
  const bezig = bewaren.isPending;

  return (
    <main className="lhv-cinhoud" id="inhoud">
      <div className="lhv-ckop lhv-ckop--vast">
        <Link to={`/coach/trainingen?dag=${p.dag}`} className="lhv-terug" aria-label="Terug naar de kalender">
          <IconArrowLeft {...ICOON} />
        </Link>
        <div>
          <h1 className="lhv-kop">{kop}</h1>
          <p className="lhv-zacht">{p.onder}</p>
        </div>
        {bewerkbaar && (
          <div className="lhv-ckop__acties">
            <span className="lhv-zacht" role="status">
              {anders ? "Niet opgeslagen" : ""}
            </span>
            <button type="button" className="lhv-knop lhv-knop--primair" disabled={!anders || bezig} onClick={() => void opslaan()}>
              Opslaan
            </button>
          </div>
        )}
      </div>
      {bewaren.error && (
        <div style={{ marginBottom: 16 }}>
          <MeldingFout titel={foutmelding(bewaren.error)} />
        </div>
      )}
      {p.afgelast && <div className="lhv-cmelding lhv-cmelding--let">Deze training is afgelast. De aanwezigheid telt niet mee.</div>}
      <div className="lhv-tellers">
        <span>
          <strong>{aantal.aanwezig}</strong>aanwezig
        </span>
        <span>
          <strong>{aantal.afgemeld}</strong>afgemeld
        </span>
        <span>
          <strong>{aantal.afwezig_zonder_bericht}</strong>afwezig
        </span>
        <span>
          <strong>{aantal.geblesseerd}</strong>geblesseerd
        </span>
        {bewerkbaar && (
          <button
            type="button"
            className="lhv-knop lhv-knop--secundair"
            style={{ marginLeft: "auto" }}
            disabled={!aantal.leeg || bezig}
            onClick={() => wijzig(restAanwezig(spelers, wijzigingen))}
          >
            {aantal.leeg && aantal.leeg < spelers.length ? "Rest aanwezig" : "Iedereen aanwezig"}
          </button>
        )}
      </div>
      {!spelers.length && <p className="lhv-zacht">Er staan nog geen spelers in dit team.</p>}
      <div className="lhv-aanw">
        {kolommen.map((kolom, k) => (
          <div key={k}>
            {kolom.map((s) => {
              const nu = invullingVan(s, wijzigingen);
              return (
                <div key={s.spelerId} className="lhv-aanw__rij">
                  <b>{s.rugnummer ?? "–"}</b>
                  <span>{naamVan(s)}</span>
                  <div className="lhv-segment" role="group" aria-label={s.naam}>
                    {STATUSSEN.map(({ waarde, label }) => (
                      <button
                        key={waarde}
                        type="button"
                        aria-pressed={nu.status === waarde}
                        disabled={!bewerkbaar || bezig}
                        onClick={() => wijzig(kies(s, wijzigingen, waarde))}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {nu.status === "afgemeld" && (bewerkbaar || nu.reden) && (
                    <input
                      className="lhv-aanw__reden"
                      aria-label={`Reden van afmelden, ${s.naam}`}
                      placeholder="Reden (mag leeg blijven)"
                      maxLength={AANWEZIGHEID_REDEN_MAX}
                      value={nu.reden}
                      disabled={!bewerkbaar || bezig}
                      onChange={(e) => wijzig({ ...wijzigingen, [s.spelerId]: { status: "afgemeld", reden: e.target.value } })}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <Opslaanvraag gewijzigd={gewijzigd} tekst={`Je hebt de aanwezigheid van ${kop.toLowerCase()} nog niet opgeslagen.`} opslaan={opslaan} />
    </main>
  );
}
