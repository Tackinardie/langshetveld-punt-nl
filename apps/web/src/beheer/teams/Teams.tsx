/**
 * S11 Teamoverzicht: alle teams van het gekozen seizoen, gegroepeerd per categorie, met spelers, staf,
 * trainingsdagen en signalen. Tabbladen Alle teams en Gearchiveerd. Een technisch coördinator ziet de
 * teams binnen zijn bereik, zonder Team toevoegen en zonder rijmenu.
 */
import { TEAMSIGNAAL, type Teamsignaal } from "@langshetveld/shared";
import { IconArrowBackUp, IconChevronDown, IconChevronRight, IconDots, IconPencil, IconPlus, IconSearch, IconShirtSport, IconArchive, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { Link, NavLink, useNavigate, useSearchParams } from "react-router";
import { LaadFout, LegeStaat } from "../../componenten/blok";
import { ICOON } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { SkeletBlok } from "../../componenten/skelet";
import { useBeheer, useBeheerLink } from "../omgeving";
import { Archiveren } from "./Archiveren";
import { useTeams } from "./gegevens";
import { dagenTekst, filterTeams, SIGNAAL_LABEL, spelersTekst, teamgroepen, volledigeNaam, type TeamRij } from "./regels";
import { spelvormTekst } from "../club/teksten";

export function Teams({ status }: { status: "actief" | "gearchiveerd" }) {
  const { mag, alleenLezen, seizoen } = useBeheer();
  const link = useBeheerLink();
  const navigate = useNavigate();
  const [zoek, setZoek] = useSearchParams();
  const actief = useTeams("actief");
  const gearchiveerd = useTeams("gearchiveerd");
  const q = status === "actief" ? actief : gearchiveerd;
  const beheren = mag("team.beheren") === "ja" && !alleenLezen;

  const [tekst, setTekst] = useState("");
  const [categorie, setCategorie] = useState<string | null>(null);
  const filterUitAdres = zoek.get("filter");
  const [signaal, setSignaal] = useState<Teamsignaal | null>(
    (TEAMSIGNAAL as readonly string[]).includes(filterUitAdres ?? "") ? (filterUitAdres as Teamsignaal) : null,
  );
  const [dicht, setDicht] = useState<Set<string>>(new Set());
  const [archiveren, setArchiveren] = useState<TeamRij | null>(null);

  const zetSignaal = (s: Teamsignaal | null) => {
    setSignaal(s);
    // Het filter uit een link (Overzicht) hoort niet te blijven staan als de gebruiker het wijzigt.
    if (zoek.has("filter")) {
      zoek.delete("filter");
      setZoek(zoek, { replace: true });
    }
  };
  const wis = () => {
    setTekst("");
    setCategorie(null);
    zetSignaal(null);
  };

  const items = q.data?.items ?? [];
  const zichtbaar = filterTeams(items, { zoek: tekst, categorie, signaal });
  const groepen = teamgroepen(zichtbaar);
  const alleGroepen = teamgroepen(items).map((g) => g.naam);
  const gefilterd = !!tekst || !!categorie || !!signaal;
  const aantal = actief.data?.aantalActief;

  return (
    <>
      <div className="lhv-paginakop lhv-paginakop--compact">
        <div>
          <div className="lhv-mono lhv-paginakop__kicker">03 · Teams</div>
          <h1 className="lhv-paginakop__titel">Teams{aantal !== undefined && ` (${aantal})`}</h1>
        </div>
        {beheren && (
          <Link className="lhv-knop lhv-knop--primair lhv-paginakop__actie" to={link("/beheer/teams/nieuw")}>
            <IconPlus {...ICOON} />
            Team toevoegen
          </Link>
        )}
      </div>
      <nav className="lhv-tabbladen" aria-label="Teams">
        <NavLink end to={link("/beheer/teams")} className="lhv-tabblad">
          Alle teams{actief.data && ` · ${actief.data.items.length}`}
        </NavLink>
        <NavLink to={link("/beheer/teams/gearchiveerd")} className="lhv-tabblad">
          Gearchiveerd{gearchiveerd.data && ` · ${gearchiveerd.data.items.length}`}
        </NavLink>
      </nav>

      {q.isError ? (
        <LaadFout opnieuw={() => void q.refetch()} />
      ) : !q.data ? (
        <SkeletBlok regels={8} />
      ) : items.length === 0 ? (
        status === "actief" ? (
          <LegeStaat
            icoon={<IconShirtSport {...ICOON} />}
            titel={`Nog geen teams in seizoen ${q.data.seizoen.naam}`}
            acties={
              beheren && (
                <>
                  <Link className="lhv-knop lhv-knop--primair" to={link("/beheer/teams/nieuw")}>
                    <IconPlus {...ICOON} />
                    Team toevoegen
                  </Link>
                  {q.data.vorigSeizoenHeeftTeams && mag("seizoen.beheren") === "ja" && (
                    <Link className="lhv-knop lhv-knop--secundair" to="/beheer/seizoenen/nieuw">
                      <IconArrowBackUp {...ICOON} />
                      Teams overnemen uit vorig seizoen
                    </Link>
                  )}
                </>
              )
            }
          >
            {beheren
              ? q.data.vorigSeizoenHeeftTeams
                ? "Maak teams één voor één aan, of neem de teams van het vorige seizoen over. Bij overnemen schuiven teams een leeftijdsklasse door en kies je per team wat er gebeurt."
                : "Maak teams één voor één aan, met staf en spelers."
              : "Er staan nog geen teams in dit seizoen."}
          </LegeStaat>
        ) : (
          <LegeStaat icoon={<IconArchive {...ICOON} />} titel="Geen gearchiveerde teams">
            Een gearchiveerd team staat hier, met zijn historie. Je kunt het herstellen.
          </LegeStaat>
        )
      ) : (
        <div className="lhv-overzicht">
          <div className="lhv-filters">
            <label className="lhv-zoekveld" style={{ maxWidth: 300 }}>
              <IconSearch {...ICOON} />
              <input type="search" placeholder="Zoek op teamnaam" aria-label="Zoek op teamnaam" value={tekst} onChange={(e) => setTekst(e.target.value)} />
            </label>
            <Filtermenu
              label="Categorie"
              waarde={categorie}
              opties={alleGroepen.map((g) => ({ waarde: g, label: g }))}
              bijWijzigen={setCategorie}
            />
            {status === "actief" && (
              <Filtermenu
                label="Signaal"
                waarde={signaal}
                opties={TEAMSIGNAAL.map((s) => ({ waarde: s, label: SIGNAAL_LABEL[s] }))}
                bijWijzigen={zetSignaal}
              />
            )}
            {gefilterd && (
              <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={wis}>
                <IconX {...ICOON} />
                Wis filters
              </button>
            )}
          </div>
          {zichtbaar.length === 0 ? (
            <p className="lhv-leeg__tekst">Geen teams gevonden met deze filters.</p>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="lhv-tabel lhv-teamtabel">
                <thead>
                  <tr>
                    <th>Team</th>
                    <th>Spelvorm</th>
                    <th>Spelers</th>
                    <th>Coach</th>
                    <th>Staf</th>
                    <th>Training</th>
                    {status === "actief" && <th>Signaal</th>}
                    <th>
                      <span className="lhv-visueel-verborgen">Acties</span>
                    </th>
                  </tr>
                </thead>
                {groepen.map((g) => {
                  const open = !dicht.has(g.naam);
                  return (
                    <tbody key={g.naam}>
                      <tr className="lhv-groepkop">
                        <td colSpan={status === "actief" ? 8 : 7}>
                          <button
                            type="button"
                            className="lhv-groepkop__naam lhv-knop--kaal"
                            aria-expanded={open}
                            onClick={() => setDicht((d) => (d.has(g.naam) ? new Set([...d].filter((x) => x !== g.naam)) : new Set([...d, g.naam])))}
                          >
                            {open ? <IconChevronDown {...ICOON} /> : <IconChevronRight {...ICOON} />}
                            {g.naam}
                            <span className="lhv-groepkop__tel">
                              {g.teams.length} {g.teams.length === 1 ? "team" : "teams"} · {g.spelers} spelers
                            </span>
                          </button>
                        </td>
                      </tr>
                      {open &&
                        g.teams.map((t) => (
                          <tr key={t.id} className="lhv-klikrij" onClick={() => navigate(link(`/beheer/teams/${t.id}`))}>
                            <td>
                              <Link className="lhv-teamnaam" to={link(`/beheer/teams/${t.id}`)} onClick={(e) => e.stopPropagation()}>
                                {t.naam}
                              </Link>
                            </td>
                            <td>
                              {spelvormTekst(t.spelvorm)}
                              {t.spelvormAfwijkend && <span className="lhv-label-afwijkend">Afwijkend</span>}
                            </td>
                            <td className="lhv-tabel__nummer">{spelersTekst(t)}</td>
                            <td>{t.coaches.length ? t.coaches.map(volledigeNaam).join(", ") : "—"}</td>
                            <td className="lhv-tabel__nummer">{t.overigeStaf}</td>
                            <td>{dagenTekst(t.trainingdagen)}</td>
                            {status === "actief" && (
                              <td>
                                {t.signalen.map((s) => (
                                  <span key={s} className="lhv-signaaltekst" style={{ marginRight: 12 }}>
                                    {SIGNAAL_LABEL[s]}
                                  </span>
                                ))}
                              </td>
                            )}
                            <td style={{ width: 56, textAlign: "right" }} onClick={(e) => e.stopPropagation()}>
                              {beheren && status === "actief" && (
                                <Keuzemenu
                                  rechts
                                  knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon"
                                  knopLabel={`Acties voor ${t.naam}`}
                                  knop={<IconDots {...ICOON} />}
                                >
                                  {(sluit) => (
                                    <>
                                      <button
                                        type="button"
                                        role="menuitem"
                                        className="lhv-menu__item"
                                        onClick={() => (sluit(), navigate(link(`/beheer/teams/${t.id}/bewerken`)))}
                                      >
                                        <IconPencil {...ICOON} />
                                        Bewerken
                                      </button>
                                      <div className="lhv-menu__scheiding" />
                                      <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), setArchiveren(t))}>
                                        <IconArchive {...ICOON} />
                                        Archiveren
                                      </button>
                                    </>
                                  )}
                                </Keuzemenu>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  );
                })}
              </table>
            </div>
          )}
          {status === "gearchiveerd" && (
            <p className="lhv-mono" style={{ color: "var(--inkt-zacht)", fontSize: 12 }}>
              Open een gearchiveerd team om het te herstellen{seizoen ? ` in ${seizoen.naam}` : ""}.
            </p>
          )}
        </div>
      )}
      {archiveren && <Archiveren teamId={archiveren.id} kicker={`${archiveren.naam} · Teams`} bijSluiten={() => setArchiveren(null)} />}
    </>
  );
}

/** Een filterknop met een keuzemenu: "Categorie" of, als er iets gekozen is, "Categorie: JO". */
export function Filtermenu<T extends string>({
  label,
  waarde,
  opties,
  bijWijzigen,
}: {
  label: string;
  waarde: T | null;
  opties: { waarde: T; label: string }[];
  bijWijzigen: (w: T | null) => void;
}) {
  const gekozen = opties.find((o) => o.waarde === waarde);
  return (
    <Keuzemenu
      knopKlasse={`lhv-filter${gekozen ? " lhv-filter--aan" : ""}`}
      knopLabel={gekozen ? `${label}: ${gekozen.label}` : label}
      knop={
        <>
          {gekozen ? `${label}: ${gekozen.label}` : label}
          <IconChevronDown {...ICOON} />
        </>
      }
    >
      {(sluit) => (
        <>
          {gekozen && (
            <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), bijWijzigen(null))}>
              Alle
            </button>
          )}
          {opties.map((o) => (
            <button
              key={o.waarde}
              type="button"
              role="menuitem"
              aria-current={o.waarde === waarde || undefined}
              className="lhv-menu__item"
              onClick={() => (sluit(), bijWijzigen(o.waarde))}
            >
              {o.label}
            </button>
          ))}
        </>
      )}
    </Keuzemenu>
  );
}
