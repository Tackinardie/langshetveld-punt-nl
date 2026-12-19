/**
 * S29 Staf voor een team: in één keer de staf van een team regelen. Bovenaan het team en de huidige
 * staf (met Intrekken), daaronder een invoertabel waarin bestaande stafleden een rol krijgen en nieuwe
 * mensen een uitnodiging. De app controleert onderweg bij de API wat er per rij gebeurt; pas na
 * "Toekennen en versturen" wordt iets vastgelegd of verstuurd.
 */
import { MAX_STAF_PER_KEER, TEAMROL_LABEL, type TeamDetail, type teamStafAntwoord, type TeamStafControle, type Teamrol } from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { IconAlertCircle, IconArrowBackUp, IconCopy, IconHistory, IconInfoCircle, IconUserPlus, IconX } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { LaadFout } from "../../componenten/blok";
import { SkeletBlok } from "../../componenten/skelet";
import { ICOON, KeuzeVeld } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { useToast } from "../../componenten/toast";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { Formulierkop } from "../teams/TeamFormulier";
import { useTeam, useTeamBijgewerkt, useTeams } from "../teams/gegevens";
import { useStaf } from "./gegevens";
import {
  isLegeStafregel,
  legeStafregel,
  plakStaf,
  ROL_OPTIES,
  samenvattingTekst,
  stafnaam,
  stafregelFout,
  stafregelNaarInvoer,
  staftreffer,
  type Stafregel,
  type StafRij,
} from "./regels";

type Antwoord = z.infer<typeof teamStafAntwoord>;
type Teamstaflid = TeamDetail["staf"][number];

/** Label, statusklasse en de korte vorm voor een smal scherm. */
const STATUS: Record<TeamStafControle["rijen"][number]["status"], [string, string, string]> = {
  bestaand_staflid: ["Bestaand staflid", "lhv-status--succes", "Staflid"],
  nieuwe_uitnodiging: ["Nieuwe uitnodiging", "lhv-status--aandacht", "Nieuw"],
  heeft_rol_al: ["Heeft deze rol al", "", "Heeft rol al"],
};

const START_RIJEN = 4;
const beginRijen = () => Array.from({ length: START_RIJEN }, legeStafregel);

/** Rijen met een lege rij erachter, zodat er altijd een plek is voor de volgende persoon. */
function metLegeRij(rijen: Stafregel[]): Stafregel[] {
  const laatste = rijen[rijen.length - 1];
  if (rijen.length < MAX_STAF_PER_KEER && (!laatste || !isLegeStafregel(laatste))) return [...rijen, legeStafregel()];
  return rijen;
}

/** Van huidige staf van een ander team naar rijen in de tabel. */
function rijenUitStaf(staf: Teamstaflid[]): Stafregel[] {
  return staf.map((s) => ({ ...legeStafregel(), staflidId: s.staflidId, naam: stafnaam(s), email: s.email ?? "", rol: s.rol }));
}

export function TeamStaf() {
  const { teamId = "" } = useParams();
  const link = useBeheerLink();
  const navigate = useNavigate();
  const teams = useTeams("actief");

  const kiesTeam = (id: string) => void navigate(link(id ? `/beheer/staf/team/${id}` : "/beheer/staf/team"), { replace: true });
  const teamlijst = teams.data?.items ?? [];

  return (
    <div className="lhv-teamformulier lhv-teamstaf">
      <Formulierkop kicker="06 · Staf · Staf voor een team" titel="Staf instellen" terug={teamId ? `/beheer/teams/${teamId}/staf` : "/beheer/staf"} />
      {teams.isError ? (
        <LaadFout opnieuw={() => void teams.refetch()} />
      ) : teams.isPending ? (
        <SkeletBlok regels={6} />
      ) : (
        <>
          <div style={{ maxWidth: 320 }}>
            <KeuzeVeld
              label="Team"
              waarde={teamId}
              opties={[{ waarde: "", label: "Kies een team" }, ...teamlijst.map((t) => ({ waarde: t.id, label: t.naam }))]}
              bijWijzigen={kiesTeam}
            />
          </div>
          {teamId ? (
            <Invoer key={teamId} teamId={teamId} teamlijst={teamlijst} />
          ) : (
            <p className="lhv-hint" style={{ margin: 0 }}>
              <IconInfoCircle {...ICOON} />
              <span>Kies het team waarvan je de staf wilt instellen.</span>
            </p>
          )}
        </>
      )}
    </div>
  );
}

