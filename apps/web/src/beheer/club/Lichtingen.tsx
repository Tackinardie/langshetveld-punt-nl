/**
 * S27 Lichtingen: groepen van categorieën, zodat een technisch coördinator een eigen bereik krijgt.
 * Toevoegen, bewerken (naam en categorieën als raster) en archiveren; de standaardindeling bij een lege lijst.
 */
import {
  LEEFTIJDSKLASSE_MAX,
  LEEFTIJDSKLASSE_MIN,
  lichtingomschrijving,
  type LichtingCategorie,
  type lichtingAntwoord,
  type lichtingen,
  type spelvormen,
  type Teamcategorie,
} from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconCheck, IconLayoutGrid, IconPencil, IconPlus, IconUserStar } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { Hint, LaadFout, LegeStaat } from "../../componenten/blok";
import { initialen } from "../../componenten/club";
import { ICOON, TekstVeld } from "../../componenten/formulier";
import { Paneel } from "../../componenten/paneel";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";

type Lichtingen = z.infer<typeof lichtingen>;
type Lichting = z.infer<typeof lichtingAntwoord>;

const LEEFTIJDEN = Array.from({ length: LEEFTIJDSKLASSE_MAX - LEEFTIJDSKLASSE_MIN + 1 }, (_, i) => LEEFTIJDSKLASSE_MIN + i);
const OVERIG = [
  { categorie: "heren", label: "Heren" },
  { categorie: "vrouwen", label: "Vrouwen" },
  { categorie: "G", label: "G" },
] as const;

/** Sleutel van een categorie, om te vergelijken en aan te vinken: "JO11", "heren", "veteranen:<id>". */
export function categoriesleutel(c: { categorie: string; leeftijdsklasse?: number | null; veteranencategorieId?: string | null }): string {
  if (c.categorie === "JO" || c.categorie === "MO") return `${c.categorie}${c.leeftijdsklasse}`;
  if (c.categorie === "veteranen") return `veteranen:${c.veteranencategorieId}`;
  return c.categorie;
}

/** Van sleutel terug naar de invoer van de API (4.11). */
export function categorieVanSleutel(s: string): LichtingCategorie {
  const jeugd = /^(JO|MO)(\d+)$/.exec(s);
  if (jeugd) return { categorie: jeugd[1] as "JO" | "MO", leeftijdsklasse: Number(jeugd[2]) };
  if (s.startsWith("veteranen:")) return { categorie: "veteranen", veteranencategorieId: s.slice("veteranen:".length) };
  return { categorie: s as "heren" | "vrouwen" | "G" };
}

export function omschrijvingVan(l: Pick<Lichting, "categorieen">): string {
  return lichtingomschrijving(
    l.categorieen.map((c) => ({ categorie: c.categorie as Teamcategorie, leeftijdsklasse: c.leeftijdsklasse, veteranencategorieNaam: c.naam })),
  );
}

/** Actieve lichtingen met de categorie Heren: het voorstel voor een nieuwe eigen veteranencategorie (S26). */
export function lichtingenMetHeren(items: Pick<Lichting, "id" | "status" | "categorieen">[]): string[] {
  return items.filter((l) => l.status === "actief" && l.categorieen.some((c) => c.categorie === "heren")).map((l) => l.id);
}

/** De namen van de actieve lichtingen waar een veteranencategorie in zit. */
export function lichtingenVan(items: Pick<Lichting, "naam" | "status" | "categorieen">[], veteranencategorieId: string): string[] {
  return items.filter((l) => l.status === "actief" && l.categorieen.some((c) => c.veteranencategorieId === veteranencategorieId)).map((l) => l.naam);
}

export function useLichtingen() {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  return useQuery({ queryKey: ["lichtingen", clubId, seizoenId], queryFn: () => api<Lichtingen>(metSeizoen("/lichtingen")) });
}

