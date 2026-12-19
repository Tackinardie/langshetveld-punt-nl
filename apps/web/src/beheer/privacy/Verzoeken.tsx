/**
 * S23 Privacyverzoeken: de lijst (open bovenaan, met de uiterste datum), een nieuw verzoek vastleggen in
 * drie stappen (01 Persoon, 02 Verzoek, 03 Uitvoeren) en een open verzoek afhandelen. Inzage, export en
 * correctie handel je af met een uitkomst; anonimiseren en verwijderen voer je uit met de naam overgetypt.
 */
import { naamKomtOvereen, PRIVACYVERZOEK_INGEDIEND_DOOR, PRIVACYVERZOEK_SOORT } from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { IconAlertTriangle, IconBell, IconCheck, IconDots, IconDownload, IconPlus, IconSearch, IconShieldLock, IconX } from "@tabler/icons-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { api, ApiFout } from "../../api/client";
import { Kaartkeuze, LaadFout, LegeStaat } from "../../componenten/blok";
import { ICOON, KeuzeVeld, MeldingFout, TekstVeld } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheerLink } from "../omgeving";
import { downloaden, useSpeler } from "../spelers/gegevens";
import { spelernaam } from "../spelers/regels";
import { Formulierkop } from "../teams/TeamFormulier";
import { usePrivacyBijgewerkt, useVerzoeken } from "./gegevens";
import { Privacykop, Privacytabs } from "./Privacy";
import {
  dagenTot,
  dagVan,
  datumKort,
  gevolgen,
  INGEDIEND_LABEL,
  isUitvoeren,
  termijnTekst,
  VERZOEK_LABEL,
  VERZOEK_UITLEG,
  type IngediendDoor,
  type PersoonGevonden,
  type Verzoek,
  type Verzoeksoort,
} from "./regels";
import { PRIVACYVERZOEK_SIGNAAL_DAGEN } from "@langshetveld/shared";

const PERSOONSOORT_LABEL = { speler: "speler", staflid: "staflid" } as const;

function Status({ v }: { v: Verzoek }) {
  if (v.status === "open") return <span className="lhv-status lhv-status--aandacht">Open</span>;
  return (
    <span>
      <span className="lhv-status lhv-status--succes">Afgehandeld</span>
      {(v.uitgevoerdDoor || v.afgehandeldOp) && (
        <span className="lhv-persoon__meta" style={{ display: "block" }}>
          {[v.uitgevoerdDoor, v.afgehandeldOp && datumKort(dagVan(new Date(v.afgehandeldOp))).replace(/ \d{4}$/, "")].filter(Boolean).join(" · ")}
        </span>
      )}
    </span>
  );
}

// --- Lijst -----------------------------------------------------------------------------------------

