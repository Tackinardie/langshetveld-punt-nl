/**
 * S06 Overzicht: het startscherm van de beheermodule. Kerncijfers, Aandacht nodig, Recente activiteit
 * (of Jouw bereik voor een technisch coördinator) en voor een nieuwe club de welkomstchecklist. Alles
 * komt uit één verzoek per club en seizoen; het scherm ververst bij openen, bij terugkeren en elke 60 s.
 */
import {
  RECENTE_ACTIVITEIT_AANTAL,
  type OverzichtAntwoord,
  type OverzichtSignaal,
  type Signaal,
} from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  IconChartBar,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCircleCheck,
  IconFileImport,
  IconPlus,
  IconShirtSport,
  IconUserPlus,
  IconUsers,
} from "@tabler/icons-react";
import { useState } from "react";
import { Link } from "react-router";
import { api } from "../../api/client";
import { LaadFout } from "../../componenten/blok";
import { initialen } from "../../componenten/club";
import { ICOON } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Skelet, SkeletBlok } from "../../componenten/skelet";
import { useClubpad, useMeldFout } from "../gegevens";
import { SEIZOEN_STATUS_LABEL, useBeheer, useBeheerLink } from "../omgeving";

/** Signalen zichtbaar voordat "Toon alle signalen" nodig is (S06). */
export const MAX_GROEPEN = 8;
/** S06: verversen elke 60 seconden zolang het scherm open is. */
const VERVERS_MS = 60_000;

/** `verversen`: elke 60 s opnieuw, alleen zolang Overzicht zelf open is; de menubalk leest mee. */
export function useOverzicht(verversen = true) {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  const { mag } = useBeheer();
  return useQuery({
    queryKey: ["overzicht", clubId, seizoenId],
    queryFn: () => api<OverzichtAntwoord>(metSeizoen("/overzicht")),
    enabled: mag("overzicht.inzien") !== "nee" && mag("overzicht.inzien") !== "niet_in_versie",
    refetchInterval: verversen ? VERVERS_MS : false,
    staleTime: verversen ? 0 : VERVERS_MS,
  });
}

// --- Teksten ------------------------------------------------------------------------------------------

const SIGNAALTEKST: Record<OverzichtSignaal, [enkel: string, meer: string]> = {
  team_zonder_coach: ["team zonder coach", "teams zonder coach"],
  team_zonder_spelers: ["team zonder spelers", "teams zonder spelers"],
  team_te_weinig_spelers: ["team met te weinig spelers", "teams met te weinig spelers"],
  speler_zonder_team: ["speler zonder team", "spelers zonder team"],
  speler_past_niet: ["speler past niet in leeftijdsklasse", "spelers passen niet in leeftijdsklasse"],
  uitnodiging_verlopen: ["uitnodiging verlopen", "uitnodigingen verlopen"],
  mogelijk_dubbel: ["mogelijke dubbele speler", "mogelijke dubbele spelers"],
  uitnodiging_verloopt_binnenkort: ["uitnodiging verloopt binnenkort", "uitnodigingen verlopen binnenkort"],
  bewaartermijn_verloopt: ["bewaartermijn verloopt binnenkort", "bewaartermijnen verlopen binnenkort"],
  volgend_seizoen_niet_voorbereid: ["volgend seizoen nog niet voorbereid", "volgend seizoen nog niet voorbereid"],
  clubprofiel_onvolledig: ["clubprofiel onvolledig", "clubprofiel onvolledig"],
  privacyverzoek_verloopt: ["privacyverzoek verloopt binnenkort", "privacyverzoeken verlopen binnenkort"],
  ai_voorstel_open: ["voorstel van de MCP-koppeling wacht op jou", "voorstellen van de MCP-koppeling wachten op jou"],
  ai_sleutel_vervangen: ["Vervang de sleutel van de MCP-koppeling", "Vervang de sleutel van de MCP-koppeling"],
  ai_sleutel_verloopt: ["sleutel van de MCP-koppeling verloopt of is verlopen", "sleutel van de MCP-koppeling verloopt of is verlopen"],
};

