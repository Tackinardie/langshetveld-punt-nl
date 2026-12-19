/**
 * S14 Spelersoverzicht: tabbladen Alle spelers, Zonder team, Vertrokken en Importeren; zoeken vanaf 2
 * tekens, filterknoppen, sorteren op elke kolom, selecteren met een actiebalk. In landschap opent een
 * speler rechts naast een smalle lijst (SpelerPagina), in portret als volledig scherm.
 */
import { SPELERSIGNAAL, type Spelersignaal } from "@langshetveld/shared";
import {
  IconArrowDown,
  IconArrowUp,
  IconCheck,
  IconChevronDown,
  IconColumns3,
  IconDownload,
  IconFileImport,
  IconLogout,
  IconPlus,
  IconSearch,
  IconShirtSport,
  IconTable,
  IconUserPlus,
  IconUsers,
  IconUserCheck,
  IconX,
} from "@tabler/icons-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, NavLink, Navigate, useNavigate, useSearchParams } from "react-router";
import { LaadFout, LegeStaat } from "../../componenten/blok";
import { ICOON } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink, type Recht } from "../omgeving";
import { Filtermenu } from "../teams/Teams";
import { datumTekst } from "../club/teksten";
import { BeschikbaarheidPaneel, TeamKoppelen, Vertrekken } from "./acties";
import { downloaden, useSpelers } from "./gegevens";
import {
  BESCHIKBAARHEID,
  beschikbaarheidVan,
  filteropties,
  filterSpelers,
  GEEN_FILTERS,
  GESLACHT_LABEL,
  heeftFilters,
  hoofdteam,
  lijstnaam,
  POSITIE_KORT,
  POSITIE_LABEL,
  SIGNAAL_LABEL,
  sorteerSpelers,
  spelersTekst,
  type Filters,
  type Sorteerkolom,
  type Sortering,
  type SpelerRij,
  type Tabblad,
} from "./regels";

const mogelijk = (r: Recht) => r === "ja" || r === "bereik";

/** Wat de gebruiker hier mag; in een afgesloten seizoen alleen inzien en exporteren. */
export function useSpelerrechten() {
  const { mag, alleenLezen } = useBeheer();
  const kan = (a: Parameters<typeof mag>[0]) => mogelijk(mag(a)) && !alleenLezen;
  return {
    aanmaken: kan("speler.aanmaken"),
    wijzigen: kan("speler.wijzigen"),
    koppelen: kan("speler.koppelen"),
    beschikbaarheid: kan("speler.beschikbaarheid"),
    vertrekken: kan("speler.vertrekken"),
    importeren: kan("speler.importeren"),
    exporteren: mogelijk(mag("speler.exporteren")),
  };
}

/** Paginakop met "Speler toevoegen ▾": Eén speler, Meerdere spelers, Importeren. */
export function Spelerskop({ compact, kinderen }: { compact?: boolean; kinderen?: ReactNode }) {
  const recht = useSpelerrechten();
  const link = useBeheerLink();
  const actief = useSpelers("actief");
  const aantal = actief.data?.tellers.actief;
  return (
    <div className="lhv-paginakop lhv-paginakop--compact">
      <div>
        <div className="lhv-mono lhv-paginakop__kicker">02 · Spelers</div>
        <h1 className="lhv-paginakop__titel">Spelers{aantal !== undefined && ` (${aantal})`}</h1>
      </div>
      {kinderen}
      {recht.aanmaken && !compact && (
        <div className="lhv-paginakop__actie">
          <Keuzemenu
            rechts
            knopKlasse="lhv-knop lhv-knop--primair"
            knop={
              <>
                <IconPlus {...ICOON} />
                Speler toevoegen
                <span className="lhv-knop__splits">
                  <IconChevronDown {...ICOON} />
                </span>
              </>
            }
          >
            {(sluit) => (
              <>
                <Link role="menuitem" className="lhv-menu__item" to={link("/beheer/spelers/nieuw")} onClick={sluit}>
                  <IconUserPlus {...ICOON} />
                  Eén speler
                </Link>
                <Link role="menuitem" className="lhv-menu__item" to={link("/beheer/spelers/meerdere")} onClick={sluit}>
                  <IconTable {...ICOON} />
                  Meerdere spelers
                </Link>
                {recht.importeren && (
                  <Link role="menuitem" className="lhv-menu__item" to={link("/beheer/spelers/importeren")} onClick={sluit}>
                    <IconFileImport {...ICOON} />
                    Importeren
                  </Link>
                )}
              </>
            )}
          </Keuzemenu>
        </div>
      )}
    </div>
  );
}

