/** C01 Start: de eerstvolgende wedstrijd met de volgende stap, en tegels voor de andere onderdelen. */
import type { Trainingenlijst, TeamspelersAntwoord, Wedstrijdlijst, WedstrijdselectieAntwoord } from "@langshetveld/shared";
import { IconArrowRight, IconBallFootball, IconCalendar, IconChartBar, IconCheck, IconHome, IconMapPin, IconPlus, IconShirtSport } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { api } from "../../api/client";
import { ICOON } from "../../componenten/formulier";
import { useCoach } from "../omgeving";
import { Laadmelding } from "../Shell";
import { dagkort, datum, eersteWedstrijd, isJa, klok, lokaal, resultaten, stappen, trainingenVoorop, uitslag, veldKort, volgendeActie } from "./regels";

const SOORT = { competitie: "Competitie", beker: "Beker", oefen: "Oefenwedstrijd" } as const;
const DAG = 24 * 60 * 60 * 1000;

export function Start() {
  const { context, team, mag } = useCoach();
  const basis = `/v1/clubs/${context.clubId}`;
  const nu = Date.now();
  const [van, tot] = [lokaal(nu - 8 * DAG).slice(0, 10), lokaal(nu + 28 * DAG).slice(0, 10)];

  const wedstrijden = useQuery({
    queryKey: ["wedstrijden", team.id],
    queryFn: () => api<Wedstrijdlijst>(`${basis}/teams/${team.id}/wedstrijden`),
  });
  const trainingen = useQuery({
    queryKey: ["trainingen", team.id, van, tot],
    queryFn: () => api<Trainingenlijst>(`${basis}/teams/${team.id}/trainingskalender?van=${van}&tot=${tot}`),
  });
  const spelers = useQuery({
    queryKey: ["teamspelers", team.id],
    queryFn: () => api<TeamspelersAntwoord>(`${basis}/teams/${team.id}/spelers`),
  });
  const eerste = wedstrijden.data ? eersteWedstrijd(wedstrijden.data.items, nu) : null;
  const w = eerste?.wedstrijd;
  const selectie = useQuery({
    queryKey: ["selectie", w?.id],
    queryFn: () => api<WedstrijdselectieAntwoord>(`${basis}/wedstrijden/${w!.id}/selectie`),
    enabled: !!w,
  });

  const vragen = [wedstrijden, trainingen, spelers, ...(w ? [selectie] : [])];
  if (vragen.some((v) => v.isError)) {
    return (
      <main className="lhv-cinhoud" id="inhoud">
        <Laadmelding opnieuw={() => vragen.forEach((v) => v.isError && void v.refetch())} />
      </main>
    );
  }
  if (!wedstrijden.data || !trainingen.data || !spelers.data || (w && !selectie.data)) return <Skelet />;

  const voorop = trainingenVoorop(trainingen.data.items, nu);
  const invullen = voorop.find((t) => t.invullen);
  const nietBeschikbaar = spelers.data.spelers.filter((s) => s.onbeschikbaar).length;
  const r = resultaten(wedstrijden.data.items);

  return (
    <main className="lhv-cinhoud lhv-start" id="inhoud">
      <section className="lhv-c-tegel lhv-c-tegel--groot" aria-label="Eerstvolgende wedstrijd">
        <Veldlijnen />
        {eerste && w && selectie.data ? (
          <GroteTegel eerste={eerste} selectie={selectie.data} />
        ) : (
          <>
            <p style={{ fontWeight: 600, fontSize: 17 }}>{r.gespeeld ? team.naam : `Welkom bij ${team.naam}`}</p>
            <h1 className="lhv-kop lhv-wedstrijdkop">
              {r.gespeeld ? "Geen wedstrijd" : "Nog geen"}
              <br />
              <span>{r.gespeeld ? "gepland" : "wedstrijden"}</span>
            </h1>
            <p style={{ fontSize: 17, lineHeight: "26px", maxWidth: 380 }}>
              {isJa(mag("wedstrijd.beheren"))
                ? "Zet de volgende wedstrijd in het programma. Daarna kies je de selectie en maak je de opstelling."
                : "Zodra de coach of teammanager een wedstrijd toevoegt, zie je die hier."}
            </p>
            {isJa(mag("wedstrijd.beheren")) && (
              <div className="lhv-c-tegel__voet">
                <Link to="/coach/wedstrijden/nieuw" className="lhv-knop lhv-knop--primair">
                  <IconPlus {...ICOON} />
                  Wedstrijd toevoegen
                </Link>
              </div>
            )}
          </>
        )}
      </section>

      <section className="lhv-c-tegel lhv-c-tegel--trainingen">
        <Tegelkop titel="Trainingen" icoon={<IconCalendar {...ICOON} size={24} />} />
        <div style={{ marginTop: 20 }}>
          {voorop.map(({ training: t, invullen: open }) => (
            <div key={t.id} className="lhv-regel">
              <span>
                <b style={t.status === "afgelast" ? { textDecoration: "line-through" } : undefined}>
                  {dagkort(t.datum)} {datum(t.datum)}
                  {!open && `, ${t.begintijd}`}
                </b>
                {open ? (
                  <span style={{ color: "var(--aandacht-tekst)" }}>Aanwezigheid nog invullen</span>
                ) : (
                  <span className="lhv-zacht">{t.status === "afgelast" ? "Afgelast" : t.veld ? veldKort(t.veld.naam) : `Tot ${t.eindtijd}`}</span>
                )}
              </span>
            </div>
          ))}
          {!voorop.length && <p className="lhv-zacht">Geen trainingen gepland in de komende vier weken</p>}
        </div>
        <div className="lhv-c-tegel__voet">
          {invullen && isJa(mag("aanwezigheid.registreren")) ? (
            <Link to={`/coach/trainingen/${invullen.training.id}`} className="lhv-knop lhv-knop--secundair" style={{ width: "100%", justifyContent: "center" }}>
              Aanwezigheid invullen
            </Link>
          ) : (
            <Link to="/coach/trainingen" className="lhv-knop lhv-knop--secundair" style={{ width: "100%", justifyContent: "center" }}>
              Naar de kalender
            </Link>
          )}
        </div>
      </section>

      <Link to="/coach/team" className="lhv-c-tegel">
        <Tegelkop titel="Team" icoon={<IconShirtSport {...ICOON} size={24} />} />
        <div className="lhv-c-tegel__voet lhv-kern">
          <Getal n={spelers.data.spelers.length} tekst={spelers.data.spelers.length === 1 ? "speler" : "spelers"} />
          {nietBeschikbaar > 0 && <Getal n={nietBeschikbaar} tekst="niet beschikbaar" let_ />}
        </div>
      </Link>

      <Link to="/coach/statistieken" className="lhv-c-tegel">
        <Tegelkop titel="Statistieken" icoon={<IconChartBar {...ICOON} size={24} />} />
        <div className="lhv-c-tegel__voet lhv-kern">
          {r.gespeeld ? (
            <>
              <Getal n={r.gewonnen} tekst="gewonnen" />
              <Getal n={r.gelijk} tekst="gelijk" />
              <Getal n={r.verloren} tekst="verloren" />
            </>
          ) : (
            <span className="lhv-zacht">Nog geen gespeelde wedstrijden</span>
          )}
        </div>
      </Link>

      <Link to={r.laatste ? `/coach/wedstrijden/${r.laatste.id}` : "/coach/wedstrijden"} className="lhv-c-tegel lhv-c-tegel--laatste">
        <Tegelkop titel="Laatste uitslag" icoon={<IconBallFootball {...ICOON} size={24} />} />
        <div className="lhv-c-tegel__voet lhv-kern">
          {r.laatste ? (
            <Getal n={uitslag(r.laatste)} tekst={`${r.laatste.tegenstander}, ${dagkort(r.laatste.aanvang).toLowerCase()} ${datum(r.laatste.aanvang)}`} />
          ) : (
            <span className="lhv-zacht">Nog geen uitslag</span>
          )}
        </div>
      </Link>
    </main>
  );
}

