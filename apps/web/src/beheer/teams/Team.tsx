/**
 * S12 Teamdetail: kop met spelvorm en tellers, signalen als banner, en de tabbladen Selectie, Staf en
 * Trainingen. Een gearchiveerd team is alleen-lezen met Herstellen; een afgesloten seizoen ook.
 * De technisch coördinator mag spelers toevoegen en verplaatsen, maar geen staf, trainingen of archiveren.
 */
import {
  DEELVELD,
  TEAMROL_LABEL,
  type accommodatie,
  type herstellenAntwoord,
  type selectieAntwoord,
  type TeamDetail,
} from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  IconAlertTriangle,
  IconArchive,
  IconArrowsExchange,
  IconChevronLeft,
  IconDots,
  IconPencil,
  IconPlus,
  IconTrash,
  IconUser,
  IconUserMinus,
  IconUserPlus,
  IconUsers,
  IconHash,
  IconX,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, useParams } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { LaadFout, LegeStaat } from "../../componenten/blok";
import { ICOON, KeuzeVeld } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { initialen } from "../../componenten/club";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { Archiveren } from "./Archiveren";
import { useTeam, useTeamBijgewerkt, useTeams } from "./gegevens";
import { conflictTekst, DAG_LANG, dagnaam, kopregel, opRugnummer, rugnummerBezet, tekortTekst, veldTekst, volledigeNaam, type Selectiespeler } from "./regels";
import { SpelersToevoegen } from "./SpelersKiezen";

type Accommodatie = z.infer<typeof accommodatie>;
type SelectieAntwoord = z.infer<typeof selectieAntwoord>;
type HerstellenAntwoord = z.infer<typeof herstellenAntwoord>;

const TABS = ["selectie", "staf", "trainingen"] as const;
type Tab = (typeof TABS)[number];

const POSITIE_LABEL = { keeper: "Keeper", verdediger: "Verdediger", middenvelder: "Middenvelder", aanvaller: "Aanvaller" } as const;
const VOET_LABEL = { links: "Links", rechts: "Rechts", beide: "Beide" } as const;
const BESCHIKBAAR = {
  beschikbaar: ["Beschikbaar", " lhv-status--succes"],
  geblesseerd: ["Geblesseerd", " lhv-status--aandacht"],
  geschorst: ["Geschorst", " lhv-status--fout"],
  afwezig: ["Afwezig", ""],
} as const;
const STAFSTATUS = {
  actief: ["Actief", " lhv-status--succes"],
  gepland: ["Gepland", ""],
  verstuurd: ["Uitgenodigd", " lhv-status--aandacht"],
  geaccepteerd: ["Actief", " lhv-status--succes"],
  verlopen: ["Verlopen", " lhv-status--fout"],
  ingetrokken: ["Ingetrokken", ""],
  geen_uitnodiging: ["Geen account", ""],
} as const;

export function Team() {
  const { teamId = "", tab } = useParams();
  const q = useTeam(teamId);
  const link = useBeheerLink();
  if (tab && !(TABS as readonly string[]).includes(tab)) return <NietGevonden />;
  if (!tab) return <Navigate to={link(`/beheer/teams/${teamId}/selectie`)} replace />;
  if (q.isError) return (q.error as ApiFout).status === 404 ? <NietGevonden /> : <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;
  return <TeamScherm team={q.data} tab={tab as Tab} />;
}

