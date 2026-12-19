/**
 * S20 Staf uitnodigen: paneel van rechts met 01 Persoon, 02 Rollen in teams, 03 Clubrol en 04
 * Uitnodigingsmail. Bij het e-mailadres meldt de app vooraf wat er gebeurt (nieuw account, bestaand
 * account, openstaande uitnodiging of bestaand staflid). "Versturen en nog iemand" houdt het paneel open.
 */
import {
  PERSOONLIJKE_BOODSCHAP_MAX,
  type mailVoorbeeld,
  type uitnodigenAntwoord,
  type uitnodigenControleAntwoord,
} from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { IconAlertTriangle, IconMail, IconPlus, IconUserCheck, IconX } from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { ICOON, TekstVeld } from "../../componenten/formulier";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { Paneel } from "../../componenten/paneel";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { useTeams } from "../teams/gegevens";
import { bereikFout, Clubrolkiezer, naarClubrolInvoer, type Clubrolkeuze } from "./Bereik";
import { useStafBijgewerkt, useStaflid } from "./gegevens";
import { legeRolregel, ROL_OPTIES, rolregelFout, rolregelsNaarInvoer, type Rolregel } from "./regels";

type Situatie = z.infer<typeof uitnodigenControleAntwoord>;
type Antwoord = z.infer<typeof uitnodigenAntwoord>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Waarden = { email: string; voornaam: string; achternaam: string; telefoon: string; boodschap: string };
const LEEG: Waarden = { email: "", voornaam: "", achternaam: "", telefoon: "", boodschap: "" };

