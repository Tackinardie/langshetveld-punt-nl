/**
 * S18 Stafoverzicht: tabbladen Alle staf en Uitnodigingen; zoeken op naam of e-mailadres, filters Rol,
 * Team, Lichting, Clubrol en "Geen rol in dit seizoen", sorteren, en selecteren om e-mailadressen te
 * kopiëren of te exporteren. In landschap opent een staflid rechts naast een smalle lijst (StaflidPagina).
 * De technisch coördinator ziet alleen staf binnen zijn bereik en kan niets wijzigen (B11).
 */
import { TEAMROL, TEAMROL_LABEL } from "@langshetveld/shared";
import { useMutation } from "@tanstack/react-query";
import {
  IconArrowDown,
  IconArrowUp,
  IconChevronDown,
  IconCopy,
  IconDots,
  IconDownload,
  IconInfoCircle,
  IconMailForward,
  IconPencil,
  IconSearch,
  IconTrash,
  IconUserPlus,
  IconUsers,
  IconUsersGroup,
  IconX,
} from "@tabler/icons-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate, useSearchParams } from "react-router";
import { api } from "../../api/client";
import { LaadFout, LegeStaat } from "../../componenten/blok";
import { ICOON } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useLichtingen } from "../club/Lichtingen";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { downloaden } from "../spelers/gegevens";
import { useTeams } from "../teams/gegevens";
import { Filtermenu } from "../teams/Teams";
import { useStaf, useStafBijgewerkt, useUitnodigingen } from "./gegevens";
import {
  clubrolTekst,
  filterStaf,
  GEEN_STAFILTERS,
  geledenTekst,
  heeftStafilters,
  korteDatum,
  sorteerStaf,
  stafinitialen,
  stafnaam,
  stafteams,
  stafTekst,
  type StafRij,
  type Stafilters,
  type StafSorteerkolom,
  type StafSortering,
  type UitnodigingRij,
} from "./regels";

/** Wat de gebruiker hier mag; in een afgesloten seizoen alleen inzien en exporteren. */
export function useStafrechten() {
  const { mag, alleenLezen } = useBeheer();
  return {
    beheren: mag("staf.beheren") === "ja" && !alleenLezen,
    exporteren: mag("staf.exporteren") !== "nee",
  };
}

/** Rollen als labels: "Coach JO11-2". */
export function Rollabels({ s, seizoen }: { s: Pick<StafRij, "rollen" | "geenRolInSeizoen">; seizoen: string }) {
  if (s.rollen.length === 0)
    return s.geenRolInSeizoen ? <span className="lhv-rollabel lhv-rollabel--geen">Geen rol in {seizoen}</span> : <span aria-label="Geen">—</span>;
  return (
    <span className="lhv-rollabels">
      {s.rollen.map((r) => (
        <span key={r.stafrolId} className="lhv-rollabel">
          {TEAMROL_LABEL[r.rol]} <b>{r.teamnaam}</b>
        </span>
      ))}
    </span>
  );
}

export function Clubrollabel({ c }: { c: StafRij["clubrol"] }) {
  const t = clubrolTekst(c);
  return t ? <span className="lhv-rollabel lhv-rollabel--club">{t}</span> : <span aria-label="Geen">—</span>;
}

export function Accountlabel({ status }: { status: StafRij["accountStatus"] }) {
  return status === "actief" ? <span className="lhv-status lhv-status--succes">Actief</span> : <span className="lhv-status lhv-status--aandacht">Niet geactiveerd</span>;
}