function TeamScherm({ team, tab }: { team: TeamDetail; tab: Tab }) {
  const { mag, alleenLezen } = useBeheer();
  const link = useBeheerLink();
  const gearchiveerd = team.status === "gearchiveerd";
  const beheren = mag("team.beheren") === "ja" && !alleenLezen;
  const koppelen = mag("speler.koppelen") !== "nee" && mag("speler.koppelen") !== "niet_in_versie" && !alleenLezen && !gearchiveerd;
  const [archiveren, setArchiveren] = useState(false);
  const [toevoegen, setToevoegen] = useState(false);
  const tekort = tekortTekst(team);
  const geenCoach = team.signalen.includes("geen_coach");
  const aantal = { selectie: team.aantalVast + team.aantalInvallers, staf: team.staf.length, trainingen: team.trainingen.length };

  return (
    <>
      <header className="lhv-teamkop">
        <Link className="lhv-teamkop__terug" to={link(gearchiveerd ? "/beheer/teams/gearchiveerd" : "/beheer/teams")}>
          <IconChevronLeft size={14} stroke={1.5} aria-hidden="true" />
          Teams
        </Link>
        <div className="lhv-teamkop__rij">
          <div style={{ minWidth: 0 }}>
            <h1 className="lhv-teamkop__naam">{team.naam}</h1>
            <div className="lhv-teamkop__meta">
              {kopregel(team).map((d) => (
                <span key={d}>{d}</span>
              ))}
              {team.spelvormAfwijkend && <span className="lhv-label-afwijkend" style={{ marginLeft: 0 }}>Afwijkend</span>}
            </div>
          </div>
          <div className="lhv-teamkop__tellers">
            <div className="lhv-teamkop__teller">
              <strong>{team.aantalVast}</strong>
              <span>Vast</span>
            </div>
            <div className="lhv-teamkop__teller">
              <strong>{team.aantalInvallers}</strong>
              <span>Invallers</span>
            </div>
            <div className="lhv-teamkop__teller">
              <strong>{team.aantalStaf}</strong>
              <span>Staf</span>
            </div>
          </div>
          {beheren && !gearchiveerd && (
            <div style={{ display: "flex", gap: "var(--ruimte-2)" }}>
              <Link className="lhv-knop lhv-knop--secundair lhv-knop--klein" to={link(`/beheer/teams/${team.id}/bewerken`)}>
                <IconPencil {...ICOON} />
                Bewerken
              </Link>
              <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--secundair lhv-knop--klein lhv-knop--icoon" knopLabel="Meer" knop={<IconDots {...ICOON} />}>
                {(sluit) => (
                  <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), setArchiveren(true))}>
                    <IconArchive {...ICOON} />
                    Archiveren
                  </button>
                )}
              </Keuzemenu>
            </div>
          )}
        </div>
      </header>

      <div className="lhv-teamromp">
        {gearchiveerd && <Gearchiveerd team={team} herstellen={beheren} />}
        {!gearchiveerd && geenCoach && (
          <div className="lhv-teambanner">
            <span className="lhv-signaal__stip" aria-hidden="true" />
            <span>Dit team heeft nog geen coach.</span>
            {beheren && (
              <Link className="lhv-knop lhv-knop--primair lhv-knop--klein" to={link(`/beheer/staf/team/${team.id}`)}>
                Staf instellen
              </Link>
            )}
          </div>
        )}
        {!gearchiveerd && tekort && (
          <div className="lhv-teambanner">
            <span className="lhv-signaal__stip" aria-hidden="true" />
            <span>{tekort}</span>
            {koppelen && (
              <button type="button" className="lhv-knop lhv-knop--primair lhv-knop--klein" onClick={() => setToevoegen(true)}>
                Spelers toevoegen
              </button>
            )}
          </div>
        )}

        <nav className="lhv-tabbladen" aria-label={`Onderdelen van ${team.naam}`}>
          {TABS.map((t) => (
            <NavLink key={t} to={link(`/beheer/teams/${team.id}/${t}`)} className="lhv-tabblad">
              {t === "selectie" ? "Selectie" : t === "staf" ? "Staf" : "Trainingen"}
              {!gearchiveerd && ` · ${aantal[t]}`}
            </NavLink>
          ))}
        </nav>

        {tab === "selectie" && <Selectie team={team} kan={koppelen} toevoegen={() => setToevoegen(true)} />}
        {tab === "staf" && <Staf team={team} beheren={beheren && !gearchiveerd} />}
        {tab === "trainingen" && <Trainingen key={team.versie} team={team} beheren={beheren && !gearchiveerd} />}
      </div>

      {archiveren && <Archiveren teamId={team.id} kicker={`${team.naam} · Meer`} bijSluiten={() => setArchiveren(false)} />}
      {toevoegen && (
        <SpelersToevoegen
          team={team}
          bezet={[...team.selectie.vast, ...team.selectie.invallers].map((s) => s.rugnummer).filter((n): n is number => n !== null)}
          bijSluiten={() => setToevoegen(false)}
        />
      )}
    </>
  );
}

// --- Gearchiveerd ----------------------------------------------------------------------------------

function Gearchiveerd({ team, herstellen }: { team: TeamDetail; herstellen: boolean }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useTeamBijgewerkt();
  const meld = useMeldFout(["team", clubId, team.id]);
  const [nietTerug, setNietTerug] = useState<HerstellenAntwoord["nietTerug"] | null>(null);
  const m = useMutation({
    mutationFn: () => api<HerstellenAntwoord>(pad(`/teams/${team.id}/herstellen`), { body: { versie: team.versie } }),
    onSuccess: (a) => {
      bijgewerkt(a.team);
      toast(`${a.team.naam} hersteld`);
      if (a.nietTerug.length) setNietTerug(a.nietTerug);
    },
    onError: meld,
  });
  return (
    <>
      <div className="lhv-banner lhv-banner--alleenlezen lhv-teambanner">
        <IconArchive {...ICOON} />
        <span className="lhv-mono lhv-banner__soort">Gearchiveerd</span>
        <span>Dit team is gearchiveerd. Alleen lezen.</span>
        {herstellen && (
          <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein lhv-alleenlezen-knop" disabled={m.isPending} onClick={() => m.mutate()}>
            Herstellen
          </button>
        )}
      </div>
      {nietTerug && (
        <Venster
          kicker={`${team.naam} · Herstellen`}
          titel="Niet iedereen komt terug"
          bijSluiten={() => setNietTerug(null)}
          voet={
            <button type="button" className="lhv-knop lhv-knop--primair" onClick={() => setNietTerug(null)}>
              Sluiten
            </button>
          }
        >
          <p style={{ margin: 0 }}>
            {nietTerug.filter((n) => n.reden === "vast_elders").length > 0 &&
              `${nietTerug.filter((n) => n.reden === "vast_elders").length} spelers spelen intussen vast in een ander team. `}
            {nietTerug.filter((n) => n.reden === "niet_actief").length > 0 &&
              `${nietTerug.filter((n) => n.reden === "niet_actief").length} spelers zijn niet meer actief. `}
            Zij komen niet terug in {team.naam}; voeg ze zo nodig zelf toe via Spelers toevoegen. De vaste trainingen stel je opnieuw in.
          </p>
        </Venster>
      )}
    </>
  );
}

