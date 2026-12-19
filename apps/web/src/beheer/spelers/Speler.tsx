/**
 * S15 Spelerdetail: kop met initialen of foto, naam, geboortejaar, categorie, rugnummer en voorkeursvoet;
 * blokken Teams, Spelerkenmerken, Contactpersonen of Noodcontacten, Toestemmingen en Historie. In
 * landschap staat het detail rechts naast een smalle lijst, in portret als volledig scherm.
 */
import type { SpelerDetail } from "@langshetveld/shared";
import { useMutation } from "@tanstack/react-query";
import {
  IconArrowBackUp,
  IconChevronLeft,
  IconDots,
  IconFileExport,
  IconLogout,
  IconMail,
  IconPencil,
  IconPhone,
  IconSearch,
  IconShirtSport,
} from "@tabler/icons-react";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { api, ApiFout } from "../../api/client";
import { LaadFout } from "../../componenten/blok";
import { ICOON } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { useMediaQuery } from "../useSchermbreedte";
import { datumTekst } from "../club/teksten";
import { BeschikbaarheidPaneel, TeamKoppelen, Vertrekken } from "./acties";
import { useSpeler, useSpelerBijgewerkt, useSpelers } from "./gegevens";
import {
  BESCHIKBAARHEID,
  beschikbaarheidVan,
  datumLang,
  EINDE_REDEN_LABEL,
  GESLACHT_LABEL,
  historieTekst,
  hoofdteam,
  POSITIE_LABEL,
  spelerinitialen,
  spelernaam,
  sorteerSpelers,
  teamhistoriePerSeizoen,
  VOET_LABEL,
  zoektreffer,
  type Tabblad,
} from "./regels";
import { SpelerBewerken } from "./SpelerFormulier";
import { spelerpad, Spelerskop, Spelertabs, useSpelerrechten } from "./Spelers";

export const PORTRET = "(max-width: 1099px)";

const TABBLADEN: Tabblad[] = ["actief", "zonder_team", "vertrokken"];

/** Route /beheer/spelers/:spelerId (en /bewerken): lijst en detail naast elkaar, of het detail alleen. */
export function SpelerPagina({ bewerken }: { bewerken?: boolean }) {
  const { spelerId = "" } = useParams();
  const [zoek] = useSearchParams();
  const portret = useMediaQuery(PORTRET);
  const q = useSpeler(spelerId);
  const uitAdres = zoek.get("lijst") as Tabblad | null;
  const tabblad: Tabblad =
    uitAdres && TABBLADEN.includes(uitAdres) ? uitAdres : q.data && q.data.status !== "actief" ? "vertrokken" : "actief";

  if (q.error instanceof ApiFout && (q.error.status === 404 || q.error.status === 400)) return <NietGevonden />;
  const detail = q.isError ? (
    <LaadFout opnieuw={() => void q.refetch()} />
  ) : !q.data ? (
    <SkeletBlok regels={10} />
  ) : (
    <Spelerdetail key={q.data.id} speler={q.data} tabblad={tabblad} portret={portret} />
  );
  return (
    <>
      {portret ? (
        detail
      ) : (
        <>
          <Spelerskop />
          <Spelertabs actief={tabblad} />
          <div className="lhv-split">
            <Smallelijst tabblad={tabblad} gekozen={spelerId} />
            <div className="lhv-detail">{detail}</div>
          </div>
        </>
      )}
      {bewerken && q.data && <SpelerBewerken speler={q.data} />}
    </>
  );
}

