/**
 * S22 Logboek: alle regels van de club per dag, nieuwste bovenaan, per 50 met "Meer laden". Zoeken op de
 * naam van het object, filters Periode, Persoon (wie het deed), Soort, Actie en Kanaal, export als CSV.
 * Een regel opent een paneel met de gewijzigde velden. Een import is binnen 24 uur ongedaan te maken.
 * Vanuit een speler of staflid (?speler= of ?staflid=) toont het logboek alles over die persoon.
 */
import { LOGBOEK_ACTIE, LOGBOEK_KANAAL, LOGBOEK_SOORTEN, type Logboekfilters, type Logboekrij } from "@langshetveld/shared";
import { useMutation } from "@tanstack/react-query";
import { IconChevronDown, IconDownload, IconInfoCircle, IconLock, IconNotebook, IconSearch, IconSettings, IconX } from "@tabler/icons-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "../../api/client";
import { LaadFout, LegeStaat } from "../../componenten/blok";
import { ICOON } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Paneel } from "../../componenten/paneel";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { downloaden } from "../spelers/gegevens";
import { stafnaam } from "../staf/regels";
import { useStaf } from "../staf/gegevens";
import { Filtermenu } from "../teams/Teams";
import { useLogboek, usePrivacyBijgewerkt } from "./gegevens";
import { Privacykop, Privacytabs } from "./Privacy";
import {
  ACTIE_LABEL,
  dagkop,
  dagVan,
  KANAAL_LABEL,
  objectLabel,
  objectpad,
  PERIODE_LABEL,
  PERIODES,
  periodeFilter,
  perDag,
  samenvatting,
  SOORT_LABEL,
  urenOngedaanMaken,
  veldnaam,
  waardeTekst,
  type Periode,
} from "./regels";

type Keuzes = {
  periode: Periode;
  door: string | null;
  soort: NonNullable<Logboekfilters["soort"]> | null;
  actie: NonNullable<Logboekfilters["actie"]> | null;
  kanaal: NonNullable<Logboekfilters["kanaal"]> | null;
};

const tijdVan = (t: string) => new Date(t).toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" });

function initialen(naam: string): string {
  const delen = naam.split(/\s+/).filter(Boolean);
  if (delen.length === 0) return "?";
  return `${delen[0]!.charAt(0)}${delen.length > 1 ? delen[delen.length - 1]!.charAt(0) : ""}`.toUpperCase();
}

/** Wie het deed: avatar met initialen, tandwiel voor het systeem, vraagteken bij een onbekende inlogpoging. */
function Wie({ r }: { r: Logboekrij }) {
  const onbekend = !r.wie.staflidId && r.actie === "inloggen_mislukt";
  const systeem = !r.wie.staflidId && !onbekend;
  return (
    <span className="lhv-logwie">
      <span className={`lhv-avatar lhv-avatar--klein${systeem ? " lhv-avatar--systeem" : ""}${onbekend ? " lhv-avatar--onbekend" : ""}`} aria-hidden="true">
        {systeem ? <IconSettings size={16} stroke={1.5} /> : onbekend ? "?" : r.wie.profielfoto ? <img src={r.wie.profielfoto} alt="" /> : initialen(r.wie.naam)}
      </span>
      <span className="lhv-logwie__naam">{onbekend ? "Onbekend" : r.wie.naam}</span>
    </span>
  );
}

/** "Owen Dekker (speler)" als link, of alleen de naam als er niets te openen is. */
function Object({ r }: { r: Logboekrij }) {
  const link = useBeheerLink();
  const naam = r.persoon?.naam ?? r.objectnaam;
  const pad = objectpad(r);
  if (!naam) return <span>—</span>;
  return (
    <span>
      {pad ? (
        <Link to={link(pad)} className="lhv-logobject" onClick={(e) => e.stopPropagation()}>
          {naam}
        </Link>
      ) : (
        naam
      )}{" "}
      <span className="lhv-logsoort">({objectLabel(r.objecttype)})</span>
    </span>
  );
}

