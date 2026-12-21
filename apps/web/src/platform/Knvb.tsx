/**
 * P03 KNVB-standaarden (platformbeheer): per seizoen de spelvormen die nieuwe clubs krijgen. Een nieuwe
 * seizoensversie begint als concept (kopie van de vorige), is te bewerken en wordt daarna gepubliceerd.
 * Gepubliceerde standaarden staan vast; bestaande clubs houden hun eigen waarden.
 */
import {
  MINUTEN_PER_PERIODE_MAX,
  MINUTEN_PER_PERIODE_MIN,
  PERIODES,
  SPELVORM,
  SPELVORMCATEGORIE,
  VELDAFMETING,
  WISSELREGEL,
} from "@langshetveld/shared";
import { IconDots, IconExternalLink, IconPencil, IconPlus, IconSend, IconTrash } from "@tabler/icons-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { api, ApiFout, foutmelding } from "../api/client";
import { Hint, LaadFout, LegeStaat, Schakelaar } from "../componenten/blok";
import { ICOON, KeuzeVeld, TekstVeld, Veld } from "../componenten/formulier";
import { Keuzemenu } from "../componenten/keuzemenu";
import { Paneel } from "../componenten/paneel";
import { SkeletBlok } from "../componenten/skelet";
import { useToast } from "../componenten/toast";
import { Venster } from "../componenten/venster";
import { speeltijdTekst, spelvormTekst, VELDAFMETING_LABEL, WISSELREGEL_LABEL } from "../beheer/club/teksten";
import { PLATFORM, useStandaard, useStandaarden } from "./gegevens";
import {
  aantalGewijzigd,
  categorieNaam,
  datumKort,
  lopendSeizoen,
  nieuweRegelinvoer,
  regelsTekst,
  regelTekst,
  vandaag,
  verschillen,
  volgendSeizoen,
  vorigeStandaard,
  type Regel,
  type Regelinvoer,
  type Regelkolom,
  type Standaard,
  type StandaardDetail,
} from "./regels";

const KOLOMMEN: { k: Regelkolom; titel: string }[] = [
  { k: "spelvorm", titel: "Spelvorm" },
  { k: "speeltijd", titel: "Speeltijd" },
  { k: "wisselregel", titel: "Wisselregel" },
  { k: "veldafmeting", titel: "Veldafmeting" },
];

function useBijgewerkt() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: ["platform", "knvb"] });
}

function useFoutToast() {
  const toast = useToast();
  return (e: unknown) => toast(e instanceof ApiFout ? foutmelding(e) : "Er ging iets mis. Probeer het opnieuw.", "fout");
}

