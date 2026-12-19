/**
 * Clubrol met bereik (S19 Clubrol wijzigen, S20 sectie 03): Geen, Technisch coördinator of Clubbeheerder;
 * bij technisch coördinator de hele club of één of meer lichtingen, met wat die lichtingen omvatten.
 */
import type { Clubrol } from "@langshetveld/shared";
import { IconCheck } from "@tabler/icons-react";
import { Segment } from "../../componenten/blok";
import { omschrijvingVan, useLichtingen } from "../club/Lichtingen";

export type Clubrolkeuze = { clubrol: Clubrol; heleClub: boolean; lichtingIds: string[] };

export const CLUBROL_SEGMENT = [
  { waarde: "geen" as const, label: "Geen" },
  { waarde: "technisch_coordinator" as const, label: "Technisch coördinator" },
  { waarde: "clubbeheerder" as const, label: "Clubbeheerder" },
];

/** Of de keuze compleet is: bij technisch coördinator de hele club of minstens één lichting. */
export function bereikFout(k: Clubrolkeuze): string | null {
  if (k.clubrol !== "technisch_coordinator") return null;
  return k.heleClub || k.lichtingIds.length > 0 ? null : "Kies de hele club of één of meer lichtingen";
}

export function naarClubrolInvoer(k: Clubrolkeuze) {
  return k.clubrol === "technisch_coordinator"
    ? { clubrol: k.clubrol, bereik: { heleClub: k.heleClub, lichtingIds: k.heleClub ? [] : k.lichtingIds } }
    : { clubrol: k.clubrol };
}

export function Clubrolkiezer({
  waarde,
  bijWijzigen,
  fout,
  uit,
}: {
  waarde: Clubrolkeuze;
  bijWijzigen: (k: Clubrolkeuze) => void;
  fout?: string | null | undefined;
  uit?: boolean;
}) {
  const q = useLichtingen();
  const lichtingen = (q.data?.items ?? []).filter((l) => l.status === "actief");
  const gekozen = lichtingen.filter((l) => waarde.lichtingIds.includes(l.id));
  const zet = (w: Partial<Clubrolkeuze>) => bijWijzigen({ ...waarde, ...w });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-4)" }}>
      <Segment label="Clubrol" opties={CLUBROL_SEGMENT} waarde={waarde.clubrol} uit={uit} bijWijzigen={(clubrol) => zet({ clubrol })} />
      {waarde.clubrol === "technisch_coordinator" && (
        <div className={`lhv-veld${fout ? " lhv-veld--fout" : ""}`} style={{ maxWidth: "none" }}>
          <span className="lhv-veld__label">
            Bereik <b aria-hidden="true">*</b>
          </span>
          <div className="lhv-keuzes" role="radiogroup" aria-label="Bereik">
            {[
              { hele: true, label: "Hele club" },
              { hele: false, label: "Lichtingen" },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                role="radio"
                aria-checked={waarde.heleClub === o.hele}
                disabled={uit}
                className={`lhv-keuze${waarde.heleClub === o.hele ? " lhv-keuze--aan" : ""}`}
                style={{ font: "inherit", color: "inherit", cursor: "pointer" }}
                onClick={() => zet({ heleClub: o.hele })}
              >
                <span className="lhv-radio" aria-hidden="true" />
                {o.label}
              </button>
            ))}
          </div>
          {!waarde.heleClub && (
            <>
              {lichtingen.length === 0 ? (
                <span className="lhv-veld__hulp">Er zijn nog geen lichtingen. Maak ze aan bij Club › Lichtingen, of kies de hele club.</span>
              ) : (
                <div className="lhv-tags" role="group" aria-label="Lichtingen">
                  {lichtingen.map((l) => {
                    const aan = waarde.lichtingIds.includes(l.id);
                    return (
                      <button
                        key={l.id}
                        type="button"
                        aria-pressed={aan}
                        disabled={uit}
                        className={`lhv-tag${aan ? " lhv-tag--aan" : ""}`}
                        onClick={() => zet({ lichtingIds: aan ? waarde.lichtingIds.filter((x) => x !== l.id) : [...waarde.lichtingIds, l.id] })}
                      >
                        {aan && <IconCheck size={14} stroke={2.5} aria-hidden="true" />}
                        {l.naam}
                      </button>
                    );
                  })}
                </div>
              )}
              {gekozen.length > 0 && (
                <span className="lhv-veld__hulp">
                  {gekozen.map((l) => `${l.naam}: ${omschrijvingVan(l)} · ${l.teams === 1 ? "1 team" : `${l.teams} teams`}`).join(". ")}. Een lichting kan meer
                  technisch coördinatoren hebben.
                </span>
              )}
            </>
          )}
          {fout && <span className="lhv-veld__fout">{fout}</span>}
        </div>
      )}
    </div>
  );
}

/** "Ziet alle teams, spelers en staf in JO en MO 7 t/m 12 (9 teams)." */
export function useBereikUitleg(c: { clubrol: Clubrol; heleClub: boolean; lichtingen: { id: string }[] }): string | null {
  const q = useLichtingen();
  if (c.clubrol === "clubbeheerder") return "Beheert de hele club: clubgegevens, seizoenen, teams, spelers, staf en privacy.";
  if (c.clubrol !== "technisch_coordinator") return null;
  if (c.heleClub) return "Ziet alle teams, spelers en staf van de club.";
  const l = (q.data?.items ?? []).filter((x) => c.lichtingen.some((y) => y.id === x.id));
  if (l.length === 0) return null;
  const teams = l.reduce((n, x) => n + x.teams, 0);
  return `Ziet alle teams, spelers en staf in ${l.map((x) => omschrijvingVan(x)).join("; ")} (${teams === 1 ? "1 team" : `${teams} teams`}).`;
}
