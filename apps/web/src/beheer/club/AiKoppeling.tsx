/**
 * S36 MCP-koppeling: aanzetten met akkoord en tweestapscode, de clubsleutel (één keer te zien), de geldigheid,
 * het niveau, vervangen en uitzetten, en de open voorstellen (S37, Voorstel.tsx).
 */
import {
  AI_AKKOORD_TEKST,
  AI_AKKOORD_VERSIE,
  AI_GELDIGHEID,
  AI_GELDIGHEID_LABEL,
  AI_GELDIGHEID_STANDAARD,
  AI_NIVEAU,
  AI_NIVEAU_LABEL,
  aiGeldigTot,
  CLUBROL_LABEL,
  type AiGeldigheid,
  type AiKoppeling,
  type AiNiveau,
  type aiSleutelGemaakt,
} from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconAlertTriangle, IconChevronRight, IconCopy, IconHistory, IconKey, IconLock, IconMail, IconPlugConnected, IconPlugConnectedX, IconRefresh } from "@tabler/icons-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { z } from "zod";
import { api, ApiFout, foutmelding } from "../../api/client";
import { LaadFout, Segment } from "../../componenten/blok";
import { Codevakken, ICOON, Vink } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { datumVoluit, gebruiktTekst, vandaagNL, voorstelTekst } from "./teksten";

type Gemaakt = z.infer<typeof aiSleutelGemaakt>;
type Open =
  | { soort: "maken"; niveau?: AiNiveau }
  | { soort: "lager" }
  | { soort: "sleutel"; sleutel: string } | { soort: "uitzetten" } | { soort: "vervalt"; dagen: AiGeldigheid; geldigTot: string };

const NIVEAUS = AI_NIVEAU.map((n) => ({ waarde: n, label: AI_NIVEAU_LABEL[n] }));
const GELDIGHEID = AI_GELDIGHEID.map((d) => ({ waarde: d, label: AI_GELDIGHEID_LABEL[d] }));

export function AiKoppelingTab() {
  const { mag } = useBeheer();
  const recht = mag("aikoppeling.beheren");
  if (recht === "niet_in_versie") return <Slot />;
  if (recht !== "ja") return <NietGevonden />;
  return <Koppeling />;
}

function Slot() {
  return (
    <section className="lhv-slotblok" style={{ marginTop: 0 }}>
      <span className="lhv-slotblok__icoon">
        <IconLock {...ICOON} size={28} />
      </span>
      <div>
        <div className="lhv-mono lhv-slotblok__kicker">Niet in deze versie · zit in Topklasse</div>
        <h2 className="lhv-slotblok__titel">MCP-koppeling zit in Topklasse</h2>
        <p className="lhv-slotblok__tekst">
          Vragen stellen en beheerwerk laten doen vanuit een AI-app, zoals Claude, hoort bij Topklasse. De huidige versie van de club staat bij Club, Gegevens.
        </p>
        <p className="lhv-slotblok__tekst lhv-slotblok__contact">
          <IconMail {...ICOON} />
          Vragen over de versie? Neem contact op met langshetveld.nl.
        </p>
      </div>
    </section>
  );
}

