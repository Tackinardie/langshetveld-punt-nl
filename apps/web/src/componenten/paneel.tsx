/**
 * Paneel van rechts (design system: Paneel): voor een kleine taak naast het scherm, zoals wachtwoord
 * wijzigen. Sluit met Escape, de sluitknop of een klik op de achtergrond; de focus blijft erin.
 */
import { IconX } from "@tabler/icons-react";
import { useEffect, useId, useRef, type FormEvent, type ReactNode } from "react";
import { ICOON } from "./formulier";

export function Paneel({
  kicker,
  titel,
  bijSluiten,
  bijVersturen,
  voet,
  breed,
  children,
}: {
  kicker?: string;
  titel: string;
  bijSluiten: () => void;
  bijVersturen?: (e: FormEvent) => void;
  voet?: ReactNode;
  /** Breed paneel voor een groter formulier (spelvorm, lichting). */
  breed?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const doos = useRef<HTMLElement>(null);
  useEffect(() => {
    const terug = document.activeElement as HTMLElement | null;
    // Het eerste veld of de eerste knop; zonder die (alleen tekst of links) de sluitknop, zodat Escape werkt.
    (doos.current?.querySelector<HTMLElement>("input, button:not([aria-label=Sluiten])") ?? doos.current?.querySelector<HTMLElement>("button"))?.focus();
    return () => terug?.focus?.();
  }, []);
  const toets = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      // Een venster boven het paneel sluit eerst zichzelf.
      if (document.querySelector(".lhv-venster")) return;
      return bijSluiten();
    }
    if (e.key !== "Tab") return;
    const focusbaar = [...(doos.current?.querySelectorAll<HTMLElement>("input, button, a[href], select, textarea") ?? [])].filter(
      (x) => !x.hasAttribute("disabled"),
    );
    const [eerste, laatste] = [focusbaar[0], focusbaar.at(-1)];
    if (e.shiftKey && document.activeElement === eerste) {
      e.preventDefault();
      laatste?.focus();
    } else if (!e.shiftKey && document.activeElement === laatste) {
      e.preventDefault();
      eerste?.focus();
    }
  };
  const inhoud = (
    <>
      <div className="lhv-paneel__romp lhv-paneel__romp--form" style={{ overflowY: "auto", gap: "var(--ruimte-5)" }}>
        {children}
      </div>
      {voet && <div className="lhv-paneel__voet lhv-paneel__voet--spreid">{voet}</div>}
    </>
  );
  return (
    <>
      <div className="lhv-overlay" onClick={bijSluiten} aria-hidden="true" />
      <aside ref={doos} className={`lhv-paneel${breed ? " lhv-paneel--breed" : ""}`} role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={toets}>
        <div className="lhv-paneel__kop">
          <div style={{ flex: 1 }}>
            {kicker && (
              <div className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
                {kicker}
              </div>
            )}
            <h2 className="lhv-paneel__titel" id={id}>
              {titel}
            </h2>
          </div>
          <button type="button" className="lhv-knop lhv-knop--tekst" aria-label="Sluiten" title="Sluiten" style={{ padding: "0 8px", textDecoration: "none" }} onClick={bijSluiten}>
            <IconX {...ICOON} size={24} />
          </button>
        </div>
        {bijVersturen ? (
          <form onSubmit={bijVersturen} noValidate style={{ display: "contents" }}>
            {inhoud}
          </form>
        ) : (
          inhoud
        )}
      </aside>
    </>
  );
}
