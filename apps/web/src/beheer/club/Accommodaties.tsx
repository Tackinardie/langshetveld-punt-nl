/**
 * S08 Accommodaties en velden: de keuze van de accommodatie, de plattegrond met velden (verslepen en
 * draaien met vinger of muis), de lijst met velden en de bezetting per week uit de vaste trainingen.
 */
import {
  BEELDTYPEN,
  MAX_BESTAND,
  ONDERGROND,
  OPDELING,
  VELDAFMETING,
  type accommodatie,
  type bezetting,
  type veld,
} from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  IconBuildingStadium,
  IconChevronDown,
  IconDots,
  IconPencil,
  IconPhoto,
  IconPlus,
  IconRotateClockwise,
  IconTrash,
  IconArchive,
} from "@tabler/icons-react";
import { useMemo, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link } from "react-router";
import type { z } from "zod";
import { api, ApiFout, foutmelding } from "../../api/client";
import { Hint, LaadFout, LegeStaat, Schakelaar, Segment } from "../../componenten/blok";
import { ICOON, KeuzeVeld, TekstVeld } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { Paneel } from "../../componenten/paneel";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { binnenVlak, maat, plekkenVoor, rond, SCHAAL, VLAK, type Plek } from "./plattegrond";
import { ONDERGROND_LABEL, OPDELING_LABEL, opdelingTekst, VELDAFMETING_KORT, VELDMATEN } from "./teksten";

type Accommodatie = z.infer<typeof accommodatie>;
type Veld = z.infer<typeof veld>;
type Bezetting = z.infer<typeof bezetting>;

const GRAS = { natuurgras: "#6FA35A", kunstgras: "#2F7D5B" } as const;

function adresVan(a: Accommodatie): string {
  const straat = [a.straat, a.huisnummer].filter(Boolean).join(" ");
  return [straat, [a.postcode, a.plaats].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

function useAccommodaties() {
  const { pad, clubId } = useClubpad();
  return useQuery({ queryKey: ["accommodaties", clubId], queryFn: () => api<{ items: Accommodatie[] }>(pad("/accommodaties")) });
}

function useBezetting(id: string | undefined) {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  return useQuery({
    queryKey: ["bezetting", clubId, id, seizoenId],
    queryFn: () => api<Bezetting>(metSeizoen(`/accommodaties/${id}/bezetting`)),
    enabled: !!id,
  });
}

export function AccommodatiesTab() {
  const q = useAccommodaties();
  const { mag } = useBeheer();
  const [gekozenId, setGekozenId] = useState<string | null>(null);
  const [weergave, setWeergave] = useState<"plattegrond" | "bezetting">("plattegrond");
  const [paneel, setPaneel] = useState<Accommodatie | "nieuw" | null>(null);
  const [archiveren, setArchiveren] = useState<Accommodatie | null>(null);
  const kan = mag("accommodatie.beheren") === "ja";
  const actief = q.data?.items.filter((a) => a.status === "actief") ?? [];
  const huidig = actief.find((a) => a.id === gekozenId) ?? actief[0];
  const bezetting = useBezetting(huidig?.id);

  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;
  const paneelEl = paneel && (
    <AccommodatiePaneel accommodatie={paneel === "nieuw" ? null : paneel} bijSluiten={() => setPaneel(null)} bijGemaakt={(a) => setGekozenId(a.id)} />
  );
  if (!huidig) {
    return (
      <>
        <LegeStaat
          icoon={<IconBuildingStadium {...ICOON} className="lhv-ico lhv-ico--32" />}
          titel="Nog geen accommodatie"
          acties={
            kan && (
              <button type="button" className="lhv-knop lhv-knop--primair" onClick={() => setPaneel("nieuw")}>
                <IconPlus {...ICOON} />
                Accommodatie toevoegen
              </button>
            )
          }
        >
          Voeg je sportpark toe en teken de velden op de plattegrond, met de opdeling in helften of kwarten. Daarna kies je bij elk team het veld voor de
          vaste trainingen en zie je de bezetting per week.
        </LegeStaat>
        <Hint>Zonder velden kun je vaste trainingen wel aanmaken, maar zonder veld. Ze verschijnen dan niet in Bezetting.</Hint>
        {paneelEl}
      </>
    );
  }

  return (
    <>
      <div style={{ display: "flex", alignItems: "flex-end", gap: "var(--ruimte-4)", flexWrap: "wrap" }}>
        {actief.length > 1 ? (
          <div style={{ width: 330 }}>
            <KeuzeVeld
              label="Accommodatie"
              waarde={huidig.id}
              opties={actief.map((a) => ({ waarde: a.id, label: a.naam }))}
              bijWijzigen={setGekozenId}
              hulp={adresVan(huidig) || undefined}
            />
          </div>
        ) : (
          <div className="lhv-veld" style={{ maxWidth: 330 }}>
            <span className="lhv-veld__label">Accommodatie</span>
            <strong style={{ fontSize: 20 }}>{huidig.naam}</strong>
            {adresVan(huidig) && <span className="lhv-veld__hulp">{adresVan(huidig)}</span>}
          </div>
        )}
        {kan && (
          <div style={{ marginBottom: 22 }}>
            <Keuzemenu
              knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--klein"
              knop={
                <>
                  Accommodatie
                  <IconChevronDown {...ICOON} />
                </>
              }
            >
              {(sluit) => (
                <>
                  <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setPaneel(huidig))}>
                    <IconPencil {...ICOON} />
                    Naam en adres wijzigen
                  </button>
                  <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setPaneel("nieuw"))}>
                    <IconPlus {...ICOON} />
                    Accommodatie toevoegen
                  </button>
                  <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setArchiveren(huidig))}>
                    <IconArchive {...ICOON} />
                    Archiveren
                  </button>
                </>
              )}
            </Keuzemenu>
          </div>
        )}
        <span style={{ flex: 1 }} />
        <div style={{ marginBottom: 22 }}>
          <Segment
            label="Weergave"
            opties={[
              { waarde: "plattegrond", label: "Plattegrond" },
              { waarde: "bezetting", label: "Bezetting" },
            ]}
            waarde={weergave}
            bijWijzigen={setWeergave}
          />
        </div>
      </div>
      {weergave === "plattegrond" ? (
        <Plattegrond key={huidig.id} accommodatie={huidig} bezetting={bezetting.data} kan={kan} />
      ) : (
        <BezettingWeergave accommodatie={huidig} q={bezetting} />
      )}
      {paneelEl}
      {archiveren && <AccommodatieArchiveren accommodatie={archiveren} bijSluiten={() => setArchiveren(null)} />}
    </>
  );
}