/** De lijst links in landschap: naam, jaar en team, met zoeken. */
function Smallelijst({ tabblad, gekozen }: { tabblad: Tabblad; gekozen: string }) {
  const q = useSpelers(tabblad);
  const link = useBeheerLink();
  const [zoek, setZoek] = useState("");
  const items = useMemo(
    () => sorteerSpelers((q.data?.items ?? []).filter((s) => zoektreffer(s, zoek)), { kolom: "naam", oplopend: true }),
    [q.data, zoek],
  );
  return (
    <div className="lhv-split__lijst">
      <div className="lhv-split__zoek">
        <label className="lhv-zoekveld" style={{ maxWidth: "none" }}>
          <IconSearch {...ICOON} />
          <input type="search" placeholder="Zoek op naam" aria-label="Zoek in de lijst" value={zoek} onChange={(e) => setZoek(e.target.value)} />
        </label>
      </div>
      <nav className="lhv-split__items" aria-label="Spelers">
        {!q.data ? (
          <div style={{ padding: "var(--ruimte-4)" }}>
            <SkeletBlok regels={6} />
          </div>
        ) : items.length === 0 ? (
          <p className="lhv-leeg__tekst" style={{ padding: "var(--ruimte-4) var(--ruimte-6)" }}>
            Geen spelers gevonden.
          </p>
        ) : (
          items.map((s) => {
            const team = hoofdteam(s);
            return (
              <Link key={s.id} to={link(spelerpad(s.id, tabblad))} className="lhv-lijstitem" aria-current={s.id === gekozen ? "true" : undefined}>
                <span className="lhv-avatar" aria-hidden="true">
                  {spelerinitialen(s)}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span className="lhv-lijstitem__naam" style={{ display: "block" }}>
                    {spelernaam(s)}
                  </span>
                  <span className="lhv-lijstitem__meta" style={{ display: "block" }}>
                    {s.geboortejaar} ·{" "}
                    {s.status !== "actief" ? (s.vertrekdatum ? `vertrokken ${datumTekst(s.vertrekdatum)}` : "vertrokken") : (team?.naam ?? "geen team")}
                  </span>
                </span>
                {s.signalen.length > 0 && <span className="lhv-rijstip" aria-label="Signaal" />}
              </Link>
            );
          })
        )}
      </nav>
    </div>
  );
}

type Actie = "beschikbaarheid" | "team" | "vertrekken" | null;

