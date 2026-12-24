/**
 * Een wedstrijd met de tabbladen Selectie (C06) en Opstelling (C07). Beide werken aan dezelfde selectie, die met
 * één knop Opslaan wordt bewaard; daarom staat het concept hier en niet in het tabblad.
 */
import type { WedstrijdAntwoord, WedstrijdselectieAntwoord } from "@langshetveld/shared";
import { IconArrowLeft, IconPencil } from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useOutletContext, useParams } from "react-router";
import { api, foutmelding, type ApiFout } from "../../api/client";
import { ICOON } from "../../componenten/formulier";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useCoach } from "../omgeving";
import { Opslaanvraag } from "../Opslaanvraag";
import { Laadmelding } from "../Shell";
import { dagkort, datum, klok, uitslag } from "../start/regels";
import { Volgt } from "../Volgt";
import { kanVerloop } from "../verloop/regels";
import { useClubpad, useMagWedstrijd, useVerversWedstrijd, useWedstrijd } from "./gegevens";
import { conceptVan, isGewijzigd, plaatsVan, type Concept } from "./regels";
import { Keuze } from "./WedstrijdPaneel";

export type Wedstrijdscherm = {
  wedstrijd: WedstrijdAntwoord;
  /** De selectie zoals opgeslagen, met de spelers van het team. */
  opgeslagen: WedstrijdselectieAntwoord;
  concept: Concept;
  wijzig: (f: (c: Concept) => Concept) => void;
  magWijzigen: boolean;
};

export const useWedstrijdscherm = () => useOutletContext<Wedstrijdscherm>();

export function Wedstrijd() {
  const { wedstrijdId } = useParams();
  const { team } = useCoach();
  const basis = useClubpad();
  const wedstrijd = useWedstrijd(wedstrijdId);
  const selectie = useQuery({
    queryKey: ["selectie", wedstrijdId],
    queryFn: () => api<WedstrijdselectieAntwoord>(`${basis}/wedstrijden/${wedstrijdId}/selectie`),
  });
  const vragen = [wedstrijd, selectie];
  const fout = vragen.find((v) => v.isError && !v.data)?.error as ApiFout | undefined;
  if (fout?.status === 404 || fout?.status === 400 || (wedstrijd.data && wedstrijd.data.team.id !== team.id)) {
    return <Volgt titel="Niet gevonden" tekst="Deze wedstrijd bestaat niet (meer) of hoort bij een ander team." />;
  }
  if (fout) {
    return (
      <main className="lhv-cinhoud" id="inhoud">
        <Laadmelding opnieuw={() => vragen.forEach((v) => v.isError && void v.refetch())} />
      </main>
    );
  }
  if (!wedstrijd.data || !selectie.data) {
    return (
      <main className="lhv-cinhoud" aria-busy="true" aria-label="Laden">
        <div className="lhv-cskelet" style={{ height: 96, marginBottom: "var(--ruimte-5)" }} />
        <div className="lhv-cskelet" style={{ height: 480 }} />
      </main>
    );
  }
  return <Inhoud key={wedstrijd.data.id} wedstrijd={wedstrijd.data} opgeslagen={selectie.data} />;
}