export function StafUitnodigen() {
  const { pad, clubId } = useClubpad();
  const { seizoen } = useBeheer();
  const [zoek] = useSearchParams();
  const navigate = useNavigate();
  const link = useBeheerLink();
  const toast = useToast();
  const bijgewerkt = useStafBijgewerkt();
  const meld = useMeldFout(["staf", clubId]);
  const teams = useTeams("actief");
  const beginClubrol = zoek.get("clubrol") === "clubbeheerder" ? "clubbeheerder" : zoek.get("clubrol") === "technisch_coordinator" ? "technisch_coordinator" : "geen";
  const leegRol: Clubrolkeuze = { clubrol: beginClubrol, heleClub: true, lichtingIds: [] };
  const [w, setW] = useState<Waarden>(LEEG);
  const [regels, setRegels] = useState<Rolregel[]>(() => (beginClubrol === "geen" ? [legeRolregel()] : []));
  const [clubrol, setClubrol] = useState<Clubrolkeuze>(leegRol);
  const [geprobeerd, setGeprobeerd] = useState(false);
  const [serverfout, setServerfout] = useState<ApiFout | null>(null);
  const [voorbeeld, setVoorbeeld] = useState<z.infer<typeof mailVoorbeeld> | null>(null);
  const [naar, setNaar] = useState<string | null>(null);

  const zet = (n: Partial<Waarden>) => {
    setW((o) => ({ ...o, ...n }));
    setServerfout(null);
  };

  // Vooraf melden wat er gebeurt bij dit adres.
  const email = w.email.trim().toLowerCase();
  const [vertraagd, setVertraagd] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setVertraagd(EMAIL.test(email) ? email : ""), 400);
    return () => clearTimeout(t);
  }, [email]);
  const controle = useQuery({
    queryKey: ["uitnodigen-controle", clubId, vertraagd],
    queryFn: () => api<Situatie>(pad("/staf/uitnodigen/controle"), { body: { email: vertraagd } }),
    enabled: !!vertraagd,
    staleTime: 30_000,
  });
  const situatie = vertraagd && vertraagd === email ? controle.data : undefined;
  const bestaand = situatie?.situatie === "bestaand_account" || situatie?.situatie === "bestaand_staflid";
  const staflid = useStaflid(situatie?.staflidId ?? undefined);
  const heeftAl = (r: Rolregel) => !!staflid.data?.rollen.some((x) => x.teamId === r.teamId && x.rol === r.rol);

  const invoerRollen = rolregelsNaarInvoer(regels.filter((r) => !heeftAl(r)));
  const lokaal: Record<string, string> = {};
  if (!EMAIL.test(email)) lokaal.email = email ? "Vul een geldig e-mailadres in" : "Vul een e-mailadres in";
  if (!w.voornaam.trim()) lokaal.voornaam = "Vul een voornaam in";
  if (!w.achternaam.trim()) lokaal.achternaam = "Vul een achternaam in";
  const regelfouten = regels.map((r) => rolregelFout(r, regels));
  const bf = bereikFout(clubrol);
  const geenRol = invoerRollen.length === 0 && clubrol.clubrol === "geen";
  const fouten: Record<string, string> = geprobeerd ? { ...lokaal } : {};
  for (const v of serverfout?.velden ?? []) fouten[v.veld] = v.melding;
  const kanVersturen = Object.keys(lokaal).length === 0 && regelfouten.every((f) => !f) && !bf && !geenRol;
  const gewijzigd = JSON.stringify(w) !== JSON.stringify(LEEG) || regels.some((r) => r.teamId || r.rol) || clubrol.clubrol !== beginClubrol;

  const body = () => ({
    email,
    voornaam: w.voornaam.trim(),
    achternaam: w.achternaam.trim(),
    telefoon: w.telefoon.trim() || null,
    rollen: invoerRollen,
    ...naarClubrolInvoer(clubrol),
    boodschap: w.boodschap.trim() || null,
  });

  useEffect(() => {
    if (naar) void navigate(link(naar));
  }, [naar]);
  const sluiten = () => void navigate(link("/beheer/staf"));

  const versturen = useMutation({
    mutationFn: async (nogEen: boolean) => ({ d: await api<Antwoord>(pad("/staf/uitnodigen"), { body: body() }), nogEen }),
    onSuccess: ({ d, nogEen }) => {
      bijgewerkt(d.staflid);
      const naam = d.staflid.voornaam;
      toast(
        d.verstuurd === "activatie"
          ? `Uitnodiging verstuurd naar ${d.staflid.email}`
          : d.verstuurd === "melding"
            ? `Rollen toegevoegd; ${naam} krijgt een e-mail met een melding`
            : d.verstuurd === "gepland"
              ? `Rollen vastgelegd; de uitnodiging gaat bij het activeren van het seizoen`
              : `Rollen van ${naam} toegevoegd`,
      );
      if (nogEen) {
        setW(LEEG);
        setRegels([legeRolregel()]);
        setClubrol({ clubrol: "geen", heleClub: true, lichtingIds: [] });
        setGeprobeerd(false);
        return;
      }
      setNaar(d.verstuurd === "activatie" || d.verstuurd === "gepland" ? "/beheer/staf/uitnodigingen" : `/beheer/staf/${d.staflid.id}`);
    },
    onError: (e) => setServerfout(meld(e)),
  });
  const probeer = (nogEen: boolean) => {
    setGeprobeerd(true);
    if (kanVersturen) versturen.mutate(nogEen);
  };

  const mail = useMutation({
    mutationFn: () => api<z.infer<typeof mailVoorbeeld>>(pad("/staf/uitnodigen/voorbeeld"), { body: body() }),
    onSuccess: setVoorbeeld,
    onError: meld,
  });

  const zetRegel = (i: number, n: Partial<Rolregel>) => setRegels((rs) => rs.map((r, j) => (j === i ? { ...r, ...n } : r)));
  const teamopties = [{ waarde: "", label: "Team" }, ...(teams.data?.items ?? []).map((t) => ({ waarde: t.id, label: t.naam }))];
  const voorbereiding = seizoen?.status === "in_voorbereiding";
  const knoptekst = bestaand ? "Rollen toevoegen" : "Versturen";

  return (
    <>
      <Onopgeslagen gewijzigd={gewijzigd && !naar} />
      <Paneel
        breed
        kicker="Staf · Eén persoon"
        titel="Staf uitnodigen"
        bijSluiten={sluiten}
        bijVersturen={(e) => {
          e.preventDefault();
          probeer(false);
        }}
        voet={
          <>
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={sluiten}>
              Annuleren
            </button>
            <span style={{ flex: 1 }} />
            {!bestaand && (
              <button type="button" className="lhv-knop lhv-knop--secundair" disabled={versturen.isPending} onClick={() => probeer(true)}>
                {knoptekst} en nog iemand
              </button>
            )}
            <button type="submit" className="lhv-knop lhv-knop--primair" disabled={versturen.isPending}>
              {knoptekst}
            </button>
          </>
        }
      >
        <section className="lhv-sectie">
          <div className="lhv-sectie__kop">
            <span className="lhv-sectie__nr">01</span>
            <h3 className="lhv-sectie__titel">Persoon</h3>
          </div>
          <TekstVeld label="E-mailadres" type="email" autoComplete="off" verplicht waarde={w.email} bijWijzigen={(email) => zet({ email })} fout={fouten.email} />
          {situatie && situatie.situatie !== "nieuw_account" && <Situatiemelding s={situatie} voornaam={staflid.data?.voornaam ?? null} />}
          <div className="lhv-rij2">
            <TekstVeld label="Voornaam" verplicht waarde={w.voornaam} bijWijzigen={(voornaam) => zet({ voornaam })} fout={fouten.voornaam} />
            <TekstVeld label="Achternaam" verplicht waarde={w.achternaam} bijWijzigen={(achternaam) => zet({ achternaam })} fout={fouten.achternaam} />
          </div>
          <div className="lhv-rij2">
            <TekstVeld label="Telefoon" type="tel" placeholder="Optioneel" waarde={w.telefoon} bijWijzigen={(telefoon) => zet({ telefoon })} fout={fouten.telefoon} />
          </div>
          {bestaand && <p className="lhv-persoon__meta">Een bestaand account houdt de eigen naam en het eigen telefoonnummer.</p>}
        </section>

        <section className="lhv-sectie">
          <div className="lhv-sectie__kop">
            <span className="lhv-sectie__nr">02</span>
            <h3 className="lhv-sectie__titel">Rollen in teams</h3>
            <span className="lhv-sectie__extra">Seizoen {seizoen?.naam}</span>
          </div>
          {regels.map((r, i) => {
            const fout = (geprobeerd || (r.teamId && r.rol) ? regelfouten[i] : null) ?? fouten[`rollen.${i}.rol`];
            return (
              <div key={r.sleutel}>
                <div className="lhv-rolregel-invoer">
                  <span className="lhv-veld__invoer">
                    <select aria-label={`Team, regel ${i + 1}`} value={r.teamId} onChange={(e) => zetRegel(i, { teamId: e.target.value })}>
                      {teamopties.map((o) => (
                        <option key={o.waarde} value={o.waarde}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </span>
                  <span className="lhv-veld__invoer">
                    <select aria-label={`Rol, regel ${i + 1}`} value={r.rol} onChange={(e) => zetRegel(i, { rol: e.target.value as Rolregel["rol"] })}>
                      <option value="">Rol</option>
                      {ROL_OPTIES.map((o) => (
                        <option key={o.waarde} value={o.waarde}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </span>
                  <button
                    type="button"
                    className="lhv-knop lhv-knop--tekst lhv-knop--icoon"
                    aria-label={`Regel ${i + 1} verwijderen`}
                    onClick={() => setRegels((rs) => rs.filter((_, j) => j !== i))}
                  >
                    <IconX {...ICOON} />
                  </button>
                </div>
                {heeftAl(r) ? (
                  <span className="lhv-veld__hulp lhv-tekst--aandacht">
                    <IconAlertTriangle {...ICOON} size={16} /> {staflid.data?.voornaam} heeft deze rol al. Deze regel wordt overgeslagen.
                  </span>
                ) : (
                  fout && <span className="lhv-veld__fout">{fout}</span>
                )}
              </div>
            );
          })}
          <button
            type="button"
            className="lhv-knop lhv-knop--tekst lhv-knop--klein"
            style={{ alignSelf: "flex-start" }}
            onClick={() => setRegels((rs) => [...rs, legeRolregel()])}
          >
            <IconPlus {...ICOON} />
            {regels.length ? "Nog een rol" : "Rol in een team"}
          </button>
          {voorbereiding && <p className="lhv-persoon__meta">Dit seizoen is in voorbereiding: de rollen worden vastgelegd en de uitnodiging gaat pas bij het activeren.</p>}
        </section>

        <section className="lhv-sectie">
          <div className="lhv-sectie__kop">
            <span className="lhv-sectie__nr">03</span>
            <h3 className="lhv-sectie__titel">Clubrol</h3>
          </div>
          <Clubrolkiezer waarde={clubrol} bijWijzigen={setClubrol} fout={(geprobeerd && bf) || fouten.bereik} />
          {geprobeerd && geenRol && <span className="lhv-veld__fout">{fouten.rollen ?? "Kies minimaal één rol in een team of een clubrol"}</span>}
        </section>

        {!bestaand && (
          <section className="lhv-sectie">
            <div className="lhv-sectie__kop">
              <span className="lhv-sectie__nr">04</span>
              <h3 className="lhv-sectie__titel">Uitnodigingsmail</h3>
              <span className="lhv-sectie__extra">Optioneel</span>
            </div>
            <button
              type="button"
              className="lhv-knop lhv-knop--tekst lhv-knop--klein"
              style={{ alignSelf: "flex-start" }}
              disabled={mail.isPending}
              onClick={() => {
                setGeprobeerd(true);
                if (kanVersturen) mail.mutate();
              }}
            >
              <IconMail {...ICOON} />
              Voorbeeld van de uitnodigingsmail
            </button>
            <div className="lhv-veld" style={{ maxWidth: "none" }}>
              <label className="lhv-veld__label" htmlFor="boodschap">
                Persoonlijke boodschap
              </label>
              <span className="lhv-veld__invoer lhv-veld__invoer--tekstvak">
                <textarea
                  id="boodschap"
                  rows={3}
                  maxLength={PERSOONLIJKE_BOODSCHAP_MAX}
                  placeholder={`Optioneel, bijv. "Welkom bij ${teams.data?.items.find((t) => t.id === invoerRollen[0]?.teamId)?.naam ?? "JO10-1"}! Training is op dinsdag en donderdag."`}
                  value={w.boodschap}
                  onChange={(e) => zet({ boodschap: e.target.value })}
                />
              </span>
              <span className="lhv-veld__hulp">
                {w.boodschap.length} / {PERSOONLIJKE_BOODSCHAP_MAX} tekens · de uitnodiging is 14 dagen geldig
              </span>
            </div>
          </section>
        )}
      </Paneel>
      {voorbeeld && (
        <Venster
          kicker="Voorbeeld · uitnodigingsmail"
          titel={voorbeeld.onderwerp}
          bijSluiten={() => setVoorbeeld(null)}
          voet={
            <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setVoorbeeld(null)}>
              Sluiten
            </button>
          }
        >
          <iframe className="lhv-mailvoorbeeld" title="Voorbeeld van de uitnodigingsmail" sandbox="" srcDoc={voorbeeld.html} />
        </Venster>
      )}
    </>
  );
}

function Situatiemelding({ s, voornaam }: { s: Situatie; voornaam: string | null }) {
  const link = useBeheerLink();
  const wie = voornaam ?? "Deze persoon";
  const [titel, tekst] =
    s.situatie === "bestaand_account"
      ? ["Deze persoon heeft al een account.", "De rollen worden direct toegevoegd. Er gaat een e-mail met alleen een melding, zonder activatielink."]
      : s.situatie === "openstaande_uitnodiging"
        ? ["Er staat al een uitnodiging open voor dit adres.", "De rollen worden aan die uitnodiging toegevoegd."]
        : [`${wie} is al staflid van de club.`, `De rollen worden direct toegevoegd${voornaam ? `; ${voornaam} krijgt een e-mail met een melding` : ""}.`];
  return (
    <div className="lhv-melding-kaart" role="status">
      <IconUserCheck {...ICOON} />
      <div>
        <strong>{titel}</strong>
        <div className="lhv-persoon__meta">
          {tekst}
          {s.staflidId && (
            <>
              {" "}
              <Link to={link(`/beheer/staf/${s.staflidId}`)}>Bekijk staflid</Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

