/**
 * S26 Spelvormen: per categorie hoe teams spelen in het gekozen seizoen, herstellen naar de KNVB-standaard,
 * een nieuwere KNVB-standaard overnemen en de eigen veteranencategorieën. De technisch coördinator kijkt mee.
 */
import {
  MINUTEN_PER_PERIODE_MAX,
  MINUTEN_PER_PERIODE_MIN,
  PERIODES,
  SPELVORM,
  spelvormcategorienaam,
  VELDAFMETING,
  WISSELREGEL,
  type spelvormen,
  type spelvormenBijwerkenAntwoord,
  type spelvormRegel,
  type spelvormWaarden,
  type spelvormWijzigenAntwoord,
  type veteranencategorieAntwoord,
} from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconArrowBackUp, IconCheck, IconDots, IconPencil, IconPlus, IconRefresh } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { Hint, Kaartkeuze, LaadFout, Schakelaar } from "../../componenten/blok";
import { ICOON, KeuzeVeld, TekstVeld, Veld } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Paneel } from "../../componenten/paneel";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useClubpad, useConcept, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { lichtingenMetHeren, lichtingenVan, useLichtingen } from "./Lichtingen";
import { speeltijdTekst, spelvormTekst, VELDAFMETING_LABEL, wisselTekst, WISSELREGEL_LABEL } from "./teksten";

type Spelvormen = z.infer<typeof spelvormen>;
type Regel = z.infer<typeof spelvormRegel>;
type Waarden = z.infer<typeof spelvormWaarden>;
type Veteranen = z.infer<typeof veteranencategorieAntwoord>;
type Bijgewerkt = z.infer<typeof spelvormenBijwerkenAntwoord>;


/** "O10 · JO10 en MO10" voor de kop van het paneel. */
function regelTitel(r: Regel): string {
  return /^O\d+$/.test(r.naam) ? `${r.naam} · JO${r.naam.slice(1)} en MO${r.naam.slice(1)}` : r.naam;
}

const teamsTekst = (n: number) => `${n} ${n === 1 ? "team" : "teams"}`;

function useSpelvormen() {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  return useQuery({ queryKey: ["spelvormen", clubId, seizoenId], queryFn: () => api<Spelvormen>(metSeizoen("/spelvormen")) });
}

