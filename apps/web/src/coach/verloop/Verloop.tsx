/**
 * C11 Verloop invullen: na afloop doelpunten, wissels, kaarten en blessures vastleggen (TAB-ANA-03). Elke
 * gebeurtenis wordt direct bewaard; wijzigen is intrekken en opnieuw vastleggen (TECH-03).
 */
import {
  geldigeGebeurtenissen,
  onmogelijkeWissels,
  stand as standVan,
  wedstrijdminuut,
  type GebeurtenisInvoer,
  type GebeurtenissenAntwoord,
  type WedstrijdAntwoord,
  type WedstrijdselectieAntwoord,
} from "@langshetveld/shared";
import { IconAlertTriangle, IconPencil, IconPlus } from "@tabler/icons-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { foutmelding } from "../../api/client";
import { Segment } from "../../componenten/blok";
import { ICOON, KeuzeVeld, MeldingFout, TekstVeld } from "../../componenten/formulier";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useCoach } from "../omgeving";
import { Opslaanvraag } from "../Opslaanvraag";
import { useMagWedstrijd, useWedstrijd } from "../wedstrijden/gegevens";
import { lijstnamen } from "../wedstrijden/plaatsen";
import { opRugnummer } from "../wedstrijden/regels";
import { Groep, Keuze } from "../wedstrijden/WedstrijdPaneel";
import { Kop, Scorebord, Tijdlijn, useClubnaam, Wachten } from "./delen";
import { dezeInstallatie, useSelectie, useVastleggen, useVerloop } from "./gegevens";
import {
  controleer,
  gebeurtenisVan,
  intrekking,
  invoerVan,
  isIngevuld,
  kanVerloop,
  kiesWat,
  laatsteMinuut,
  LEEG,
  losVan,
  momenten,
  periodeklok,
  tekstVan,
  tijdlijn,
  tijdVan,
  volgende,
  wisselkeuzes,
  type Invoer,
  type Tijd,
  type Wat,
} from "./regels";

const WAT: { waarde: Wat; label: string }[] = [
  { waarde: "doelpunt", label: "Doelpunt" },
  { waarde: "wissel", label: "Wissel" },
  { waarde: "kaart", label: "Kaart" },
  { waarde: "blessure", label: "Blessure" },
];
const KLEUREN = [
  { waarde: "geel", label: "Geel" },
  { waarde: "rood", label: "Rood" },
] as const;

const nieuweId = () => crypto.randomUUID();

export function Verloop() {
  const { wedstrijdId = "" } = useParams();
  const { team } = useCoach();
  const mag = useMagWedstrijd();
  const wedstrijd = useWedstrijd(wedstrijdId);
  const selectie = useSelectie(wedstrijdId);
  const verloop = useVerloop(wedstrijdId);
  const w = wedstrijd.data;
  if (!mag.registreren) return <Navigate to={`/coach/wedstrijden/${wedstrijdId}/verslag`} replace />;
  if (!w || w.team.id !== team.id || !selectie.data || !verloop.data) return <Wachten vragen={[wedstrijd, selectie, verloop]} wedstrijd={w} />;
  if (!kanVerloop(w, Date.now())) return <Navigate to={`/coach/wedstrijden/${wedstrijdId}`} replace />;
  return <Inhoud key={w.id} w={w} selectie={selectie.data} verloop={verloop.data} />;
}

type Speler = { spelerId: string; naam: string; rugnummer: number | null };

