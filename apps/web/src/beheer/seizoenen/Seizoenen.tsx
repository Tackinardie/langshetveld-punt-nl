/**
 * S09 Seizoenen: alle seizoenen van de club met status en aantallen, de tijdlijn, einddatum wijzigen,
 * activeren (met de gevolgen en, vóór de startdatum, een extra bevestiging) en verwijderen.
 */
import type { activerenGevolgen, seizoenActiverenAntwoord, SeizoenenAntwoord, SeizoenOverzicht } from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconAlertTriangle, IconArrowRight, IconCalendarEvent, IconCalendarCheck, IconDots, IconEye, IconLock, IconPlayerPlay, IconPlus, IconTrash, IconUsers } from "@tabler/icons-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { Hint } from "../../componenten/blok";
import { ICOON, TekstVeld, Vink } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { signaaltekst } from "../overzicht/Overzicht";
import { useClubpad, useMeldFout } from "../gegevens";
import { SEIZOEN_STATUS_KLASSE, SEIZOEN_STATUS_LABEL, useBeheer } from "../omgeving";
import { korteDatum, langeDatum, startTekst, statusTelling, tijdlijnSeizoenen, vandaagPositie } from "./regels";

type Gevolgen = z.infer<typeof activerenGevolgen>;
type SeizoenActiverenAntwoord = z.infer<typeof seizoenActiverenAntwoord>;

const KAART_KLASSE = { actief: " lhv-seizoen--actief", in_voorbereiding: " lhv-seizoen--voorbereiding", afgesloten: " lhv-seizoen--afgesloten" } as const;

const vandaag = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** De gevolgen van activeren; ook voor de regel onder een seizoen in voorbereiding. */
function useGevolgen(s: SeizoenOverzicht | null) {
  const { pad, clubId } = useClubpad();
  return useQuery({
    queryKey: ["activeren", clubId, s?.id],
    queryFn: () => api<Gevolgen>(pad(`/seizoenen/${s!.id}/activeren`)),
    enabled: !!s && s.status === "in_voorbereiding",
  });
}

/** Het seizoen bekijken: de seizoenkiezer op dat seizoen zetten (V5) en naar Overzicht. */
function useBekijken() {
  const navigate = useNavigate();
  return (s: SeizoenOverzicht) => navigate(s.status === "actief" ? "/beheer" : `/beheer?seizoen=${encodeURIComponent(s.naam)}`);
}

