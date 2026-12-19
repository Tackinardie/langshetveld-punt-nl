/**
 * Keuzemenu (design system: Menu): een knop die een lijst opent, voor de seizoenkiezer en de
 * contextwisselaar. Sluit met Escape of een klik ernaast; pijltjestoetsen lopen door de items.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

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
        onClick={() => setOpen(!open)}
      >
        {knop}
      </button>
      {open && (
        <div className="lhv-menu" role="menu" id={id}>
          {children(sluit)}
        </div>
      )}
    </div>
  );
}