function Koppeling() {
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const toast = useToast();
  const sleutel = ["ai-koppeling", clubId];
  const meld = useMeldFout(sleutel);
  const [open, setOpen] = useState<Open | null>(null);
  const q = useQuery({ queryKey: sleutel, queryFn: () => api<AiKoppeling>(pad("/ai-koppeling")) });

  const verwerk = (nieuw: AiKoppeling) => {
    qc.setQueryData(sleutel, nieuw);
    void qc.invalidateQueries({ queryKey: ["overzicht", clubId] });
  };
  const wijzigen = useMutation({
    mutationFn: (p: { niveau?: AiNiveau; geldigheidDagen?: AiGeldigheid; vervaltBevestigd?: boolean }) =>
      api<AiKoppeling>(pad("/ai-koppeling"), { methode: "PATCH", body: { versie: q.data!.versie, ...p } }),
    onSuccess: (nieuw, p) => {
      verwerk(nieuw);
      setOpen(null);
      toast(p.niveau ? "De sleutel mag alleen nog lezen" : "Geldigheid opgeslagen");
    },
    onError: (e, p) => {
      if (e instanceof ApiFout && e.fout === "ai_sleutel_vervalt" && p.geldigheidDagen) return setOpen({ soort: "vervalt", dagen: p.geldigheidDagen, geldigTot: String(e.gegevens.geldigTot) });
      setOpen(null);
      meld(e);
    },
  });
  const uitzetten = useMutation({
    mutationFn: () => api<AiKoppeling>(pad("/ai-koppeling/uitzetten"), { methode: "POST" }),
    onSuccess: (nieuw) => {
      verwerk(nieuw);
      setOpen(null);
      toast("MCP-koppeling uitgezet");
    },
    onError: (e) => {
      setOpen(null);
      meld(e);
    },
  });

  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;
  const k = q.data;
  const maken = () => setOpen({ soort: "maken" });
  const aantalOpen = k.openVoorstellen.length;
  /** Terug naar Lezen geldt direct, na een vraag als er voorstellen vervallen; bewerken vraagt een nieuwe sleutel (MCP-BEH-06). */
  const kiesNiveau = (niveau: AiNiveau) => {
    if (niveau === "bewerken") setOpen({ soort: "maken", niveau });
    else if (aantalOpen) setOpen({ soort: "lager" });
    else wijzigen.mutate({ niveau });
  };
  return (
    <>
      {!k.beschikbaar && (
        <Waarschuwing titel="De MCP-koppeling is nu niet beschikbaar.">
          langshetveld.nl heeft haar uitgezet. {k.stand === "uit" ? "Aanzetten kan zolang niet." : "De clubsleutel werkt zolang niet."}
        </Waarschuwing>
      )}
      {k.stand === "uit" ? (
        <Uit beschikbaar={k.beschikbaar} bijAanzetten={maken} />
      ) : (
        <>
          {k.vervangen && (
            <div className="lhv-melding lhv-aikoppeling__banner" role="status">
              <IconAlertTriangle {...ICOON} />
              <div>
                <strong>Vervang de clubsleutel</strong>
                <span>
                  {k.vervangen.naam} is sinds {datumVoluit(k.vervangen.sinds, false)} geen {CLUBROL_LABEL[k.vervangen.rol].toLowerCase()} meer en kan de sleutel nog
                  hebben.
                </span>
              </div>
              <button type="button" className="lhv-knop lhv-knop--primair" onClick={maken} disabled={!k.beschikbaar}>
                Sleutel vervangen
              </button>
            </div>
          )}
          {k.stand === "verlopen" ? (
            <>
              <Verlopen k={k} bijMaken={maken} />
              {aantalOpen > 0 && <Voorstellen k={k} />}
            </>
          ) : (
            <Aan k={k} bijVervangen={maken} bezig={wijzigen.isPending} bijNiveau={kiesNiveau} bijGeldigheid={(geldigheidDagen) => wijzigen.mutate({ geldigheidDagen })} />
          )}
          <Voet bijUitzetten={() => setOpen({ soort: "uitzetten" })} />
        </>
      )}
      {open?.soort === "maken" && (
        <SleutelMaken
          k={k}
          startniveau={open.niveau ?? k.niveau}
          bijSluiten={() => setOpen(null)}
          bijGemaakt={(g) => {
            verwerk(g.koppeling);
            setOpen({ soort: "sleutel", sleutel: g.sleutel });
          }}
        />
      )}
      {open?.soort === "sleutel" && <SleutelKlaar k={k} sleutel={open.sleutel} bijKlaar={() => setOpen(null)} />}
      {open?.soort === "uitzetten" && (
        <Venster
          kicker="Club · MCP-koppeling"
          titel="MCP-koppeling uitzetten?"
          bijSluiten={() => setOpen(null)}
          voet={
            <>
              <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setOpen(null)}>
                Annuleren
              </button>
              <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={uitzetten.isPending} onClick={() => uitzetten.mutate()}>
                Uitzetten
              </button>
            </>
          }
        >
          <Gevolgen>
            <>
              <strong>De clubsleutel werkt direct niet meer.</strong> Zet je de koppeling later weer aan, dan maak je een nieuwe.
            </>
            {aantalOpen > 0 && <VervaltTekst n={aantalOpen} />}
            <>Gegevens die al in een AI-app staan, haal je hiermee niet terug.</>
          </Gevolgen>
        </Venster>
      )}
      {open?.soort === "lager" && (
        <Venster
          kicker="Club · MCP-koppeling"
          titel="Alleen nog lezen?"
          bijSluiten={() => setOpen(null)}
          voet={
            <>
              <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setOpen(null)}>
                Annuleren
              </button>
              <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={wijzigen.isPending} onClick={() => wijzigen.mutate({ niveau: "lezen" })}>
                Terug naar Lezen
              </button>
            </>
          }
        >
          <Gevolgen>
            <>
              <strong>De AI-app kan direct niets meer wijzigen.</strong> Weer laten bewerken vraagt een nieuwe sleutel.
            </>
            <VervaltTekst n={aantalOpen} />
          </Gevolgen>
        </Venster>
      )}
      {open?.soort === "vervalt" && (
        <Venster
          kicker="Club · MCP-koppeling"
          titel="Sleutel laten verlopen?"
          bijSluiten={() => setOpen(null)}
          voet={
            <>
              <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setOpen(null)}>
                Annuleren
              </button>
              <button
                type="button"
                className="lhv-knop lhv-knop--gevaar"
                disabled={wijzigen.isPending}
                onClick={() => wijzigen.mutate({ geldigheidDagen: open.dagen, vervaltBevestigd: true })}
              >
                Laten verlopen
              </button>
            </>
          }
        >
          <Gevolgen>
            <>
              Met {AI_GELDIGHEID_LABEL[open.dagen]} was deze sleutel al verlopen op {datumVoluit(open.geldigTot)}. <strong>Hij werkt dan direct niet meer.</strong>
            </>
            <>Daarna maak je een nieuwe sleutel en vul je die opnieuw in bij elke AI-app.</>
          </Gevolgen>
        </Venster>
      )}
    </>
  );
}

