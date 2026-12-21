/**
 * S16 Speler toevoegen of bewerken: een paneel van rechts (landschap) of volledig scherm (portret) met
 * vijf tabbladen. 01 Basis is verplicht, de rest optioneel; een ingevuld tabblad krijgt een vinkje, een
 * tabblad met een fout een rode teller. Bij toevoegen volgt na naam en geboortejaar de controle op
 * dubbele spelers, met "Toch toevoegen".
 */
import {
  isVolwassen,
  leeftijdscategorie,
  MAX_CONTACTEN,
  type dubbelControleAntwoord,
  type dubbeleSpeler,
  type Geslacht,
  type SpelerDetail,
  type Uitsnede,
} from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { IconAlertTriangle, IconCheck, IconPlus, IconTrash, IconUpload } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { uitsnedeQuery, useFotokeuze } from "../../componenten/bijsnijden";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { Segment } from "../../componenten/blok";
import { ICOON, KeuzeVeld, TekstVeld } from "../../componenten/formulier";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { Paneel } from "../../componenten/paneel";
import { useToast } from "../../componenten/toast";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { useTeams } from "../teams/gegevens";
import { useFotosToegestaan, useSpelerBijgewerkt } from "./gegevens";
import {
  FORMTAB_LABEL,
  FORMTABS,
  GESLACHT_LABEL,
  geboortejaren,
  isEmail,
  POSITIE_LABEL,
  spelernaam,
  tabVanVeld,
  type Formtab,
} from "./regels";

type Dubbel = z.infer<typeof dubbeleSpeler>;
type Contact = { naam: string; relatie: string; email: string; telefoon: string };
type Positie = keyof typeof POSITIE_LABEL;

export type Formwaarden = {
  voornaam: string;
  tussenvoegsel: string;
  achternaam: string;
  geboortejaar: string;
  teamId: string;
  type: "vast" | "invaller";
  rugnummer: string;
  geslacht: Geslacht | "";
  knvbRelatienummer: string;
  voorkeursvoet: "links" | "rechts" | "beide" | "";
  voorkeursposities: Positie[];
  contacten: Contact[];
  fotoToestemming: boolean | null;
};

export const LEEG: Formwaarden = {
  voornaam: "",
  tussenvoegsel: "",
  achternaam: "",
  geboortejaar: "",
  teamId: "",
  type: "vast",
  rugnummer: "",
  geslacht: "",
  knvbRelatienummer: "",
  voorkeursvoet: "",
  voorkeursposities: [],
  contacten: [],
  fotoToestemming: null,
};

function uitDetail(s: SpelerDetail): Formwaarden {
  return {
    ...LEEG,
    voornaam: s.voornaam ?? "",
    tussenvoegsel: s.tussenvoegsel ?? "",
    achternaam: s.achternaam ?? "",
    geboortejaar: String(s.geboortejaar),
    geslacht: s.geslacht ?? "",
    knvbRelatienummer: s.knvbRelatienummer ?? "",
    voorkeursvoet: s.voorkeursvoet ?? "",
    voorkeursposities: s.voorkeursposities,
    contacten: s.contacten.items.map((c) => ({ naam: c.naam, relatie: c.relatie ?? "", email: c.email ?? "", telefoon: c.telefoon ?? "" })),
    fotoToestemming: s.toestemming?.foto ?? null,
  };
}

/** Fouten die de gebruiker vóór het opslaan al ziet, per veld (2.4); dezelfde namen als de API. */
export function formfouten(w: Formwaarden): Record<string, string> {
  const f: Record<string, string> = {};
  if (!w.voornaam.trim()) f.voornaam = "Vul een voornaam in";
  if (!w.achternaam.trim()) f.achternaam = "Vul een achternaam in";
  if (!w.geboortejaar) f.geboortejaar = "Kies een geboortejaar";
  if (w.rugnummer.trim()) {
    const n = Number(w.rugnummer);
    if (!Number.isInteger(n) || n < 1 || n > 99) f["team.rugnummer"] = "Kies een rugnummer van 1 tot en met 99";
  }
  w.contacten.forEach((c, i) => {
    if (!c.naam.trim()) f[`contacten.${i}.naam`] = "Vul een naam in";
    if (c.email.trim() && !isEmail(c.email)) f[`contacten.${i}.email`] = "Vul een geldig e-mailadres in";
  });
  return f;
}