// --- Selectie --------------------------------------------------------------------------------------

function Selectie({ team, kan, toevoegen }: { team: TeamDetail; kan: boolean; toevoegen: () => void }) {
  const link = useBeheerLink();
  const [gekozen, setGekozen] = useState<Set<string>>(new Set());
  const [uitTeam, setUitTeam] = useState<Selectiespeler[] | null>(null);
  const [verplaatsen, setVerplaatsen] = useState<Selectiespeler[] | null>(null);
  const alle = [...team.selectie.vast, ...team.selectie.invallers];
  const kies = (id: string, aan: boolean) => setGekozen((g) => (aan ? new Set([...g, id]) : new Set([...g].filter((x) => x !== id))));
  const keuze = alle.filter((s) => gekozen.has(s.spelerId));

  if (alle.length === 0) {
    return team.status === "gearchiveerd" ? (
      <LegeStaat icoon={<IconUsers {...ICOON} />} titel="Geen spelers meer in dit team" acties={
        <Link className="lhv-knop lhv-knop--secundair" to={link("/beheer/spelers?filter=zonder_team")}>
          Naar Zonder team
        </Link>
      }>
        De spelers van {team.naam} staan bij Spelers › Zonder team, of in een ander team.
      </LegeStaat>
    ) : (
      <LegeStaat
        icoon={<IconUsers {...ICOON} />}
        titel="Nog geen spelers"
        acties={
          kan && (
            <button type="button" className="lhv-knop lhv-knop--primair" onClick={toevoegen}>
              <IconPlus {...ICOON} />
              Spelers toevoegen
            </button>
          )
        }
      >
        Voeg spelers van de club toe aan {team.naam}, als vaste speler of als invaller.
      </LegeStaat>
    );
  }

  return (
    <div className="lhv-overzicht">
      <div className="lhv-filters" style={{ justifyContent: "space-between" }}>
        {keuze.length > 0 ? (
          <div className="lhv-filters">
            <span className="lhv-mono" style={{ fontSize: 12 }}>
              {keuze.length} gekozen
            </span>
            <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => setVerplaatsen(keuze)}>
              <IconArrowsExchange {...ICOON} />
              Naar ander team
            </button>
            <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => setUitTeam(keuze)}>
              <IconUserMinus {...ICOON} />
              Uit team halen
            </button>
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => setGekozen(new Set())}>
              <IconX {...ICOON} />
              Wis keuze
            </button>
          </div>
        ) : (
          <span className="lhv-persoon__meta">{kan ? "Tik op een rugnummer om het te wijzigen." : ""}</span>
        )}
        {kan && (
          <button type="button" className="lhv-knop lhv-knop--primair lhv-knop--klein" onClick={toevoegen}>
            <IconPlus {...ICOON} />
            Spelers toevoegen
          </button>
        )}
      </div>
      <Selectiegroep titel="Vast" spelers={team.selectie.vast} team={team} kan={kan} gekozen={gekozen} kies={kies} uitTeam={setUitTeam} verplaatsen={setVerplaatsen} />
      {team.selectie.invallers.length > 0 && (
        <Selectiegroep
          titel="Invallers"
          spelers={team.selectie.invallers}
          team={team}
          kan={kan}
          gekozen={gekozen}
          kies={kies}
          uitTeam={setUitTeam}
          verplaatsen={setVerplaatsen}
        />
      )}
      {uitTeam && (
        <UitTeam
          team={team}
          spelers={uitTeam}
          bijSluiten={(klaar) => {
            setUitTeam(null);
            if (klaar) setGekozen(new Set());
          }}
        />
      )}
      {verplaatsen && (
        <Verplaatsen
          team={team}
          spelers={verplaatsen}
          bijSluiten={(klaar) => {
            setVerplaatsen(null);
            if (klaar) setGekozen(new Set());
          }}
        />
      )}
    </div>
  );
}