function GroteTegel({ eerste, selectie }: { eerste: NonNullable<ReturnType<typeof eersteWedstrijd>>; selectie: WedstrijdselectieAntwoord }) {
  const { mag } = useCoach();
  const { wedstrijd: w, naAfloop } = eerste;
  const st = stappen(selectie);
  const actie = volgendeActie({
    id: w.id,
    naAfloop,
    stappen: st,
    magSelectie: isJa(mag("wedstrijd.selectie")),
    magRegistreren: isJa(mag("wedstrijd.registreren")),
  });
  const plaats = w.thuisUit === "thuis" ? (w.veld ? `Thuis, ${veldKort(w.veld.naam).replace(/^Veld /, "veld ")}` : "Thuis") : w.locatie ? `Uit, ${w.locatie}` : "Uit";
  return (
    <>
      <p style={{ fontWeight: 600, fontSize: 17 }}>{naAfloop ? "Net gespeeld" : "Volgende wedstrijd"}</p>
      <h1 className={`lhv-kop lhv-wedstrijdkop${w.tegenstander.length > 18 ? " lhv-wedstrijdkop--lang" : ""}`}>
        {dagkort(w.aanvang)} {klok(w.aanvang)}
        <br />
        <span>{w.tegenstander}</span>
      </h1>
      <div className="lhv-feiten">
        <span>
          <IconCalendar {...ICOON} />
          {datum(w.aanvang)}
        </span>
        <span>
          {w.thuisUit === "thuis" ? <IconHome {...ICOON} /> : <IconMapPin {...ICOON} />}
          {plaats}
        </span>
        <span>
          <IconBallFootball {...ICOON} />
          {SOORT[w.soort]}
        </span>
      </div>
      <div className="lhv-c-tegel__voet">
        {naAfloop ? (
          <p style={{ marginBottom: "var(--ruimte-5)", fontSize: 17 }}>Vul de doelpunten en wissels in, dan kloppen de uitslag en de speeltijd.</p>
        ) : (
          <div className="lhv-c-stappen">
            {st.map((s, i) => (
              <div key={s.label} className={s.klaar ? "klaar" : undefined}>
                <i>{s.klaar ? <IconCheck {...ICOON} aria-label="Klaar" aria-hidden={false} /> : i + 1}</i>
                <span>
                  <b>{s.label}</b>
                  <small>{s.tekst}</small>
                </span>
              </div>
            ))}
          </div>
        )}
        <Link to={actie.pad} className="lhv-knop lhv-knop--primair">
          {actie.label}
          <IconArrowRight {...ICOON} />
        </Link>
      </div>
    </>
  );
}

