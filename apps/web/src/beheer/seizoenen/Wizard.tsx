/**
 * S10 Nieuw seizoen voorbereiden: wizard in vijf stappen als volledig scherm (zonder menubalk).
 * Stap 01 bewaart bij "Volgende"; in stap 02 tot en met 04 bewaart elke keuze meteen in het concept,
 * zodat de API de voorstellen (namen, spelers, staf) direct opnieuw berekent.
 */
import {
  LEEFTIJDSKLASSE_MAX,
  LEEFTIJDSKLASSE_MIN,
  TEAMROL,
  VOLGNUMMER_MAX,
  type ConceptAntwoord,
  type conceptWijzigen,
  type SeizoenenAntwoord,
  type SeizoenOverzicht,
  type spelvormen,
  type stafAntwoord,
  type Teamcategorie,
  type Teamkeuze,
  type Teamrol,
} from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconArrowRight, IconCheck, IconChecks, IconCloud, IconDots, IconPlus, IconTrash, IconX } from "@tabler/icons-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { Hint, Kaartkeuze, LaadFout, Schakelaar, Segment } from "../../componenten/blok";
import { ICOON, KeuzeVeld, MeldingFout, TekstVeld } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { initialen } from "../../componenten/club";
import { useClubpad, useMeldFout } from "../gegevens";
import {
  gekozenStaf,
  iedereenBlijft,
  inTeDelen,
  kanDoorschuiven,
  keuzeTelling,
  korteDatum,
  naamZonderVolgnummer,
  nieuweTeams,
  plaatsingen,
  spelvormVerschillen,
  teamgroepen,
  teamkeuzes,
  teamtelling,
  teOud,
  vrijVolgnummer,
  wisselStaf,
  type InTeDelen,
  type Stafrol,
} from "./regels";

type Concept = ConceptAntwoord;
type Team = Concept["teams"][number];
type Wijziging = Partial<Omit<z.input<typeof conceptWijzigen>, "versie">>;

const STAPPEN = ["Seizoen", "Teams", "Spelers", "Staf", "Controle"] as const;
const ROL_LABEL: Record<Teamrol, string> = { coach: "Coach", trainer: "Trainer", assistent: "Assistent", teammanager: "Teammanager" };
const REDEN_LABEL = { te_oud: "Te oud", zonder_team: "Zonder team", team_niet_mee: "Van niet meegenomen team", niet_ingedeeld: "Niet ingedeeld" } as const;
const CATEGORIE_LABEL: Record<Teamcategorie, string> = { JO: "JO", MO: "MO", heren: "Heren", vrouwen: "Vrouwen", G: "G-team", veteranen: "Veteranen" };

const tijd = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