export function LichtingenTab() {
  const q = useLichtingen();
  const { mag, alleenLezen } = useBeheer();
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const toast = useToast();
  const meld = useMeldFout(["lichtingen", clubId]);
  const [paneel, setPaneel] = useState<Lichting | "nieuw" | null>(null);
  const [archief, setArchief] = useState(false);
  const kan = mag("lichting.beheren") === "ja" && !alleenLezen;
  const standaard = useMutation({
    mutationFn: () => api(pad("/lichtingen/standaardindeling"), { methode: "POST" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["lichtingen", clubId] });
      toast("Drie lichtingen aangemaakt. Pas ze aan op de indeling van jullie club.");
    },
    onError: meld,
  });
  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={8} />;
  const actief = q.data.items.filter((l) => l.status === "actief");
  const gearchiveerd = q.data.items.filter((l) => l.status === "gearchiveerd");
  const lijst = archief ? gearchiveerd : actief;

  if (q.data.items.length === 0) {
    return (
      <>
        <LegeStaat
          icoon={<IconLayoutGrid {...ICOON} className="lhv-ico lhv-ico--32" />}
          titel="Nog geen lichtingen"
          acties={
            kan && (
              <>
                <button type="button" className="lhv-knop lhv-knop--primair" onClick={() => setPaneel("nieuw")}>
                  <IconPlus {...ICOON} />
                  Lichting toevoegen
                </button>
                <button type="button" className="lhv-knop lhv-knop--secundair" disabled={standaard.isPending} onClick={() => standaard.mutate()}>
                  <IconLayoutGrid {...ICOON} />
                  Standaardindeling gebruiken
                </button>
              </>
            )
          }
        >
          Een lichting groepeert categorieën, bijvoorbeeld Onderbouw: JO en MO 7 t/m 12. Een technisch coördinator ziet alleen de teams en spelers in
          zijn lichtingen, dus zonder lichting kun je geen technisch coördinator aanstellen.
        </LegeStaat>
        {kan && (
          <Hint>
            Standaardindeling maakt drie lichtingen aan: Onderbouw (JO en MO 7 t/m 12), Bovenbouw (JO en MO 13 t/m 19) en Senioren (Heren, Vrouwen, G,
            Heren 35+). Daarna kun je ze aanpassen.
          </Hint>
        )}
        {paneel && <LichtingPaneel lichting={paneel === "nieuw" ? null : paneel} seizoen={q.data.seizoen.naam} bijSluiten={() => setPaneel(null)} />}
      </>
    );
  }

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-4)", flexWrap: "wrap" }}>
        <p style={{ margin: 0, flex: 1, minWidth: 280 }}>
          Een lichting is een groep categorieën. Een technisch coördinator ziet alle teams en spelers in zijn lichtingen.
        </p>
        {gearchiveerd.length > 0 && (
          <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => setArchief((a) => !a)}>
            {archief ? "Actieve lichtingen" : `Gearchiveerd (${gearchiveerd.length})`}
          </button>
        )}
        {kan && (
          <button type="button" className="lhv-knop lhv-knop--primair" onClick={() => setPaneel("nieuw")}>
            <IconPlus {...ICOON} />
            Lichting toevoegen
          </button>
        )}
      </div>
      <div style={{ borderTop: "1px solid var(--inkt)", overflowX: "auto" }} role="table" aria-label="Lichtingen">
        <div className="lhv-lichting" style={{ padding: "var(--ruimte-2) 0" }} role="row">
          {["Lichting", "Categorieën", q.data.seizoen.naam, "Technisch coördinator"].map((k) => (
            <span key={k} className="lhv-mono" style={{ color: "var(--inkt-zacht)" }} role="columnheader">
              {k}
            </span>
          ))}
          <span />
        </div>
        {lijst.length === 0 && <p style={{ color: "var(--inkt-zacht)" }}>Geen lichtingen.</p>}
        {lijst.map((l) => (
          <div key={l.id} className="lhv-lichting" role="row">
            <div className="lhv-lichting__naam" role="cell">
              {l.naam}
            </div>
            <div role="cell">{omschrijvingVan(l)}</div>
            <div className="lhv-mono" style={{ color: "var(--inkt-zacht)", lineHeight: "18px" }} role="cell">
              {l.teams} {l.teams === 1 ? "team" : "teams"} · {l.spelers} {l.spelers === 1 ? "speler" : "spelers"}
            </div>
            <div role="cell" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {l.technischCoordinatoren.length === 0 ? (
                <span className="lhv-signaaltekst">Geen technisch coördinator</span>
              ) : (
                l.technischCoordinatoren.map((tc) => {
                  const naam = [tc.voornaam, tc.achternaam].filter(Boolean).join(" ") || "Uitgenodigd";
                  return (
                    <div key={tc.staflidId} className="lhv-persoon">
                      <span className="lhv-avatar" aria-hidden="true">
                        {initialen(naam)}
                      </span>
                      <div className="lhv-persoon__naam">{naam}</div>
                    </div>
                  );
                })
              )}
            </div>
            <div role="cell">
              {kan && (
                <button
                  type="button"
                  className="lhv-knop lhv-knop--tekst lhv-knop--klein"
                  aria-label={`${l.naam} bewerken`}
                  title="Bewerken"
                  style={{ padding: "0 6px", textDecoration: "none" }}
                  onClick={() => setPaneel(l)}
                >
                  <IconPencil {...ICOON} />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <Hint>
        Een categorie mag in meer lichtingen zitten. Wijzig je de categorieën, dan geldt dat direct voor alle technisch coördinatoren met die lichting.
      </Hint>
      {paneel && <LichtingPaneel lichting={paneel === "nieuw" ? null : paneel} seizoen={q.data.seizoen.naam} bijSluiten={() => setPaneel(null)} />}
    </>
  );
}

function LichtingPaneel({ lichting, seizoen, bijSluiten }: { lichting: Lichting | null; seizoen: string; bijSluiten: () => void }) {
  const { pad, metSeizoen, clubId, seizoenId } = useClubpad();
  const link = useBeheerLink();
  const qc = useQueryClient();
  const toast = useToast();
  const meld = useMeldFout(["lichtingen", clubId]);
  // De veteranencategorieën van de club staan bij Spelvormen (4.10).
  const veteranen = useQuery({
    queryKey: ["spelvormen", clubId, seizoenId],
    queryFn: () => api<z.infer<typeof spelvormen>>(metSeizoen("/spelvormen")),
  });
  const begin = lichting?.categorieen.map(categoriesleutel) ?? [];
  const [naam, setNaam] = useState(lichting?.naam ?? "");
  const [gekozen, setGekozen] = useState<string[]>(begin);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const gewijzigd = naam !== (lichting?.naam ?? "") || [...gekozen].sort().join() !== [...begin].sort().join();
  const bijwerken = () => {
    void qc.invalidateQueries({ queryKey: ["lichtingen", clubId] });
    void qc.invalidateQueries({ queryKey: ["clubcontext", clubId] });
    void qc.invalidateQueries({ queryKey: ["analyse", clubId] });
    void qc.invalidateQueries({ queryKey: ["overzicht", clubId] });
  };
  const opslaan = useMutation({
    mutationFn: () => {
      const categorieen = gekozen.map(categorieVanSleutel);
      return lichting
        ? api<Lichting>(pad(`/lichtingen/${lichting.id}`), {
            methode: "PATCH",
            body: {
              versie: lichting.versie,
              ...(naam !== lichting.naam ? { naam: naam.trim() } : {}),
              ...([...gekozen].sort().join() !== [...begin].sort().join() ? { categorieen } : {}),
            },
          })
        : api<Lichting>(pad("/lichtingen"), { body: { naam: naam.trim(), categorieen } });
    },
    onSuccess: (l) => {
      bijwerken();
      toast(lichting ? `Lichting ${l.naam} opgeslagen` : `Lichting ${l.naam} toegevoegd`);
      bijSluiten();
    },
    onError: (e) => setFout(meld(e)),
  });
  const status = useMutation({
    mutationFn: (actie: "archiveren" | "herstellen") => api<Lichting>(pad(`/lichtingen/${lichting!.id}/${actie}`), { methode: "POST" }),
    onSuccess: (l) => {
      bijwerken();
      toast(l.status === "gearchiveerd" ? `Lichting ${l.naam} gearchiveerd` : `Lichting ${l.naam} hersteld`);
      bijSluiten();
    },
    onError: meld,
  });
  const wissel = (s: string) => setGekozen((g) => (g.includes(s) ? g.filter((x) => x !== s) : [...g, s]));
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    const velden = [
      ...(naam.trim() === "" ? [{ veld: "naam", code: "verplicht", melding: "Vul een naam in" }] : []),
      ...(gekozen.length === 0 ? [{ veld: "categorieen", code: "verplicht", melding: "Kies minimaal één categorie" }] : []),
    ];
    if (velden.length) return setFout(new ApiFout(422, "ongeldig", "", velden));
    if (lichting && !gewijzigd) return bijSluiten();
    opslaan.mutate();
  };
  const vink = (s: string, label: string) => {
    const aan = gekozen.includes(s);
    return (
      <button key={s} type="button" className={`lhv-vink${aan ? " lhv-vink--aan" : ""}`} aria-pressed={aan} aria-label={label} onClick={() => wissel(s)}>
        {aan && <IconCheck size={14} stroke={2.5} aria-hidden />}
      </button>
    );
  };
  const overig = [
    ...OVERIG.map((o) => ({ sleutel: o.categorie as string, label: o.label })),
    ...(veteranen.data?.veteranencategorieen ?? [])
      .filter((v) => v.status === "actief" || begin.includes(`veteranen:${v.id}`))
      .map((v) => ({ sleutel: `veteranen:${v.id}`, label: v.naam })),
  ];
  const categoriefout = fout?.veld("categorieen");
  return (
    <Paneel
      breed
      kicker="Club · Lichtingen"
      titel={lichting ? "Lichting bewerken" : "Lichting toevoegen"}
      bijSluiten={bijSluiten}
      bijVersturen={versturen}
      voet={
        <>
          {lichting ? (
            <button
              type="button"
              className="lhv-knop lhv-knop--tekst"
              disabled={status.isPending}
              onClick={() => status.mutate(lichting.status === "actief" ? "archiveren" : "herstellen")}
            >
              {lichting.status === "actief" ? "Archiveren" : "Herstellen"}
            </button>
          ) : (
            <span />
          )}
          <span style={{ display: "flex", gap: "var(--ruimte-3)" }}>
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
              Annuleren
            </button>
            <button type="submit" className="lhv-knop lhv-knop--primair" disabled={opslaan.isPending}>
              {lichting ? "Opslaan" : "Toevoegen"}
            </button>
          </span>
        </>
      }
    >
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">01</span>
          <h3 className="lhv-sectie__titel">Naam</h3>
        </div>
        <TekstVeld label="Naam" verplicht waarde={naam} bijWijzigen={setNaam} maxLength={30} fout={fout?.veld("naam")} />
      </section>
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">02</span>
          <h3 className="lhv-sectie__titel">Categorieën</h3>
          <span className="lhv-sectie__extra">Minimaal één</span>
        </div>
        <div style={{ overflowX: "auto" }}>
          <div className="lhv-catraster" role="group" aria-label="Jeugdcategorieën" style={{ minWidth: 520 }}>
            <span />
            {LEEFTIJDEN.map((n) => (
              <span key={n} className="lhv-catraster__kop">
                O{n}
              </span>
            ))}
            {(["JO", "MO"] as const).map((soort) => (
              <div key={soort} style={{ display: "contents" }}>
                <span className="lhv-teamnaam" style={{ fontSize: 17 }}>
                  {soort}
                </span>
                {LEEFTIJDEN.map((n) => vink(`${soort}${n}`, `${soort}${n}`))}
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--ruimte-2)", alignItems: "center" }}>
          <span className="lhv-mono" style={{ color: "var(--inkt-zacht)", marginRight: "var(--ruimte-2)" }}>
            Overig
          </span>
          <div className="lhv-tags">
            {overig.map((o) => {
              const aan = gekozen.includes(o.sleutel);
              return (
                <button key={o.sleutel} type="button" className={`lhv-tag${aan ? " lhv-tag--aan" : ""}`} aria-pressed={aan} onClick={() => wissel(o.sleutel)}>
                  {aan && <IconCheck {...ICOON} size={16} />}
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>
        {categoriefout ? (
          <span className="lhv-veld__fout" role="alert">
            {categoriefout}
          </span>
        ) : (
          <span className="lhv-veld__hulp">
            {lichting ? `${lichting.teams} teams · ${lichting.spelers} spelers in ${seizoen} · ` : ""}een categorie mag in meer lichtingen zitten
          </span>
        )}
      </section>
      {lichting && (
        <section className="lhv-sectie">
          <div className="lhv-sectie__kop">
            <span className="lhv-sectie__nr">03</span>
            <h3 className="lhv-sectie__titel">Technisch coördinator</h3>
          </div>
          {lichting.technischCoordinatoren.map((tc) => {
            const n = [tc.voornaam, tc.achternaam].filter(Boolean).join(" ") || "Uitgenodigd";
            return (
              <div key={tc.staflidId} className="lhv-persoon">
                <span className="lhv-avatar" aria-hidden="true">
                  {initialen(n)}
                </span>
                <div className="lhv-persoon__naam">{n}</div>
              </div>
            );
          })}
          <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>
            Een technisch coördinator koppel of ontkoppel je via Staf › staflid › Clubrol wijzigen.
          </p>
          <Link className="lhv-knop lhv-knop--secundair lhv-knop--klein" style={{ alignSelf: "flex-start" }} to={link("/beheer/staf")}>
            <IconUserStar {...ICOON} />
            Naar Staf
          </Link>
        </section>
      )}
    </Paneel>
  );
}