function Selectiegroep({
  titel,
  spelers,
  team,
  kan,
  gekozen,
  kies,
  uitTeam,
  verplaatsen,
}: {
  titel: string;
  spelers: Selectiespeler[];
  team: TeamDetail;
  kan: boolean;
  gekozen: Set<string>;
  kies: (id: string, aan: boolean) => void;
  uitTeam: (s: Selectiespeler[]) => void;
  verplaatsen: (s: Selectiespeler[]) => void;
}) {
  const link = useBeheerLink();
  const invallers = titel === "Invallers";
  const alle = [...team.selectie.vast, ...team.selectie.invallers];
  return (
    <section>
      <div className="lhv-groeplabel">
        <span>
          {titel} · {spelers.length}
        </span>
        <span>{invallers ? "Vast team" : "Gesorteerd op rugnummer"}</span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="lhv-tabel lhv-tabel--compact lhv-selectietabel">
          <tbody>
            {opRugnummer(spelers).map((s) => {
              const [label, klasse] = BESCHIKBAAR[s.onbeschikbaar?.soort ?? "beschikbaar"];
              const naam = volledigeNaam(s);
              return (
                <tr key={s.spelerId} aria-selected={gekozen.has(s.spelerId) || undefined}>
                  {kan && (
                    <td className="lhv-tabel__vink">
                      <input type="checkbox" aria-label={`Kies ${naam}`} checked={gekozen.has(s.spelerId)} onChange={(e) => kies(s.spelerId, e.target.checked)} />
                    </td>
                  )}
                  <td style={{ width: 72 }}>
                    <Rugnummer team={team} speler={s} kan={kan} selectie={alle} />
                  </td>
                  <td>
                    <Link to={link(`/beheer/spelers/${s.spelerId}`)} style={{ color: "inherit", textDecoration: "none", fontWeight: 500 }}>
                      {naam}
                    </Link>
                  </td>
                  {invallers && <td className="lhv-persoon__meta">{s.vastTeam ? `${s.vastTeam.naam} · vast` : "Geen vast team"}</td>}
                  <td className="lhv-tabel__nummer">{s.geboortejaar}</td>
                  <td className="lhv-breed">{s.voorkeursposities.map((p) => POSITIE_LABEL[p]).join(", ") || "—"}</td>
                  <td className="lhv-breed">{s.voorkeursvoet ? VOET_LABEL[s.voorkeursvoet] : "—"}</td>
                  <td>
                    <span className={`lhv-status${klasse}`}>{label}</span>
                  </td>
                  <td style={{ width: 56, textAlign: "right" }}>{kan && <Spelermenu team={team} speler={s} uitTeam={uitTeam} verplaatsen={verplaatsen} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Rugnummer direct in de rij wijzigen: tik op het vakje, typ, Enter of weg-tikken slaat op. */
function Rugnummer({ team, speler, kan, selectie }: { team: TeamDetail; speler: Selectiespeler; kan: boolean; selectie: Selectiespeler[] }) {
  const [bewerken, setBewerken] = useState(false);
  const [waarde, setWaarde] = useState(speler.rugnummer?.toString() ?? "");
  const opslaan = useSelectieWijzigen(team, speler);
  useEffect(() => setWaarde(speler.rugnummer?.toString() ?? ""), [speler.rugnummer]);
  const nummer = waarde === "" ? null : Number(waarde);
  const bezet = nummer !== null ? rugnummerBezet(nummer, selectie, speler.spelerId) : undefined;
  const klaar = () => {
    if (bezet) return;
    setBewerken(false);
    if (nummer !== speler.rugnummer) opslaan.mutate({ rugnummer: nummer });
  };
  if (!kan) return <span className="lhv-rugcel">{speler.rugnummer ?? "–"}</span>;
  if (!bewerken)
    return (
      <button type="button" className="lhv-rugcel lhv-knop--kaal" style={{ border: "1px solid var(--lijn-sterk)" }} aria-label={`Rugnummer van ${volledigeNaam(speler)}: ${speler.rugnummer ?? "geen"}. Wijzigen`} onClick={() => setBewerken(true)}>
        {speler.rugnummer ?? "–"}
      </button>
    );
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <input
        autoFocus
        className={`lhv-cel lhv-rugcel${bezet ? " lhv-cel--fout" : ""}`}
        inputMode="numeric"
        aria-label={`Rugnummer van ${volledigeNaam(speler)}`}
        aria-invalid={!!bezet || undefined}
        value={waarde}
        onChange={(e) => setWaarde(e.target.value.replace(/\D/g, "").slice(0, 2).replace(/^0+/, ""))}
        onBlur={klaar}
        onKeyDown={(e) => {
          if (e.key === "Enter") klaar();
          if (e.key === "Escape") {
            setWaarde(speler.rugnummer?.toString() ?? "");
            setBewerken(false);
          }
        }}
      />
      {bezet && (
        <span className="lhv-rijmelding lhv-rijmelding--fout lhv-rugmelding" role="alert">
          {nummer} is al van {volledigeNaam(bezet)}
        </span>
      )}
    </span>
  );
}

function useSelectieWijzigen(team: TeamDetail, speler: Selectiespeler) {
  const { pad, clubId } = useClubpad();
  const bijgewerkt = useTeamBijgewerkt();
  const toast = useToast();
  const meld = useMeldFout(["team", clubId, team.id]);
  return useMutation({
    mutationFn: (w: { type?: "vast" | "invaller"; rugnummer?: number | null }) =>
      api<SelectieAntwoord>(pad(`/teams/${team.id}/spelers/${speler.spelerId}`), { methode: "PATCH", body: { versie: speler.versie, ...w } }),
    onSuccess: (a, w) => {
      bijgewerkt(a.team);
      if (w.type) toast(`${volledigeNaam(speler)} is nu ${w.type === "vast" ? "vaste speler" : "invaller"} in ${team.naam}`);
    },
    onError: meld,
  });
}

function Spelermenu({
  team,
  speler,
  uitTeam,
  verplaatsen,
}: {
  team: TeamDetail;
  speler: Selectiespeler;
  uitTeam: (s: Selectiespeler[]) => void;
  verplaatsen: (s: Selectiespeler[]) => void;
}) {
  const wijzig = useSelectieWijzigen(team, speler);
  const vast = speler.type === "vast";
  return (
    <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon" knopLabel={`Acties voor ${volledigeNaam(speler)}`} knop={<IconDots {...ICOON} />}>
      {(sluit) => (
        <>
          <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), wijzig.mutate({ type: vast ? "invaller" : "vast" }))}>
            <IconHash {...ICOON} />
            {vast ? "Maak invaller" : "Maak vaste speler"}
          </button>
          <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), verplaatsen([speler]))}>
            <IconArrowsExchange {...ICOON} />
            Naar ander team
          </button>
          <div className="lhv-menu__scheiding" />
          <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), uitTeam([speler]))}>
            <IconUserMinus {...ICOON} />
            Uit team halen
          </button>
        </>
      )}
    </Keuzemenu>
  );
}