function Invoer({ teamId, teamlijst }: { teamId: string; teamlijst: { id: string; naam: string }[] }) {
  const { pad, clubId } = useClubpad();
  const { seizoen, seizoenen } = useBeheer();
  const link = useBeheerLink();
  const navigate = useNavigate();
  const toast = useToast();
  const meldFout = useMeldFout();
  const bijgewerkt = useTeamBijgewerkt();
  const team = useTeam(teamId);
  const staf = useStaf();
  const tabel = useRef<HTMLTableElement>(null);

  const [rijen, setRijen] = useState<Stafregel[]>(beginRijen);
  const [intrekken, setIntrekken] = useState<Set<string>>(new Set());
  const [geprobeerd, setGeprobeerd] = useState(false);
  const [focusRij, setFocusRij] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [klaar, setKlaar] = useState(false);

  const bekend = useMemo(() => (staf.data?.items ?? []).map((s) => ({ id: s.id, email: s.email, naam: stafnaam(s) })), [staf.data]);
  const fouten = rijen.map((r) => stafregelFout(r, rijen));
  const geldig = rijen.map((r, i) => (!isLegeStafregel(r) && !fouten[i] ? i : -1)).filter((i) => i >= 0);
  const onvolledig = rijen.filter((r, i) => !isLegeStafregel(r) && fouten[i]).length;
  const invoer = { rijen: geldig.map((i) => stafregelNaarInvoer(rijen[i]!)), intrekken: [...intrekken] };
  const sleutel = JSON.stringify(invoer);
  const iets = invoer.rijen.length > 0 || invoer.intrekken.length > 0;

  // Controle bij de API, even na de laatste wijziging; er wordt niets vastgelegd.
  const [uitgesteld, setUitgesteld] = useState(sleutel);
  useEffect(() => {
    const t = setTimeout(() => setUitgesteld(sleutel), 350);
    return () => clearTimeout(t);
  }, [sleutel]);
  const controle = useQuery({
    queryKey: ["teamstaf-controle", clubId, teamId, uitgesteld],
    queryFn: () => api<TeamStafControle>(pad(`/teams/${teamId}/staf/controle`), { body: JSON.parse(uitgesteld) }),
    enabled: iets && uitgesteld === sleutel,
    placeholderData: (vorig) => vorig,
    retry: false,
  });
  const actueel = iets && uitgesteld === sleutel && !controle.isPlaceholderData ? controle.data : undefined;
  const statusVan = (i: number) => {
    const n = geldig.indexOf(i);
    return n >= 0 ? actueel?.rijen[n] : undefined;
  };
  const overgeslagen = actueel?.rijen.filter((r) => r.status === "heeft_rol_al").length ?? 0;
  const serverFout = controle.error instanceof ApiFout ? controle.error : null;

  const zet = (i: number, w: Partial<Stafregel>) => setRijen((x) => metLegeRij(x.map((r, j) => (j === i ? { ...r, ...w } : r))));
  const vul = (nieuw: Stafregel[]) => {
    setRijen((x) => {
      const gevuld = x.filter((r) => !isLegeStafregel(r));
      return metLegeRij([...gevuld, ...nieuw].slice(0, MAX_STAF_PER_KEER));
    });
  };

  // Snel vullen: zelfde team vorig seizoen, of een ander team uit dit seizoen.
  const vorigSeizoen = useMemo(
    () => [...seizoenen].filter((s) => seizoen && s.startdatum < seizoen.startdatum).sort((a, b) => b.startdatum.localeCompare(a.startdatum))[0] ?? null,
    [seizoenen, seizoen],
  );
  const vorigeTeams = useQuery({
    queryKey: ["teams", clubId, vorigSeizoen?.id, "actief"],
    queryFn: () => api<{ items: { id: string; naam: string }[] }>(pad(`/teams?status=actief&seizoen=${vorigSeizoen!.id}`)),
    enabled: !!vorigSeizoen && !!team.data,
  });
  const vorigTeam = vorigeTeams.data?.items.find((t) => t.naam === team.data?.naam) ?? null;
  const overnemen = useMutation({
    mutationFn: (id: string) => api<TeamDetail>(pad(`/teams/${id}`)),
    onSuccess: (t) => {
      if (t.staf.length === 0) toast(`${t.naam} heeft geen staf om over te nemen`);
      else vul(rijenUitStaf(t.staf));
    },
    onError: meldFout,
  });

  const versturen = useMutation({
    mutationFn: () => api<Antwoord>(pad(`/teams/${teamId}/staf`), { methode: "PUT", body: invoer }),
    onSuccess: (d) => {
      bijgewerkt(d.team);
      toast(`Staf van ${d.team.naam} bijgewerkt`);
      setKlaar(true);
    },
    onError: meldFout,
  });
  useEffect(() => {
    if (klaar) void navigate(link(`/beheer/teams/${teamId}/staf`));
  }, [klaar]);

  const volgende = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    setOpen(null);
    const velden = [...(tabel.current?.querySelectorAll<HTMLElement>("[data-cel]") ?? [])];
    velden[velden.indexOf(e.currentTarget) + 1]?.focus();
  };
  const plak = (i: number) => (e: React.ClipboardEvent) => {
    const tekst = e.clipboardData.getData("text/plain");
    if (!/[\t\n]/.test(tekst.replace(/\n$/, ""))) return;
    e.preventDefault();
    setRijen((x) => metLegeRij(plakStaf(x, i, tekst, bekend, MAX_STAF_PER_KEER)));
  };

  if (team.isError) return <LaadFout opnieuw={() => void team.refetch()} />;
  if (team.isPending) return <SkeletBlok regels={6} />;
  const t = team.data;
  const gewijzigd = rijen.some((r) => !isLegeStafregel(r)) || intrekken.size > 0;
  const voorbereiding = actueel?.seizoenInVoorbereiding ?? seizoen?.status === "in_voorbereiding";

  return (
    <>
      <Onopgeslagen gewijzigd={gewijzigd && !klaar} />
      <div className="lhv-teamstaf__vullen">
        {vorigTeam && vorigSeizoen && (
          <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" disabled={overnemen.isPending} onClick={() => overnemen.mutate(vorigTeam.id)}>
            <IconHistory {...ICOON} />
            Staf overnemen van {vorigTeam.naam} ({vorigSeizoen.naam})
          </button>
        )}
        <Keuzemenu
          knopKlasse="lhv-knop lhv-knop--secundair lhv-knop--klein"
          knop={
            <>
              <IconCopy {...ICOON} />
              Kopiëren van ander team
            </>
          }
        >
          {(sluit) =>
            teamlijst
              .filter((x) => x.id !== teamId)
              .map((x) => (
                <button key={x.id} type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), overnemen.mutate(x.id))}>
                  {x.naam}
                </button>
              ))
          }
        </Keuzemenu>
      </div>

      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <h2 className="lhv-sectie__titel">Huidige staf</h2>
        </div>
        {t.staf.length === 0 ? (
          <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>{t.naam} heeft nog geen staf.</p>
        ) : (
          <ul className="lhv-huidigestaf">
            {t.staf.map((s) => {
              const weg = intrekken.has(s.stafrolId);
              const wissel = () =>
                setIntrekken((x) => {
                  const n = new Set(x);
                  if (weg) n.delete(s.stafrolId);
                  else n.add(s.stafrolId);
                  return n;
                });
              return (
                <li key={s.stafrolId} className={weg ? "lhv-huidigestaf--weg" : undefined}>
                  <span className="lhv-huidigestaf__naam">{stafnaam(s)}</span>
                  <span className="lhv-huidigestaf__rol">{TEAMROL_LABEL[s.rol]}</span>
                  {weg ? (
                    <>
                      <span className="lhv-status lhv-status--fout">Wordt ingetrokken</span>
                      <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={wissel}>
                        <IconArrowBackUp {...ICOON} />
                        Ongedaan maken
                      </button>
                    </>
                  ) : (
                    <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={wissel} aria-label={`${TEAMROL_LABEL[s.rol]} ${stafnaam(s)} intrekken`}>
                      Intrekken
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <h2 className="lhv-sectie__titel">Toevoegen</h2>
        </div>
        <div style={{ overflowX: "auto", paddingBottom: open !== null ? 220 : 0 }}>
          <table className="lhv-invoertabel lhv-stafinvoer" ref={tabel}>
            <thead>
              <tr>
                <th style={{ width: 36 }}>#</th>
                <th>
                  Persoon · naam of e-mailadres<b aria-hidden="true"> *</b>
                </th>
                <th>Voornaam</th>
                <th>Achternaam</th>
                <th>
                  Rol<b aria-hidden="true"> *</b>
                </th>
                <th>Status</th>
                <th style={{ width: 44 }}>
                  <span className="lhv-visueel-verborgen">Verwijderen</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rijen.map((r, i) => {
                const fout = fouten[i];
                const toon = !!fout && (geprobeerd || (focusRij !== null && focusRij !== i));
                const serverveld = (v: string) => serverFout?.veld(`rijen.${geldig.indexOf(i)}.${v}`);
                const melding = toon ? fout : geldig.includes(i) ? (serverveld("staflidId") ?? serverveld("rol") ?? serverveld("voornaam") ?? serverveld("achternaam") ?? null) : null;
                const status = statusVan(i);
                const nieuw = !r.staflidId;
                const persoonFout = toon && (fout?.startsWith("Kies een staflid") || fout?.includes("e-mailadres") || fout?.startsWith("Deze persoon"));
                const gemeen = {
                  "data-cel": true,
                  onKeyDown: volgende,
                  onFocus: () => setFocusRij(i),
                  onPaste: plak(i),
                };
                return [
                  <tr key={r.sleutel}>
                    <td>
                      <span className="lhv-rijnr">{i + 1}</span>
                    </td>
                    <td className="lhv-invoer--persoon">
                      <Persoonveld
                        regel={r}
                        nr={i + 1}
                        fout={!!persoonFout}
                        open={open === i}
                        bijOpen={(o) => setOpen(o ? i : null)}
                        staf={staf.data?.items ?? []}
                        bijWijzigen={(w) => zet(i, w)}
                        gemeen={gemeen}
                      />
                    </td>
                    <td className="lhv-invoer--voornaam">
                      {nieuw ? (
                        <input
                          className={`lhv-cel lhv-celinvoer${toon && fout?.startsWith("Vul voornaam") && !r.voornaam.trim() ? " lhv-cel--fout" : ""}`}
                          aria-label={`Voornaam, rij ${i + 1}`}
                          maxLength={40}
                          autoComplete="off"
                          value={r.voornaam}
                          onChange={(e) => zet(i, { voornaam: e.target.value })}
                          {...gemeen}
                        />
                      ) : (
                        <span className="lhv-cel--vast">—</span>
                      )}
                    </td>
                    <td className="lhv-invoer--achternaam">
                      {nieuw ? (
                        <input
                          className={`lhv-cel lhv-celinvoer${toon && fout?.startsWith("Vul voornaam") && !r.achternaam.trim() ? " lhv-cel--fout" : ""}`}
                          aria-label={`Achternaam, rij ${i + 1}`}
                          maxLength={60}
                          autoComplete="off"
                          value={r.achternaam}
                          onChange={(e) => zet(i, { achternaam: e.target.value })}
                          {...gemeen}
                        />
                      ) : (
                        <span className="lhv-cel--vast">—</span>
                      )}
                    </td>
                    <td className="lhv-invoer--rol">
                      <select
                        className={`lhv-cel lhv-celinvoer${toon && fout === "Kies een rol" ? " lhv-cel--fout" : ""}`}
                        aria-label={`Rol, rij ${i + 1}`}
                        value={r.rol}
                        onChange={(e) => zet(i, { rol: e.target.value as Teamrol | "" })}
                        {...gemeen}
                      >
                        <option value="">—</option>
                        {ROL_OPTIES.map((o) => (
                          <option key={o.waarde} value={o.waarde}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="lhv-invoer--status">
                      {status && (
                        <span className={`lhv-status ${STATUS[status.status][1]}`} title={STATUS[status.status][0]}>
                          <span className="lhv-alleen-breed">{STATUS[status.status][0]}</span>
                          <span className="lhv-alleen-smal" aria-hidden="true">
                            {STATUS[status.status][2]}
                          </span>
                        </span>
                      )}
                    </td>
                    <td>
                      {!isLegeStafregel(r) && (
                        <button
                          type="button"
                          className="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon"
                          aria-label={`Rij ${i + 1} verwijderen`}
                          title="Rij verwijderen"
                          onClick={() => setRijen((x) => metLegeRij(x.length > 1 ? x.filter((_, j) => j !== i) : [legeStafregel()]))}
                        >
                          <IconX {...ICOON} />
                        </button>
                      )}
                    </td>
                  </tr>,
                  melding && (
                    <tr key={`${r.sleutel}-melding`}>
                      <td />
                      <td colSpan={6}>
                        <div className="lhv-rijmelding lhv-rijmelding--fout">
                          <IconAlertCircle {...ICOON} size={16} />
                          {melding}
                        </div>
                      </td>
                    </tr>
                  ),
                ];
              })}
            </tbody>
          </table>
        </div>
        <div className="lhv-hint">
          <IconInfoCircle {...ICOON} />
          <span>
            Tip: plak kolommen uit een spreadsheet (e-mailadres, voornaam, achternaam, rol) in de eerste cel; een bekend e-mailadres wordt meteen het bestaande staflid. Maximaal{" "}
            {MAX_STAF_PER_KEER} rijen per keer.
          </span>
        </div>
        {actueel?.geenCoach && (
          <div className="lhv-hint lhv-hint--aandacht">
            <IconInfoCircle {...ICOON} />
            <span>{t.naam} heeft nog geen coach. Je kunt toch doorgaan.</span>
          </div>
        )}
        {voorbereiding && (
          <div className="lhv-hint">
            <IconInfoCircle {...ICOON} />
            <span>Seizoen {seizoen?.naam} is in voorbereiding: de rollen worden vastgelegd en de uitnodigingen gaan pas weg bij het activeren van het seizoen.</span>
          </div>
        )}
      </section>

      <div className="lhv-balk lhv-wizardbalk">
        <span className="lhv-mono lhv-balk__tekst" style={{ flex: 1 }}>
          {[
            ...(actueel ? samenvattingTekst(actueel.samenvatting).map((s, n) => <span key={`s${n}`}>{s}</span>) : []),
            overgeslagen > 0 && (
              <span key="o" style={{ color: "var(--inkt-zacht)" }}>
                {overgeslagen === 1 ? "1 regel overgeslagen" : `${overgeslagen} regels overgeslagen`}
              </span>
            ),
            onvolledig > 0 && (
              <span key="f" style={{ color: "var(--fout-tekst)" }}>
                {onvolledig === 1 ? "1 rij onvolledig" : `${onvolledig} rijen onvolledig`}
              </span>
            ),
          ]
            .filter(Boolean)
            .flatMap((x, n) => (n ? [<span key={`t${n}`}> · </span>, x] : [x]))}
        </span>
        <button
          type="button"
          className="lhv-knop lhv-knop--primair"
          disabled={!iets || versturen.isPending || !actueel || (actueel.samenvatting.rollen + actueel.samenvatting.uitnodigingen + actueel.samenvatting.ingetrokken === 0)}
          onClick={() => {
            setGeprobeerd(true);
            if (onvolledig > 0) return;
            versturen.mutate();
          }}
        >
          <IconUserPlus {...ICOON} />
          Toekennen en versturen
        </button>
      </div>
    </>
  );
}

/**
 * Persoon: zoeken in de bestaande staf op naam of e-mailadres, of een nieuw e-mailadres. Na het kiezen
 * staat de naam van het staflid in het veld; verder typen maakt er weer een zoekopdracht van.
 */
function Persoonveld({
  regel,
  nr,
  fout,
  open,
  bijOpen,
  staf,
  bijWijzigen,
  gemeen,
}: {
  regel: Stafregel;
  nr: number;
  fout: boolean;
  open: boolean;
  bijOpen: (open: boolean) => void;
  staf: StafRij[];
  bijWijzigen: (w: Partial<Stafregel>) => void;
  gemeen: { "data-cel": boolean; onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void; onFocus: () => void; onPaste: (e: React.ClipboardEvent) => void };
}) {
  const waarde = regel.staflidId ? regel.naam : regel.email;
  const treffers = useMemo(() => (regel.staflidId || regel.email.trim().length < 2 ? [] : staf.filter((s) => staftreffer(s, regel.email)).slice(0, 6)), [staf, regel.email, regel.staflidId]);
  const lijstId = `persoon-${regel.sleutel}`;
  const kies = (s: (typeof staf)[number]) => {
    bijWijzigen({ staflidId: s.id, naam: stafnaam(s), email: s.email, voornaam: "", achternaam: "" });
    bijOpen(false);
  };
  return (
    <div className="lhv-stafzoek">
      <input
        className={`lhv-cel lhv-celinvoer${fout ? " lhv-cel--fout" : ""}${regel.staflidId ? " lhv-cel--gekozen" : ""}`}
        aria-label={`Persoon, rij ${nr}`}
        role="combobox"
        aria-expanded={open && treffers.length > 0}
        aria-controls={lijstId}
        aria-autocomplete="list"
        autoComplete="off"
        value={waarde}
        placeholder={nr === 1 ? "Naam of e-mailadres" : undefined}
        onChange={(e) => {
          bijWijzigen({ staflidId: null, naam: "", email: e.target.value });
          bijOpen(true);
        }}
        onBlur={() => setTimeout(() => bijOpen(false), 150)}
        {...gemeen}
        onKeyDown={(e) => {
          if (e.key === "Enter" && open && treffers[0]) {
            e.preventDefault();
            kies(treffers[0]);
            return;
          }
          if (e.key === "Escape") bijOpen(false);
          gemeen.onKeyDown(e);
        }}
      />
      {open && treffers.length > 0 && (
        <ul className="lhv-stafzoek__lijst" role="listbox" id={lijstId} aria-label="Gevonden stafleden">
          {treffers.map((s) => (
            <li key={s.id} role="option" aria-selected={false}>
              <button type="button" className="lhv-stafzoek__optie" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => kies(s)}>
                <span style={{ display: "flex", flexDirection: "column" }}>
                  <span style={{ fontWeight: 500 }}>{stafnaam(s)}</span>
                  <span className="lhv-persoon__meta">{s.email}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