// --- Plattegrond --------------------------------------------------------------------------------------

function Plattegrond({ accommodatie: a, bezetting, kan }: { accommodatie: Accommodatie; bezetting: Bezetting | undefined; kan: boolean }) {
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const toast = useToast();
  const meld = useMeldFout(["accommodaties", clubId]);
  const bron = useMemo(() => plekkenVoor(a.velden), [a.velden]);
  const [bewerken, setBewerken] = useState(false);
  const [concept, setConcept] = useState<Map<string, Plek> | null>(null);
  const [gekozen, setGekozen] = useState<string | null>(null);
  const [veldpaneel, setVeldpaneel] = useState<Veld | "nieuw" | null>(null);
  const [verwijder, setVerwijder] = useState<Veld | null>(null);
  const plekken = concept ?? bron;
  const gewijzigd =
    !!concept && a.velden.some((v) => JSON.stringify(concept.get(v.id)) !== JSON.stringify(bron.get(v.id)) || v.positieX === null);

  const teamsPerVeld = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const b of bezetting?.blokken ?? []) m.set(b.veldId, (m.get(b.veldId) ?? new Set()).add(b.teamId));
    return m;
  }, [bezetting]);

  const bijwerken = (nieuw: Accommodatie) => {
    qc.setQueryData<{ items: Accommodatie[] }>(["accommodaties", clubId], (oud) => (oud ? { items: oud.items.map((x) => (x.id === nieuw.id ? nieuw : x)) } : oud));
  };
  const opslaan = useMutation({
    mutationFn: () =>
      api<Accommodatie>(pad(`/accommodaties/${a.id}/plattegrond`), {
        methode: "PUT",
        body: {
          velden: a.velden.map((v) => {
            const p = plekken.get(v.id)!;
            return { id: v.id, positieX: rond(p.x), positieY: rond(p.y), draaiing: p.draaiing };
          }),
        },
      }),
    onSuccess: (nieuw) => {
      bijwerken(nieuw);
      stoppen();
      toast("Plattegrond opgeslagen");
    },
    onError: meld,
  });
  const achtergrond = useMutation({
    mutationFn: (bestand: File | null) =>
      bestand
        ? api<Accommodatie>(pad(`/accommodaties/${a.id}/plattegrond/achtergrond`), { methode: "PUT", bestand })
        : api<Accommodatie>(pad(`/accommodaties/${a.id}/plattegrond/achtergrond`), { methode: "DELETE" }),
    onSuccess: (nieuw) => {
      bijwerken(nieuw);
      toast(nieuw.plattegrondAchtergrond ? "Achtergrond opgeslagen" : "Achtergrond verwijderd");
    },
    onError: meld,
  });
  const invoer = useRef<HTMLInputElement>(null);
  const kiesAchtergrond = (f: File | undefined) => {
    if (invoer.current) invoer.current.value = "";
    if (!f) return;
    if (!(BEELDTYPEN.plattegrond as readonly string[]).includes(f.type)) return toast("Kies een PNG of JPG.", "fout");
    if (f.size > MAX_BESTAND.plattegrond) return toast("Dit bestand is groter dan 5 MB. Kies een kleiner bestand.", "fout");
    achtergrond.mutate(f);
  };

  function stoppen() {
    setBewerken(false);
    setConcept(null);
    setGekozen(null);
  }
  const zet = (id: string, p: Plek) => {
    const v = a.velden.find((x) => x.id === id)!;
    setConcept((c) => new Map(c ?? bron).set(id, binnenVlak(p, v.afmeting)));
  };
  const draai = (id: string) => {
    const p = plekken.get(id)!;
    zet(id, { ...p, draaiing: (p.draaiing + 90) % 360 });
  };

  return (
    <div className="lhv-accommodatie" style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 300px", gap: "var(--ruimte-5)" }}>
      <Onopgeslagen gewijzigd={gewijzigd} />
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-2)" }}>
        <Vlak
          accommodatie={a}
          plekken={plekken}
          bewerken={bewerken}
          gekozen={gekozen}
          bijKiezen={setGekozen}
          bijVerplaatsen={zet}
        />
        <div className="lhv-legenda" style={{ flexWrap: "wrap" }}>
          <span>
            <i style={{ background: GRAS.natuurgras }} />
            Natuurgras
          </span>
          <span>
            <i style={{ background: GRAS.kunstgras }} />
            Kunstgras
          </span>
          <span>
            <i style={{ background: "var(--kleur-3)", borderRadius: "50%", border: "1px solid #161618" }} />
            Verlichting
          </span>
          <span>- - - Opdeling</span>
          <span style={{ flex: 1 }} />
          {kan && !bewerken && a.velden.length > 0 && (
            <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => setBewerken(true)}>
              <IconPencil {...ICOON} />
              Plattegrond bewerken
            </button>
          )}
        </div>
        {bewerken && (
          <div className="lhv-opslaanbalk" style={{ marginTop: "var(--ruimte-2)", flexWrap: "wrap" }}>
            <input ref={invoer} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => kiesAchtergrond(e.target.files?.[0])} />
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" disabled={achtergrond.isPending} onClick={() => invoer.current?.click()}>
              <IconPhoto {...ICOON} />
              {a.plattegrondAchtergrond ? "Andere achtergrond" : "Achtergrond uploaden"}
            </button>
            {a.plattegrondAchtergrond && (
              <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" disabled={achtergrond.isPending} onClick={() => achtergrond.mutate(null)}>
                Achtergrond verwijderen
              </button>
            )}
            <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" disabled={!gekozen} onClick={() => gekozen && draai(gekozen)}>
              <IconRotateClockwise {...ICOON} />
              Kwartslag draaien
            </button>
            <span className="lhv-opslaanbalk__ruimte" />
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={stoppen}>
              Annuleren
            </button>
            <button type="button" className="lhv-knop lhv-knop--primair" disabled={!gewijzigd || opslaan.isPending} onClick={() => opslaan.mutate()}>
              Opslaan
            </button>
          </div>
        )}
        {bewerken && <Hint>Sleep een veld naar zijn plek. Kies een veld en draai het een kwartslag; met de pijltjestoetsen schuif je het gekozen veld.</Hint>}
      </div>
      <div className="lhv-veldlijst">
        <div className="lhv-groeplabel" style={{ paddingTop: 0 }}>
          <span>Velden · {a.velden.length}</span>
          <span>Teams met training</span>
        </div>
        {a.velden.map((v) => {
          const teams = teamsPerVeld.get(v.id)?.size ?? 0;
          const [l, b] = VELDMATEN[v.afmeting];
          return (
            <div key={v.id} className="lhv-veldrij">
              <div>
                <div className="lhv-veldrij__naam">{v.naam}</div>
                <div className="lhv-veldrij__meta">
                  {ONDERGROND_LABEL[v.ondergrond]} · {l} × {b} m{v.verlichting ? " · verlicht" : ""}
                </div>
                <div className="lhv-veldrij__meta">{opdelingTekst(v.opdeling, v.deelvelden)}</div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-2)" }}>
                <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
                  {teams} {teams === 1 ? "team" : "teams"}
                </span>
                {kan && (
                  <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon" knopLabel={`Acties voor ${v.naam}`} knop={<IconDots {...ICOON} />}>
                    {(sluit) => (
                      <>
                        <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setVeldpaneel(v))}>
                          <IconPencil {...ICOON} />
                          Bewerken
                        </button>
                        <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setVerwijder(v))}>
                          <IconTrash {...ICOON} />
                          Verwijderen
                        </button>
                      </>
                    )}
                  </Keuzemenu>
                )}
              </div>
            </div>
          );
        })}
        {kan && (
          <button type="button" className="lhv-knop lhv-knop--tekst" style={{ padding: 0, marginTop: "var(--ruimte-3)", alignSelf: "flex-start" }} onClick={() => setVeldpaneel("nieuw")}>
            <IconPlus {...ICOON} />
            Veld toevoegen
          </button>
        )}
      </div>
      {veldpaneel && <VeldPaneel accommodatie={a} veld={veldpaneel === "nieuw" ? null : veldpaneel} bijSluiten={() => setVeldpaneel(null)} />}
      {verwijder && <VeldVerwijderen accommodatie={a} veld={verwijder} bijSluiten={() => setVerwijder(null)} />}
    </div>
  );
}