function Spelerdetail({ speler: s, tabblad, portret }: { speler: SpelerDetail; tabblad: Tabblad; portret: boolean }) {
  const recht = useSpelerrechten();
  const { mag } = useBeheer();
  const link = useBeheerLink();
  const [actie, setActie] = useState<Actie>(null);
  const actief = s.status === "actief";
  const anoniem = s.status === "geanonimiseerd";
  const team = hoofdteam(s);
  const b = beschikbaarheidVan(s);
  const terugpad = tabblad === "actief" ? "/beheer/spelers" : `/beheer/spelers/${tabblad === "zonder_team" ? "zonder-team" : "vertrokken"}`;
  const bewerkpad = `/beheer/spelers/${s.id}/bewerken${tabblad === "actief" ? "" : `?lijst=${tabblad}`}`;

  return (
    <article className={`lhv-spelerdetail${portret ? " lhv-spelerdetail--vol" : ""}`}>
      {portret && (
        <Link to={link(terugpad)} className="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-terug">
          <IconChevronLeft {...ICOON} />
          Spelers
        </Link>
      )}
      {s.status === "vertrokken" && <VertrokkenBanner speler={s} terugzetten={recht.vertrekken} />}
      <header className={`lhv-detailkop${actief ? "" : " lhv-detailkop--grijs"}`}>
        <span className="lhv-detailkop__foto" aria-hidden="true">
          {s.profielfoto ? <img src={s.profielfoto} alt="" /> : spelerinitialen(s)}
        </span>
        <div style={{ minWidth: 0, position: "relative", zIndex: 1 }}>
          <div className="lhv-mono">
            {[team?.naam, s.leeftijdscategorie, anoniem ? "Geanonimiseerd" : actief ? "Speler" : "Vertrokken"].filter(Boolean).join(" · ")}
          </div>
          <h2 className="lhv-detailkop__naam">{spelernaam(s)}</h2>
          {!anoniem && (
            <div className="lhv-detailkop__meta lhv-mono">
              <span>Geboren {s.geboortejaar}</span>
              {team?.rugnummer != null && <span>Rugnummer {team.rugnummer}</span>}
              {s.voorkeursvoet && <span>{VOET_LABEL[s.voorkeursvoet]}</span>}
            </div>
          )}
        </div>
        {team?.rugnummer != null && (
          <span className="lhv-detailkop__nummer" aria-hidden="true">
            {team.rugnummer}
          </span>
        )}
      </header>

      {actief && (
        <div className="lhv-detailacties">
          <span className={`lhv-status${BESCHIKBAARHEID[b][1]}`}>
            {BESCHIKBAARHEID[b][0]}
            {s.onbeschikbaar?.tot && ` t/m ${datumTekst(s.onbeschikbaar.tot)}`}
          </span>
          <span style={{ flex: 1 }} />
          {recht.beschikbaarheid && (
            <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => setActie("beschikbaarheid")}>
              Beschikbaarheid wijzigen
            </button>
          )}
          {recht.wijzigen && (
            <Link className="lhv-knop lhv-knop--secundair lhv-knop--klein" to={link(bewerkpad)}>
              <IconPencil {...ICOON} />
              Bewerken
            </Link>
          )}
          {(recht.koppelen || recht.vertrekken || mag("privacy.beheren") === "ja") && (
            <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--secundair lhv-knop--klein lhv-knop--icoon" knopLabel="Meer acties" knop={<IconDots {...ICOON} />}>
              {(sluit) => (
                <>
                  {recht.koppelen && (
                    <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setActie("team"))}>
                      <IconShirtSport {...ICOON} />
                      Naar ander team
                    </button>
                  )}
                  {mag("privacy.beheren") === "ja" && (
                    <Link role="menuitem" className="lhv-menu__item" to={link(`/beheer/privacy/verzoeken/nieuw?speler=${s.id}`)} onClick={sluit}>
                      <IconFileExport {...ICOON} />
                      Gegevens exporteren
                    </Link>
                  )}
                  {recht.vertrekken && (
                    <>
                      <div className="lhv-menu__scheiding" />
                      <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), setActie("vertrekken"))}>
                        <IconLogout {...ICOON} />
                        Op vertrokken zetten
                      </button>
                    </>
                  )}
                </>
              )}
            </Keuzemenu>
          )}
        </div>
      )}

      <div className="lhv-detailblokken">
        <Teamsblok speler={s} />
        {!anoniem && (
          <>
            <section>
              <h3 className="lhv-detailblok__titel">Spelerkenmerken</h3>
              <Gegeven label="Geslacht" waarde={s.geslacht ? GESLACHT_LABEL[s.geslacht] : null} />
              <Gegeven label="Voorkeursvoet" waarde={s.voorkeursvoet ? VOET_LABEL[s.voorkeursvoet] : null} />
              <Gegeven label="Posities" waarde={s.voorkeursposities.map((p) => POSITIE_LABEL[p]).join(", ") || null} />
              <Gegeven label="KNVB-relatienummer" waarde={s.knvbRelatienummer} mono />
            </section>
            <Contactblok speler={s} />
            {s.beschikbaarheid.length > 0 && (
              <section>
                <h3 className="lhv-detailblok__titel">Beschikbaarheid</h3>
                {s.beschikbaarheid.map((p) => (
                  <Gegeven key={p.id} label={BESCHIKBAARHEID[p.soort][0]} waarde={`${datumTekst(p.van)} – ${p.tot ? datumTekst(p.tot) : "tot nader order"}`} />
                ))}
              </section>
            )}
            {s.toestemming && (
              <section>
                <h3 className="lhv-detailblok__titel">Toestemmingen</h3>
                <Gegeven
                  label="Profielfoto"
                  waarde={s.toestemming.foto === null ? null : s.toestemming.foto ? "Ja" : "Nee"}
                  leeg="Nog niet gevraagd"
                />
                {s.toestemming.datum && (
                  <Gegeven label="Vastgelegd" waarde={`${datumTekst(s.toestemming.datum)}${s.toestemming.door ? ` door ${s.toestemming.door}` : ""}`} />
                )}
              </section>
            )}
            {s.historie && (
              <section>
                <h3 className="lhv-detailblok__titel">
                  Historie
                  <Link className="lhv-mono lhv-link" style={{ fontSize: 12 }} to={link(`/beheer/privacy/logboek?speler=${s.id}`)}>
                    Logboek
                  </Link>
                </h3>
                {s.historie.length === 0 ? (
                  <p className="lhv-persoon__meta">Nog geen wijzigingen.</p>
                ) : (
                  s.historie.map((h, i) => (
                    <div key={i} className="lhv-gegeven">
                      <span>{historieTekst(h)}</span>
                      <span className="lhv-gegeven__label" style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        {new Date(h.tijd).toLocaleDateString("nl-NL", { day: "numeric", month: "short" })} · {h.wie}
                      </span>
                    </div>
                  ))
                )}
              </section>
            )}
            <div className="lhv-fase2" style={{ gridColumn: "1 / -1" }}>
              <span className="lhv-mono">Vanaf fase 2</span> · Speeltijd, aanwezigheid en statistieken komen hier als extra blokken.
            </div>
          </>
        )}
      </div>

      {actie === "beschikbaarheid" && <BeschikbaarheidPaneel spelers={[s]} bijSluiten={() => setActie(null)} />}
      {actie === "team" && <TeamKoppelen spelers={[s]} bijSluiten={() => setActie(null)} />}
      {actie === "vertrekken" && <Vertrekken spelers={[s]} versie={s.versie} bijSluiten={() => setActie(null)} />}
    </article>
  );
}

function Gegeven({ label, waarde, leeg = "—", mono }: { label: string; waarde: string | null; leeg?: string; mono?: boolean }) {
  return (
    <div className="lhv-gegeven">
      <span className="lhv-gegeven__label">{label}</span>
      <span className={`lhv-gegeven__waarde${mono ? " lhv-mono" : ""}`} style={waarde ? undefined : { color: "var(--inkt-zacht)", fontWeight: 400 }}>
        {waarde ?? leeg}
      </span>
    </div>
  );
}

