/** C09 Training toevoegen of wijzigen. Een vaste training wijzigen raakt alleen die ene training (W6). */
import { THEMA_MAX, type TrainingAntwoord, type Trainingsopties } from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { api, ApiFout, foutmelding } from "../../api/client";
import { Segment } from "../../componenten/blok";
import { KeuzeVeld, MeldingFout, TekstVeld } from "../../componenten/formulier";
import { Paneel } from "../../componenten/paneel";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useCoach } from "../omgeving";
import { Opslaanvraag } from "../Opslaanvraag";
import { dagkort, datum as datumtekst, isJa } from "../start/regels";
import { useClubpad } from "../wedstrijden/gegevens";
import { Groep, Keuze } from "../wedstrijden/WedstrijdPaneel";
import { useTraining, useVerversTraining } from "./gegevens";
import { aantalTrainingen, controleer, formulierVan, invoerVan, leegFormulier, vasteDagen, veldkeuzes, veldVan, type Formulier } from "./regels";

const HERHALEN = [
  { waarde: "eenmalig", label: "Eenmalig" },
  { waarde: "wekelijks", label: "Elke week" },
] as const;

export function TrainingPaneel() {
  const { trainingId } = useParams();
  const [zoek] = useSearchParams();
  const { team, mag } = useCoach();
  const basis = useClubpad();
  const navigate = useNavigate();
  const beheren = isJa(mag("training.beheren"));
  const dag = zoek.get("dag") ?? "";
  const sluit = (naar = dag) => void navigate(`/coach/trainingen${naar ? `?dag=${naar}` : ""}`);
  const opties = useQuery({
    queryKey: ["trainingsopties", team.id],
    queryFn: () => api<Trainingsopties>(`${basis}/teams/${team.id}/trainingsopties`),
    enabled: beheren,
  });
  const training = useTraining(trainingId);
  if (!beheren) return <Navigate to="/coach/trainingen" replace />;
  const titel = trainingId ? "Training wijzigen" : "Training toevoegen";
  const vragen = [opties, ...(trainingId ? [training] : [])];
  const fout = vragen.find((v) => v.isError && !v.data)?.error as ApiFout | undefined;
  if (fout || (training.data && training.data.team.id !== team.id)) {
    return (
      <Paneel titel={titel} bijSluiten={() => sluit()}>
        <MeldingFout titel={!fout || fout.status === 404 ? "Deze training bestaat niet (meer)" : foutmelding(fout)} />
        {fout && fout.status !== 404 && (
          <button type="button" className="lhv-knop lhv-knop--secundair" style={{ alignSelf: "flex-start" }} onClick={() => vragen.forEach((v) => void v.refetch())}>
            Opnieuw proberen
          </button>
        )}
      </Paneel>
    );
  }
  if (!opties.data || (trainingId && !training.data)) {
    return (
      <Paneel titel={titel} bijSluiten={() => sluit()}>
        <div className="lhv-cskelet" style={{ height: 420, background: "var(--vlak-basis)" }} aria-label="Laden" />
      </Paneel>
    );
  }
  return <Invullen key={trainingId ?? "nieuw"} titel={titel} opties={opties.data} actueel={training.data ?? null} dag={dag} sluit={sluit} />;
}