/** Het vlak met de velden als SVG; in bewerkmodus te verslepen met vinger of muis. */
function Vlak({
  accommodatie: a,
  plekken,
  bewerken,
  gekozen,
  bijKiezen,
  bijVerplaatsen,
}: {
  accommodatie: Accommodatie;
  plekken: Map<string, Plek>;
  bewerken: boolean;
  gekozen: string | null;
  bijKiezen: (id: string) => void;
  bijVerplaatsen: (id: string, p: Plek) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const sleep = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const punt = (e: ReactPointerEvent) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  const omlaag = (e: ReactPointerEvent, id: string) => {
    if (!bewerken) return;
    bijKiezen(id);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const p = punt(e);
    const plek = plekken.get(id)!;
    sleep.current = { id, dx: p.x - plek.x * VLAK.breedte, dy: p.y - plek.y * VLAK.hoogte };
  };
  const beweeg = (e: ReactPointerEvent) => {
    const s = sleep.current;
    if (!s) return;
    const p = punt(e);
    const plek = plekken.get(s.id)!;
    bijVerplaatsen(s.id, { ...plek, x: (p.x - s.dx) / VLAK.breedte, y: (p.y - s.dy) / VLAK.hoogte });
  };
  const toets = (e: React.KeyboardEvent, id: string) => {
    if (!bewerken) return;
    const d = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] }[e.key];
    if (!d) return;
    e.preventDefault();
    const p = plekken.get(id)!;
    bijVerplaatsen(id, { ...p, x: p.x + d[0]!, y: p.y + d[1]! });
  };
  return (
    <div className="lhv-plattegrond">
      <svg
        ref={svg}
        viewBox={`0 0 ${VLAK.breedte} ${VLAK.hoogte}`}
        width="100%"
        style={{ display: "block" }}
        role="img"
        aria-label={`Plattegrond van ${a.naam} met ${a.velden.length} ${a.velden.length === 1 ? "veld" : "velden"}`}
        onPointerMove={beweeg}
        onPointerUp={() => (sleep.current = null)}
        onPointerCancel={() => (sleep.current = null)}
      >
        <rect x={0} y={0} width={VLAK.breedte} height={VLAK.hoogte} fill="var(--vlak-laag)" />
        {a.plattegrondAchtergrond && (
          <image href={a.plattegrondAchtergrond} x={0} y={0} width={VLAK.breedte} height={VLAK.hoogte} preserveAspectRatio="xMidYMid slice" opacity={0.85} />
        )}
        {a.velden.length === 0 && (
          <text x={VLAK.breedte / 2} y={VLAK.hoogte / 2} textAnchor="middle" fontFamily="IBM Plex Mono" fontSize={13} fill="var(--inkt-zacht)">
            NOG GEEN VELDEN · VOEG EEN VELD TOE
          </text>
        )}
        {a.velden.map((v) => (
          <Veldtekening
            key={v.id}
            veld={v}
            plek={plekken.get(v.id)!}
            bewerken={bewerken}
            gekozen={gekozen === v.id}
            bijOmlaag={(e) => omlaag(e, v.id)}
            bijToets={(e) => toets(e, v.id)}
          />
        ))}
      </svg>
    </div>
  );
}