export function Seizoenen() {
  const { clubId } = useClubpad();
  const { seizoenen } = useBeheer();
  const navigate = useNavigate();
  const bekijken = useBekijken();
  // Dezelfde gegevens als de seizoenkiezer; hier ook het concept van de wizard.
  const q = useQuery({ queryKey: ["seizoenen", clubId], queryFn: () => api<SeizoenenAntwoord>(`/v1/clubs/${clubId}/seizoenen`) });
  const [einddatum, setEinddatum] = useState<SeizoenOverzicht | null>(null);
  const [activeren, setActiveren] = useState<SeizoenOverzicht | null>(null);
  const [verwijderen, setVerwijderen] = useState<SeizoenOverzicht | null>(null);

  const items = q.data?.items ?? seizoenen;
  const voorbereiding = items.find((s) => s.status === "in_voorbereiding") ?? null;
  const concept = q.data?.concept ?? null;
  const lijn = tijdlijnSeizoenen(items);
  const nu = vandaag();
  const positie = vandaagPositie(lijn, nu);

  const kopknop = concept ? (
    <button type="button" className="lhv-knop lhv-knop--primair lhv-paginakop__actie" onClick={() => navigate("/beheer/seizoenen/nieuw")}>
      <IconArrowRight {...ICOON} />
      Verder met voorbereiden
    </button>
  ) : voorbereiding ? (
    <button type="button" className="lhv-knop lhv-knop--primair lhv-paginakop__actie" onClick={() => bekijken(voorbereiding)}>
      <IconArrowRight {...ICOON} />
      Verder met voorbereiden
    </button>
  ) : (
    <button type="button" className="lhv-knop lhv-knop--primair lhv-paginakop__actie" onClick={() => navigate("/beheer/seizoenen/nieuw")}>
      <IconPlus {...ICOON} />
      Nieuw seizoen
    </button>
  );

  return (
    <>
      <div className="lhv-paginakop lhv-paginakop--compact">
        <div>
          <div className="lhv-mono lhv-paginakop__kicker">05 · Seizoenen</div>
          <h1 className="lhv-paginakop__titel">Seizoenen</h1>
        </div>
        <span className="lhv-mono lhv-paginakop__meta">{statusTelling(items)}</span>
        {kopknop}
      </div>
      <div className="lhv-overzicht">
        {lijn.length > 0 && (
          <div className="lhv-tijdlijn" style={{ gridTemplateColumns: `repeat(${lijn.length}, minmax(0, 1fr))` }} aria-hidden="true">
            {lijn.map((s) => (
              <div
                key={s.id}
                className={`lhv-tijdlijn__deel${s.status === "actief" ? " lhv-tijdlijn__deel--actief" : s.status === "in_voorbereiding" ? " lhv-tijdlijn__deel--voorbereiding" : ""}`}
              >
                {s.naam}
                {s.status !== "afgesloten" && ` · ${SEIZOEN_STATUS_LABEL[s.status].toLowerCase()}`}
              </div>
            ))}
            {positie !== null && (
              <div className="lhv-tijdlijn__nu" style={{ left: `${positie}%` }}>
                <span style={positie > 75 ? { left: "auto", right: 6 } : undefined}>Vandaag · {korteDatum(nu)}</span>
              </div>
            )}
          </div>
        )}
        {q.isError && !q.data ? null : !q.data && items.length === 0 ? (
          <SkeletBlok regels={6} />
        ) : (
          <div className="lhv-seizoenen">
            {items.map((s) => (
              <Seizoenkaart
                key={s.id}
                s={s}
                bekijken={() => bekijken(s)}
                einddatum={() => setEinddatum(s)}
                activeren={() => setActiveren(s)}
                verwijderen={() => setVerwijderen(s)}
              />
            ))}
          </div>
        )}
        {items.length === 1 ? (
          <>
            <Hint>Bereid het volgende seizoen voor vanaf het voorjaar.</Hint>
            {!voorbereiding && <ZoWerktHet />}
          </>
        ) : (
          <Hint>Er is altijd één actief seizoen. Een afgesloten seizoen is alleen-lezen; heropenen kan alleen via support.</Hint>
        )}
      </div>
      {einddatum && <EinddatumWijzigen s={einddatum} bijSluiten={() => setEinddatum(null)} />}
      {activeren && <Activeren s={activeren} bijSluiten={() => setActiveren(null)} />}
      {verwijderen && <Verwijderen s={verwijderen} bijSluiten={() => setVerwijderen(null)} />}
    </>
  );
}

function Seizoenkaart({
  s,
  bekijken,
  einddatum,
  activeren,
  verwijderen,
}: {
  s: SeizoenOverzicht;
  bekijken: () => void;
  einddatum: () => void;
  activeren: () => void;
  verwijderen: () => void;
}) {
  const gevolgen = useGevolgen(s);
  const g = gevolgen.data;
  const open = s.status !== "afgesloten";
  return (
    <article className={`lhv-seizoen${KAART_KLASSE[s.status]}`} aria-label={`Seizoen ${s.naam}, ${SEIZOEN_STATUS_LABEL[s.status].toLowerCase()}`}>
      <div>
        <div className="lhv-seizoen__kop">
          <h2 className="lhv-seizoen__naam">{s.naam}</h2>
        </div>
        <div className="lhv-seizoen__periode">
          {korteDatum(s.startdatum)} – {korteDatum(s.einddatum)}
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-6)", flexWrap: "wrap" }}>
        <span className={`lhv-status${SEIZOEN_STATUS_KLASSE[s.status]}`}>{SEIZOEN_STATUS_LABEL[s.status]}</span>
        {s.aantallen && (
          <div className="lhv-seizoen__tellers">
            {(
              [
                [s.aantallen.teams, "Teams"],
                [s.aantallen.spelers, "Spelers"],
                [s.aantallen.staf, "Staf"],
              ] as const
            ).map(([n, label]) => (
              <div key={label} className="lhv-seizoen__teller">
                <strong>{n}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="lhv-seizoen__acties">
        <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={bekijken}>
          <IconEye {...ICOON} />
          Bekijken
        </button>
        {s.status === "in_voorbereiding" && (
          <button type="button" className="lhv-knop lhv-knop--primair lhv-knop--klein" onClick={activeren}>
            Activeren
          </button>
        )}
        <Keuzemenu
          rechts
          knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon"
          knopLabel={`Acties voor ${s.naam}`}
          knop={<IconDots {...ICOON} />}
        >
          {(sluit) => (
            <>
              <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), bekijken())}>
                <IconEye {...ICOON} />
                Bekijken
              </button>
              {open && (
                <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), einddatum())}>
                  <IconCalendarEvent {...ICOON} />
                  Einddatum wijzigen
                </button>
              )}
              {s.status === "in_voorbereiding" && (
                <>
                  <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), activeren())}>
                    <IconPlayerPlay {...ICOON} />
                    Activeren
                  </button>
                  <div className="lhv-menu__scheiding" />
                  <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), verwijderen())}>
                    <IconTrash {...ICOON} />
                    Verwijderen
                  </button>
                </>
              )}
            </>
          )}
        </Keuzemenu>
      </div>
      {g && (
        <div className="lhv-seizoen__extra">
          <span className={g.dagenTotStart > 0 ? "lhv-signaaltekst" : undefined}>{startTekst(g.dagenTotStart)}</span>
          {g.signalen
            .filter((x) => x.ernst === "aandacht")
            .slice(0, 3)
            .map((x) => (
              <span key={x.soort} style={{ color: "var(--inkt-zacht)" }}>
                · {x.aantal} {signaaltekst(x)}
              </span>
            ))}
        </div>
      )}
    </article>
  );
}