function UitTeam({ team, spelers, bijSluiten }: { team: TeamDetail; spelers: Selectiespeler[]; bijSluiten: (klaar: boolean) => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useTeamBijgewerkt();
  const meld = useMeldFout(["team", clubId, team.id]);
  const m = useMutation({
    mutationFn: () => api<TeamDetail>(pad(`/teams/${team.id}/spelers/uit-team`), { body: { spelerIds: spelers.map((s) => s.spelerId) } }),
    onSuccess: (t) => {
      bijgewerkt(t);
      toast(spelers.length === 1 ? `${volledigeNaam(spelers[0]!)} uit ${team.naam} gehaald` : `${spelers.length} spelers uit ${team.naam} gehaald`);
      bijSluiten(true);
    },
    onError: meld,
  });
  const een = spelers.length === 1 ? spelers[0]! : null;
  const zonderTeam = spelers.filter((s) => s.type === "vast").length;
  const nummers = spelers.map((s) => s.rugnummer).filter((n): n is number => n !== null);
  return (
    <Venster
      kicker={`${team.naam} · Selectie`}
      titel={een ? `${een.voornaam ?? volledigeNaam(een)} uit ${team.naam} halen?` : `${spelers.length} spelers uit ${team.naam} halen?`}
      bijSluiten={() => bijSluiten(false)}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => bijSluiten(false)}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={m.isPending} onClick={() => m.mutate()}>
            Uit team halen
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        {een ? `${volledigeNaam(een)} blijft` : "Ze blijven"} speler van de club. De gegevens en historie blijven bewaard.
      </p>
      <ul className="lhv-gevolgen" style={{ marginTop: "var(--ruimte-3)" }}>
        {zonderTeam > 0 && (
          <li>
            <IconUserMinus {...ICOON} />
            <span>
              {een ? `${een.voornaam ?? volledigeNaam(een)} heeft geen ander vast team en wordt ` : `${zonderTeam} ${zonderTeam === 1 ? "vaste speler wordt" : "vaste spelers worden"} `}
              <strong>Zonder team</strong>.
            </span>
          </li>
        )}
        {spelers.some((s) => s.type === "invaller") && (
          <li>
            <IconUsers {...ICOON} />
            <span>Invallers blijven in hun eigen vaste team.</span>
          </li>
        )}
        {nummers.length > 0 && (
          <li>
            <IconHash {...ICOON} />
            <span>
              {nummers.length === 1 ? `Rugnummer ${nummers[0]} komt` : `Rugnummers ${nummers.join(", ")} komen`} vrij in {team.naam}.
            </span>
          </li>
        )}
      </ul>
    </Venster>
  );
}

