/** C08 Trainingskalender: een maand met trainingen en wedstrijden, met de gekozen dag ernaast. */
import type { TrainingAntwoord, WedstrijdAntwoord } from "@langshetveld/shared";
import { IconCalendarOff, IconChevronLeft, IconChevronRight, IconLock, IconPencil, IconPlus, IconRefresh, IconUsers } from "@tabler/icons-react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Outlet, useSearchParams } from "react-router";
import { api, foutmelding, type ApiFout } from "../../api/client";
import { ICOON, MeldingFout } from "../../componenten/formulier";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useCoach } from "../omgeving";
import { Laadmelding } from "../Shell";
import { dagkort, datum as datumtekst, isJa, klok, lokaal } from "../start/regels";
import { useClubpad, useWedstrijden } from "../wedstrijden/gegevens";
import { Keuze } from "../wedstrijden/WedstrijdPaneel";
import { useTrainingen, useVerversTraining } from "./gegevens";
import { agenda, dagInMaand, dagnaam, kortTegenstander, maandrooster, nogInvullen, schuifMaand, standaarddag, veldVan, type Dag } from "./regels";

const KOPPEN = ["ma", "di", "wo", "do", "vr", "za", "zo"];
const GELDIG = /^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$/;
const maandnaam = (maand: string) => {
  const t = new Date(`${maand}-01T12:00:00Z`).toLocaleDateString("nl-NL", { month: "long", year: "numeric", timeZone: "UTC" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const LEEG: Dag = { trainingen: [], wedstrijden: [] };

export function Kalender() {
  const { mag } = useCoach();
  const nu = Date.now();
  const vandaag = lokaal(nu).slice(0, 10);
  // De gekozen dag staat in het adres ("2026-10-12"), zodat je er na de aanwezigheid weer op uitkomt.
  // Na het bladeren staat er alleen een maand; dan kiest het scherm de eerste dag waarop iets te doen is.
  const [zoek, setZoek] = useSearchParams();
  const adres = zoek.get("dag");
  const plek = adres && GELDIG.test(adres) ? adres : null;
  const maand = (plek ?? vandaag).slice(0, 7);
  const rooster = maandrooster(maand);
  const trainingen = useTrainingen(rooster[0]!, rooster.at(-1)!);
  const wedstrijden = useWedstrijden();
  const kies = (dag: string) => setZoek({ dag }, { replace: true });

  const vragen = [trainingen, wedstrijden];
  if (vragen.some((v) => v.isError && !v.data)) {
    return (
      <main className="lhv-cinhoud" id="inhoud">
        <Laadmelding opnieuw={() => vragen.forEach((v) => v.isError && void v.refetch())} />
      </main>
    );
  }
  const laden = !trainingen.data || !wedstrijden.data;
  const dagen = laden ? new Map<string, Dag>() : agenda(trainingen.data.items, wedstrijden.data.items);
  const dag = plek?.length === 10 ? plek : plek ? dagInMaand(dagen, maand) : standaarddag(dagen, vandaag);
  const plannen = mag("training.beheren");

  return (
    <>
      <main className="lhv-cinhoud" id="inhoud" aria-busy={laden || trainingen.isPlaceholderData || undefined}>
        <div className="lhv-ckop">
          <h1 className="lhv-kop">Trainingen</h1>
          <div className="lhv-ckop__acties">
            <div className="lhv-cmaand">
              <button type="button" className="lhv-cicoonknop" aria-label="Vorige maand" onClick={() => kies(schuifMaand(maand, -1))}>
                <IconChevronLeft {...ICOON} size={24} />
              </button>
              <b aria-live="polite">{maandnaam(maand)}</b>
              <button type="button" className="lhv-cicoonknop" aria-label="Volgende maand" onClick={() => kies(schuifMaand(maand, 1))}>
                <IconChevronRight {...ICOON} size={24} />
              </button>
            </div>
            {isJa(plannen) && (
              <Link to={`/coach/trainingen/nieuw?dag=${dag}`} className="lhv-knop lhv-knop--primair">
                <IconPlus {...ICOON} />
                Training toevoegen
              </Link>
            )}
          </div>
        </div>
        {laden ? (
          <div className="lhv-c2 lhv-c2--zij" aria-label="Laden">
            <div className="lhv-cskelet" style={{ height: 526 }} />
            <div className="lhv-cskelet" style={{ height: 420 }} />
          </div>
        ) : (
          <div className="lhv-c2 lhv-c2--zij">
            <div className="lhv-kal" role="group" aria-label={maandnaam(maand)}>
              {KOPPEN.map((k) => (
                <div key={k} className="lhv-kal__kop" aria-hidden="true">
                  {k}
                </div>
              ))}
              {rooster.map((d) => (
                <Vak key={d} datum={d} dag={dagen.get(d) ?? LEEG} buiten={!d.startsWith(maand)} vandaag={d === vandaag} gekozen={d === dag} nu={nu} bijKiezen={() => kies(d)} />
              ))}
            </div>
            <Dagdetail key={dag} datum={dag} dag={dagen.get(dag) ?? LEEG} nu={nu} />
          </div>
        )}
      </main>
      <Outlet />
    </>
  );
}

function Vak({ datum, dag, buiten, vandaag, gekozen, nu, bijKiezen }: { datum: string; dag: Dag; buiten: boolean; vandaag: boolean; gekozen: boolean; nu: number; bijKiezen: () => void }) {
  const weg = (x: { status: string }) => (x.status === "afgelast" ? ", afgelast" : "");
  const label = [
    `${dagnaam(datum)} ${datumtekst(datum)}${vandaag ? ", vandaag" : ""}`,
    ...dag.trainingen.map((t) => `training ${t.begintijd}${weg(t)}${nogInvullen(t, nu) ? ", aanwezigheid nog invullen" : ""}`),
    ...dag.wedstrijden.map((w) => `wedstrijd ${w.tegenstander}${weg(w)}`),
  ].join(", ");
  return (
    <button
      type="button"
      className={`lhv-kal__dag${buiten ? " lhv-kal__dag--buiten" : ""}${vandaag ? " lhv-kal__dag--vandaag" : ""}`}
      aria-pressed={gekozen}
      aria-label={label}
      onClick={bijKiezen}
    >
      <b>{Number(datum.slice(8))}</b>
      {dag.trainingen.map((t) => (
        <span key={t.id} className={`lhv-kal__item${t.status === "afgelast" ? " lhv-kal__item--weg" : ""}`}>
          {t.begintijd}
        </span>
      ))}
      {dag.wedstrijden.map((w) => (
        <span key={w.id} className={`lhv-kal__item ${w.status === "afgelast" ? "lhv-kal__item--weg" : "lhv-kal__item--w"}`}>
          {kortTegenstander(w.tegenstander)}
        </span>
      ))}
    </button>
  );
}

function Dagdetail({ datum, dag, nu }: { datum: string; dag: Dag; nu: number }) {
  const { mag } = useCoach();
  const plannen = mag("training.beheren");
  return (
    <section className="lhv-cblok" aria-label={`${dagnaam(datum)} ${datumtekst(datum)}`}>
      <h2 className="lhv-kop" style={{ fontSize: 32, marginBottom: 16 }}>
        {dagkort(datum)} {datumtekst(datum)}
      </h2>
      {dag.trainingen.map((t) => (
        <Trainingsdeel key={t.id} t={t} nu={nu} />
      ))}
      {dag.wedstrijden.map((w) => (
        <Wedstrijddeel key={w.id} w={w} />
      ))}
      {!dag.trainingen.length && !dag.wedstrijden.length && <p className="lhv-zacht">Geen training of wedstrijd op deze dag.</p>}
      {plannen === "niet_in_versie" && (
        <div className="lhv-slot" style={{ marginTop: 24, background: "none" }}>
          <IconLock {...ICOON} size={24} />
          <div>
            <span className="lhv-versielabel">Selectie</span>
            <p className="lhv-slot__titel">Trainingen plannen zit niet in jullie versie</p>
            <p className="lhv-slot__tekst">Met Selectie voeg je trainingen toe en wijzig je ze. Vraag je clubbeheerder.</p>
          </div>
        </div>
      )}
    </section>
  );
}

function Trainingsdeel({ t, nu }: { t: TrainingAntwoord; nu: number }) {
  const { mag } = useCoach();
  const basis = useClubpad();
  const ververs = useVerversTraining();
  const toast = useToast();
  const [vraag, setVraag] = useState(false);
  const afgelast = t.status === "afgelast";
  const zetten = useMutation<TrainingAntwoord, ApiFout, "afgelasten" | "herstellen">({
    mutationFn: (pad) => api(`${basis}/trainingen/${t.id}/${pad}`, { methode: "POST" }),
    onSuccess: async (_, pad) => {
      await ververs(t.id);
      toast(pad === "afgelasten" ? "Training afgelast" : "Training gaat weer door");
    },
    onSettled: () => setVraag(false),
  });
  const veld = veldVan(t);
  const plannen = mag("training.beheren");
  return (
    <div className="lhv-cdagdeel">
      {zetten.error && <MeldingFout titel={foutmelding(zetten.error)} />}
      <div className="lhv-regel">
        <span>
          <b style={afgelast ? { textDecoration: "line-through" } : undefined}>
            {t.begintijd} – {t.eindtijd}
          </b>
          <span className="lhv-zacht">{afgelast ? "Afgelast" : veld ? veld.charAt(0).toUpperCase() + veld.slice(1) : "Veld nog niet bekend"}</span>
        </span>
      </div>
      <div className="lhv-regel">
        <span>
          <b>{t.uitReeks ? "Vaste training" : "Losse training"}</b>
          <span className="lhv-zacht">{!t.uitReeks ? "Zelf toegevoegd" : t.aangepast ? "Gewijzigd, alleen deze keer" : `Elke ${dagnaam(t.datum)}, ingesteld door de club`}</span>
        </span>
      </div>
      {(plannen !== "niet_in_versie" || t.thema) && (
        <div className="lhv-regel">
          <span>
            <b>Thema</b>
            <span className="lhv-zacht" style={{ overflowWrap: "anywhere" }}>
              {t.thema ?? "Nog niet ingevuld"}
            </span>
          </span>
        </div>
      )}
      {!afgelast && t.vastgelegd > 0 && (
        <div className="lhv-regel">
          <span>
            <b>Opkomst</b>
            <span className="lhv-zacht">
              {t.aanwezig ? `${t.aanwezig} van ${t.vastgelegd} aanwezig` : `${t.vastgelegd} vooraf ingevuld`}
            </span>
          </span>
        </div>
      )}
      <div className="lhv-cdagdeel__knoppen">
        {!afgelast && (
          <Link to={`/coach/trainingen/${t.id}`} className="lhv-knop lhv-knop--primair">
            <IconUsers {...ICOON} />
            {isJa(mag("aanwezigheid.registreren")) ? (nogInvullen(t, nu) ? "Aanwezigheid invullen" : "Aanwezigheid") : "Aanwezigheid bekijken"}
          </Link>
        )}
        {isJa(plannen) && (
          <Link to={`/coach/trainingen/${t.id}/wijzigen?dag=${t.datum}`} className="lhv-knop lhv-knop--secundair">
            <IconPencil {...ICOON} />
            Wijzigen
          </Link>
        )}
        {isJa(mag("training.afgelasten")) &&
          (afgelast ? (
            <button type="button" className="lhv-knop lhv-knop--secundair" disabled={zetten.isPending} onClick={() => zetten.mutate("herstellen")}>
              <IconRefresh {...ICOON} />
              Toch laten doorgaan
            </button>
          ) : (
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setVraag(true)}>
              <IconCalendarOff {...ICOON} />
              Afgelasten
            </button>
          ))}
      </div>
      {vraag && (
        <Venster
          titel="Training afgelasten?"
          bijSluiten={() => setVraag(false)}
          voet={<Keuze nee="Niet doen" ja="Afgelasten" bezig={zetten.isPending} bijNee={() => setVraag(false)} bijJa={() => zetten.mutate("afgelasten")} />}
        >
          <p>
            {dagkort(t.datum)} {datumtekst(t.datum)}, {t.begintijd}. De training blijft doorgestreept in de kalender staan en telt niet mee voor de opkomst. Je kunt dit
            later terugdraaien.
          </p>
        </Venster>
      )}
    </div>
  );
}

function Wedstrijddeel({ w }: { w: WedstrijdAntwoord }) {
  return (
    <div className="lhv-cdagdeel">
      <div className="lhv-regel">
        <span>
          <b style={w.status === "afgelast" ? { textDecoration: "line-through" } : undefined}>{w.tegenstander}</b>
          <span className="lhv-zacht">
            Wedstrijd, {klok(w.aanvang)}, {w.status === "afgelast" ? "afgelast" : w.thuisUit}
          </span>
        </span>
      </div>
      <div className="lhv-cdagdeel__knoppen">
        <Link to={`/coach/wedstrijden/${w.id}`} className="lhv-knop lhv-knop--secundair">
          Naar de wedstrijd
        </Link>
      </div>
    </div>
  );
}
