/**
 * S17 Spelers importeren (alleen clubbeheerder): een wizard met 01 Bestand, 02 Kolommen, 03 Controle en
 * 04 Teams (alleen met een teamkolom). Er wordt niets opgeslagen vóór "[n] spelers importeren"; daarna
 * een voortgangsbalk, een samenvatting en ongedaan maken binnen 24 uur. De import loopt op de server
 * door als het scherm wordt gesloten; dit tabblad onthoudt de laatste import in de sessie van de browser.
 */
import {
  IMPORT_MAX_BYTES,
  IMPORT_MAX_REGELS,
  IMPORTVELD,
  IMPORTVELD_LABEL,
  jaarUitDatum,
  type ImportAnalyse,
  type ImportControle,
  type ImportKeuzes,
  type ImportOngedaan,
  type ImportStatus,
  type Importveld,
} from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  IconAlertTriangle,
  IconArrowBackUp,
  IconCheck,
  IconCircleCheck,
  IconClock,
  IconDownload,
  IconFileSpreadsheet,
  IconLock,
} from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { api, ApiFout } from "../../api/client";
import { ICOON, MeldingFout } from "../../componenten/formulier";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { useTeams } from "../teams/gegevens";
import { downloaden, useSpelerBijgewerkt } from "./gegevens";
import { spelersTekst } from "./regels";
import { Spelerskop, Spelertabs } from "./Spelers";

const STAPPEN = ["Bestand", "Kolommen", "Controle", "Teams"] as const;
const OPSLAG = "lhv-import";

/** Of de koppeling compleet is: voornaam, achternaam en geboortejaar of geboortedatum. */
export function koppelingCompleet(velden: (Importveld | null)[]): boolean {
  return velden.includes("voornaam") && velden.includes("achternaam") && (velden.includes("geboortejaar") || velden.includes("geboortedatum"));
}

/** De status per kolom in stap 02. */
export function kolomstatus(kolom: ImportAnalyse["kolommen"][number], veld: Importveld | null): { tekst: string; soort: "ok" | "let" | "uit" } {
  if (veld === null) return kolom.voorstel === null && kolom.voorbeelden.length === 0 ? { tekst: "Niet herkend, kies zelf of sla over", soort: "let" } : { tekst: "Wordt niet ingelezen", soort: "uit" };
  if (veld === "geboortedatum") {
    const jaar = kolom.voorbeelden[0] ? jaarUitDatum(kolom.voorbeelden[0]) : null;
    return { tekst: jaar ? `Alleen het jaar (${jaar})` : "Alleen het jaar wordt bewaard", soort: "ok" };
  }
  return veld === kolom.voorstel ? { tekst: "Herkend", soort: "ok" } : { tekst: "Zelf gekozen", soort: "ok" };
}