function Verplaatsen({ team, spelers, bijSluiten }: { team: TeamDetail; spelers: Selectiespeler[]; bijSluiten: (klaar: boolean) => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useTeamBijgewerkt();
  const meld = useMeldFout(["team", clubId, team.id]);
  const teams = useTeams("actief");
  const opties = (teams.data?.items ?? []).filter((t) => t.id !== team.id);
  const [naar, setNaar] = useState("");
  const doel = opties.find((t) => t.id === naar);
  const m = useMutation({
    mutationFn: () => api<TeamDetail>(pad(`/teams/${team.id}/spelers/verplaatsen`), { body: { spelerIds: spelers.map((s) => s.spelerId), naarTeamId: naar } }),
    onSuccess: (t) => {
      bijgewerkt(t);
      toast(`${spelers.length === 1 ? volledigeNaam(spelers[0]!) : `${spelers.length} spelers`} naar ${doel?.naam ?? "ander team"}`);
      bijSluiten(true);
    },
    onError: meld,
  });
  return (
    <Venster
      kicker={`${team.naam} · Selectie`}
      titel={spelers.length === 1 ? `${volledigeNaam(spelers[0]!)} naar ander team` : `${spelers.length} spelers naar ander team`}
      bijSluiten={() => bijSluiten(false)}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => bijSluiten(false)}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={!naar || m.isPending} onClick={() => m.mutate()}>
            Verplaatsen
          </button>
        </>
      }
    >
      <KeuzeVeld
        label="Naar team"
        waarde={naar}
        opties={[{ waarde: "", label: "Kies een team" }, ...opties.map((t) => ({ waarde: t.id, label: t.naam }))]}
        bijWijzigen={setNaar}
      />
      <p className="lhv-persoon__meta" style={{ margin: "var(--ruimte-3) 0 0" }}>
        Een vaste speler blijft vast, een invaller blijft invaller. Het rugnummer gaat mee als het daar nog vrij is.
      </p>
    </Venster>
  );
}

// --- Staf ------------------------------------------------------------------------------------------

