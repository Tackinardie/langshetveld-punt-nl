/**
 * Analyse (S28, hoofdmenu 04): filterbalk, tabbladen Bezetting en Doorstroom (fase 1) en vijf
 * tabbladen die zich vanaf fase 2 vullen. Voor de clubbeheerder en de technisch coördinator (binnen
 * de eigen lichtingen); buiten de versie van de club een slotpagina (API-08).
 *
 * Het seizoen in de filterbalk is het seizoen van de hele beheeromgeving (besluit V5); lichting,
 * categorie en team worden per gebruiker onthouden.
 */
import type { DoorstroomKolom } from "@langshetveld/shared";
import {
  IconArrowDown,
  IconArrowUp,
  IconBallFootball,
  IconChevronDown,
  IconDownload,
  IconFileTypeCsv,
  IconFileTypePdf,
  IconInfoCircle,
  IconLock,
  IconMail,
  IconUsersGroup,
} from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { Link, NavLink, useNavigate, useParams, useSearchParams } from "react-router";
import { LaadFout, LegeStaat } from "../../componenten/blok";
import { ICOON, Veld } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Kolomkop } from "../../componenten/kolomuitleg";
import { Paneel } from "../../componenten/paneel";
import { Skelet, SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";
import { useMeldFout, useClubpad } from "../gegevens";
import { SEIZOEN_STATUS_KLASSE, SEIZOEN_STATUS_LABEL, standaardSeizoen, useBeheer, useBeheerLink } from "../omgeving";
import { downloaden } from "../spelers/gegevens";
import { hoofdletter } from "../club/teksten";
import {
  useAnalyseSpelers,
  useBezetting,
  useDoorstroom,
  useFilterkeuzes,
  useFiltersOnthouden,
  type Doorklik,
  type Filterkeuzes,
} from "./gegevens";
import {
  aantalSpelers,
  DOORSTROOMKOLOM_TITEL,
  DOORSTROOMKOLOMMEN,
  geldigeFilters,
  percentageTekst,
  labelstap,
  schaal,
  sorteerTeams,
  spelvormTekst,
  TABBLADEN,
  tabVan,
  TEAMKOLOMMEN,
  tooltipTekst,
  UITLEG,
  seizoenKeuzeTekst,
  voorlopigTekst,
  verschilTekst,
  type Filters,
  type Leeftijdsjaar,
  type Tab,
  type Teamkolom,
  type Teamsortering,
} from "./regels";

export function Analyse() {
  const { mag, seizoen } = useBeheer();
  const { tab: tabsleutel } = useParams();
  const recht = mag("analyse.inzien");
  const tab = tabVan(tabsleutel);
  if (recht === "niet_in_versie") return <NietInVersie />;
  if ((recht !== "ja" && recht !== "bereik") || !tab) return <NietGevonden />;
  if (!seizoen)
    return (
      <>
        <Analysekop meta="Nog geen seizoen" />
        <LegeStaat icoon={<IconUsersGroup {...ICOON} />} titel="Nog geen seizoen">
          Analyse toont de bezetting en doorstroom binnen een seizoen. Zodra er een seizoen is, staan de cijfers hier.
        </LegeStaat>
      </>
    );
  return <AnalyseInhoud key={seizoen.id} seizoenId={seizoen.id} tab={tab} />;
}

function Analysekop({ meta, actie }: { meta?: string; actie?: React.ReactNode }) {
  return (
    <div className="lhv-paginakop lhv-paginakop--compact lhv-analysekop">
      <div>
        <div className="lhv-mono lhv-paginakop__kicker">04 · Analyse</div>
        <h1 className="lhv-paginakop__titel">Analyse</h1>
      </div>
      {meta && <span className="lhv-mono lhv-paginakop__meta">{meta}</span>}
      {actie && <div className="lhv-paginakop__actie">{actie}</div>}
    </div>
  );
}

// --- Filters en tabbladen --------------------------------------------------------------------------

function AnalyseInhoud({ seizoenId, tab }: { seizoenId: string; tab: Tab }) {
  const { seizoen } = useBeheer();
  const basis = useFilterkeuzes(seizoenId, null);
  const [eigen, setEigen] = useState<Filters | null>(null);
  const onthouden = useFiltersOnthouden();

  const b = basis.data;
  const vast = b && !b.heleClub && b.lichtingen.length === 1 ? b.lichtingen[0]! : null;
  const voorkeur: Filters | null = eigen ?? (b ? { lichting: b.onthouden.lichting, categorie: b.onthouden.categorie, team: b.onthouden.team } : null);
  const lichting = vast ? vast.id : voorkeur?.lichting && b?.lichtingen.some((l) => l.id === voorkeur.lichting) ? voorkeur.lichting : null;

  const keuzes = useFilterkeuzes(seizoenId, lichting, b !== undefined && !b.geenBereik);
  const klaar = keuzes.data !== undefined && !keuzes.isPlaceholderData;
  const filters: Filters | null =
    b && keuzes.data && voorkeur
      ? geldigeFilters({ ...voorkeur, lichting }, { lichtingen: b.lichtingen, categorieen: keuzes.data.categorieen, teams: keuzes.data.teams })
      : null;

  if (basis.isError) return (<><Analysekop /><LaadFout opnieuw={() => void basis.refetch()} /></>);
  if (!b) return (<><Analysekop /><SkeletBlok regels={10} /></>);
  if (b.geenBereik)
    return (
      <>
        <Analysekop />
        <LegeStaat icoon={<IconLock {...ICOON} />} titel="Nog geen lichting als bereik">
          Analyse toont de lichtingen waarvoor een technisch coördinator is ingesteld. Er is nog geen lichting gekoppeld; de clubbeheerder stelt dit in bij Staf.
        </LegeStaat>
      </>
    );

  const gekozenLichting = b.lichtingen.find((l) => l.id === lichting) ?? null;
  const meta = gekozenLichting
    ? `Lichting ${gekozenLichting.naam}${gekozenLichting.omschrijving ? ` · ${gekozenLichting.omschrijving}` : ""}`
    : b.heleClub
      ? "Hele club"
      : "Alle eigen lichtingen";

  const wijzig = (f: Filters) => {
    setEigen(f);
    onthouden.mutate({ ...f, seizoen: seizoenId });
  };

  return (
    <>
      <Analysekop meta={meta} actie={<Exporteren tab={tab} seizoenId={seizoenId} filters={klaar ? filters : null} />} />
      <Filterbalk
        b={b}
        keuzes={keuzes.data}
        vast={vast?.naam ?? null}
        filters={filters ?? { lichting, categorie: null, team: null }}
        bijWijzigen={wijzig}
        bijSeizoen={(id) => onthouden.mutate({ ...(filters ?? { lichting, categorie: null, team: null }), seizoen: id })}
      />
      <Tabbladen />
      <div className="lhv-analyse">
        {seizoen?.status === "in_voorbereiding" && !tab.fase2 && (
          <div className="lhv-voorlopig" role="note">
            <span className={`lhv-status${SEIZOEN_STATUS_KLASSE.in_voorbereiding}`}>{SEIZOEN_STATUS_LABEL.in_voorbereiding}</span>
            <p>
              <strong>Voorlopige cijfers.</strong> {voorlopigTekst(tab.sleutel, seizoen.naam)}
            </p>
          </div>
        )}
        {tab.fase2 ? (
          <LegeStaat icoon={<IconBallFootball {...ICOON} />} titel={tab.fase2.titel}>
            {tab.fase2.tekst}
          </LegeStaat>
        ) : keuzes.isError ? (
          <LaadFout opnieuw={() => void keuzes.refetch()} />
        ) : tab.sleutel === "bezetting" ? (
          <Bezetting seizoenId={seizoenId} filters={klaar ? filters : null} gekozenLichting={gekozenLichting?.naam ?? null} />
        ) : (
          <Doorstroom seizoenId={seizoenId} filters={klaar ? filters : null} />
        )}
      </div>
    </>
  );
}

function Filterbalk({
  b,
  keuzes,
  vast,
  filters,
  bijWijzigen,
  bijSeizoen,
}: {
  b: Filterkeuzes;
  keuzes: Filterkeuzes | undefined;
  vast: string | null;
  filters: Filters;
  bijWijzigen: (f: Filters) => void;
  bijSeizoen: (id: string) => void;
}) {
  const { seizoenen, seizoen } = useBeheer();
  const [zoek, setZoek] = useSearchParams();
  const kiesSeizoen = (id: string) => {
    const s = seizoenen.find((x) => x.id === id);
    if (!s) return;
    const z = new URLSearchParams(zoek);
    if (s.id === standaardSeizoen(seizoenen)?.id) z.delete("seizoen");
    else z.set("seizoen", s.naam);
    setZoek(z);
    bijSeizoen(s.id);
  };
  const lijst = [...seizoenen].sort((x, y) => y.startdatum.localeCompare(x.startdatum));
  const teams = (keuzes?.teams ?? []).filter((t) => !filters.categorie || t.categorie === filters.categorie);
  return (
    <div className="lhv-filterbalk lhv-analysefilters">
      {vast ? (
        <Veld label="Lichting">
          {(id) => (
            <span className="lhv-veld__invoer lhv-vastveld" id={id} aria-readonly="true">
              {vast}
              <IconLock {...ICOON} size={16} aria-label="Alleen deze lichting is beschikbaar" />
            </span>
          )}
        </Veld>
      ) : (
        <Keuze
          label="Lichting"
          waarde={filters.lichting ?? ""}
          opties={[{ waarde: "", label: b.heleClub ? "Hele club" : "Alle eigen lichtingen" }, ...b.lichtingen.map((l) => ({ waarde: l.id, label: l.naam }))]}
          bijWijzigen={(w) => bijWijzigen({ lichting: w || null, categorie: null, team: null })}
        />
      )}
      <Keuze label="Seizoen" waarde={seizoen?.id ?? ""} opties={lijst.map((s) => ({ waarde: s.id, label: seizoenKeuzeTekst(s) }))} bijWijzigen={kiesSeizoen} />
      <Keuze
        label="Categorie"
        waarde={filters.categorie ?? ""}
        opties={[{ waarde: "", label: "Alle" }, ...(keuzes?.categorieen ?? []).map((c) => ({ waarde: c.id, label: c.naam }))]}
        bijWijzigen={(w) => bijWijzigen({ ...filters, categorie: w || null, team: null })}
      />
      <Keuze
        label="Team"
        waarde={filters.team ?? ""}
        opties={[{ waarde: "", label: "Alle" }, ...teams.map((t) => ({ waarde: t.id, label: t.naam }))]}
        bijWijzigen={(w) => bijWijzigen({ ...filters, team: w || null })}
      />
      <span className="lhv-mono lhv-analysefilters__onthouden">Filters worden onthouden</span>
    </div>
  );
}

function Keuze({ label, waarde, opties, bijWijzigen }: { label: string; waarde: string; opties: { waarde: string; label: string }[]; bijWijzigen: (w: string) => void }) {
  return (
    <Veld label={label}>
      {(id) => (
        <span className="lhv-veld__invoer">
          <select id={id} value={waarde} onChange={(e) => bijWijzigen(e.target.value)}>
            {opties.map((o) => (
              <option key={o.waarde} value={o.waarde}>
                {o.label}
              </option>
            ))}
          </select>
        </span>
      )}
    </Veld>
  );
}

function Tabbladen() {
  const link = useBeheerLink();
  return (
    <nav className="lhv-tabbladen" aria-label="Analyse">
      {TABBLADEN.map((t) => (
        <NavLink key={t.sleutel} end to={link(t.sleutel === "bezetting" ? "/beheer/analyse" : `/beheer/analyse/${t.sleutel}`)} className="lhv-tabblad">
          <span className={t.fase2 ? "lhv-fasetab" : undefined}>
            {t.label}
            {t.fase2 && <sup className="lhv-fasetab__label" aria-label="(fase 2)">F2</sup>}
          </span>
        </NavLink>
      ))}
    </nav>
  );
}

function Exporteren({ tab, seizoenId, filters }: { tab: Tab; seizoenId: string; filters: Filters | null }) {
  const { pad } = useClubpad();
  const toast = useToast();
  const meld = useMeldFout();
  const knop = (
    <>
      <IconDownload {...ICOON} />
      Exporteren
      <IconChevronDown {...ICOON} />
    </>
  );
  if (tab.fase2 || !filters)
    return (
      <button type="button" className="lhv-knop lhv-knop--secundair" disabled title={tab.fase2 ? "Dit tabblad vult zich vanaf fase 2" : undefined}>
        {knop}
      </button>
    );
  const exporteer = async (formaat: "pdf" | "csv") => {
    const body = {
      tabblad: tab.sleutel,
      formaat,
      seizoen: seizoenId,
      ...(filters.lichting ? { lichting: filters.lichting } : {}),
      ...(filters.categorie ? { categorie: filters.categorie } : {}),
      ...(filters.team && tab.sleutel === "bezetting" ? { team: filters.team } : {}),
    };
    try {
      await downloaden(pad("/analyse/export"), `analyse-${tab.sleutel}.${formaat}`, body);
      toast(`${hoofdletter(tab.label)} geëxporteerd als ${formaat === "pdf" ? "PDF-rapport" : "CSV"}`);
    } catch (e) {
      meld(e);
    }
  };
  return (
    <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--secundair" knopLabel={`${tab.label} exporteren`} knop={knop}>
      {(sluit) => (
        <>
          <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), void exporteer("pdf"))}>
            <IconFileTypePdf {...ICOON} />
            PDF-rapport
          </button>
          <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), void exporteer("csv"))}>
            <IconFileTypeCsv {...ICOON} />
            CSV
          </button>
        </>
      )}
    </Keuzemenu>
  );
}