export function signaaltekst(s: Pick<Signaal, "soort" | "aantal">): string {
  const [enkel, meer] = SIGNAALTEKST[s.soort];
  return s.aantal === 1 ? enkel : meer;
}

/** Waar een signaal en elke regel ervan naartoe gaat (S06, kolom "Gaat naar"), met de tekst van de actie. */
export function signaaldoel(soort: OverzichtSignaal, id: string | null): { pad: string; actie: string } {
  switch (soort) {
    case "team_zonder_coach":
      return { pad: id ? `/beheer/teams/${id}/staf` : "/beheer/teams?filter=geen_coach", actie: "Staf koppelen" };
    case "team_zonder_spelers":
    case "team_te_weinig_spelers":
      return { pad: id ? `/beheer/teams/${id}/selectie` : "/beheer/teams", actie: "Selectie bekijken" };
    case "speler_zonder_team":
      return { pad: id ? `/beheer/spelers/${id}` : "/beheer/spelers?filter=zonder_team", actie: "Team kiezen" };
    case "speler_past_niet":
    case "mogelijk_dubbel":
      return { pad: id ? `/beheer/spelers/${id}` : `/beheer/spelers?filter=${soort === "mogelijk_dubbel" ? soort : "past_niet"}`, actie: "Speler openen" };
    case "uitnodiging_verlopen":
    case "uitnodiging_verloopt_binnenkort":
      return { pad: "/beheer/staf/uitnodigingen", actie: "Uitnodigingen" };
    case "bewaartermijn_verloopt":
      return { pad: "/beheer/privacy/bewaartermijnen", actie: "Bewaartermijnen" };
    case "volgend_seizoen_niet_voorbereid":
      return { pad: "/beheer/seizoenen/nieuw", actie: "Nieuw seizoen" };
    case "clubprofiel_onvolledig":
      return { pad: "/beheer/club/huisstijl", actie: "Huisstijl instellen" };
    case "privacyverzoek_verloopt":
      return { pad: id ? `/beheer/privacy/verzoeken/${id}` : "/beheer/privacy/verzoeken", actie: "Verzoek openen" };
    case "ai_voorstel_open":
      return { pad: `/beheer/club/mcp-koppeling${id ? `/voorstel/${id}` : ""}`, actie: "Voorstel beoordelen" };
    case "ai_sleutel_vervangen":
    case "ai_sleutel_verloopt":
      return { pad: "/beheer/club/mcp-koppeling", actie: "Sleutel vervangen" };
  }
}

/** In welk hoofdmenu een signaal thuishoort, voor de stip in de menubalk. */
const MENU_VAN_SIGNAAL: Record<OverzichtSignaal, string> = {
  team_zonder_coach: "/beheer/teams",
  team_zonder_spelers: "/beheer/teams",
  team_te_weinig_spelers: "/beheer/teams",
  speler_zonder_team: "/beheer/spelers",
  speler_past_niet: "/beheer/spelers",
  mogelijk_dubbel: "/beheer/spelers",
  uitnodiging_verlopen: "/beheer/staf",
  uitnodiging_verloopt_binnenkort: "/beheer/staf",
  bewaartermijn_verloopt: "/beheer/privacy",
  privacyverzoek_verloopt: "/beheer/privacy",
  volgend_seizoen_niet_voorbereid: "/beheer/seizoenen",
  clubprofiel_onvolledig: "/beheer/club",
  ai_voorstel_open: "/beheer/club",
  ai_sleutel_vervangen: "/beheer/club",
  ai_sleutel_verloopt: "/beheer/club",
};

/** Hoofdmenu's met een signaal van de ernst Aandacht: die krijgen een oranje stip in de menubalk. */
export function menustippen(signalen: Pick<Signaal, "soort" | "ernst">[]): Set<string> {
  return new Set(signalen.filter((s) => s.ernst === "aandacht").map((s) => MENU_VAN_SIGNAAL[s.soort]));
}