/** Tabbladen; op een spelerdetail is het tabblad van de lijst links gemarkeerd. */
export function Spelertabs({ actief }: { actief?: Tabblad } = {}) {
  const link = useBeheerLink();
  const recht = useSpelerrechten();
  const q = useSpelers("actief");
  const t = q.data?.tellers;
  const tab = (pad: string, tabblad: Tabblad | "importeren", label: string) =>
    actief ? (
      <Link to={link(pad)} className="lhv-tabblad" aria-current={tabblad === actief ? "page" : undefined}>
        {label}
      </Link>
    ) : (
      <NavLink end to={link(pad)} className="lhv-tabblad">
        {label}
      </NavLink>
    );
  return (
    <nav className="lhv-tabbladen" aria-label="Spelers">
      {tab("/beheer/spelers", "actief", `Alle spelers${t ? ` · ${t.actief}` : ""}`)}
      {tab("/beheer/spelers/zonder-team", "zonder_team", `Zonder team${t ? ` · ${t.zonderTeam}` : ""}`)}
      {tab("/beheer/spelers/vertrokken", "vertrokken", `Vertrokken${t ? ` · ${t.vertrokken}` : ""}`)}
      {recht.importeren && tab("/beheer/spelers/importeren", "importeren", "Importeren")}
    </nav>
  );
}

/** Het pad naar een speler, met het tabblad waar de gebruiker vandaan komt. */
export function spelerpad(id: string, tabblad: Tabblad) {
  return `/beheer/spelers/${id}${tabblad === "actief" ? "" : `?lijst=${tabblad}`}`;
}

export function Spelers({ tabblad }: { tabblad: Tabblad }) {
  const [zoek] = useSearchParams();
  const link = useBeheerLink();
  // Links uit Overzicht en Team: ?filter=zonder_team (tabblad) of een signaal.
  const filter = zoek.get("filter");
  if (filter === "zonder_team" && tabblad === "actief") return <Navigate to={link("/beheer/spelers/zonder-team")} replace />;
  const signaal = (SPELERSIGNAAL as readonly string[]).includes(filter ?? "") ? (filter as Spelersignaal) : null;
  return (
    <>
      <Spelerskop />
      <Spelertabs />
      <Spelerlijst key={tabblad} tabblad={tabblad} beginSignaal={signaal} />
    </>
  );
}

const KOLOMKOP: { kolom: Sorteerkolom; label: string; extra?: "knvb" | "rugnummer"; breed?: boolean }[] = [
  { kolom: "naam", label: "Naam" },
  { kolom: "jaar", label: "Jaar" },
  { kolom: "categorie", label: "Cat." },
  { kolom: "team", label: "Team" },
  { kolom: "rugnummer", label: "Rugnr.", extra: "rugnummer" },
  { kolom: "positie", label: "Positie", breed: true },
  { kolom: "knvb", label: "KNVB-nr.", extra: "knvb" },
  { kolom: "beschikbaarheid", label: "Beschikbaarheid" },
];

const GESLACHT_OPTIES: { waarde: NonNullable<Filters["geslacht"]>; label: string }[] = [
  ...(Object.keys(GESLACHT_LABEL) as (keyof typeof GESLACHT_LABEL)[]).map((w) => ({ waarde: w, label: GESLACHT_LABEL[w] })),
  { waarde: "onbekend", label: "Niet ingevuld" },
];

