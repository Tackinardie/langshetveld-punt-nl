/** C05 Wedstrijd toevoegen of wijzigen, met afgelasten, terugdraaien en verwijderen. */
import {
  LOCATIE_MAX,
  MINUTEN_PER_PERIODE_MAX,
  MINUTEN_PER_PERIODE_MIN,
  PERIODES,
  SPELVORM,
  TEGENSTANDER_MAX,
  type WedstrijdAntwoord,
  type Wedstrijdopties,
} from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { Navigate, useLocation, useNavigate, useParams } from "react-router";
import { api, ApiFout, foutmelding } from "../../api/client";
import { Segment } from "../../componenten/blok";
import { KeuzeVeld, MeldingFout, TekstVeld } from "../../componenten/formulier";
import { Paneel } from "../../componenten/paneel";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useCoach } from "../omgeving";
import { Opslaanvraag } from "../Opslaanvraag";
import { dagkort, datum, klok } from "../start/regels";
import { useClubpad, useMagWedstrijd, useVerversWedstrijd, useWedstrijd } from "./gegevens";
import { controleer, formulierVan, invoerVan, leegFormulier, type Formulier } from "./regels";

const THUIS_UIT = [
  { waarde: "thuis", label: "Thuis" },
  { waarde: "uit", label: "Uit" },
] as const;
const SOORTEN = [
  { waarde: "competitie", label: "Competitie" },
  { waarde: "beker", label: "Beker" },
  { waarde: "oefen", label: "Oefen" },
] as const;

export function WedstrijdPaneel() {
  const { wedstrijdId } = useParams();
  const { team } = useCoach();
  const basis = useClubpad();
  const mag = useMagWedstrijd();
  const navigate = useNavigate();
  const plek = useLocation();
  const terug = (plek.state as { terug?: string } | null)?.terug ?? "/coach/wedstrijden";
  const sluit = () => void navigate(terug);
  const opties = useQuery({
    queryKey: ["wedstrijdopties", team.id],
    queryFn: () => api<Wedstrijdopties>(`${basis}/teams/${team.id}/wedstrijdopties`),
    enabled: mag.beheren,
  });
  const wedstrijd = useWedstrijd(wedstrijdId);
  if (!mag.beheren) return <Navigate to="/coach/wedstrijden" replace />;
  const titel = wedstrijdId ? "Wedstrijd wijzigen" : "Wedstrijd toevoegen";
  const vragen = [opties, ...(wedstrijdId ? [wedstrijd] : [])];
  const fout = vragen.find((v) => v.isError && !v.data)?.error as ApiFout | undefined;
  if (fout || (wedstrijd.data && wedstrijd.data.team.id !== team.id)) {
    return (
      <Paneel titel={titel} bijSluiten={sluit}>
        <MeldingFout titel={!fout || fout.status === 404 ? "Deze wedstrijd bestaat niet (meer)" : foutmelding(fout)} />
        {fout && fout.status !== 404 && (
          <button type="button" className="lhv-knop lhv-knop--secundair" style={{ alignSelf: "flex-start" }} onClick={() => vragen.forEach((v) => void v.refetch())}>
            Opnieuw proberen
          </button>
        )}
      </Paneel>
    );
  }
  if (!opties.data || (wedstrijdId && !wedstrijd.data)) {
    return (
      <Paneel titel={titel} bijSluiten={sluit}>
        <div className="lhv-cskelet" style={{ height: 420, background: "var(--vlak-basis)" }} aria-label="Laden" />
      </Paneel>
    );
  }
  return <Invullen key={wedstrijdId ?? "nieuw"} titel={titel} opties={opties.data} actueel={wedstrijd.data ?? null} sluit={sluit} />;
}

/** Het uitgeklapte deel staat onder in het paneel; zonder scrollen zou je het missen. */
const inBeeld = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

type Vraag = "afgelasten" | "verwijderen" | "gewijzigd" | null;