function Teamsblok({ speler: s }: { speler: SpelerDetail }) {
  const link = useBeheerLink();
  const groepen = teamhistoriePerSeizoen(s.teamhistorie);
  return (
    <section>
      <h3 className="lhv-detailblok__titel">Teams</h3>
      {groepen.length === 0 && <p className="lhv-persoon__meta">Nog in geen team.</p>}
      {groepen.map((g) => (
        <div key={g.seizoen} className="lhv-gegeven" style={{ alignItems: "flex-start" }}>
          <span className="lhv-gegeven__label lhv-mono">{g.seizoen}</span>
          <span className="lhv-gegeven__waarde" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
            {g.teams.map((t) => (
              <span key={`${t.teamId}-${t.begonnenOp}`}>
                <Link to={link(`/beheer/teams/${t.teamId}`)}>{t.naam}</Link> · {t.type === "vast" ? "vast" : "invaller"}
                {t.rugnummer != null && ` · ${t.rugnummer}`}
                {t.beeindigdOp && (
                  <span className="lhv-gegeven__label" style={{ fontWeight: 400 }}>
                    {" "}
                    (tot {datumTekst(t.beeindigdOp)}
                    {t.eindeReden ? `, ${EINDE_REDEN_LABEL[t.eindeReden]}` : ""})
                  </span>
                )}
              </span>
            ))}
          </span>
        </div>
      ))}
    </section>
  );
}

function Contactblok({ speler: s }: { speler: SpelerDetail }) {
  const nood = s.contacten.label === "noodcontacten";
  return (
    <section>
      <h3 className="lhv-detailblok__titel">
        {nood ? "Noodcontacten" : "Contactpersonen"}
        {nood && (
          <span className="lhv-mono" style={{ fontSize: 12, color: "var(--inkt-zacht)" }}>
            Alleen bellen bij nood
          </span>
        )}
      </h3>
      {s.contacten.items.length === 0 && <p className="lhv-persoon__meta">{nood ? "Nog geen noodcontact" : "Nog geen contactpersoon"}</p>}
      {s.contacten.items.map((c) => (
        <div key={c.id} className="lhv-gegeven" style={{ alignItems: "flex-start" }}>
          <span>
            <strong style={{ fontWeight: 600 }}>{c.naam}</strong>
            {c.relatie && <span className="lhv-gegeven__label"> · {c.relatie}</span>}
          </span>
          <span className="lhv-gegeven__waarde" style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
            {c.telefoon && (
              <a href={`tel:${c.telefoon.replace(/[^\d+]/g, "")}`}>
                <IconPhone {...ICOON} size={16} /> {c.telefoon}
              </a>
            )}
            {c.email && (
              <a href={`mailto:${c.email}`}>
                <IconMail {...ICOON} size={16} /> {c.email}
              </a>
            )}
          </span>
        </div>
      ))}
    </section>
  );
}

function VertrokkenBanner({ speler: s, terugzetten }: { speler: SpelerDetail; terugzetten: boolean }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useSpelerBijgewerkt();
  const navigate = useNavigate();
  const link = useBeheerLink();
  const meld = useMeldFout(["speler", clubId]);
  const m = useMutation({
    mutationFn: () => api<SpelerDetail>(pad(`/spelers/${s.id}/terugzetten`), { body: { versie: s.versie } }),
    onSuccess: (d) => {
      bijgewerkt(d);
      toast(`${spelernaam(d)} staat weer op actief, bij Zonder team`);
      void navigate(link(`/beheer/spelers/${d.id}?lijst=zonder_team`), { replace: true });
    },
    onError: meld,
  });
  return (
    <div className="lhv-banner lhv-banner--grijs lhv-spelerbanner">
      <IconLogout {...ICOON} />
      <span className="lhv-mono lhv-banner__soort">Vertrokken</span>
      <span>
        {s.vertrekdatum ? `Vertrokken op ${datumLang(s.vertrekdatum)}.` : "Vertrokken."}
        {s.bewaartermijnTot && ` Gegevens worden geanonimiseerd op ${datumLang(s.bewaartermijnTot)}.`}
      </span>
      {terugzetten && (
        <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" style={{ marginLeft: "auto" }} disabled={m.isPending} onClick={() => m.mutate()}>
          <IconArrowBackUp {...ICOON} />
          Terugzetten naar actief
        </button>
      )}
    </div>
  );
}