type Actie = "koppelen" | "beschikbaarheid" | "vertrekken" | null;

function Spelerlijst({ tabblad, beginSignaal }: { tabblad: Tabblad; beginSignaal: Spelersignaal | null }) {
  const q = useSpelers(tabblad);
  const recht = useSpelerrechten();
  const link = useBeheerLink();
  const navigate = useNavigate();
  const toast = useToast();
  const { pad, clubId, seizoenId } = useClubpad();
  const meld = useMeldFout(["spelers", clubId]);
  const [zoekParams, setZoekParams] = useSearchParams();
  const [f, setF] = useState<Filters>({ ...GEEN_FILTERS, signaal: beginSignaal });
  const [sortering, setSortering] = useState<Sortering>({ kolom: "naam", oplopend: true });
  const [extra, setExtra] = useState<{ knvb: boolean; rugnummer: boolean }>({ knvb: false, rugnummer: false });
  const [gekozen, setGekozen] = useState<Set<string>>(new Set());
  const [actie, setActie] = useState<Actie>(null);

  const zet = (w: Partial<Filters>) => {
    setF((oud) => ({ ...oud, ...w }));
    if (zoekParams.has("filter")) {
      zoekParams.delete("filter");
      setZoekParams(zoekParams, { replace: true });
    }
  };

  const items = useMemo(() => q.data?.items ?? [], [q.data]);
  const zichtbaar = useMemo(() => sorteerSpelers(filterSpelers(items, f), sortering), [items, f, sortering]);
  const opties = useMemo(() => filteropties(items), [items]);
  // Een selectie bevat alleen spelers die (nog) in de lijst staan.
  useEffect(() => {
    setGekozen((g) => new Set([...g].filter((id) => items.some((s) => s.id === id))));
  }, [items]);

  const keuze = items.filter((s) => gekozen.has(s.id));
  const allesGekozen = zichtbaar.length > 0 && zichtbaar.every((s) => gekozen.has(s.id));
  const vertrokken = tabblad === "vertrokken";
  const exporteren = async () => {
    try {
      await downloaden(pad("/spelers/export"), "spelers.csv", {
        spelerIds: keuze.map((s) => s.id),
        ...(seizoenId ? { seizoen: seizoenId } : {}),
      });
      toast(`${spelersTekst(keuze.length)} geëxporteerd`);
    } catch (e) {
      meld(e);
    }
  };

  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;

  if (items.length === 0) {
    if (tabblad === "actief")
      return (
        <LegeStaat
          icoon={<IconUsers {...ICOON} />}
          titel="Nog geen spelers"
          acties={
            recht.aanmaken && (
              <>
                <Link className="lhv-knop lhv-knop--primair" to={link("/beheer/spelers/nieuw")}>
                  <IconPlus {...ICOON} />
                  Speler toevoegen
                </Link>
                {recht.importeren && (
                  <Link className="lhv-knop lhv-knop--secundair" to={link("/beheer/spelers/importeren")}>
                    <IconFileImport {...ICOON} />
                    Spelers importeren
                  </Link>
                )}
              </>
            )
          }
        >
          Voeg spelers één voor één toe, als reeks na een aanmelddag, of importeer ze uit de ledenadministratie (CSV of Excel).
        </LegeStaat>
      );
    if (tabblad === "zonder_team")
      return (
        <LegeStaat icoon={<IconUserCheck {...ICOON} />} titel="Iedereen heeft een team">
          Elke actieve speler staat in de vaste selectie van een team in {q.data.seizoen.naam}.
        </LegeStaat>
      );
    return (
      <LegeStaat icoon={<IconLogout {...ICOON} />} titel="Geen vertrokken spelers">
        Een speler die de club verlaat, zet je op vertrokken. De gegevens blijven tot het einde van de bewaartermijn bewaard.
      </LegeStaat>
    );
  }

  const sorteer = (kolom: Sorteerkolom) => setSortering((s) => ({ kolom, oplopend: s.kolom === kolom ? !s.oplopend : true }));
  const koppen = KOLOMKOP.filter((k) => (!k.extra || extra[k.extra]) && !(vertrokken && (k.kolom === "beschikbaarheid" || k.kolom === "rugnummer")));
  const zoekterm = f.zoek.trim();

  return (
    <div className="lhv-overzicht">
      <div className="lhv-zoekbalk">
        <label className="lhv-zoekveld">
          <IconSearch {...ICOON} />
          <input
            type="search"
            placeholder="Zoek op naam of KNVB-relatienummer"
            aria-label="Zoek op naam of KNVB-relatienummer"
            value={f.zoek}
            onChange={(e) => zet({ zoek: e.target.value })}
          />
        </label>
        <div className="lhv-filters">
          {!vertrokken && (
            <Filtermenu
              label="Team"
              waarde={f.team}
              opties={[...(tabblad === "actief" ? [{ waarde: "geen", label: "Geen team" }] : []), ...opties.teams.map((t) => ({ waarde: t.id, label: t.naam }))]}
              bijWijzigen={(team) => zet({ team })}
            />
          )}
          <Filtermenu label="Categorie" waarde={f.categorie} opties={opties.categorieen.map((c) => ({ waarde: c, label: c }))} bijWijzigen={(categorie) => zet({ categorie })} />
          <Filtermenu
            label="Geboortejaar"
            waarde={f.geboortejaar === null ? null : String(f.geboortejaar)}
            opties={opties.geboortejaren.map((j) => ({ waarde: String(j), label: String(j) }))}
            bijWijzigen={(j) => zet({ geboortejaar: j === null ? null : Number(j) })}
          />
          <Filtermenu
            label="Geslacht"
            waarde={f.geslacht}
            opties={GESLACHT_OPTIES}
            bijWijzigen={(geslacht) => zet({ geslacht })}
          />
          {!vertrokken && (
            <Filtermenu
              label="Beschikbaarheid"
              waarde={f.beschikbaarheid}
              opties={Object.entries(BESCHIKBAARHEID).map(([w, [l]]) => ({ waarde: w as keyof typeof BESCHIKBAARHEID, label: l }))}
              bijWijzigen={(beschikbaarheid) => zet({ beschikbaarheid })}
            />
          )}
          <Filtermenu
            label="Positie"
            waarde={f.positie}
            opties={Object.entries(POSITIE_LABEL).map(([w, l]) => ({ waarde: w as keyof typeof POSITIE_LABEL, label: l }))}
            bijWijzigen={(positie) => zet({ positie })}
          />
          {!vertrokken && (
            <Filtermenu
              label="Signaal"
              waarde={f.signaal}
              opties={SPELERSIGNAAL.map((s) => ({ waarde: s, label: SIGNAAL_LABEL[s] }))}
              bijWijzigen={(signaal) => zet({ signaal })}
            />
          )}
          {heeftFilters(f) && (
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => zet(GEEN_FILTERS)}>
              <IconX {...ICOON} />
              Wis filters
            </button>
          )}
          <span style={{ flex: 1 }} />
          <Keuzemenu
            rechts
            knopKlasse="lhv-filter"
            knop={
              <>
                <IconColumns3 {...ICOON} />
                Kolommen
              </>
            }
          >
            {() => (
              <>
                {(["knvb", "rugnummer"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={extra[k]}
                    className="lhv-menu__item"
                    onClick={() => setExtra((e) => ({ ...e, [k]: !e[k] }))}
                  >
                    <span className={`lhv-vink${extra[k] ? " lhv-vink--aan" : ""}`} aria-hidden="true">
                      {extra[k] && <IconCheck size={14} stroke={2.5} />}
                    </span>
                    {k === "knvb" ? "KNVB-relatienummer" : "Rugnummer"}
                  </button>
                ))}
              </>
            )}
          </Keuzemenu>
        </div>
      </div>

      {keuze.length > 0 && (
        <div className="lhv-actiebalk" role="region" aria-label="Acties voor de gekozen spelers">
          <span className="lhv-mono" style={{ whiteSpace: "nowrap" }}>
            {keuze.length === 1 ? "1 speler gekozen" : `${keuze.length} spelers gekozen`}
          </span>
          <span style={{ flex: 1 }} />
          {!vertrokken && recht.koppelen && (
            <button type="button" className="lhv-knop" onClick={() => setActie("koppelen")}>
              <IconShirtSport {...ICOON} />
              Aan team koppelen
            </button>
          )}
          {!vertrokken && recht.beschikbaarheid && (
            <button type="button" className="lhv-knop" onClick={() => setActie("beschikbaarheid")}>
              Beschikbaarheid wijzigen
            </button>
          )}
          {recht.exporteren && (
            <button type="button" className="lhv-knop" onClick={() => void exporteren()}>
              <IconDownload {...ICOON} />
              Exporteren (CSV)
            </button>
          )}
          {!vertrokken && recht.vertrekken && (
            <button type="button" className="lhv-knop" onClick={() => setActie("vertrekken")}>
              <IconLogout {...ICOON} />
              Op vertrokken zetten
            </button>
          )}
          <button type="button" className="lhv-knop lhv-knop--icoon" aria-label="Selectie opheffen" title="Selectie opheffen" onClick={() => setGekozen(new Set())}>
            <IconX {...ICOON} />
          </button>
        </div>
      )}

      {zichtbaar.length === 0 ? (
        <div className="lhv-leeg">
          <h2 className="lhv-leeg__titel">{zoekterm.length >= 2 ? `Geen spelers gevonden voor '${zoekterm}'` : "Geen spelers gevonden"}</h2>
          <p className="lhv-leeg__tekst">Pas de zoekterm of de filters aan.</p>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => zet(GEEN_FILTERS)}>
            Wis filters
          </button>
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="lhv-tabel lhv-tabel--compact lhv-spelertabel">
            <thead>
              <tr>
                <th className="lhv-tabel__vink">
                  <input
                    type="checkbox"
                    className="lhv-tabelvink"
                    aria-label="Alles selecteren"
                    checked={allesGekozen}
                    onChange={() => setGekozen(allesGekozen ? new Set() : new Set([...gekozen, ...zichtbaar.map((s) => s.id)]))}
                  />
                </th>
                {koppen.map((k) => {
                  const aan = sortering.kolom === k.kolom;
                  return (
                    <th key={k.kolom} className={k.breed ? "lhv-breed" : undefined} aria-sort={aan ? (sortering.oplopend ? "ascending" : "descending") : undefined}>
                      <button type="button" className="lhv-sorteer" onClick={() => sorteer(k.kolom)}>
                        {vertrokken && k.kolom === "team" ? "Vertrokken" : k.label}
                        {aan && (sortering.oplopend ? <IconArrowUp {...ICOON} size={14} /> : <IconArrowDown {...ICOON} size={14} />)}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {zichtbaar.map((s) => (
                <Spelerrij
                  key={s.id}
                  s={s}
                  koppen={koppen.map((k) => k.kolom)}
                  vertrokken={vertrokken}
                  gekozen={gekozen.has(s.id)}
                  bijKiezen={(aan) => setGekozen((g) => (aan ? new Set([...g, s.id]) : new Set([...g].filter((x) => x !== s.id))))}
                  bijOpenen={() => navigate(link(spelerpad(s.id, tabblad)))}
                  pad={link(spelerpad(s.id, tabblad))}
                />
              ))}
            </tbody>
          </table>
          {heeftFilters(f) && (
            <p className="lhv-mono" style={{ color: "var(--inkt-zacht)", fontSize: 12 }}>
              {zichtbaar.length} van {spelersTekst(items.length)}
            </p>
          )}
        </div>
      )}

      {actie === "koppelen" && <TeamKoppelen spelers={keuze} bijSluiten={(klaar) => (setActie(null), klaar && setGekozen(new Set()))} />}
      {actie === "beschikbaarheid" && <BeschikbaarheidPaneel spelers={keuze} bijSluiten={(klaar) => (setActie(null), klaar && setGekozen(new Set()))} />}
      {actie === "vertrekken" && <Vertrekken spelers={keuze} bijSluiten={(klaar) => (setActie(null), klaar && setGekozen(new Set()))} />}
    </div>
  );
}

function Spelerrij({
  s,
  koppen,
  vertrokken,
  gekozen,
  bijKiezen,
  bijOpenen,
  pad,
}: {
  s: SpelerRij;
  koppen: Sorteerkolom[];
  vertrokken: boolean;
  gekozen: boolean;
  bijKiezen: (aan: boolean) => void;
  bijOpenen: () => void;
  pad: ReturnType<ReturnType<typeof useBeheerLink>>;
}) {
  const b = beschikbaarheidVan(s);
  const team = hoofdteam(s);
  const cel = (k: Sorteerkolom) => {
    switch (k) {
      case "naam":
        return (
          <td key={k}>
            <Link to={pad} className="lhv-spelernaam" onClick={(e) => e.stopPropagation()}>
              {lijstnaam(s)}
            </Link>
            {s.signalen.length > 0 && <span className="lhv-rijstip" title={s.signalen.map((x) => SIGNAAL_LABEL[x]).join(", ")} aria-label={s.signalen.map((x) => SIGNAAL_LABEL[x]).join(", ")} />}
          </td>
        );
      case "jaar":
        return (
          <td key={k} className="lhv-tabel__nummer">
            {s.geboortejaar}
          </td>
        );
      case "categorie":
        return <td key={k}>{s.leeftijdscategorie === "Senioren" ? "Sen." : s.leeftijdscategorie}</td>;
      case "team":
        if (vertrokken) return <td key={k}>{s.vertrekdatum ? datumTekst(s.vertrekdatum) : "—"}</td>;
        return (
          <td key={k}>
            {s.teams.length ? (
              <span className="lhv-teamlabels">
                {s.teams.map((t) => (
                  <span key={t.teamId} className="lhv-teamlabel">
                    {t.naam}
                    <span className="lhv-teamlabel__soort">{t.type === "vast" ? "Vast" : "Invaller"}</span>
                  </span>
                ))}
              </span>
            ) : (
              <span className="lhv-geenteam">
                Geen team
                <span className="lhv-rijstip" aria-hidden="true" />
              </span>
            )}
          </td>
        );
      case "rugnummer":
        return (
          <td key={k} className="lhv-tabel__nummer">
            {team?.rugnummer ?? "—"}
          </td>
        );
      case "positie":
        return (
          <td key={k} className="lhv-breed" title={s.voorkeursposities.map((p) => POSITIE_LABEL[p]).join(", ")}>
            {s.voorkeursposities.length === 1 ? POSITIE_LABEL[s.voorkeursposities[0]!] : s.voorkeursposities.length ? s.voorkeursposities.map((p) => POSITIE_KORT[p]).join(" · ") : "—"}
          </td>
        );
      case "knvb":
        return (
          <td key={k} className="lhv-mono">
            {s.knvbRelatienummer ?? "—"}
          </td>
        );
      case "beschikbaarheid":
        return (
          <td key={k}>
            <span className={`lhv-status${BESCHIKBAARHEID[b][1]}`}>{BESCHIKBAARHEID[b][0]}</span>
          </td>
        );
    }
  };
  return (
    <tr className={`lhv-klikrij${gekozen ? " lhv-rij--gekozen" : ""}`} onClick={bijOpenen}>
      <td className="lhv-tabel__vink" onClick={(e) => e.stopPropagation()}>
        <input type="checkbox" className="lhv-tabelvink" aria-label={`${lijstnaam(s)} selecteren`} checked={gekozen} onChange={(e) => bijKiezen(e.target.checked)} />
      </td>
      {koppen.map(cel)}
    </tr>
  );
}
