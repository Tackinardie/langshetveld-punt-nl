/**
 * Bouwstenen voor schermen met gegevens (2.4): een blok dat niet kon laden met "Opnieuw proberen",
 * een lege staat met uitleg en een actie, en een hint onder een blok.
 */
import { IconAlertTriangle, IconInfoCircle } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { ICOON } from "./formulier";

export function LaadFout({ opnieuw, tekst = "Kon niet laden" }: { opnieuw: () => void; tekst?: string }) {
  return (
    <div className="lhv-leegblok" role="alert">
      <span style={{ color: "var(--fout-tekst)" }}>
        <IconAlertTriangle {...ICOON} className="lhv-ico lhv-ico--32" />
      </span>
      <p style={{ margin: 0, fontWeight: 600 }}>{tekst}</p>
      <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={opnieuw}>
        Opnieuw proberen
      </button>
    </div>
  );
}

export function LegeStaat({ icoon, titel, children, acties }: { icoon: ReactNode; titel: string; children: ReactNode; acties?: ReactNode }) {
  return (
    <div className="lhv-leeg">
      <span className="lhv-leeg__icoon">{icoon}</span>
      <h2 className="lhv-leeg__titel">{titel}</h2>
      <p className="lhv-leeg__tekst">{children}</p>
      {acties && <div style={{ display: "flex", gap: "var(--ruimte-3)", flexWrap: "wrap" }}>{acties}</div>}
    </div>
  );
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <div className="lhv-hint">
      <IconInfoCircle {...ICOON} />
      <span>{children}</span>
    </div>
  );
}

/** Aan/uit-schakelaar (design system: Schakelaar), als knop met role="switch". */
export function Schakelaar({
  aan,
  bijWijzigen,
  label,
  uit,
}: {
  aan: boolean;
  bijWijzigen: (aan: boolean) => void;
  label: string;
  uit?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={aan}
      aria-label={label}
      aria-disabled={uit || undefined}
      className={`lhv-schakelaar${aan ? " lhv-schakelaar--aan" : ""}`}
      onClick={() => !uit && bijWijzigen(!aan)}
    >
      <span className="lhv-schakelaar__baan" />
      <span style={{ fontSize: 14 }}>{aan ? "Aan" : "Uit"}</span>
    </button>
  );
}

/** Keuze uit een paar opties naast elkaar (design system: Segment). */
export function Segment<T extends string | number>({
  opties,
  waarde,
  bijWijzigen,
  label,
  uit,
  klein,
}: {
  opties: readonly { waarde: T; label: string }[];
  waarde: T;
  bijWijzigen: (w: T) => void;
  label: string;
  uit?: boolean;
  klein?: boolean;
}) {
  return (
    <div className={`lhv-segment${klein ? " lhv-segment--klein" : ""}`} role="radiogroup" aria-label={label}>
      {opties.map((o) => (
        <button
          key={String(o.waarde)}
          type="button"
          role="radio"
          aria-checked={o.waarde === waarde}
          disabled={uit}
          className={o.waarde === waarde ? "lhv-segment--aan" : undefined}
          onClick={() => bijWijzigen(o.waarde)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Keuze uit een paar kaarten met uitleg (design system: Kaartkeuze), zoals "Alleen nieuwe teams". */
export function Kaartkeuze<T extends string | boolean>({
  opties,
  waarde,
  bijWijzigen,
  label,
}: {
  opties: readonly { waarde: T; titel: string; tekst?: ReactNode }[];
  waarde: T;
  bijWijzigen: (w: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-2)" }}>
      {opties.map((o) => {
        const aan = o.waarde === waarde;
        return (
          <button
            key={String(o.waarde)}
            type="button"
            role="radio"
            aria-checked={aan}
            className={`lhv-kaartkeuze${aan ? " lhv-kaartkeuze--aan" : ""}`}
            style={{ font: "inherit", color: "inherit", textAlign: "left", cursor: "pointer" }}
            onClick={() => bijWijzigen(o.waarde)}
          >
            <span className="lhv-radio" />
            <div>
              <strong>{o.titel}</strong>
              {o.tekst && <p style={{ margin: "4px 0 0", color: "var(--inkt-zacht)" }}>{o.tekst}</p>}
            </div>
          </button>
        );
      })}
    </div>
  );
}