function Veldtekening({
  veld: v,
  plek,
  bewerken,
  gekozen,
  bijOmlaag,
  bijToets,
}: {
  veld: Veld;
  plek: Plek;
  bewerken: boolean;
  gekozen: boolean;
  bijOmlaag: (e: ReactPointerEvent) => void;
  bijToets: (e: React.KeyboardEvent) => void;
}) {
  const { b, h } = maat(v.afmeting, 0);
  const cx = plek.x * VLAK.breedte;
  const cy = plek.y * VLAK.hoogte;
  const kleur = GRAS[v.ondergrond];
  const lijn = { stroke: "#fff", strokeOpacity: 0.7, strokeWidth: 1.5, fill: "none" };
  const streep = { stroke: "#fff", strokeWidth: 2, strokeDasharray: "6 5" };
  const tekst = (x: number, y: number, inhoud: string, grootte: number, omlijnd = false) => (
    <text
      x={x}
      y={y + grootte / 3}
      transform={`rotate(${-plek.draaiing} ${x} ${y})`}
      fill="#fff"
      fontFamily="Barlow Condensed"
      fontWeight={800}
      fontSize={grootte}
      textAnchor="middle"
      {...(omlijnd ? { paintOrder: "stroke", stroke: kleur, strokeWidth: 6 } : {})}
    >
      {inhoud}
    </text>
  );
  const naam = (l: string) => v.deelvelden.find((d) => d.letter === l)?.naam ?? l;
  const groot = v.afmeting === "kwart" ? 16 : 22;
  return (
    <g
      transform={`translate(${cx} ${cy}) rotate(${plek.draaiing})`}
      className={`${bewerken ? "lhv-plattegrond__veld--bewerk" : ""}${gekozen ? " lhv-plattegrond__veld--gekozen" : ""}`}
      onPointerDown={bijOmlaag}
      onKeyDown={bijToets}
      tabIndex={bewerken ? 0 : undefined}
      role={bewerken ? "button" : undefined}
      aria-label={bewerken ? `${v.naam} verplaatsen` : undefined}
      aria-pressed={bewerken ? gekozen : undefined}
    >
      <rect x={-b / 2} y={-h / 2} width={b} height={h} rx={3} fill={kleur} />
      <rect x={-b / 2 + 6} y={-h / 2 + 6} width={b - 12} height={h - 12} {...lijn} />
      {v.opdeling === "niet" ? (
        <>
          <line x1={0} y1={-h / 2 + 6} x2={0} y2={h / 2 - 6} {...lijn} />
          <circle cx={0} cy={0} r={9.15 * SCHAAL * (v.afmeting === "heel" ? 1 : 0.6)} {...lijn} />
          {tekst(0, 0, v.naam, groot, true)}
        </>
      ) : (
        <>
          <line x1={0} y1={-h / 2 + 6} x2={0} y2={h / 2 - 6} {...streep} />
          {v.opdeling === "kwarten" && <line x1={-b / 2 + 6} y1={0} x2={b / 2 - 6} y2={0} {...streep} />}
          {v.opdeling === "helften" ? (
            <>
              {tekst(-b / 4, 0, naam("A"), 20)}
              {tekst(b / 4, 0, naam("B"), 20)}
            </>
          ) : (
            <>
              {tekst(-b / 4, -h / 4, naam("A"), 18)}
              {tekst(b / 4, -h / 4, naam("B"), 18)}
              {tekst(-b / 4, h / 4, naam("C"), 18)}
              {tekst(b / 4, h / 4, naam("D"), 18)}
            </>
          )}
        </>
      )}
      {v.verlichting && <circle cx={b / 2 - 14} cy={-h / 2 + 14} r={6} fill="var(--kleur-3)" stroke="#161618" strokeWidth={1} />}
      <title>
        {v.naam} · {ONDERGROND_LABEL[v.ondergrond]} · {VELDAFMETING_KORT[v.afmeting]}
        {v.verlichting ? " · verlicht" : ""}
      </title>
    </g>
  );
}