export function Verzoeken() {
  const q = useVerzoeken();
  const link = useBeheerLink();
  const vandaag = dagVan(new Date());
  const nieuw = (
    <Link className="lhv-knop lhv-knop--primair" to={link("/beheer/privacy/verzoeken/nieuw")}>
      <IconPlus {...ICOON} />
      Nieuw verzoek
    </Link>
  );
  return (
    <>
      <Privacykop />
      <Privacytabs />
      <div className="lhv-overzicht">
        {q.isError ? (
          <LaadFout opnieuw={() => void q.refetch()} />
        ) : !q.data ? (
          <SkeletBlok regels={6} />
        ) : q.data.items.length === 0 ? (
          <LegeStaat icoon={<IconShieldLock {...ICOON} />} titel="Nog geen privacyverzoeken" acties={nieuw}>
            Vraagt een speler, ouder of staflid om inzage, een export, een correctie of om gegevens te wissen? Leg het verzoek hier vast; het moet binnen één maand na ontvangst zijn afgehandeld.
          </LegeStaat>
        ) : (
          <>
            <div className="lhv-verzoekintro">
              <p>AVG-verzoeken van spelers, ouders of staf. Een verzoek moet binnen één maand na ontvangst zijn afgehandeld.</p>
              {nieuw}
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="lhv-tabel lhv-verzoektabel">
                <thead>
                  <tr>
                    <th>Ontvangen</th>
                    <th>Persoon</th>
                    <th>Soort</th>
                    <th>Ingediend door</th>
                    <th>Uiterste datum</th>
                    <th>Status · door</th>
                    <th>
                      <span className="lhv-visueel-verborgen">Acties</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {q.data.items.map((v) => {
                    const open = v.status === "open";
                    const krap = open && dagenTot(v.uitersteDatum, vandaag) <= PRIVACYVERZOEK_SIGNAAL_DAGEN;
                    return (
                      <tr key={v.id}>
                        <td style={{ whiteSpace: "nowrap" }}>{datumKort(v.ontvangenOp)}</td>
                        <td>
                          <b>{v.persoon.naam}</b>
                          <span className="lhv-persoon__meta" style={{ display: "block" }}>
                            {PERSOONSOORT_LABEL[v.persoon.soort]}
                          </span>
                        </td>
                        <td>{VERZOEK_LABEL[v.soort]}</td>
                        <td>{INGEDIEND_LABEL[v.ingediendDoor]}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {open ? (
                            <>
                              <b className={krap ? "lhv-tekst--aandacht" : undefined}>{datumKort(v.uitersteDatum)}</b>
                              <span className="lhv-persoon__meta" style={{ display: "block" }}>
                                {termijnTekst(v.uitersteDatum, vandaag)}
                              </span>
                            </>
                          ) : (
                            datumKort(v.uitersteDatum)
                          )}
                        </td>
                        <td>
                          <Status v={v} />
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {open ? (
                            <Link className="lhv-knop lhv-knop--primair lhv-knop--klein" to={link(`/beheer/privacy/verzoeken/${v.id}`)}>
                              Afhandelen
                            </Link>
                          ) : (
                            <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--icoon lhv-knop--kaal" knopLabel={`Acties voor het verzoek van ${v.persoon.naam}`} knop={<IconDots {...ICOON} />}>
                              {(sluit) => (
                                <>
                                  <Link role="menuitem" className="lhv-menu__item" to={link(`/beheer/privacy/verzoeken/${v.id}`)} onClick={sluit}>
                                    Bekijken
                                  </Link>
                                  <Link role="menuitem" className="lhv-menu__item" to={link(`/beheer/privacy/logboek?${v.persoon.soort}=${v.persoon.id}`)} onClick={sluit}>
                                    Logboek van deze persoon
                                  </Link>
                                </>
                              )}
                            </Keuzemenu>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="lhv-logvoet">
          <IconBell {...ICOON} size={16} />
          Vanaf {PRIVACYVERZOEK_SIGNAAL_DAGEN} dagen voor de uiterste datum staat er een signaal op Overzicht.
        </p>
      </div>
    </>
  );
}

// --- Stappen ---------------------------------------------------------------------------------------

const STAPPEN = ["Persoon", "Verzoek", "Uitvoeren"] as const;

function Stappen({ stap, naar }: { stap: 1 | 2 | 3; naar?: (s: 1 | 2) => void }) {
  return (
    <nav aria-label="Stappen">
      <ol className="lhv-stappen lhv-stappen--wizard">
        {STAPPEN.map((s, i) => {
          const n = (i + 1) as 1 | 2 | 3;
          const klaar = n < stap;
          return (
            <li key={s} style={{ display: "contents" }}>
              {i > 0 && <span className="lhv-stap__lijn" aria-hidden="true" />}
              <button
                type="button"
                className={`lhv-stap${klaar ? " lhv-stap--klaar" : ""}`}
                aria-current={n === stap ? "step" : undefined}
                disabled={!naar || n >= stap || n === 3}
                onClick={() => n < 3 && naar?.(n as 1 | 2)}
              >
                <span className="lhv-stap__nr">{klaar ? <IconCheck size={16} stroke={2} aria-hidden /> : String(n).padStart(2, "0")}</span>
                <span className="lhv-stap__tekst">{s}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// --- Nieuw verzoek: 01 Persoon en 02 Verzoek -------------------------------------------------------

function Persoonzoeker({ gekozen, bijKiezen }: { gekozen: PersoonGevonden | null; bijKiezen: (p: PersoonGevonden | null) => void }) {
  const { pad, clubId } = useClubpad();
  const [zoek, setZoek] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(zoek.trim()), 250);
    return () => clearTimeout(t);
  }, [zoek]);
  const q = useQuery({
    queryKey: ["privacypersonen", clubId, term],
    queryFn: () => api<{ items: PersoonGevonden[] }>(pad(`/privacyverzoeken/personen?zoek=${encodeURIComponent(term)}`)),
    enabled: term.length >= 2,
  });

  if (gekozen)
    return (
      <div className="lhv-gekozenpersoon">
        <span>
          <b>{gekozen.naam}</b>
          <span className="lhv-persoon__meta" style={{ display: "block" }}>
            {gekozen.toelichting}
          </span>
        </span>
        <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => bijKiezen(null)}>
          <IconX {...ICOON} />
          Andere persoon
        </button>
      </div>
    );

  return (
    <div className="lhv-persoonzoeker">
      <label className="lhv-zoekveld">
        <IconSearch {...ICOON} />
        <input
          type="search"
          autoFocus
          placeholder="Zoek een speler of staflid op naam"
          aria-label="Zoek een speler of staflid op naam"
          value={zoek}
          maxLength={80}
          onChange={(e) => setZoek(e.target.value)}
        />
      </label>
      {term.length < 2 ? (
        <p className="lhv-persoon__meta">Typ minstens twee letters. Vertrokken spelers vind je ook.</p>
      ) : q.isError ? (
        <LaadFout opnieuw={() => void q.refetch()} />
      ) : !q.data ? (
        <SkeletBlok regels={3} />
      ) : q.data.items.length === 0 ? (
        <p className="lhv-persoon__meta">Niemand gevonden voor '{term}'.</p>
      ) : (
        <ul className="lhv-persoonlijst" aria-label="Gevonden personen">
          {q.data.items.map((p) => (
            <li key={`${p.soort}-${p.id}`}>
              <button type="button" className="lhv-stafzoek__optie" onClick={() => bijKiezen(p)}>
                <span>
                  <b>{p.naam}</b>
                  <span className="lhv-persoon__meta" style={{ display: "block" }}>
                    {p.soort === "speler" ? `Speler · ${p.toelichting}` : p.toelichting}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function VerzoekNieuw() {
  const [zoekParams] = useSearchParams();
  const spelerId = zoekParams.get("speler") ?? undefined;
  const voorSpeler = useSpeler(spelerId);
  const navigate = useNavigate();
  const link = useBeheerLink();
  const { pad, clubId } = useClubpad();
  const meld = useMeldFout(["privacyverzoeken", clubId]);
  const bijgewerkt = usePrivacyBijgewerkt();
  const vandaag = dagVan(new Date());

  const [stap, setStap] = useState<1 | 2>(1);
  const [persoon, setPersoon] = useState<PersoonGevonden | null>(null);
  const [soort, setSoort] = useState<Verzoeksoort>("inzage");
  const [door, setDoor] = useState<IngediendDoor>("persoon");
  const [ontvangen, setOntvangen] = useState(vandaag);
  const [fout, setFout] = useState<ApiFout | null>(null);

  // Vanuit een speler (S15 "Privacyverzoek vastleggen"): de speler staat al klaar.
  useEffect(() => {
    const s = voorSpeler.data;
    if (s && !persoon) {
      setPersoon({ soort: "speler", id: s.id, naam: spelernaam(s), toelichting: `${s.geboortejaar}${s.status === "vertrokken" ? " · vertrokken" : ""}` });
      setStap(2);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voorSpeler.data]);

  const aanmaken = useMutation({
    mutationFn: () =>
      api<Verzoek>(pad("/privacyverzoeken"), { body: { persoonsoort: persoon!.soort, persoonId: persoon!.id, soort, ingediendDoor: door, ontvangenOp: ontvangen } }),
    onSuccess: (v) => {
      bijgewerkt();
      navigate(link(`/beheer/privacy/verzoeken/${v.id}`), { replace: true });
    },
    onError: (e) => setFout(meld(e)),
  });

  const ontvangenFout = fout?.veld("ontvangenOp") ?? (ontvangen > vandaag ? "De datum van ontvangst ligt in de toekomst" : undefined);
  const uiterste = (() => {
    const d = new Date(`${ontvangen}T12:00:00`);
    d.setMonth(d.getMonth() + 1);
    return dagVan(d);
  })();

  return (
    <div className="lhv-teamformulier lhv-verzoekformulier">
      <Onopgeslagen gewijzigd={!!persoon && !aanmaken.isPending && !aanmaken.isSuccess} />
      <Formulierkop kicker="08 · Privacy en logboek · Verzoek" titel="Nieuw privacyverzoek" terug="/beheer/privacy/verzoeken" />
      <Stappen stap={stap} naar={(s) => setStap(s)} />
      {fout && !fout.velden.length && <MeldingFout titel={fout.message} />}
      <div className="lhv-verzoekstap">
        {stap === 1 ? (
          <section className="lhv-sectie">
            <div className="lhv-sectie__kop">
              <h2 className="lhv-sectie__titel">Over wie gaat het verzoek?</h2>
            </div>
            <Persoonzoeker gekozen={persoon} bijKiezen={setPersoon} />
          </section>
        ) : (
          <>
            <section className="lhv-sectie">
              <div className="lhv-sectie__kop">
                <h2 className="lhv-sectie__titel">Wat wordt er gevraagd?</h2>
                <span className="lhv-mono lhv-sectie__extra">Over {persoon?.naam}</span>
              </div>
              <Kaartkeuze
                label="Soort verzoek"
                waarde={soort}
                bijWijzigen={setSoort}
                opties={PRIVACYVERZOEK_SOORT.map((s) => ({ waarde: s, titel: VERZOEK_LABEL[s], tekst: VERZOEK_UITLEG[s] }))}
              />
            </section>
            <div className="lhv-tweevelden">
              <KeuzeVeld
                label="Ingediend door"
                waarde={door}
                bijWijzigen={setDoor}
                opties={PRIVACYVERZOEK_INGEDIEND_DOOR.map((d) => ({ waarde: d, label: INGEDIEND_LABEL[d] }))}
              />
              <TekstVeld
                label="Ontvangen op"
                type="date"
                verplicht
                max={vandaag}
                waarde={ontvangen}
                bijWijzigen={(w) => (setOntvangen(w), setFout(null))}
                fout={ontvangenFout}
                hulp={`Uiterste datum: ${datumKort(uiterste)} (één maand na ontvangst)`}
              />
            </div>
          </>
        )}
      </div>
      <div className="lhv-balk lhv-wizardbalk">
        {stap === 2 && (
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setStap(1)}>
            Vorige
          </button>
        )}
        <span style={{ flex: 1 }} />
        {stap === 1 ? (
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={!persoon} onClick={() => setStap(2)}>
            Volgende
          </button>
        ) : (
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={!persoon || !ontvangen || !!ontvangenFout || aanmaken.isPending} onClick={() => aanmaken.mutate()}>
            Verzoek vastleggen
          </button>
        )}
      </div>
    </div>
  );
}

// --- 03 Uitvoeren ----------------------------------------------------------------------------------

function Kop({ v, titel }: { v: Verzoek; titel: string }) {
  const link = useBeheerLink();
  return (
    <div className="lhv-wizardkop" style={{ padding: 0 }}>
      <div>
        <div className="lhv-mono lhv-paginakop__kicker">08 · Privacy en logboek · Verzoek</div>
        <h1 className="lhv-paginakop__titel">{titel}</h1>
      </div>
      <span className="lhv-mono lhv-paginakop__meta">
        Ontvangen {datumKort(v.ontvangenOp).replace(/ \d{4}$/, "")} · Ingediend door {INGEDIEND_LABEL[v.ingediendDoor].toLowerCase()} · vóór {datumKort(v.uitersteDatum).replace(/ \d{4}$/, "")}
      </span>
      <span style={{ flex: 1 }} />
      <Link className="lhv-knop lhv-knop--tekst" style={{ textDecoration: "none" }} to={link("/beheer/privacy/verzoeken")}>
        <IconX {...ICOON} />
        {v.status === "open" ? "Annuleren" : "Sluiten"}
      </Link>
    </div>
  );
}

function titelVan(v: Verzoek): string {
  switch (v.soort) {
    case "inzage":
      return `Inzage voor ${v.persoon.naam}`;
    case "export":
      return `Export voor ${v.persoon.naam}`;
    case "correctie":
      return `Correctie voor ${v.persoon.naam}`;
    case "anonimiseren":
      return `${v.persoon.naam} anonimiseren`;
    case "verwijderen":
      return `${v.persoon.naam} verwijderen`;
  }
}

/** Inzage, export of correctie: de gegevens ophalen of aanpassen, daarna afhandelen met een uitkomst. */
function Afhandelen({ v, uitkomst, setUitkomst }: { v: Verzoek; uitkomst: string; setUitkomst: (u: string) => void }) {
  const { pad } = useClubpad();
  const link = useBeheerLink();
  const meld = useMeldFout();
  const toast = useToast();
  const [bezig, setBezig] = useState<string | null>(null);
  const ophalen = async (formaat: "pdf" | "json") => {
    setBezig(formaat);
    try {
      await downloaden(pad(`/privacyverzoeken/${v.id}/gegevens?formaat=${formaat}`), `gegevens-${v.persoon.naam.toLowerCase().replace(/\s+/g, "-")}.${formaat}`);
      toast(formaat === "pdf" ? "Overzicht gedownload (PDF)" : "Gegevens gedownload (JSON)");
    } catch (e) {
      meld(e);
    } finally {
      setBezig(null);
    }
  };
  const detail = v.persoon.soort === "speler" ? `/beheer/spelers/${v.persoon.id}/bewerken` : `/beheer/staf/${v.persoon.id}`;
  return (
    <>
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <h2 className="lhv-sectie__titel">{v.soort === "correctie" ? "Gegevens aanpassen" : "Gegevens ophalen"}</h2>
        </div>
        {v.soort === "correctie" ? (
          <>
            <p>Pas de gegevens aan in het detail van {v.persoon.soort === "speler" ? "de speler" : "het staflid"}. Elke wijziging komt in het logboek. Kom daarna terug om het verzoek af te handelen.</p>
            <div>
              <Link className="lhv-knop lhv-knop--secundair" to={link(detail)}>
                {v.persoon.soort === "speler" ? "Speler bewerken" : "Naar staflid"}
              </Link>
            </div>
          </>
        ) : (
          <>
            <p>
              {v.soort === "inzage"
                ? "Een leesbaar overzicht van alle gegevens die de club over deze persoon heeft. Stuur het zelf naar de aanvrager."
                : "Alle gegevens als JSON (voor een andere dienst) en als leesbaar PDF-overzicht. Stuur ze zelf naar de aanvrager."}{" "}
              Het downloaden komt in het logboek.
            </p>
            <div style={{ display: "flex", gap: "var(--ruimte-3)", flexWrap: "wrap" }}>
              <button type="button" className="lhv-knop lhv-knop--secundair" disabled={!!bezig} onClick={() => void ophalen("pdf")}>
                <IconDownload {...ICOON} />
                Overzicht (PDF)
              </button>
              {v.soort === "export" && (
                <button type="button" className="lhv-knop lhv-knop--secundair" disabled={!!bezig} onClick={() => void ophalen("json")}>
                  <IconDownload {...ICOON} />
                  Gegevens (JSON)
                </button>
              )}
            </div>
          </>
        )}
      </section>
      <TekstVeld
        label="Uitkomst"
        waarde={uitkomst}
        bijWijzigen={setUitkomst}
        maxLength={500}
        placeholder={v.soort === "correctie" ? "Bijvoorbeeld: geboortejaar aangepast" : "Bijvoorbeeld: overzicht per e-mail aan de ouder gestuurd"}
        hulp="Kort, voor het logboek. Zet hier geen persoonsgegevens in."
      />
    </>
  );
}

/** Anonimiseren of verwijderen: wat er gewist wordt en wat blijft, en de naam overtypen. */
function Uitvoeren({ v, bevestiging, setBevestiging, fout }: { v: Verzoek; bevestiging: string; setBevestiging: (b: string) => void; fout?: string | undefined }) {
  const g = gevolgen(v.soort as "anonimiseren" | "verwijderen", v.persoon.soort);
  const klopt = naamKomtOvereen(v.persoon.naam, bevestiging);
  const voornaam = v.persoon.naam.split(" ")[0];
  return (
    <>
      <div className="lhv-gevolgen">
        <div className="lhv-gevolgen__blok">
          <h2>Dit wordt gewist</h2>
          <ul>
            {g.weg.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
        <div className="lhv-gevolgen__blok">
          <h2>{v.soort === "anonimiseren" ? "Dit blijft, zonder naam" : "Dit blijft"}</h2>
          <ul>
            {g.blijft.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="lhv-melding lhv-melding--waarschuwing" role="note">
        <IconAlertTriangle {...ICOON} />
        <span>
          <b>Dit kan niet ongedaan worden gemaakt.</b>
          <br />
          Na {v.soort === "anonimiseren" ? "anonimiseren" : "verwijderen"} is {voornaam} niet meer te vinden via zoeken, filters of export. Het verzoek en de uitkomst komen in het logboek.
        </span>
      </div>
      <div style={{ maxWidth: 420 }}>
        <TekstVeld
          label="Typ de naam om te bevestigen"
          verplicht
          autoComplete="off"
          spellCheck={false}
          placeholder={v.persoon.naam}
          waarde={bevestiging}
          bijWijzigen={setBevestiging}
          fout={fout}
          hulp={bevestiging.trim() ? (klopt ? "Komt overeen" : "Komt nog niet overeen") : `Typ ${v.persoon.naam}`}
        />
      </div>
    </>
  );
}

function Afgehandeld({ v }: { v: Verzoek }) {
  const link = useBeheerLink();
  const rijen: [string, ReactNode][] = [
    ["Persoon", `${v.persoon.naam} (${PERSOONSOORT_LABEL[v.persoon.soort]})`],
    ["Soort", VERZOEK_LABEL[v.soort]],
    ["Ingediend door", INGEDIEND_LABEL[v.ingediendDoor]],
    ["Ontvangen", datumKort(v.ontvangenOp)],
    ["Afgehandeld", v.afgehandeldOp ? `${datumKort(dagVan(new Date(v.afgehandeldOp)))}${v.uitgevoerdDoor ? ` door ${v.uitgevoerdDoor}` : ""}` : "—"],
    ["Uitkomst", v.uitkomst ?? "—"],
  ];
  return (
    <section className="lhv-sectie">
      <div className="lhv-melding-ok" role="status">
        <IconCheck {...ICOON} />
        <span>Dit verzoek is afgehandeld.</span>
      </div>
      <dl className="lhv-logdetail">
        {rijen.map(([k, w]) => (
          <div key={k} style={{ display: "contents" }}>
            <dt>{k}</dt>
            <dd>{w}</dd>
          </div>
        ))}
      </dl>
      <div>
        <Link className="lhv-knop lhv-knop--secundair" to={link(`/beheer/privacy/logboek?${v.persoon.soort}=${v.persoon.id}`)}>
          Logboek van deze persoon
        </Link>
      </div>
    </section>
  );
}

export function VerzoekPagina() {
  const { verzoekId } = useParams();
  const q = useVerzoeken();
  const navigate = useNavigate();
  const link = useBeheerLink();
  const toast = useToast();
  const { pad, clubId } = useClubpad();
  const meld = useMeldFout(["privacyverzoeken", clubId]);
  const bijgewerkt = usePrivacyBijgewerkt();
  const [uitkomst, setUitkomst] = useState("");
  const [bevestiging, setBevestiging] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);

  const v = q.data?.items.find((x) => x.id === verzoekId);
  const m = useMutation({
    mutationFn: () => {
      const u = uitkomst.trim() || null;
      if (v && isUitvoeren(v.soort)) return api<Verzoek>(pad(`/privacyverzoeken/${v.id}/${v.soort}`), { body: { bevestiging, uitkomst: u } });
      return api<Verzoek>(pad(`/privacyverzoeken/${v!.id}/afhandelen`), { body: { uitkomst: u } });
    },
    onSuccess: (n) => {
      bijgewerkt();
      toast(
        n.soort === "anonimiseren" ? `${v!.persoon.naam} is geanonimiseerd` : n.soort === "verwijderen" ? `${v!.persoon.naam} is verwijderd` : "Verzoek afgehandeld",
      );
      navigate(link("/beheer/privacy/verzoeken"));
    },
    onError: (e) => setFout(meld(e)),
  });

  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={8} />;
  if (!v) return <NietGevonden />;

  const uitvoeren = isUitvoeren(v.soort);
  const klopt = naamKomtOvereen(v.persoon.naam, bevestiging);
  const open = v.status === "open";

  return (
    <div className="lhv-teamformulier lhv-verzoekformulier">
      <Onopgeslagen gewijzigd={open && (!!uitkomst.trim() || !!bevestiging.trim()) && !m.isPending && !m.isSuccess} />
      <Kop v={v} titel={titelVan(v)} />
      <Stappen stap={3} />
      {fout && !fout.velden.length && <MeldingFout titel={fout.message} />}
      <div className="lhv-verzoekstap">
        {!open ? (
          <Afgehandeld v={v} />
        ) : uitvoeren ? (
          <Uitvoeren
            v={v}
            bevestiging={bevestiging}
            setBevestiging={(b) => (setBevestiging(b), setFout(null))}
            fout={fout?.veld("bevestiging")}
          />
        ) : (
          <Afhandelen v={v} uitkomst={uitkomst} setUitkomst={setUitkomst} />
        )}
      </div>
      {open && (
        <div className="lhv-balk lhv-wizardbalk">
          <Link className="lhv-knop lhv-knop--secundair" to={link("/beheer/privacy/verzoeken")}>
            Later afhandelen
          </Link>
          <span style={{ flex: 1 }} />
          {uitvoeren ? (
            <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={!klopt || m.isPending} onClick={() => m.mutate()}>
              {v.soort === "anonimiseren" ? `${v.persoon.naam} anonimiseren` : `${v.persoon.naam} verwijderen`}
            </button>
          ) : (
            <button type="button" className="lhv-knop lhv-knop--primair" disabled={m.isPending} onClick={() => m.mutate()}>
              Afhandelen
            </button>
          )}
        </div>
      )}
    </div>
  );
}