/** Paginakop met "Staf uitnodigen ▾": Eén persoon (S20), Staf voor een heel team (S29). */
export function Stafkop({ compact, kinderen }: { compact?: boolean; kinderen?: ReactNode }) {
  const recht = useStafrechten();
  const link = useBeheerLink();
  const q = useStaf();
  const d = q.data;
  const actief = d?.items.filter((s) => s.accountStatus === "actief").length ?? 0;
  const meta = d && `Seizoen ${d.seizoen.naam} · ${actief} actief · ${d.items.length - actief} nog niet geactiveerd`;
  return (
    <div className={`lhv-paginakop${compact ? " lhv-paginakop--compact" : ""}`}>
      <div>
        <div className="lhv-mono lhv-paginakop__kicker">06 · Staf</div>
        <h1 className="lhv-paginakop__titel">Staf{d && ` (${d.tellers.stafleden})`}</h1>
      </div>
      {!compact && meta && <span className="lhv-mono lhv-paginakop__meta">{meta}</span>}
      {kinderen}
      {recht.beheren && (
        <div className="lhv-paginakop__actie">
          <Keuzemenu
            rechts
            knopKlasse="lhv-knop lhv-knop--primair"
            knop={
              <>
                <IconUserPlus {...ICOON} />
                Staf uitnodigen
                <span className="lhv-knop__splits">
                  <IconChevronDown {...ICOON} />
                </span>
              </>
            }
          >
            {(sluit) => (
              <>
                <Link role="menuitem" className="lhv-menu__item lhv-menu__item--uitleg" to={link("/beheer/staf/uitnodigen")} onClick={sluit}>
                  <IconUserPlus {...ICOON} />
                  <span>
                    Eén persoon
                    <small>Met rollen in een of meer teams</small>
                  </span>
                </Link>
                <Link role="menuitem" className="lhv-menu__item lhv-menu__item--uitleg" to={link("/beheer/staf/team")} onClick={sluit}>
                  <IconUsersGroup {...ICOON} />
                  <span>
                    Staf voor een heel team
                    <small>Alle rollen van één team tegelijk</small>
                  </span>
                </Link>
              </>
            )}
          </Keuzemenu>
        </div>
      )}
    </div>
  );
}

/** Tabbladen; op een staflid-detail is Alle staf gemarkeerd. */
export function Staftabs({ detail }: { detail?: boolean } = {}) {
  const link = useBeheerLink();
  const q = useStaf();
  const t = q.data?.tellers;
  const u = useUitnodigingen();
  const verlopen = (u.data?.tellers.verlopen ?? 0) > 0;
  return (
    <nav className="lhv-tabbladen" aria-label="Staf">
      {detail ? (
        <Link to={link("/beheer/staf")} className="lhv-tabblad" aria-current="page">
          Alle staf{t && ` · ${q.data?.items.length}`}
        </Link>
      ) : (
        <NavLink end to={link("/beheer/staf")} className="lhv-tabblad">
          Alle staf{t && ` · ${q.data?.items.length}`}
        </NavLink>
      )}
      <NavLink to={link("/beheer/staf/uitnodigingen")} className="lhv-tabblad">
        Uitnodigingen{t && ` · ${t.uitnodigingen}`}
        {verlopen && <span className="lhv-rijstip" aria-label="Er zijn verlopen uitnodigingen" />}
      </NavLink>
    </nav>
  );
}

export function StafPagina({ tabblad, kinderen }: { tabblad: "alle" | "uitnodigingen"; kinderen?: ReactNode }) {
  return (
    <>
      <Stafkop />
      <Staftabs />
      {tabblad === "alle" ? <Staflijst /> : <Uitnodigingen />}
      {kinderen}
    </>
  );
}

const KOLOMKOP: { kolom: StafSorteerkolom; label: string }[] = [
  { kolom: "naam", label: "Naam" },
  { kolom: "rollen", label: "Rollen in teams" },
  { kolom: "clubrol", label: "Clubrol" },
  { kolom: "ingelogd", label: "Ingelogd" },
  { kolom: "account", label: "Account" },
];

const CLUBROL_OPTIES: { waarde: NonNullable<Stafilters["clubrol"]>; label: string }[] = [
  { waarde: "clubbeheerder", label: "Clubbeheerder" },
  { waarde: "technisch_coordinator", label: "Technisch coördinator" },
  { waarde: "geen", label: "Geen clubrol" },
];