/** Of een optioneel tabblad iets bevat (voor het vinkje). */
export function tabIngevuld(tab: Formtab, w: Formwaarden, heeftTeam = false): boolean {
  switch (tab) {
    case "basis":
      return !!(w.voornaam.trim() && w.achternaam.trim() && w.geboortejaar);
    case "team":
      return !!w.teamId || heeftTeam;
    case "kenmerken":
      return !!(w.geslacht || w.knvbRelatienummer.trim() || w.voorkeursvoet || w.voorkeursposities.length);
    case "contact":
      return w.contacten.length > 0;
    case "toestemming":
      return w.fotoToestemming !== null;
  }
}

const opt = (s: string) => s.trim() || null;
function kenmerkenBody(w: Formwaarden, metFoto: boolean) {
  return {
    voornaam: w.voornaam.trim(),
    tussenvoegsel: opt(w.tussenvoegsel),
    achternaam: w.achternaam.trim(),
    geboortejaar: Number(w.geboortejaar),
    geslacht: w.geslacht || null,
    knvbRelatienummer: opt(w.knvbRelatienummer),
    voorkeursvoet: w.voorkeursvoet || null,
    voorkeursposities: w.voorkeursposities,
    contacten: w.contacten.map((c) => ({ naam: c.naam.trim(), relatie: opt(c.relatie), email: opt(c.email), telefoon: opt(c.telefoon) })),
    ...(metFoto ? { fotoToestemming: w.fotoToestemming } : {}),
  };
}

/** Route /beheer/spelers/nieuw (eventueel ?team=<id> vanuit een team): het paneel boven de lijst. */
export function SpelerNieuw() {
  const [zoek] = useSearchParams();
  return <Spelerformulier speler={null} beginTeam={zoek.get("team") ?? ""} />;
}

export function SpelerBewerken({ speler }: { speler: SpelerDetail }) {
  return <Spelerformulier speler={speler} beginTeam="" />;
}

