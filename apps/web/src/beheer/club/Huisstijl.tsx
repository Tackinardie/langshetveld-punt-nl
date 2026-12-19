/**
 * S30 Huisstijl: logo (uploaden, vierkant bijsnijden, verwijderen) en drie clubkleuren met
 * contrastcontrole en een live voorbeeld. De tekstkleur kiest het systeem (2.2).
 */
import { BEELDTYPEN, lijktOpStatuskleur, MAX_BESTAND, STANDAARDKLEUREN, tekstOpKleur, type huisstijl } from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  IconAlertTriangle,
  IconHome,
  IconPhoto,
  IconPlus,
  IconShirtSport,
  IconUserCircle,
  IconUsers,
  IconChartBar,
  IconCalendar,
} from "@tabler/icons-react";
import { useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import type { z } from "zod";
import { api } from "../../api/client";
import { Hint, LaadFout } from "../../componenten/blok";
import { clubkleuren, initialen } from "../../componenten/club";
import { ICOON } from "../../componenten/formulier";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useClubpad, useConcept, useMeldFout } from "../gegevens";
import { useBeheer } from "../omgeving";

type Huisstijl = z.infer<typeof huisstijl>;
type Kleuren = Pick<Huisstijl, "kleur1" | "kleur2" | "kleur3">;
const KLEUREN = ["kleur1", "kleur2", "kleur3"] as const;

const KLEURUITLEG = {
  kleur1: { titel: "Kleur 1 · primair", uitleg: "Knoppen, actief menu-item en links" },
  kleur2: { titel: "Kleur 2 · secundair", uitleg: "Menubalk, beheerband en koppen van spelers en teams" },
  kleur3: { titel: "Kleur 3 · accent", uitleg: "Badges, tellers en grote cijfers; tekst erop wordt automatisch donker of licht" },
} as const;

const HEX = /^#[0-9a-fA-F]{6}$/;

function useHuisstijl() {
  const { pad, clubId } = useClubpad();
  return useQuery({ queryKey: ["huisstijl", clubId], queryFn: () => api<Huisstijl>(pad("/club/huisstijl")) });
}

export function HuisstijlTab() {
  const q = useHuisstijl();
  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;
  return <HuisstijlFormulier huisstijl={q.data} />;
}

function HuisstijlFormulier({ huisstijl }: { huisstijl: Huisstijl }) {
  const { mag, context } = useBeheer();
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const toast = useToast();
  const meld = useMeldFout(["huisstijl", clubId]);
  const bron: Kleuren = { kleur1: huisstijl.kleur1, kleur2: huisstijl.kleur2, kleur3: huisstijl.kleur3 };
  const c = useConcept(bron);
  const kleuren = c.waarden!;
  const magKleuren = mag("club.kleuren") === "ja";
  const ongeldig = KLEUREN.some((k) => kleuren[k] !== null && !HEX.test(kleuren[k]!));

  const naOpslaan = (nieuw: Huisstijl) => {
    qc.setQueryData(["huisstijl", clubId], nieuw);
    // Logo en kleuren zijn direct zichtbaar in de hele beheermodule (S30).
    void qc.invalidateQueries({ queryKey: ["clubcontext", clubId] });
    void qc.invalidateQueries({ queryKey: ["ik"] });
    void qc.invalidateQueries({ queryKey: ["overzicht", clubId] });
  };
  const opslaan = useMutation({
    mutationFn: () => api<Huisstijl>(pad("/club/huisstijl"), { methode: "PATCH", body: { versie: huisstijl.versie, ...c.wijzigingen } }),
    onSuccess: (nieuw) => {
      naOpslaan(nieuw);
      c.wis();
      toast("Huisstijl opgeslagen");
    },
    onError: meld,
  });
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    if (c.gewijzigd && !ongeldig) opslaan.mutate();
  };
  const standaard = KLEUREN.every((k) => kleuren[k] === null);

  return (
    <form onSubmit={versturen} noValidate>
      <Onopgeslagen gewijzigd={c.gewijzigd} />
      <div className="lhv-tweeblok" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
        <div className="lhv-formblok">
          <Logo huisstijl={huisstijl} naOpslaan={naOpslaan} />
          <div className="lhv-blok__kop">
            <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
              Clubkleuren
            </h2>
            {standaard && (
              <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
                Standaardpalet
              </span>
            )}
          </div>
          {KLEUREN.map((k) => (
            <Kleurregel key={k} sleutel={k} waarde={kleuren[k]} uit={!magKleuren} bijWijzigen={(v) => c.zet(k, v)} />
          ))}
        </div>
        <div className="lhv-formblok">
          <div className="lhv-blok__kop">
            <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
              Live voorbeeld
            </h2>
            <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
              Beheer · licht
            </span>
          </div>
          <Voorbeeld kleuren={kleuren} clubnaam={context.club.naam} />
          <div className="lhv-fase2">Een voorbeeld van de coach-app volgt in fase 2.</div>
          <Hint>De tekstkleur stel je niet in: die kiezen we automatisch, zodat alles leesbaar blijft.</Hint>
        </div>
      </div>
      {magKleuren && (
        <div className="lhv-opslaanbalk">
          <button
            type="button"
            className="lhv-knop lhv-knop--tekst"
            disabled={standaard}
            onClick={() => KLEUREN.forEach((k) => c.zet(k, null))}
          >
            Standaardkleuren herstellen
          </button>
          <span className="lhv-opslaanbalk__ruimte" />
          {c.gewijzigd && (
            <button type="button" className="lhv-knop lhv-knop--tekst" onClick={c.wis}>
              Annuleren
            </button>
          )}
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!c.gewijzigd || ongeldig || opslaan.isPending}>
            Opslaan
          </button>
        </div>
      )}
    </form>
  );
}

