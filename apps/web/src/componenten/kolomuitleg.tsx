/**
 * Kolomkop met uitleg: verschijnt bij stilstaan met de muis, bij focus met het toetsenbord en bij een
 * tik op een tablet. De uitleg staat vast op het scherm (position: fixed), zodat een tabel die
 * horizontaal schuift hem niet afsnijdt.
 */
import { useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from "react";

const BREEDTE = 280;
const MARGE = 12;

type Plek = { left: number; top: number; boven: boolean };

export function Kolomkop({
  uitleg,
  sortering,
  bijSorteren,
  children,
}: {
  uitleg: string;
  /** Alleen bij de kolom waarop nu is gesorteerd. */
  sortering?: "ascending" | "descending";
  /** Zonder sorteren is de kop alleen een plek voor de uitleg. */
  bijSorteren?: () => void;
  children: ReactNode;
}): ReactElement {
  const id = useId();
  const kop = useRef<HTMLButtonElement & HTMLSpanElement>(null);
  const [plek, setPlek] = useState<Plek | null>(null);

  const toon = () => {
    const r = kop.current?.getBoundingClientRect();
    if (!r) return;
    // Uit beeld geschoven: dan ook geen uitleg meer.
    if (r.bottom < 0 || r.top > window.innerHeight) return setPlek(null);
    const boven = r.top > 160;
    setPlek({
      left: Math.max(MARGE, Math.min(r.left, window.innerWidth - BREEDTE - MARGE)),
      top: boven ? r.top : r.bottom,
      boven,
    });
  };
  const verberg = () => setPlek(null);

  const open = plek !== null;
  // Bij scrollen schuift de uitleg mee: springen met Tab naar een kop buiten beeld laat het scherm ook scrollen.
  useEffect(() => {
    if (!open) return;
    const toets = (e: KeyboardEvent) => e.key === "Escape" && setPlek(null);
    window.addEventListener("keydown", toets);
    window.addEventListener("scroll", toon, true);
    window.addEventListener("resize", toon);
    return () => {
      window.removeEventListener("keydown", toets);
      window.removeEventListener("scroll", toon, true);
      window.removeEventListener("resize", toon);
    };
  }, [open]);

  const gedeeld = { ref: kop, onFocus: toon, onBlur: verberg, "aria-describedby": open ? id : undefined };
  return (
    <th aria-sort={sortering} onMouseEnter={toon} onMouseLeave={verberg}>
      {bijSorteren ? (
        <button type="button" className="lhv-sorteer lhv-kolomkop" onClick={bijSorteren} {...gedeeld}>
          {children}
        </button>
      ) : (
        <span className="lhv-kolomkop" tabIndex={0} {...gedeeld}>
          {children}
        </span>
      )}
      {plek && (
        <span
          id={id}
          role="tooltip"
          className={`lhv-kolomuitleg${plek.boven ? " lhv-kolomuitleg--boven" : ""}`}
          style={{ left: plek.left, top: plek.top, width: BREEDTE }}
        >
          <span className="lhv-kolomuitleg__tekst">{uitleg}</span>
        </span>
      )}
    </th>
  );
}
