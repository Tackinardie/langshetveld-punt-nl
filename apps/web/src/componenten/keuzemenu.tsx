/**
 * Keuzemenu (design system: Menu): een knop die een lijst opent, voor de seizoenkiezer en de
 * contextwisselaar. Sluit met Escape of een klik ernaast; pijltjestoetsen lopen door de items.
 *
 * Het menu staat vast op het scherm (position: fixed), bij de knop. Zo valt het niet weg achter de rand
 * van een tabel die zelf scrolt, en klapt het naar boven als er onder de knop geen ruimte is.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

const AFSTAND = 8;
const MARGE = 8;

/** Plek van het menu bij de knop: onder de knop, of erboven als het daar niet past; altijd binnen het venster. */
export function menuPlek(
  knop: { top: number; bottom: number; left: number; right: number },
  menu: { width: number; height: number },
  venster: { width: number; height: number },
  rechts: boolean,
): { top: number; left: number } {
  const onder = knop.bottom + AFSTAND;
  const boven = knop.top - AFSTAND - menu.height;
  const pastOnder = onder + menu.height <= venster.height - MARGE;
  const top = pastOnder || boven < MARGE ? Math.min(onder, Math.max(MARGE, venster.height - MARGE - menu.height)) : boven;
  const gewenst = rechts ? knop.right - menu.width : knop.left;
  const left = Math.min(Math.max(MARGE, gewenst), Math.max(MARGE, venster.width - MARGE - menu.width));
  return { top, left };
}

export function Keuzemenu({
  knop,
  knopKlasse,
  knopLabel,
  rechts,
  children,
}: {
  knop: ReactNode;
  knopKlasse: string;
  knopLabel?: string;
  rechts?: boolean;
  children: (sluit: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const doos = useRef<HTMLDivElement>(null);
  const knopRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [plek, setPlek] = useState<CSSProperties>({ visibility: "hidden" });

  // Plaatsen voordat de browser tekent, en opnieuw bij scrollen (ook in een tabel) en bij een ander venster.
  useLayoutEffect(() => {
    if (!open) return;
    const plaats = () => {
      const k = knopRef.current?.getBoundingClientRect();
      const m = menuRef.current;
      if (!k || !m) return;
      const p = menuPlek(k, { width: m.offsetWidth, height: m.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }, !!rechts);
      setPlek({ top: p.top, left: p.left });
    };
    plaats();
    window.addEventListener("scroll", plaats, true);
    window.addEventListener("resize", plaats);
    return () => {
      window.removeEventListener("scroll", plaats, true);
      window.removeEventListener("resize", plaats);
    };
  }, [open, rechts]);

  useEffect(() => {
    if (!open) return;
    const klik = (e: MouseEvent) => {
      if (!doos.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", klik);
    doos.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    return () => document.removeEventListener("mousedown", klik);
  }, [open]);

  const sluit = () => {
    setOpen(false);
    setPlek({ visibility: "hidden" });
    knopRef.current?.focus();
  };

  const toets = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") return sluit();
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(doos.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const volgende = e.key === "ArrowDown" ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
    items[volgende]?.focus();
  };

  return (
    <div ref={doos} className={`lhv-keuzemenu${rechts ? " lhv-keuzemenu--rechts" : ""}`} onKeyDown={toets}>
      <button
        ref={knopRef}
        type="button"
        className={knopKlasse}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={knopLabel}
        onClick={() => {
          setPlek({ visibility: "hidden" });
          setOpen(!open);
        }}
      >
        {knop}
      </button>
      {open && (
        <div ref={menuRef} className="lhv-menu lhv-menu--zwevend" role="menu" id={id} style={plek}>
          {children(sluit)}
        </div>
      )}
    </div>
  );
}