/** Bij één seizoen: hoe de wizard werkt (S09, ontwerp "Eén seizoen"). */
function ZoWerktHet() {
  const stappen = [
    ["Seizoen", "Datums en spelvormen"],
    ["Teams", "Doorschuiven, behouden of niet meenemen"],
    ["Spelers", "Vaste spelers gaan mee met hun team"],
    ["Staf", "Kies per team wie blijft"],
    ["Controle", "Pas bij activeren ziet de staf het nieuwe seizoen"],
  ];
  return (
    <section style={{ maxWidth: 760 }}>
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel">Zo werkt een nieuw seizoen</h2>
        <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
          Ongeveer 15 minuten
        </span>
      </div>
      <ol className="lhv-zowerkt">
        {stappen.map(([titel, tekst], i) => (
          <li key={titel}>
            <span className="lhv-stap__nr">{String(i + 1).padStart(2, "0")}</span>
            <strong>{titel}</strong>
            <span>{tekst}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function EinddatumWijzigen({ s, bijSluiten }: { s: SeizoenOverzicht; bijSluiten: () => void }) {
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const toast = useToast();
  const meld = useMeldFout(["seizoenen", clubId]);
  const [datum, setDatum] = useState(s.einddatum);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const opslaan = useMutation({
    mutationFn: () => api<SeizoenOverzicht>(pad(`/seizoenen/${s.id}`), { methode: "PATCH", body: { versie: s.versie, einddatum: datum } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["seizoenen", clubId] });
      toast(`Einddatum van ${s.naam} gewijzigd naar ${langeDatum(datum)}`);
      bijSluiten();
    },
    onError: (e) => setFout(meld(e)),
  });
  return (
    <Venster
      kicker={`Seizoen ${s.naam}`}
      titel="Einddatum wijzigen"
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={opslaan.isPending || !datum} onClick={() => opslaan.mutate()}>
            Opslaan
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        {s.naam} loopt vanaf {langeDatum(s.startdatum)}. Het volgende seizoen mag niet overlappen.
      </p>
      <TekstVeld label="Einddatum" type="date" verplicht waarde={datum} bijWijzigen={setDatum} min={s.startdatum} fout={fout?.veld("einddatum")} />
    </Venster>
  );
}

function Activeren({ s, bijSluiten }: { s: SeizoenOverzicht; bijSluiten: () => void }) {
  const { pad } = useClubpad();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const meld = useMeldFout();
  const q = useGevolgen(s);
  const [toch, setToch] = useState(false);
  const activeren = useMutation({
    mutationFn: () => api<SeizoenActiverenAntwoord>(pad(`/seizoenen/${s.id}/activeren`), { body: { voorStartdatumBevestigd: toch } }),
    onSuccess: (a) => {
      // Na activeren tonen alle schermen het nieuwe seizoen: alles opnieuw ophalen.
      void qc.invalidateQueries();
      toast(
        a.uitnodigingenVerstuurd > 0
          ? `${a.seizoen.naam} is nu het actieve seizoen. ${a.uitnodigingenVerstuurd} ${a.uitnodigingenVerstuurd === 1 ? "uitnodiging" : "uitnodigingen"} verstuurd.`
          : `${a.seizoen.naam} is nu het actieve seizoen.`,
      );
      bijSluiten();
      navigate("/beheer/seizoenen", { replace: true });
    },
    onError: meld,
  });
  const g = q.data;
  const voorStart = !!g && g.dagenTotStart > 0;
  const open = g?.signalen.filter((x) => x.ernst === "aandacht") ?? [];
  return (
    <Venster
      kicker="Seizoenen · Activeren"
      titel={`${s.naam} activeren?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={!g || (voorStart && !toch) || activeren.isPending} onClick={() => activeren.mutate()}>
            Seizoen activeren
          </button>
        </>
      }
    >
      {!g ? (
        <SkeletBlok regels={4} />
      ) : (
        <>
          <ul className="lhv-gevolgen">
            {g.vorig && (
              <li>
                <IconLock {...ICOON} />
                <span>Seizoen {g.vorig.naam} wordt afgesloten en alleen-lezen. Er verandert niets aan de gegevens.</span>
              </li>
            )}
            <li>
              <IconCalendarCheck {...ICOON} />
              <span>
                {s.naam} wordt het actieve seizoen, met {g.aantallen.teams} {g.aantallen.teams === 1 ? "team" : "teams"}, {g.aantallen.spelers}{" "}
                {g.aantallen.spelers === 1 ? "speler" : "spelers"} en {g.aantallen.staf} {g.aantallen.staf === 1 ? "staflid" : "stafleden"}.
              </span>
            </li>
            <li>
              <IconUsers {...ICOON} />
              <span>
                Staf ziet vanaf nu de nieuwe teams.
                {g.uitnodigingen > 0 && ` ${g.uitnodigingen} ${g.uitnodigingen === 1 ? "uitnodiging wordt" : "uitnodigingen worden"} nu verstuurd.`}
              </span>
            </li>
          </ul>
          {voorStart && (
            <div className="lhv-letop" style={{ flexDirection: "column" }}>
              <div style={{ display: "flex", gap: "var(--ruimte-3)", alignItems: "center" }}>
                <IconAlertTriangle {...ICOON} />
                <strong>
                  De startdatum is {langeDatum(g.seizoen.startdatum)}, over {g.dagenTotStart} {g.dagenTotStart === 1 ? "dag" : "dagen"}.
                </strong>
              </div>
              <Vink aan={toch} bijWijzigen={setToch}>
                Ik wil {s.naam} toch nu activeren
              </Vink>
            </div>
          )}
          {open.length > 0 && (
            <p style={{ margin: 0, fontSize: 14, color: "var(--inkt-zacht)" }}>
              Nog openstaande signalen: {open.map((x) => `${x.aantal} ${signaaltekst(x)}`).join(", ")}. Die kun je ook na activeren oplossen.
            </p>
          )}
        </>
      )}
    </Venster>
  );
}

function Verwijderen({ s, bijSluiten }: { s: SeizoenOverzicht; bijSluiten: () => void }) {
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const meld = useMeldFout(["seizoenen", clubId]);
  const verwijderen = useMutation({
    mutationFn: () => api<null>(pad(`/seizoenen/${s.id}`), { methode: "DELETE" }),
    onSuccess: () => {
      // Eerst uit de lijst halen, zodat de kaart verdwijnt en zijn gegevens niet opnieuw ophaalt.
      qc.setQueryData<SeizoenenAntwoord>(["seizoenen", clubId], (oud) => (oud ? { ...oud, items: oud.items.filter((x) => x.id !== s.id) } : oud));
      qc.removeQueries({ queryKey: ["activeren", clubId, s.id] });
      void qc.invalidateQueries({ predicate: (q) => !(q.queryKey[0] === "activeren" && q.queryKey[2] === s.id) });
      toast(`Seizoen ${s.naam} verwijderd`);
      bijSluiten();
      // Stond de seizoenkiezer op dit seizoen, dan terug naar het actieve (V5).
      navigate("/beheer/seizoenen", { replace: true });
    },
    onError: meld,
  });
  return (
    <Venster
      kicker="Seizoenen · Verwijderen"
      titel={`${s.naam} verwijderen?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={verwijderen.isPending} onClick={() => verwijderen.mutate()}>
            Seizoen verwijderen
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        De teams, de indeling van spelers en staf en de geplande uitnodigingen van {s.naam} gaan mee weg. Stafleden die alleen voor dit seizoen zijn
        uitgenodigd, worden ook verwijderd. Dit kan niet ongedaan worden gemaakt.
      </p>
    </Venster>
  );
}