// --- Velden en accommodatie bewerken ------------------------------------------------------------------

function useVerversAccommodaties() {
  const qc = useQueryClient();
  const { clubId } = useClubpad();
  return () => {
    void qc.invalidateQueries({ queryKey: ["accommodaties", clubId] });
    void qc.invalidateQueries({ queryKey: ["bezetting", clubId] });
  };
}

function VeldPaneel({ accommodatie: a, veld: v, bijSluiten }: { accommodatie: Accommodatie; veld: Veld | null; bijSluiten: () => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const ververs = useVerversAccommodaties();
  const meld = useMeldFout(["accommodaties", clubId]);
  const [w, setW] = useState({
    naam: v?.naam ?? "",
    ondergrond: v?.ondergrond ?? ("kunstgras" as Veld["ondergrond"]),
    afmeting: v?.afmeting ?? ("heel" as Veld["afmeting"]),
    verlichting: v?.verlichting ?? false,
    opdeling: v?.opdeling ?? ("niet" as Veld["opdeling"]),
  });
  const [fout, setFout] = useState<ApiFout | null>(null);
  const zet = <K extends keyof typeof w>(k: K, waarde: (typeof w)[K]) => setW((x) => ({ ...x, [k]: waarde }));
  const opslaan = useMutation({
    mutationFn: () => {
      if (!v) return api<Veld>(pad(`/accommodaties/${a.id}/velden`), { body: { ...w, naam: w.naam.trim() } });
      const wijzigingen = Object.fromEntries(Object.entries({ ...w, naam: w.naam.trim() }).filter(([k, x]) => x !== v[k as keyof Veld]));
      return api<Veld>(pad(`/accommodaties/${a.id}/velden/${v.id}`), { methode: "PATCH", body: { versie: v.versie, ...wijzigingen } });
    },
    onSuccess: (nieuw) => {
      ververs();
      toast(v ? `${nieuw.naam} opgeslagen` : `${nieuw.naam} toegevoegd; het staat linksboven op de plattegrond`);
      bijSluiten();
    },
    onError: (e) => setFout(meld(e)),
  });
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    if (w.naam.trim() === "") return setFout(new ApiFout(422, "ongeldig", "", [{ veld: "naam", code: "verplicht", melding: "Vul een naam in" }]));
    opslaan.mutate();
  };
  return (
    <Paneel
      kicker={`Club · Accommodaties · ${a.naam}`}
      titel={v ? "Veld bewerken" : "Veld toevoegen"}
      bijSluiten={bijSluiten}
      bijVersturen={versturen}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={opslaan.isPending}>
            {v ? "Opslaan" : "Toevoegen"}
          </button>
        </>
      }
    >
      <TekstVeld label="Naam" verplicht waarde={w.naam} bijWijzigen={(x) => zet("naam", x)} maxLength={30} fout={fout?.veld("naam")} hulp="Bijvoorbeeld Veld 2 of Pupillenveld" />
      <div className="lhv-veld" style={{ maxWidth: "none" }}>
        <span className="lhv-veld__label">Ondergrond</span>
        <Segment label="Ondergrond" opties={ONDERGROND.map((o) => ({ waarde: o, label: ONDERGROND_LABEL[o] }))} waarde={w.ondergrond} bijWijzigen={(x) => zet("ondergrond", x)} />
      </div>
      <div className="lhv-veld" style={{ maxWidth: "none" }}>
        <span className="lhv-veld__label">Afmeting</span>
        <Segment
          label="Afmeting"
          opties={VELDAFMETING.map((o) => ({ waarde: o, label: VELDAFMETING_KORT[o] }))}
          waarde={w.afmeting}
          bijWijzigen={(x) => zet("afmeting", x)}
        />
        <span className="lhv-veld__hulp">
          {VELDMATEN[w.afmeting][0]} × {VELDMATEN[w.afmeting][1]} m
        </span>
      </div>
      <div className="lhv-veld" style={{ maxWidth: "none" }}>
        <span className="lhv-veld__label">Verlichting</span>
        <Schakelaar label="Verlichting" aan={w.verlichting} bijWijzigen={(x) => zet("verlichting", x)} />
      </div>
      <div className="lhv-veld" style={{ maxWidth: "none" }}>
        <span className="lhv-veld__label">Opdeling</span>
        <Segment
          label="Opdeling"
          opties={OPDELING.map((o) => ({ waarde: o, label: o === "niet" ? "Niet" : OPDELING_LABEL[o] }))}
          waarde={w.opdeling}
          bijWijzigen={(x) => zet("opdeling", x)}
        />
        <span className="lhv-veld__hulp">Deelvelden krijgen vanzelf een letter, bijvoorbeeld 2A en 2B.</span>
        {fout?.veld("opdeling") && <span className="lhv-veld__fout">{fout.veld("opdeling")}</span>}
      </div>
    </Paneel>
  );
}