/** Relatieve tijd voor Recente activiteit (S06): "nu", "10 min", "1 uur", "gisteren", "3 dagen", daarna de datum. */
export function relatieveTijd(tijd: string, nu = new Date()): string {
  const t = new Date(tijd);
  const minuten = Math.floor((nu.getTime() - t.getTime()) / 60_000);
  if (minuten < 1) return "nu";
  if (minuten < 60) return `${minuten} min`;
  const begin = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dagen = Math.round((begin(nu) - begin(t)) / 86_400_000);
  if (dagen === 0) {
    const uren = Math.floor(minuten / 60);
    return uren === 1 ? "1 uur" : `${uren} uur`;
  }
  if (dagen === 1) return "gisteren";
  if (dagen < 7) return `${dagen} dagen`;
  return t.toLocaleDateString("nl-NL", { day: "numeric", month: "short", year: t.getFullYear() === nu.getFullYear() ? undefined : "numeric" });
}

type Tegel = { label: string; getal: number; sub: string; aandacht: boolean; pad: string };

/** De vier kerncijfers met hun subregel (S06, tabel Kerncijfers). */
export function tegels(k: OverzichtAntwoord["kerncijfers"]): Tegel[] {
  const spelers = k.spelers.metTeam + k.spelers.zonderTeam;
  return [
    {
      label: "Spelers",
      getal: k.spelers.metTeam,
      sub: spelers === 0 ? "Nog geen spelers" : k.spelers.zonderTeam === 0 ? "Iedereen heeft een team" : `${k.spelers.zonderTeam} zonder team`,
      aandacht: k.spelers.zonderTeam > 0,
      pad: "/beheer/spelers?filter=zonder_team",
    },
    {
      label: "Teams",
      getal: k.teams.actief,
      sub: k.teams.actief === 0 ? "Nog geen teams" : k.teams.zonderCoach === 0 ? "Elk team heeft een coach" : `${k.teams.zonderCoach} zonder coach`,
      aandacht: k.teams.zonderCoach > 0,
      pad: "/beheer/teams?filter=geen_coach",
    },
    {
      label: "Staf",
      getal: k.staf.stafleden,
      sub: k.staf.stafleden <= 1 && k.staf.zonderRol === k.staf.stafleden ? (k.staf.stafleden ? "Alleen jij" : "Nog geen staf") : k.staf.zonderRol === 0 ? "Iedereen heeft een rol" : `${k.staf.zonderRol} zonder rol in een team`,
      aandacht: false,
      pad: "/beheer/staf?filter=zonder_rol",
    },
    {
      label: "Uitnodigingen",
      getal: k.uitnodigingen.totaal,
      sub: k.uitnodigingen.totaal === 0 ? "Geen openstaande" : k.uitnodigingen.verlopen === 0 ? "Geen verlopen" : `${k.uitnodigingen.verlopen} verlopen`,
      aandacht: k.uitnodigingen.verlopen > 0,
      pad: "/beheer/staf/uitnodigingen",
    },
  ];
}

// --- Scherm -------------------------------------------------------------------------------------------