function bestandstype(f: File): string {
  if (/\.xlsx$/i.test(f.name)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (/\.csv$/i.test(f.name)) return "text/csv";
  return f.type || "application/octet-stream";
}

const tijd = (t: string) => new Date(t).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });
const dagEnTijd = (t: string) => new Date(t).toLocaleString("nl-NL", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

export function Importeren() {
  const { mag, alleenLezen } = useBeheer();
  const { pad, clubId } = useClubpad();
  if (mag("speler.importeren") !== "ja") return <NietGevonden />;
  return (
    <>
      <Spelerskop
        kinderen={
          <button
            type="button"
            className="lhv-knop lhv-knop--tekst lhv-paginakop__actie"
            onClick={() => void downloaden(pad("/spelers/importen/sjabloon"), "spelers-sjabloon.csv").catch(() => undefined)}
          >
            <IconDownload {...ICOON} />
            CSV-sjabloon downloaden
          </button>
        }
        compact
      />
      <Spelertabs />
      {alleenLezen ? (
        <p className="lhv-leeg__tekst">Dit seizoen is afgesloten; importeren kan alleen in een lopend seizoen.</p>
      ) : (
        <Wizard key={clubId} />
      )}
    </>
  );
}

type Fase = { soort: "wizard" } | { soort: "loopt"; id: string } | { soort: "ongedaan"; uitkomst: ImportOngedaan };

function Wizard() {
  const { clubId } = useClubpad();
  const sleutel = `${OPSLAG}-${clubId}`;
  const opgeslagen = sessionStorage.getItem(sleutel);
  const [fase, setFase] = useState<Fase>(opgeslagen ? { soort: "loopt", id: opgeslagen } : { soort: "wizard" });
  const opnieuw = () => {
    sessionStorage.removeItem(sleutel);
    setFase({ soort: "wizard" });
  };
  if (fase.soort === "loopt")
    return (
      <Voortgang
        id={fase.id}
        bijOngedaan={(uitkomst) => {
          sessionStorage.removeItem(sleutel);
          setFase({ soort: "ongedaan", uitkomst });
        }}
        bijNieuw={opnieuw}
      />
    );
  if (fase.soort === "ongedaan") return <Ongedaan uitkomst={fase.uitkomst} bijNieuw={opnieuw} />;
  return (
    <Stappen
      bijGestart={(id) => {
        sessionStorage.setItem(sleutel, id);
        setFase({ soort: "loopt", id });
      }}
    />
  );
}

function Stappen({ bijGestart }: { bijGestart: (id: string) => void }) {
  const { pad, metSeizoen, clubId } = useClubpad();
  const meld = useMeldFout(["spelers", clubId]);
  const teams = useTeams("actief");
  const { seizoen } = useBeheer();
  const [stap, setStap] = useState(1);
  const [analyse, setAnalyse] = useState<ImportAnalyse | null>(null);
  const [velden, setVelden] = useState<(Importveld | null)[]>([]);
  const [overslaan, setOverslaan] = useState<number[]>([]);
  const [teamkeuzes, setTeamkeuzes] = useState<Record<string, string>>({});
  const [uploadfout, setUploadfout] = useState<ApiFout | null>(null);
  const boven = useRef<HTMLDivElement>(null);

  const keuzes: ImportKeuzes = {
    kolommen: velden.flatMap((veld, index) => (veld ? [{ index: analyse!.kolommen[index]!.index, veld }] : [])),
    overslaan,
    teams: Object.entries(teamkeuzes).map(([naam, teamId]) => ({ naam, teamId: teamId || null })),
  };

  const upload = useMutation({
    mutationFn: (f: File) =>
      api<ImportAnalyse>(pad(`/spelers/importen?bestandsnaam=${encodeURIComponent(f.name)}`), { bestand: new Blob([f], { type: bestandstype(f) }) }),
    onSuccess: (a) => {
      setAnalyse(a);
      setVelden(a.kolommen.map((k) => k.voorstel));
      setOverslaan([]);
      setTeamkeuzes({});
      setUploadfout(null);
      setStap(2);
    },
    onError: (e) => setUploadfout(e instanceof ApiFout ? e : new ApiFout(0, "onbekend", "Uploaden lukte niet.")),
  });

  const controle = useQuery({
    queryKey: ["importcontrole", clubId, analyse?.id, JSON.stringify(keuzes)],
    queryFn: () => api<ImportControle>(metSeizoen(`/spelers/importen/${analyse!.id}/controle`), { body: keuzes }),
    enabled: !!analyse && stap >= 3,
    placeholderData: (vorig) => vorig,
  });

  const uitvoeren = useMutation({
    mutationFn: () => api<ImportStatus>(metSeizoen(`/spelers/importen/${analyse!.id}/uitvoeren`), { body: keuzes }),
    onSuccess: (s) => bijGestart(s.id),
    onError: meld,
  });

  useEffect(() => {
    boven.current?.scrollIntoView({ block: "start" });
  }, [stap]);

  const c = controle.data;
  const metTeams = velden.includes("team");
  const laatste = metTeams ? 4 : 3;
  const aantal = c ? c.nieuw + c.bijgewerkt : 0;
  const allesFout = !!c && c.nieuw + c.bijgewerkt + c.ongewijzigd === 0;
  const zichtbareStappen = STAPPEN.slice(0, metTeams || stap === 1 ? 4 : 3);

  return (
    <div className="lhv-import" ref={boven}>
      <nav aria-label="Stappen">
        <ol className="lhv-stappen lhv-stappen--wizard">
          {zichtbareStappen.map((naam, i) => {
            const n = i + 1;
            const klaar = n < stap;
            return (
              <li key={naam} style={{ display: "contents" }}>
                {i > 0 && <span className="lhv-stap__lijn" aria-hidden="true" />}
                <button
                  type="button"
                  className={`lhv-stap${klaar ? " lhv-stap--klaar" : ""}`}
                  aria-current={n === stap ? "step" : undefined}
                  disabled={!klaar}
                  onClick={() => setStap(n)}
                >
                  <span className="lhv-stap__nr">{klaar ? <IconCheck size={16} stroke={2} aria-hidden /> : String(n).padStart(2, "0")}</span>
                  <span className="lhv-stap__tekst">{naam}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {stap === 1 && <Bestand bezig={upload.isPending} fout={uploadfout} bijKiezen={(f) => upload.mutate(f)} />}

      {stap === 2 && analyse && (
        <>
          <p style={{ margin: 0 }}>
            Bestand <strong>{analyse.bestandsnaam}</strong> · {analyse.aantalRegels} regels · {analyse.kolommen.length} kolommen. Controleer per kolom welk veld erbij hoort.
          </p>
          <div style={{ overflowX: "auto" }}>
            <table className="lhv-koppel">
              <thead>
                <tr>
                  <th>Kolom in je bestand</th>
                  <th>Voorbeeld</th>
                  <th>Wordt</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {analyse.kolommen.map((k, i) => {
                  const veld = velden[i] ?? null;
                  const st = kolomstatus(k, veld);
                  return (
                    <tr key={k.index}>
                      <td style={{ fontWeight: 600 }}>{k.naam || `Kolom ${k.index + 1}`}</td>
                      <td className="lhv-koppel__voorbeeld">{k.voorbeelden.slice(0, 2).join(", ") || "—"}</td>
                      <td style={{ width: 260 }}>
                        <span className="lhv-veld__invoer">
                          <select
                            aria-label={`Veld voor kolom ${k.naam}`}
                            value={veld ?? ""}
                            onChange={(e) => {
                              const nieuw = (e.target.value || null) as Importveld | null;
                              // Een veld hoort bij hoogstens één kolom: de vorige kolom gaat op Overslaan.
                              setVelden((v) => v.map((x, j) => (j === i ? nieuw : x === nieuw ? null : x)));
                            }}
                          >
                            <option value="">Overslaan</option>
                            {IMPORTVELD.map((f) => (
                              <option key={f} value={f}>
                                {IMPORTVELD_LABEL[f]}
                                {velden.includes(f) && velden[i] !== f ? " (al gekoppeld)" : ""}
                              </option>
                            ))}
                          </select>
                        </span>
                      </td>
                      <td className={`lhv-kolomstatus lhv-kolomstatus--${st.soort}`}>
                        {st.soort === "ok" ? <IconCircleCheck {...ICOON} size={16} /> : st.soort === "let" ? <IconAlertTriangle {...ICOON} size={16} /> : <IconLock {...ICOON} size={16} />}
                        {st.tekst}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="lhv-persoon__meta" style={{ margin: 0 }}>
            Kolommen op Overslaan worden nooit ingelezen, zoals adres of telefoon. Van een geboortedatum wordt alleen het jaar bewaard.
          </p>
        </>
      )}

      {stap >= 3 && !c && (controle.isError ? <MeldingFout titel="Controleren lukte niet">Probeer het opnieuw of upload het bestand opnieuw.</MeldingFout> : <p className="lhv-persoon__meta">Bestand controleren …</p>)}

      {stap === 3 && c && (allesFout ? (
        <div className="lhv-leeg" style={{ alignItems: "flex-start", textAlign: "left" }}>
          <h2 className="lhv-leeg__titel">Geen enkele regel kan worden ingelezen</h2>
          <p className="lhv-leeg__tekst">
            Alle {c.fout + c.overgeslagen} regels hebben een fout. Waarschijnlijk is een kolom aan het verkeerde veld gekoppeld, bijvoorbeeld een datum aan Geboortejaar of voor- en achternaam omgedraaid.
            {c.fouten[0] && ` Eerste fout: regel ${c.fouten[0].regel}, ${c.fouten[0].reden.toLowerCase()}.`} Er is niets opgeslagen.
          </p>
          <button type="button" className="lhv-knop lhv-knop--primair" onClick={() => setStap(2)}>
            Terug naar kolommen
          </button>
        </div>
      ) : (
        <>
          <div className="lhv-telling">
            <div>
              <div className="lhv-tegel__label">Nieuw</div>
              <div className="lhv-tegel__getal">{c.nieuw}</div>
              <div className="lhv-persoon__meta">Spelers die nog niet bestaan</div>
            </div>
            <div>
              <div className="lhv-tegel__label">Bijgewerkt</div>
              <div className="lhv-tegel__getal">{c.bijgewerkt}</div>
              <div className="lhv-persoon__meta">Herkend op KNVB-relatienummer, anders op naam en jaar{c.ongewijzigd ? ` · ${c.ongewijzigd} al gelijk` : ""}</div>
            </div>
            <div>
              <div className="lhv-tegel__label">Fout</div>
              <div className="lhv-tegel__getal" style={c.fout ? { color: "var(--fout-tekst)" } : undefined}>
                {c.fout}
              </div>
              <div className="lhv-persoon__meta">Worden overgeslagen{c.overgeslagen ? ` · ${c.overgeslagen} zelf overgeslagen` : ""}</div>
            </div>
          </div>
          {(c.fouten.length > 0 || c.meldingen.length > 0 || overslaan.length > 0) && (
            <section>
              <div className="lhv-blok__kop" style={{ borderBottom: "1px solid var(--inkt)", paddingBottom: "var(--ruimte-2)" }}>
                <h2 className="lhv-blok__titel">Regels met een fout of melding</h2>
                <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => setStap(1)}>
                  Bestand aanpassen en opnieuw uploaden
                </button>
              </div>
              <ul className="lhv-importregels">
                {c.fouten.map((f) => (
                  <li key={`f${f.regel}`}>
                    <span className="lhv-mono">Regel {f.regel}</span>
                    <span style={{ color: "var(--fout-tekst)", flex: 1 }}>{f.reden}</span>
                    <span className="lhv-chip">Wordt overgeslagen</span>
                  </li>
                ))}
                {c.meldingen.map((f) => (
                  <li key={`m${f.regel}`}>
                    <span className="lhv-mono">Regel {f.regel}</span>
                    <span style={{ color: "var(--aandacht-tekst)", flex: 1 }}>{f.reden}</span>
                    <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => setOverslaan((o) => [...o, f.regel])}>
                      Overslaan
                    </button>
                  </li>
                ))}
                {overslaan.map((r) => (
                  <li key={`o${r}`}>
                    <span className="lhv-mono">Regel {r}</span>
                    <span style={{ flex: 1, color: "var(--inkt-zacht)" }}>Zelf overgeslagen</span>
                    <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => setOverslaan((o) => o.filter((x) => x !== r))}>
                      Toch inlezen
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      ))}

      {stap === 4 && c && (
        <>
          <p style={{ margin: 0 }}>
            Teamnamen uit het bestand, gezocht in seizoen {seizoen?.naam}. Een herkend team is al gekoppeld; koppel de rest aan een bestaand team of sla ze over. Spelers worden vast in het team.
          </p>
          <table className="lhv-koppel">
            <thead>
              <tr>
                <th>Team in je bestand</th>
                <th>Spelers</th>
                <th>Wordt</th>
              </tr>
            </thead>
            <tbody>
              {(c.teams ?? []).map((t) => {
                const herkend = t.team && !(t.naam in teamkeuzes);
                return (
                  <tr key={t.naam}>
                    <td style={{ fontWeight: 600 }}>{t.naam}</td>
                    <td className="lhv-tabel__nummer">{t.aantal}</td>
                    <td style={{ width: 300 }}>
                      <span className="lhv-veld__invoer">
                        <select
                          aria-label={`Team voor ${t.naam}`}
                          value={t.naam in teamkeuzes ? teamkeuzes[t.naam] : (t.team?.id ?? "")}
                          onChange={(e) => setTeamkeuzes((k) => ({ ...k, [t.naam]: e.target.value }))}
                        >
                          <option value="">Overslaan (geen team)</option>
                          {(teams.data?.items ?? []).map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.naam}
                            </option>
                          ))}
                        </select>
                      </span>
                      {herkend && (
                        <span className="lhv-kolomstatus lhv-kolomstatus--ok" style={{ marginTop: 4 }}>
                          <IconCircleCheck {...ICOON} size={16} /> Herkend
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      )}

      {stap > 1 && (
        <div className="lhv-balk lhv-wizardbalk lhv-importbalk">
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setStap(stap - 1)}>
            Vorige
          </button>
          <span style={{ flex: 1 }} />
          {stap === 2 && (
            <span className="lhv-mono lhv-balk__tekst" style={koppelingCompleet(velden) ? undefined : { color: "var(--fout-tekst)" }}>
              Verplicht gekoppeld: voornaam, achternaam, geboortejaar
            </span>
          )}
          {stap < laatste ? (
            <button type="button" className="lhv-knop lhv-knop--primair" disabled={(stap === 2 && !koppelingCompleet(velden)) || (stap === 3 && (!c || allesFout))} onClick={() => setStap(stap + 1)}>
              Volgende
            </button>
          ) : (
            <button type="button" className="lhv-knop lhv-knop--primair" disabled={!c || aantal === 0 || controle.isFetching || uitvoeren.isPending} onClick={() => uitvoeren.mutate()}>
              {aantal === 1 ? "1 speler importeren" : `${aantal} spelers importeren`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Stap 01: slepen of kiezen; bij een fout de uitleg en dat er niets is ingelezen. */
function Bestand({ bezig, fout, bijKiezen }: { bezig: boolean; fout: ApiFout | null; bijKiezen: (f: File) => void }) {
  const invoer = useRef<HTMLInputElement>(null);
  const [erboven, setErboven] = useState(false);
  const { pad } = useClubpad();
  const uitleg: Record<string, [string, string]> = {
    bestand_onleesbaar: [
      "Dit bestand kan niet worden gelezen",
      "Sla het op als CSV (UTF-8) of Excel (.xlsx), met de kolomnamen in de eerste regel, en probeer het opnieuw. Er is niets ingelezen.",
    ],
    bestand_te_groot: [
      "Dit bestand is te groot",
      `Een importbestand mag maximaal ${IMPORT_MAX_BYTES / 1024 / 1024} MB zijn. Verwijder kolommen die niet nodig zijn of splits het bestand. Er is niets ingelezen.`,
    ],
    te_veel_regels: [
      "Dit bestand heeft te veel regels",
      `Maximaal ${IMPORT_MAX_REGELS.toLocaleString("nl-NL")} regels per keer. Splits het bestand, bijvoorbeeld per categorie. Er is niets ingelezen.`,
    ],
    import_bezig: ["Er loopt al een import", "Wacht tot die klaar is en probeer het dan opnieuw. Er is niets ingelezen."],
  };
  const [titel, tekst] = fout ? (uitleg[fout.fout] ?? ["Uploaden lukte niet", `${fout.message} Er is niets ingelezen.`]) : ["", ""];
  return (
    <>
      {fout && <MeldingFout titel={titel}>{tekst}</MeldingFout>}
      <div
        className={`lhv-dropzone${erboven ? " lhv-dropzone--erboven" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setErboven(true);
        }}
        onDragLeave={() => setErboven(false)}
        onDrop={(e) => {
          e.preventDefault();
          setErboven(false);
          const f = e.dataTransfer.files[0];
          if (f) bijKiezen(f);
        }}
      >
        <IconFileSpreadsheet {...ICOON} className="lhv-ico lhv-ico--32" />
        <h2 className="lhv-dropzone__titel">{bezig ? "Bestand lezen …" : "Sleep je bestand hierheen"}</h2>
        <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>
          CSV of Excel (.xlsx), maximaal {IMPORT_MAX_REGELS.toLocaleString("nl-NL")} regels. Scheidingsteken en tekenset worden vanzelf herkend.
        </p>
        <input
          ref={invoer}
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) bijKiezen(f);
            e.target.value = "";
          }}
        />
        <button type="button" className="lhv-knop lhv-knop--primair" disabled={bezig} onClick={() => invoer.current?.click()}>
          Bestand kiezen
        </button>
      </div>
      <p className="lhv-persoon__meta" style={{ margin: 0 }}>
        Nog geen bestand?{" "}
        <button type="button" className="lhv-link lhv-knop--kaal" onClick={() => void downloaden(pad("/spelers/importen/sjabloon"), "spelers-sjabloon.csv").catch(() => undefined)}>
          Download het CSV-sjabloon
        </button>{" "}
        of exporteer de leden uit je ledenadministratie. Gangbare kolomnamen worden herkend; in de volgende stap koppel je elke kolom zelf als dat nodig is.
      </p>
    </>
  );
}

/** Na "importeren": voortgang, daarna de samenvatting met ongedaan maken binnen 24 uur. */
function Voortgang({ id, bijOngedaan, bijNieuw }: { id: string; bijOngedaan: (u: ImportOngedaan) => void; bijNieuw: () => void }) {
  const { pad, clubId } = useClubpad();
  const link = useBeheerLink();
  const toast = useToast();
  const bijgewerkt = useSpelerBijgewerkt();
  const meld = useMeldFout(["import", clubId, id]);
  const [bevestigen, setBevestigen] = useState(false);
  const q = useQuery({
    queryKey: ["import", clubId, id],
    queryFn: () => api<ImportStatus>(pad(`/spelers/importen/${id}`)),
    refetchInterval: (query) => (query.state.data?.status === "bezig" ? 1000 : false),
    retry: false,
  });
  const status = q.data?.status;
  useEffect(() => {
    if (status === "concept") bijNieuw();
    if (status === "afgerond") bijgewerkt();
  }, [status]);
  const ongedaan = useMutation({
    mutationFn: () => api<ImportOngedaan>(pad(`/spelers/importen/${id}/ongedaan-maken`), { methode: "POST" }),
    onSuccess: (u) => {
      bijgewerkt();
      toast("Import ongedaan gemaakt");
      bijOngedaan(u);
    },
    onError: meld,
  });

  if (q.isError) {
    // Een import uit een vorige sessie die niet meer bestaat: opnieuw beginnen.
    return (
      <div className="lhv-leeg">
        <p className="lhv-leeg__tekst">Deze import is niet meer te vinden.</p>
        <button type="button" className="lhv-knop lhv-knop--primair" onClick={bijNieuw}>
          Nieuwe import
        </button>
      </div>
    );
  }
  const s = q.data;
  if (!s) return <p className="lhv-persoon__meta">Laden …</p>;
  if (s.status === "concept") return null;
  if (s.status === "bezig") {
    const pct = s.aantalRegels ? Math.round((100 * s.verwerkt) / s.aantalRegels) : 0;
    return (
      <div className="lhv-importklaar">
        <div className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
          {s.bestandsnaam}
        </div>
        <h2 className="lhv-paginakop__titel" style={{ fontSize: 40, lineHeight: "40px" }}>
          Spelers importeren …
        </h2>
        <div className="lhv-voortgang" role="progressbar" aria-valuemin={0} aria-valuemax={s.aantalRegels} aria-valuenow={s.verwerkt} aria-label="Voortgang van de import">
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="lhv-persoon__meta" style={{ margin: 0 }}>
          {s.verwerkt} van {s.aantalRegels} regels verwerkt. Je kunt dit scherm sluiten; de import loopt door. Zolang hij loopt, kan niemand van de club een tweede import starten.
        </p>
      </div>
    );
  }
  if (s.status === "mislukt")
    return (
      <div className="lhv-importklaar">
        <MeldingFout titel="De import is mislukt">Er is niets opgeslagen. Probeer het opnieuw; lukt het weer niet, neem dan contact op met langshetveld.nl.</MeldingFout>
        <button type="button" className="lhv-knop lhv-knop--primair" style={{ alignSelf: "flex-start" }} onClick={bijNieuw}>
          Nieuwe import
        </button>
      </div>
    );
  if (s.status === "ongedaan_gemaakt")
    return <Ongedaan uitkomst={null} bijNieuw={bijNieuw} />;

  const totaal = s.nieuw + s.bijgewerkt;
  return (
    <div className="lhv-importklaar">
      <IconCircleCheck {...ICOON} size={24} style={{ color: "var(--succes-tekst)" }} />
      <h2 className="lhv-paginakop__titel" style={{ fontSize: 40, lineHeight: "40px" }}>
        {spelersTekst(totaal)} geïmporteerd
      </h2>
      <div className="lhv-voortgang" aria-hidden="true">
        <span style={{ width: "100%" }} />
      </div>
      <div className="lhv-telling">
        <div>
          <div className="lhv-tegel__label">Nieuw</div>
          <div className="lhv-tegel__getal">{s.nieuw}</div>
        </div>
        <div>
          <div className="lhv-tegel__label">Bijgewerkt</div>
          <div className="lhv-tegel__getal">{s.bijgewerkt}</div>
        </div>
        <div>
          <div className="lhv-tegel__label">Overgeslagen</div>
          <div className="lhv-tegel__getal">{s.fout}</div>
        </div>
      </div>
      <p className="lhv-persoon__meta" style={{ margin: 0 }}>
        {s.afgerondOp ? `Klaar om ${tijd(s.afgerondOp)}. ` : ""}De import staat in het logboek.
        {s.ongewijzigd ? ` ${spelersTekst(s.ongewijzigd)} waren al gelijk.` : ""}
      </p>
      <div style={{ display: "flex", gap: "var(--ruimte-3)", flexWrap: "wrap" }}>
        <Link className="lhv-knop lhv-knop--primair" to={link("/beheer/spelers")}>
          Bekijk geïmporteerde spelers
        </Link>
        {s.ongedaanMakenTot && (
          <button type="button" className="lhv-knop lhv-knop--secundair" disabled={ongedaan.isPending} onClick={() => setBevestigen(true)}>
            <IconArrowBackUp {...ICOON} />
            Ongedaan maken
          </button>
        )}
        <button type="button" className="lhv-knop lhv-knop--tekst" onClick={bijNieuw}>
          Nieuwe import
        </button>
      </div>
      {s.ongedaanMakenTot && (
        <p className="lhv-hint" style={{ margin: 0 }}>
          <IconClock {...ICOON} size={16} />
          <span>Ongedaan maken kan tot {dagEnTijd(s.ongedaanMakenTot)}. Velden die iemand daarna met de hand heeft gewijzigd, blijven staan.</span>
        </p>
      )}
      {bevestigen && (
        <Venster
          kicker={`${s.bestandsnaam} · Importeren`}
          titel="Import ongedaan maken?"
          bijSluiten={() => setBevestigen(false)}
          voet={
            <>
              <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setBevestigen(false)}>
                Annuleren
              </button>
              <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={ongedaan.isPending} onClick={() => ongedaan.mutate()}>
                Ongedaan maken
              </button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            De {s.nieuw} nieuwe spelers worden verwijderd en de {s.bijgewerkt} bijgewerkte spelers krijgen hun oude gegevens terug, behalve velden die daarna met de hand zijn gewijzigd.
          </p>
        </Venster>
      )}
    </div>
  );
}

function Ongedaan({ uitkomst, bijNieuw }: { uitkomst: ImportOngedaan | null; bijNieuw: () => void }) {
  return (
    <div className="lhv-importklaar">
      <IconArrowBackUp {...ICOON} size={24} />
      <h2 className="lhv-paginakop__titel" style={{ fontSize: 40, lineHeight: "40px" }}>
        Import ongedaan gemaakt
      </h2>
      {uitkomst && (
        <div className="lhv-telling">
          <div>
            <div className="lhv-tegel__label">Verwijderd</div>
            <div className="lhv-tegel__getal">{uitkomst.verwijderd}</div>
            <div className="lhv-persoon__meta">Nieuwe spelers uit de import</div>
          </div>
          <div>
            <div className="lhv-tegel__label">Teruggezet</div>
            <div className="lhv-tegel__getal">{uitkomst.teruggezet}</div>
            <div className="lhv-persoon__meta">Bijgewerkte spelers</div>
          </div>
          <div>
            <div className="lhv-tegel__label">Blijven staan</div>
            <div className="lhv-tegel__getal">{uitkomst.blijvenStaan}</div>
            <div className="lhv-persoon__meta">Daarna met de hand gewijzigd</div>
          </div>
        </div>
      )}
      <button type="button" className="lhv-knop lhv-knop--primair" style={{ alignSelf: "flex-start" }} onClick={bijNieuw}>
        Nieuwe import
      </button>
    </div>
  );
}