/** Eén clubkleur: kleurkiezer, hex-invoer, contrastlabel en de hint bij een statuskleur (S30). */
function Kleurregel({
  sleutel,
  waarde,
  uit,
  bijWijzigen,
}: {
  sleutel: (typeof KLEUREN)[number];
  waarde: string | null;
  uit: boolean;
  bijWijzigen: (v: string | null) => void;
}) {
  const [tekst, setTekst] = useState<string | null>(null);
  const getoond = waarde ?? STANDAARDKLEUREN[sleutel];
  const geldig = HEX.test(getoond);
  const t = geldig ? tekstOpKleur(getoond) : null;
  const { titel, uitleg } = KLEURUITLEG[sleutel];
  const invoerId = `kleur-${sleutel}`;
  const zetTekst = (v: string) => {
    setTekst(v);
    const hex = v.startsWith("#") ? v : `#${v}`;
    if (HEX.test(hex)) bijWijzigen(hex.toUpperCase());
  };
  return (
    <div className="lhv-kleurregel">
      <input
        type="color"
        aria-label={`${titel}: kiezen`}
        value={geldig ? getoond.toLowerCase() : "#000000"}
        disabled={uit}
        onChange={(e) => {
          setTekst(null);
          bijWijzigen(e.target.value.toUpperCase());
        }}
      />
      <div>
        <strong style={{ fontWeight: 600 }}>{titel}</strong>
        <div className="lhv-kleurregel__uitleg">{uitleg}</div>
        <div style={{ marginTop: 6, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {t && (
            <span className={`lhv-status ${t.voldoende ? "lhv-status--succes" : "lhv-status--fout"}`}>
              {t.voldoende ? "Goed leesbaar" : "Onvoldoende contrast"}
            </span>
          )}
          {waarde === null && <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>Standaard</span>}
        </div>
        {t && !t.voldoende && (
          <div className="lhv-kleurregel__uitleg" style={{ marginTop: 4 }}>
            Deze kleur haalt geen 4,5:1 met donkere of lichte tekst; daarom gebruiken we hier de standaardkleur.
          </div>
        )}
        {geldig && lijktOpStatuskleur(getoond) && (
          <div className="lhv-rijmelding lhv-rijmelding--dubbel" style={{ margin: "4px 0 0" }}>
            <IconAlertTriangle {...ICOON} size={16} />
            <span>Lijkt op de kleur voor meldingen</span>
          </div>
        )}
      </div>
      <span className="lhv-veld__invoer">
        <input
          id={invoerId}
          aria-label={`${titel}: hexcode`}
          value={tekst ?? getoond}
          disabled={uit}
          maxLength={7}
          spellCheck={false}
          style={{ fontFamily: "var(--font-labels)" }}
          onChange={(e) => zetTekst(e.target.value)}
          onBlur={() => setTekst(null)}
        />
      </span>
    </div>
  );
}

// --- Logo ---------------------------------------------------------------------------------------------

type Uitsnede = { x: number; y: number; grootte: number };

function Logo({ huisstijl, naOpslaan }: { huisstijl: Huisstijl; naOpslaan: (h: Huisstijl) => void }) {
  const { mag, context } = useBeheer();
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const meld = useMeldFout(["huisstijl", clubId]);
  const invoer = useRef<HTMLInputElement>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [bijsnijden, setBijsnijden] = useState<{ bestand: File; url: string; breedte: number; hoogte: number } | null>(null);
  const magLogo = mag("club.logo") === "ja";

  const upload = useMutation({
    mutationFn: ({ bestand, uitsnede }: { bestand: File; uitsnede?: Uitsnede }) =>
      api<Huisstijl>(pad(`/club/huisstijl/logo${uitsnede ? `?x=${uitsnede.x}&y=${uitsnede.y}&grootte=${uitsnede.grootte}` : ""}`), {
        methode: "PUT",
        bestand,
      }),
    onSuccess: (h) => {
      naOpslaan(h);
      setBijsnijden(null);
      toast("Logo opgeslagen");
    },
    onError: meld,
  });
  const verwijderen = useMutation({
    mutationFn: () => api<Huisstijl>(pad("/club/huisstijl/logo"), { methode: "DELETE" }),
    onSuccess: (h) => {
      naOpslaan(h);
      toast("Logo verwijderd");
    },
    onError: meld,
  });

  const gekozen = (bestand: File | undefined) => {
    if (invoer.current) invoer.current.value = "";
    if (!bestand) return;
    setFout(null);
    if (!(BEELDTYPEN.logo as readonly string[]).includes(bestand.type)) return setFout("Kies een PNG, JPG of SVG.");
    if (bestand.size > MAX_BESTAND.logo) return setFout("Dit bestand is groter dan 2 MB. Kies een kleiner bestand.");
    // Een SVG schaalt mee en gaat zonder bijsnijden; een vierkante foto ook.
    if (bestand.type === "image/svg+xml") return upload.mutate({ bestand });
    const url = URL.createObjectURL(bestand);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth === img.naturalHeight) {
        URL.revokeObjectURL(url);
        upload.mutate({ bestand });
      } else {
        setBijsnijden({ bestand, url, breedte: img.naturalWidth, hoogte: img.naturalHeight });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setFout("Dit bestand kan niet worden gelezen. Kies een ander bestand.");
    };
    img.src = url;
  };

  const voorbeeld = huisstijl.logo ? <img src={huisstijl.logo} alt="" style={{ width: 72, height: 72, objectFit: "contain" }} /> : (
    <span className="lhv-logo-wk">{initialen(context.club.naam, context.club.korteNaam)}</span>
  );
  return (
    <>
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
          Logo
        </h2>
        <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
          PNG, JPG of SVG · max. 2 MB
        </span>
      </div>
      <div className="lhv-logovoorbeeld" aria-label={huisstijl.logo ? "Het logo op een lichte en een donkere achtergrond" : "Nog geen logo; de initialen staan in de plaats"}>
        <div style={{ background: "#fff" }}>{voorbeeld}</div>
        <div style={{ background: "#161618" }}>{voorbeeld}</div>
      </div>
      {fout && (
        <div className="lhv-rijmelding" role="alert">
          <IconAlertTriangle {...ICOON} size={16} />
          <span>{fout}</span>
        </div>
      )}
      {magLogo && (
        <div style={{ display: "flex", gap: "var(--ruimte-2)" }}>
          <input ref={invoer} type="file" accept="image/png,image/jpeg,image/svg+xml" hidden onChange={(e) => gekozen(e.target.files?.[0])} />
          <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" disabled={upload.isPending} onClick={() => invoer.current?.click()}>
            <IconPhoto {...ICOON} />
            {huisstijl.logo ? "Ander logo" : "Logo uploaden"}
          </button>
          {huisstijl.logo && (
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" disabled={verwijderen.isPending} onClick={() => verwijderen.mutate()}>
              Verwijderen
            </button>
          )}
        </div>
      )}
      {bijsnijden && (
        <Bijsnijden
          {...bijsnijden}
          bezig={upload.isPending}
          bijSluiten={() => {
            URL.revokeObjectURL(bijsnijden.url);
            setBijsnijden(null);
          }}
          bijKlaar={(uitsnede) => upload.mutate({ bestand: bijsnijden.bestand, uitsnede })}
        />
      )}
    </>
  );
}

/** Beginvak: het grootste vierkant in het midden. */
export function middenvak(breedte: number, hoogte: number): Uitsnede {
  const grootte = Math.min(breedte, hoogte);
  return { x: Math.round((breedte - grootte) / 2), y: Math.round((hoogte - grootte) / 2), grootte };
}

/** Houdt het vak binnen het beeld. */
export function binnenBeeld(v: Uitsnede, breedte: number, hoogte: number): Uitsnede {
  const grootte = Math.max(16, Math.min(Math.round(v.grootte), breedte, hoogte));
  return {
    grootte,
    x: Math.max(0, Math.min(Math.round(v.x), breedte - grootte)),
    y: Math.max(0, Math.min(Math.round(v.y), hoogte - grootte)),
  };
}

/** Vierkant bijsnijden (S30): versleep het vak met vinger of muis, of met de pijltjestoetsen; de schuif maakt het kleiner. */
function Bijsnijden({
  url,
  breedte,
  hoogte,
  bezig,
  bijSluiten,
  bijKlaar,
}: {
  url: string;
  breedte: number;
  hoogte: number;
  bezig: boolean;
  bijSluiten: () => void;
  bijKlaar: (u: Uitsnede) => void;
}) {
  const [vak, setVak] = useState(() => middenvak(breedte, hoogte));
  const beeld = useRef<HTMLImageElement>(null);
  const sleep = useRef<{ x: number; y: number; vak: Uitsnede } | null>(null);
  const schaal = () => (beeld.current ? breedte / beeld.current.clientWidth : 1);
  const omlaag = (e: ReactPointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    sleep.current = { x: e.clientX, y: e.clientY, vak };
  };
  const beweeg = (e: ReactPointerEvent) => {
    const s = sleep.current;
    if (!s) return;
    const f = schaal();
    setVak(binnenBeeld({ ...s.vak, x: s.vak.x + (e.clientX - s.x) * f, y: s.vak.y + (e.clientY - s.y) * f }, breedte, hoogte));
  };
  const toets = (e: React.KeyboardEvent) => {
    const stap = Math.max(1, Math.round(Math.min(breedte, hoogte) / 50));
    const d = { ArrowLeft: [-stap, 0], ArrowRight: [stap, 0], ArrowUp: [0, -stap], ArrowDown: [0, stap] }[e.key];
    if (!d) return;
    e.preventDefault();
    setVak((v) => binnenBeeld({ ...v, x: v.x + d[0]!, y: v.y + d[1]! }, breedte, hoogte));
  };
  const max = Math.min(breedte, hoogte);
  const pct = (n: number, totaal: number) => `${(n / totaal) * 100}%`;
  return (
    <Venster
      kicker="Huisstijl · Logo"
      titel="Logo bijsnijden"
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={bezig} onClick={() => bijKlaar(vak)}>
            Logo opslaan
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>Het logo wordt vierkant. Versleep het vak naar het deel dat je wilt gebruiken.</p>
      <div className="lhv-uitsnede">
        <img ref={beeld} src={url} alt="Het gekozen logo" draggable={false} />
        <div
          className="lhv-uitsnede__vak"
          role="slider"
          tabIndex={0}
          aria-label="Uitsnede verplaatsen met de pijltjestoetsen"
          aria-valuetext={`links ${vak.x}, boven ${vak.y}, ${vak.grootte} pixels`}
          style={{ left: pct(vak.x, breedte), top: pct(vak.y, hoogte), width: pct(vak.grootte, breedte), height: pct(vak.grootte, hoogte) }}
          onPointerDown={omlaag}
          onPointerMove={beweeg}
          onPointerUp={() => (sleep.current = null)}
          onKeyDown={toets}
        />
      </div>
      <label className="lhv-veld__label" style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-3)" }}>
        Grootte
        <input
          type="range"
          min={Math.min(64, max)}
          max={max}
          value={vak.grootte}
          onChange={(e) => {
            const g = Number(e.target.value);
            setVak((v) => binnenBeeld({ grootte: g, x: v.x + (v.grootte - g) / 2, y: v.y + (v.grootte - g) / 2 }, breedte, hoogte));
          }}
          style={{ flex: 1 }}
        />
      </label>
    </Venster>
  );
}