export function Overzicht() {
  const { seizoen, context, mag, alleenLezen } = useBeheer();
  const link = useBeheerLink();
  const q = useOverzicht();
  const tc = context.clubrol === "technisch_coordinator";
  const bereik = q.data?.bereik;
  const meta = seizoen
    ? `Seizoen ${seizoen.naam} · ${tc && bereik?.lichtingen.length ? `Lichting ${bereik.lichtingen.map((l) => l.naam).join(", ")}` : SEIZOEN_STATUS_LABEL[seizoen.status]}`
    : undefined;

  return (
    <>
      <div className="lhv-paginakop lhv-paginakop--compact">
        <div>
          <div className="lhv-mono lhv-paginakop__kicker">01 · Overzicht</div>
          <h1 className="lhv-paginakop__titel">Overzicht</h1>
        </div>
        {meta && <span className="lhv-mono lhv-paginakop__meta">{meta}</span>}
        {tc ? (
          mag("analyse.inzien") !== "nee" && (
            <Link className="lhv-knop lhv-knop--secundair lhv-paginakop__actie" to={link("/beheer/analyse")}>
              <IconChartBar {...ICOON} />
              Naar Analyse
            </Link>
          )
        ) : (
          !alleenLezen && <SnelToevoegen />
        )}
      </div>

      {!seizoen ? (
        <GeenSeizoen />
      ) : q.isError ? (
        <section className="lhv-blok">
          <LaadFout opnieuw={() => void q.refetch()} />
        </section>
      ) : (
        <div className="lhv-overzicht">
          {q.data?.kanWordenGeactiveerd && mag("seizoen.beheren") === "ja" && (
            <div className="lhv-banner" role="status">
              <IconCircleCheck {...ICOON} />
              <span style={{ flex: 1 }}>Seizoen {q.data.seizoen.naam} kan worden geactiveerd.</span>
              <Link className="lhv-knop lhv-knop--primair lhv-knop--klein" to={link("/beheer/seizoenen")}>
                Seizoen activeren
              </Link>
            </div>
          )}
          {q.data?.checklist && <Checklist checklist={q.data.checklist} />}
          <Tegels data={q.data} />
          <div className="lhv-duo">
            <AandachtNodig data={q.data} />
            {tc ? <JouwBereik data={q.data} /> : <RecenteActiviteit data={q.data} />}
          </div>
        </div>
      )}
    </>
  );
}

function GeenSeizoen() {
  return (
    <div className="lhv-leeg">
      <h2 className="lhv-leeg__titel">Nog geen seizoen</h2>
      <p className="lhv-leeg__tekst">Deze club heeft nog geen seizoen. Een seizoen wordt aangemaakt bij het aanmaken van de club; neem contact op met langshetveld.nl.</p>
    </div>
  );
}

/** "Snel toevoegen" met een keuzemenu (S06): naar S16, S13, S20 en S17. */
function SnelToevoegen() {
  const { mag } = useBeheer();
  const link = useBeheerLink();
  const opties = [
    { label: "Speler toevoegen", pad: "/beheer/spelers/nieuw", icoon: IconUsers, actie: "speler.aanmaken" as const },
    { label: "Team toevoegen", pad: "/beheer/teams/nieuw", icoon: IconShirtSport, actie: "team.beheren" as const },
    { label: "Staf uitnodigen", pad: "/beheer/staf/uitnodigen", icoon: IconUserPlus, actie: "staf.beheren" as const },
    { label: "Spelers importeren", pad: "/beheer/spelers/importeren", icoon: IconFileImport, actie: "speler.importeren" as const },
  ].filter((o) => mag(o.actie) === "ja");
  if (opties.length === 0) return null;
  return (
    <div className="lhv-paginakop__actie">
      <Keuzemenu
        rechts
        knopKlasse="lhv-knop lhv-knop--primair"
        knop={
          <>
            <IconPlus {...ICOON} />
            Snel toevoegen
            <span className="lhv-knop__splits">
              <IconChevronDown {...ICOON} />
            </span>
          </>
        }
      >
        {(sluit) =>
          opties.map((o) => (
            <Link key={o.pad} role="menuitem" className="lhv-menu__item" to={link(o.pad)} onClick={sluit}>
              <o.icoon {...ICOON} />
              {o.label}
            </Link>
          ))
        }
      </Keuzemenu>
    </div>
  );
}

const CHECKSTAP = {
  huisstijl: { titel: "Clubgegevens en huisstijl", tekst: "Logo en drie clubkleuren instellen.", klaar: "Logo en clubkleuren ingesteld.", pad: "/beheer/club/huisstijl" },
  teams: { titel: "Teams toevoegen", tekst: "Team voor team, met staf en spelers.", klaar: "De eerste teams staan erin.", pad: "/beheer/teams" },
  spelers: { titel: "Spelers toevoegen", tekst: "Met de hand of uit een Excel-bestand.", klaar: "De eerste spelers staan erin.", pad: "/beheer/spelers" },
  staf: { titel: "Staf uitnodigen", tekst: "Coaches, trainers en teammanagers.", klaar: "De eerste staf is uitgenodigd.", pad: "/beheer/staf" },
} as const;

