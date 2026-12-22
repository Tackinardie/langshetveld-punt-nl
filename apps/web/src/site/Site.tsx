/**
 * De website van langshetveld.nl (docs/requirements/10-website.md): voor nieuwe clubs wat het platform
 * doet, voor bestaande clubs de ingang en de stand van zaken. Iedereen komt binnen via één inlog; de
 * rol bepaalt de werkplek.
 */
import { IconArrowRight, IconCheck, IconMinus } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { IkAntwoord } from "@langshetveld/shared";
import { api } from "../api/client";
import logoDonker from "../beeld/logo-donker.svg";
import logoLicht from "../beeld/logo-licht.svg";
import { clubkleuren } from "../componenten/club";
import { Beheerbeeld, type Beeld } from "./Beheerbeeld";
import { AANMELDEN, CONTACT, FUNCTIES, PALETTEN, PRIVACY, ROLLEN, ROUTE, STAPPEN, VERSIES, VRAGEN, type Palet } from "./inhoud";
import { Proefwedstrijd } from "./Proefwedstrijd";
import type { Kleuren } from "./tekenen";
import { Veld } from "./Veld";
import "./site.css";

const BEELDEN: { id: Beeld; titel: string; tekst: string }[] = [
  { id: "overzicht", titel: "Zie wat aandacht vraagt", tekst: "Teams zonder coach, spelers zonder team, verlopen uitnodigingen: het overzicht wijst je erop." },
  { id: "teams", titel: "Zet een seizoen in één keer klaar", tekst: "Neem de teams van vorig jaar over, schuif spelers door naar hun nieuwe leeftijdscategorie en nodig de staf uit." },
  { id: "analyse", titel: "Kijk vooruit per lichting", tekst: "Bezetting en doorstroom per geboortejaar. Zo zie je op tijd waar een extra team nodig is." },
];

/** Al ingelogd? Dan wijst de knop bovenaan naar de werkplek in plaats van naar inloggen. */
function useIngelogdeNaam(): string | null {
  const [naam, setNaam] = useState<string | null>(null);
  useEffect(() => {
    let weg = false;
    api<IkAntwoord>("/v1/auth/ik")
      .then((ik) => !weg && setNaam(ik.account.voornaam))
      .catch(() => {}); // Niet ingelogd, of de API slaapt nog: dan blijft het "Inloggen".
    return () => {
      weg = true;
    };
  }, []);
  return naam;
}

function kleurenVan(p: Palet): { stijl: CSSProperties; kleuren: Kleuren } {
  const s = { ...clubkleuren(PALETTEN[0]), ...clubkleuren(p) } as Record<string, string>;
  return {
    stijl: s as CSSProperties,
    kleuren: { k1: s["--kleur-1"]!, k2: s["--kleur-2"]!, k3: s["--kleur-3"]!, op1: s["--op-kleur-1"]!, op2: s["--op-kleur-2"]!, op3: s["--op-kleur-3"]! },
  };
}