function Inhoud({ w, selectie, verloop }: { w: WedstrijdAntwoord; selectie: WedstrijdselectieAntwoord; verloop: GebeurtenissenAntwoord }) {
  const mag = useMagWedstrijd();
  const club = useClubnaam();
  const navigate = useNavigate();
  const toast = useToast();
  const vastleggen = useVastleggen(w.id);
  const [invoer, setInvoer] = useState<Invoer>(LEEG);
  const [gekozenId, setGekozenId] = useState<string | null>(null);
  const [gecontroleerd, setGecontroleerd] = useState(false);
  /** Wat er net is vastgelegd, onder de knop: daar kijkt de coach, ook staand als de tijdlijn buiten beeld is. */
  const [gemeld, setGemeld] = useState("");
  const [zonderOpstelling, setZonderOpstelling] = useState(false);
  const [vraag, setVraag] = useState<"klaar" | "open" | "verwijderen" | null>(null);
  const [klaarNa, setKlaarNa] = useState(false);
  const formulier = useRef<HTMLElement>(null);
  /** De laatste poging: opnieuw versturen gaat met dezelfde sleutels, zodat niets dubbel kan aankomen (BE-EVT-04). */
  const poging = useRef<{ inhoud: string; bundel: GebeurtenisInvoer[] } | null>(null);

  const alle = verloop.gebeurtenissen;
  const { geldig } = useMemo(() => geldigeGebeurtenissen(alle), [alle]);
  const stand = standVan(geldig, w.periodes);
  const basis = selectie.spelers.filter((s) => s.basis).map((s) => s.spelerId);
  const gekozen: Speler[] = selectie.spelers.length ? selectie.spelers : selectie.kandidaten;
  const spelers = [...gekozen].sort(opRugnummer);
  // Dezelfde korte namen als in het verslag: de selectie, en wie verder in het verloop voorkomt.
  const inVerloop = new Set(geldig.flatMap((g) => [g.spelerId, g.tweedeSpelerId]));
  const overigen = selectie.kandidaten.filter((k) => inVerloop.has(k.spelerId) && !gekozen.some((s) => s.spelerId === k.spelerId));
  const namen = lijstnamen([...gekozen, ...overigen]);
  const naamVan = (id: string | null) => (id ? (namen.get(id) ?? "Voormalige speler") : null);

  // Trekt een ander toestel haar intussen in, dan is het formulier weer gewoon een nieuwe gebeurtenis.
  const inBewerking = geldig.find((g) => g.id === gekozenId);
  const bewerkt = inBewerking?.id ?? null;
  const onmogelijk = onmogelijkeWissels(basis, geldig);
  const echte = tijdlijn(
    geldig.map((g) => ({ ...g, speler: naamVan(g.spelerId), tweede: naamVan(g.tweedeSpelerId), soortnaam: null, toelichting: g.toelichting ?? null })),
    w,
  );
  const leeg = echte.every((d) => !d.regels.length);
  const klok = (g: Parameters<typeof wedstrijdminuut>[0]) => wedstrijdminuut(g, w.minutenPerPeriode);

  // De tijd en, bij een wissel, wie er op dat moment uit en in kan. Een eerdere keuze die niet meer kan, vervalt.
  const opties = momenten(w.periodes, invoer.wat === "wissel");
  const moment = opties.find((m) => m.sleutel === invoer.moment) ?? opties[0]!;
  const laatste = laatsteMinuut(geldig, moment.periode, w);
  const tijd = tijdVan(invoer, geldig, w);
  const keuzes =
    invoer.wat === "wissel" && tijd
      ? wisselkeuzes(basis, spelers.map((s) => s.spelerId), geldig, { id: bewerkt ?? "", ...tijd, tijdstip: inBewerking?.tijdstip ?? "9999-12-31T00:00:00Z" })
      : null;
  const fouten = controleer(invoer, tijd, laatste, keuzes);
  const fout = (veld: keyof typeof fouten) => (gecontroleerd ? fouten[veld] : undefined);
  const bezig = vastleggen.isPending;

  const zet = (deel: Partial<Invoer>) => setInvoer((i) => ({ ...i, ...deel }));
  const begin = (i: Invoer) => {
    setInvoer(i);
    setGekozenId(null);
    setGecontroleerd(false);
    vastleggen.reset();
  };
  const origineel = inBewerking && invoerVan(inBewerking);
  const anders = bewerkt ? !!origineel && JSON.stringify(origineel) !== JSON.stringify(invoer) : isIngevuld(invoer);
  const gewijzigd = useCallback(() => anders, [anders]);

  const verstuur = async (inhoud: string, maak: (nu: string) => GebeurtenisInvoer[]) => {
    if (poging.current?.inhoud !== inhoud) poging.current = { inhoud, bundel: maak(new Date().toISOString()) };
    try {
      await vastleggen.mutateAsync(poging.current.bundel);
      poging.current = null;
      return true;
    } catch {
      return false;
    }
  };

  const nieuweRegel = (t: Tijd) => ({ id: "", soort: gebeurtenisVan(invoer, t, { id: "", tijdstip: "" }).soort, ...t });
  const bewaar = async (): Promise<boolean> => {
    setGecontroleerd(true);
    if (bezig || !tijd || Object.keys(fouten).length || (invoer.wat === "wissel" && !keuzes)) return false;
    const t: Tijd = tijd;
    const gelukt = await verstuur(JSON.stringify([bewerkt, invoer]), (nu) => {
      const nieuw = gebeurtenisVan(invoer, t, { id: nieuweId(), tijdstip: inBewerking?.tijdstip ?? nu });
      const weg = bewerkt ? intrekking(alle, bewerkt, nieuweId, nu) : [];
      return losVan(alle, [...periodeklok(geldig, w, false, nieuweId, nu), ...weg, nieuw], dezeInstallatie(), nieuweId, nu);
    });
    if (gelukt) {
      const { tekst } = tekstVan({ ...nieuweRegel(t), speler: naamVan(invoer.speler), tweede: naamVan(invoer.tweede), soortnaam: null, toelichting: null }, club, w.tegenstander);
      setGemeld(`${bewerkt ? "Gewijzigd" : "Toegevoegd"}: ${tekst}`);
      begin(volgende(invoer));
    }
    return gelukt;
  };

  const verwijder = async () => {
    const gelukt = await verstuur(JSON.stringify(["weg", bewerkt]), (nu) => intrekking(alle, bewerkt!, nieuweId, nu));
    setVraag(null);
    if (gelukt) {
      setGemeld("Verwijderd uit het verloop");
      begin(LEEG);
    }
  };

  const afronden = async () => {
    const klaar = periodeklok(geldig, w, true, nieuweId, "").length === 0;
    if (!klaar && !(await verstuur("klaar", (nu) => periodeklok(geldig, w, true, nieuweId, nu)))) {
      setVraag(null);
      return;
    }
    void navigate(mag.verslag ? `/coach/wedstrijden/${w.id}/verslag` : "/coach/wedstrijden", { replace: true });
  };
  const klaar = () => {
    if (onmogelijk.size) return toast("Pas eerst de wissels aan die niet kloppen", "fout");
    if (anders) return setVraag("open");
    if (leeg && w.status !== "gespeeld") return setVraag("klaar");
    void afronden();
  };

  // Na het antwoord op "Eerst nog toevoegen?" verder met Klaar, zodra het formulier leeg en het verloop bijgewerkt is.
  useEffect(() => {
    if (!klaarNa || anders || bezig) return;
    setKlaarNa(false);
    klaar();
  });

  const bewerk = (id: string) => {
    const g = geldig.find((x) => x.id === id)!;
    begin(invoerVan(g) ?? LEEG);
    setGekozenId(id);
    formulier.current?.scrollIntoView({ block: "nearest" });
    formulier.current?.focus({ preventScroll: true });
  };

  const opstelling = `/coach/wedstrijden/${w.id}/${selectie.spelers.length ? "opstelling" : "selectie"}`;
  if (!basis.length && leeg && !zonderOpstelling) {
    return (
      <main className="lhv-cinhoud" id="inhoud">
        <Kop w={w} />
        <div className="lhv-leeg" style={{ padding: "var(--ruimte-7) 0" }}>
          <h2 className="lhv-leeg__titel">Wie begonnen er in de basis?</h2>
          <p className="lhv-leeg__tekst">
            {mag.selectie
              ? "Maak eerst de opstelling. Dan kloppen de wissels en de speeltijd van elke speler."
              : "Er is nog geen opstelling. Vraag de coach om die te maken, dan kloppen de wissels en de speeltijd."}
          </p>
          <div style={{ display: "flex", gap: "var(--ruimte-3)", justifyContent: "center" }}>
            {mag.selectie && (
              <Link to={opstelling} className="lhv-knop lhv-knop--primair">
                {selectie.spelers.length ? "Opstelling maken" : "Selectie kiezen"}
              </Link>
            )}
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setZonderOpstelling(true)}>
              Verder zonder opstelling
            </button>
          </div>
        </div>
      </main>
    );
  }

  const helftwoord = w.periodes === 4 ? "Kwart" : "Helft";
  const spelerkeuze = (label: string, veld: "speler" | "tweede", wie: string[] | null, mist?: string) => (
    <Spelerkeuze
      label={label}
      spelers={wie ? spelers.filter((s) => wie.includes(s.spelerId)) : spelers}
      namen={namen}
      waarde={invoer[veld]}
      bijWijzigen={(id) => {
        const nieuw = id === invoer[veld] ? "" : id;
        // Wie scoort, kan niet ook de assist geven.
        zet({ [veld]: nieuw, ...(veld === "speler" && nieuw && nieuw === invoer.tweede ? { tweede: "" } : {}) });
      }}
      fout={fout(veld)}
      leeg={mist}
    />
  );
  const naamSoort = WAT.find((x) => x.waarde === invoer.wat)!.label;

  return (
    <main className="lhv-cinhoud" id="inhoud">
      <Kop w={w}>
        <span className="lhv-zacht" role="status">
          {bezig ? "Bewaren…" : vastleggen.isError ? "Niet bewaard" : leeg ? "" : "Alles is bewaard"}
        </span>
        <button type="button" className="lhv-knop lhv-knop--primair" disabled={bezig} onClick={klaar}>
          Klaar
        </button>
      </Kop>
      <Scorebord w={w} stand={stand} />
      <div className="lhv-c2">
        <section className="lhv-cblok">
          <h2 className="lhv-kop" style={{ marginBottom: 4 }}>
            Verloop
          </h2>
          {onmogelijk.size > 0 && (
            <div className="lhv-cmelding lhv-cmelding--let" style={{ margin: "12px 0" }}>
              <IconAlertTriangle {...ICOON} />
              <span>
                {onmogelijk.size === 1 ? "Eén wissel klopt" : `${onmogelijk.size} wissels kloppen`} niet: iemand ging eruit die niet op het veld stond, of kwam erin die er al stond. Pas aan of verwijder.
              </span>
            </div>
          )}
          <Tijdlijn
            delen={echte}
            w={w}
            minuut={klok}
            fout={onmogelijk}
            actie={(r, omschrijving) => (
              <button type="button" className="lhv-cicoonknop" aria-label={`${omschrijving}, wijzigen`} aria-pressed={r.id === bewerkt} disabled={bezig} onClick={() => bewerk(r.id)}>
                <IconPencil {...ICOON} />
              </button>
            )}
          />
        </section>
        <section className="lhv-cblok" ref={formulier} tabIndex={-1} aria-label={bewerkt ? "Wijzigen" : "Toevoegen"}>
          <h2 className="lhv-kop" style={{ marginBottom: 16 }}>
            {bewerkt ? "Wijzigen" : "Toevoegen"}
          </h2>
          {inBewerking && !origineel ? (
            <div className="lhv-cform">
              <p>Deze gebeurtenis kun je hier niet wijzigen, wel verwijderen.</p>
              <Bewerkknoppen bezig={bezig} bijAnnuleren={() => begin(LEEG)} bijVerwijderen={() => setVraag("verwijderen")} />
            </div>
          ) : (
            <form
              className="lhv-cform"
              noValidate
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                void bewaar();
              }}
            >
              <Groep label="Wat gebeurde er?">
                <Segment label="Wat gebeurde er?" opties={WAT} waarde={invoer.wat} uit={bezig} bijWijzigen={(wat) => setInvoer(kiesWat(invoer, wat))} />
              </Groep>
              {invoer.wat === "doelpunt" && (
                <Groep label="Voor wie?">
                  <Segment
                    label="Voor wie?"
                    opties={[
                      { waarde: "voor", label: club },
                      { waarde: "tegen", label: w.tegenstander },
                    ]}
                    waarde={invoer.kant}
                    uit={bezig}
                    bijWijzigen={(kant) => zet({ kant, speler: "", tweede: "" })}
                  />
                </Groep>
              )}
              {invoer.wat === "kaart" && (
                <Groep label="Welke kaart?">
                  <Segment label="Welke kaart?" opties={KLEUREN} waarde={invoer.kleur} uit={bezig} bijWijzigen={(kleur) => zet({ kleur })} />
                </Groep>
              )}
              <div className={opties.length > 4 ? "lhv-cform" : "lhv-cform__rij"}>
                {opties.length > 1 && (
                  <Groep label={helftwoord}>
                    <Segment
                      label={helftwoord}
                      opties={opties.map((m) => ({ waarde: m.sleutel, label: m.label }))}
                      waarde={moment.sleutel}
                      uit={bezig}
                      bijWijzigen={(sleutel) => zet({ moment: sleutel, ...(sleutel.startsWith("rust") ? { minuut: "" } : {}) })}
                    />
                  </Groep>
                )}
                {!moment.rust && (
                  <TekstVeld
                    label={w.periodes === 1 ? "Minuut" : `Minuut in ${w.periodes === 4 ? "dit kwart" : "deze helft"}`}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={2}
                    placeholder={`1 tot ${laatste}`}
                    waarde={invoer.minuut}
                    disabled={bezig}
                    bijWijzigen={(minuut) => zet({ minuut: minuut.replace(/\D/g, "") })}
                    fout={fout("minuut")}
                  />
                )}
              </div>
              {invoer.wat === "doelpunt" && invoer.kant === "voor" && (
                <>
                  {spelerkeuze("Wie scoorde? (mag leeg blijven)", "speler", null)}
                  <KeuzeVeld
                    label="Assist (mag leeg blijven)"
                    waarde={invoer.tweede}
                    disabled={bezig}
                    opties={[{ waarde: "", label: "Kies een speler" }, ...spelers.filter((s) => s.spelerId !== invoer.speler).map((s) => ({ waarde: s.spelerId, label: namen.get(s.spelerId)! }))]}
                    bijWijzigen={(tweede) => zet({ tweede })}
                  />
                </>
              )}
              {invoer.wat === "doelpunt" && invoer.kant === "tegen" && (
                <KeuzeVeld
                  label="Eigen doelpunt van (mag leeg blijven)"
                  waarde={invoer.speler}
                  disabled={bezig}
                  opties={[{ waarde: "", label: "Geen eigen doelpunt" }, ...spelers.map((s) => ({ waarde: s.spelerId, label: namen.get(s.spelerId)! }))]}
                  bijWijzigen={(speler) => zet({ speler })}
                />
              )}
              {invoer.wat === "wissel" &&
                (!basis.length ? (
                  <p className="lhv-zacht">
                    Een wissel kan pas als de app weet wie er in de basis begonnen.{" "}
                    {mag.selectie ? (
                      <Link to={opstelling} className="lhv-knop lhv-knop--tekst">
                        Opstelling maken
                      </Link>
                    ) : (
                      "Vraag de coach om de opstelling te maken."
                    )}
                  </p>
                ) : keuzes ? (
                  <>
                    {spelerkeuze("Wie ging eruit?", "speler", keuzes.eruit)}
                    {spelerkeuze("Wie kwam erin?", "tweede", keuzes.erin, "Er stond op dat moment niemand op de bank.")}
                  </>
                ) : (
                  <p className="lhv-zacht">Vul de minuut in, dan zie je wie er op het veld stond en wie op de bank zat.</p>
                ))}
              {invoer.wat === "kaart" && spelerkeuze("Voor wie?", "speler", null)}
              {invoer.wat === "blessure" && (
                <>
                  {spelerkeuze("Wie raakte geblesseerd?", "speler", null)}
                  <p className="lhv-zacht">We leggen alleen vast wie en wanneer, niet wat er aan de hand is. Ging de speler eruit, voeg dan ook een wissel toe.</p>
                </>
              )}
              {vastleggen.error && <MeldingFout titel={foutmelding(vastleggen.error)} />}
              {!(invoer.wat === "wissel" && !basis.length) && (
                <button type="submit" className="lhv-knop lhv-knop--primair" disabled={bezig || (!!bewerkt && !anders)}>
                  {bewerkt ? (
                    "Wijziging bewaren"
                  ) : (
                    <>
                      <IconPlus {...ICOON} />
                      {naamSoort} toevoegen
                    </>
                  )}
                </button>
              )}
              {bewerkt && <Bewerkknoppen bezig={bezig} bijAnnuleren={() => begin(LEEG)} bijVerwijderen={() => setVraag("verwijderen")} />}
            </form>
          )}
          <p className="lhv-zacht" role="status" style={{ marginTop: gemeld ? 12 : 0 }}>
            {gemeld}
          </p>
        </section>
      </div>
      <Opslaanvraag gewijzigd={gewijzigd} tekst="Je hebt een gebeurtenis ingevuld en nog niet toegevoegd aan het verloop." opslaan={bewaar} />
      {vraag === "klaar" && (
        <Venster titel="Is het 0 – 0 gebleven?" bijSluiten={() => setVraag(null)} voet={<Keuze nee="Verder invullen" ja="Ja, klaar" bezig={bezig} bijNee={() => setVraag(null)} bijJa={() => void afronden()} />}>
          <p>Er staat nog niets in het verloop. De wedstrijd krijgt dan de uitslag 0 – 0. Je kunt later altijd nog iets toevoegen.</p>
        </Venster>
      )}
      {vraag === "open" && (
        <Venster
          titel={bewerkt ? "Wijziging nog bewaren?" : "Eerst nog toevoegen?"}
          bijSluiten={() => setVraag(null)}
          voet={
            <Keuze
              nee={bewerkt ? "Niet bewaren" : "Niet toevoegen"}
              ja={bewerkt ? "Bewaren" : "Toevoegen"}
              bezig={bezig}
              bijNee={() => {
                setVraag(null);
                begin(LEEG);
                setKlaarNa(true);
              }}
              bijJa={() => {
                setVraag(null);
                void bewaar().then((gelukt) => gelukt && setKlaarNa(true));
              }}
            />
          }
        >
          <p>Je hebt een gebeurtenis ingevuld die nog niet in het verloop staat.</p>
        </Venster>
      )}
      {vraag === "verwijderen" && (
        <Venster titel="Gebeurtenis verwijderen?" bijSluiten={() => setVraag(null)} voet={<Keuze nee="Niet doen" ja="Verwijderen" gevaar bezig={bezig} bijNee={() => setVraag(null)} bijJa={() => void verwijder()} />}>
          <p>De gebeurtenis verdwijnt uit het verloop. De stand en de speeltijd worden opnieuw berekend.</p>
        </Venster>
      )}
    </main>
  );
}

