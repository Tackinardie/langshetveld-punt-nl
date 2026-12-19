/**
 * Bevestigingsvenster (design system: Venster): midden in beeld, voor een beslissing met gevolgen,
 * zoals een kortere bewaartermijn of weggaan met onopgeslagen wijzigingen. Escape en Annuleren sluiten.
 */
import { useEffect, useId, useRef, type ReactNode } from "react";

export function Venster({
  kicker,
  titel,
  bijSluiten,
  voet,
  children,
}: {
  kicker?: string;
  titel: string;
  bijSluiten: () => void;
  voet: ReactNode;
  children?: ReactNode;
}) {
  const id = useId();
  const doos = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const terug = document.activeElement as HTMLElement | null;
    doos.current?.querySelector<HTMLElement>(".lhv-venster__voet button")?.focus();
    return () => terug?.focus?.();
  }, []);
  const toets = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      bijSluiten();
      return;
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
  return (
    <>
      <div className="lhv-overlay lhv-overlay--venster" onClick={bijSluiten} aria-hidden="true" />
      <div ref={doos} className="lhv-venster" role="alertdialog" aria-modal="true" aria-labelledby={id} onKeyDown={toets}>
        <div className="lhv-venster__kop">
          {kicker && (
            <div className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
              {kicker}
            </div>
          )}
          <h2 className="lhv-venster__titel" id={id}>
            {titel}
          </h2>
        </div>
        {children && <div className="lhv-venster__romp">{children}</div>}
        <div className="lhv-venster__voet">{voet}</div>
      </div>
    </>
  );
}
