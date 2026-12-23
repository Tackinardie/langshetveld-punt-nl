/**
 * App-opbouw van de coach-app op tablet (fase 2, C01 en C02): donker thema, bovenbalk met club, teamkeuze
 * en profielmenu, en vijf onderdelen onderin. Geen beheerband en geen menubalk links.
 */
import type { ClubcontextAntwoord, IkAntwoord } from "@langshetveld/shared";
import {
  IconArrowsExchange,
  IconBallFootball,
  IconCalendar,
  IconChartBar,
  IconCheck,
  IconChevronDown,
  IconDeviceTablet,
  IconHome,
  IconLogout,
  IconRefresh,
  IconShirtSport,
  IconUserCircle,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { api } from "../api/client";
import { TELEFOON, useMediaQuery } from "../beheer/useSchermbreedte";
import { Clublogo } from "../componenten/club";
import { ICOON } from "../componenten/formulier";
import { Keuzemenu } from "../componenten/keuzemenu";
import { clubrolLabel } from "../schermen/toegang/Contextkeuze";
import { useIngelogd } from "../sessie/ingelogd";
import { bestemming, gekozenClub, heeftBeheerrol, useKeuzeInTabblad, useUitloggen, zetKeuze } from "../sessie/sessie";
import { useVersiewissel } from "../sessie/versie";
import { Installeren, isGeinstalleerd } from "./Installeren";
import { CoachContext, coachkleuren, rollabel, teamrecht, teamsVan, useCoach, type Coach } from "./omgeving";
import { CoachTelefoon } from "./Telefoon";

const PORTRET = "(max-width: 1099px)";

const MENU = [
  { pad: "/coach", label: "Start", icoon: IconHome },
  { pad: "/coach/wedstrijden", label: "Wedstrijden", icoon: IconBallFootball },
  { pad: "/coach/trainingen", label: "Trainingen", icoon: IconCalendar },
  { pad: "/coach/team", label: "Team", icoon: IconShirtSport },
  { pad: "/coach/statistieken", label: "Statistieken", icoon: IconChartBar },
] as const;

/** Het adres waarmee je van team of club wisselt; de omgeving zet de keuze en haalt haar uit het adres. */
export const wisselpad = (staflidId: string, teamId: string) => `/coach?${new URLSearchParams({ rol: staflidId, team: teamId })}`;

function Leegscherm({ fout }: { fout?: () => void }) {
  return (
    <div className="lhv lhv-app lhv-coach" data-theme="coach">
      <main className="lhv-cinhoud" aria-busy={!fout} aria-label={fout ? undefined : "Laden"}>
        {fout && <Laadmelding opnieuw={fout} />}
      </main>
    </div>
  );
}

/** Laden lukte niet: uitleg en opnieuw proberen. */
export function Laadmelding({ opnieuw }: { opnieuw: () => void }) {
  return (
    <div className="lhv-leeg" style={{ padding: "var(--ruimte-7) 0" }} role="alert">
      <h2 className="lhv-leeg__titel">Laden lukte niet</h2>
      <p className="lhv-leeg__tekst">Controleer je verbinding en probeer het opnieuw. Wat je eerder hebt opgeslagen, is bewaard.</p>
      <button type="button" className="lhv-knop lhv-knop--primair" onClick={opnieuw}>
        <IconRefresh {...ICOON} />
        Opnieuw proberen
      </button>
    </div>
  );
}

/** Route-element voor /coach: controleert de toegang en bepaalt club en team. */
export function CoachOmgeving() {
  const { ik, omleiding } = useIngelogd();
  const inTabblad = useKeuzeInTabblad();
  const telefoon = useMediaQuery(TELEFOON);
  const [zoek, setZoek] = useSearchParams();

  // Wisselen gaat via het adres. Zo vraagt een scherm met niet-opgeslagen wijzigingen eerst om bevestiging.
  const rol = zoek.get("rol");
  const teamInAdres = zoek.get("team");
  const gevraagd = ik?.contexten.find((c) => c.staflidId === rol && c.teamrollen.some((t) => t.teamId === teamInAdres));

  const club = ik ? (gevraagd ?? gekozenClub(ik, inTabblad)) : null;
  const teams = useMemo(() => (club ? teamsVan(club) : []), [club]);
  const gekozenTeam = gevraagd ? teamInAdres : inTabblad && "staflidId" in inTabblad && inTabblad.staflidId === club?.staflidId ? inTabblad.teamId : null;
  const team = teams.find((t) => t.id === gekozenTeam) ?? teams[0] ?? null;

  const staflidId = club?.staflidId;
  const teamId = team?.id;
  useEffect(() => {
    if (!staflidId || !teamId) return;
    const k = inTabblad && "staflidId" in inTabblad ? inTabblad : null;
    if (k?.staflidId !== staflidId || k.werkplek !== "coach_app" || k.teamId !== teamId) {
      zetKeuze({ staflidId, werkplek: "coach_app", teamId });
    } else if (rol || teamInAdres) {
      setZoek({}, { replace: true });
    }
  }, [staflidId, teamId, inTabblad, rol, teamInAdres, setZoek]);

  const context = useQuery({
    queryKey: ["clubcontext", club?.club.id],
    queryFn: () => api<ClubcontextAntwoord>(`/v1/clubs/${club!.club.id}/context`),
    enabled: !!club && !!team,
  });

  const waarde = useMemo<Coach | null>(
    () =>
      ik && club && team && context.data
        ? { ik, club, teams, team, context: context.data, mag: (a) => teamrecht(a, team.rollen, club.clubrol, context.data.functies) }
        : null,
    [ik, club, teams, team, context.data],
  );

  useEffect(() => {
    if (team) document.title = `${team.naam} · langshetveld.nl`;
  }, [team]);

  if (omleiding) return omleiding;
  if (!ik) return <Leegscherm />;
  if (!club || !team) return <Navigate to={bestemming(ik, inTabblad)} replace />;
  if (telefoon) return <CoachTelefoon club={club} />;
  if (context.isError) return <Leegscherm fout={() => void context.refetch()} />;
  if (!waarde) return <Leegscherm />;
  return (
    <CoachContext.Provider value={waarde}>
      <CoachShell />
    </CoachContext.Provider>
  );
}

function CoachShell() {
  const { context, team } = useCoach();
  const portret = useMediaQuery(PORTRET);
  const plek = useLocation();
  const [installeren, setInstalleren] = useState(false);
  // De tabbladen van een wedstrijd delen niet-opgeslagen wijzigingen en tellen daarom als één scherm.
  useVersiewissel(plek.pathname.replace(/\/(selectie|opstelling)$/, ""));
  return (
    <div
      className={`lhv lhv-app lhv-coach${portret ? " lhv-coach--portret" : ""}`}
      data-theme="coach"
      style={coachkleuren(context.club)}
    >
      <header className="lhv-cbalk">
        <Clublogo naam={context.club.naam} korteNaam={context.club.korteNaam} logo={context.club.logo} />
        <Teamkeuze />
        <Profielmenu bijInstalleren={() => setInstalleren(true)} />
      </header>
      {/* Een ander team is een nieuw scherm: niets van het vorige team blijft staan. */}
      <Outlet key={team.id} />
      <nav className="lhv-tabbalk" aria-label="Hoofdmenu">
        {MENU.map(({ pad, label, icoon: Icoon }) => (
          <NavLink key={pad} to={pad} end={pad === "/coach"}>
            <Icoon {...ICOON} size={24} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      {installeren && <Installeren bijSluiten={() => setInstalleren(false)} />}
    </div>
  );
}

/** C02: een ander team, of een andere club waar je een team hebt. */
function Teamkeuze() {
  const { ik, club, teams, team } = useCoach();
  const navigate = useNavigate();
  const andere = andereClubs(ik, club.staflidId);
  if (teams.length === 1 && !andere.length) {
    return (
      <span className="lhv-cbalk__team" style={{ cursor: "default" }}>
        <b>{team.naam}</b>
      </span>
    );
  }
  return (
    <Keuzemenu
      knopKlasse="lhv-cbalk__team"
      knopLabel={`${team.naam}, ander team kiezen`}
      knop={
        <>
          <b>{team.naam}</b>
          <IconChevronDown {...ICOON} />
        </>
      }
    >
      {(sluit) => {
        const kies = (staflidId: string, teamId: string) => {
          sluit();
          if (teamId !== team.id) void navigate(wisselpad(staflidId, teamId));
        };
        return (
          <>
            {teams.map((t) => (
              <button
                key={t.id}
                type="button"
                role="menuitem"
                className={`lhv-menu__item${t.id === team.id ? " lhv-menu__item--aan" : ""}`}
                aria-current={t.id === team.id ? "true" : undefined}
                onClick={() => kies(club.staflidId, t.id)}
              >
                <span>
                  {t.naam}
                  <small>{rollabel(t.rollen)}</small>
                </span>
                {t.id === team.id && <IconCheck {...ICOON} />}
              </button>
            ))}
            {andere.length > 0 && <div className="lhv-menu__scheiding" />}
            {andere.map((c) => (
              <button key={c.staflidId} type="button" role="menuitem" className="lhv-menu__item" onClick={() => kies(c.staflidId, c.team.id)}>
                <span>
                  {c.naam}
                  <small>
                    {c.team.naam}, {rollabel(c.team.rollen).toLowerCase()}
                  </small>
                </span>
                <IconArrowsExchange {...ICOON} />
              </button>
            ))}
          </>
        );
      }}
    </Keuzemenu>
  );
}

function andereClubs(ik: IkAntwoord, staflidId: string) {
  return ik.contexten.flatMap((c) => {
    const team = c.staflidId === staflidId ? undefined : teamsVan(c)[0];
    return team ? [{ staflidId: c.staflidId, naam: c.club.naam, team }] : [];
  });
}

/** C02: profiel, installeren, naar beheer (alleen met een beheerrol, BEH-ID-05) en uitloggen. */
function Profielmenu({ bijInstalleren }: { bijInstalleren: () => void }) {
  const { ik, club, team } = useCoach();
  const navigate = useNavigate();
  const uitloggen = useUitloggen();
  const naam = `${ik.account.voornaam} ${ik.account.achternaam}`;
  return (
    <Keuzemenu
      rechts
      knopKlasse="lhv-cbalk__rechts"
      knopLabel={`${naam}, profielmenu`}
      knop={
        <>
          <span>
            <b>{naam}</b>
            <br />
            <span className="lhv-zacht" style={{ fontSize: 14, lineHeight: "18px" }}>
              {rollabel(team.rollen)}
            </span>
          </span>
          <span className="lhv-cbalk__avatar" aria-hidden="true">
            {ik.account.profielfoto ? <img src={ik.account.profielfoto} alt="" /> : `${ik.account.voornaam[0] ?? ""}${ik.account.achternaam[0] ?? ""}`.toUpperCase()}
          </span>
        </>
      }
    >
      {(sluit) => {
        const doe = (f: () => void) => () => {
          sluit();
          f();
        };
        return (
          <>
            <button type="button" role="menuitem" className="lhv-menu__item" onClick={doe(() => void navigate("/profiel"))}>
              <IconUserCircle {...ICOON} />
              <span>Mijn profiel</span>
            </button>
            {!isGeinstalleerd() && (
              <button type="button" role="menuitem" className="lhv-menu__item" onClick={doe(bijInstalleren)}>
                <IconDeviceTablet {...ICOON} />
                <span>Op het beginscherm zetten</span>
              </button>
            )}
            {heeftBeheerrol(club) && (
              <>
                <div className="lhv-menu__scheiding" />
                <button type="button" role="menuitem" className="lhv-menu__item" onClick={doe(() => void navigate("/beheer", { viewTransition: true }))}>
                  <IconArrowsExchange {...ICOON} />
                  <span>
                    Naar beheer
                    <small>{clubrolLabel(club)}</small>
                  </span>
                </button>
              </>
            )}
            <div className="lhv-menu__scheiding" />
            <button type="button" role="menuitem" className="lhv-menu__item" onClick={doe(() => void uitloggen())}>
              <IconLogout {...ICOON} />
              <span>Uitloggen</span>
            </button>
          </>
        );
      }}
    </Keuzemenu>
  );
}