export function SpelvormenTab() {
  const q = useSpelvormen();
  const { mag, alleenLezen } = useBeheer();
  const [bewerk, setBewerk] = useState<Regel | null>(null);
  const [herstel, setHerstel] = useState<Regel[] | null>(null);
  const [overnemen, setOvernemen] = useState(false);
  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={12} />;
  const d = q.data;
  const kan = mag("spelvorm.beheren") === "ja" && !alleenLezen && d.seizoen.status !== "afgesloten";
  const aangepast = d.items.filter((r) => r.bron === "aangepast");
  return (
    <>
      {d.knvb.nieuwer && kan && (
        <div className="lhv-banner" role="status">
          <IconRefresh {...ICOON} />
          <span style={{ flex: 1 }}>KNVB-standaard {d.knvb.nieuwer.seizoen} is beschikbaar.</span>
          <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => setOvernemen(true)}>
            Vergelijken
          </button>
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-4)", flexWrap: "wrap" }}>
        <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
          Seizoen {d.seizoen.naam}
          {d.knvb.huidig ? ` · basis KNVB-standaard ${d.knvb.huidig.seizoen}` : " · geen KNVB-standaard"}
        </span>
        <span style={{ flex: 1 }} />
        {kan && d.knvb.huidig && aangepast.length > 0 && (
          <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => setHerstel(aangepast)}>
            <IconArrowBackUp {...ICOON} />
            Alles herstellen naar KNVB-standaard
          </button>
        )}
      </div>
      <div style={{ overflowX: "auto" }}>
        <table className="lhv-tabel lhv-tabel--compact">
          <thead>
            <tr>
              <th>Categorie</th>
              <th>Spelvorm</th>
              <th>Speeltijd</th>
              <th>Wisselregel</th>
              <th>Veldafmeting</th>
              <th>Teams</th>
              <th>Bron</th>
              {kan && (
                <th>
                  <span className="lhv-visueel-verborgen">Acties</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {d.items.map((r) => (
              <tr key={r.id}>
                <td>
                  <span className="lhv-teamnaam">{r.naam}</span>
                </td>
                <td>{spelvormTekst(r.spelvorm)}</td>
                <td>
                  {speeltijdTekst(r)}
                  {r.timeOut ? " · time-out" : ""}
                </td>
                <td>{wisselTekst(r)}</td>
                <td>{VELDAFMETING_LABEL[r.veldafmeting]}</td>
                <td className="lhv-tabel__nummer">{r.actieveTeams}</td>
                <td>
                  <span className={`lhv-status${r.bron === "aangepast" ? " lhv-status--accent" : ""}`}>
                    {r.bron === "aangepast" ? "Aangepast" : "KNVB-standaard"}
                  </span>
                </td>
                {kan && (
                  <td style={{ width: 40 }}>
                    <Keuzemenu
                      rechts
                      knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon"
                      knopLabel={`Acties voor ${r.naam}`}
                      knop={<IconDots {...ICOON} />}
                    >
                      {(sluit) => (
                        <>
                          <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setBewerk(r))}>
                            <IconPencil {...ICOON} />
                            Bewerken
                          </button>
                          {r.bron === "aangepast" && d.knvb.huidig && (
                            <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setHerstel([r]))}>
                              <IconArrowBackUp {...ICOON} />
                              Herstel naar KNVB-standaard
                            </button>
                          )}
                        </>
                      )}
                    </Keuzemenu>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Hint>Een nieuw team krijgt deze waarden automatisch. Afgesloten seizoenen veranderen nooit mee.</Hint>
      <Veteranencategorieen items={d.veteranencategorieen} kan={kan} />
      {bewerk && <Bewerken regel={bewerk} seizoen={d.seizoen.naam} heeftStandaard={!!d.knvb.huidig} bijSluiten={() => setBewerk(null)} bijHerstel={() => (setHerstel([bewerk]), setBewerk(null))} />}
      {herstel && <Herstellen regels={herstel} bijSluiten={() => setHerstel(null)} />}
      {overnemen && d.knvb.nieuwer && <Overnemen stand={d} bijSluiten={() => setOvernemen(false)} />}
    </>
  );
}

/** Keuze "Alleen nieuwe teams" of "Ook bestaande teams" (S26, Bij wijzigen). */
function BestaandeTeams({ teams, waarde, bijWijzigen }: { teams: number; waarde: boolean; bijWijzigen: (w: boolean) => void }) {
  return (
    <>
      <Kaartkeuze
        label="Ook toepassen op bestaande teams?"
        waarde={waarde}
        bijWijzigen={bijWijzigen}
        opties={[
          { waarde: false, titel: "Alleen nieuwe teams", tekst: "Bestaande teams houden hun huidige instellingen." },
          { waarde: true, titel: teams === 1 ? "Ook het bestaande team in deze categorie" : `Ook de ${teams} bestaande teams`, tekst: "Ze krijgen de nieuwe waarden." },
        ]}
      />
      <Hint>Teams met het label Afwijkend worden nooit automatisch aangepast.</Hint>
    </>
  );
}

function useBijwerken() {
  const qc = useQueryClient();
  const { clubId } = useClubpad();
  return () => {
    void qc.invalidateQueries({ queryKey: ["spelvormen", clubId] });
    void qc.invalidateQueries({ queryKey: ["overzicht", clubId] });
  };
}

function aangepastTekst(n: number) {
  return n === 0 ? "" : ` ${n === 1 ? "1 team is" : `${n} teams zijn`} aangepast.`;
}

function Bewerken({
  regel,
  seizoen,
  heeftStandaard,
  bijSluiten,
  bijHerstel,
}: {
  regel: Regel;
  seizoen: string;
  heeftStandaard: boolean;
  bijSluiten: () => void;
  bijHerstel: () => void;
}) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijwerken = useBijwerken();
  const meld = useMeldFout(["spelvormen", clubId]);
  const bron: Waarden = {
    spelvorm: regel.spelvorm,
    periodes: regel.periodes,
    minutenPerPeriode: regel.minutenPerPeriode,
    timeOut: regel.timeOut,
    wisselregel: regel.wisselregel,
    maxWissels: regel.maxWissels,
    veldafmeting: regel.veldafmeting,
  };
  const c = useConcept(bron);
  const w = c.waarden!;
  const [ookTeams, setOokTeams] = useState(false);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const opslaan = useMutation({
    mutationFn: () =>
      api<z.infer<typeof spelvormWijzigenAntwoord>>(pad(`/spelvormen/${regel.id}`), {
        methode: "PATCH",
        body: { versie: regel.versie, ...c.wijzigingen, ookBestaandeTeams: ookTeams },
      }),
    onSuccess: (a) => {
      bijwerken();
      toast(`Spelvorm ${regel.naam} opgeslagen.${aangepastTekst(a.aangepasteTeams)}`);
      bijSluiten();
    },
    onError: (e) => setFout(meld(e)),
  });
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    if (c.gewijzigd) opslaan.mutate();
  };
  return (
    <Paneel
      breed
      kicker={`Club · Spelvormen · ${seizoen}`}
      titel="Spelvorm bewerken"
      bijSluiten={bijSluiten}
      bijVersturen={versturen}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!c.gewijzigd || opslaan.isPending}>
            Opslaan
          </button>
        </>
      }
    >
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">01</span>
          <h3 className="lhv-sectie__titel">{regelTitel(regel)}</h3>
        </div>
        <div className="lhv-rij2">
          <KeuzeVeld
            label="Spelvorm"
            waarde={w.spelvorm}
            opties={SPELVORM.map((n) => ({ waarde: n as number, label: spelvormTekst(n) }))}
            bijWijzigen={(n) => c.zet("spelvorm", n)}
            fout={fout?.veld("spelvorm")}
          />
          <KeuzeVeld
            label="Periodes"
            waarde={w.periodes}
            opties={PERIODES.map((n) => ({ waarde: n as number, label: `${n} ${n === 1 ? "periode" : "periodes"}` }))}
            bijWijzigen={(n) => c.zet("periodes", n)}
            fout={fout?.veld("periodes")}
          />
        </div>
        <div className="lhv-rij2">
          <Veld label="Minuten per periode" fout={fout?.veld("minutenPerPeriode")} hulp={`Speeltijd ${speeltijdTekst(w)}`}>
            {(id, beschrijving) => (
              <span className="lhv-veld__invoer">
                <input
                  id={id}
                  type="number"
                  inputMode="numeric"
                  min={MINUTEN_PER_PERIODE_MIN}
                  max={MINUTEN_PER_PERIODE_MAX}
                  value={w.minutenPerPeriode}
                  aria-describedby={beschrijving}
                  onChange={(e) => c.zet("minutenPerPeriode", Number(e.target.value))}
                />
              </span>
            )}
          </Veld>
          <KeuzeVeld
            label="Veldafmeting"
            waarde={w.veldafmeting}
            opties={VELDAFMETING.map((v) => ({ waarde: v, label: VELDAFMETING_LABEL[v] }))}
            bijWijzigen={(v) => c.zet("veldafmeting", v)}
            fout={fout?.veld("veldafmeting")}
          />
        </div>
        <div className="lhv-rij2">
          <KeuzeVeld
            label="Wisselregel"
            waarde={w.wisselregel}
            opties={WISSELREGEL.map((v) => ({ waarde: v, label: WISSELREGEL_LABEL[v] }))}
            bijWijzigen={(v) => {
              c.zet("wisselregel", v);
              if (v === "maximaal" && w.maxWissels === null) c.zet("maxWissels", 5);
              if (v === "doorlopend") c.zet("maxWissels", null);
            }}
            fout={fout?.veld("wisselregel")}
          />
          {w.wisselregel === "maximaal" ? (
            <Veld label="Maximaal aantal wissels" fout={fout?.veld("maxWissels")}>
              {(id, beschrijving) => (
                <span className="lhv-veld__invoer">
                  <input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={20}
                    value={w.maxWissels ?? ""}
                    aria-describedby={beschrijving}
                    onChange={(e) => c.zet("maxWissels", e.target.value === "" ? null : Number(e.target.value))}
                  />
                </span>
              )}
            </Veld>
          ) : (
            <span />
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-3)" }}>
          <span>Time-out</span>
          <Schakelaar label="Time-out" aan={w.timeOut} bijWijzigen={(a) => c.zet("timeOut", a)} />
        </div>
        {heeftStandaard && regel.bron === "aangepast" && (
          <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" style={{ padding: 0, alignSelf: "flex-start" }} onClick={bijHerstel}>
            <IconArrowBackUp {...ICOON} />
            Herstel naar KNVB-standaard
          </button>
        )}
      </section>
      {regel.actieveTeams > 0 && (
        <section className="lhv-sectie">
          <div className="lhv-sectie__kop">
            <span className="lhv-sectie__nr">02</span>
            <h3 className="lhv-sectie__titel">Ook toepassen op bestaande teams?</h3>
          </div>
          <BestaandeTeams teams={regel.actieveTeams} waarde={ookTeams} bijWijzigen={setOokTeams} />
        </section>
      )}
    </Paneel>
  );
}

