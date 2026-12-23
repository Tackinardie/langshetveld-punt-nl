/**
 * Formulierveld, wachtwoordveld met sterktemeter, vinkje, codevakken en meldingen (design system:
 * Formulierveld, Melding). Label boven het veld, verplicht met *, de fout onder het veld (2.1, 2.4).
 */
import { WACHTWOORD_MIN_LENGTE, WACHTWOORD_STERKTE_LABEL, wachtwoordSterkte } from "@langshetveld/shared";
import { IconAlertCircle, IconCheck, IconCircleCheck, IconEye, IconEyeOff } from "@tabler/icons-react";
import { useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from "react";

export const ICOON = { size: 20, stroke: 1.5, className: "lhv-ico", "aria-hidden": true } as const;

type VeldProps = {
  label: string;
  verplicht?: boolean;
  hulp?: ReactNode;
  fout?: string | undefined;
  children: (id: string, beschrijving: string | undefined) => ReactNode;
};

export function Veld({ label, verplicht, hulp, fout, children }: VeldProps) {
  const id = useId();
  const beschrijving = fout ? `${id}-fout` : hulp ? `${id}-hulp` : undefined;
  return (
    <div className={`lhv-veld${fout ? " lhv-veld--fout" : ""}`} style={{ maxWidth: "none" }}>
      <label className="lhv-veld__label" htmlFor={id}>
        {label} {verplicht && <b aria-hidden="true">*</b>}
      </label>
      {children(id, beschrijving)}
      {fout ? (
        <span className="lhv-veld__fout" id={`${id}-fout`}>
          <IconAlertCircle {...ICOON} size={16} />
          {fout}
        </span>
      ) : hulp ? (
        <span className="lhv-veld__hulp" id={`${id}-hulp`}>
          {hulp}
        </span>
      ) : null}
    </div>
  );
}

type InvoerProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  label: string;
  waarde: string;
  bijWijzigen: (w: string) => void;
  verplicht?: boolean;
  hulp?: ReactNode;
  fout?: string | undefined;
};

export function TekstVeld({ label, waarde, bijWijzigen, verplicht, hulp, fout, disabled, ...rest }: InvoerProps) {
  return (
    <Veld label={label} verplicht={verplicht} hulp={hulp} fout={fout}>
      {(id, beschrijving) => (
        <span className="lhv-veld__invoer" aria-disabled={disabled || undefined}>
          <input
            id={id}
            value={waarde}
            onChange={(e: ChangeEvent<HTMLInputElement>) => bijWijzigen(e.target.value)}
            aria-invalid={fout ? true : undefined}
            aria-describedby={beschrijving}
            aria-required={verplicht || undefined}
            disabled={disabled}
            {...rest}
          />
        </span>
      )}
    </Veld>
  );
}

export function WachtwoordVeld({
  label,
  waarde,
  bijWijzigen,
  verplicht,
  hulp,
  fout,
  sterkte,
  email,
  ...rest
}: InvoerProps & { sterkte?: boolean; email?: string | null }) {
  const [zichtbaar, setZichtbaar] = useState(false);
  const s = wachtwoordSterkte(waarde, email);
  return (
    <>
      <Veld label={label} verplicht={verplicht} hulp={sterkte ? undefined : hulp} fout={fout}>
        {(id, beschrijving) => (
          <span className="lhv-veld__invoer">
            <input
              id={id}
              type={zichtbaar ? "text" : "password"}
              value={waarde}
              onChange={(e) => bijWijzigen(e.target.value)}
              aria-invalid={fout ? true : undefined}
              aria-describedby={beschrijving}
              aria-required={verplicht || undefined}
              {...rest}
            />
            <button
              type="button"
              className="lhv-veld__oog"
              onClick={() => setZichtbaar(!zichtbaar)}
              aria-label={zichtbaar ? "Wachtwoord verbergen" : "Wachtwoord tonen"}
              title={zichtbaar ? "Wachtwoord verbergen" : "Wachtwoord tonen"}
            >
              {zichtbaar ? <IconEyeOff {...ICOON} /> : <IconEye {...ICOON} />}
            </button>
          </span>
        )}
      </Veld>
      {sterkte && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: -8 }} aria-live="polite">
          <div className="lhv-sterkte" aria-hidden="true">
            {[1, 2, 3, 4].map((i) => (
              <i key={i} className={waarde && s >= i ? "aan" : undefined} />
            ))}
          </div>
          <span className="lhv-veld__hulp" style={{ margin: 0 }}>
            {waarde ? `${WACHTWOORD_STERKTE_LABEL[s]} · ` : ""}minimaal {WACHTWOORD_MIN_LENGTE} tekens{hulp ? `; ${hulp}` : ""}
          </span>
        </div>
      )}
    </>
  );
}

