/**
 * Vierkant bijsnijden vóór het uploaden (B6): het logo in Huisstijl (S30) en de eigen profielfoto (S21).
 * De API snijdt bij met het gekozen vak; dit scherm kiest alleen het vak.
 */
import { BEELDTYPEN, MAX_BESTAND, type Uitsnede } from "@langshetveld/shared";
import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Venster } from "./venster";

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

/** Vierkant bijsnijden (logo S30, profielfoto S21): versleep het vak met vinger of muis, of met de pijltjestoetsen; de schuif maakt het kleiner. */
export function Bijsnijden({
  url,
  breedte,
  hoogte,
  bezig,
  bijSluiten,
  bijKlaar,
  kicker,
  titel,
  uitleg,
  knop,
  rond = false,
}: {
  kicker: string;
  titel: string;
  uitleg: string;
  knop: string;
  /** Profielfoto: het vak toont een cirkel, zoals de foto straks verschijnt. */
  rond?: boolean;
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
  const toets = (e: KeyboardEvent) => {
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
      kicker={kicker}
      titel={titel}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={bezig} onClick={() => bijKlaar(vak)}>
            {knop}
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>{uitleg}</p>
      <div className="lhv-uitsnede">
        <img ref={beeld} src={url} alt="De gekozen afbeelding" draggable={false} />
        <div
          className="lhv-uitsnede__vak"
          role="slider"
          tabIndex={0}
          aria-label="Uitsnede verplaatsen met de pijltjestoetsen"
          aria-valuetext={`links ${vak.x}, boven ${vak.y}, ${vak.grootte} pixels`}
          style={{ left: pct(vak.x, breedte), top: pct(vak.y, hoogte), width: pct(vak.grootte, breedte), height: pct(vak.grootte, hoogte), borderRadius: rond ? "50%" : undefined }}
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

/**
 * Een profielfoto kiezen (S16, S19, S21): controleert type en grootte, en laat een foto die niet vierkant
 * is eerst bijsnijden. `kies` opent de bestandskeuze; `elementen` hoort ergens in het scherm te staan.
 * Roep `sluit` aan na een geslaagde upload.
 */
export function useFotokeuze(o: {
  kicker: string;
  bezig: boolean;
  bijUpload: (bestand: File, uitsnede?: Uitsnede) => void;
  bijFout: (melding: string) => void;
}): { kies: () => void; sluit: () => void; elementen: ReactNode } {
  const invoer = useRef<HTMLInputElement>(null);
  const [keuze, setKeuze] = useState<{ bestand: File; url: string; breedte: number; hoogte: number } | null>(null);
  const sluit = () => {
    if (keuze) URL.revokeObjectURL(keuze.url);
    setKeuze(null);
  };
  const gekozen = (bestand: File | undefined) => {
    if (invoer.current) invoer.current.value = "";
    if (!bestand) return;
    if (!(BEELDTYPEN.profielfoto as readonly string[]).includes(bestand.type)) return o.bijFout("Kies een foto als PNG of JPG.");
    if (bestand.size > MAX_BESTAND.profielfoto) return o.bijFout("Deze foto is groter dan 2 MB. Kies een kleinere foto.");
    const url = URL.createObjectURL(bestand);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth === img.naturalHeight) {
        URL.revokeObjectURL(url);
        o.bijUpload(bestand);
      } else setKeuze({ bestand, url, breedte: img.naturalWidth, hoogte: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      o.bijFout("Deze foto kan niet worden gelezen. Kies een andere foto.");
    };
    img.src = url;
  };
  return {
    kies: () => invoer.current?.click(),
    sluit,
    elementen: (
      <>
        <input ref={invoer} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => gekozen(e.target.files?.[0])} />
        {keuze && (
          <Bijsnijden
            {...keuze}
            rond
            kicker={o.kicker}
            titel="Profielfoto bijsnijden"
            uitleg="De foto wordt vierkant en verschijnt rond, in zwart-wit. Versleep het vak naar het deel dat je wilt gebruiken."
            knop="Foto opslaan"
            bezig={o.bezig}
            bijSluiten={sluit}
            bijKlaar={(uitsnede) => o.bijUpload(keuze.bestand, uitsnede)}
          />
        )}
      </>
    ),
  };
}

/** Het uitsnedevak als query voor de API (B6). */
export const uitsnedeQuery = (u?: Uitsnede) => (u ? `?x=${u.x}&y=${u.y}&grootte=${u.grootte}` : "");
