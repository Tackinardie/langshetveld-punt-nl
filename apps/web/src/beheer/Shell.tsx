/**
 * App-opbouw van de beheermodule (fase 1, 2.3 en 2.7): beheerband in kleur 2, vaste menubalk links,
 * bovenbalk met clublogo, contextwisselaar en seizoenkiezer, en de seizoenbanner. Platformbeheer heeft
 * een eigen band en menubalk (BEH-ID-09 tot en met 11).
 */
import { CLUBROL_LABEL, type Actie, type ClubcontextAntwoord, type IkAntwoord, type SeizoenenAntwoord } from "@langshetveld/shared";
import {
  IconBallFootball,
  IconBook2,
  IconBuildingCommunity,
  IconCheck,
  IconChevronDown,
  IconLock,
  IconLockOpen,
  IconSettings,
  IconUserCircle,
} from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, type ReactNode } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useMatch, useNavigate, useSearchParams } from "react-router";
import { api, ApiFout } from "../api/client";
import { menustippen, useOverzicht } from "./overzicht/Overzicht";
import logoLicht from "../beeld/logo-licht.svg";
import { clubkleuren, Clublogo } from "../componenten/club";
import { ICOON, MeldingFout } from "../componenten/formulier";
import { Keuzemenu } from "../componenten/keuzemenu";
import { SkeletBlok } from "../componenten/skelet";
import { GeenToegangBeheer, Telefoon } from "../schermen/toegang/GeenToegang";
import { optiesVan } from "../schermen/toegang/Contextkeuze";
import {
  bestemming,
  geldigeKeuze,
  gekozenClub,
  heeftBeheerrol,
  useIk,
  useKeuzeInTabblad,
  zetKeuze,
  type Keuze,
} from "../sessie/sessie";
import { HOOFDMENU, menustand } from "./menu";
import {
  BeheerContext,
  gekozenSeizoen,
  SEIZOEN_STATUS_KLASSE,
  SEIZOEN_STATUS_LABEL,
  useBeheer,
  useBeheerLink,
  type Beheer,
  type Recht,
} from "./omgeving";
import { TELEFOON, useMediaQuery } from "./useSchermbreedte";

const MENU_ICOON = { size: 24, stroke: 1.5, "aria-hidden": true } as const;

/** Laat de gebruiker inloggen of tweestap instellen voordat iets anders zichtbaar is. */
export function useIngelogd(): { ik: IkAntwoord | undefined; omleiding: ReactNode | null } {
  const ik = useIk();
  const plek = useLocation();
  if (ik.data === null) {
    const terug = plek.pathname + plek.search;
    return { ik: undefined, omleiding: <Navigate to={`/inloggen?terug=${encodeURIComponent(terug)}`} replace /> };
  }
  if (ik.data?.tweestapInstellenVereist) return { ik: undefined, omleiding: <Navigate to="/tweestap-instellen" replace /> };
  return { ik: ik.data, omleiding: null };
}

function Laden() {
  return (
    <div className="lhv lhv-app" data-theme="beheer" style={{ padding: "var(--ruimte-7)" }}>
      <SkeletBlok regels={6} />
    </div>
  );
}