function Waarschuwing({ titel, children }: { titel: string; children: ReactNode }) {
  return (
    <div className="lhv-melding lhv-aikoppeling__let-op">
      <IconAlertTriangle {...ICOON} />
      <div>
        <strong>{titel}</strong>
        <span>{children}</span>
      </div>
    </div>
  );
}

const VervaltTekst = ({ n }: { n: number }) => <>{n === 1 ? "Het open voorstel vervalt." : `De ${n} open voorstellen vervallen.`}</>;

function Gevolgen({ children }: { children: ReactNode[] }) {
  return (
    <ul className="lhv-gevolgen">
      {children.filter(Boolean).map((c, i) => (
        <li key={i}>
          <IconAlertTriangle {...ICOON} />
          <span>{c}</span>
        </li>
      ))}
    </ul>
  );
}

function Kop({ id, titel, children }: { id: string; titel: string; children?: ReactNode }) {
  return (
    <div className="lhv-blok__kop">
      <h2 className="lhv-blok__titel" id={id}>
        {titel}
      </h2>
      {children}
    </div>
  );
}

function Uit({ beschikbaar, bijAanzetten }: { beschikbaar: boolean; bijAanzetten: () => void }) {
  return (
    <section className="lhv-aikoppeling__uit" aria-labelledby="ai-uit">
      <Kop id="ai-uit" titel="MCP-koppeling">
        <span className="lhv-status">Uit</span>
      </Kop>
      <p className="lhv-aikoppeling__inleiding">
        Stel vragen over je club en laat beheerwerk doen vanuit een AI-app, zoals Claude. Bijvoorbeeld: "Welke spelers van O9 zitten nog niet in een team?" Jij
        maakt de clubsleutel en bepaalt wie hem krijgt.
      </p>
      <div className="lhv-aikoppeling__kaarten">
        <div>
          <h3>Dit krijgt de AI-app</h3>
          <ul>
            <li>Spelers: naam, geboortejaar, geslacht, status, team, rugnummer, posities en voorkeursvoet</li>
            <li>Of een speler beschikbaar is, zonder reden</li>
            <li>Staf: naam en rollen</li>
            <li>Teams, seizoenen, trainingen, velden, Overzicht en Analyse</li>
          </ul>
        </div>
        <div>
          <h3>Dit krijgt de AI-app nooit</h3>
          <ul>
            <li>Contactpersonen en noodcontacten</li>
            <li>De reden van afwezigheid, zoals een blessure</li>
            <li>KNVB-relatienummers en foto's</li>
            <li>E-mailadressen en telefoonnummers van staf</li>
          </ul>
        </div>
      </div>
      <Waarschuwing titel="Wie de sleutel heeft, ziet de spelers van de hele club.">
        De gegevens gaan naar de aanbieder van de AI-app, mogelijk buiten de EU. De club kiest die app en is daar verantwoordelijk voor.
      </Waarschuwing>
      <div className="lhv-aikoppeling__actie">
        <button type="button" className="lhv-knop lhv-knop--primair" onClick={bijAanzetten} disabled={!beschikbaar}>
          <IconPlugConnected {...ICOON} />
          MCP-koppeling aanzetten
        </button>
        <span className="lhv-veld__hulp">Je kiest daarna wat de sleutel mag en hoe lang hij geldig is.</span>
      </div>
    </section>
  );
}