function Invullen(p: { titel: string; opties: Trainingsopties; actueel: TrainingAntwoord | null; dag: string; sluit: (naar?: string) => void }) {
  const { titel, opties, sluit } = p;
  const { seizoen, vasteTrainingen } = opties;
  const { team } = useCoach();
  const basis = useClubpad();
  const ververs = useVerversTraining();
  const toast = useToast();
  // De training zoals het formulier haar kent: zo valt een wijziging van een ander op bij het opslaan (B5).
  const [bron, setBron] = useState(p.actueel);
  const [begin, setBegin] = useState<Formulier>(() =>
    p.actueel ? formulierVan(p.actueel) : leegFormulier(vasteTrainingen, p.dag >= seizoen.startdatum && p.dag <= seizoen.einddatum ? p.dag : ""),
  );
  const [f, setF] = useState(begin);
  const [getoond, setGetoond] = useState(false);
  const [vraag, setVraag] = useState<"verwijderen" | "gewijzigd" | null>(null);
  /** Dezelfde sleutel bij opnieuw proberen, zodat een training nooit dubbel in de kalender komt. */
  const [sleutel] = useState(() => crypto.randomUUID());
  const klaar = useRef(false);
  const anders = JSON.stringify(f) !== JSON.stringify(begin);
  const gewijzigd = useCallback(() => anders && !klaar.current, [anders]);
  const zet = (deel: Partial<Formulier>) => setF((x) => ({ ...x, ...deel }));

  const bewaren = useMutation<TrainingAntwoord, ApiFout>({
    mutationFn: () =>
      bron
        ? api(`${basis}/trainingen/${bron.id}`, { methode: "PATCH", body: { versie: bron.versie, ...invoerVan(f, false) } })
        : api(`${basis}/teams/${team.id}/trainingskalender`, { body: { id: sleutel, ...invoerVan(f, true) } }),
    onError: (e) => {
      if (e.fout === "gewijzigd_door_ander") setVraag("gewijzigd");
    },
  });
  const verwijderen = useMutation<void, ApiFout>({ mutationFn: () => api(`${basis}/trainingen/${bron!.id}`, { methode: "DELETE" }) });

  const fout = bewaren.error?.fout === "gewijzigd_door_ander" ? null : bewaren.error;
  const eigen = getoond ? controleer(f) : {};
  const veldfout = (naam: keyof Formulier, ...api_: string[]) => eigen[naam] ?? [naam, ...api_].map((n) => fout?.veld(n)).find(Boolean);
  const algemeen = fout && !fout.velden.length ? foutmelding(fout) : verwijderen.error ? foutmelding(verwijderen.error) : null;
  const aantal = aantalTrainingen(f);

  const opslaan = async () => {
    setGetoond(true);
    if (Object.keys(controleer(f)).length) return false;
    if (!bron || anders) {
      try {
        const t = await bewaren.mutateAsync();
        void ververs(t.id);
        toast(bron ? "Training gewijzigd" : aantal > 1 ? `${aantal} trainingen toegevoegd` : "Training toegevoegd");
      } catch {
        return false;
      }
    }
    klaar.current = true;
    return true;
  };
  const verwijder = async () => {
    try {
      await verwijderen.mutateAsync();
      klaar.current = true;
      void ververs();
      toast("Training verwijderd");
      sluit(bron!.datum);
    } catch {
      setVraag(null);
    }
  };
  const nieuwste = () => {
    const t = bewaren.error?.gegevens.actueel as TrainingAntwoord;
    setBron(t);
    setBegin(formulierVan(t));
    setF(formulierVan(t));
    bewaren.reset();
    setVraag(null);
    void ververs(t.id);
  };

  const bezig = bewaren.isPending || verwijderen.isPending;
  const velden = veldkeuzes(opties.velden);
  // Een veld dat de club intussen niet meer gebruikt, blijft bij deze training zichtbaar.
  if (begin.veld && bron && !velden.some((v) => v.waarde === begin.veld)) velden.push({ waarde: begin.veld, label: veldVan(bron)! });
  const vast = vasteDagen(vasteTrainingen);

  return (
    <>
      <Paneel
        titel={titel}
        bijSluiten={() => sluit()}
        bijVersturen={(e) => {
          e.preventDefault();
          void opslaan().then((ok) => ok && sluit(f.datum));
        }}
        voet={
          <>
            <button type="submit" className="lhv-knop lhv-knop--primair" disabled={bezig}>
              Opslaan
            </button>
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => sluit()}>
              Annuleren
            </button>
          </>
        }
      >
        {algemeen && <MeldingFout titel={algemeen} />}
        <TekstVeld label="Datum" type="date" min={seizoen.startdatum} max={seizoen.einddatum} waarde={f.datum} bijWijzigen={(datum) => zet({ datum })} fout={veldfout("datum")} />
        <div className="lhv-cform__rij">
          <TekstVeld label="Begin" type="time" waarde={f.begintijd} bijWijzigen={(begintijd) => zet({ begintijd })} fout={veldfout("begintijd")} />
          <TekstVeld label="Einde" type="time" waarde={f.eindtijd} bijWijzigen={(eindtijd) => zet({ eindtijd })} fout={veldfout("eindtijd")} />
        </div>
        <KeuzeVeld label="Veld" waarde={f.veld} opties={[{ waarde: "", label: "Nog niet bekend" }, ...velden]} bijWijzigen={(veld) => zet({ veld })} fout={veldfout("veld", "veldId", "deelveld")} />
        <TekstVeld label="Thema (mag leeg blijven)" waarde={f.thema} maxLength={THEMA_MAX} placeholder="bijv. passen onder druk" bijWijzigen={(thema) => zet({ thema })} fout={veldfout("thema")} />
        {bron ? (
          bron.uitReeks && <p className="lhv-zacht">Je wijzigt alleen deze training. De andere vaste trainingen blijven zoals ze zijn; die beheert de club.</p>
        ) : (
          <>
            <Groep label="Herhalen">
              <Segment label="Herhalen" opties={HERHALEN} waarde={f.herhalen} bijWijzigen={(herhalen) => zet({ herhalen })} />
            </Groep>
            {f.herhalen === "wekelijks" && (
              <TekstVeld
                label="Tot en met"
                type="date"
                min={f.datum || seizoen.startdatum}
                max={seizoen.einddatum}
                waarde={f.tot}
                bijWijzigen={(tot) => zet({ tot })}
                hulp={aantal > 1 ? `${aantal} trainingen. Daarna wijzig je ze één voor één.` : "Uiterlijk het einde van het seizoen"}
                fout={veldfout("tot", "wekelijksTot")}
              />
            )}
            {vast && <p className="lhv-zacht">De vaste trainingen op {vast} staan al in de kalender. Die beheert de club.</p>}
          </>
        )}
        {bron && !bron.uitReeks && (
          <button type="button" className="lhv-knop lhv-knop--gevaar" style={{ alignSelf: "flex-start" }} disabled={bezig} onClick={() => setVraag("verwijderen")}>
            Verwijderen
          </button>
        )}
      </Paneel>
      <Opslaanvraag
        gewijzigd={gewijzigd}
        tekst={bron ? "Je hebt deze training gewijzigd en nog niet opgeslagen." : "Je hebt deze training nog niet opgeslagen."}
        opslaan={opslaan}
      />
      {vraag === "verwijderen" && (
        <Venster titel="Training verwijderen?" bijSluiten={() => setVraag(null)} voet={<Keuze nee="Niet doen" ja="Verwijderen" gevaar bezig={bezig} bijNee={() => setVraag(null)} bijJa={() => void verwijder()} />}>
          <p>
            {dagkort(bron!.datum)} {datumtekst(bron!.datum)}, {bron!.begintijd}. De training verdwijnt uit de kalender. Dit kun je niet terugdraaien.
          </p>
        </Venster>
      )}
      {vraag === "gewijzigd" && (
        <Venster titel="Iemand anders heeft dit gewijzigd" bijSluiten={() => setVraag(null)} voet={<Keuze nee="Terug" ja="Nieuwste versie laden" bezig={bezig} bijNee={() => setVraag(null)} bijJa={nieuwste} />}>
          <p>Deze training is intussen gewijzigd. Laad de nieuwste versie en breng je wijziging opnieuw aan.</p>
        </Venster>
      )}
    </>
  );
}