/** Route-element voor /beheer: controleert toegang en laadt club en seizoenen. */
export function BeheerOmgeving({ children }: { children?: ReactNode }) {
  const { ik, omleiding } = useIngelogd();
  const inTabblad = useKeuzeInTabblad();
  const telefoon = useMediaQuery(TELEFOON);
  const club = ik ? gekozenClub(ik, inTabblad) : null;

  // De keuze vastzetten voor dit tabblad (V4), ook als die van de laatste keuze van het account komt.
  const keuze = ik ? geldigeKeuze(ik, inTabblad) : null;
  useEffect(() => {
    if (keuze && JSON.stringify(keuze) !== JSON.stringify(inTabblad)) zetKeuze(keuze);
  }, [keuze, inTabblad]);

  const clubId = club?.club.id;
  const context = useQuery({
    queryKey: ["clubcontext", clubId],
    queryFn: () => api<ClubcontextAntwoord>(`/v1/clubs/${clubId}/context`),
    enabled: !!clubId && !!club && heeftBeheerrol(club),
  });
  const seizoenen = useQuery({
    queryKey: ["seizoenen", clubId],
    queryFn: () => api<SeizoenenAntwoord>(`/v1/clubs/${clubId}/seizoenen`),
    enabled: !!clubId && !!club && heeftBeheerrol(club),
  });

  if (omleiding) return omleiding;
  if (!ik) return <Laden />;
  if (!club) return <Navigate to={bestemming(ik, inTabblad)} replace />;
  if (!heeftBeheerrol(club) || (keuze && "werkplek" in keuze && keuze.werkplek === "coach_app")) {
    return heeftBeheerrol(club) ? <Navigate to="/wachten" replace /> : <GeenToegangBeheer club={club} />;
  }
  if (telefoon) return <Telefoon />;
  if (context.isError || seizoenen.isError) {
    const fout = (context.error ?? seizoenen.error) as ApiFout;
    return (
      <div className="lhv lhv-app" data-theme="beheer" style={{ padding: "var(--ruimte-7)", maxWidth: 640 }}>
        <MeldingFout titel={fout.message} />
      </div>
    );
  }
  if (!context.data || !seizoenen.data) return <Laden />;
  return (
    <BeheerMetGegevens ik={ik} club={club} context={context.data} seizoenen={seizoenen.data}>
      {children ?? <Outlet />}
    </BeheerMetGegevens>
  );
}

function BeheerMetGegevens({
  ik,
  club,
  context,
  seizoenen,
  children,
}: Omit<Beheer, "seizoen" | "alleenLezen" | "mag" | "seizoenen"> & { seizoenen: SeizoenenAntwoord; children: ReactNode }) {
  const [zoek, setZoek] = useSearchParams();
  const naam = zoek.get("seizoen");
  const seizoen = gekozenSeizoen(seizoenen.items, naam);

  // V5: het actieve seizoen (of een onbekende naam) hoort niet in het adres.
  useEffect(() => {
    if (naam && (!seizoen || seizoen.naam !== naam || seizoen.status === "actief")) {
      const z = new URLSearchParams(zoek);
      z.delete("seizoen");
      setZoek(z, { replace: true });
    }
  }, [naam, seizoen, zoek, setZoek]);

  const waarde = useMemo<Beheer>(
    () => ({
      ik,
      club,
      context,
      seizoenen: seizoenen.items,
      seizoen,
      alleenLezen: seizoen?.status === "afgesloten",
      mag: (a: Actie) => (context.rechten[a] as Recht | undefined) ?? "nee",
    }),
    [ik, club, context, seizoenen, seizoen],
  );

  useEffect(() => {
    document.title = `Beheer · ${context.club.naam} · langshetveld.nl`;
  }, [context.club.naam]);

  return (
    <BeheerContext.Provider value={waarde}>
      <BeheerShell>{children}</BeheerShell>
    </BeheerContext.Provider>
  );
}