// --- Bezetting -------------------------------------------------------------------------------------

function Bezetting({ seizoenId, filters, gekozenLichting }: { seizoenId: string; filters: Filters | null; gekozenLichting: string | null }) {
  const q = useBezetting(seizoenId, filters ?? { lichting: null, categorie: null, team: null }, filters !== null);
  const link = useBeheerLink();
  const navigate = useNavigate();
  const [sortering, setSortering] = useState<Teamsortering>({ kolom: "naam", oplopend: true });
  const [klik, setKlik] = useState<Doorklik | null>(null);
  const teams = useMemo(() => sorteerTeams(q.data?.teams ?? [], sortering), [q.data, sortering]);

  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data || !filters) return <Laden />;
  const d = q.data;
  const k = d.kerncijfers;
  const sorteer = (kolom: Teamkolom) => setSortering((s) => ({ kolom, oplopend: s.kolom === kolom ? !s.oplopend : kolom === "naam" }));
  const bereik = d.team ? `In ${d.team.naam}` : d.categorie ? `In ${d.categorie.naam}` : gekozenLichting ? `In lichting ${gekozenLichting}` : "In het seizoen";

  return (
    <div className="lhv-analyse__stapel" aria-busy={q.isPlaceholderData || undefined}>
      <div className="lhv-tegels">
        <div className="lhv-tegel">
          <span className="lhv-mono lhv-tegel__label">Teams</span>
          <span className="lhv-tegel__getal">{k.teams}</span>
          <span className="lhv-tegel__sub">{bereik}</span>
        </div>
        <div className="lhv-tegel">
          <span className="lhv-mono lhv-tegel__label">Spelers</span>
          <span className="lhv-tegel__getal">{k.spelers}</span>
          <span className="lhv-tegel__sub">{k.spelersVast} vast in een team</span>
        </div>
        <Link className="lhv-tegel" to={link("/beheer/spelers/zonder-team")}>
          <span className="lhv-mono lhv-tegel__label">Spelers zonder team</span>
          <span className="lhv-tegel__getal">{k.spelersZonderTeam}</span>
          {k.spelersZonderTeam > 0 ? (
            <span className="lhv-tegel__sub lhv-tegel__sub--aandacht">
              <span className="lhv-stip" style={{ width: 8, height: 8, boxShadow: "none" }} />
              Indelen via Spelers
            </span>
          ) : (
            <span className="lhv-tegel__sub">Iedereen is ingedeeld</span>
          )}
        </Link>
        <div className="lhv-tegel">
          <span className="lhv-mono lhv-tegel__label">Teams zonder coach</span>
          <span className="lhv-tegel__getal">{k.teamsZonderCoach}</span>
          {k.teamsZonderCoach > 0 ? (
            <span className="lhv-tegel__sub lhv-tegel__sub--aandacht">
              <span className="lhv-stip" style={{ width: 8, height: 8, boxShadow: "none" }} />
              {k.teamsZonderCoachNamen.join(", ")}
            </span>
          ) : (
            <span className="lhv-tegel__sub">Elk team heeft een coach</span>
          )}
        </div>
      </div>

      {teams.length === 0 ? (
        <p className="lhv-leeg__tekst">Geen teams binnen deze filters.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="lhv-tabel lhv-bezettingstabel">
            <thead>
              <tr>
                {TEAMKOLOMMEN.map((c) => {
                  const aan = sortering.kolom === c.kolom;
                  return (
                    <Kolomkop
                      key={c.kolom}
                      uitleg={c.uitleg}
                      sortering={aan ? (sortering.oplopend ? "ascending" : "descending") : undefined}
                      bijSorteren={() => sorteer(c.kolom)}
                    >
                      {c.label}
                      {aan && (sortering.oplopend ? <IconArrowUp {...ICOON} size={14} /> : <IconArrowDown {...ICOON} size={14} />)}
                    </Kolomkop>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => (
                <tr key={t.id} className="lhv-klikrij" onClick={() => navigate(link(`/beheer/teams/${t.id}`))}>
                  <td>
                    <Link className="lhv-teamnaam" to={link(`/beheer/teams/${t.id}`)} onClick={(e) => e.stopPropagation()}>
                      {t.naam}
                    </Link>
                  </td>
                  <td>{spelvormTekst(t.spelvorm)}</td>
                  <td className="lhv-tabel__nummer">{t.vast}</td>
                  <td className="lhv-tabel__nummer">{t.invallers}</td>
                  <td className="lhv-tabel__nummer">{t.spelvorm}</td>
                  <td>
                    <span className={`lhv-verschil${t.verschil < 0 ? " lhv-verschil--tekort" : ""}`}>{verschilTekst(t.verschil)}</span>
                  </td>
                  <td>{t.coach ? "Ja" : <span className="lhv-signaaltekst">Nee</span>}</td>
                  <td className="lhv-tabel__nummer">{t.overigeStaf}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Leeftijdsopbouw jaren={d.leeftijdsopbouw} bijKlik={(geboortejaar) => setKlik({ geboortejaar })} />
      {klik && (
        <Spelerspaneel
          seizoenId={seizoenId}
          filters={filters}
          klik={klik}
          kicker="Leeftijdsopbouw"
          titel={`Geboortejaar ${klik.geboortejaar}`}
          sub={d.leeftijdsopbouw.find((j) => j.geboortejaar === klik.geboortejaar)?.leeftijdscategorie}
          bijSluiten={() => setKlik(null)}
        />
      )}
    </div>
  );
}

function Laden() {
  return (
    <div className="lhv-analyse__stapel" aria-busy="true">
      <div className="lhv-tegels">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="lhv-tegel">
            <Skelet breedte={90} hoogte={12} />
            <Skelet breedte={60} hoogte={48} />
            <Skelet breedte={140} hoogte={14} />
          </div>
        ))}
      </div>
      <SkeletBlok regels={8} />
    </div>
  );
}

const GRAFIEK = { breedte: 960, hoogte: 240, links: 34, rechts: 4, boven: 18, onder: 210 };

function Leeftijdsopbouw({ jaren, bijKlik }: { jaren: Leeftijdsjaar[]; bijKlik: (geboortejaar: number) => void }) {
  const [alsTabel, setAlsTabel] = useState(false);
  const [boven, setBoven] = useState<number | null>(null);
  const max = Math.max(0, ...jaren.map((j) => j.totaal));
  const { top, stap } = schaal(max);
  const g = GRAFIEK;
  const hoogte = g.onder - g.boven;
  const y = (n: number) => g.onder - (n / top) * hoogte;
  const vak = (g.breedte - g.links - g.rechts) / Math.max(1, jaren.length);
  const balk = Math.min(72, vak * 0.62);
  const lijnen = Array.from({ length: Math.round(top / stap) + 1 }, (_, i) => i * stap);
  const tip = boven !== null ? jaren[boven] : undefined;
  // Bij veel geboortejaren (hele club): niet elk jaartal en geen getal boven smalle staven.
  const labelStap = labelstap(jaren.length);
  const getallen = vak >= 24;

  return (
    <section className="lhv-grafiek lhv-leeftijdsopbouw" aria-labelledby="leeftijdsopbouw-kop">
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" id="leeftijdsopbouw-kop" style={{ fontSize: 20 }}>
          Leeftijdsopbouw
        </h2>
        {jaren.length > 0 && (
          <button type="button" className="lhv-knop--kaal lhv-mono lhv-tekstlink" onClick={() => setAlsTabel(!alsTabel)}>
            {alsTabel ? "Als grafiek" : "Als tabel"}
          </button>
        )}
      </div>
      {jaren.length === 0 ? (
        <p className="lhv-leeg__tekst" style={{ marginTop: "var(--ruimte-4)" }}>
          Geen spelers binnen deze filters.
        </p>
      ) : alsTabel ? (
        <table className="lhv-tabel lhv-tabel--compact" style={{ marginTop: "var(--ruimte-3)" }}>
          <thead>
            <tr>
              <Kolomkop uitleg={UITLEG.geboortejaar}>Geboortejaar</Kolomkop>
              <Kolomkop uitleg={UITLEG.leeftijdscategorie}>Categorie</Kolomkop>
              <th>Jongens</th>
              <th>Meisjes</th>
              <Kolomkop uitleg={UITLEG.onbekend}>Onbekend</Kolomkop>
              <Kolomkop uitleg={UITLEG.totaal}>Totaal</Kolomkop>
            </tr>
          </thead>
          <tbody>
            {jaren.map((j) => (
              <tr key={j.geboortejaar}>
                <td>{j.geboortejaar}</td>
                <td>{j.leeftijdscategorie}</td>
                <td className="lhv-tabel__nummer">{j.jongens}</td>
                <td className="lhv-tabel__nummer">{j.meisjes}</td>
                <td className="lhv-tabel__nummer">{j.onbekend}</td>
                <td className="lhv-tabel__nummer">
                  <Getal n={j.totaal} bijKlik={() => bijKlik(j.geboortejaar)} label={`Spelers van ${j.geboortejaar}`} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <div className="lhv-grafiek__legenda" style={{ margin: "var(--ruimte-3) 0 var(--ruimte-2)" }}>
            <span>
              <i style={{ background: "var(--serie-1)" }} />
              Jongens
            </span>
            <span>
              <i style={{ background: "var(--serie-2)" }} />
              Meisjes
            </span>
            <span>
              <i style={{ background: "repeating-linear-gradient(45deg,var(--serie-3) 0 3px,#c9ccd3 3px 5px)" }} />
              Onbekend
            </span>
          </div>
          <div className="lhv-grafiek__vlak" onMouseLeave={() => setBoven(null)}>
            <svg viewBox={`0 0 ${g.breedte} ${g.hoogte}`} width="100%" style={{ display: "block" }} role="group" aria-label="Spelers per geboortejaar">
              <defs>
                <pattern id="arcering" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="6" height="6" fill="var(--serie-3)" />
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#fff" strokeWidth="2" strokeOpacity=".55" />
                </pattern>
              </defs>
              {lijnen.map((n) => (
                <g key={n} aria-hidden="true">
                  <line x1={g.links} x2={g.breedte - g.rechts} y1={y(n)} y2={y(n)} stroke="var(--lijn)" strokeWidth="1" />
                  <text x={g.links - 6} y={y(n) + 4} textAnchor="end">
                    {n}
                  </text>
                </g>
              ))}
              {jaren.map((j, i) => {
                const midden = g.links + vak * i + vak / 2;
                const x = midden - balk / 2;
                const delen = [
                  { n: j.jongens, kleur: "var(--serie-1)" },
                  { n: j.meisjes, kleur: "var(--serie-2)" },
                  { n: j.onbekend, kleur: "url(#arcering)" },
                ].filter((s) => s.n > 0);
                let basis = g.onder;
                const t = tooltipTekst(j);
                return (
                  <g
                    key={j.geboortejaar}
                    className="lhv-staaf"
                    role="button"
                    tabIndex={0}
                    aria-label={`${t.kop}. ${t.verdeling}. Toon de spelers.`}
                    onMouseEnter={() => setBoven(i)}
                    onFocus={() => setBoven(i)}
                    onBlur={() => setBoven(null)}
                    onClick={() => bijKlik(j.geboortejaar)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        bijKlik(j.geboortejaar);
                      }
                    }}
                  >
                    <rect x={midden - vak / 2} y={g.boven - 14} width={vak} height={g.onder - g.boven + 14} fill="transparent" />
                    {delen.map((s, si) => {
                      const h = (s.n / top) * hoogte;
                      const top_ = basis - h;
                      const r = (
                        <rect key={si} x={x} y={top_ + (si > 0 ? 2 : 0)} width={balk} height={Math.max(0, h - (si > 0 ? 2 : 0))} fill={s.kleur} />
                      );
                      basis = top_;
                      return r;
                    })}
                    {getallen && (
                      <text className="lhv-grafiek__waarde" x={midden} y={y(j.totaal) - 6} textAnchor="middle">
                        {j.totaal}
                      </text>
                    )}
                    {i % labelStap === 0 && (
                      <text x={midden} y={g.hoogte - 10} textAnchor="middle">
                        {j.geboortejaar}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            {tip && boven !== null && (
              <div
                className="lhv-tooltip"
                role="tooltip"
                style={{
                  left: `${((g.links + vak * boven + vak / 2) / g.breedte) * 100}%`,
                  top: `${(y(tip.totaal) / g.hoogte) * 100}%`,
                }}
              >
                <strong>{tooltipTekst(tip).kop}</strong>
                <br />
                {tooltipTekst(tip).verdeling}
                <br />
                <span style={{ opacity: 0.75 }}>Tik om de spelers te zien</span>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function Getal({ n, bijKlik, label }: { n: number; bijKlik: () => void; label: string }) {
  if (n === 0) return <span className="lhv-tabel__nummer">0</span>;
  return (
    <button type="button" className="lhv-knop--kaal lhv-getallink" onClick={bijKlik} aria-label={`${label}: ${n}`}>
      {n}
    </button>
  );
}

// --- Doorstroom ------------------------------------------------------------------------------------

function Doorstroom({ seizoenId, filters }: { seizoenId: string; filters: Filters | null }) {
  const q = useDoorstroom(seizoenId, filters ?? { lichting: null, categorie: null, team: null }, filters !== null);
  const [klik, setKlik] = useState<Doorklik | null>(null);
  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data || !filters) return <Laden />;
  const d = q.data;
  if (!d.vorigSeizoen)
    return (
      <LegeStaat icoon={<IconUsersGroup {...ICOON} />} titel="Doorstroom is beschikbaar vanaf het tweede seizoen">
        Doorstroom vergelijkt dit seizoen met het vorige: wie is gebleven, nieuw gekomen, vertrokken of naar een andere lichting gegaan. Er is nog geen seizoen vóór {d.seizoen.naam}.
      </LegeStaat>
    );
  const t = d.totaal;
  const toon = (geboortejaar: number, doorstroom: DoorstroomKolom) => setKlik({ geboortejaar, doorstroom });
  const klikRij = klik ? d.rijen.find((r) => r.geboortejaar === klik.geboortejaar) : undefined;

  return (
    <div className="lhv-analyse__stapel" aria-busy={q.isPlaceholderData || undefined}>
      {d.team && (
        <p className="lhv-hint" style={{ margin: 0 }}>
          <IconInfoCircle {...ICOON} />
          <span>Doorstroom telt per geboortejaar binnen de lichting of categorie; het teamfilter ({d.team.naam}) geldt hier niet.</span>
        </p>
      )}
      <div className="lhv-stroom" aria-label="Van vorig seizoen naar dit seizoen">
        <div>
          <span>{d.vorigSeizoen.naam}</span>
          <strong>{t.vorigSeizoen}</strong>
        </div>
        <div className="lhv-stroom__teken" aria-label="min">−</div>
        <div>
          <span>Vertrokken</span>
          <strong>{t.vertrokken}</strong>
        </div>
        <div className="lhv-stroom__teken" aria-label="min">−</div>
        <div>
          <span>Naar andere lichting</span>
          <strong>{t.naarAndereLichting}</strong>
        </div>
        <div className="lhv-stroom__teken" aria-label="plus">+</div>
        <div>
          <span>Nieuw</span>
          <strong>{t.nieuw}</strong>
        </div>
        <div className="lhv-stroom__teken" aria-label="is">=</div>
        <div className="lhv-stroom__uitkomst">
          <span>{d.seizoen.naam}</span>
          <strong>{t.ditSeizoen}</strong>
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <table className="lhv-tabel lhv-doorstroomtabel">
          <thead>
            <tr>
              <Kolomkop uitleg={UITLEG.geboortejaar}>Geboortejaar</Kolomkop>
              <Kolomkop uitleg={UITLEG.leeftijdscategorie}>Nu</Kolomkop>
              {DOORSTROOMKOLOMMEN.map((k) => (
                <Kolomkop key={k.kolom} uitleg={k.uitleg}>
                  {k.label}
                </Kolomkop>
              ))}
              <Kolomkop uitleg={UITLEG.percentageBehouden}>% behouden</Kolomkop>
            </tr>
          </thead>
          <tbody>
            {d.rijen.map((r) => (
              <tr key={r.geboortejaar}>
                <td className="lhv-teamnaam">{r.geboortejaar}</td>
                <td>{r.leeftijdscategorie}</td>
                {DOORSTROOMKOLOMMEN.map((k) => (
                  <td key={k.kolom} className="lhv-tabel__nummer">
                    <Getal n={r[k.veld]} bijKlik={() => toon(r.geboortejaar, k.kolom)} label={`${k.label}, ${r.geboortejaar}`} />
                  </td>
                ))}
                <td className="lhv-tabel__nummer">{percentageTekst(r.percentageBehouden)}</td>
              </tr>
            ))}
            <tr className="lhv-totaal">
              <td>Totaal</td>
              <td />
              {DOORSTROOMKOLOMMEN.map((k) => (
                <td key={k.kolom} className="lhv-tabel__nummer">
                  {t[k.veld]}
                </td>
              ))}
              <td className="lhv-tabel__nummer">{percentageTekst(t.percentageBehouden)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="lhv-hint" style={{ margin: 0 }}>
        <IconInfoCircle {...ICOON} />
        <span>
          % behouden = behouden ÷ (vorig seizoen − naar andere lichting). Spelers die naar een andere lichting gaan, tellen dus niet als verlies.
          {t.vanAndereLichting > 0 && ` Van de ${t.nieuw} nieuwe spelers ${t.vanAndereLichting === 1 ? "komt er 1" : `komen er ${t.vanAndereLichting}`} uit een andere lichting.`}{" "}
          Tik op een getal voor de spelers.
        </span>
      </p>
      {klik?.doorstroom && (
        <Spelerspaneel
          seizoenId={seizoenId}
          filters={filters}
          klik={klik}
          kicker={`Doorstroom · ${DOORSTROOMKOLOM_TITEL[klik.doorstroom]}`}
          titel={`Geboortejaar ${klik.geboortejaar}`}
          sub={klikRij?.leeftijdscategorie}
          bijSluiten={() => setKlik(null)}
        />
      )}
    </div>
  );
}

// --- Doorklikken naar spelers ----------------------------------------------------------------------

function Spelerspaneel({
  seizoenId,
  filters,
  klik,
  kicker,
  titel,
  sub,
  bijSluiten,
}: {
  seizoenId: string;
  filters: Filters;
  klik: Doorklik;
  kicker: string;
  titel: string;
  sub?: string;
  bijSluiten: () => void;
}) {
  const q = useAnalyseSpelers(seizoenId, filters, klik);
  const link = useBeheerLink();
  const items = q.data?.items;
  return (
    <Paneel kicker={sub ? `${kicker} · ${sub}` : kicker} titel={titel} bijSluiten={bijSluiten}>
      {q.isError ? (
        <LaadFout opnieuw={() => void q.refetch()} />
      ) : !items ? (
        <SkeletBlok regels={6} />
      ) : items.length === 0 ? (
        <p className="lhv-leeg__tekst">Geen spelers.</p>
      ) : (
        <>
          <p className="lhv-mono" style={{ margin: 0, color: "var(--inkt-zacht)" }}>
            {aantalSpelers(items.length)}
          </p>
          <ul className="lhv-spelerlijst">
            {items.map((s) => (
              <li key={s.id}>
                {s.status === "geanonimiseerd" ? (
                  <span className="lhv-spelerlijst__naam">{s.naam}</span>
                ) : (
                  <Link className="lhv-spelerlijst__naam" to={link(`/beheer/spelers/${s.id}`)}>
                    {s.naam}
                  </Link>
                )}
                <span className="lhv-spelerlijst__info">
                  {s.team ?? "Zonder team"}
                  {s.status !== "actief" && ` · ${hoofdletter(s.status)}`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Paneel>
  );
}

// --- Niet in deze versie ---------------------------------------------------------------------------

function NietInVersie() {
  return (
    <>
      <Analysekop />
      <section className="lhv-slotblok">
        <span className="lhv-slotblok__icoon">
          <IconLock {...ICOON} size={28} />
        </span>
        <div>
          <div className="lhv-mono lhv-slotblok__kicker">Niet in deze versie · zit in Topklasse</div>
          <h2 className="lhv-slotblok__titel">Analyse zit in Topklasse</h2>
          <p className="lhv-slotblok__tekst">
            Bezetting per team, doorstroom tussen seizoenen en ranglijsten per lichting horen bij Topklasse, net als de rol technisch coördinator. De huidige
            versie van de club staat bij Club, Gegevens.
          </p>
          <p className="lhv-slotblok__tekst lhv-slotblok__contact">
            <IconMail {...ICOON} />
            Vragen over de versie? Neem contact op met langshetveld.nl.
          </p>
        </div>
      </section>
    </>
  );
}