/** Het concept ophalen; bestaat het nog niet (nieuw seizoen), dan de wizard starten. */
function useConcept() {
  const { pad, clubId } = useClubpad();
  // De seizoenlijst (ook van de seizoenkiezer) zegt of er al een concept is.
  const lijst = useQuery({ queryKey: ["seizoenen", clubId], queryFn: () => api<SeizoenenAntwoord>(`/v1/clubs/${clubId}/seizoenen`) });
  const heeftConcept = lijst.data ? lijst.data.concept !== null : undefined;
  return useQuery({
    queryKey: ["seizoenconcept", clubId],
    queryFn: () => (heeftConcept ? api<Concept>(pad("/seizoenen/concept")) : api<Concept>(pad("/seizoenen/concept"), { methode: "POST" })),
    enabled: heeftConcept !== undefined,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export function Wizard() {
  const q = useConcept();
  const navigate = useNavigate();
  if (q.isError) {
    const f = q.error instanceof ApiFout ? q.error : null;
    return (
      <div style={{ padding: "var(--ruimte-6)", maxWidth: 640, display: "flex", flexDirection: "column", gap: "var(--ruimte-4)" }}>
        {f && f.status === 409 ? (
          <MeldingFout titel="Nieuw seizoen kan nu niet">{f.message}</MeldingFout>
        ) : (
          <LaadFout opnieuw={() => void q.refetch()} />
        )}
        <div>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => navigate("/beheer/seizoenen")}>
            Naar Seizoenen
          </button>
        </div>
      </div>
    );
  }
  if (!q.data) return <div style={{ padding: "var(--ruimte-6)" }}><SkeletBlok regels={10} /></div>;
  return <WizardMetConcept c={q.data} />;
}

function WizardMetConcept({ c }: { c: Concept }) {
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const meld = useMeldFout(["seizoenconcept", clubId]);
  const seizoenen = qc.getQueryData<SeizoenenAntwoord>(["seizoenen", clubId]);
  const [stap, setStap] = useState(Math.min(Math.max(c.stap, 1), 5));
  const [bewaard, setBewaard] = useState<string | null>(seizoenen?.concept ? tijd(new Date(seizoenen.concept.bijgewerktOp)) : null);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [stap1, setStap1] = useState(c.seizoen);
  const stap1Gewijzigd = JSON.stringify(stap1) !== JSON.stringify(c.seizoen);
  const [weggooien, setWeggooien] = useState(false);
  const boven = useRef<HTMLDivElement>(null);

  // Elke wijziging na de vorige: één tegelijk, zodat de versie (B5) steeds klopt.
  const bewaar = useMutation({
    mutationFn: (w: Wijziging) => {
      const huidig = qc.getQueryData<Concept>(["seizoenconcept", clubId]) ?? c;
      return api<Concept>(pad("/seizoenen/concept"), { methode: "PATCH", body: { versie: huidig.versie, ...w } });
    },
    onSuccess: (n) => {
      qc.setQueryData(["seizoenconcept", clubId], n);
      void qc.invalidateQueries({ queryKey: ["seizoenen", clubId] });
      setBewaard(tijd(new Date()));
      setFout(null);
    },
    onError: (e) => setFout(meld(e)),
  });
  const naar = async (n: number) => {
    if (stap === 1 && n > 1) {
      // Stap 01 eerst bewaren; een fout (naam, datums) houdt de gebruiker hier.
      try {
        await bewaar.mutateAsync({ seizoen: stap1, stap: Math.max(c.stap, n) });
      } catch {
        return;
      }
    } else if (n > c.stap) {
      bewaar.mutate({ stap: n });
    }
    setStap(n);
    boven.current?.scrollIntoView({ block: "start" });
  };
  const aanmaken = useMutation({
    mutationFn: () => api<SeizoenOverzicht>(pad("/seizoenen/concept/aanmaken"), { methode: "POST" }),
    onSuccess: (s) => {
      // Eerst het concept weghalen: het bestaat niet meer en mag niet opnieuw worden opgehaald.
      qc.removeQueries({ queryKey: ["seizoenconcept", clubId] });
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "seizoenconcept" });
      toast(`Seizoen ${s.naam} aangemaakt. Het staat In voorbereiding tot je het activeert.`);
      navigate("/beheer/seizoenen");
    },
    onError: (e) => setFout(meld(e)),
  });
  const sluiten = async () => {
    if (stap === 1 && stap1Gewijzigd) {
      try {
        await bewaar.mutateAsync({ seizoen: stap1 });
      } catch {
        return;
      }
    }
    navigate("/beheer/seizoenen");
  };

  const s = c.samenvatting;
  const status: ReactNode =
    stap === 2 && s.naamconflicten > 0 ? (
      <span className="lhv-mono" style={{ color: "var(--fout-tekst)" }}>
        {s.naamconflicten} {s.naamconflicten === 1 ? "naam komt" : "namen komen"} dubbel voor
      </span>
    ) : stap === 3 ? (
      <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
        {s.spelers.nogInTeDelen} nog in te delen · mag later
      </span>
    ) : stap === 4 ? (
      <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
        {s.staf.rollen} {s.staf.rollen === 1 ? "rol" : "rollen"} · {s.staf.stafleden} {s.staf.stafleden === 1 ? "staflid" : "stafleden"}
      </span>
    ) : null;

  return (
    <div className="lhv-wizardscherm" ref={boven}>
      <Onopgeslagen gewijzigd={stap === 1 && stap1Gewijzigd && !bewaar.isPending} />
      <div className="lhv-wizardkop">
        <div>
          <div className="lhv-mono lhv-paginakop__kicker">05 · Seizoenen · Nieuw seizoen</div>
          <h1 className="lhv-paginakop__titel" style={{ fontSize: 44, lineHeight: "44px" }}>
            Nieuw seizoen {c.seizoen.naam}
          </h1>
        </div>
        <span style={{ flex: 1 }} />
        <span className="lhv-mono lhv-bewaard" role="status">
          <IconCloud {...ICOON} />
          {bewaar.isPending ? "Bewaren…" : bewaard ? `Concept bewaard · ${bewaard}` : "Concept"}
        </span>
        <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--icoon" knopLabel="Meer acties voor het concept" knop={<IconDots {...ICOON} />}>
          {(sluit) => (
            <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), setWeggooien(true))}>
              <IconTrash {...ICOON} />
              Concept weggooien
            </button>
          )}
        </Keuzemenu>
        <button type="button" className="lhv-knop lhv-knop--tekst" style={{ textDecoration: "none" }} onClick={() => void sluiten()}>
          <IconX {...ICOON} />
          Sluiten
        </button>
      </div>
      <nav style={{ padding: "var(--ruimte-4) var(--ruimte-6) 0" }} aria-label="Stappen">
        <ol className="lhv-stappen lhv-stappen--wizard">
          {STAPPEN.map((naam, i) => {
            const n = i + 1;
            const klaar = n < stap;
            const mag = n <= Math.max(c.stap, stap);
            return (
              <li key={naam} style={{ display: "contents" }}>
                {i > 0 && <span className="lhv-stap__lijn" aria-hidden="true" />}
                <button
                  type="button"
                  className={`lhv-stap${klaar ? " lhv-stap--klaar" : ""}`}
                  aria-current={n === stap ? "step" : undefined}
                  disabled={!mag || n === stap}
                  onClick={() => void naar(n)}
                >
                  <span className="lhv-stap__nr">{klaar ? <IconCheck size={16} stroke={2} aria-hidden /> : String(n).padStart(2, "0")}</span>
                  {naam}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      <div className="lhv-wizardromp">
        {fout && !fout.velden.length && fout.fout !== "gewijzigd_door_ander" && <MeldingFout titel={fout.message} />}
        {stap === 1 && <Stap1 c={c} waarden={stap1} zet={setStap1} fout={fout} />}
        {stap === 2 && <Stap2 c={c} bewaar={bewaar.mutate} bezig={bewaar.isPending} />}
        {stap === 3 && <Stap3 c={c} bewaar={bewaar.mutate} bezig={bewaar.isPending} />}
        {stap === 4 && <Stap4 c={c} bewaar={bewaar.mutate} bezig={bewaar.isPending} />}
        {stap === 5 && <Stap5 c={c} naarTeams={() => setStap(2)} />}
      </div>
      <div className="lhv-balk lhv-wizardbalk">
        {stap > 1 && (
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => void naar(stap - 1)}>
            Vorige
          </button>
        )}
        <span style={{ flex: 1 }} />
        {status}
        {stap < 5 ? (
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={bewaar.isPending} onClick={() => void naar(stap + 1)}>
            Volgende: {STAPPEN[stap]!.toLowerCase()}
          </button>
        ) : (
          <button
            type="button"
            className="lhv-knop lhv-knop--primair"
            disabled={aanmaken.isPending || s.naamconflicten > 0}
            onClick={() => aanmaken.mutate()}
          >
            Seizoen aanmaken
          </button>
        )}
      </div>
      {weggooien && <Weggooien naam={c.seizoen.naam} bijSluiten={() => setWeggooien(false)} />}
    </div>
  );
}

// --- Stap 01 Seizoen ---------------------------------------------------------------------------------

function Stap1({ c, waarden, zet, fout }: { c: Concept; waarden: Concept["seizoen"]; zet: (w: Concept["seizoen"]) => void; fout: ApiFout | null }) {
  const veld = (n: string) => fout?.velden.find((v) => v.veld === n || v.veld === `seizoen.${n}` || v.veld.endsWith(`.${n}`))?.melding;
  const verschillen = c.knvb ? spelvormVerschillen(c.knvb.verschillen) : [];
  return (
    <div className="lhv-wizard">
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-4)", minWidth: 0 }}>
        <div className="lhv-rij3" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
          <TekstVeld
            label="Naam"
            verplicht
            waarde={waarden.naam}
            bijWijzigen={(naam) => zet({ ...waarden, naam })}
            hulp={waarden.naam === c.seizoen.naam ? "Voorgesteld" : undefined}
            fout={veld("naam")}
          />
          <TekstVeld label="Startdatum" type="date" verplicht waarde={waarden.startdatum} bijWijzigen={(startdatum) => zet({ ...waarden, startdatum })} fout={veld("startdatum")} />
          <TekstVeld label="Einddatum" type="date" verplicht waarde={waarden.einddatum} bijWijzigen={(einddatum) => zet({ ...waarden, einddatum })} fout={veld("einddatum")} />
        </div>
        <div className="lhv-blok__kop" style={{ marginTop: "var(--ruimte-2)" }}>
          <h2 className="lhv-blok__titel" style={{ fontSize: 20 }}>
            Spelvormen
          </h2>
          {c.knvb && (
            <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
              Nieuwe KNVB-standaard beschikbaar
            </span>
          )}
        </div>
        {c.knvb ? (
          <>
            <div className="lhv-kaartkeuzes">
              <Kaartkeuze
                label="Spelvormen"
                waarde={waarden.spelvormen}
                bijWijzigen={(spelvormen) => zet({ ...waarden, spelvormen })}
                opties={[
                  { waarde: "overnemen", titel: `Overnemen uit ${c.vorigSeizoen.naam}`, tekst: "Jouw huidige spelvormen, met je eigen aanpassingen en veteranencategorieën." },
                  { waarde: "knvb", titel: `KNVB-standaard ${c.knvb.seizoen}`, tekst: "Eigen aanpassingen vervallen. Veteranencategorieën blijven." },
                ]}
              />
            </div>
            <div className="lhv-groeplabel" style={{ paddingTop: 0 }}>
              <span>
                {verschillen.length} {verschillen.length === 1 ? "verschil" : "verschillen"} met de KNVB-standaard
              </span>
              <span>Later aan te passen in Club › Spelvormen</span>
            </div>
            {verschillen.length > 0 && (
              <div style={{ overflowX: "auto" }}>
                <table className="lhv-tabel lhv-tabel--compact">
                  <thead>
                    <tr>
                      <th>Categorie</th>
                      <th>Onderdeel</th>
                      <th>Jouw club {c.vorigSeizoen.naam}</th>
                      <th>KNVB-standaard {c.knvb.seizoen}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {verschillen.map((v) => (
                      <tr key={`${v.categorie}-${v.onderdeel}`}>
                        <td>
                          <span className="lhv-teamnaam">{v.categorie}</span>
                        </td>
                        <td>{v.onderdeel}</td>
                        <td>{v.huidig}</td>
                        <td style={{ fontWeight: 600 }}>{v.nieuw}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : (
          <p style={{ margin: 0 }}>
            De spelvormen worden overgenomen uit {c.vorigSeizoen.naam}, met je eigen aanpassingen en veteranencategorieën. Aanpassen kan daarna in Club › Spelvormen.
          </p>
        )}
      </div>
      <div>
        <div className="lhv-voorbeeld">
          <div className="lhv-mono" style={{ opacity: 0.85 }}>
            Concept
          </div>
          <div className="lhv-voorbeeld__naam" style={{ fontSize: 60, lineHeight: "60px", margin: "var(--ruimte-2) 0" }}>
            {waarden.naam}
          </div>
          <Gegeven label="Start" waarde={/^\d{4}-\d\d-\d\d$/.test(waarden.startdatum) ? korteDatum(waarden.startdatum) : "–"} />
          <Gegeven label="Einde" waarde={/^\d{4}-\d\d-\d\d$/.test(waarden.einddatum) ? korteDatum(waarden.einddatum) : "–"} />
          <Gegeven label="Spelvormen" waarde={waarden.spelvormen === "knvb" && c.knvb ? `KNVB ${c.knvb.seizoen}` : `Uit ${c.vorigSeizoen.naam}`} />
        </div>
        <div style={{ marginTop: "var(--ruimte-4)" }}>
          <Hint>Er verandert niets aan {c.vorigSeizoen.naam}. Je kunt de wizard sluiten en later verdergaan.</Hint>
        </div>
      </div>
    </div>
  );
}

function Gegeven({ label, waarde }: { label: string; waarde: ReactNode }) {
  return (
    <div className="lhv-gegeven" style={{ borderColor: "rgba(237,238,241,.25)" }}>
      <span style={{ opacity: 0.8 }}>{label}</span>
      <span style={{ fontWeight: 500 }}>{waarde}</span>
    </div>
  );
}

// --- Stap 02 Teams -----------------------------------------------------------------------------------

type Bewaar = (w: Wijziging) => void;

function Stap2({ c, bewaar, bezig }: { c: Concept; bewaar: Bewaar; bezig: boolean }) {
  const [nieuw, setNieuw] = useState(false);
  const kies = (t: Team, keuze: Teamkeuze) => bewaar({ teams: teamkeuzes(c.teams, { sleutel: t.sleutel, keuze }) });
  const volgnummer = (t: Team, n: number) =>
    t.keuze === "nieuw"
      ? bewaar({ nieuweTeams: nieuweTeams(c.teams).map((x) => (x.sleutel === t.sleutel ? { ...x, volgnummer: n } : x)) })
      : bewaar({ teams: teamkeuzes(c.teams, { sleutel: t.sleutel, volgnummer: n }) });
  const verwijderNieuw = (t: Team) => bewaar({ nieuweTeams: nieuweTeams(c.teams).filter((x) => x.sleutel !== t.sleutel) });
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-4)", flexWrap: "wrap" }}>
        <p style={{ margin: 0, flex: 1, minWidth: 320 }}>
          Kies per team wat er in {c.seizoen.naam} mee gebeurt. Doorschuiven verhoogt de leeftijdsklasse en neemt de spelvorm van de nieuwe categorie over.
        </p>
        <span className="lhv-mono" style={{ color: "var(--inkt-zacht)", whiteSpace: "nowrap" }}>
          {keuzeTelling(c.teams)}
        </span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="lhv-tabel lhv-tabel--compact lhv-doorschuif" style={{ minWidth: 900 }}>
          <thead>
            <tr>
              <th>{c.vorigSeizoen.naam}</th>
              <th style={{ width: 24 }}>
                <span className="lhv-visueel-verborgen">wordt</span>
              </th>
              <th>{c.seizoen.naam}</th>
              <th>Keuze</th>
              <th>Spelers</th>
              <th>Let op</th>
              <th style={{ width: 40 }}>
                <span className="lhv-visueel-verborgen">Acties</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {teamgroepen(c.teams).map((g) => (
              <Groep key={g.naam} naam={g.naam} aantal={g.teams.length}>
                {g.teams.map((t) => (
                  <Teamrij key={t.sleutel} c={c} t={t} bezig={bezig} kies={kies} volgnummer={volgnummer} verwijder={verwijderNieuw} />
                ))}
              </Groep>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <button type="button" className="lhv-knop lhv-knop--tekst" onClick={() => setNieuw(true)}>
          <IconPlus {...ICOON} />
          Nieuw team toevoegen
        </button>
      </div>
      {nieuw && <NieuwTeam c={c} bewaar={bewaar} bijSluiten={() => setNieuw(false)} />}
    </>
  );
}

function Groep({ naam, aantal, children }: { naam: string; aantal: number; children: ReactNode }) {
  return (
    <>
      <tr className="lhv-groepkop">
        <td colSpan={7}>
          <span className="lhv-groepkop__naam">
            {naam}
            <span className="lhv-groepkop__tel">
              {aantal} {aantal === 1 ? "team" : "teams"}
            </span>
          </span>
        </td>
      </tr>
      {children}
    </>
  );
}

function Teamrij({
  c,
  t,
  bezig,
  kies,
  volgnummer,
  verwijder,
}: {
  c: Concept;
  t: Team;
  bezig: boolean;
  kies: (t: Team, k: Teamkeuze) => void;
  volgnummer: (t: Team, n: number) => void;
  verwijder: (t: Team) => void;
}) {
  const conflict = t.letOp.includes("naamconflict");
  const [nummer, setNummer] = useState(String(t.volgnummer));
  useEffect(() => setNummer(String(t.volgnummer)), [t.volgnummer]);
  const [aanpassen, setAanpassen] = useState(false);
  const basis = naamZonderVolgnummer(t);
  const oud = teOud(t, c.spelers.nogInTeDelen);
  const doorschuiven = kanDoorschuiven(t);
  const zelfde = t.keuze === "behouden" || t.keuze === "niet_meenemen";
  const opslaan = () => {
    const n = Number(nummer);
    if (Number.isInteger(n) && n >= 1 && n <= VOLGNUMMER_MAX && n !== t.volgnummer) volgnummer(t, n);
    else setNummer(String(t.volgnummer));
  };
  const opties = [
    ...(doorschuiven ? [{ waarde: "doorschuiven" as const, label: "Doorschuiven" }] : []),
    { waarde: "behouden" as const, label: "Behouden" },
    { waarde: "niet_meenemen" as const, label: "Niet meenemen" },
  ];
  const nieuweNaam =
    (conflict || aanpassen) && basis !== null && t.keuze !== "niet_meenemen" ? (
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <span className="lhv-nieuwnaam">{basis}</span>
        <input
          className={`lhv-cel${conflict ? " lhv-cel--fout" : ""}`}
          style={{ width: 56, font: "inherit" }}
          inputMode="numeric"
          aria-label={`Volgnummer van ${t.naam}`}
          aria-invalid={conflict || undefined}
          value={nummer}
          onChange={(e) => setNummer(e.target.value.replace(/\D/g, "").slice(0, 2))}
          onBlur={opslaan}
          onKeyDown={(e) => e.key === "Enter" && opslaan()}
        />
      </div>
    ) : (
      <span
        className={`lhv-nieuwnaam${zelfde && t.keuze !== "nieuw" ? " lhv-nieuwnaam--zelfde" : ""}`}
        style={t.keuze === "niet_meenemen" ? { textDecoration: "line-through" } : undefined}
      >
        {t.naam}
      </span>
    );
  return (
    <tr>
      <td>
        {t.keuze === "nieuw" ? (
          <span className="lhv-status lhv-status--nieuw">Nieuw</span>
        ) : (
          <span className="lhv-teamnaam">{t.huidigeNaam}</span>
        )}
      </td>
      <td className="lhv-pijl" aria-hidden="true">
        <IconArrowRight size={16} stroke={1.5} />
      </td>
      <td>{nieuweNaam}</td>
      <td>
        {t.keuze === "nieuw" ? (
          <span style={{ color: "var(--inkt-zacht)", fontSize: 14 }}>Nieuw team</span>
        ) : (
          <Segment klein label={`Keuze voor ${t.huidigeNaam}`} opties={opties} waarde={t.keuze as Teamkeuze} uit={bezig} bijWijzigen={(k) => kies(t, k)} />
        )}
      </td>
      <td className="lhv-tabel__nummer">{t.keuze === "nieuw" ? 0 : t.aantalSpelers}</td>
      <td style={{ maxWidth: 300, whiteSpace: "normal" }}>
        {conflict ? (
          <div className="lhv-rijmelding lhv-rijmelding--fout" style={{ margin: 0 }}>
            <span>
              {t.naam} komt dubbel voor. Kies een ander volgnummer, {vrijVolgnummer(t, c.teams)} is vrij.
            </span>
          </div>
        ) : t.keuze === "nieuw" ? (
          <span className="lhv-signaaltekst">Nog geen spelers</span>
        ) : t.keuze === "niet_meenemen" ? (
          t.aantalSpelers > 0 ? (
            <span style={{ fontSize: 14, color: "var(--aandacht-tekst)" }}>{t.aantalSpelers} spelers deel je in bij stap 03</span>
          ) : null
        ) : oud > 0 ? (
          <span style={{ fontSize: 14, color: "var(--aandacht-tekst)" }}>
            {oud === t.aantalSpelers ? `Alle ${oud}` : oud} {oud === 1 ? "speler" : "spelers"} te oud voor O{t.leeftijdsklasse}; die deel je in bij stap 03
          </span>
        ) : null}
      </td>
      <td>
        {(t.keuze === "nieuw" || (basis !== null && t.keuze !== "niet_meenemen")) && (
          <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon" knopLabel={`Acties voor ${t.naam}`} knop={<IconDots {...ICOON} />}>
            {(sluit) => (
              <>
                {basis !== null && (
                  <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setAanpassen(true))}>
                    Volgnummer aanpassen
                  </button>
                )}
                {t.keuze === "nieuw" && (
                  <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), verwijder(t))}>
                    <IconTrash {...ICOON} />
                    Verwijderen
                  </button>
                )}
              </>
            )}
          </Keuzemenu>
        )}
      </td>
    </tr>
  );
}

function NieuwTeam({ c, bewaar, bijSluiten }: { c: Concept; bewaar: Bewaar; bijSluiten: () => void }) {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  // De veteranencategorieën staan bij de spelvormen (S26).
  const vet = useQuery({
    queryKey: ["spelvormen", clubId, seizoenId],
    queryFn: () => api<z.infer<typeof spelvormen>>(metSeizoen("/spelvormen")),
  });
  const veteranen = (vet.data?.veteranencategorieen ?? []).filter((v) => !("gearchiveerd" in v) || !v.gearchiveerd);
  const [categorie, setCategorie] = useState<Teamcategorie>("JO");
  const [klasse, setKlasse] = useState(8);
  const [veteraan, setVeteraan] = useState<string>("");
  const jeugd = categorie === "JO" || categorie === "MO";
  const concept = {
    sleutel: "",
    categorie,
    leeftijdsklasse: jeugd ? klasse : null,
    veteranencategorieId: categorie === "veteranen" ? veteraan || veteranen[0]?.id || null : null,
  };
  const proef = { ...concept, keuze: "nieuw" as const, volgnummer: 0 } as unknown as Team;
  const volgnummer = vrijVolgnummer(proef, c.teams);
  const toevoegen = () => {
    bewaar({ nieuweTeams: [...nieuweTeams(c.teams), { ...concept, sleutel: crypto.randomUUID(), volgnummer }] });
    bijSluiten();
  };
  return (
    <Venster
      kicker={`Nieuw seizoen ${c.seizoen.naam}`}
      titel="Nieuw team"
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={categorie === "veteranen" && !concept.veteranencategorieId} onClick={toevoegen}>
            Team toevoegen
          </button>
        </>
      }
    >
      <KeuzeVeld
        label="Categorie"
        waarde={categorie}
        bijWijzigen={(w) => setCategorie(w as Teamcategorie)}
        opties={(Object.keys(CATEGORIE_LABEL) as Teamcategorie[])
          .filter((k) => k !== "veteranen" || veteranen.length > 0)
          .map((k) => ({ waarde: k, label: CATEGORIE_LABEL[k] }))}
      />
      {jeugd && (
        <KeuzeVeld
          label="Leeftijdsklasse"
          waarde={klasse}
          bijWijzigen={(w) => setKlasse(Number(w))}
          opties={Array.from({ length: LEEFTIJDSKLASSE_MAX - LEEFTIJDSKLASSE_MIN + 1 }, (_, i) => LEEFTIJDSKLASSE_MIN + i).map((n) => ({ waarde: n, label: `${categorie}${n}` }))}
        />
      )}
      {categorie === "veteranen" && (
        <KeuzeVeld label="Veteranencategorie" waarde={concept.veteranencategorieId ?? ""} bijWijzigen={(w) => setVeteraan(String(w))} opties={veteranen.map((v) => ({ waarde: v.id, label: v.naam }))} />
      )}
      <p style={{ margin: 0, fontSize: 14, color: "var(--inkt-zacht)" }}>
        Het team krijgt volgnummer {volgnummer}; dat kun je daarna in de tabel aanpassen. Spelers deel je in bij stap 03.
      </p>
    </Venster>
  );
}

// --- Stap 03 Spelers ---------------------------------------------------------------------------------

type Filter = "alle" | InTeDelen["reden"];

function Stap3({ c, bewaar, bezig }: { c: Concept; bewaar: Bewaar; bezig: boolean }) {
  const lijst = inTeDelen(c);
  const [filter, setFilter] = useState<Filter>("alle");
  const mee = c.teams.filter((t) => t.keuze !== "niet_meenemen");
  const telling = teamtelling(c);
  const ingedeeld = lijst.filter((s) => s.team).length;
  const meegenomen = c.spelers.perTeam.reduce((n, p) => n + p.spelers.length, 0) - ingedeeld;
  const tel = (r: InTeDelen["reden"]) => lijst.filter((s) => s.reden === r).length;
  const filters: { waarde: Filter; label: string }[] = [
    { waarde: "alle", label: `Alle · ${lijst.length}` },
    ...(["te_oud", "zonder_team", "team_niet_mee", "niet_ingedeeld"] as const).filter((r) => r !== "niet_ingedeeld" || tel(r) > 0).map((r) => ({ waarde: r, label: `${REDEN_LABEL[r]} · ${tel(r)}` })),
  ];
  const zichtbaar = lijst.filter((s) => filter === "alle" || s.reden === filter);
  const naam = new Map(c.teams.map((t) => [t.sleutel, t.naam]));
  const reden = (s: InTeDelen) => {
    if (s.reden !== "te_oud") return REDEN_LABEL[s.reden];
    const t = c.teams.find((x) => x.huidigeNaam === s.vanTeam);
    return t?.leeftijdsklasse ? `Te oud voor O${t.leeftijdsklasse}` : "Te oud";
  };
  return (
    <>
      <p style={{ margin: 0 }}>
        {meegenomen} {meegenomen === 1 ? "speler gaat" : "spelers gaan"} mee met hun team. Deel hieronder de spelers in die nog geen plek hebben.
      </p>
      <div className="lhv-tweekolom">
        <div style={{ display: "flex", flexDirection: "column", minHeight: 0 }}>
          <div className="lhv-groeplabel" style={{ paddingTop: 0 }}>
            <span>Nieuwe teams · {mee.length}</span>
            <span>Spelers</span>
          </div>
          {mee.map((t) => {
            const n = telling.get(t.sleutel);
            return (
              <div key={t.sleutel} className="lhv-teamteller">
                <span className="lhv-teamnaam" style={{ fontSize: 17 }}>
                  {t.naam}
                </span>
                {!n || n.mee + n.erbij === 0 ? (
                  <span className="lhv-signaaltekst">Nog geen spelers</span>
                ) : (
                  <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
                    {n.mee} mee{n.erbij > 0 && ` · +${n.erbij}`}
                  </span>
                )}
              </div>
            );
          })}
          <div style={{ marginTop: "var(--ruimte-3)" }}>
            <Hint>Vaste spelers gaan mee met hun team, invallers niet. Vertrokken spelers gaan nooit mee.</Hint>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-3)", minWidth: 0 }}>
          <div className="lhv-blok__kop">
            <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
              Nog in te delen
            </h2>
            <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
              {ingedeeld} van {lijst.length} ingedeeld
            </span>
          </div>
          {lijst.length === 0 ? (
            <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>Iedereen heeft een plek in een nieuw team.</p>
          ) : (
            <>
              <div className="lhv-filters" style={{ margin: 0, display: "flex", gap: "var(--ruimte-2)", flexWrap: "wrap" }} role="radiogroup" aria-label="Filter">
                {filters.map((f) => (
                  <button
                    key={f.waarde}
                    type="button"
                    role="radio"
                    aria-checked={filter === f.waarde}
                    className={`lhv-filter${filter === f.waarde ? " lhv-filter--aan" : ""}`}
                    onClick={() => setFilter(f.waarde)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div style={{ overflowX: "auto" }}>
                <table className="lhv-tabel lhv-tabel--compact lhv-doorschuif" style={{ minWidth: 620 }}>
                  <thead>
                    <tr>
                      <th>Speler</th>
                      <th>Jaar</th>
                      <th>Nu</th>
                      <th>Reden</th>
                      <th>Nieuw team</th>
                    </tr>
                  </thead>
                  <tbody>
                    {zichtbaar.map((s) => (
                      <tr key={s.spelerId}>
                        <td style={{ fontWeight: 500 }}>{s.naam}</td>
                        <td className="lhv-tabel__nummer">{s.geboortejaar}</td>
                        <td style={{ color: "var(--inkt-zacht)" }}>{s.vanTeam ?? "—"}</td>
                        <td>
                          <span className={s.team ? undefined : "lhv-signaaltekst"} style={s.team ? { color: "var(--inkt-zacht)" } : undefined}>
                            {reden(s)}
                          </span>
                        </td>
                        <td style={{ width: 200 }}>
                          <select
                            className={`lhv-cel lhv-cel--keuze${s.team ? "" : " lhv-cel--leeg"}`}
                            style={{ width: "100%", font: "inherit" }}
                            aria-label={`Nieuw team voor ${s.naam}`}
                            value={s.team ?? ""}
                            disabled={bezig}
                            onChange={(e) => bewaar({ plaatsingen: plaatsingen(lijst, { spelerId: s.spelerId, team: e.target.value || null }) })}
                          >
                            <option value="">Kies team</option>
                            {mee.map((t) => (
                              <option key={t.sleutel} value={t.sleutel}>
                                {naam.get(t.sleutel)}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p style={{ margin: 0, fontSize: 14, color: "var(--inkt-zacht)" }}>
                Niet ingedeelde spelers staan na aanmaken bij Spelers › Zonder team. Indelen kan ook dan nog.
              </p>
            </>
          )}
        </div>
      </div>
    </>
  );
}

// --- Stap 04 Staf ------------------------------------------------------------------------------------

function Stap4({ c, bewaar, bezig }: { c: Concept; bewaar: Bewaar; bezig: boolean }) {
  const [alleenZonderCoach, setAlleenZonderCoach] = useState(false);
  const [toevoegen, setToevoegen] = useState<Team | null>(null);
  const lijst = gekozenStaf(c);
  const teams = new Map(c.teams.map((t) => [t.sleutel, t]));
  const zonderCoach = c.staf.filter((t) => t.zonderCoach).length;
  const zichtbaar = c.staf.filter((t) => !alleenZonderCoach || t.zonderCoach);
  const zet = (rol: Stafrol, blijft: boolean) => bewaar({ staf: wisselStaf(lijst, rol, blijft) });
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-4)", flexWrap: "wrap" }}>
        <p style={{ margin: 0, flex: 1, minWidth: 320 }}>
          Staf gaat niet automatisch mee. Zet <strong>Blijft</strong> aan voor wie doorgaat, of kies een ander staflid. Uitnodigingen gaan pas weg bij activeren.
        </p>
        <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" disabled={bezig} onClick={() => bewaar({ staf: iedereenBlijft(c) })}>
          <IconChecks {...ICOON} />
          Iedereen blijft
        </button>
      </div>
      <div className="lhv-filters" style={{ margin: 0, display: "flex", gap: "var(--ruimte-2)" }} role="radiogroup" aria-label="Filter">
        <button type="button" role="radio" aria-checked={!alleenZonderCoach} className={`lhv-filter${!alleenZonderCoach ? " lhv-filter--aan" : ""}`} onClick={() => setAlleenZonderCoach(false)}>
          Alle teams · {c.staf.length}
        </button>
        <button type="button" role="radio" aria-checked={alleenZonderCoach} className={`lhv-filter${alleenZonderCoach ? " lhv-filter--aan" : ""}`} onClick={() => setAlleenZonderCoach(true)}>
          Zonder coach · {zonderCoach}
        </button>
      </div>
      <div style={{ borderTop: "1px solid var(--inkt)" }}>
        {zichtbaar.length === 0 && <p style={{ color: "var(--inkt-zacht)" }}>Alle teams hebben een coach.</p>}
        {zichtbaar.map((st) => {
          const t = teams.get(st.team);
          if (!t) return null;
          return (
            <div key={st.team} className="lhv-teamstaf">
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span className="lhv-nieuwnaam">{t.naam}</span>
                <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
                  {t.huidigeNaam ? `was ${t.huidigeNaam}` : "nieuw"}
                </span>
                {st.zonderCoach && (
                  <span className="lhv-signaaltekst" style={{ marginTop: 4 }}>
                    Geen coach
                  </span>
                )}
              </div>
              <div className="lhv-teamstaf__regels">
                {st.rollen.map((r) => {
                  const rol = { team: st.team, staflidId: r.staflidId, rol: r.rol };
                  return (
                    <div key={`${r.staflidId}-${r.rol}`} className="lhv-stafregel">
                      <div className="lhv-persoon">
                        <span className="lhv-avatar" aria-hidden="true">
                          {initialen(r.naam)}
                        </span>
                        <div>
                          <div className="lhv-persoon__naam">{r.naam}</div>
                          <div className="lhv-persoon__meta">
                            {ROL_LABEL[r.rol]}
                            {!r.huidig && " · nieuw in dit team"}
                          </div>
                        </div>
                      </div>
                      {r.huidig ? (
                        <Schakelaar label={`${r.naam} blijft ${ROL_LABEL[r.rol].toLowerCase()} van ${t.naam}`} aan={r.blijft} uit={bezig} bijWijzigen={(aan) => zet(rol, aan)} />
                      ) : (
                        <span className="lhv-status lhv-status--succes">Erbij</span>
                      )}
                      <span style={{ textAlign: "right" }}>
                        {!r.huidig && (
                          <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" disabled={bezig} onClick={() => zet(rol, false)}>
                            Weghalen
                          </button>
                        )}
                      </span>
                    </div>
                  );
                })}
                <div>
                  <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => setToevoegen(t)}>
                    <IconPlus {...ICOON} />
                    {st.rollen.length === 0 || st.zonderCoach ? "Staflid kiezen" : "Ander staflid"}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <Hint>Iemand nieuw uitnodigen doe je na het aanmaken bij het team (Staf instellen); de uitnodiging gaat dan weg bij activeren.</Hint>
      {toevoegen && (
        <StaflidKiezen
          t={toevoegen}
          bijKiezen={(staflidId, rol) => {
            bewaar({ staf: wisselStaf(lijst, { team: toevoegen.sleutel, staflidId, rol }, true) });
            setToevoegen(null);
          }}
          bijSluiten={() => setToevoegen(null)}
        />
      )}
    </>
  );
}

function StaflidKiezen({ t, bijKiezen, bijSluiten }: { t: Team; bijKiezen: (staflidId: string, rol: Teamrol) => void; bijSluiten: () => void }) {
  const { pad, clubId } = useClubpad();
  const q = useQuery({ queryKey: ["staf", clubId, "actief"], queryFn: () => api<z.infer<typeof stafAntwoord>>(pad("/staf")) });
  const [zoek, setZoek] = useState("");
  const [gekozen, setGekozen] = useState<string | null>(null);
  const [rol, setRol] = useState<Teamrol>("coach");
  const term = zoek.trim().toLowerCase();
  const lijst = (q.data?.items ?? [])
    .filter((s) => !term || `${s.voornaam} ${s.achternaam} ${s.email}`.toLowerCase().includes(term))
    .slice(0, 8);
  return (
    <Venster
      kicker={t.naam}
      titel="Staflid kiezen"
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={!gekozen} onClick={() => gekozen && bijKiezen(gekozen, rol)}>
            Toevoegen
          </button>
        </>
      }
    >
      <TekstVeld label="Zoek op naam of e-mailadres" waarde={zoek} bijWijzigen={setZoek} autoFocus />
      {q.isError ? (
        <LaadFout opnieuw={() => void q.refetch()} />
      ) : !q.data ? (
        <SkeletBlok regels={3} />
      ) : (
        <div role="listbox" aria-label="Stafleden" style={{ display: "flex", flexDirection: "column", maxHeight: 260, overflowY: "auto" }}>
          {lijst.length === 0 && <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>Geen staflid gevonden.</p>}
          {lijst.map((s) => {
            const naam = `${s.voornaam} ${s.achternaam}`.trim() || s.email;
            return (
              <button
                key={s.id}
                type="button"
                role="option"
                aria-selected={gekozen === s.id}
                className={`lhv-keuzeregel lhv-staflidkeuze${gekozen === s.id ? " lhv-staflidkeuze--aan" : ""}`}
                onClick={() => setGekozen(s.id)}
              >
                <span className="lhv-avatar" aria-hidden="true">
                  {initialen(naam)}
                </span>
                <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
                  <span style={{ fontWeight: 500 }}>{naam}</span>
                  <span style={{ fontSize: 14, color: "var(--inkt-zacht)" }}>{s.email}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <KeuzeVeld label="Rol" waarde={rol} bijWijzigen={(w) => setRol(w as Teamrol)} opties={TEAMROL.map((r) => ({ waarde: r, label: ROL_LABEL[r] }))} />
    </Venster>
  );
}

// --- Stap 05 Controle --------------------------------------------------------------------------------

function Stap5({ c, naarTeams }: { c: Concept; naarTeams: () => void }) {
  const s = c.samenvatting;
  const ingedeeld = inTeDelen(c).filter((x) => x.team).length;
  const teamsMee = s.teams.doorgeschoven + s.teams.behouden + s.teams.nieuw;
  const spelers = s.spelers.meegenomen + s.spelers.nogInTeDelen;
  const zonderSpelers = c.teams.filter((t) => t.keuze !== "niet_meenemen" && !c.spelers.perTeam.some((p) => p.team === t.sleutel && p.spelers.length > 0)).length;
  const nieuwInTeam = c.staf.reduce((n, t) => n + t.rollen.filter((r) => r.blijft && !r.huidig).length, 0);
  const regel = (label: ReactNode, waarde: ReactNode) => (
    <div className="lhv-gegeven">
      <span className="lhv-gegeven__label">{label}</span>
      <span className="lhv-gegeven__waarde">{waarde}</span>
    </div>
  );
  return (
    <div className="lhv-wizard">
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-4)", minWidth: 0 }}>
        <p style={{ margin: 0 }}>
          Controleer het nieuwe seizoen. Na aanmaken heeft {c.seizoen.naam} de status In voorbereiding; alleen jij ziet het tot je het activeert.
        </p>
        {s.naamconflicten > 0 && (
          <MeldingFout titel={`${s.naamconflicten} ${s.naamconflicten === 1 ? "teamnaam komt" : "teamnamen komen"} dubbel voor`}>
            Pas het volgnummer aan in{" "}
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" style={{ padding: 0, minHeight: 0 }} onClick={naarTeams}>
              stap 02 Teams
            </button>
            ; daarna kun je het seizoen aanmaken.
          </MeldingFout>
        )}
        <div className="lhv-samenvatting">
          <section>
            <h2 className="lhv-detailblok__titel">Teams · {teamsMee}</h2>
            {regel("Doorgeschoven", s.teams.doorgeschoven)}
            {regel("Behouden", s.teams.behouden)}
            {regel("Nieuw", s.teams.nieuw)}
            {regel("Niet meegenomen", s.teams.nietMeegenomen)}
          </section>
          <section>
            <h2 className="lhv-detailblok__titel">Spelers · {spelers}</h2>
            {regel("Mee met hun team", s.spelers.meegenomen - ingedeeld)}
            {regel("Ingedeeld in stap 03", ingedeeld)}
            {regel("Nog in te delen", s.spelers.nogInTeDelen)}
          </section>
          <section>
            <h2 className="lhv-detailblok__titel">Staf · {s.staf.stafleden}</h2>
            {regel("Rollen in teams", s.staf.rollen)}
            {regel("Nieuw in een team", nieuwInTeam > 0 ? <span className="lhv-status lhv-status--aandacht">{nieuwInTeam} · bij activeren</span> : 0)}
          </section>
          <section>
            <h2 className="lhv-detailblok__titel">Vooruitblik signalen</h2>
            {regel(<span className={s.teamsZonderCoach ? "lhv-signaaltekst" : undefined}>Teams zonder coach</span>, s.teamsZonderCoach)}
            {regel(<span className={s.spelers.nogInTeDelen ? "lhv-signaaltekst" : undefined}>Spelers zonder team</span>, s.spelers.nogInTeDelen)}
            {regel(<span className={zonderSpelers ? "lhv-signaaltekst" : undefined}>Teams zonder spelers</span>, zonderSpelers)}
          </section>
        </div>
        <Hint>Er verandert niets aan {c.vorigSeizoen.naam}. Spelers die je daar nog toevoegt, gaan niet automatisch mee.</Hint>
      </div>
      <div>
        <div className="lhv-voorbeeld">
          <div className="lhv-mono" style={{ opacity: 0.85 }}>
            Na aanmaken · in voorbereiding
          </div>
          <div className="lhv-voorbeeld__naam" style={{ fontSize: 60, lineHeight: "60px", margin: "var(--ruimte-2) 0" }}>
            {c.seizoen.naam}
          </div>
          <Gegeven label="Teams" waarde={teamsMee} />
          <Gegeven label="Spelers" waarde={spelers} />
          <Gegeven label="Staf" waarde={s.staf.stafleden} />
        </div>
        <div style={{ marginTop: "var(--ruimte-4)" }}>
          <Hint>
            Daarna werk je verder in de gewone schermen met de seizoenkiezer op {c.seizoen.naam}; activeren doe je bij{" "}
            <Link to="/beheer/seizoenen">Seizoenen</Link>.
          </Hint>
        </div>
      </div>
    </div>
  );
}

function Weggooien({ naam, bijSluiten }: { naam: string; bijSluiten: () => void }) {
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const meld = useMeldFout();
  const weg = useMutation({
    mutationFn: () => api<null>(pad("/seizoenen/concept"), { methode: "DELETE" }),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ["seizoenconcept", clubId] });
      void qc.invalidateQueries({ queryKey: ["seizoenen", clubId] });
      toast(`Concept voor ${naam} weggegooid`);
      navigate("/beheer/seizoenen");
    },
    onError: meld,
  });
  return (
    <Venster
      kicker="Nieuw seizoen"
      titel="Concept weggooien?"
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={weg.isPending} onClick={() => weg.mutate()}>
            Concept weggooien
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>Je keuzes voor {naam} gaan verloren. Er verandert niets aan het huidige seizoen; je kunt later opnieuw beginnen.</p>
    </Venster>
  );
}
