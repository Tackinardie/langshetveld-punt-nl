/**
 * C07 Wedstrijd · Opstelling: het veld van bovenaf met de basisspelers, de wissels eronder en de speeltijd van
 * het seizoen ernaast (TAB-WVB-03, 05, LF-04). Slepen en tikken doen hetzelfde; tikken werkt ook met het toetsenbord.
 */
import { plekken, type Plek } from "@langshetveld/shared";
import { IconAlertTriangle, IconEye } from "@tabler/icons-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router";
import { PORTRET, useMediaQuery } from "../../beheer/useSchermbreedte";
import { ICOON } from "../../componenten/formulier";
import { useSpeeltijd } from "./gegevens";
import { formatiekeuzes, formatieVan, kiesFormatie, korteNamen, plaats, tik, type Tik } from "./plaatsen";
import { opRugnummer, REDEN } from "./regels";
import { useWedstrijdscherm } from "./Wedstrijd";

/** Zo ver moet een vinger bewegen voordat het slepen is in plaats van tikken. */
const SLEEPDREMPEL = 8;

type Sleep = { spelerId: string; x: number; y: number; doel: number | "wissels" | null };

export function Opstelling() {
  const portret = useMediaQuery(PORTRET);
  const { wedstrijd, opgeslagen, concept, wijzig, magWijzigen } = useWedstrijdscherm();
  const spelvorm = opgeslagen.spelvorm;
  const speeltijd = useSpeeltijd().data;
  const [keuze, setKeuze] = useState<Tik | null>(null);
  const [sleep, setSleep] = useState<Sleep | null>(null);
  const [gemeld, setGemeld] = useState("");
  const begin = useRef<{ spelerId: string; x: number; y: number; bezig: boolean } | null>(null);
  const netGesleept = useRef(false);
  const veld = useRef<HTMLDivElement>(null);
  const wissels = useRef<HTMLElement>(null);

  const formatie = formatieVan(concept, spelvorm);
  const plaatsen = plekken(formatie);
  const bekend = new Map([...opgeslagen.kandidaten, ...opgeslagen.spelers].map((x) => [x.spelerId, x]));
  const reden = new Map(opgeslagen.kandidaten.map((x) => [x.spelerId, x.onbeschikbaar]));
  const spelers = concept.spelers.map((x) => ({ ...x, naam: bekend.get(x.spelerId)?.naam ?? "" })).sort(opRugnummer);
  const kort = korteNamen(spelers);
  const bank = spelers.filter((x) => x.vak === null);
  const seizoen = new Map(speeltijd?.spelers.map((x) => [x.spelerId, x]));
  const positie = (p: Plek) => (portret ? { left: `${p.breedte}%`, top: `${98 - p.diepte}%` } : { left: `${p.diepte}%`, top: `${p.breedte}%` });

  useEffect(() => {
    if (!keuze) return;
    const stop = (e: KeyboardEvent) => e.key === "Escape" && setKeuze(null);
    window.addEventListener("keydown", stop);
    return () => window.removeEventListener("keydown", stop);
  }, [keuze]);

  const meld = (spelerId: string, vak: number | null) => {
    const plek = plaatsen.find((p) => p.vak === vak);
    setGemeld(`${kort.get(spelerId)} staat nu ${plek ? `op ${plek.naam.toLowerCase()}` : "bij de wissels"}`);
  };
  const zet = (spelerId: string, vak: number | null) => {
    wijzig((c) => plaats(c, spelerId, vak, spelvorm));
    setKeuze(null);
    meld(spelerId, vak);
  };
  const getikt = (dan: Tik) => {
    if (netGesleept.current) return;
    const na = tik(concept, keuze, dan, spelvorm);
    setKeuze(na.keuze);
    if (na.concept === concept) return;
    wijzig(() => na.concept);
    const spelerId = (keuze?.spelerId ?? dan.spelerId)!;
    meld(spelerId, na.concept.spelers.find((x) => x.spelerId === spelerId)!.vak);
  };

  /** Loslaten op het veld kiest altijd de dichtstbijzijnde plek, zodat precies mikken niet nodig is. */
  const doelBij = (x: number, y: number): Sleep["doel"] => {
    const binnen = (r: DOMRect, ruimte = 0) => x >= r.left - ruimte && x <= r.right + ruimte && y >= r.top - ruimte && y <= r.bottom + ruimte;
    const v = veld.current!.getBoundingClientRect();
    if (binnen(v)) {
      const afstand = (p: Plek) => {
        const { left, top } = positie(p);
        return Math.hypot(v.left + (v.width * parseFloat(left)) / 100 - x, v.top + (v.height * parseFloat(top)) / 100 - y);
      };
      return plaatsen.reduce((a, b) => (afstand(b) < afstand(a) ? b : a)).vak;
    }
    return binnen(wissels.current!.getBoundingClientRect(), 24) ? "wissels" : null;
  };
  const klaar = () => {
    begin.current = null;
    setSleep(null);
  };
  const sleepbaar = (spelerId: string) =>
    magWijzigen
      ? {
          onPointerDown: (e: PointerEvent<HTMLElement>) => {
            if (e.button !== 0 || !e.isPrimary) return;
            begin.current = { spelerId, x: e.clientX, y: e.clientY, bezig: false };
            e.currentTarget.setPointerCapture(e.pointerId);
          },
          onPointerMove: (e: PointerEvent<HTMLElement>) => {
            const b = begin.current;
            if (!b || !e.isPrimary) return;
            if (!b.bezig && Math.hypot(e.clientX - b.x, e.clientY - b.y) < SLEEPDREMPEL) return;
            b.bezig = true;
            setSleep({ spelerId, x: e.clientX, y: e.clientY, doel: doelBij(e.clientX, e.clientY) });
          },
          onPointerUp: (e: PointerEvent<HTMLElement>) => {
            if (!begin.current?.bezig) return klaar();
            const doel = doelBij(e.clientX, e.clientY);
            klaar();
            // Na het slepen volgt nog een klik op dezelfde knop; die telt niet als tik.
            netGesleept.current = true;
            setTimeout(() => (netGesleept.current = false), 0);
            setKeuze(null);
            if (doel !== null) zet(spelerId, doel === "wissels" ? null : doel);
          },
          onPointerCancel: klaar,
        }
      : {};

  const gesleept = sleep && spelers.find((x) => x.spelerId === sleep.spelerId);
  const klas = (naam: string, delen: Record<string, boolean>) =>
    [naam, ...Object.entries(delen).flatMap(([k, aan]) => (aan ? [`lhv-fiche--${k}`] : []))].join(" ");

  return (
    <>
      {!magWijzigen && (
        <div className="lhv-cmelding">
          <IconEye {...ICOON} />
          {wedstrijd.status === "afgelast" ? "Deze wedstrijd is afgelast." : "Je kunt de opstelling bekijken. Alleen de coach kan haar wijzigen."}
        </div>
      )}
      <p className="lhv-visueel-verborgen" aria-live="polite">
        {gemeld}
      </p>
      <div className="lhv-opstelling">
        <div>
          <div className="lhv-c-veld" ref={veld} role="group" aria-label="Veld">
            <Lijnen portret={portret} />
            {plaatsen.map((p) => {
              const s = spelers.find((x) => x.vak === p.vak);
              const gekozen = keuze?.vak === p.vak;
              const status = s && reden.get(s.spelerId);
              return (
                <button
                  key={s?.spelerId ?? `vak-${p.vak}`}
                  type="button"
                  className={klas("lhv-fiche", { leeg: !s, let: !!status, gekozen, doel: sleep?.doel === p.vak, weg: !!s && s.spelerId === sleep?.spelerId })}
                  style={positie(p)}
                  aria-label={s ? `${s.naam}, ${p.naam.toLowerCase()}${status ? `, ${REDEN[status].toLowerCase()}` : ""}` : `${p.naam}, leeg`}
                  aria-pressed={magWijzigen ? gekozen : undefined}
                  disabled={!magWijzigen}
                  onClick={() => getikt({ spelerId: s?.spelerId ?? null, vak: p.vak })}
                  {...(s && sleepbaar(s.spelerId))}
                >
                  <i>{s ? (s.rugnummer ?? "–") : ""}</i>
                  <span title={status ? REDEN[status] : undefined}>
                    {status && <IconAlertTriangle {...ICOON} size={14} className="lhv-ico" style={{ width: 14, height: 14 }} />}
                    {s ? kort.get(s.spelerId) : p.naam}
                  </span>
                </button>
              );
            })}
          </div>
          <section ref={wissels} aria-label="Wissels">
            <div className="lhv-bank__kop">
              <h2 className="lhv-kop" style={{ fontSize: 24 }}>
                Wissels
              </h2>
              {keuze?.spelerId && keuze.vak !== null ? (
                <button type="button" className="lhv-knop lhv-knop--tekst" onClick={() => zet(keuze.spelerId!, null)}>
                  {kort.get(keuze.spelerId)} naar de wissels
                </button>
              ) : (
                <span className="lhv-zacht">{bank.length === 1 ? "1 speler" : `${bank.length} spelers`}</span>
              )}
            </div>
            <div className={`lhv-bank${sleep?.doel === "wissels" ? " lhv-bank--doel" : ""}`}>
              {bank.map((s) => {
                const gekozen = keuze?.spelerId === s.spelerId;
                const status = reden.get(s.spelerId);
                const t = seizoen.get(s.spelerId);
                return (
                  <button
                    key={s.spelerId}
                    type="button"
                    className={sleep?.spelerId === s.spelerId ? "lhv-fiche--weg" : undefined}
                    aria-label={`${s.naam}, wissel${status ? `, ${REDEN[status].toLowerCase()}` : ""}`}
                    aria-pressed={magWijzigen ? gekozen : undefined}
                    disabled={!magWijzigen}
                    onClick={() => getikt({ spelerId: s.spelerId, vak: null })}
                    {...sleepbaar(s.spelerId)}
                  >
                    <b>{s.rugnummer ?? "–"}</b>
                    <span>
                      {kort.get(s.spelerId)}
                      {status ? <small className="lhv-bank__let">{REDEN[status]}</small> : t && <small>{Math.round(t.seconden / 60)} min</small>}
                    </span>
                  </button>
                );
              })}
              {!spelers.length && (
                <p className="lhv-zacht">
                  Er zijn nog geen spelers gekozen.{" "}
                  {magWijzigen && (
                    <Link to={`/coach/wedstrijden/${wedstrijd.id}/selectie`} replace className="lhv-knop lhv-knop--tekst">
                      Selectie kiezen
                    </Link>
                  )}
                </p>
              )}
              {spelers.length > 0 && !bank.length && <p className="lhv-zacht">Alle gekozen spelers staan op het veld.</p>}
            </div>
          </section>
        </div>
        <aside className="lhv-opstelling__zij">
          <h2 className="lhv-kop" style={{ fontSize: 24 }}>
            Formatie{!magWijzigen && ` ${formatie}`}
          </h2>
          {magWijzigen && (
            <div className="lhv-formaties" role="group" aria-label="Formatie">
              {formatiekeuzes(formatie, spelvorm).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={f === formatie}
                  onClick={() => {
                    setKeuze(null);
                    wijzig((c) => kiesFormatie(c, f, spelvorm));
                  }}
                >
                  {f}
                </button>
              ))}
            </div>
          )}
          {speeltijd && spelers.length > 0 && (
            <div className="lhv-opstelling__speeltijd">
              <h2 className="lhv-kop" style={{ fontSize: 24 }}>
                Speeltijd dit seizoen
              </h2>
              <table className="lhv-speeltijd">
                <thead>
                  <tr>
                    <th>Speler</th>
                    <th>Minuten</th>
                    <th>Basis</th>
                  </tr>
                </thead>
                <tbody>
                  {spelers.map((s) => {
                    const t = seizoen.get(s.spelerId);
                    return (
                      <tr key={s.spelerId}>
                        <td>
                          <b>{s.rugnummer ?? "–"}</b>
                          {kort.get(s.spelerId)}
                        </td>
                        <td>{Math.round((t?.seconden ?? 0) / 60)}</td>
                        <td>{t?.basisplaatsen ?? 0}×</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </aside>
      </div>
      {sleep && gesleept && (
        <div className="lhv-fiche lhv-fiche--gekozen lhv-fiche--sleep" style={{ left: sleep.x, top: sleep.y }} aria-hidden="true">
          <i>{gesleept.rugnummer ?? "–"}</i>
          <span>{kort.get(gesleept.spelerId)}</span>
        </div>
      )}
    </>
  );
}

export function Lijnen({ portret }: { portret: boolean }) {
  const lijn = { fill: "none", stroke: "currentColor", strokeWidth: 2 };
  return portret ? (
    <svg viewBox="0 0 772 660" preserveAspectRatio="none" aria-hidden="true">
      <rect x="16" y="16" width="740" height="628" {...lijn} />
      <path d="M16 330H756" {...lijn} />
      <circle cx="386" cy="330" r="64" {...lijn} />
      <rect x="256" y="16" width="260" height="92" {...lijn} />
      <rect x="256" y="552" width="260" height="92" {...lijn} />
    </svg>
  ) : (
    <svg viewBox="0 0 812 440" preserveAspectRatio="none" aria-hidden="true">
      <rect x="16" y="16" width="780" height="408" {...lijn} />
      <path d="M406 16V424" {...lijn} />
      <circle cx="406" cy="220" r="56" {...lijn} />
      <rect x="16" y="110" width="100" height="220" {...lijn} />
      <rect x="696" y="110" width="100" height="220" {...lijn} />
    </svg>
  );
}