function Spelerformulier({ speler, beginTeam }: { speler: SpelerDetail | null; beginTeam: string }) {
  const { pad, clubId } = useClubpad();
  const { seizoen } = useBeheer();
  const link = useBeheerLink();
  const navigate = useNavigate();
  const [zoek] = useSearchParams();
  const toast = useToast();
  const bijgewerkt = useSpelerBijgewerkt();
  const meld = useMeldFout(["speler", clubId]);
  const fotosAan = useFotosToegestaan();
  const teams = useTeams("actief");
  const nieuw = speler === null;
  // Bij "Opslaan en nog een" telt het vastgehouden team niet als wijziging.
  const [leeg, setLeeg] = useState<Formwaarden>({ ...LEEG, teamId: beginTeam });
  const bron = speler ? uitDetail(speler) : leeg;
  const [w, setW] = useState<Formwaarden>(bron);
  const [tab, setTab] = useState<Formtab>("basis");
  const [geprobeerd, setGeprobeerd] = useState(false);
  const [serverfout, setServerfout] = useState<ApiFout | null>(null);
  const [dubbelBevestigd, setDubbelBevestigd] = useState(false);
  const [dubbel, setDubbel] = useState<Dubbel[]>([]);
  const metFoto = speler ? speler.toestemming !== null : fotosAan === true;
  const tabs = FORMTABS.filter((t) => t !== "toestemming" || metFoto);
  const gewijzigd = JSON.stringify(w) !== JSON.stringify(bron);
  const [klaar, setKlaar] = useState(false);
  const zet = (n: Partial<Formwaarden>) => {
    setW((o) => ({ ...o, ...n }));
    setServerfout(null);
  };

  // Controle op dubbele spelers zodra naam en geboortejaar zijn ingevuld (alleen bij toevoegen).
  const naamJaar = { voornaam: w.voornaam.trim(), achternaam: w.achternaam.trim(), geboortejaar: Number(w.geboortejaar) };
  const [vertraagd, setVertraagd] = useState(naamJaar);
  useEffect(() => {
    const t = setTimeout(() => setVertraagd(naamJaar), 400);
    return () => clearTimeout(t);
  }, [naamJaar.voornaam, naamJaar.achternaam, naamJaar.geboortejaar]);
  const controle = useQuery({
    queryKey: ["dubbel", clubId, vertraagd],
    queryFn: () => api<z.infer<typeof dubbelControleAntwoord>>(pad("/spelers/dubbel"), { body: { rijen: [vertraagd] } }),
    enabled: nieuw && !!vertraagd.voornaam && !!vertraagd.achternaam && vertraagd.geboortejaar > 0,
    staleTime: 30_000,
  });
  const gevonden = controle.data?.rijen[0]?.spelers ?? dubbel;
  const toonDubbel = nieuw && !dubbelBevestigd && gevonden.length > 0;

  const lokaal = formfouten(w);
  const fouten: Record<string, string> = { ...(geprobeerd ? lokaal : {}) };
  for (const v of serverfout?.velden ?? []) fouten[v.veld] = v.melding;
  // Een fout in een tabblad dat de gebruiker nog niet bekeek, telt altijd (rugnummer, e-mail).
  for (const [k, m] of Object.entries(lokaal)) if (!/^(voornaam|achternaam|geboortejaar)$/.test(k)) fouten[k] = m;
  const foutenIn = (t: Formtab) => Object.keys(fouten).filter((k) => tabVanVeld(k) === t).length;

  // Na opslaan pas navigeren als de waarschuwing over onopgeslagen wijzigingen uit staat (effect hieronder).
  const [naar, setNaar] = useState<string | null>(null);
  const doelVan = (spelerId?: string) => {
    const lijst = zoek.get("lijst");
    return spelerId ? `/beheer/spelers/${spelerId}${lijst ? `?lijst=${lijst}` : ""}` : "/beheer/spelers";
  };
  useEffect(() => {
    if (naar) void navigate(link(naar));
  }, [naar]);
  const sluiten = (spelerId?: string, opgeslagen = false) => {
    if (!opgeslagen) return void navigate(link(doelVan(spelerId)));
    setKlaar(true);
    setNaar(doelVan(spelerId));
  };

  const opslaan = useMutation({
    mutationFn: async (nogEen: boolean) => {
      if (speler) {
        const nu = kenmerkenBody(w, metFoto);
        const was = kenmerkenBody(bron, metFoto) as Record<string, unknown>;
        const wijzigingen = Object.fromEntries(Object.entries(nu).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k])));
        return { d: await api<SpelerDetail>(pad(`/spelers/${speler.id}`), { methode: "PATCH", body: { versie: speler.versie, ...wijzigingen } }), nogEen };
      }
      const body = {
        ...kenmerkenBody(w, metFoto),
        team: w.teamId ? { teamId: w.teamId, type: w.type, rugnummer: w.rugnummer.trim() ? Number(w.rugnummer) : null } : null,
        dubbelBevestigd,
      };
      return { d: await api<SpelerDetail>(pad("/spelers"), { body }), nogEen };
    },
    onSuccess: ({ d, nogEen }) => {
      bijgewerkt(d);
      if (speler) {
        toast(`${spelernaam(d)} opgeslagen`);
        return sluiten(d.id, true);
      }
      toast(`${spelernaam(d)} toegevoegd`);
      if (nogEen) {
        // "Opslaan en nog een" houdt het gekozen team vast.
        const volgende = { ...LEEG, teamId: w.teamId, type: w.type };
        setLeeg(volgende);
        setW(volgende);
        setTab("basis");
        setGeprobeerd(false);
        setDubbelBevestigd(false);
        setDubbel([]);
        return;
      }
      sluiten(d.id, true);
    },
    onError: (e) => {
      if (e instanceof ApiFout && e.fout === "mogelijk_dubbel") {
        setDubbel((e.gegevens.spelers as Dubbel[] | undefined) ?? []);
        setTab("basis");
        return;
      }
      const f = meld(e);
      setServerfout(f);
      const eerste = f?.velden[0];
      if (eerste) setTab(tabVanVeld(eerste.veld));
    },
  });

  const versturen = (nogEen: boolean) => {
    setGeprobeerd(true);
    const eerste = Object.keys(lokaal)[0];
    if (eerste) return setTab(tabVanVeld(eerste));
    opslaan.mutate(nogEen);
  };

  const team = (teams.data?.items ?? []).find((t) => t.id === w.teamId);
  const jaar = Number(w.geboortejaar);
  const volwassen = seizoen && jaar ? isVolwassen(jaar, seizoen.naam) : false;
  const contactTitel = volwassen ? "Noodcontacten" : "Contactpersonen";
  const titel = speler ? `${spelernaam(speler)} bewerken` : "Speler toevoegen";
  const kicker = speler ? "Spelers · Bewerken" : team ? `Spelers · ${team.naam}` : "Spelers";

  return (
    <>
      <Onopgeslagen gewijzigd={gewijzigd && !klaar} />
      <Paneel
        breed
        kicker={kicker}
        titel={titel}
        bijSluiten={() => sluiten(speler?.id)}
        bijVersturen={(e) => {
          e.preventDefault();
          versturen(false);
        }}
        voet={
          <>
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => sluiten(speler?.id)}>
              Annuleren
            </button>
            <span style={{ display: "flex", gap: "var(--ruimte-3)" }}>
              {nieuw && (
                <button type="button" className="lhv-knop lhv-knop--secundair" disabled={opslaan.isPending} onClick={() => versturen(true)}>
                  Opslaan en nog een
                </button>
              )}
              <button type="submit" className="lhv-knop lhv-knop--primair" disabled={opslaan.isPending || (!nieuw && !gewijzigd)}>
                Opslaan
              </button>
            </span>
          </>
        }
      >
        <div className="lhv-formtabs lhv-formtabs--paneel" role="tablist" aria-label="Onderdelen">
          {tabs.map((t, i) => {
            const n = foutenIn(t);
            const ingevuld = tabIngevuld(t, w, !!speler?.teams.length);
            return (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                className={`lhv-formtab${t === "basis" ? " lhv-formtab--verplicht" : ""}${ingevuld ? " lhv-formtab--klaar" : ""}`}
                onClick={() => setTab(t)}
              >
                <span className="lhv-formtab__naam">
                  <span className="lhv-mono">{String(i + 1).padStart(2, "0")}</span>
                  {t === "contact" ? (volwassen ? "Noodcontact" : "Contact") : FORMTAB_LABEL[t]}
                  {n > 0 ? (
                    <span className="lhv-formtab__fout" aria-label={`${n} ${n === 1 ? "fout" : "fouten"}`}>
                      {n}
                    </span>
                  ) : (
                    ingevuld && <IconCheck {...ICOON} size={16} className="lhv-ico lhv-formtab__vink" aria-label="Ingevuld" />
                  )}
                </span>
                <span className="lhv-formtab__soort">{t === "basis" ? "Verplicht" : "Optioneel"}</span>
              </button>
            );
          })}
        </div>

        {tab === "basis" && (
          <div className="lhv-sectie" role="tabpanel">
            {nieuw && <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>Meer is niet nodig om de speler op te slaan.</p>}
            <div className="lhv-rij3">
              <TekstVeld label="Voornaam" verplicht autoComplete="off" waarde={w.voornaam} bijWijzigen={(voornaam) => zet({ voornaam })} fout={fouten.voornaam} />
              <TekstVeld label="Tussenvoegsel" autoComplete="off" waarde={w.tussenvoegsel} bijWijzigen={(tussenvoegsel) => zet({ tussenvoegsel })} fout={fouten.tussenvoegsel} />
              <TekstVeld label="Achternaam" verplicht autoComplete="off" waarde={w.achternaam} bijWijzigen={(achternaam) => zet({ achternaam })} fout={fouten.achternaam} />
            </div>
            <div className="lhv-rij2">
              <KeuzeVeld
                label="Geboortejaar *"
                waarde={w.geboortejaar}
                opties={[{ waarde: "", label: "Kies een jaar" }, ...geboortejaren().map((j) => ({ waarde: String(j), label: String(j) }))]}
                bijWijzigen={(geboortejaar) => zet({ geboortejaar })}
                hulp={seizoen && jaar ? `${leeftijdscategorie(jaar, seizoen.naam) === "Senioren" ? "Senioren" : `Leeftijdsklasse ${leeftijdscategorie(jaar, seizoen.naam)}`} in ${seizoen.naam}` : undefined}
                fout={fouten.geboortejaar}
              />
            </div>
            {toonDubbel && (
              <div className="lhv-melding" role="status">
                <IconAlertTriangle {...ICOON} className="lhv-ico lhv-melding__icoon" />
                <div style={{ flex: 1 }}>
                  <strong>
                    Er is al een speler {gevonden[0]!.naam} uit {gevonden[0]!.geboortejaar}
                    {gevonden[0]!.status !== "actief" ? " (vertrokken)" : ""}.
                  </strong>{" "}
                  <Link to={link(`/beheer/spelers/${gevonden[0]!.id}`)} target="_blank">
                    Bekijk deze speler
                  </Link>{" "}
                  of voeg toch een nieuwe toe.
                  {gevonden.length > 1 && <span> Er zijn {gevonden.length} spelers met deze naam en dit jaar.</span>}
                </div>
                <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => setDubbelBevestigd(true)}>
                  Toch toevoegen
                </button>
              </div>
            )}
            {nieuw && (
              <div className="lhv-volgende">
                <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
                  Later aanvullen kan ook
                </span>
                <div className="lhv-volgende__lijst">
                  {tabs
                    .filter((t) => t !== "basis")
                    .map((t) => (
                      <button key={t} type="button" className="lhv-volgende__item" style={{ font: "inherit", textAlign: "left", cursor: "pointer" }} onClick={() => setTab(t)}>
                        <strong>{t === "contact" ? contactTitel : FORMTAB_LABEL[t]}</strong>
                        <span>
                          {t === "team"
                            ? team
                              ? team.naam
                              : "Vast of invaller, rugnummer"
                            : t === "kenmerken"
                              ? "Geslacht, voet, posities"
                              : t === "contact"
                                ? `Maximaal ${MAX_CONTACTEN}`
                                : "Profielfoto"}
                        </span>
                      </button>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "team" && (
          <div className="lhv-sectie" role="tabpanel">
            {speler ? (
              <>
                {speler.teams.length ? (
                  speler.teams.map((t) => (
                    <div key={t.teamId} className="lhv-gegeven">
                      <span>{t.naam}</span>
                      <span className="lhv-gegeven__waarde">
                        {t.type === "vast" ? "Vast" : "Invaller"}
                        {t.rugnummer != null && ` · ${t.rugnummer}`}
                      </span>
                    </div>
                  ))
                ) : (
                  <p style={{ margin: 0 }}>{spelernaam(speler)} staat nog in geen team.</p>
                )}
                <p className="lhv-persoon__meta" style={{ margin: 0 }}>
                  Een ander team kies je in het spelerdetail via Meer › Naar ander team; het rugnummer wijzig je in de selectie van het team.
                </p>
              </>
            ) : (
              <>
                <KeuzeVeld
                  label={`Team in ${seizoen?.naam ?? "het seizoen"}`}
                  waarde={w.teamId}
                  opties={[{ waarde: "", label: "Geen team" }, ...(teams.data?.items ?? []).map((t) => ({ waarde: t.id, label: t.naam }))]}
                  bijWijzigen={(teamId) => zet({ teamId })}
                  fout={fouten["team.teamId"]}
                />
                {w.teamId && (
                  <>
                    <div className="lhv-veld">
                      <span className="lhv-veld__label">Rol in het team</span>
                      <Segment
                        label="Rol in het team"
                        opties={[
                          { waarde: "vast", label: "Vast" },
                          { waarde: "invaller", label: "Invaller" },
                        ]}
                        waarde={w.type}
                        bijWijzigen={(type) => zet({ type })}
                      />
                    </div>
                    <TekstVeld label="Rugnummer" inputMode="numeric" waarde={w.rugnummer} bijWijzigen={(rugnummer) => zet({ rugnummer })} hulp="Optioneel; vrij binnen het team" fout={fouten["team.rugnummer"]} />
                  </>
                )}
              </>
            )}
          </div>
        )}

        {tab === "kenmerken" && (
          <div className="lhv-sectie" role="tabpanel">
            <div className="lhv-rij2">
              <KeuzeVeld
                label="Geslacht"
                waarde={w.geslacht}
                opties={[{ waarde: "" as const, label: "Niet ingevuld" }, ...(Object.keys(GESLACHT_LABEL) as Geslacht[]).map((g) => ({ waarde: g, label: GESLACHT_LABEL[g] }))]}
                bijWijzigen={(geslacht) => zet({ geslacht })}
                fout={fouten.geslacht}
              />
              <TekstVeld label="KNVB-relatienummer" autoComplete="off" waarde={w.knvbRelatienummer} bijWijzigen={(knvbRelatienummer) => zet({ knvbRelatienummer })} fout={fouten.knvbRelatienummer} />
            </div>
            <div className="lhv-veld">
              <span className="lhv-veld__label">Voorkeursvoet</span>
              <Segment
                label="Voorkeursvoet"
                opties={[
                  { waarde: "", label: "Onbekend" },
                  { waarde: "links", label: "Links" },
                  { waarde: "rechts", label: "Rechts" },
                  { waarde: "beide", label: "Beide" },
                ]}
                waarde={w.voorkeursvoet}
                bijWijzigen={(voorkeursvoet) => zet({ voorkeursvoet })}
              />
            </div>
            <div className="lhv-veld">
              <span className="lhv-veld__label">Voorkeursposities</span>
              <div className="lhv-tags" role="group" aria-label="Voorkeursposities">
                {(Object.keys(POSITIE_LABEL) as Positie[]).map((p) => {
                  const aan = w.voorkeursposities.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={aan}
                      className={`lhv-tag${aan ? " lhv-tag--aan" : ""}`}
                      onClick={() => zet({ voorkeursposities: aan ? w.voorkeursposities.filter((x) => x !== p) : [...w.voorkeursposities, p] })}
                    >
                      {aan && <IconCheck size={14} stroke={2.5} aria-hidden="true" />}
                      {POSITIE_LABEL[p]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === "contact" && (
          <div className="lhv-sectie" role="tabpanel">
            <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>
              {volwassen
                ? "Wie bellen we bij nood? Alleen voor noodgevallen; maximaal twee."
                : "Ouders of verzorgers; maximaal twee. Bij een speler van 18 of ouder heten dit noodcontacten."}
            </p>
            {w.contacten.map((c, i) => {
              const wijzig = (n: Partial<Contact>) => zet({ contacten: w.contacten.map((x, j) => (j === i ? { ...x, ...n } : x)) });
              return (
                <div key={i} className="lhv-contact">
                  <div className="lhv-contact__kop">
                    <strong>
                      {volwassen ? "Noodcontact" : "Contactpersoon"} {i + 1}
                    </strong>
                    <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => zet({ contacten: w.contacten.filter((_, j) => j !== i) })}>
                      <IconTrash {...ICOON} />
                      Verwijderen
                    </button>
                  </div>
                  <div className="lhv-rij2">
                    <TekstVeld label="Naam" verplicht autoComplete="off" waarde={c.naam} bijWijzigen={(naam) => wijzig({ naam })} fout={fouten[`contacten.${i}.naam`]} />
                    <TekstVeld label="Relatie" placeholder="Bijv. moeder" autoComplete="off" waarde={c.relatie} bijWijzigen={(relatie) => wijzig({ relatie })} fout={fouten[`contacten.${i}.relatie`]} />
                    <TekstVeld label="E-mail" type="email" autoComplete="off" waarde={c.email} bijWijzigen={(email) => wijzig({ email })} fout={fouten[`contacten.${i}.email`]} />
                    <TekstVeld label="Telefoon" type="tel" autoComplete="off" waarde={c.telefoon} bijWijzigen={(telefoon) => wijzig({ telefoon })} fout={fouten[`contacten.${i}.telefoon`]} />
                  </div>
                </div>
              );
            })}
            {w.contacten.length < MAX_CONTACTEN && (
              <button
                type="button"
                className="lhv-knop lhv-knop--secundair"
                style={{ alignSelf: "flex-start" }}
                onClick={() => zet({ contacten: [...w.contacten, { naam: "", relatie: "", email: "", telefoon: "" }] })}
              >
                <IconPlus {...ICOON} />
                {volwassen ? "Noodcontact toevoegen" : "Contactpersoon toevoegen"}
              </button>
            )}
          </div>
        )}

        {tab === "toestemming" && metFoto && (
          <div className="lhv-sectie" role="tabpanel">
            <div className="lhv-veld">
              <span className="lhv-veld__label">Toestemming voor een profielfoto</span>
              <Segment
                label="Toestemming voor een profielfoto"
                opties={[
                  { waarde: "onbekend", label: "Nog niet gevraagd" },
                  { waarde: "ja", label: "Ja" },
                  { waarde: "nee", label: "Nee" },
                ]}
                waarde={w.fotoToestemming === null ? "onbekend" : w.fotoToestemming ? "ja" : "nee"}
                bijWijzigen={(k) => zet({ fotoToestemming: k === "onbekend" ? null : k === "ja" })}
              />
            </div>
            <p className="lhv-persoon__meta" style={{ margin: 0 }}>
              De datum en wie de toestemming vastlegde, worden bewaard. Zonder toestemming wordt geen foto getoond.
            </p>
            {w.fotoToestemming &&
              (speler && bron.fotoToestemming ? (
                <Fotoupload speler={speler} />
              ) : (
                <div className="lhv-uploaden">
                  <IconUpload {...ICOON} />
                  <span>Na het opslaan kun je hier een foto uploaden.</span>
                </div>
              ))}
          </div>
        )}
      </Paneel>
    </>
  );
}

/** Profielfoto uploaden of verwijderen (B6): PNG of JPEG tot 2 MB; de API snijdt bij en maakt hem zwart-wit. */
function Fotoupload({ speler }: { speler: SpelerDetail }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useSpelerBijgewerkt();
  const meld = useMeldFout(["speler", clubId]);
  const m = useMutation({
    mutationFn: (f: { bestand: File; uitsnede?: Uitsnede } | null) =>
      f
        ? api<SpelerDetail>(pad(`/spelers/${speler.id}/profielfoto${uitsnedeQuery(f.uitsnede)}`), { methode: "PUT", bestand: f.bestand })
        : api<SpelerDetail>(pad(`/spelers/${speler.id}/profielfoto`), { methode: "DELETE" }),
    onSuccess: (d, f) => {
      keuze.sluit();
      bijgewerkt(d);
      toast(f ? "Profielfoto opgeslagen" : "Profielfoto verwijderd");
    },
    onError: meld,
  });
  const keuze = useFotokeuze({
    kicker: `${spelernaam(speler)} · Speler`,
    bezig: m.isPending,
    bijUpload: (bestand, uitsnede) => m.mutate({ bestand, uitsnede }),
    bijFout: (melding) => toast(melding, "fout"),
  });
  return (
    <div className="lhv-uploaden">
      <span className="lhv-detailkop__foto lhv-fotovoorbeeld" aria-hidden="true">
        {speler.profielfoto ? <img src={speler.profielfoto} alt="" /> : spelernaam(speler).charAt(0)}
      </span>
      <div style={{ flex: 1 }}>
        <strong>{speler.profielfoto ? "Profielfoto" : "Nog geen foto"}</strong>
        <div className="lhv-persoon__meta">PNG of JPEG, maximaal 2 MB. Wordt vierkant bijgesneden en zwart-wit getoond.</div>
      </div>
      {keuze.elementen}
      <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" disabled={m.isPending} onClick={keuze.kies}>
        <IconUpload {...ICOON} />
        {speler.profielfoto ? "Vervangen" : "Foto uploaden"}
      </button>
      {speler.profielfoto && (
        <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" disabled={m.isPending} onClick={() => m.mutate(null)}>
          Verwijderen
        </button>
      )}
    </div>
  );
}