export function Knvb() {
  const lijst = useStandaarden();
  const [gekozen, setGekozen] = useState<string | null>(null);
  const items = lijst.data?.items ?? [];
  // Standaard: het concept als dat er is, anders de nieuwste gepubliceerde.
  const huidig = items.find((s) => s.id === gekozen) ?? items.find((s) => s.status === "concept") ?? items[0] ?? null;
  const detail = useStandaard(huidig?.id ?? null);
  const vorige = huidig ? vorigeStandaard(items, huidig) : null;
  const vorigDetail = useStandaard(vorige?.id ?? null);
  const [venster, setVenster] = useState<"publiceren" | "verwijderen" | "nieuw" | null>(null);
  const [bewerk, setBewerk] = useState<Regel | "nieuw" | null>(null);
  /** De laatst toegevoegde regel, als beginwaarden voor de volgende (alleen zolang dit scherm open is). */
  const [laatstToegevoegd, setLaatstToegevoegd] = useState<Regelinvoer | null>(null);
  const [weg, setWeg] = useState<Regel | null>(null);
  const concept = huidig?.status === "concept" && detail.data ? detail.data : null;
  const heeftConcept = items.some((s) => s.status === "concept");
  const nieuwSeizoen = items[0] ? volgendSeizoen([...items].sort((a, b) => b.seizoen.localeCompare(a.seizoen))[0]!.seizoen) : lopendSeizoen(vandaag());

  return (
    <>
      <div className="lhv-paginakop lhv-paginakop--compact lhv-platformkop">
        <div>
          <div className="lhv-mono lhv-paginakop__kicker">Platform · KNVB-standaarden</div>
          <h1 className="lhv-paginakop__titel">KNVB-standaarden</h1>
        </div>
        <span className="lhv-mono lhv-paginakop__meta">Basis voor de spelvormen van clubs</span>
        <div className="lhv-paginakop__actie" style={{ display: "flex", gap: "var(--ruimte-2)" }}>
          {concept ? (
            <button type="button" className="lhv-knop lhv-knop--primair" disabled={concept.items.length === 0} onClick={() => setVenster("publiceren")}>
              <IconSend {...ICOON} />
              Publiceren
            </button>
          ) : (
            !heeftConcept &&
            lijst.data && (
              <button type="button" className="lhv-knop lhv-knop--primair" onClick={() => setVenster("nieuw")}>
                <IconPlus {...ICOON} />
                Seizoen {nieuwSeizoen} voorbereiden
              </button>
            )
          )}
        </div>
      </div>
      {lijst.isError ? (
        <LaadFout opnieuw={() => void lijst.refetch()} />
      ) : !lijst.data ? (
        <SkeletBlok regels={8} />
      ) : !huidig ? (
        <LegeStaat
          icoon={<IconPlus {...ICOON} />}
          titel="Nog geen KNVB-standaard"
          acties={
            <button type="button" className="lhv-knop lhv-knop--primair" onClick={() => setVenster("nieuw")}>
              Seizoen {nieuwSeizoen} voorbereiden
            </button>
          }
        >
          Een standaard legt per categorie de spelvorm, speeltijd, wisselregel en veldafmeting vast. Nieuwe clubs krijgen de waarden van de geldende standaard.
        </LegeStaat>
      ) : (
        <>
          <div className="lhv-knvbkop">
            <label className="lhv-knvbkop__keuze">
              <span className="lhv-visueel-verborgen">Seizoen</span>
              <select value={huidig.id} onChange={(e) => setGekozen(e.target.value)}>
                {items.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.seizoen}
                  </option>
                ))}
              </select>
            </label>
            <span className={`lhv-status${huidig.status === "concept" ? " lhv-status--aandacht" : " lhv-status--succes"}`}>
              {huidig.status === "concept" ? "Concept" : "Gepubliceerd"}
            </span>
            <span className="lhv-mono lhv-knvbkop__meta">
              <Kopmeta huidig={huidig} vorige={vorige} detail={detail.data} vorigeRegels={vorigDetail.data?.items ?? null} />
            </span>
            {concept && (
              <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knvbkop__weg" onClick={() => setVenster("verwijderen")}>
                <IconTrash {...ICOON} />
                Concept verwijderen
              </button>
            )}
          </div>
          {detail.isError ? (
            <LaadFout opnieuw={() => void detail.refetch()} />
          ) : !detail.data || (vorige && !vorigDetail.data && !vorigDetail.isError) ? (
            <SkeletBlok regels={8} />
          ) : (
            <Regeltabel
              d={detail.data}
              vorige={vorige ? (vorigDetail.data?.items ?? null) : null}
              bewerkbaar={!!concept}
              bijBewerken={setBewerk}
              bijVerwijderen={setWeg}
            />
          )}
          {concept && concept.items.length < SPELVORMCATEGORIE.length && (
            <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" style={{ alignSelf: "flex-start" }} onClick={() => setBewerk("nieuw")}>
              <IconPlus {...ICOON} />
              Regel toevoegen
            </button>
          )}
          <Hint>
            {huidig.status === "concept"
              ? `Na publiceren krijgen nieuwe clubs deze waarden. Bestaande clubs zien de melding "KNVB-standaard ${huidig.seizoen} is beschikbaar" in Club › Spelvormen; hun eigen waarden worden nooit overschreven.`
              : "Een gepubliceerde standaard staat vast. Nieuwe clubs krijgen de waarden van de standaard van hun eerste seizoen; bestaande clubs houden hun eigen waarden."}
          </Hint>
        </>
      )}
      {venster === "nieuw" && <NieuweVersie seizoen={nieuwSeizoen} bijSluiten={() => setVenster(null)} bijAangemaakt={setGekozen} />}
      {venster === "publiceren" && concept && <Publiceren s={concept} bijSluiten={() => setVenster(null)} />}
      {venster === "verwijderen" && concept && (
        <ConceptVerwijderen
          s={concept}
          bijSluiten={() => setVenster(null)}
          bijVerwijderd={() => {
            setGekozen(null);
            setVenster(null);
          }}
        />
      )}
      {bewerk && concept && <RegelBewerken
          s={concept}
          regel={bewerk === "nieuw" ? null : bewerk}
          laatstToegevoegd={laatstToegevoegd}
          bijToegevoegd={setLaatstToegevoegd}
          bijSluiten={() => setBewerk(null)}
        />}
      {weg && concept && <RegelVerwijderen s={concept} regel={weg} bijSluiten={() => setWeg(null)} />}
    </>
  );
}