function VeldVerwijderen({ accommodatie: a, veld: v, bijSluiten }: { accommodatie: Accommodatie; veld: Veld; bijSluiten: () => void }) {
  const { pad } = useClubpad();
  const toast = useToast();
  const ververs = useVerversAccommodaties();
  const [fout, setFout] = useState<string | null>(null);
  const weg = useMutation({
    mutationFn: () => api(pad(`/accommodaties/${a.id}/velden/${v.id}`), { methode: "DELETE" }),
    onSuccess: () => {
      ververs();
      toast(`${v.naam} verwijderd`);
      bijSluiten();
    },
    // Een veld met vaste trainingen kan niet weg; de melding noemt de teams (S08).
    onError: (e) => setFout(e instanceof ApiFout ? foutmelding(e) : "Er ging iets mis. Probeer het opnieuw."),
  });
  return (
    <Venster
      kicker={`Accommodaties · ${a.naam}`}
      titel={`${v.naam} verwijderen?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            {fout ? "Sluiten" : "Annuleren"}
          </button>
          {!fout && (
            <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={weg.isPending} onClick={() => weg.mutate()}>
              Verwijderen
            </button>
          )}
        </>
      }
    >
      {fout ? (
        <div className="lhv-letop" role="alert">
          <span>{fout}. Kies eerst een ander veld bij die trainingen.</span>
        </div>
      ) : (
        <p style={{ margin: 0 }}>Het veld verdwijnt van de plattegrond en uit de keuzes bij vaste trainingen.</p>
      )}
    </Venster>
  );
}

function AccommodatiePaneel({
  accommodatie: a,
  bijSluiten,
  bijGemaakt,
}: {
  accommodatie: Accommodatie | null;
  bijSluiten: () => void;
  bijGemaakt: (a: Accommodatie) => void;
}) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const ververs = useVerversAccommodaties();
  const meld = useMeldFout(["accommodaties", clubId]);
  const [w, setW] = useState({
    naam: a?.naam ?? "",
    straat: a?.straat ?? "",
    huisnummer: a?.huisnummer ?? "",
    postcode: a?.postcode ?? "",
    plaats: a?.plaats ?? "",
  });
  const [fout, setFout] = useState<ApiFout | null>(null);
  const zet = (k: keyof typeof w) => (x: string) => setW((o) => ({ ...o, [k]: x }));
  const opslaan = useMutation({
    mutationFn: () => {
      const leeg = (s: string) => (s.trim() === "" ? null : s.trim());
      const body = { naam: w.naam.trim(), straat: leeg(w.straat), huisnummer: leeg(w.huisnummer), postcode: leeg(w.postcode), plaats: leeg(w.plaats) };
      return a
        ? api<Accommodatie>(pad(`/accommodaties/${a.id}`), { methode: "PATCH", body: { versie: a.versie, ...body } })
        : api<Accommodatie>(pad("/accommodaties"), { body });
    },
    onSuccess: (nieuw) => {
      ververs();
      bijGemaakt(nieuw);
      toast(a ? `${nieuw.naam} opgeslagen` : `${nieuw.naam} toegevoegd`);
      bijSluiten();
    },
    onError: (e) => setFout(meld(e)),
  });
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    if (w.naam.trim() === "") return setFout(new ApiFout(422, "ongeldig", "", [{ veld: "naam", code: "verplicht", melding: "Vul een naam in" }]));
    opslaan.mutate();
  };
  return (
    <Paneel
      kicker="Club · Accommodaties"
      titel={a ? "Accommodatie wijzigen" : "Accommodatie toevoegen"}
      bijSluiten={bijSluiten}
      bijVersturen={versturen}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={opslaan.isPending}>
            {a ? "Opslaan" : "Toevoegen"}
          </button>
        </>
      }
    >
      <TekstVeld label="Naam" verplicht waarde={w.naam} bijWijzigen={zet("naam")} maxLength={60} fout={fout?.veld("naam")} hulp="Bijvoorbeeld Sportpark De Waterkant" />
      <div className="lhv-rij2">
        <TekstVeld label="Straat" waarde={w.straat} bijWijzigen={zet("straat")} maxLength={80} fout={fout?.veld("straat")} />
        <TekstVeld label="Huisnummer" waarde={w.huisnummer} bijWijzigen={zet("huisnummer")} maxLength={10} fout={fout?.veld("huisnummer")} />
      </div>
      <div className="lhv-rij2">
        <TekstVeld label="Postcode" waarde={w.postcode} bijWijzigen={zet("postcode")} maxLength={7} fout={fout?.veld("postcode")} />
        <TekstVeld label="Plaats" waarde={w.plaats} bijWijzigen={zet("plaats")} maxLength={60} fout={fout?.veld("plaats")} />
      </div>
    </Paneel>
  );
}

function AccommodatieArchiveren({ accommodatie: a, bijSluiten }: { accommodatie: Accommodatie; bijSluiten: () => void }) {
  const { pad } = useClubpad();
  const toast = useToast();
  const ververs = useVerversAccommodaties();
  const [fout, setFout] = useState<string | null>(null);
  const archiveer = useMutation({
    mutationFn: () => api<Accommodatie>(pad(`/accommodaties/${a.id}/archiveren`), { methode: "POST" }),
    onSuccess: () => {
      ververs();
      toast(`${a.naam} gearchiveerd`);
      bijSluiten();
    },
    onError: (e) => setFout(e instanceof ApiFout ? foutmelding(e) : "Er ging iets mis. Probeer het opnieuw."),
  });
  return (
    <Venster
      kicker="Club · Accommodaties"
      titel={`${a.naam} archiveren?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            {fout ? "Sluiten" : "Annuleren"}
          </button>
          {!fout && (
            <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={archiveer.isPending} onClick={() => archiveer.mutate()}>
              Archiveren
            </button>
          )}
        </>
      }
    >
      {fout ? (
        <div className="lhv-letop" role="alert">
          <span>{fout}.</span>
        </div>
      ) : (
        <p style={{ margin: 0 }}>De accommodatie en haar velden zijn daarna niet meer te kiezen bij vaste trainingen.</p>
      )}
    </Venster>
  );
}