function Herstellen({ regels, bijSluiten }: { regels: Regel[]; bijSluiten: () => void }) {
  const alles = regels.length > 1;
  const { metSeizoen, clubId } = useClubpad();
  const toast = useToast();
  const bijwerken = useBijwerken();
  const meld = useMeldFout(["spelvormen", clubId]);
  const teams = regels.reduce((n, r) => n + r.actieveTeams, 0);
  const [ookTeams, setOokTeams] = useState(false);
  const herstel = useMutation({
    mutationFn: () =>
      api<Bijgewerkt>(metSeizoen("/spelvormen/herstellen"), {
        body: { ids: regels.map((r) => r.id), ookBestaandeTeams: ookTeams },
      }),
    onSuccess: (a) => {
      bijwerken();
      toast(`Hersteld naar de KNVB-standaard.${aangepastTekst(a.aangepasteTeams)}`);
      bijSluiten();
    },
    onError: (e) => {
      meld(e);
      bijSluiten();
    },
  });
  return (
    <Venster
      kicker="Club · Spelvormen"
      titel={alles ? "Alles herstellen?" : `${regels[0]!.naam} herstellen?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={herstel.isPending} onClick={() => herstel.mutate()}>
            Herstellen
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        {alles
          ? `De ${regels.length} aangepaste categorieën krijgen weer de waarden van de KNVB-standaard.`
          : "Deze categorie krijgt weer de waarden van de KNVB-standaard."}
      </p>
      {teams > 0 && <BestaandeTeams teams={teams} waarde={ookTeams} bijWijzigen={setOokTeams} />}
    </Venster>
  );
}

/** S26: "KNVB-standaard [seizoen] is beschikbaar" met een vergelijking per regel en de keuze om over te nemen. */
function Overnemen({ stand, bijSluiten }: { stand: Spelvormen; bijSluiten: () => void }) {
  const { metSeizoen, clubId } = useClubpad();
  const toast = useToast();
  const bijwerken = useBijwerken();
  const meld = useMeldFout(["spelvormen", clubId]);
  const nieuwer = stand.knvb.nieuwer!;
  const [gekozen, setGekozen] = useState<string[]>(nieuwer.verschillen.map((v) => v.categorie));
  const [ookTeams, setOokTeams] = useState(false);
  const teams = stand.items.filter((r) => r.categorie && gekozen.includes(r.categorie)).reduce((n, r) => n + r.actieveTeams, 0);
  const overnemen = useMutation({
    mutationFn: () =>
      api<Bijgewerkt>(metSeizoen("/spelvormen/knvb-overnemen"), {
        body: { standaardId: nieuwer.id, categorieen: gekozen, ookBestaandeTeams: ookTeams },
      }),
    onSuccess: (a) => {
      bijwerken();
      toast(`KNVB-standaard ${nieuwer.seizoen} overgenomen voor ${a.bijgewerkt} ${a.bijgewerkt === 1 ? "categorie" : "categorieën"}.${aangepastTekst(a.aangepasteTeams)}`);
      bijSluiten();
    },
    onError: meld,
  });
  const samenvatting = (w: Waarden | null) => (w ? `${spelvormTekst(w.spelvorm)} · ${speeltijdTekst(w)} · ${wisselTekst(w)} · ${VELDAFMETING_LABEL[w.veldafmeting]}` : "Nieuw");
  return (
    <Paneel
      breed
      kicker="Club · Spelvormen"
      titel={`KNVB-standaard ${nieuwer.seizoen}`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Niet nu
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={gekozen.length === 0 || overnemen.isPending} onClick={() => overnemen.mutate()}>
            Overnemen
          </button>
        </>
      }
    >
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">01</span>
          <h3 className="lhv-sectie__titel">Verschillen</h3>
          <span className="lhv-sectie__extra">Kies wat je overneemt</span>
        </div>
        {nieuwer.verschillen.length === 0 && <p style={{ margin: 0 }}>Er zijn geen verschillen met jullie huidige waarden.</p>}
        {nieuwer.verschillen.map((v) => {
          const aan = gekozen.includes(v.categorie);
          return (
            <label key={v.categorie} className="lhv-keuzeregel" style={{ alignItems: "flex-start", padding: "var(--ruimte-2) 0", borderBottom: "1px solid var(--lijn)" }}>
              <input type="checkbox" checked={aan} onChange={() => setGekozen((g) => (aan ? g.filter((x) => x !== v.categorie) : [...g, v.categorie]))} />
              <span className={`lhv-vink${aan ? " lhv-vink--aan" : ""}`} aria-hidden="true">
                {aan && <IconCheck {...ICOON} size={14} />}
              </span>
              <span>
                <strong>{spelvormcategorienaam(v.categorie)}</strong>
                <span style={{ display: "block", color: "var(--inkt-zacht)", textDecoration: "line-through" }}>{samenvatting(v.huidig)}</span>
                <span style={{ display: "block" }}>{samenvatting(v.nieuw)}</span>
              </span>
            </label>
          );
        })}
      </section>
      {teams > 0 && (
        <section className="lhv-sectie">
          <div className="lhv-sectie__kop">
            <span className="lhv-sectie__nr">02</span>
            <h3 className="lhv-sectie__titel">Ook toepassen op bestaande teams?</h3>
          </div>
          <BestaandeTeams teams={teams} waarde={ookTeams} bijWijzigen={setOokTeams} />
        </section>
      )}
      <Hint>Jullie eigen waarden worden nooit automatisch overschreven; alleen wat je hier kiest, verandert.</Hint>
    </Paneel>
  );
}

// --- Veteranencategorieën -------------------------------------------------------------------------------

function Veteranencategorieen({ items, kan }: { items: Veteranen[]; kan: boolean }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijwerken = useBijwerken();
  const meld = useMeldFout(["spelvormen", clubId]);
  const [nieuw, setNieuw] = useState(false);
  const [hernoem, setHernoem] = useState<Veteranen | null>(null);
  const lichtingen = useLichtingen().data?.items;
  const link = useBeheerLink();
  const status = useMutation({
    mutationFn: ({ v, actie }: { v: Veteranen; actie: "archiveren" | "herstellen" }) => api<Veteranen>(pad(`/veteranencategorieen/${v.id}/${actie}`), { methode: "POST" }),
    onSuccess: (v) => {
      bijwerken();
      toast(v.status === "gearchiveerd" ? `${v.naam} gearchiveerd` : `${v.naam} hersteld`);
    },
    onError: meld,
  });
  return (
    <section className="lhv-blok" aria-labelledby="veteranen-titel" style={{ marginTop: "var(--ruimte-5)" }}>
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" style={{ fontSize: 22 }} id="veteranen-titel">
          Veteranencategorieën
        </h2>
        {kan && (
          <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => setNieuw(true)}>
            <IconPlus {...ICOON} />
            Categorie toevoegen
          </button>
        )}
      </div>
      {items.length === 0 ? (
        <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>Nog geen eigen veteranencategorieën, zoals Heren 35+ of Vrouwen 30+.</p>
      ) : (
        items.map((v) => (
          <div key={v.id} className="lhv-veldrij">
            <div>
              <div className="lhv-veldrij__naam">{v.naam}</div>
              <div className="lhv-veldrij__meta">
                {teamsTekst(v.actieveTeams)}
                {v.status === "gearchiveerd" ? " · gearchiveerd" : ""}
                {lichtingen && v.status === "actief" && lichtingenVan(lichtingen, v.id).length > 0 && ` · lichting ${lichtingenVan(lichtingen, v.id).join(", ")}`}
              </div>
              {lichtingen && v.status === "actief" && lichtingenVan(lichtingen, v.id).length === 0 && (
                <Link className="lhv-signaaltekst" to={link("/beheer/club/lichtingen")}>
                  In geen lichting; kies er een bij Lichtingen
                </Link>
              )}
            </div>
            {kan && (
              <div style={{ display: "flex", gap: "var(--ruimte-2)", alignItems: "center" }}>
                {v.status === "actief" && (
                  <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => setHernoem(v)}>
                    Hernoemen
                  </button>
                )}
                <button
                  type="button"
                  className="lhv-knop lhv-knop--tekst lhv-knop--klein"
                  disabled={status.isPending}
                  onClick={() => status.mutate({ v, actie: v.status === "actief" ? "archiveren" : "herstellen" })}
                >
                  {v.status === "actief" ? "Archiveren" : "Herstellen"}
                </button>
              </div>
            )}
          </div>
        ))
      )}
      {(nieuw || hernoem) && (
        <VeteranenPaneel
          categorie={hernoem}
          bijSluiten={() => {
            setNieuw(false);
            setHernoem(null);
          }}
        />
      )}
    </section>
  );
}

function VeteranenPaneel({ categorie, bijSluiten }: { categorie: Veteranen | null; bijSluiten: () => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijwerken = useBijwerken();
  const meld = useMeldFout(["spelvormen", clubId]);
  const [naam, setNaam] = useState(categorie?.naam ?? "");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const qc = useQueryClient();
  const lichtingen = useLichtingen();
  const actief = lichtingen.data?.items.filter((l) => l.status === "actief") ?? [];
  // Tot de gebruiker iets kiest: de lichtingen met Heren (meestal Senioren).
  const [keuze, setKeuze] = useState<string[] | null>(null);
  const gekozen = keuze ?? lichtingenMetHeren(actief);
  const opslaan = useMutation({
    mutationFn: () =>
      categorie
        ? api<Veteranen>(pad(`/veteranencategorieen/${categorie.id}`), { methode: "PATCH", body: { versie: categorie.versie, naam: naam.trim() } })
        : api<Veteranen>(pad("/veteranencategorieen"), { body: { naam: naam.trim(), lichtingIds: gekozen } }),
    onSuccess: (v) => {
      bijwerken();
      void qc.invalidateQueries({ queryKey: ["lichtingen", clubId] });
      void qc.invalidateQueries({ queryKey: ["analyse", clubId] });
      toast(categorie ? `Hernoemd naar ${v.naam}` : `${v.naam} toegevoegd; de spelvorm is die van Heren`);
      bijSluiten();
    },
    onError: (e) => setFout(meld(e)),
  });
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    if (naam.trim() === "") return setFout(new ApiFout(422, "ongeldig", "", [{ veld: "naam", code: "verplicht", melding: "Vul een naam in" }]));
    opslaan.mutate();
  };
  return (
    <Paneel
      kicker="Club · Spelvormen"
      titel={categorie ? "Categorie hernoemen" : "Veteranencategorie toevoegen"}
      bijSluiten={bijSluiten}
      bijVersturen={versturen}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={opslaan.isPending || (!categorie && lichtingen.isPending)}>
            {categorie ? "Opslaan" : "Toevoegen"}
          </button>
        </>
      }
    >
      <TekstVeld label="Naam" verplicht waarde={naam} bijWijzigen={setNaam} maxLength={20} fout={fout?.veld("naam")} hulp="Bijvoorbeeld Heren 35+ of Vrouwen 30+" />
      {!categorie && actief.length > 0 && (
        <div className="lhv-veld" role="group" aria-labelledby="veteranen-lichtingen">
          <span className="lhv-veld__label" id="veteranen-lichtingen">
            Lichting
          </span>
          <div className="lhv-tags">
            {actief.map((l) => {
              const aan = gekozen.includes(l.id);
              return (
                <button
                  key={l.id}
                  type="button"
                  className={`lhv-tag${aan ? " lhv-tag--aan" : ""}`}
                  aria-pressed={aan}
                  onClick={() => setKeuze(aan ? gekozen.filter((x) => x !== l.id) : [...gekozen, l.id])}
                >
                  {aan && <IconCheck {...ICOON} size={16} />}
                  {l.naam}
                </button>
              );
            })}
          </div>
          {fout?.veld("lichtingIds") ? (
            <span className="lhv-veld__fout" role="alert">
              {fout.veld("lichtingIds")}
            </span>
          ) : (
            <span className="lhv-veld__hulp">
              {gekozen.length === 0
                ? "Zonder lichting telt de categorie alleen mee bij Hele club."
                : "Technisch coördinatoren van een gekozen lichting zien ook de teams en spelers van deze categorie."}
            </span>
          )}
        </div>
      )}
      {!categorie && lichtingen.isError && <Hint>De lichtingen konden niet worden geladen. Koppel de categorie na het toevoegen bij Club › Lichtingen.</Hint>}
      {!categorie && <Hint>Een nieuwe categorie krijgt in elk open seizoen de spelvorm van Heren; die pas je daarna aan.</Hint>}
    </Paneel>
  );
}