function Bewerkknoppen({ bezig, bijAnnuleren, bijVerwijderen }: { bezig: boolean; bijAnnuleren: () => void; bijVerwijderen: () => void }) {
  return (
    <div className="lhv-cform__rij">
      <button type="button" className="lhv-knop lhv-knop--secundair" disabled={bezig} onClick={bijAnnuleren}>
        Annuleren
      </button>
      <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={bezig} onClick={bijVerwijderen}>
        Verwijderen
      </button>
    </div>
  );
}

function Spelerkeuze({
  label,
  spelers,
  namen,
  waarde,
  bijWijzigen,
  fout,
  leeg = "Er staan nog geen spelers in dit team.",
}: {
  label: string;
  spelers: Speler[];
  namen: Map<string, string>;
  waarde: string;
  bijWijzigen: (id: string) => void;
  fout: string | undefined;
  leeg?: string | undefined;
}) {
  return (
    <Groep label={label}>
      {spelers.length ? (
        <div className="lhv-spelerkeuze" role="group" aria-label={label}>
          {spelers.map((s) => (
            <button key={s.spelerId} type="button" aria-pressed={s.spelerId === waarde} title={s.naam} onClick={() => bijWijzigen(s.spelerId)}>
              <b>{s.rugnummer ?? "–"}</b>
              {namen.get(s.spelerId)}
            </button>
          ))}
        </div>
      ) : (
        <p className="lhv-zacht">{leeg}</p>
      )}
      {fout && (
        <span className="lhv-veld__fout" role="alert">
          {fout}
        </span>
      )}
    </Groep>
  );
}