function Tegelkop({ titel, icoon }: { titel: string; icoon: ReactNode }) {
  return (
    <div className="lhv-c-tegel__kop">
      <h2 className="lhv-kop lhv-c-tegel__titel">{titel}</h2>
      {icoon}
    </div>
  );
}

function Getal({ n, tekst, let_ }: { n: number | string; tekst: string; let_?: boolean }) {
  return (
    <span style={let_ ? { color: "var(--aandacht-tekst)" } : undefined}>
      <strong>{n}</strong>
      {tekst}
    </span>
  );
}

function Veldlijnen() {
  return (
    <svg className="lhv-c-tegel__veld" viewBox="0 0 330 480" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M0 40H290V440H0M290 130H190V350H290M290 190H250V290H290" />
        <circle cx="0" cy="240" r="70" />
      </g>
      <path d="M312 40V440" stroke="var(--accent-op-2)" strokeWidth="8" />
    </svg>
  );
}

function Skelet() {
  return (
    <main className="lhv-cinhoud lhv-start" aria-busy="true" aria-label="Laden">
      <div className="lhv-cskelet" style={{ gridColumn: "span 2" }} />
      <div className="lhv-cskelet lhv-c-tegel--trainingen" />
      <div className="lhv-cskelet" />
      <div className="lhv-cskelet" />
      <div className="lhv-cskelet lhv-c-tegel--laatste" />
    </main>
  );
}