// --- Bezetting ----------------------------------------------------------------------------------------

const DAGEN = ["Ma", "Di", "Wo", "Do", "Vr", "Za", "Zo"];
/** Hoogte van een uur in het rooster, zoals in het ontwerp. */
const UUR = 56;
/** S08: het rooster loopt van 08:00 tot 23:00. */
const BEGIN_DAG = 8;
const EINDE_DAG = 23;

const minuten = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

/** De (deel)velden om uit te kiezen: een veld zonder opdeling, anders elk deelveld (S08). */
export function bezettingskeuzes(velden: Pick<Veld, "id" | "naam" | "opdeling" | "deelvelden">[]) {
  return velden.flatMap((v) =>
    v.opdeling === "niet" || v.deelvelden.length === 0
      ? [{ sleutel: v.id, naam: v.naam, veldId: v.id, deelveld: null as string | null }]
      : v.deelvelden.map((d) => ({ sleutel: `${v.id}:${d.letter}`, naam: d.naam, veldId: v.id, deelveld: d.letter as string | null })),
  );
}

/** Blokken die een keuze raken: op het hele veld, of op hetzelfde deelveld. */
export function blokkenVoor<B extends { veldId: string; deelveld: string | null }>(blokken: B[], keuze: { veldId: string; deelveld: string | null }): B[] {
  return blokken.filter((b) => b.veldId === keuze.veldId && (keuze.deelveld === null || b.deelveld === null || b.deelveld === keuze.deelveld));
}

/** Naast elkaar zetten wat tegelijk valt: per blok een kolom en het aantal kolommen in zijn groep. */
export function kolommen<B extends { begintijd: string; eindtijd: string }>(blokken: B[]): Map<B, { kolom: number; van: number }> {
  const uit = new Map<B, { kolom: number; van: number }>();
  const gesorteerd = [...blokken].sort((x, y) => minuten(x.begintijd) - minuten(y.begintijd));
  let groep: B[] = [];
  let einde = -1;
  const sluit = () => {
    const eindes: number[] = [];
    for (const b of groep) {
      let k = eindes.findIndex((e) => e <= minuten(b.begintijd));
      if (k === -1) k = eindes.length;
      eindes[k] = minuten(b.eindtijd);
      uit.set(b, { kolom: k, van: 0 });
    }
    for (const b of groep) uit.get(b)!.van = eindes.length;
    groep = [];
  };
  for (const b of gesorteerd) {
    if (minuten(b.begintijd) >= einde && groep.length) sluit();
    groep.push(b);
    einde = Math.max(einde, minuten(b.eindtijd));
  }
  if (groep.length) sluit();
  return uit;
}