function Staf({ team, beheren }: { team: TeamDetail; beheren: boolean }) {
  const link = useBeheerLink();
  const [intrekken, setIntrekken] = useState<TeamDetail["staf"][number] | null>(null);
  const verlopen = team.staf.filter((s) => s.status === "verlopen");
  const knop = beheren && (
    <Link className="lhv-knop lhv-knop--secundair lhv-knop--klein" to={link(`/beheer/staf/team/${team.id}`)}>
      <IconUserPlus {...ICOON} />
      Staf instellen
    </Link>
  );
  if (team.staf.length === 0)
    return (
      <LegeStaat icoon={<IconUsers {...ICOON} />} titel="Nog geen staf" acties={knop}>
        {team.status === "gearchiveerd" ? "Bij het archiveren verloor de staf de rol bij dit team." : `Wie begeleidt ${team.naam}? Geef bestaande stafleden een rol of nodig iemand uit.`}
      </LegeStaat>
    );
  return (
    <div className="lhv-overzicht">
      <div className="lhv-filters" style={{ justifyContent: "space-between" }}>
        <span className="lhv-persoon__meta">
          {verlopen.length > 0
            ? `De uitnodiging voor ${verlopen.map((s) => `${volledigeNaam(s)} als ${TEAMROL_LABEL[s.rol].toLowerCase()}`).join(" en ")} is verlopen.`
            : ""}
        </span>
        {knop}
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="lhv-tabel">
          <thead>
            <tr>
              <th>Naam en rol</th>
              <th>Status</th>
              <th>E-mail</th>
              <th>Telefoon</th>
              {beheren && (
                <th style={{ width: 56 }}>
                  <span className="lhv-visueel-verborgen">Acties</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {team.staf.map((s) => {
              const [label, klasse] = STAFSTATUS[s.status];
              const naam = volledigeNaam(s);
              return (
                <tr key={s.stafrolId}>
                  <td>
                    <div className="lhv-persoon">
                      <span className="lhv-avatar" aria-hidden="true">
                        {initialen(naam)}
                      </span>
                      <div>
                        <Link className="lhv-persoon__naam" style={{ color: "inherit", textDecoration: "none" }} to={link(`/beheer/staf/${s.staflidId}`)}>
                          {naam}
                        </Link>
                        <div className="lhv-persoon__meta">{TEAMROL_LABEL[s.rol]}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`lhv-status${klasse}`}>{label}</span>
                  </td>
                  <td>{s.email ?? "—"}</td>
                  <td>{s.telefoon ?? "—"}</td>
                  {beheren && (
                    <td>
                      <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--icoon" knopLabel={`Acties voor ${naam}`} knop={<IconDots {...ICOON} />}>
                        {(sluit) => (
                          <>
                            <Link role="menuitem" className="lhv-menu__item" to={link(`/beheer/staf/team/${team.id}`)} onClick={sluit}>
                              <IconPencil {...ICOON} />
                              Rol wijzigen
                            </Link>
                            <Link role="menuitem" className="lhv-menu__item" to={link(`/beheer/staf/${s.staflidId}`)} onClick={sluit}>
                              <IconUser {...ICOON} />
                              {s.status === "verstuurd" || s.status === "verlopen" ? "Uitnodiging opnieuw versturen" : "Naar staflid"}
                            </Link>
                            <div className="lhv-menu__scheiding" />
                            <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), setIntrekken(s))}>
                              <IconUserMinus {...ICOON} />
                              Rol intrekken
                            </button>
                          </>
                        )}
                      </Keuzemenu>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {intrekken && <RolIntrekken team={team} lid={intrekken} bijSluiten={() => setIntrekken(null)} />}
    </div>
  );
}

/** Rol intrekken vanuit het teamdetail; het intrekken werkt direct (S12). */
function RolIntrekken({ team, lid, bijSluiten }: { team: TeamDetail; lid: TeamDetail["staf"][number]; bijSluiten: () => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useTeamBijgewerkt();
  const meld = useMeldFout(["team", clubId, team.id]);
  const m = useMutation({
    mutationFn: () => api(pad(`/staf/${lid.staflidId}/rollen/${lid.stafrolId}/intrekken`), { methode: "POST" }),
    onSuccess: () => {
      bijgewerkt();
      toast(`Rol ${TEAMROL_LABEL[lid.rol].toLowerCase()} van ${team.naam} ingetrokken`);
      bijSluiten();
    },
    onError: meld,
  });
  return (
    <Venster
      kicker={volledigeNaam(lid)}
      titel={`${TEAMROL_LABEL[lid.rol]} van ${team.naam} intrekken?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={m.isPending} onClick={() => m.mutate()}>
            Rol intrekken
          </button>
        </>
      }
    >
      <p>Het intrekken werkt direct. Wat al is vastgelegd, blijft bewaard met de naam erbij; andere rollen en de clubrol blijven staan.</p>
    </Venster>
  );
}

// --- Trainingen ------------------------------------------------------------------------------------

type Rij = { sleutel: string; dag: number; begintijd: string; eindtijd: string; veld: string };

const naarRij = (t: TeamDetail["trainingen"][number]): Rij => ({
  sleutel: t.id,
  dag: t.dag,
  begintijd: t.begintijd.slice(0, 5),
  eindtijd: t.eindtijd.slice(0, 5),
  veld: t.veldId ? `${t.veldId}|${t.deelveld ?? ""}` : "",
});

function Trainingen({ team, beheren }: { team: TeamDetail; beheren: boolean }) {
  const { pad, clubId } = useClubpad();
  const { mag } = useBeheer();
  const toast = useToast();
  const bijgewerkt = useTeamBijgewerkt();
  const meld = useMeldFout(["team", clubId, team.id]);
  const accommodaties = useQuery({
    queryKey: ["accommodaties", clubId],
    queryFn: () => api<{ items: Accommodatie[] }>(pad("/accommodaties")),
    enabled: beheren && mag("accommodatie.inzien") === "ja",
  });
  const bron = team.trainingen.map(naarRij);
  const [rijen, setRijen] = useState<Rij[]>(bron);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const gewijzigd = JSON.stringify(rijen) !== JSON.stringify(bron);
  const velden = (accommodaties.data?.items ?? [])
    .filter((a) => a.status === "actief")
    .flatMap((a) =>
      a.velden.flatMap((v) => [
        { waarde: `${v.id}|`, label: v.naam },
        ...v.deelvelden.map((d) => ({ waarde: `${v.id}|${d.letter}`, label: veldTekst(v.naam, d.letter) })),
      ]),
    );
  const opslaan = useMutation({
    mutationFn: () =>
      api<TeamDetail>(pad(`/teams/${team.id}/trainingen`), {
        methode: "PUT",
        body: {
          versie: team.versie,
          trainingen: rijen.map((r) => {
            const [veldId = "", deelveld = ""] = r.veld.split("|");
            return {
              dag: r.dag,
              begintijd: r.begintijd,
              eindtijd: r.eindtijd,
              veldId: veldId || null,
              deelveld: (DEELVELD as readonly string[]).includes(deelveld) ? deelveld : null,
            };
          }),
        },
      }),
    onSuccess: (t) => {
      setFout(null);
      bijgewerkt(t);
      toast(`Trainingen van ${team.naam} opgeslagen`);
    },
    onError: (e) => setFout(meld(e)),
  });
  const zet = (i: number, w: Partial<Rij>) => setRijen((r) => r.map((x, j) => (j === i ? { ...x, ...w } : x)));

  if (!beheren) {
    return team.trainingen.length === 0 ? (
      <LegeStaat icoon={<IconUsers {...ICOON} />} titel="Geen vaste trainingen">
        Voor {team.naam} zijn nog geen vaste trainingsmomenten ingesteld.
      </LegeStaat>
    ) : (
      <table className="lhv-tabel">
        <thead>
          <tr>
            <th>Dag</th>
            <th>Tijd</th>
            <th>Veld</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {team.trainingen.map((t) => (
            <tr key={t.id}>
              <td>{dagnaam(t.dag)}</td>
              <td className="lhv-tabel__nummer">
                {t.begintijd.slice(0, 5)}–{t.eindtijd.slice(0, 5)}
              </td>
              <td>{veldTekst(t.veldnaam, t.deelveld)}</td>
              <td style={{ color: "var(--aandacht-tekst)", fontSize: 14 }}>{conflictTekst(t, veldTekst(t.veldnaam, t.deelveld))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  return (
    <form
      className="lhv-overzicht"
      onSubmit={(e) => {
        e.preventDefault();
        opslaan.mutate();
      }}
    >
      <Onopgeslagen gewijzigd={gewijzigd} />
      <p className="lhv-persoon__meta" style={{ margin: 0 }}>
        Vaste trainingsmomenten van {team.naam}, maximaal 5. Coaches zien ze straks in de coach-app.
      </p>
      <div>
        <div className="lhv-trainingsrij lhv-trainingsrij--kop lhv-mono" aria-hidden="true">
          <span>Dag</span>
          <span>Begin</span>
          <span>Einde</span>
          <span>Veld</span>
        </div>
        {rijen.map((r, i) => {
          const opgeslagen = team.trainingen.find((t) => t.id === r.sleutel);
          const ongewijzigd = opgeslagen && JSON.stringify(naarRij(opgeslagen)) === JSON.stringify(r);
          const conflict = ongewijzigd ? conflictTekst(opgeslagen, veldTekst(opgeslagen.veldnaam, opgeslagen.deelveld)) : null;
          const veldfout = (v: string) => fout?.veld(`trainingen.${i}.${v}`);
          return (
            <div key={r.sleutel} className="lhv-trainingsrij">
              <select className="lhv-cel" aria-label={`Dag van training ${i + 1}`} value={r.dag} onChange={(e) => zet(i, { dag: Number(e.target.value) })}>
                {DAG_LANG.slice(1).map((d, j) => (
                  <option key={d} value={j + 1}>
                    {d}
                  </option>
                ))}
              </select>
              <input className={`lhv-cel${veldfout("begintijd") ? " lhv-cel--fout" : ""}`} type="time" aria-label={`Begintijd van training ${i + 1}`} value={r.begintijd} onChange={(e) => zet(i, { begintijd: e.target.value })} />
              <input
                className={`lhv-cel${veldfout("eindtijd") || r.eindtijd <= r.begintijd ? " lhv-cel--fout" : ""}`}
                type="time"
                aria-label={`Eindtijd van training ${i + 1}`}
                value={r.eindtijd}
                onChange={(e) => zet(i, { eindtijd: e.target.value })}
              />
              <select className="lhv-cel" aria-label={`Veld van training ${i + 1}`} value={r.veld} onChange={(e) => zet(i, { veld: e.target.value })}>
                <option value="">Geen veld</option>
                {velden.map((v) => (
                  <option key={v.waarde} value={v.waarde}>
                    {v.label}
                  </option>
                ))}
                {r.veld && !velden.some((v) => v.waarde === r.veld) && opgeslagen && (
                  <option value={r.veld}>{veldTekst(opgeslagen.veldnaam, opgeslagen.deelveld)}</option>
                )}
              </select>
              <span className="lhv-rijmelding" style={{ margin: 0 }}>
                {r.eindtijd <= r.begintijd ? (
                  <span style={{ color: "var(--fout-tekst)" }}>De eindtijd ligt na de begintijd.</span>
                ) : (
                  conflict && (
                    <span style={{ color: "var(--aandacht-tekst)", display: "inline-flex", gap: 6 }}>
                      <IconAlertTriangle {...ICOON} />
                      {conflict}
                    </span>
                  )
                )}
              </span>
              <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon" aria-label={`Training ${i + 1} verwijderen`} onClick={() => setRijen((x) => x.filter((_, j) => j !== i))}>
                <IconTrash {...ICOON} />
              </button>
            </div>
          );
        })}
        {rijen.length < 5 && (
          <button
            type="button"
            className="lhv-knop lhv-knop--tekst"
            style={{ marginTop: "var(--ruimte-3)" }}
            onClick={() => setRijen((x) => [...x, { sleutel: crypto.randomUUID(), dag: 2, begintijd: "18:00", eindtijd: "19:15", veld: "" }])}
          >
            <IconPlus {...ICOON} />
            Trainingsmoment toevoegen
          </button>
        )}
      </div>
      <div className="lhv-fase2">Vanaf fase 2 staan hier ook de geplande trainingen met oefeningen en aanwezigheid.</div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--ruimte-3)" }}>
        <button type="button" className="lhv-knop lhv-knop--secundair" disabled={!gewijzigd} onClick={() => (setRijen(bron), setFout(null))}>
          Annuleren
        </button>
        <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!gewijzigd || opslaan.isPending || rijen.some((r) => r.eindtijd <= r.begintijd)}>
          Opslaan
        </button>
      </div>
    </form>
  );
}