function Kopmeta({ huidig, vorige, detail, vorigeRegels }: { huidig: Standaard; vorige: Standaard | null; detail: StandaardDetail | undefined; vorigeRegels: Regel[] | null }) {
  const delen: string[] = [];
  if (huidig.status === "gepubliceerd" && huidig.gepubliceerdOp) delen.push(`Gepubliceerd ${datumKort(huidig.gepubliceerdOp)}`);
  if (vorige) {
    delen.push(
      huidig.status === "concept"
        ? `Kopie van ${vorige.seizoen}${vorige.gepubliceerdOp ? ` (gepubliceerd ${datumKort(vorige.gepubliceerdOp)})` : ""}`
        : `Vergeleken met ${vorige.seizoen}`,
    );
    if (detail && vorigeRegels) delen.push(`${regelsTekst(aantalGewijzigd(detail.items, vorigeRegels))} gewijzigd`);
  } else delen.push(regelsTekst(huidig.regels));
  return <>{delen.join(" · ")}</>;
}

function Regeltabel({
  d,
  vorige,
  bewerkbaar,
  bijBewerken,
  bijVerwijderen,
}: {
  d: StandaardDetail;
  vorige: Regel[] | null;
  bewerkbaar: boolean;
  bijBewerken: (r: Regel) => void;
  bijVerwijderen: (r: Regel) => void;
}) {
  if (d.items.length === 0) return <p className="lhv-leeg__tekst">Deze standaard heeft nog geen regels.</p>;
  const volgorde = (r: Regel) => SPELVORMCATEGORIE.indexOf(r.categorie);
  const regels = [...d.items].sort((a, b) => volgorde(a) - volgorde(b));
  const weg = vorige?.filter((v) => !d.items.some((r) => r.categorie === v.categorie)) ?? [];
  return (
    <div className="lhv-tabelrol">
      <table className="lhv-tabel lhv-knvbtabel">
        <thead>
          <tr>
            <th>Categorie</th>
            {KOLOMMEN.map((k) => (
              <th key={k.k}>{k.titel}</th>
            ))}
            <th>Bron</th>
            {bewerkbaar && (
              <th>
                <span className="lhv-visueel-verborgen">Acties</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {regels.map((r) => {
            const v = verschillen(r, vorige);
            const gewijzigd = v.nieuw || Object.keys(v.oud).length > 0;
            return (
              <tr key={r.id} className={gewijzigd ? "lhv-knvbtabel__gewijzigd" : undefined}>
                <td>
                  <span className="lhv-knvbtabel__cat">{categorieNaam(r.categorie)}</span>
                  {gewijzigd && <span className="lhv-status lhv-status--accent lhv-knvbtabel__chip">{v.nieuw ? "Nieuw" : "Gewijzigd"}</span>}
                </td>
                {KOLOMMEN.map(({ k }) => (
                  <td key={k}>
                    {v.oud[k] !== undefined ? (
                      <>
                        <b>{regelTekst[k](r)}</b> <s className="lhv-knvbtabel__oud" aria-label={`was ${v.oud[k]}`}>{v.oud[k]}</s>
                      </>
                    ) : (
                      regelTekst[k](r)
                    )}
                  </td>
                ))}
                <td>
                  {r.bronUrl ? (
                    <a className="lhv-tekstlink lhv-knvbtabel__bron" href={r.bronUrl} target="_blank" rel="noopener noreferrer">
                      KNVB
                      <IconExternalLink {...ICOON} size={14} />
                      <span className="lhv-visueel-verborgen"> (opent in een nieuw tabblad)</span>
                    </a>
                  ) : (
                    <span className="lhv-clubtabel__sub">—</span>
                  )}
                </td>
                {bewerkbaar && (
                  <td style={{ width: 56, textAlign: "right" }}>
                    <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon" knopLabel={`Acties voor ${categorieNaam(r.categorie)}`} knop={<IconDots {...ICOON} />}>
                      {(sluit) => (
                        <>
                          <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), bijBewerken(r))}>
                            <IconPencil {...ICOON} />
                            Bewerken
                          </button>
                          <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), bijVerwijderen(r))}>
                            <IconTrash {...ICOON} />
                            Verwijderen
                          </button>
                        </>
                      )}
                    </Keuzemenu>
                  </td>
                )}
              </tr>
            );
          })}
          {weg.map((v) => (
            <tr key={v.id} className="lhv-knvbtabel__weg">
              <td>
                <s className="lhv-knvbtabel__cat">{categorieNaam(v.categorie)}</s>
                <span className="lhv-status lhv-knvbtabel__chip">Verwijderd</span>
              </td>
              <td colSpan={KOLOMMEN.length + 1 + (bewerkbaar ? 1 : 0)} className="lhv-clubtabel__sub">
                Staat niet meer in deze standaard
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function NieuweVersie({ seizoen, bijSluiten, bijAangemaakt }: { seizoen: string; bijSluiten: () => void; bijAangemaakt: (id: string) => void }) {
  const toast = useToast();
  const fout = useFoutToast();
  const bijgewerkt = useBijgewerkt();
  const maak = useMutation({
    mutationFn: () => api<StandaardDetail>(`${PLATFORM}/knvb-standaarden`, { body: { seizoen } }),
    onSuccess: (s) => {
      bijgewerkt();
      bijAangemaakt(s.id);
      toast(`Concept ${s.seizoen} aangemaakt`);
      bijSluiten();
    },
    onError: (e) => (fout(e), bijSluiten()),
  });
  return (
    <Venster
      kicker="Platform · KNVB-standaarden"
      titel={`Seizoen ${seizoen} voorbereiden?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={maak.isPending} onClick={() => maak.mutate()}>
            Concept aanmaken
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>Het concept begint als kopie van de meest recente standaard. Pas de regels aan die de KNVB wijzigt en publiceer daarna.</p>
    </Venster>
  );
}

function Publiceren({ s, bijSluiten }: { s: StandaardDetail; bijSluiten: () => void }) {
  const toast = useToast();
  const fout = useFoutToast();
  const bijgewerkt = useBijgewerkt();
  const publiceer = useMutation({
    mutationFn: () => api(`${PLATFORM}/knvb-standaarden/${s.id}/publiceren`, { body: {} }),
    onSuccess: () => {
      bijgewerkt();
      toast(`KNVB-standaard ${s.seizoen} gepubliceerd`);
      bijSluiten();
    },
    onError: (e) => (fout(e), bijgewerkt(), bijSluiten()),
  });
  return (
    <Venster
      kicker="Platform · KNVB-standaarden"
      titel={`Standaard ${s.seizoen} publiceren?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={publiceer.isPending} onClick={() => publiceer.mutate()}>
            Publiceren
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        Na publiceren staat de standaard vast en krijgen nieuwe clubs deze {regelsTekst(s.items.length)}. Bestaande clubs zien dat er een nieuwe standaard is en kiezen zelf of ze die overnemen.
      </p>
    </Venster>
  );
}

function ConceptVerwijderen({ s, bijSluiten, bijVerwijderd }: { s: StandaardDetail; bijSluiten: () => void; bijVerwijderd: () => void }) {
  const toast = useToast();
  const fout = useFoutToast();
  const bijgewerkt = useBijgewerkt();
  const verwijder = useMutation({
    mutationFn: () => api(`${PLATFORM}/knvb-standaarden/${s.id}`, { methode: "DELETE" }),
    onSuccess: () => {
      bijgewerkt();
      toast(`Concept ${s.seizoen} verwijderd`);
      bijVerwijderd();
    },
    onError: (e) => (fout(e), bijSluiten()),
  });
  return (
    <Venster
      kicker="Platform · KNVB-standaarden"
      titel={`Concept ${s.seizoen} verwijderen?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={verwijder.isPending} onClick={() => verwijder.mutate()}>
            Verwijderen
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>Het concept en de wijzigingen daarin verdwijnen. Gepubliceerde standaarden blijven zoals ze zijn.</p>
    </Venster>
  );
}

function RegelVerwijderen({ s, regel, bijSluiten }: { s: StandaardDetail; regel: Regel; bijSluiten: () => void }) {
  const toast = useToast();
  const fout = useFoutToast();
  const bijgewerkt = useBijgewerkt();
  const verwijder = useMutation({
    mutationFn: () => api(`${PLATFORM}/knvb-standaarden/${s.id}/regels/${regel.id}`, { methode: "DELETE" }),
    onSuccess: () => {
      bijgewerkt();
      toast(`${categorieNaam(regel.categorie)} uit het concept gehaald`);
      bijSluiten();
    },
    onError: (e) => (fout(e), bijSluiten()),
  });
  return (
    <Venster
      kicker={`KNVB-standaard ${s.seizoen}`}
      titel={`${categorieNaam(regel.categorie)} verwijderen?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={verwijder.isPending} onClick={() => verwijder.mutate()}>
            Verwijderen
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>Nieuwe clubs krijgen voor deze categorie dan geen spelvorm uit de standaard.</p>
    </Venster>
  );
}

type Invoer = Regelinvoer;

function RegelBewerken({
  s,
  regel,
  laatstToegevoegd,
  bijToegevoegd,
  bijSluiten,
}: {
  s: StandaardDetail;
  regel: Regel | null;
  laatstToegevoegd: Regelinvoer | null;
  bijToegevoegd: (w: Regelinvoer) => void;
  bijSluiten: () => void;
}) {
  const toast = useToast();
  const meld = useFoutToast();
  const bijgewerkt = useBijgewerkt();
  const vrij = SPELVORMCATEGORIE.filter((c) => !s.items.some((r) => r.categorie === c));
  const [bron] = useState<Invoer>(() => (regel ? { ...regel, bronUrl: regel.bronUrl ?? "" } : nieuweRegelinvoer(s.items, laatstToegevoegd)));
  const [w, setW] = useState<Invoer>(bron);
  const zet = <K extends keyof Invoer>(k: K, v: Invoer[K]) => setW((x) => ({ ...x, [k]: v }));
  const [fout, setFout] = useState<ApiFout | null>(null);
  const wijzigingen = Object.fromEntries(
    (Object.keys(w) as (keyof Invoer)[]).filter((k) => k !== "categorie" && w[k] !== bron[k]).map((k) => [k, k === "bronUrl" ? w.bronUrl.trim() || null : w[k]]),
  );
  const gewijzigd = !regel || Object.keys(wijzigingen).length > 0;
  const opslaan = useMutation({
    mutationFn: () =>
      regel
        ? api(`${PLATFORM}/knvb-standaarden/${s.id}/regels/${regel.id}`, { methode: "PATCH", body: { versie: regel.versie, ...wijzigingen } })
        : api(`${PLATFORM}/knvb-standaarden/${s.id}/regels`, { body: { ...w, bronUrl: w.bronUrl.trim() || null } }),
    onSuccess: () => {
      if (!regel) bijToegevoegd(w);
      bijgewerkt();
      toast(`${categorieNaam(w.categorie)} opgeslagen`);
      bijSluiten();
    },
    onError: (e) => {
      if (e instanceof ApiFout && e.velden.length > 0) setFout(e);
      else {
        meld(e);
        if (e instanceof ApiFout && e.fout === "gewijzigd_door_ander") bijgewerkt();
      }
    },
  });
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    if (gewijzigd) opslaan.mutate();
  };
  return (
    <Paneel
      breed
      kicker={`KNVB-standaard ${s.seizoen} · concept`}
      titel={regel ? "Regel bewerken" : "Regel toevoegen"}
      bijSluiten={bijSluiten}
      bijVersturen={versturen}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!gewijzigd || opslaan.isPending}>
            {regel ? "Opslaan" : "Toevoegen"}
          </button>
        </>
      }
    >
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">01</span>
          <h3 className="lhv-sectie__titel">{regel ? categorieNaam(regel.categorie) : "Categorie en spelvorm"}</h3>
        </div>
        {!regel && (
          <KeuzeVeld label="Categorie" waarde={w.categorie} opties={vrij.map((c) => ({ waarde: c, label: categorieNaam(c) }))} bijWijzigen={(c) => zet("categorie", c)} fout={fout?.veld("categorie")} />
        )}
        <div className="lhv-rij2">
          <KeuzeVeld
            label="Spelvorm"
            waarde={w.spelvorm}
            opties={SPELVORM.map((n) => ({ waarde: n as number, label: spelvormTekst(n) }))}
            bijWijzigen={(n) => zet("spelvorm", n as Invoer["spelvorm"])}
            fout={fout?.veld("spelvorm")}
          />
          <KeuzeVeld
            label="Periodes"
            waarde={w.periodes}
            opties={PERIODES.map((n) => ({ waarde: n as number, label: `${n} ${n === 1 ? "periode" : "periodes"}` }))}
            bijWijzigen={(n) => zet("periodes", n as Invoer["periodes"])}
            fout={fout?.veld("periodes")}
          />
        </div>
        <div className="lhv-rij2">
          <Veld label="Minuten per periode" fout={fout?.veld("minutenPerPeriode")} hulp={`Speeltijd ${speeltijdTekst(w)}`}>
            {(id, beschrijving) => (
              <span className="lhv-veld__invoer">
                <input
                  id={id}
                  type="number"
                  inputMode="numeric"
                  min={MINUTEN_PER_PERIODE_MIN}
                  max={MINUTEN_PER_PERIODE_MAX}
                  value={w.minutenPerPeriode}
                  aria-describedby={beschrijving}
                  onChange={(e) => zet("minutenPerPeriode", Number(e.target.value))}
                />
              </span>
            )}
          </Veld>
          <KeuzeVeld
            label="Veldafmeting"
            waarde={w.veldafmeting}
            opties={VELDAFMETING.map((v) => ({ waarde: v, label: VELDAFMETING_LABEL[v] }))}
            bijWijzigen={(v) => zet("veldafmeting", v)}
            fout={fout?.veld("veldafmeting")}
          />
        </div>
        <div className="lhv-rij2">
          <KeuzeVeld
            label="Wisselregel"
            waarde={w.wisselregel}
            opties={WISSELREGEL.map((v) => ({ waarde: v, label: WISSELREGEL_LABEL[v] }))}
            bijWijzigen={(v) => setW((x) => ({ ...x, wisselregel: v, maxWissels: v === "maximaal" ? (x.maxWissels ?? 5) : v === "doorlopend" ? null : x.maxWissels }))}
            fout={fout?.veld("wisselregel")}
          />
          {w.wisselregel === "maximaal" ? (
            <Veld label="Maximaal aantal wissels" fout={fout?.veld("maxWissels")}>
              {(id, beschrijving) => (
                <span className="lhv-veld__invoer">
                  <input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={20}
                    value={w.maxWissels ?? ""}
                    aria-describedby={beschrijving}
                    onChange={(e) => zet("maxWissels", e.target.value === "" ? null : Number(e.target.value))}
                  />
                </span>
              )}
            </Veld>
          ) : (
            <span />
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-3)" }}>
          <span>Time-out</span>
          <Schakelaar label="Time-out" aan={w.timeOut} bijWijzigen={(a) => zet("timeOut", a)} />
        </div>
      </section>
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">02</span>
          <h3 className="lhv-sectie__titel">Bron</h3>
        </div>
        <TekstVeld
          label="Link naar de KNVB-regeling"
          type="url"
          waarde={w.bronUrl}
          bijWijzigen={(x) => zet("bronUrl", x)}
          placeholder="https://www.knvb.nl/…"
          hulp="Optioneel · staat als link in de tabel"
          fout={fout?.veld("bronUrl")}
          maxLength={500}
        />
      </section>
    </Paneel>
  );
}