function Invullen({ titel, opties, actueel, sluit }: { titel: string; opties: Wedstrijdopties; actueel: WedstrijdAntwoord | null; sluit: () => void }) {
  const { team } = useCoach();
  const navigate = useNavigate();
  const basis = useClubpad();
  const ververs = useVerversWedstrijd();
  const toast = useToast();
  // De wedstrijd zoals het formulier hem kent: ververst de lijst intussen, dan valt een wijziging van een ander op (B5).
  const [bron, setBron] = useState(actueel);
  const [begin, setBegin] = useState<Formulier>(() => (actueel ? formulierVan(actueel) : leegFormulier(opties.team)));
  const [f, setF] = useState(begin);
  const [getoond, setGetoond] = useState(false);
  const [duur, setDuur] = useState(false);
  const [vraag, setVraag] = useState<Vraag>(null);
  /** Dezelfde sleutel bij opnieuw proberen, zodat een wedstrijd nooit dubbel in het programma komt. */
  const [sleutel] = useState(() => crypto.randomUUID());
  const klaar = useRef(false);
  const anders = JSON.stringify(f) !== JSON.stringify(begin);
  const gewijzigd = useCallback(() => anders && !klaar.current, [anders]);
  const zet = (deel: Partial<Formulier>) => setF((x) => ({ ...x, ...deel }));

  const bewaren = useMutation<WedstrijdAntwoord, ApiFout, Record<string, unknown>>({
    mutationFn: (body) =>
      bron
        ? api(`${basis}/wedstrijden/${bron.id}`, { methode: "PATCH", body: { versie: bron.versie, ...body } })
        : api(`${basis}/teams/${team.id}/wedstrijden`, { body: { id: sleutel, ...body } }),
    onError: (e) => {
      if (e.fout === "gewijzigd_door_ander") setVraag("gewijzigd");
    },
  });
  const verwijderen = useMutation<void, ApiFout>({ mutationFn: () => api(`${basis}/wedstrijden/${bron!.id}`, { methode: "DELETE" }) });

  const fout = bewaren.error?.fout === "gewijzigd_door_ander" ? null : bewaren.error;
  const eigen = getoond ? controleer(f) : {};
  const veldfout = (naam: string, api_ = naam) => eigen[naam as keyof typeof eigen] ?? fout?.veld(api_);
  const algemeen = fout && !fout.velden.length ? foutmelding(fout) : verwijderen.error ? foutmelding(verwijderen.error) : null;

  const bewaar = async (body: Record<string, unknown>, tekst: string): Promise<boolean> => {
    try {
      const w = await bewaren.mutateAsync(body);
      klaar.current = true;
      void ververs(w.id);
      toast(tekst);
      return true;
    } catch {
      return false;
    }
  };
  const opslaan = async () => {
    setGetoond(true);
    const fouten = controleer(f);
    if (Object.keys(fouten).length) {
      if (fouten.minutenPerPeriode) setDuur(true);
      return false;
    }
    if (bron && !anders) {
      klaar.current = true;
      return true;
    }
    return bewaar(invoerVan(f), bron ? "Wedstrijd gewijzigd" : "Wedstrijd toegevoegd");
  };
  const zetStatus = async (status: "afgelast" | "gepland") => {
    const gelukt = await bewaar({ status }, status === "afgelast" ? "Wedstrijd afgelast" : "Wedstrijd staat weer in het programma");
    if (gelukt) sluit();
    else setVraag((v) => (v === "afgelasten" ? null : v));
  };
  const verwijder = async () => {
    try {
      await verwijderen.mutateAsync();
      klaar.current = true;
      void ververs();
      toast("Wedstrijd verwijderd");
      void navigate("/coach/wedstrijden", { replace: true }); // Niet terug naar de pagina van deze wedstrijd.
    } catch {
      setVraag(null);
    }
  };
  const nieuwste = async () => {
    const w = bewaren.error?.gegevens.actueel as WedstrijdAntwoord;
    setBron(w);
    setBegin(formulierVan(w));
    setF(formulierVan(w));
    bewaren.reset();
    setVraag(null);
    void ververs(w.id);
  };

  const bezig = bewaren.isPending || verwijderen.isPending;
  const meerdere = new Set(opties.velden.map((v) => v.accommodatie)).size > 1;
  const begonnen = !!bron?.stand;
  const zelfdeAlsTeam =
    f.spelvorm === opties.team.spelvorm && f.periodes === opties.team.periodes && Number(f.minutenPerPeriode) === opties.team.minutenPerPeriode;
  const wanneer = bron && `${bron.tegenstander}, ${dagkort(bron.aanvang).toLowerCase()} ${datum(bron.aanvang)} ${klok(bron.aanvang)}.`;

  return (
    <>
      <Paneel
        titel={titel}
        bijSluiten={sluit}
        bijVersturen={(e) => {
          e.preventDefault();
          void opslaan().then((ok) => ok && sluit());
        }}
        voet={
          <>
            <button type="submit" className="lhv-knop lhv-knop--primair" disabled={bezig}>
              Opslaan
            </button>
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={sluit}>
              Annuleren
            </button>
          </>
        }
      >
        {algemeen && <MeldingFout titel={algemeen} />}
        {bron?.status === "afgelast" && (
          <div className="lhv-cmelding lhv-cmelding--let" style={{ margin: 0, background: "var(--vlak-basis)" }}>
            Deze wedstrijd is afgelast.
            <button type="button" className="lhv-knop lhv-knop--secundair" disabled={bezig} onClick={() => void zetStatus("gepland")}>
              Terugdraaien
            </button>
          </div>
        )}
        <TekstVeld label="Tegenstander" waarde={f.tegenstander} maxLength={TEGENSTANDER_MAX} bijWijzigen={(tegenstander) => zet({ tegenstander })} fout={veldfout("tegenstander")} />
        <div className="lhv-cform__rij">
          <TekstVeld
            label="Datum"
            type="date"
            min={opties.seizoen.startdatum}
            max={opties.seizoen.einddatum}
            waarde={f.datum}
            bijWijzigen={(d) => zet({ datum: d })}
            fout={veldfout("datum", "aanvang")}
          />
          <TekstVeld label="Aanvang" type="time" waarde={f.tijd} bijWijzigen={(tijd) => zet({ tijd })} fout={veldfout("tijd", "")} />
        </div>
        <Groep label="Thuis of uit">
          <Segment label="Thuis of uit" opties={THUIS_UIT} waarde={f.thuisUit} bijWijzigen={(thuisUit) => zet({ thuisUit })} />
        </Groep>
        {f.thuisUit === "thuis" ? (
          <KeuzeVeld
            label="Veld"
            waarde={f.veldId}
            opties={[{ waarde: "", label: "Nog niet bekend" }, ...opties.velden.map((v) => ({ waarde: v.id, label: meerdere ? `${v.accommodatie}, ${v.naam}` : v.naam }))]}
            bijWijzigen={(veldId) => zet({ veldId })}
            fout={veldfout("veldId")}
          />
        ) : (
          <TekstVeld label="Locatie" waarde={f.locatie} maxLength={LOCATIE_MAX} placeholder="Sportpark en plaats" bijWijzigen={(locatie) => zet({ locatie })} fout={veldfout("locatie")} />
        )}
        <Groep label="Soort">
          <Segment label="Soort" opties={SOORTEN} waarde={f.soort} bijWijzigen={(soort) => zet({ soort })} />
        </Groep>
        <div className="lhv-regel" style={{ marginTop: 4 }}>
          <span>
            <b>
              {f.periodes} × {f.minutenPerPeriode || "…"} minuten, {f.spelvorm}-tegen-{f.spelvorm}
            </b>
            <span className="lhv-zacht">{begonnen ? "Ligt vast, want het verloop is al ingevuld" : zelfdeAlsTeam ? "Overgenomen van het team" : "Alleen voor deze wedstrijd"}</span>
          </span>
          {!begonnen && (
            <button type="button" className="lhv-knop lhv-knop--tekst" aria-expanded={duur} onClick={() => setDuur(!duur)}>
              {duur ? "Verbergen" : "Wijzigen"}
            </button>
          )}
        </div>
        {duur && !begonnen && (
          <div className="lhv-cform" ref={inBeeld}>
            <Groep label="Spelvorm">
              <Segment label="Spelvorm" opties={SPELVORM.map((n) => ({ waarde: n as number, label: `${n}×${n}` }))} waarde={f.spelvorm} bijWijzigen={(spelvorm) => zet({ spelvorm })} />
              {bron && bron.selectie.opgesteld > 0 && f.spelvorm !== bron.spelvorm && (
                <span className="lhv-veld__hulp">De opstelling past dan niet meer en wordt leeggemaakt. De selectie blijft.</span>
              )}
            </Groep>
            <div className="lhv-cform__rij">
              <Groep label="Aantal periodes">
                <Segment label="Aantal periodes" opties={PERIODES.map((n) => ({ waarde: n as number, label: String(n) }))} waarde={f.periodes} bijWijzigen={(periodes) => zet({ periodes })} />
              </Groep>
              <TekstVeld
                label="Minuten per periode"
                type="number"
                inputMode="numeric"
                min={MINUTEN_PER_PERIODE_MIN}
                max={MINUTEN_PER_PERIODE_MAX}
                waarde={f.minutenPerPeriode}
                bijWijzigen={(minutenPerPeriode) => zet({ minutenPerPeriode })}
                fout={veldfout("minutenPerPeriode")}
              />
            </div>
          </div>
        )}
        {bron && (bron.status === "gepland" || !begonnen) && (
          <div style={{ display: "flex", gap: "var(--ruimte-3)" }}>
            {bron.status === "gepland" && (
              <button type="button" className="lhv-knop lhv-knop--secundair" disabled={bezig} onClick={() => setVraag("afgelasten")}>
                Afgelasten
              </button>
            )}
            {!begonnen && (
              <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={bezig} onClick={() => setVraag("verwijderen")}>
                Verwijderen
              </button>
            )}
          </div>
        )}
      </Paneel>
      <Opslaanvraag
        gewijzigd={gewijzigd}
        tekst={bron ? `Je hebt de wedstrijd tegen ${bron.tegenstander} gewijzigd en nog niet opgeslagen.` : "Je hebt deze wedstrijd nog niet opgeslagen."}
        opslaan={opslaan}
      />
      {vraag === "afgelasten" && (
        <Venster titel="Wedstrijd afgelasten?" bijSluiten={() => setVraag(null)} voet={<Keuze nee="Niet doen" ja="Afgelasten" bezig={bezig} bijNee={() => setVraag(null)} bijJa={() => void zetStatus("afgelast")} />}>
          <p>
            {wanneer} De wedstrijd blijft doorgestreept in het programma staan. Je kunt dit later terugdraaien.
            {anders && " Je andere wijzigingen in dit formulier worden niet opgeslagen."}
          </p>
        </Venster>
      )}
      {vraag === "verwijderen" && (
        <Venster titel="Wedstrijd verwijderen?" bijSluiten={() => setVraag(null)} voet={<Keuze nee="Niet doen" ja="Verwijderen" gevaar bezig={bezig} bijNee={() => setVraag(null)} bijJa={() => void verwijder()} />}>
          <p>
            {wanneer} De wedstrijd verdwijnt uit het programma, met de selectie en de opstelling. Dit kun je niet terugdraaien. Gaat de wedstrijd niet door, kies dan
            Afgelasten.
          </p>
        </Venster>
      )}
      {vraag === "gewijzigd" && (
        <Venster titel="Iemand anders heeft dit gewijzigd" bijSluiten={() => setVraag(null)} voet={<Keuze nee="Terug" ja="Nieuwste versie laden" bezig={bezig} bijNee={() => setVraag(null)} bijJa={() => void nieuwste()} />}>
          <p>Deze wedstrijd is intussen gewijzigd. Laad de nieuwste versie en breng je wijziging opnieuw aan.</p>
        </Venster>
      )}
    </>
  );
}

export function Keuze({ nee, ja, gevaar, bezig, bijNee, bijJa }: { nee: string; ja: string; gevaar?: boolean; bezig?: boolean; bijNee: () => void; bijJa: () => void }) {
  return (
    <>
      <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijNee}>
        {nee}
      </button>
      <button type="button" className={`lhv-knop lhv-knop--${gevaar ? "gevaar" : "primair"}`} disabled={bezig} onClick={bijJa}>
        {ja}
      </button>
    </>
  );
}

export function Groep({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="lhv-veld" style={{ maxWidth: "none" }}>
      <span className="lhv-veld__label" aria-hidden="true">
        {label}
      </span>
      {children}
    </div>
  );
}