function Checklist({ checklist }: { checklist: NonNullable<OverzichtAntwoord["checklist"]> }) {
  const { pad, clubId } = useClubpad();
  const link = useBeheerLink();
  const qc = useQueryClient();
  const meld = useMeldFout();
  const [ingeklapt, setIngeklapt] = useState(false);
  const verbergen = useMutation({
    mutationFn: () => api(pad("/overzicht/checklist"), { methode: "PUT", body: { verborgen: true } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["overzicht", clubId] }),
    onError: meld,
  });
  const totaal = checklist.stappen.length;
  return (
    <div className="lhv-checklist">
      <div className="lhv-checklist__kop">
        <button
          type="button"
          className="lhv-knop lhv-knop--tekst"
          style={{ padding: 0, textDecoration: "none", gap: 8 }}
          aria-expanded={!ingeklapt}
          onClick={() => setIngeklapt((x) => !x)}
        >
          {ingeklapt ? <IconChevronRight {...ICOON} /> : <IconChevronDown {...ICOON} />}
          <strong style={{ fontFamily: "var(--font-koppen)", fontWeight: 800, fontSize: 24, textTransform: "uppercase" }}>Welkom bij langshetveld.nl</strong>
        </button>
        <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
          {checklist.klaar} van {totaal} stappen klaar
        </span>
        <div className="lhv-checklist__voortgang" role="progressbar" aria-valuemin={0} aria-valuemax={totaal} aria-valuenow={checklist.klaar}>
          <span style={{ width: `${(checklist.klaar / totaal) * 100}%` }} />
        </div>
        <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" disabled={verbergen.isPending} onClick={() => verbergen.mutate()}>
          Checklist verbergen
        </button>
      </div>
      {!ingeklapt && (
        <div className="lhv-checklist__stappen">
          {checklist.stappen.map((s, i) => {
            const stap = CHECKSTAP[s.stap];
            return (
              <Link key={s.stap} className={`lhv-checkstap${s.klaar ? " lhv-checkstap--klaar" : ""}`} to={link(stap.pad)}>
                {s.klaar ? (
                  <span className="lhv-mono" style={{ display: "flex", alignItems: "center", gap: 6, color: "var(--succes-tekst)" }}>
                    <IconCheck {...ICOON} size={16} />
                    Klaar
                  </span>
                ) : (
                  <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                )}
                <span className="lhv-checkstap__titel">{stap.titel}</span>
                <span className="lhv-checkstap__tekst">{s.klaar ? stap.klaar : stap.tekst}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Tegels({ data }: { data: OverzichtAntwoord | undefined }) {
  const link = useBeheerLink();
  if (!data) {
    return (
      <div className="lhv-tegels" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="lhv-tegel">
            <Skelet breedte={80} hoogte={12} />
            <Skelet breedte={64} hoogte={40} />
            <Skelet breedte={120} hoogte={14} />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="lhv-tegels">
      {tegels(data.kerncijfers).map((t) => (
        <Link key={t.label} className="lhv-tegel" to={link(t.pad)}>
          <span className="lhv-mono lhv-tegel__label">{t.label}</span>
          <span className="lhv-tegel__getal">{t.getal}</span>
          <span className={`lhv-tegel__sub${t.aandacht ? " lhv-tegel__sub--aandacht" : ""}`}>
            {t.aandacht && <span className="lhv-stip" style={{ width: 8, height: 8, boxShadow: "none" }} />}
            {t.sub}
          </span>
        </Link>
      ))}
    </div>
  );
}

function AandachtNodig({ data }: { data: OverzichtAntwoord | undefined }) {
  const link = useBeheerLink();
  const [open, setOpen] = useState<OverzichtSignaal | null>(null);
  const [alles, setAlles] = useState(false);
  const signalen = data?.signalen ?? [];
  const zichtbaar = alles ? signalen : signalen.slice(0, MAX_GROEPEN);
  const totaal = signalen.reduce((n, s) => n + s.aantal, 0);
  return (
    <section className="lhv-blok" aria-labelledby="aandacht-titel">
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" id="aandacht-titel">
          Aandacht nodig
        </h2>
        {data && (
          <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
            {signalen.length ? `${signalen.length} ${signalen.length === 1 ? "soort" : "soorten"} · ` : ""}
            {totaal} {totaal === 1 ? "signaal" : "signalen"}
          </span>
        )}
      </div>
      {!data ? (
        <SkeletBlok regels={5} />
      ) : signalen.length === 0 ? (
        <GeenSignalen data={data} />
      ) : (
        <>
          {zichtbaar.map((s) => {
            const isOpen = open === s.soort;
            const info = s.ernst === "info";
            return (
              <div key={s.soort}>
                <button
                  type="button"
                  className={`lhv-signaal${isOpen ? " lhv-signaal__open" : ""}`}
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : s.soort)}
                >
                  <span className={`lhv-signaal__stip${info ? " lhv-signaal__stip--info" : ""}`} />
                  <span className="lhv-signaal__aantal">{s.aantal}</span>
                  <span className="lhv-signaal__tekst">{signaaltekst(s)}</span>
                  <span className="lhv-mono lhv-signaal__ernst">{info ? "Info" : "Aandacht"}</span>
                  {isOpen ? <IconChevronDown {...ICOON} /> : <IconChevronRight {...ICOON} />}
                </button>
                {isOpen && (
                  <>
                    {s.regels.map((r, i) => {
                      const doel = signaaldoel(s.soort, r.id);
                      return (
                        <Link key={`${r.id}-${i}`} className="lhv-signaal__sub" to={link(doel.pad)}>
                          {r.naam}
                          {r.toelichting ? ` · ${r.toelichting}` : ""}
                          <span style={{ marginLeft: "auto", paddingRight: 12, textDecoration: "underline", textUnderlineOffset: 4 }}>{doel.actie}</span>
                        </Link>
                      );
                    })}
                    {s.aantal > s.regels.length && (
                      <Link className="lhv-signaal__sub" to={link(signaaldoel(s.soort, null).pad)}>
                        En nog {s.aantal - s.regels.length}
                        <span style={{ marginLeft: "auto", paddingRight: 12, textDecoration: "underline", textUnderlineOffset: 4 }}>Bekijk alle</span>
                      </Link>
                    )}
                  </>
                )}
              </div>
            );
          })}
          {signalen.length > MAX_GROEPEN && (
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-blok__voet" style={{ padding: 0 }} onClick={() => setAlles((x) => !x)}>
              {alles ? "Toon minder signalen" : "Toon alle signalen"}
            </button>
          )}
        </>
      )}
    </section>
  );
}

function GeenSignalen({ data }: { data: OverzichtAntwoord }) {
  if (data.checklist) {
    return (
      <div className="lhv-leegblok">
        <p style={{ margin: 0, fontSize: 17, lineHeight: "26px", color: "var(--inkt-zacht)" }}>
          Begin met de checklist hierboven. Zodra er teams en spelers zijn, zie je hier wat aandacht nodig heeft.
        </p>
      </div>
    );
  }
  if (data.seizoen.status === "afgesloten") {
    return (
      <div className="lhv-leegblok">
        <p style={{ margin: 0, fontSize: 17, lineHeight: "26px", color: "var(--inkt-zacht)" }}>Dit seizoen is afgesloten; er zijn geen signalen meer.</p>
      </div>
    );
  }
  return (
    <div className="lhv-leegblok">
      <span className="lhv-leegblok__icoon">
        <IconCircleCheck {...ICOON} className="lhv-ico lhv-ico--48" stroke={1.25} />
      </span>
      <p style={{ margin: 0, fontFamily: "var(--font-koppen)", fontWeight: 800, fontSize: 32, lineHeight: "32px", textTransform: "uppercase" }}>Alles op orde</p>
      <p style={{ margin: 0, fontSize: 17, lineHeight: "26px", color: "var(--inkt-zacht)" }}>Alles is op orde voor seizoen {data.seizoen.naam}.</p>
    </div>
  );
}

function RecenteActiviteit({ data }: { data: OverzichtAntwoord | undefined }) {
  const { mag } = useBeheer();
  const link = useBeheerLink();
  const regels = data?.recenteActiviteit.slice(0, RECENTE_ACTIVITEIT_AANTAL) ?? [];
  return (
    <section className="lhv-blok" aria-labelledby="activiteit-titel">
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" id="activiteit-titel">
          Recente activiteit
        </h2>
      </div>
      {!data ? (
        <SkeletBlok regels={5} />
      ) : regels.length === 0 ? (
        <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>Nog geen wijzigingen.</p>
      ) : (
        regels.map((r) => (
          <div key={r.id} className="lhv-activiteit">
            <span className="lhv-avatar" aria-hidden="true">
              {initialen(r.wie.naam)}
            </span>
            <div>
              <div>
                <strong style={{ fontWeight: 500 }}>{r.wie.naam}</strong> ·{" "}
                <time className="lhv-activiteit__tijd" dateTime={r.tijd} title={new Date(r.tijd).toLocaleString("nl-NL")}>
                  {relatieveTijd(r.tijd)}
                </time>
              </div>
              <div>{r.omschrijving}</div>
            </div>
          </div>
        ))
      )}
      {data && mag("logboek.inzien") === "ja" && (
        <Link className="lhv-knop lhv-knop--tekst lhv-blok__voet" style={{ padding: 0 }} to={link("/beheer/privacy/logboek")}>
          Alles in het logboek
        </Link>
      )}
    </section>
  );
}

/** Technisch coördinator: zijn lichtingen en teams (S06, Overzicht-TC). Zonder bereik: de hele club. */
function JouwBereik({ data }: { data: OverzichtAntwoord | undefined }) {
  const b = data?.bereik;
  return (
    <section className="lhv-blok" aria-labelledby="bereik-titel">
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" id="bereik-titel">
          Jouw bereik
        </h2>
      </div>
      {!data ? (
        <SkeletBlok regels={4} />
      ) : !b ? (
        <div className="lhv-bereik">
          <div className="lhv-gegeven">
            <span className="lhv-gegeven__label">Bereik</span>
            <span className="lhv-gegeven__waarde">Hele club</span>
          </div>
        </div>
      ) : (
        <div className="lhv-bereik">
          {b.lichtingen.map((l) => (
            <div key={l.id} style={{ display: "contents" }}>
              <div className="lhv-gegeven">
                <span className="lhv-gegeven__label">Lichting</span>
                <span className="lhv-gegeven__waarde">{l.naam}</span>
              </div>
              <div className="lhv-gegeven">
                <span className="lhv-gegeven__label">Categorieën</span>
                <span className="lhv-gegeven__waarde">{l.omschrijving}</span>
              </div>
            </div>
          ))}
          <div className="lhv-gegeven">
            <span className="lhv-gegeven__label">Teams</span>
            <span className="lhv-gegeven__waarde">{b.teams.length}</span>
          </div>
          {b.teams.length > 0 && (
            <div className="lhv-bereik__chips">
              {b.teams.map((t) => (
                <span key={t.id} className="lhv-chip">
                  {t.naam}
                </span>
              ))}
            </div>
          )}
          <p style={{ margin: 0, fontSize: 14, lineHeight: "20px", color: "var(--inkt-zacht)" }}>
            Je ziet alleen teams, spelers en staf in je lichting. Je bereik wijzigen doet de clubbeheerder.
          </p>
        </div>
      )}
    </section>
  );
}