/** Team-id's per lichting, uit de categorieën van de lichting en die van de teams. */
export function useTeamsPerLichting() {
  const lichtingen = useLichtingen();
  const teams = useTeams("actief");
  return useMemo(() => {
    const kaart = new Map<string, Set<string>>();
    for (const l of lichtingen.data?.items ?? []) {
      const ids = new Set<string>();
      for (const t of teams.data?.items ?? []) {
        if (
          l.categorieen.some(
            (c) =>
              c.categorie === t.categorie &&
              (c.leeftijdsklasse ?? null) === (t.leeftijdsklasse ?? null) &&
              (c.veteranencategorieId ?? null) === (t.veteranencategorieId ?? null),
          )
        )
          ids.add(t.id);
      }
      kaart.set(l.id, ids);
    }
    return { kaart, lichtingen: (lichtingen.data?.items ?? []).filter((l) => l.status === "actief") };
  }, [lichtingen.data, teams.data]);
}

function Staflijst() {
  const q = useStaf();
  const recht = useStafrechten();
  const link = useBeheerLink();
  const navigate = useNavigate();
  const toast = useToast();
  const { pad, clubId, seizoenId } = useClubpad();
  const meld = useMeldFout(["staf", clubId]);
  const [zoekParams, setZoekParams] = useSearchParams();
  const [f, setF] = useState<Stafilters>({ ...GEEN_STAFILTERS, geenRol: zoekParams.get("filter") === "zonder_rol" });
  const [sortering, setSortering] = useState<StafSortering>({ kolom: "naam", oplopend: true });
  const [gekozen, setGekozen] = useState<Set<string>>(new Set());
  const { kaart, lichtingen } = useTeamsPerLichting();

  const zet = (w: Partial<Stafilters>) => {
    setF((oud) => ({ ...oud, ...w }));
    if (zoekParams.has("filter")) {
      zoekParams.delete("filter");
      setZoekParams(zoekParams, { replace: true });
    }
  };
  const items = useMemo(() => q.data?.items ?? [], [q.data]);
  const zichtbaar = useMemo(() => sorteerStaf(filterStaf(items, f, kaart), sortering), [items, f, kaart, sortering]);
  const teams = useMemo(() => stafteams(items), [items]);
  useEffect(() => {
    setGekozen((g) => new Set([...g].filter((id) => items.some((s) => s.id === id))));
  }, [items]);

  const keuze = items.filter((s) => gekozen.has(s.id));
  const allesGekozen = zichtbaar.length > 0 && zichtbaar.every((s) => gekozen.has(s.id));

  const kopieren = async () => {
    try {
      await navigator.clipboard.writeText(keuze.map((s) => s.email).join("; "));
      toast(keuze.length === 1 ? "E-mailadres gekopieerd" : `${keuze.length} e-mailadressen gekopieerd`);
    } catch {
      toast("Kopiëren lukte niet; kies Exporteren (CSV)");
    }
  };
  const exporteren = async () => {
    try {
      await downloaden(pad("/staf/export"), "staf.csv", { staflidIds: keuze.map((s) => s.id), ...(seizoenId ? { seizoen: seizoenId } : {}) });
      toast(`${stafTekst(keuze.length)} geëxporteerd`);
    } catch (e) {
      meld(e);
    }
  };

  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;
  const seizoen = q.data.seizoen.naam;

  if (items.length === 0)
    return (
      <LegeStaat
        icoon={<IconUsers {...ICOON} />}
        titel="Nog geen staf"
        acties={
          recht.beheren && (
            <>
              <Link className="lhv-knop lhv-knop--primair" to={link("/beheer/staf/uitnodigen")}>
                <IconUserPlus {...ICOON} />
                Staf uitnodigen
              </Link>
              <Link className="lhv-knop lhv-knop--secundair" to={link("/beheer/staf/team")}>
                <IconUsersGroup {...ICOON} />
                Staf voor een heel team
              </Link>
            </>
          )
        }
      >
        Nodig coaches, trainers en teammanagers uit. Ze krijgen een e-mail om hun account te activeren.
      </LegeStaat>
    );

  const sorteer = (kolom: StafSorteerkolom) => setSortering((s) => ({ kolom, oplopend: s.kolom === kolom ? !s.oplopend : true }));
  const zoekterm = f.zoek.trim();

  return (
    <div className="lhv-overzicht">
      <div className="lhv-zoekbalk">
        <label className="lhv-zoekveld">
          <IconSearch {...ICOON} />
          <input type="search" placeholder="Zoek op naam of e-mailadres" aria-label="Zoek op naam of e-mailadres" value={f.zoek} onChange={(e) => zet({ zoek: e.target.value })} />
        </label>
        <div className="lhv-filters">
          <Filtermenu label="Rol" waarde={f.rol} opties={TEAMROL.map((r) => ({ waarde: r, label: TEAMROL_LABEL[r] }))} bijWijzigen={(rol) => zet({ rol })} />
          <Filtermenu label="Team" waarde={f.team} opties={teams.map((t) => ({ waarde: t.id, label: t.naam }))} bijWijzigen={(team) => zet({ team })} />
          {lichtingen.length > 0 && (
            <Filtermenu label="Lichting" waarde={f.lichting} opties={lichtingen.map((l) => ({ waarde: l.id, label: l.naam }))} bijWijzigen={(lichting) => zet({ lichting })} />
          )}
          <Filtermenu label="Clubrol" waarde={f.clubrol} opties={CLUBROL_OPTIES} bijWijzigen={(clubrol) => zet({ clubrol })} />
          <button type="button" className={`lhv-filter${f.geenRol ? " lhv-filter--aan" : ""}`} aria-pressed={f.geenRol} onClick={() => zet({ geenRol: !f.geenRol })}>
            Geen rol in dit seizoen
          </button>
          {heeftStafilters(f) && (
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => zet(GEEN_STAFILTERS)}>
              <IconX {...ICOON} />
              Wis filters
            </button>
          )}
        </div>
      </div>

      {keuze.length > 0 && (
        <div className="lhv-actiebalk" role="region" aria-label="Acties voor de gekozen stafleden">
          <span className="lhv-mono" style={{ whiteSpace: "nowrap" }}>
            {keuze.length === 1 ? "1 staflid gekozen" : `${keuze.length} stafleden gekozen`}
          </span>
          <span style={{ flex: 1 }} />
          <button type="button" className="lhv-knop" onClick={() => void kopieren()}>
            <IconCopy {...ICOON} />
            E-mailadressen kopiëren
          </button>
          {recht.exporteren && (
            <button type="button" className="lhv-knop" onClick={() => void exporteren()}>
              <IconDownload {...ICOON} />
              Exporteren (CSV)
            </button>
          )}
          <button type="button" className="lhv-knop lhv-knop--icoon" aria-label="Selectie opheffen" title="Selectie opheffen" onClick={() => setGekozen(new Set())}>
            <IconX {...ICOON} />
          </button>
        </div>
      )}

      {zichtbaar.length === 0 ? (
        <div className="lhv-leeg">
          <h2 className="lhv-leeg__titel">{zoekterm.length >= 2 ? `Geen staf gevonden voor '${zoekterm}'` : "Geen staf gevonden"}</h2>
          <p className="lhv-leeg__tekst">Pas de zoekterm of de filters aan.</p>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => zet(GEEN_STAFILTERS)}>
            Wis filters
          </button>
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table className="lhv-tabel lhv-tabel--compact lhv-staftabel">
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
                {KOLOMKOP.map((k) => {
                  const aan = sortering.kolom === k.kolom;
                  return (
                    <th key={k.kolom} aria-sort={aan ? (sortering.oplopend ? "ascending" : "descending") : undefined}>
                      <button type="button" className="lhv-sorteer" onClick={() => sorteer(k.kolom)}>
                        {k.label}
                        {aan && (sortering.oplopend ? <IconArrowUp {...ICOON} size={14} /> : <IconArrowDown {...ICOON} size={14} />)}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {zichtbaar.map((s) => {
                const naar = link(`/beheer/staf/${s.id}`);
                const aan = gekozen.has(s.id);
                return (
                  <tr key={s.id} className={`lhv-klikrij${aan ? " lhv-rij--gekozen" : ""}`} onClick={() => navigate(naar)}>
                    <td className="lhv-tabel__vink" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        className="lhv-tabelvink"
                        aria-label={`${stafnaam(s)} selecteren`}
                        checked={aan}
                        onChange={(e) => setGekozen((g) => (e.target.checked ? new Set([...g, s.id]) : new Set([...g].filter((x) => x !== s.id))))}
                      />
                    </td>
                    <td>
                      <span className="lhv-persoon">
                        <span className="lhv-avatar" aria-hidden="true">
                          {s.profielfoto ? <img src={s.profielfoto} alt="" /> : stafinitialen(s)}
                        </span>
                        <span style={{ minWidth: 0 }}>
                          <Link to={naar} className="lhv-spelernaam" style={{ display: "block" }} onClick={(e) => e.stopPropagation()}>
                            {stafnaam(s)}
                          </Link>
                          <span className="lhv-persoon__meta">{s.email}</span>
                        </span>
                      </span>
                    </td>
                    <td>
                      <Rollabels s={s} seizoen={seizoen} />
                    </td>
                    <td>
                      <Clubrollabel c={s.clubrol} />
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>{geledenTekst(s.laatstIngelogdOp)}</td>
                    <td>
                      <Accountlabel status={s.accountStatus} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {heeftStafilters(f) && (
            <p className="lhv-mono" style={{ color: "var(--inkt-zacht)", fontSize: 12 }}>
              {zichtbaar.length} van {stafTekst(items.length)}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// --- Tabblad Uitnodigingen -------------------------------------------------------------------------

const STATUS: Record<UitnodigingRij["status"], [string, string]> = {
  verlopen: ["Verlopen", " lhv-status--fout"],
  verstuurd: ["Verstuurd", " lhv-status--aandacht"],
  gepland: ["Gepland", ""],
};

function Uitnodigingen() {
  const q = useUitnodigingen();
  const staf = useStaf();
  const recht = useStafrechten();
  const link = useBeheerLink();
  const [intrekken, setIntrekken] = useState<UitnodigingRij | null>(null);

  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={6} />;
  const seizoen = staf.data?.seizoen.naam ?? "";
  if (q.data.items.length === 0)
    return (
      <LegeStaat
        icoon={<IconMailForward {...ICOON} />}
        titel="Geen openstaande uitnodigingen"
        acties={
          recht.beheren && (
            <Link className="lhv-knop lhv-knop--primair" to={link("/beheer/staf/uitnodigen")}>
              <IconUserPlus {...ICOON} />
              Staf uitnodigen
            </Link>
          )
        }
      >
        Iedereen die is uitgenodigd, heeft het account geactiveerd.
      </LegeStaat>
    );
  return (
    <div className="lhv-overzicht">
      <div style={{ overflowX: "auto" }}>
        <table className="lhv-tabel lhv-tabel--compact lhv-uitnodigingtabel">
          <thead>
            <tr>
              <th>E-mailadres en naam</th>
              <th>Rollen</th>
              <th>Verstuurd op en door</th>
              <th>Verloopt</th>
              <th>Status</th>
              {recht.beheren && (
                <th>
                  <span className="lhv-visueel-verborgen">Acties</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {q.data.items.map((u) => (
              <tr key={u.id}>
                <td>
                  <Link to={link(`/beheer/staf/${u.staflidId}`)} className="lhv-spelernaam" style={{ display: "block" }}>
                    {u.email}
                  </Link>
                  <span className="lhv-persoon__meta">{stafnaam(u)}</span>
                </td>
                <td>
                  <span className="lhv-rollabels">
                    <Rollabels s={{ rollen: u.rollen, geenRolInSeizoen: false }} seizoen={seizoen} />
                    {u.clubrol.clubrol !== "geen" && <Clubrollabel c={u.clubrol} />}
                  </span>
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  {u.verstuurdOp ? `${korteDatum(u.verstuurdOp)}${u.verstuurdDoor ? ` · ${u.verstuurdDoor}` : ""}` : u.seizoen ? `Bij activeren ${u.seizoen.naam}` : "—"}
                </td>
                <td className={u.status === "verlopen" ? "lhv-tekst--fout" : undefined} style={{ whiteSpace: "nowrap" }}>
                  {u.verlooptOp ? korteDatum(u.verlooptOp) : "—"}
                </td>
                <td>
                  <span className={`lhv-status${STATUS[u.status][1]}`}>{STATUS[u.status][0]}</span>
                </td>
                {recht.beheren && (
                  <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                    {u.status === "verlopen" && <OpnieuwVersturen uitnodiging={u} />}
                    <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--icoon" knopLabel={`Acties voor ${u.email}`} knop={<IconDots {...ICOON} />}>
                      {(sluit) => (
                        <>
                          {u.status === "verstuurd" && <OpnieuwVersturen uitnodiging={u} menu bijKlaar={sluit} />}
                          <Link role="menuitem" className="lhv-menu__item" to={link(`/beheer/staf/${u.staflidId}`)} onClick={sluit}>
                            <IconPencil {...ICOON} />
                            Rollen wijzigen
                          </Link>
                          <div className="lhv-menu__scheiding" />
                          <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), setIntrekken(u))}>
                            <IconTrash {...ICOON} />
                            Intrekken
                          </button>
                        </>
                      )}
                    </Keuzemenu>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="lhv-hint lhv-persoon__meta" style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <IconInfoCircle {...ICOON} size={16} />
        Een uitnodiging is 14 dagen geldig. Verlopen uitnodigingen staan bovenaan. Via ··· kun je de rollen wijzigen of de uitnodiging intrekken.
      </p>
      {intrekken && <UitnodigingIntrekken uitnodiging={intrekken} bijSluiten={() => setIntrekken(null)} />}
    </div>
  );
}

/** Opnieuw versturen: een nieuwe link van 14 dagen; de oude werkt dan niet meer. */
export function OpnieuwVersturen({
  uitnodiging,
  menu,
  bijKlaar,
}: {
  uitnodiging: { id: string; email: string };
  menu?: boolean;
  bijKlaar?: () => void;
}) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useStafBijgewerkt();
  const meld = useMeldFout(["staf", clubId]);
  const m = useMutation({
    mutationFn: () => api(pad(`/staf/uitnodigingen/${uitnodiging.id}/opnieuw-versturen`), { methode: "POST" }),
    onSuccess: () => {
      bijgewerkt();
      toast(`Uitnodiging opnieuw verstuurd naar ${uitnodiging.email}`);
      bijKlaar?.();
    },
    onError: meld,
  });
  return menu ? (
    <button type="button" role="menuitem" className="lhv-menu__item" disabled={m.isPending} onClick={() => m.mutate()}>
      <IconMailForward {...ICOON} />
      Opnieuw versturen
    </button>
  ) : (
    <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" disabled={m.isPending} onClick={() => m.mutate()}>
      Opnieuw versturen
    </button>
  );
}

/** Intrekken: rollen en het staflid vervallen; het account alleen als het nergens anders bij hoort (D2). */
export function UitnodigingIntrekken({
  uitnodiging: u,
  bijSluiten,
  naIntrekken,
}: {
  uitnodiging: { id: string; email: string; voornaam: string | null; achternaam: string | null };
  bijSluiten: () => void;
  naIntrekken?: () => void;
}) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useStafBijgewerkt();
  const meld = useMeldFout(["staf", clubId]);
  const m = useMutation({
    mutationFn: () => api(pad(`/staf/uitnodigingen/${u.id}/intrekken`), { methode: "POST" }),
    onSuccess: () => {
      bijgewerkt();
      toast(`Uitnodiging van ${stafnaam(u)} ingetrokken`);
      bijSluiten();
      naIntrekken?.();
    },
    onError: meld,
  });
  return (
    <Venster
      kicker={u.email}
      titel="Uitnodiging intrekken?"
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={m.isPending} onClick={() => m.mutate()}>
            Uitnodiging intrekken
          </button>
        </>
      }
    >
      <p>
        De link in de e-mail werkt dan niet meer en de rollen van {stafnaam(u)} vervallen. Er gaat geen e-mail over het intrekken. Later opnieuw
        uitnodigen kan altijd.
      </p>
    </Venster>
  );
}