function Ongedaan({ r }: { r: Logboekrij }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const meld = useMeldFout(["logboek", clubId]);
  const bijgewerkt = usePrivacyBijgewerkt();
  const uren = urenOngedaanMaken(r);
  const m = useMutation({
    mutationFn: () => api(pad(`/spelers/importen/${r.importId}/ongedaan-maken`), { methode: "POST" }),
    onSuccess: () => {
      toast("Import ongedaan gemaakt");
      bijgewerkt();
    },
    onError: meld,
  });
  if (uren === null || !r.importId) return null;
  return (
    <button
      type="button"
      className="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-logongedaan"
      disabled={m.isPending || m.isSuccess}
      onClick={(e) => {
        e.stopPropagation();
        m.mutate();
      }}
    >
      Import ongedaan maken · nog {uren} uur
    </button>
  );
}

function Detail({ r, bijSluiten }: { r: Logboekrij; bijSluiten: () => void }) {
  const link = useBeheerLink();
  const pad = objectpad(r);
  const d = new Date(r.tijd);
  const kicker = `Logboek · ${d.toLocaleDateString("nl-NL", { day: "numeric", month: "short" }).replace(".", "")} ${tijdVan(r.tijd)}`;
  const titel = r.actie === "gewijzigd" && r.wijzigingen?.length === 1 ? `${veldnaam(r.wijzigingen[0]!.veld)} gewijzigd` : ACTIE_LABEL[r.actie];
  const naarLabel = r.persoon ? (r.persoon.soort === "speler" ? "Naar speler" : "Naar staflid") : r.objecttype === "team" ? "Naar team" : "Openen";
  return (
    <Paneel
      kicker={kicker}
      titel={titel}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Sluiten
          </button>
          {pad && (
            <Link className="lhv-knop lhv-knop--primair" to={link(pad)}>
              {naarLabel}
            </Link>
          )}
        </>
      }
    >
      <dl className="lhv-logdetail">
        <dt>Wie</dt>
        <dd>
          <Wie r={r} />
        </dd>
        <dt>Wanneer</dt>
        <dd>{d.toLocaleString("nl-NL", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}</dd>
        <dt>Kanaal</dt>
        <dd>{KANAAL_LABEL[r.kanaal]}</dd>
        <dt>Object</dt>
        <dd>
          <Object r={r} />
        </dd>
        {r.referentie && r.kanaal !== "ai_koppeling" && (
          <>
            <dt>Toelichting</dt>
            <dd>{r.referentie}</dd>
          </>
        )}
      </dl>
      {r.wijzigingen && r.wijzigingen.length > 0 && (
        <section className="lhv-sectie">
          <div className="lhv-sectie__kop">
            <h2 className="lhv-sectie__titel">{r.actie === "gewijzigd" ? "Gewijzigde velden" : "Gegevens"}</h2>
          </div>
          <table className="lhv-tabel lhv-tabel--compact lhv-logvelden">
            <thead>
              <tr>
                <th>Veld</th>
                <th>Oud</th>
                <th aria-hidden="true" />
                <th>Nieuw</th>
              </tr>
            </thead>
            <tbody>
              {r.wijzigingen.map((w) => (
                <tr key={w.veld}>
                  <td>{veldnaam(w.veld)}</td>
                  <td className="lhv-logvelden__oud">{w.oud === null || w.oud === undefined ? "—" : <s>{waardeTekst(w.oud)}</s>}</td>
                  <td aria-hidden="true">→</td>
                  <td>
                    <b>{waardeTekst(w.nieuw)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      <div className="lhv-hint">
        <IconInfoCircle {...ICOON} />
        <span>Wordt de persoon later geanonimiseerd, dan blijft deze regel staan, maar zonder naam en zonder de oude en nieuwe waarden.</span>
      </div>
    </Paneel>
  );
}

export function Logboek() {
  const { seizoen } = useBeheer();
  const [zoekParams, setZoekParams] = useSearchParams();
  const speler = zoekParams.get("speler");
  const staflid = zoekParams.get("staflid");
  const vandaag = dagVan(new Date());
  const [zoek, setZoek] = useState("");
  const [zoekVertraagd, setZoekVertraagd] = useState("");
  const [k, setK] = useState<Keuzes>({
    periode: speler || staflid ? "alles" : "7",
    door: null,
    soort: null,
    actie: null,
    // Vanaf Club › MCP-koppeling (S36): alleen wat via de koppeling is gelezen.
    kanaal: LOGBOEK_KANAAL.find((x) => x === zoekParams.get("kanaal")) ?? null,
  });
  const [open, setOpen] = useState<Logboekrij | null>(null);
  const { pad } = useClubpad();
  const meld = useMeldFout();
  const toast = useToast();
  const staf = useStaf();

  useEffect(() => {
    const t = setTimeout(() => setZoekVertraagd(zoek.trim()), 300);
    return () => clearTimeout(t);
  }, [zoek]);

  const filters = useMemo<Logboekfilters>(() => {
    const f: Logboekfilters = { ...periodeFilter(k.periode, vandaag, seizoen?.startdatum) };
    if (k.door) f.door = k.door;
    if (k.soort) f.soort = k.soort;
    if (k.actie) f.actie = k.actie;
    if (k.kanaal) f.kanaal = k.kanaal;
    if (speler) f.speler = speler;
    if (staflid) f.staflid = staflid;
    if (zoekVertraagd) f.zoek = zoekVertraagd.slice(0, 80);
    return f;
  }, [k, vandaag, seizoen?.startdatum, speler, staflid, zoekVertraagd]);

  const q = useLogboek(filters);
  const rijen = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const dagen = useMemo(() => perDag(rijen), [rijen]);
  const gefilterd = !!(k.door || k.soort || k.actie || k.kanaal || zoekVertraagd || speler || staflid || k.periode !== "7");
  const persoonNaam = rijen.find((r) => r.persoon && (r.persoon.id === speler || r.persoon.id === staflid))?.persoon?.naam;

  const zet = (w: Partial<Keuzes>) => setK((x) => ({ ...x, ...w }));
  const wis = () => {
    setK({ periode: "7", door: null, soort: null, actie: null, kanaal: null });
    setZoek("");
    if (speler || staflid) setZoekParams({}, { replace: true });
  };
  const exporteren = async () => {
    try {
      await downloaden(pad("/logboek/export"), "logboek.csv", filters);
      toast("Logboek geëxporteerd");
    } catch (e) {
      meld(e);
    }
  };

  const stafopties = useMemo(
    () => (staf.data?.items ?? []).map((s) => ({ waarde: s.id, label: stafnaam(s) })).sort((a, b) => a.label.localeCompare(b.label, "nl")),
    [staf.data],
  );

  return (
    <>
      <Privacykop />
      <Privacytabs />
      <div className="lhv-overzicht">
        <div className="lhv-zoekbalk lhv-logzoekbalk">
          <label className="lhv-zoekveld">
            <IconSearch {...ICOON} />
            <input type="search" placeholder="Zoek op naam van het object" aria-label="Zoek op naam van het object" value={zoek} maxLength={80} onChange={(e) => setZoek(e.target.value)} />
          </label>
          <div className="lhv-filters">
            <Keuzemenu
              knopKlasse="lhv-filter lhv-filter--aan"
              knopLabel={`Periode: ${PERIODE_LABEL[k.periode]}`}
              knop={
                <>
                  {PERIODE_LABEL[k.periode]}
                  <IconChevronDown {...ICOON} />
                </>
              }
            >
              {(sluit) =>
                PERIODES.map((p) => (
                  <button key={p} type="button" role="menuitem" className="lhv-menu__item" aria-current={p === k.periode || undefined} onClick={() => (sluit(), zet({ periode: p }))}>
                    {PERIODE_LABEL[p]}
                  </button>
                ))
              }
            </Keuzemenu>
            <Filtermenu label="Persoon" waarde={k.door} opties={stafopties} bijWijzigen={(door) => zet({ door })} />
            <Filtermenu label="Soort" waarde={k.soort} opties={LOGBOEK_SOORTEN.map((s) => ({ waarde: s, label: SOORT_LABEL[s] }))} bijWijzigen={(soort) => zet({ soort })} />
            <Filtermenu label="Actie" waarde={k.actie} opties={LOGBOEK_ACTIE.map((a) => ({ waarde: a, label: ACTIE_LABEL[a] }))} bijWijzigen={(actie) => zet({ actie })} />
            <Filtermenu label="Kanaal" waarde={k.kanaal} opties={LOGBOEK_KANAAL.map((c) => ({ waarde: c, label: KANAAL_LABEL[c] }))} bijWijzigen={(kanaal) => zet({ kanaal })} />
            {(speler || staflid) && (
              <button type="button" className="lhv-filter lhv-filter--aan" onClick={() => setZoekParams({}, { replace: true })} aria-label="Filter op persoon weghalen">
                {speler ? "Speler" : "Staflid"}: {persoonNaam ?? "gekozen persoon"}
                <IconX {...ICOON} />
              </button>
            )}
            {gefilterd && (
              <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={wis}>
                <IconX {...ICOON} />
                Wis filters
              </button>
            )}
          </div>
          <span style={{ flex: 1 }} />
          <button type="button" className="lhv-knop" onClick={() => void exporteren()} disabled={rijen.length === 0}>
            <IconDownload {...ICOON} />
            Exporteren (CSV)
          </button>
        </div>

        {q.isError ? (
          <LaadFout opnieuw={() => void q.refetch()} />
        ) : !q.data ? (
          <SkeletBlok regels={10} />
        ) : rijen.length === 0 ? (
          gefilterd ? (
            <div className="lhv-leeg">
              <h2 className="lhv-leeg__titel">{zoekVertraagd ? `Geen regels gevonden voor '${zoekVertraagd}'` : "Geen regels in deze periode"}</h2>
              <p className="lhv-leeg__tekst">Kies een langere periode of pas de filters aan.</p>
              <button type="button" className="lhv-knop lhv-knop--secundair" onClick={wis}>
                Wis filters
              </button>
            </div>
          ) : (
            <LegeStaat icoon={<IconNotebook {...ICOON} />} titel="Nog niets in het logboek">
              Elke wijziging, elke keer dat iemand gegevens van een speler inziet en elke export komt hier te staan, met wie het deed en wanneer.
            </LegeStaat>
          )
        ) : (
          <>
            {dagen.map((g) => {
              const [kop, datum] = dagkop(g.dag, vandaag);
              return (
                <section key={g.dag} className="lhv-logdag" aria-label={`${kop} ${datum}`}>
                  <h2 className="lhv-logdag__kop">
                    {kop}
                    <span className="lhv-mono">
                      {datum} · {g.rijen.length === 1 ? "1 regel" : `${g.rijen.length} regels`}
                    </span>
                  </h2>
                  <ul className="lhv-loglijst">
                    {g.rijen.map((r) => {
                      const tekst = samenvatting(r);
                      return (
                        <li key={r.id}>
                          <button type="button" className={`lhv-logklik${open?.id === r.id ? " lhv-logklik--open" : ""}`} onClick={() => setOpen(r)} aria-label={`${ACTIE_LABEL[r.actie]} om ${tijdVan(r.tijd)}, details`} />
                          <span className="lhv-logregel__tijd lhv-mono">{tijdVan(r.tijd)}</span>
                          <Wie r={r} />
                          <b className="lhv-logregel__actie">{ACTIE_LABEL[r.actie]}</b>
                          <span className="lhv-logregel__wat">
                            <Object r={r} />
                            {tekst && <span className="lhv-logregel__samenvatting"> · {tekst}</span>}
                            <Ongedaan r={r} />
                          </span>
                          <span className="lhv-logkanaal lhv-mono">{KANAAL_LABEL[r.kanaal]}</span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            {q.hasNextPage && (
              <button type="button" className="lhv-knop lhv-knop--secundair" style={{ alignSelf: "center" }} disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
                {q.isFetchingNextPage ? "Laden…" : "Meer laden"}
              </button>
            )}
          </>
        )}
        <p className="lhv-logvoet">
          <IconLock {...ICOON} size={16} />
          Regels in het logboek kun je niet wijzigen of verwijderen. Ze worden na 2 jaar automatisch verwijderd.
        </p>
      </div>
      {open && <Detail r={open} bijSluiten={() => setOpen(null)} />}
    </>
  );
}