function BezettingWeergave({ accommodatie: a, q }: { accommodatie: Accommodatie; q: ReturnType<typeof useBezetting> }) {
  const link = useBeheerLink();
  const keuzes = bezettingskeuzes(a.velden);
  const [sleutel, setSleutel] = useState<string | null>(null);
  // Zonder eigen keuze: het eerste (deel)veld waarop getraind wordt.
  const keuze =
    keuzes.find((k) => k.sleutel === sleutel) ??
    (q.data && keuzes.find((k) => blokkenVoor(q.data.blokken, k).length > 0)) ??
    keuzes[0];
  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;
  if (!keuze) return <p style={{ color: "var(--inkt-zacht)" }}>Voeg eerst een veld toe; dan zie je hier de bezetting per week.</p>;
  const blokken = blokkenVoor(q.data.blokken, keuze);
  const overlap = blokken.filter((b) => b.conflict).length;
  // Minstens de avond (17:00–22:00), uitgebreid met eerdere of latere trainingen, binnen 08:00–23:00.
  const begin = Math.max(BEGIN_DAG, Math.min(17, ...blokken.map((b) => Math.floor(minuten(b.begintijd) / 60))));
  const einde = Math.min(EINDE_DAG, Math.max(22, ...blokken.map((b) => Math.ceil(minuten(b.eindtijd) / 60))));
  // Per dag de kolommen voor overlappende blokken; veel overlap maakt het rooster breder (met horizontaal scrollen).
  const perDag = DAGEN.map((_, i) => {
    const vandaag = blokken.filter((b) => b.dag === i + 1);
    return { vandaag, plek: kolommen(vandaag) };
  });
  const meesteKolommen = Math.max(1, ...perDag.flatMap((d) => [...d.plek.values()].map((k) => k.van)));
  const minBreedte = 56 + 7 * Math.max(84, 72 * meesteKolommen);
  const hoogte = (einde - begin) * UUR + 28;
  const y = (t: string) => ((minuten(t) - begin * 60) / 60) * UUR + 14;
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-4)", flexWrap: "wrap" }}>
        <div className="lhv-filters" style={{ margin: 0, display: "flex", gap: "var(--ruimte-2)", flexWrap: "wrap" }} role="radiogroup" aria-label="Veld">
          {keuzes.map((k) => (
            <button
              key={k.sleutel}
              type="button"
              role="radio"
              aria-checked={k.sleutel === keuze.sleutel}
              className={`lhv-filter${k.sleutel === keuze.sleutel ? " lhv-filter--aan" : ""}`}
              onClick={() => setSleutel(k.sleutel)}
            >
              {k.naam}
            </button>
          ))}
        </div>
        <span style={{ flex: 1 }} />
        {overlap > 0 && <span className="lhv-signaaltekst">{overlap} {overlap === 1 ? "blok overlapt" : "blokken overlappen"}</span>}
        <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
          {q.data.seizoen.naam} · {String(begin).padStart(2, "0")}:00–{String(einde).padStart(2, "0")}:00
        </span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <div className="lhv-rooster" style={{ minWidth: minBreedte }}>
          <div className="lhv-rooster__kop" />
          {DAGEN.map((d) => (
            <div key={d} className="lhv-rooster__kop">
              {d}
            </div>
          ))}
          <div className="lhv-rooster__tijden" style={{ height: hoogte }}>
            {Array.from({ length: einde - begin + 1 }, (_, i) => begin + i).map((u) => (
              <span key={u} className="lhv-rooster__tijd" style={{ top: (u - begin) * UUR + 14 }}>
                {String(u).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          {DAGEN.map((d, i) => {
            const { vandaag, plek } = perDag[i]!;
            return (
              <div key={d} className="lhv-rooster__dag" style={{ height: hoogte, backgroundPosition: `0 14px` }}>
                {vandaag.map((b) => {
                  const k = plek.get(b)!;
                  const breedte = 100 / k.van;
                  return (
                    <Link
                      key={b.trainingId}
                      to={link(`/beheer/teams/${b.teamId}/trainingen`)}
                      className={`lhv-blokje${b.conflict ? " lhv-blokje--conflict" : ""}`}
                      style={{
                        top: y(b.begintijd),
                        height: y(b.eindtijd) - y(b.begintijd) - 4,
                        left: `calc(${k.kolom * breedte}% + 4px)`,
                        right: `calc(${100 - (k.kolom + 1) * breedte}% + 4px)`,
                        textDecoration: "none",
                      }}
                      title={`${b.teamnaam} · ${DAGEN[i]} ${b.begintijd}–${b.eindtijd}${b.conflict ? " · overlapt" : ""}`}
                    >
                      <b>{b.teamnaam}</b>
                      {b.begintijd}–{b.eindtijd}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <Hint>
        Tik op een blok om het team te openen. Overlappende trainingen zijn toegestaan, maar wel oranje gemarkeerd. Vanaf fase 2 staan hier ook
        wedstrijden.
      </Hint>
    </>
  );
}