export function Site() {
  const naam = useIngelogdeNaam();
  const [palet, setPalet] = useState<Palet>(PALETTEN[0]!);
  const [beeld, setBeeld] = useState<Beeld>("overzicht");
  const [rolId, setRolId] = useState(ROLLEN[0]!.id);
  const { stijl, kleuren } = useMemo(() => kleurenVan(palet), [palet]);
  const opening = useRef<HTMLElement>(null);
  const tekst = useRef<HTMLDivElement>(null);
  const rol = ROLLEN.find((r) => r.id === rolId)!;
  const logoOpAccent = kleuren.op3 === "#161618" ? logoLicht : logoDonker;
  const inloggen = naam ? { href: "/start", tekst: "Naar je werkplek" } : { href: "/inloggen", tekst: "Inloggen" };

  useEffect(() => {
    document.title = "langshetveld.nl · Voor clubs, coaches en trainers in het amateurvoetbal";
  }, []);

  return (
    <div className="site" data-theme="beheer" style={stijl}>
      <a className="site-overslaan" href="#proberen">
        Naar de inhoud
      </a>
      <header className="site-balk">
        <a href="#top" aria-label="langshetveld.nl, naar boven">
          <img src={logoOpAccent} width={230} height={37} alt="" />
        </a>
        <nav aria-label="Website">
          <a href="#proberen">Langs de lijn</a>
          <a href="#beheer">Voor de club</a>
          <a href="#rollen">Jouw rol</a>
          <a href="#versies">Versies</a>
          <a href="#nieuws">Stand van zaken</a>
        </nav>
        <a className="site-knop" href={inloggen.href}>
          {inloggen.tekst}
        </a>
      </header>

      <main id="top">
        <section className="site-opening" ref={opening} aria-label="langshetveld.nl">
          <div className="site-opening__beeld">
            <Veld opening={opening} tekst={tekst} kleuren={kleuren} />
            <div className="site-moment site-moment--start" data-moment="" ref={tekst}>
              <h1>
                <span>Jij coacht.</span> <span>Wij houden</span> <span>het bij.</span>
              </h1>
              <div className="site-moment__rij">
                <p>
                  Eén plek voor je hele voetbalclub: van teams en staf tot speeltijd en opstelling. De beheermodule is er. De coach-app is in de maak.
                </p>
                <div className="site-acties">
                  <a className="site-knop" href={AANMELDEN}>
                    Club aanmelden
                  </a>
                  <a className="site-knop site-knop--lijn" href="#rollen">
                    Mijn club doet al mee
                  </a>
                </div>
              </div>
            </div>
            <div className="site-moment site-moment--paneel" data-moment="">
              <h2>Speeltijd telt zichzelf</h2>
              <p>Jij tikt een wissel aan. De minuten per speler lopen vanzelf mee, het hele seizoen lang. Zo speelt iedereen genoeg, en kun je het laten zien.</p>
            </div>
            <div className="site-moment site-moment--paneel site-moment--boven" data-moment="">
              <h2>Van de zijlijn naar het overzicht</h2>
              <p>Wat de coach langs het veld vastlegt, wordt inzicht voor het team en de club. En stopt een coach, dan blijft de kennis bewaard.</p>
            </div>
          </div>
        </section>

        <section id="proberen" className="site-band site-band--inkt" data-theme="coach">
          <div className="site-kop">
            <h2>Neem de telefoon even over</h2>
            <p>
              De Waterkant JO11-1 speelt tegen SV Oostkade. Leg een doelpunt of wissel vast en kijk wat er met de speeltijd gebeurt. Dit is een voorbeeld: de coach-app
              zelf is in ontwikkeling. De klok loopt 20 keer zo snel.
            </p>
          </div>
          <Proefwedstrijd />
        </section>

        <section id="beheer" className="site-band">
          <div className="site-kop">
            <h2>De club op orde, in de kleuren van de club</h2>
            <p>De beheermodule is de werkplek van clubbeheerders en technisch coördinatoren, op tablet en computer.</p>
          </div>
          <div className="site-beheer">
            <div>
              <div className="site-keuzes" role="group" aria-label="Kies een onderdeel">
                {BEELDEN.map((b) => (
                  <button key={b.id} type="button" aria-pressed={beeld === b.id} onClick={() => setBeeld(b.id)}>
                    <b>{b.titel}</b>
                    <span>{b.tekst}</span>
                  </button>
                ))}
              </div>
              <fieldset className="site-kleuren">
                <legend>Probeer je clubkleuren. De hele pagina kleurt mee.</legend>
                <div>
                  {PALETTEN.map((p) => (
                    <button key={p.naam} type="button" aria-pressed={palet.naam === p.naam} onClick={() => setPalet(p)}>
                      <i aria-hidden="true" style={{ background: `linear-gradient(90deg, ${p.kleur1} 33.3%, ${p.kleur2} 33.3% 66.6%, ${p.kleur3} 66.6%)` }} />
                      {p.naam}
                    </button>
                  ))}
                </div>
                <div>
                  {(["kleur1", "kleur2", "kleur3"] as const).map((k, i) => (
                    <label key={k} htmlFor={`site-${k}`}>
                      <input id={`site-${k}`} type="color" value={palet[k]} onChange={(e) => setPalet({ ...palet, naam: "Eigen", [k]: e.target.value })} />
                      Kleur {i + 1}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <Beheerbeeld beeld={beeld} />
          </div>
        </section>

        <section className="site-band site-band--gras">
          <div className="site-kop">
            <h2>In vier passes begonnen</h2>
          </div>
          <ol className="site-passes">
            {STAPPEN.map((s, i) => (
              <li key={s.titel}>
                <b aria-hidden="true">{i + 1}</b>
                <h3>{s.titel}</h3>
                <p>{s.tekst}</p>
              </li>
            ))}
          </ol>
          <svg className="site-passes__veld" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <g fill="none" stroke="currentColor" strokeWidth="4">
              <path d="M600 -10V430M-10 60H150V360H-10M1210 60H1050V360H1210" />
              <circle cx="600" cy="210" r="120" />
            </g>
          </svg>
        </section>

        <section id="rollen" className="site-band">
          <div className="site-kop">
            <h2>Eén ingang, jouw werkplek</h2>
            <p>Iedereen logt op dezelfde plek in. Je rol bij de club bepaalt wat je ziet. Heb je er meer, dan kies je na het inloggen waar je gaat werken.</p>
          </div>
          <div className="site-rollen">
            <div className="site-rollen__lijst" role="group" aria-label="Wat is je rol?">
              {ROLLEN.map((r) => (
                <button key={r.id} type="button" aria-pressed={r.id === rolId} aria-controls="site-pas" onClick={() => setRolId(r.id)}>
                  {r.naam}
                  <IconArrowRight size={28} stroke={2} aria-hidden="true" />
                </button>
              ))}
            </div>
            <div className="site-pas" id="site-pas" data-werkplek={rol.werkplek} data-theme={rol.werkplek === "Coach-app" ? "coach" : "beheer"} aria-live="polite">
              <div className="site-pas__koord" aria-hidden="true" />
              <div className="site-pas__kaart" key={rol.id}>
                <div className="site-pas__kop">
                  <span>{rol.werkplek}</span>
                  <span>{rol.stand}</span>
                </div>
                <h3>{rol.naam}</h3>
                <p className="site-pas__zin">{rol.zin}</p>
                <ul>
                  {rol.doet.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
                <dl>
                  <div>
                    <dt>Zo krijg je toegang</dt>
                    <dd>{rol.toegang}</dd>
                  </div>
                  <div>
                    <dt>Werkt op</dt>
                    <dd>{rol.apparaat}</dd>
                  </div>
                </dl>
                {rol.knop && (
                  <a className="site-knop" href={rol.knop.naar}>
                    {rol.knop.tekst}
                  </a>
                )}
              </div>
            </div>
            <div className="site-hulp">
              <h3>Kom je er niet in?</h3>
              <ul>
                <li>
                  Wachtwoord kwijt: <a href="/wachtwoord-vergeten">vraag een nieuw wachtwoord aan</a>.
                </li>
                <li>Uitnodiging verlopen of nooit ontvangen: vraag je clubbeheerder om een nieuwe.</li>
                <li>
                  Geen toegang tot je authenticator-app: kies bij het <a href="/inloggen">inloggen</a> voor een herstelcode.
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section id="versies" className="site-band site-band--licht">
          <div className="site-kop">
            <h2>Drie versies, onbeperkt spelers</h2>
            <p>Een nieuwe club begint met een proefperiode in Topklasse en kiest daarna. Je betaalt per club per seizoen; de prijzen volgen.</p>
          </div>
          <table className="site-versies">
            <thead>
              <tr>
                <th scope="col">
                  <span className="site-stil">Onderdeel</span>
                </th>
                {VERSIES.map((v) => (
                  <th key={v.naam} scope="col">
                    <b>{v.naam}</b>
                    <span>{v.voor}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FUNCTIES.map((f) => (
                <tr key={f.naam}>
                  <th scope="row">
                    {f.naam}
                    {f.komt && <small>Komt met de coach-app</small>}
                  </th>
                  {f.in.map((ja, i) => (
                    <td key={i} data-ja={ja || undefined}>
                      {ja ? <IconCheck size={22} stroke={3} aria-hidden="true" /> : <IconMinus size={18} stroke={1.5} aria-hidden="true" />}
                      <span className="site-stil">{ja ? "Ja" : "Nee"}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="site-band site-band--club">
          <div className="site-kop">
            <h2>Het gaat om kinderen, dus we vragen weinig</h2>
          </div>
          <div className="site-privacy">
            {PRIVACY.map((p) => (
              <div key={p.klein}>
                <b>{p.groot}</b>
                <h3>{p.klein}</h3>
                <p>{p.tekst}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="nieuws" className="site-band">
          <div className="site-kop">
            <h2>Waar we nu staan</h2>
            <p>Doet je club al mee? Hier zie je wat er klaar is en wat er komt.</p>
          </div>
          <ol className="site-route">
            {ROUTE.map((r) => (
              <li key={r.naam} data-ver={r.ver}>
                <span>{r.stand}</span>
                <h3>{r.naam}</h3>
                <p>{r.tekst}</p>
              </li>
            ))}
          </ol>
          <div className="site-vragen">
            <h2>Vragen</h2>
            <div>
              {VRAGEN.map((q) => (
                <details key={q.v}>
                  <summary>{q.v}</summary>
                  <p>{q.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="site-slot">
          <h2>Zaterdag weer langs de lijn?</h2>
          <div>
            <p>Vertel ons over je club, dan laten we zien hoe het werkt. We zoeken clubs die als eerste willen meedoen.</p>
            <div className="site-acties">
              <a className="site-knop" href={AANMELDEN}>
                Club aanmelden
              </a>
              <a className="site-knop site-knop--lijn" href={inloggen.href}>
                {inloggen.tekst}
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-voet" data-theme="coach">
        <img src={logoDonker} width={230} height={37} alt="langshetveld.nl" />
        <nav aria-label="Inloggen en hulp">
          <a href="/beheer">Beheermodule</a>
          <a href="/start">Coaches en trainers</a>
          <a href="/platform">Platformbeheer</a>
          <a href="/wachtwoord-vergeten">Wachtwoord vergeten</a>
        </nav>
        <nav aria-label="Over langshetveld.nl">
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
          <a href="/privacyverklaring">Privacyverklaring</a>
          <a href="/gebruiksvoorwaarden">Gebruiksvoorwaarden</a>
        </nav>
        <p>v.v. De Waterkant, SV Oostkade en alle namen op deze pagina zijn verzonnen.</p>
      </footer>
    </div>
  );
}