// --- Live voorbeeld -----------------------------------------------------------------------------------

/** Een klein beheerscherm in de gekozen kleuren (S30): beheerband, menubalk, actief item, knop en teller. */
function Voorbeeld({ kleuren, clubnaam }: { kleuren: Kleuren; clubnaam: string }) {
  const geldig = Object.fromEntries(KLEUREN.map((k) => [k, kleuren[k] && HEX.test(kleuren[k]!) ? kleuren[k] : null])) as Kleuren;
  const item = (Icoon: typeof IconHome, label: string, extra?: React.ReactNode, actief?: boolean) => (
    <span className="lhv-menubalk__item" aria-current={actief ? "page" : undefined}>
      <Icoon size={22} stroke={1.5} aria-hidden />
      <span>{label}</span>
      {extra}
    </span>
  );
  return (
    <div className="lhv-minivb" aria-hidden="true">
      <div className="lhv-minivb__binnen" style={clubkleuren(geldig)}>
        <div className="lhv-beheerband">
          <span>Beheer · {clubnaam}</span>
          <span className="lhv-beheerband__rechts">Clubbeheerder</span>
        </div>
        <div className="lhv-scherm__romp">
          <nav className="lhv-menubalk">
            {item(IconHome, "Overzicht")}
            {item(IconUsers, "Spelers", <span className="lhv-menubalk__teller">5</span>)}
            {item(IconShirtSport, "Teams", undefined, true)}
            {item(IconChartBar, "Analyse")}
            {item(IconCalendar, "Seizoenen")}
            <div className="lhv-menubalk__vast">
              <div className="lhv-menubalk__scheiding" />
              {item(IconUserCircle, "Profiel")}
            </div>
          </nav>
          <div className="lhv-scherm__kolom">
            <div style={{ padding: 32, display: "flex", flexDirection: "column", gap: 20 }}>
              <div className="lhv-mono lhv-paginakop__kicker">03 · Teams</div>
              <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <h1 className="lhv-paginakop__titel" style={{ margin: 0 }}>
                  Teams
                </h1>
                <span className="lhv-menubalk__teller" style={{ position: "static" }}>
                  18
                </span>
                <span className="lhv-knop lhv-knop--primair" style={{ marginLeft: "auto" }}>
                  <IconPlus {...ICOON} />
                  Team toevoegen
                </span>
              </div>
              <div className="lhv-teamkop" style={{ padding: "16px 24px 32px" }}>
                <div className="lhv-teamkop__rij">
                  <h2 className="lhv-teamkop__naam" style={{ fontSize: 56, lineHeight: "52px" }}>
                    JO11-2
                  </h2>
                  <div className="lhv-teamkop__tellers">
                    <div className="lhv-teamkop__teller">
                      <strong>11</strong>
                      <span>Vast</span>
                    </div>
                  </div>
                </div>
              </div>
              <span style={{ color: "var(--kleur-1)", fontWeight: 600, textDecoration: "underline" }}>Bekijk alle teams</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