export function Vink({ aan, bijWijzigen, children }: { aan: boolean; bijWijzigen: (aan: boolean) => void; children: ReactNode }) {
  return (
    <label className="lhv-keuzeregel">
      <input type="checkbox" checked={aan} onChange={(e) => bijWijzigen(e.target.checked)} />
      <span className={`lhv-vink${aan ? " lhv-vink--aan" : ""}`} aria-hidden="true">
        {aan && <IconCheck size={14} stroke={2.5} />}
      </span>
      <span>{children}</span>
    </label>
  );
}

/**
 * Zes vakken voor een code (S04, S34). Plakken en typen gaan vanzelf door; na het zesde cijfer
 * volgt `bijKlaar`. Met `bijWijzigen` blijft de code staan en hoort er een eigen knop bij, zoals in een venster.
 */
export function Codevakken({
  bijKlaar,
  bijWijzigen,
  uit,
  label,
}: {
  bijKlaar?: (code: string) => void;
  bijWijzigen?: (code: string) => void;
  uit?: boolean;
  label: string;
}) {
  const [cijfers, setCijfers] = useState<string[]>(Array(6).fill(""));
  const vakken = useRef<(HTMLInputElement | null)[]>([]);
  const zet = (i: number, waarde: string) => {
    const nieuw = [...cijfers];
    const invoer = waarde.replace(/\D/g, "");
    if (!invoer) {
      nieuw[i] = "";
      setCijfers(nieuw);
      bijWijzigen?.(nieuw.join(""));
      return;
    }
    invoer
      .slice(0, 6 - i)
      .split("")
      .forEach((c, j) => (nieuw[i + j] = c));
    setCijfers(nieuw);
    const volgende = Math.min(5, i + invoer.length);
    vakken.current[volgende]?.focus();
    bijWijzigen?.(nieuw.join(""));
    if (bijKlaar && nieuw.every((c) => c)) {
      bijKlaar(nieuw.join(""));
      setCijfers(Array(6).fill(""));
      vakken.current[0]?.focus();
    }
  };
  return (
    <div className="lhv-codevakken" role="group" aria-label={label}>
      {cijfers.map((c, i) => (
        <input
          key={i}
          ref={(el) => {
            vakken.current[i] = el;
          }}
          className="lhv-codevak"
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Cijfer ${i + 1}`}
          value={c}
          disabled={uit}
          autoFocus={i === 0 && !bijWijzigen}
          onChange={(e) => zet(i, e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !c && i > 0) vakken.current[i - 1]?.focus();
          }}
        />
      ))}
    </div>
  );
}

export function MeldingFout({ titel, children }: { titel: ReactNode; children?: ReactNode }) {
  return (
    <div className="lhv-melding-fout" role="alert">
      <IconAlertCircle {...ICOON} />
      <div>
        <strong>{titel}</strong>
        {children && (
          <>
            <br />
            {children}
          </>
        )}
      </div>
    </div>
  );
}

export function MeldingOk({ titel, children }: { titel: ReactNode; children?: ReactNode }) {
  return (
    <div className="lhv-melding-ok" role="status">
      <IconCircleCheck {...ICOON} style={{ color: "var(--succes-tekst)" }} />
      <div>
        <strong>{titel}</strong>
        {children && (
          <>
            <br />
            {children}
          </>
        )}
      </div>
    </div>
  );
}

/** Keuzelijst in de opmaak van een formulierveld. */
export function KeuzeVeld<T extends string | number>({
  label,
  waarde,
  opties,
  bijWijzigen,
  hulp,
  fout,
  disabled,
}: {
  label: string;
  waarde: T;
  opties: readonly { waarde: T; label: string }[];
  bijWijzigen: (w: T) => void;
  hulp?: ReactNode;
  fout?: string | undefined;
  disabled?: boolean;
}) {
  return (
    <Veld label={label} hulp={hulp} fout={fout}>
      {(id, beschrijving) => (
        <span className="lhv-veld__invoer" aria-disabled={disabled || undefined}>
          <select
            id={id}
            value={String(waarde)}
            disabled={disabled}
            aria-describedby={beschrijving}
            onChange={(e) => {
              const o = opties.find((x) => String(x.waarde) === e.target.value);
              if (o) bijWijzigen(o.waarde);
            }}
          >
            {opties.map((o) => (
              <option key={String(o.waarde)} value={String(o.waarde)}>
                {o.label}
              </option>
            ))}
          </select>
        </span>
      )}
    </Veld>
  );
}