function Inhoud({ wedstrijd: w, opgeslagen }: { wedstrijd: WedstrijdAntwoord; opgeslagen: WedstrijdselectieAntwoord }) {
  const basis = useClubpad();
  const client = useQueryClient();
  const ververs = useVerversWedstrijd();
  const mag = useMagWedstrijd();
  const toast = useToast();
  const plek = useLocation();
  const [bewerkt, setBewerkt] = useState<Concept | null>(null);
  const [conflict, setConflict] = useState<WedstrijdselectieAntwoord | null>(null);
  const concept = bewerkt ?? conceptVan(opgeslagen);
  const anders = isGewijzigd(bewerkt, opgeslagen);
  const gewijzigd = useCallback(() => anders, [anders]);
  const magWijzigen = mag.selectie && w.status !== "afgelast";

  const bewaren = useMutation<WedstrijdselectieAntwoord, ApiFout, Concept>({
    mutationFn: (c) => api(`${basis}/wedstrijden/${w.id}/selectie`, { methode: "PUT", body: c }),
    onSuccess: (s) => {
      client.setQueryData(["selectie", w.id], s);
      setBewerkt(null);
      void ververs(w.id);
      toast("Selectie en opstelling opgeslagen");
    },
    onError: (e) => {
      if (e.fout === "gewijzigd_door_ander") setConflict(e.gegevens.actueel as WedstrijdselectieAntwoord);
      else toast(e.velden[0]?.melding ?? foutmelding(e), "fout");
    },
  });
  const opslaan = () =>
    bewaren.mutateAsync(concept).then(
      () => true,
      () => false,
    );

  const pad = `/coach/wedstrijden/${w.id}`;
  const opgesteld = concept.spelers.filter((x) => x.basis && x.vak !== null).length;
  const scherm: Wedstrijdscherm = { wedstrijd: w, opgeslagen, concept, magWijzigen, wijzig: (f) => setBewerkt((c) => f(c ?? conceptVan(opgeslagen))) };
  return (
    <main className="lhv-cinhoud" id="inhoud">
      <div className="lhv-wkop">
        <Link to="/coach/wedstrijden" className="lhv-terug" aria-label="Terug naar wedstrijden">
          <IconArrowLeft {...ICOON} />
        </Link>
        <div>
          <h1 className="lhv-kop">{w.tegenstander}</h1>
          <p className="lhv-zacht">
            {dagkort(w.aanvang)} {datum(w.aanvang)}, {klok(w.aanvang)}, {plaatsVan(w)}
            {w.stand && `, ${w.status === "bezig" ? "tussenstand" : "uitslag"} ${uitslag(w)}`}
          </p>
        </div>
        <div className="lhv-wkop__acties">
          {anders && <span className="lhv-zacht">Niet opgeslagen</span>}
          {mag.beheren && (
            <Link to={`${pad}/wijzigen`} state={{ terug: plek.pathname }} className="lhv-terug" aria-label="Wedstrijd wijzigen" title="Wedstrijd wijzigen">
              <IconPencil {...ICOON} />
            </Link>
          )}
          {kanVerloop(w, Date.now()) &&
            (w.status === "gespeeld"
              ? mag.verslag && (
                  <Link to={`${pad}/verslag`} className="lhv-knop lhv-knop--secundair">
                    Verslag
                  </Link>
                )
              : mag.registreren && (
                  <Link to={`${pad}/verloop`} className="lhv-knop lhv-knop--secundair">
                    Verloop invullen
                  </Link>
                ))}
          {magWijzigen && (
            <button type="button" className="lhv-knop lhv-knop--primair" disabled={!anders || bewaren.isPending} onClick={() => void opslaan()}>
              Opslaan
            </button>
          )}
        </div>
      </div>
      <nav className="lhv-ctabs" aria-label="Wedstrijd">
        <NavLink to={`${pad}/selectie`} replace>
          Selectie ({concept.spelers.length})
        </NavLink>
        <NavLink to={`${pad}/opstelling`} replace>
          Opstelling ({opgesteld} van {w.spelvorm})
        </NavLink>
        {magWijzigen && (
          <p className="lhv-zacht">
            {plek.pathname.endsWith("/selectie") ? "Tik op een kaart om een speler te kiezen" : "Sleep een speler, of tik op de speler en dan op de plek"}
          </p>
        )}
      </nav>
      <Outlet context={scherm} />
      <Opslaanvraag
        gewijzigd={gewijzigd}
        tekst={`Je hebt de selectie of opstelling tegen ${w.tegenstander} gewijzigd en nog niet opgeslagen.`}
        opslaan={opslaan}
        binnen={(p) => p === pad || p === `${pad}/selectie` || p === `${pad}/opstelling`}
      />
      {conflict && (
        <Venster
          titel="Iemand anders heeft dit gewijzigd"
          bijSluiten={() => setConflict(null)}
          voet={
            <Keuze
              nee="Terug"
              ja="Nieuwste versie laden"
              bijNee={() => setConflict(null)}
              bijJa={() => {
                client.setQueryData(["selectie", w.id], conflict);
                setBewerkt(null);
                setConflict(null);
                void ververs(w.id);
              }}
            />
          }
        >
          <p>
            {conflict.opgeslagen
              ? `${conflict.opgeslagen.door ?? "Iemand anders"} heeft de selectie op ${datum(conflict.opgeslagen.op)} om ${klok(conflict.opgeslagen.op)} opgeslagen.`
              : "De selectie is intussen leeggemaakt."}{" "}
            Laad de nieuwste versie en breng je wijziging opnieuw aan.
          </p>
        </Venster>
      )}
    </main>
  );
}