function BeheerShell({ children }: { children: ReactNode }) {
  const { ik, club, context, mag } = useBeheer();
  const link = useBeheerLink();
  const navigate = useNavigate();
  // Signalen van Overzicht als stip in de menubalk (Could, deel 2); dezelfde gegevens als Overzicht.
  const overzicht = useOverzicht(false);
  const stippen = menustippen(overzicht.data?.signalen ?? []);
  const rol = context.clubrol === "geen" ? "" : CLUBROL_LABEL[context.clubrol];
  const volledig = useMatch("/beheer/seizoenen/nieuw");
  const naarCoachApp = () => {
    zetKeuze({ staflidId: club.staflidId, werkplek: "coach_app" });
    navigate("/wachten");
  };

  const band = (
    <div className="lhv-beheerband" role="banner">
      <span>Beheer · {context.club.naam}</span>
      <span className="lhv-beheerband__rechts">
        {rol} · {ik.account.voornaam} {ik.account.achternaam}
      </span>
    </div>
  );
  // S10: de wizard Nieuw seizoen is een volledig scherm zonder menubalk; de beheerband blijft staan.
  if (volledig) {
    return (
      <div className="lhv lhv-app lhv-scherm" data-theme="beheer" style={clubkleuren(context.club)}>
        {band}
        <main className="lhv-scherm__kolom lhv-volledig" id="inhoud">
          {children}
        </main>
      </div>
    );
  }

  return (
    <div className="lhv lhv-app lhv-scherm" data-theme="beheer" style={clubkleuren(context.club)}>
      {band}
      <div className="lhv-scherm__romp">
        <nav className="lhv-menubalk" aria-label="Hoofdmenu">
          {HOOFDMENU.map((item) => {
            const stand = menustand(item, mag);
            if (stand === "verborgen") return null;
            const Icoon = item.icoon;
            return (
              <NavLink
                key={item.pad}
                to={link(item.pad)}
                end={item.pad === "/beheer"}
                className={`lhv-menubalk__item${stand === "slot" ? " lhv-menubalk__item--slot" : ""}`}
                aria-label={stand === "slot" ? `${item.label} (niet in jouw versie)` : undefined}
              >
                <Icoon {...MENU_ICOON} />
                <span>{item.label}</span>
                {stand === "open" && stippen.has(item.pad) && <span className="lhv-stip" role="img" aria-label="Aandacht nodig" />}
                {stand === "slot" && <IconLock className="lhv-menubalk__slot" size={14} stroke={2} aria-hidden />}
              </NavLink>
            );
          })}
          <div className="lhv-menubalk__vast">
            <div className="lhv-menubalk__scheiding" />
            {club.teamrollen.length > 0 && (
              <button type="button" className="lhv-menubalk__item" onClick={naarCoachApp}>
                <IconBallFootball {...MENU_ICOON} />
                <span>Naar coach-app</span>
              </button>
            )}
            <NavLink to="/profiel" className="lhv-menubalk__item">
              <IconUserCircle {...MENU_ICOON} />
              <span>Profiel</span>
            </NavLink>
          </div>
        </nav>
        <div className="lhv-scherm__kolom">
          <Bovenbalk />
          <Seizoenbanner />
          <main className="lhv-inhoud" id="inhoud">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

function Bovenbalk() {
  const { ik, context, club } = useBeheer();
  return (
    <header className="lhv-bovenbalk">
      <Clublogo naam={context.club.naam} korteNaam={context.club.korteNaam} logo={context.club.logo} />
      <Contextwisselaar ik={ik} huidig={club.staflidId} naam={context.club.naam} />
      <Seizoenkiezer />
    </header>
  );
}

/** Wisselen van club, rol of naar platformbeheer (BEH-ID-08, S05); alleen bij meer mogelijkheden. */
function Contextwisselaar({ ik, huidig, naam }: { ik: IkAntwoord; huidig: string | null; naam: string }) {
  const navigate = useNavigate();
  const opties = [
    ...ik.contexten.flatMap((c) => optiesVan(c).map((o) => ({ ...o, club: c.club.naam }))),
    ...(ik.account.isPlatformbeheerder
      ? [{ sleutel: "platform", label: "Platformbeheer", werkplek: "platform" as const, keuze: { platform: true } as Keuze, club: "langshetveld.nl" }]
      : []),
  ];
  const isHuidig = (k: Keuze) =>
    huidig === null ? "platform" in k : !("platform" in k) && k.staflidId === huidig && (k.werkplek ?? "beheer") === "beheer";
  if (opties.length <= 1) return <span className="lhv-context">{naam}</span>;
  const kies = (k: Keuze) => {
    zetKeuze(k);
    navigate(bestemming(ik, k));
  };
  return (
    <Keuzemenu
      knopKlasse="lhv-context lhv-context-knop"
      knopLabel={`${naam}, wissel van club of rol`}
      knop={
        <>
          {naam}
          <IconChevronDown {...ICOON} size={16} />
        </>
      }
    >
      {(sluit) => (
        <>
          <div className="lhv-menu__kop">Wisselen naar</div>
          {opties.map((o) => (
            <button
              key={o.sleutel}
              type="button"
              role="menuitem"
              className={`lhv-menu__item${isHuidig(o.keuze) ? " lhv-menu__item--aan" : ""}`}
              onClick={() => {
                sluit();
                if (!isHuidig(o.keuze)) kies(o.keuze);
              }}
            >
              {isHuidig(o.keuze) ? <IconCheck {...ICOON} /> : <span style={{ width: 20 }} />}
              <span>
                <strong style={{ fontWeight: 600 }}>{o.club}</strong>
                <br />
                <span style={{ fontSize: 14, color: "var(--inkt-zacht)" }}>{o.label}</span>
              </span>
              <span className={`lhv-werkplek${o.werkplek === "coach_app" ? " lhv-werkplek--coach" : ""}`} style={{ marginLeft: "auto" }}>
                {o.werkplek === "beheer" ? "Beheer" : o.werkplek === "coach_app" ? "Coach-app" : "Platform"}
              </span>
            </button>
          ))}
        </>
      )}
    </Keuzemenu>
  );
}

function Seizoenkiezer() {
  const { seizoenen, seizoen, mag } = useBeheer();
  const [zoek, setZoek] = useSearchParams();
  const navigate = useNavigate();
  if (!seizoen) return <span className="lhv-mono" style={{ marginLeft: "auto", color: "var(--inkt-zacht)" }}>Nog geen seizoen</span>;
  const kies = (naam: string, actief: boolean) => {
    const z = new URLSearchParams(zoek);
    if (actief) z.delete("seizoen");
    else z.set("seizoen", naam);
    setZoek(z);
  };
  const lijst = [...seizoenen].sort((a, b) => b.startdatum.localeCompare(a.startdatum));
  return (
    <Keuzemenu
      rechts
      knopKlasse="lhv-seizoenkiezer"
      knopLabel={`Seizoen ${seizoen.naam}, ander seizoen kiezen`}
      knop={
        <>
          <span className="lhv-mono lhv-seizoenkiezer__label">Seizoen</span>
          <strong>{seizoen.naam}</strong>
          {seizoen.status !== "actief" && <span className={`lhv-status${SEIZOEN_STATUS_KLASSE[seizoen.status]}`}>{SEIZOEN_STATUS_LABEL[seizoen.status]}</span>}
          <IconChevronDown {...ICOON} />
        </>
      }
    >
      {(sluit) => (
        <>
          <div className="lhv-menu__kop">Seizoen kiezen</div>
          {lijst.map((s) => (
            <button
              key={s.id}
              type="button"
              role="menuitem"
              className={`lhv-menu__item${s.id === seizoen.id ? " lhv-menu__item--aan" : ""}`}
              onClick={() => {
                sluit();
                kies(s.naam, s.status === "actief");
              }}
            >
              {s.id === seizoen.id ? <IconCheck {...ICOON} /> : <span style={{ width: 20 }} />}
              {s.naam}
              <span className={`lhv-status${SEIZOEN_STATUS_KLASSE[s.status]}`}>{SEIZOEN_STATUS_LABEL[s.status]}</span>
            </button>
          ))}
          {mag("seizoen.beheren") === "ja" && (
            <>
              <div className="lhv-menu__scheiding" />
              <button
                type="button"
                role="menuitem"
                className="lhv-menu__item"
                onClick={() => {
                  sluit();
                  navigate("/beheer/seizoenen");
                }}
              >
                <IconSettings {...ICOON} />
                Alle seizoenen beheren
              </button>
            </>
          )}
        </>
      )}
    </Keuzemenu>
  );
}

/** Banner bij een ander seizoen dan het actieve (S09, 2.3). */
function Seizoenbanner() {
  const { seizoen, seizoenen } = useBeheer();
  const [zoek, setZoek] = useSearchParams();
  const actief = seizoenen.find((s) => s.status === "actief");
  if (!seizoen || seizoen.status === "actief") return null;
  const naarActief = () => {
    const z = new URLSearchParams(zoek);
    z.delete("seizoen");
    setZoek(z);
  };
  if (seizoen.status === "afgesloten") {
    return (
      <div className="lhv-banner lhv-banner--alleenlezen" role="status">
        <IconLock {...ICOON} />
        <span className="lhv-mono lhv-banner__soort">Alleen-lezen</span>
        <span style={{ flex: 1 }}>Je bekijkt een afgesloten seizoen.</span>
        {actief && (
          <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein lhv-alleenlezen-knop" onClick={naarActief}>
            Naar {actief.naam}
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="lhv-banner" role="status">
      <IconLockOpen {...ICOON} />
      <span className="lhv-mono lhv-banner__soort">In voorbereiding</span>
      <span style={{ flex: 1 }}>Je bekijkt seizoen {seizoen.naam} (in voorbereiding).</span>
      {actief && (
        <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={naarActief}>
          Naar {actief.naam}
        </button>
      )}
    </div>
  );
}

// --- Platformbeheer ---------------------------------------------------------------------------------

export function PlatformOmgeving({ children }: { children?: ReactNode }) {
  const { ik, omleiding } = useIngelogd();
  const inTabblad = useKeuzeInTabblad();
  const telefoon = useMediaQuery(TELEFOON);
  const isPlatform = !!ik?.account.isPlatformbeheerder;
  // BEH-ID-11: platformbeheer en een club zijn nooit tegelijk open in hetzelfde tabblad.
  useEffect(() => {
    if (isPlatform && !(inTabblad && "platform" in inTabblad)) zetKeuze({ platform: true });
  }, [isPlatform, inTabblad]);
  useEffect(() => {
    document.title = "Platformbeheer · langshetveld.nl";
  }, []);
  if (omleiding) return omleiding;
  if (!ik) return <Laden />;
  if (!isPlatform) return <Navigate to={bestemming(ik, inTabblad)} replace />;
  if (telefoon) return <Telefoon />;
  return <PlatformShell ik={ik}>{children ?? <Outlet />}</PlatformShell>;
}

export function PlatformShell({ ik, children }: { ik: IkAntwoord; children: ReactNode }) {
  // Clubs omvat ook het tabblad Gearchiveerd (/platform/gearchiveerd).
  const opIndex = useMatch("/platform");
  const opArchief = useMatch("/platform/gearchiveerd");
  const opClubs = opIndex !== null || opArchief !== null;
  return (
    <div className="lhv lhv-app lhv-scherm" data-theme="beheer">
      <div className="lhv-beheerband lhv-beheerband--platform" role="banner">
        <span>Platformbeheer · langshetveld.nl</span>
        <span className="lhv-beheerband__rechts">
          Platformbeheerder · {ik.account.voornaam} {ik.account.achternaam}
        </span>
      </div>
      <div className="lhv-scherm__romp">
        <nav className="lhv-menubalk" aria-label="Hoofdmenu">
          <Link to="/platform" className="lhv-menubalk__item" aria-current={opClubs ? "page" : undefined}>
            <IconBuildingCommunity {...MENU_ICOON} />
            <span>Clubs</span>
          </Link>
          <NavLink to="/platform/knvb" className="lhv-menubalk__item">
            <IconBook2 {...MENU_ICOON} />
            <span>KNVB-standaarden</span>
          </NavLink>
          <div className="lhv-menubalk__vast">
            <div className="lhv-menubalk__scheiding" />
            <NavLink to="/profiel" className="lhv-menubalk__item">
              <IconUserCircle {...MENU_ICOON} />
              <span>Profiel</span>
            </NavLink>
          </div>
        </nav>
        <div className="lhv-scherm__kolom">
          <header className="lhv-bovenbalk">
            <Link to="/platform" aria-label="Platformbeheer, naar Clubs">
              <img src={logoLicht} width={160} height={26} alt="" />
            </Link>
            <PlatformContext ik={ik} />
            <span className="lhv-mono" style={{ marginLeft: "auto", color: "var(--inkt-zacht)" }}>
              Geen clubgegevens zichtbaar · alleen aantallen
            </span>
          </header>
          <main className="lhv-inhoud" id="inhoud">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

function PlatformContext({ ik }: { ik: IkAntwoord }) {
  return (
    <span style={{ marginLeft: "var(--ruimte-3)" }}>
      <Contextwisselaar ik={ik} huidig={null} naam="Platformbeheer" />
    </span>
  );
}