function Voorstellen({ k }: { k: AiKoppeling }) {
  const link = useBeheerLink();
  return (
    <section className="lhv-aikoppeling__voorstellen" aria-labelledby="ai-voorstellen">
      <Kop id="ai-voorstellen" titel="Open voorstellen">
        <span className="lhv-mono">{k.openVoorstellen.length}</span>
      </Kop>
      {k.openVoorstellen.length === 0 ? (
        <p className="lhv-veld__hulp">Geen open voorstellen. Grotere wijzigingen vanuit de AI-app keur je hier eerst goed.</p>
      ) : (
        <ul>
          {k.openVoorstellen.map((v) => (
            <li key={v.id}>
              <Link to={link(`/beheer/club/mcp-koppeling/voorstel/${v.id}`)}>
                <span className="lhv-stip" aria-hidden="true" />
                <span>
                  <strong>{v.titel}</strong>
                  <span>{voorstelTekst(v)}</span>
                </span>
                <IconChevronRight {...ICOON} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type AanProps = { k: AiKoppeling; bijVervangen: () => void; bijNiveau: (n: AiNiveau) => void; bijGeldigheid: (d: AiGeldigheid) => void; bezig: boolean };
function Aan({ k, bijVervangen, bijNiveau, bijGeldigheid, bezig }: AanProps) {
  const s = k.sleutel!;
  return (
    <div className="lhv-tweeblok lhv-aikoppeling__raster">
      <div className="lhv-aikoppeling__kolom">
        <section className="lhv-instelgroep" aria-labelledby="ai-sleutel">
          <Kop id="ai-sleutel" titel="Clubsleutel">
            <span className="lhv-status lhv-status--succes">Actief</span>
          </Kop>
          <div className="lhv-instelling">
            <div>
              <strong>Gemaakt door {s.gemaaktDoor}</strong>
              <p>{gebruiktTekst(s)}</p>
            </div>
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijVervangen} disabled={!k.beschikbaar}>
              <IconRefresh {...ICOON} />
              Vervangen
            </button>
          </div>
          <div className="lhv-instelling">
            <div>
              <strong>Verloopt op</strong>
              <p>Vanaf 14 dagen vooraf krijg je een signaal op Overzicht.</p>
            </div>
            <strong>{datumVoluit(s.geldigTot)}</strong>
          </div>
        </section>
        <section className="lhv-instelgroep" aria-labelledby="ai-instellingen">
          <Kop id="ai-instellingen" titel="Instellingen" />
          <div className="lhv-instelling lhv-instelling--onder">
            <div>
              <strong>Wat de sleutel mag</strong>
              <p>Terug naar Lezen geldt direct. Van Lezen naar bewerken vraagt een nieuwe sleutel.</p>
            </div>
            <Segment
              label="Wat de sleutel mag"
              opties={NIVEAUS}
              waarde={k.niveau}
              uit={bezig || (k.niveau === "lezen" && !k.beschikbaar)}
              bijWijzigen={(n) => n !== k.niveau && bijNiveau(n)}
            />
          </div>
          <div className="lhv-instelling lhv-instelling--onder">
            <div>
              <strong>Geldigheid</strong>
              <p>Korter geldt direct voor deze sleutel. Langer geldt pas voor een nieuwe.</p>
            </div>
            <Segment label="Geldigheid" opties={GELDIGHEID} waarde={k.geldigheidDagen} uit={bezig} bijWijzigen={(d) => d !== k.geldigheidDagen && bijGeldigheid(d)} />
          </div>
        </section>
      </div>
      {(k.niveau === "bewerken" || k.openVoorstellen.length > 0) && <Voorstellen k={k} />}
      <section className="lhv-aikoppeling__verbinden" aria-labelledby="ai-verbinden">
        <Kop id="ai-verbinden" titel="Verbinden" />
        <Kopieerveld label="Adres van de koppeling" waarde={k.adres} gekopieerd="Adres gekopieerd" />
        <div>
          <h3>In Claude</h3>
          <ol>
            <li>Voeg een eigen connector toe.</li>
            <li>Plak het adres en kies API-sleutel.</li>
            <li>Plak de clubsleutel.</li>
          </ol>
        </div>
        <Waarschuwing titel="Deel de sleutel alleen met wie alle spelers mag zien.">Vervang hem als iemand vertrekt.</Waarschuwing>
      </section>
    </div>
  );
}

function Verlopen({ k, bijMaken }: { k: AiKoppeling; bijMaken: () => void }) {
  return (
    <section className="lhv-instelgroep lhv-aikoppeling__uit" aria-labelledby="ai-sleutel">
      <Kop id="ai-sleutel" titel="Clubsleutel">
        <span className="lhv-status lhv-status--fout">Verlopen</span>
      </Kop>
      <div className="lhv-instelling">
        <div>
          <strong>Verlopen op {datumVoluit(k.sleutel!.geldigTot)}</strong>
          <p>AI-apps met deze sleutel hebben geen toegang meer. Maak een nieuwe sleutel en vul die daar opnieuw in.</p>
        </div>
        <button type="button" className="lhv-knop lhv-knop--primair" onClick={bijMaken} disabled={!k.beschikbaar}>
          <IconKey {...ICOON} />
          Nieuwe sleutel maken
        </button>
      </div>
    </section>
  );
}

function Voet({ bijUitzetten }: { bijUitzetten: () => void }) {
  const link = useBeheerLink();
  return (
    <div className="lhv-aikoppeling__voet">
      <span>
        <IconHistory {...ICOON} size={16} />
        <span>
          Wat de AI-app leest en wijzigt, staat in het <Link to={link("/beheer/privacy/logboek?kanaal=ai_koppeling")}>logboek</Link>.
        </span>
      </span>
      <button type="button" className="lhv-knop lhv-knop--gevaar" onClick={bijUitzetten}>
        <IconPlugConnectedX {...ICOON} />
        MCP-koppeling uitzetten
      </button>
    </div>
  );
}

function Kopieerveld({ label, waarde, gekopieerd }: { label: string; waarde: string; gekopieerd: string }) {
  const toast = useToast();
  const kopieer = async () => {
    try {
      await navigator.clipboard.writeText(waarde);
      toast(gekopieerd);
    } catch {
      toast("Kopiëren lukte niet. Selecteer de tekst en kopieer hem zelf.", "fout");
    }
  };
  return (
    <div className="lhv-kopieerveld">
      <span className="lhv-veld__label">{label}</span>
      <div className="lhv-kopieerveld__vak">
        <code>{waarde}</code>
        <button type="button" className="lhv-knop lhv-knop--tekst" onClick={() => void kopieer()} aria-label={`${label} kopiëren`}>
          <IconCopy {...ICOON} />
          Kopiëren
        </button>
      </div>
    </div>
  );
}

/** Aanzetten, een nieuwe sleutel na verlopen, en vervangen: steeds met een code uit de authenticator-app (MCP-SLE-03). */
function SleutelMaken({ k, startniveau, bijSluiten, bijGemaakt }: { k: AiKoppeling; startniveau: AiNiveau; bijSluiten: () => void; bijGemaakt: (g: Gemaakt) => void }) {
  const { pad } = useClubpad();
  const [niveau, setNiveau] = useState<AiNiveau>(k.stand === "uit" ? "lezen" : startniveau);
  const [dagen, setDagen] = useState<AiGeldigheid>(k.stand === "uit" ? AI_GELDIGHEID_STANDAARD : k.geldigheidDagen);
  const [akkoord, setAkkoord] = useState(false);
  const [code, setCode] = useState("");
  const [poging, setPoging] = useState(0);
  const [fout, setFout] = useState<string | null>(null);
  const aanzetten = k.stand === "uit";
  const vervangen = k.stand === "actief";
  const maken = useMutation({
    mutationFn: () =>
      api<Gemaakt>(pad("/ai-koppeling/sleutel"), {
        methode: "POST",
        body: { niveau, geldigheidDagen: dagen, code, ...(aanzetten ? { akkoord: AI_AKKOORD_VERSIE } : {}) },
      }),
    // De sleutel staat in het antwoord: niet langer bewaren dan nodig.
    gcTime: 0,
    onSuccess: bijGemaakt,
    onError: (e) => {
      setFout(e instanceof ApiFout ? (e.velden[0]?.melding ?? foutmelding(e)) : "Er ging iets mis. Probeer het opnieuw.");
      // Een code werkt één keer: lege vakken voor een nieuwe.
      setCode("");
      setPoging((n) => n + 1);
    },
  });
  const kanMaken = code.length === 6 && (!aanzetten || akkoord) && !maken.isPending;
  const tot = datumVoluit(aiGeldigTot(vandaagNL(), dagen));
  return (
    <Venster
      kicker="Club · MCP-koppeling"
      titel={vervangen ? "Sleutel vervangen?" : "Clubsleutel maken"}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={!kanMaken} onClick={() => maken.mutate()}>
            {vervangen ? "Sleutel vervangen" : aanzetten ? "Aanzetten en sleutel maken" : "Sleutel maken"}
          </button>
        </>
      }
    >
      {vervangen && (
        <Gevolgen>
          <>
            <strong>De oude sleutel werkt direct niet meer</strong>, voor iedereen die hem gebruikt.
          </>
          <>Vul de nieuwe sleutel opnieuw in bij elke AI-app die hem nodig heeft. In Claude verwijder je de connector en voeg je hem opnieuw toe.</>
          {k.openVoorstellen.length > 0 && <VervaltTekst n={k.openVoorstellen.length} />}
        </Gevolgen>
      )}
      <div className="lhv-aikoppeling__veld">
        <span className="lhv-veld__label">Wat mag de sleutel?</span>
        <Segment label="Wat mag de sleutel?" opties={NIVEAUS} waarde={niveau} bijWijzigen={setNiveau} />
        <span className="lhv-veld__hulp">
          {niveau === "lezen"
            ? "Bewerken kan later ook, met een nieuwe sleutel."
            : "De AI-app wijzigt dan ook gegevens. Grotere wijzigingen keur je eerst goed in de beheermodule."}
        </span>
      </div>
      <div className="lhv-aikoppeling__veld">
        <span className="lhv-veld__label">Hoe lang is hij geldig?</span>
        <Segment label="Hoe lang is hij geldig?" opties={GELDIGHEID} waarde={dagen} bijWijzigen={setDagen} />
        <span className="lhv-veld__hulp">Tot en met {tot}. Hoe korter, hoe kleiner het risico als de sleutel in verkeerde handen komt.</span>
      </div>
      {aanzetten && (
        <Vink aan={akkoord} bijWijzigen={setAkkoord}>
          {AI_AKKOORD_TEKST}
        </Vink>
      )}
      <div className="lhv-aikoppeling__veld">
        <span className="lhv-veld__label">
          Code uit je authenticator-app <b>*</b>
        </span>
        <Codevakken
          key={poging}
          label="Code uit je authenticator-app"
          uit={maken.isPending}
          bijWijzigen={(c) => {
            setCode(c);
            if (c) setFout(null);
          }}
        />
        {fout && (
          <span className="lhv-aikoppeling__fout" role="alert">
            {fout}
          </span>
        )}
      </div>
    </Venster>
  );
}

/** De sleutel, één keer te zien (MCP-SLE-02). Escape en klikken naast het venster sluiten niet: dan is hij weg. */
function SleutelKlaar({ k, sleutel, bijKlaar }: { k: AiKoppeling; sleutel: string; bijKlaar: () => void }) {
  return (
    <Venster
      kicker="Club · MCP-koppeling"
      titel="Je clubsleutel is klaar"
      bijSluiten={() => undefined}
      voet={
        <button type="button" className="lhv-knop lhv-knop--primair" onClick={bijKlaar}>
          Klaar, ik heb hem gekopieerd
        </button>
      }
    >
      <Waarschuwing titel="Je ziet deze sleutel maar één keer.">Kopieer hem nu. Ben je hem kwijt, dan maak je een nieuwe.</Waarschuwing>
      <Kopieerveld label={`Clubsleutel · ${AI_NIVEAU_LABEL[k.niveau]} · t/m ${datumVoluit(k.sleutel!.geldigTot)}`} waarde={sleutel} gekopieerd="Clubsleutel gekopieerd" />
      <Kopieerveld label="Adres van de koppeling" waarde={k.adres} gekopieerd="Adres gekopieerd" />
      <div className="lhv-hint">
        <IconMail {...ICOON} />
        <span>Alle clubbeheerders krijgen een e-mail dat er een nieuwe sleutel is, zonder de sleutel zelf.</span>
      </div>
    </Venster>
  );
}
