/**
 * S21 Mijn profiel: eigen gegevens, rollen per club (alleen-lezen, met werkplek), wachtwoord,
 * tweestapsverificatie met herstelcodes, e-mailadres wijzigen en actieve sessies.
 */
import {
  BEELDTYPEN,
  CLUBROL_LABEL,
  DIPLOMA,
  DIPLOMA_LABEL,
  DIPLOMA_TOELICHTING_MAX,
  MAX_BESTAND,
  type Diploma,
  type IkAntwoord,
  type SessieAntwoord,
  type Uitsnede,
} from "@langshetveld/shared";
import {
  IconCamera,
  IconCheck,
  IconDeviceDesktop,
  IconDeviceMobile,
  IconDeviceTablet,
  IconInfoCircle,
  IconKey,
  IconLock,
  IconMail,
} from "@tabler/icons-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { api, ApiFout, foutmelding } from "../../api/client";
import { Bijsnijden } from "../../componenten/bijsnijden";
import { ICOON, MeldingFout, TekstVeld, WachtwoordVeld } from "../../componenten/formulier";
import { Herstelcodes } from "../../componenten/herstelcodes";
import { Paneel } from "../../componenten/paneel";
import { Skelet } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { IK_SLEUTEL, useUitloggen } from "../../sessie/sessie";

const datumLang = new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", year: "numeric" });
const tijd = new Intl.DateTimeFormat("nl-NL", { hour: "2-digit", minute: "2-digit" });

/** "nu", "12 minuten geleden", "vandaag 14:05", "gisteren 21:14", "3 dagen geleden", "2 september 2026". */
export function wanneer(iso: string, nu = new Date()): string {
  const d = new Date(iso);
  const minuten = Math.round((nu.getTime() - d.getTime()) / 60_000);
  if (minuten < 2) return "nu";
  if (minuten < 60) return `${minuten} minuten geleden`;
  const dag = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dagen = Math.round((dag(nu) - dag(d)) / 86_400_000);
  if (dagen === 0) return `vandaag ${tijd.format(d)}`;
  if (dagen === 1) return `gisteren ${tijd.format(d)}`;
  if (dagen < 7) return `${dagen} dagen geleden`;
  return datumLang.format(d);
}

function ApparaatIcoon({ apparaat }: { apparaat: string | null }) {
  const a = (apparaat ?? "").toLowerCase();
  if (/ipad|tablet/.test(a)) return <IconDeviceTablet {...ICOON} />;
  if (/iphone|android|mobiel|telefoon/.test(a)) return <IconDeviceMobile {...ICOON} />;
  return <IconDeviceDesktop {...ICOON} />;
}

function initialenVan(ik: IkAntwoord) {
  return `${ik.account.voornaam[0] ?? ""}${ik.account.achternaam.split(" ").at(-1)?.[0] ?? ""}`.toUpperCase();
}

type Paneelsoort = null | "wachtwoord" | "email" | "tweestap-uit" | "herstelcodes";

export function Profiel({ ik }: { ik: IkAntwoord }) {
  const [paneel, setPaneel] = useState<Paneelsoort>(null);
  const rollen = ik.contexten.flatMap((c) => [
    ...(c.clubrol !== "geen"
      ? [{ sleutel: `${c.staflidId}:club`, label: c.clubrol === "technisch_coordinator" && c.tcHeleClub ? `${CLUBROL_LABEL[c.clubrol]} · Hele club` : CLUBROL_LABEL[c.clubrol], club: c.club.naam, werkplek: "beheer" as const }]
      : []),
    ...c.teamrollen.map((t) => ({ sleutel: `${c.staflidId}:${t.teamId}:${t.rol}`, label: t.label, club: c.club.naam, werkplek: "coach_app" as const })),
  ]);

  return (
    <>
      <div className="lhv-profielkop">
        <EigenFoto ik={ik} />
        <div>
          <div className="lhv-mono" style={{ opacity: 0.85 }}>
            Mijn profiel
          </div>
          <h1 className="lhv-profielkop__naam">
            {ik.account.voornaam} {ik.account.achternaam}
          </h1>
          {rollen.length > 0 && (
            <div className="lhv-detailkop__meta lhv-mono" style={{ marginTop: 6 }}>
              {rollen.slice(0, 3).map((r) => (
                <span key={r.sleutel}>{r.label}</span>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="lhv-tweeblok lhv-profiel">
        <div className="lhv-formblok">
          <Gegevens ik={ik} bijEmail={() => setPaneel("email")} />
          <div className="lhv-blok__kop">
            <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
              Mijn rollen
            </h2>
          </div>
          {rollen.length === 0 && <p style={{ margin: 0, color: "var(--inkt-zacht)" }}>Je hebt nog geen rol bij een club.</p>}
          {rollen.map((r) => (
            <div key={r.sleutel} className="lhv-rolregel">
              <span className="lhv-rolregel__naam">{r.label}</span>
              <span style={{ color: "var(--inkt-zacht)", fontSize: 14 }}>{r.club}</span>
              <span className={`lhv-werkplek${r.werkplek === "coach_app" ? " lhv-werkplek--coach" : ""}`}>{r.werkplek === "beheer" ? "Beheer" : "Coach-app"}</span>
            </div>
          ))}
          <div className="lhv-hint">
            <IconInfoCircle {...ICOON} />
            <span>Rollen wijzigt de clubbeheerder van je club.</span>
          </div>
        </div>
        <div className="lhv-formblok">
          <Beveiliging ik={ik} open={setPaneel} />
          <Sessies />
        </div>
      </div>
      {paneel === "wachtwoord" && <WachtwoordPaneel ik={ik} sluit={() => setPaneel(null)} />}
      {paneel === "email" && <EmailPaneel ik={ik} sluit={() => setPaneel(null)} />}
      {paneel === "tweestap-uit" && <TweestapUitPaneel sluit={() => setPaneel(null)} />}
      {paneel === "herstelcodes" && <HerstelcodesPaneel sluit={() => setPaneel(null)} />}
    </>
  );
}

// --- Profielfoto (S21, B6) -------------------------------------------------------------------------

/**
 * De eigen profielfoto: de cameraknop kiest een PNG of JPG tot 2 MB; een foto die niet vierkant is,
 * snijdt de gebruiker eerst bij. De API maakt er 400 × 400 px in zwart-wit van.
 */
function EigenFoto({ ik }: { ik: IkAntwoord }) {
  const qc = useQueryClient();
  const toast = useToast();
  const invoer = useRef<HTMLInputElement>(null);
  const [bijsnijden, setBijsnijden] = useState<{ bestand: File; url: string; breedte: number; hoogte: number } | null>(null);
  const klaar = (nieuw: IkAntwoord, melding: string) => {
    qc.setQueryData(IK_SLEUTEL, nieuw);
    toast(melding);
  };
  const fout = (x: unknown) => toast(x instanceof ApiFout ? (x.veld("bestand") ?? foutmelding(x)) : "Er ging iets mis. Probeer het opnieuw.", "fout");
  const upload = useMutation({
    mutationFn: ({ bestand, uitsnede }: { bestand: File; uitsnede?: Uitsnede }) =>
      api<IkAntwoord>(`/v1/auth/profielfoto${uitsnede ? `?x=${uitsnede.x}&y=${uitsnede.y}&grootte=${uitsnede.grootte}` : ""}`, { methode: "PUT", bestand }),
    onSuccess: (nieuw) => {
      sluitBijsnijden();
      klaar(nieuw, "Profielfoto opgeslagen");
    },
    onError: fout,
  });
  const verwijderen = useMutation({
    mutationFn: () => api<IkAntwoord>("/v1/auth/profielfoto", { methode: "DELETE" }),
    onSuccess: (nieuw) => klaar(nieuw, "Profielfoto verwijderd"),
    onError: fout,
  });
  const sluitBijsnijden = () => {
    if (bijsnijden) URL.revokeObjectURL(bijsnijden.url);
    setBijsnijden(null);
  };
  const gekozen = (bestand: File | undefined) => {
    if (invoer.current) invoer.current.value = "";
    if (!bestand) return;
    if (!(BEELDTYPEN.profielfoto as readonly string[]).includes(bestand.type)) return toast("Kies een foto als PNG of JPG.", "fout");
    if (bestand.size > MAX_BESTAND.profielfoto) return toast("Deze foto is groter dan 2 MB. Kies een kleinere foto.", "fout");
    const url = URL.createObjectURL(bestand);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth === img.naturalHeight) {
        URL.revokeObjectURL(url);
        upload.mutate({ bestand });
      } else setBijsnijden({ bestand, url, breedte: img.naturalWidth, hoogte: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast("Deze foto kan niet worden gelezen. Kies een andere foto.", "fout");
    };
    img.src = url;
  };
  const foto = ik.account.profielfoto;
  const bezig = upload.isPending || verwijderen.isPending;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <span className="lhv-profielkop__foto">
        {foto ? <img src={foto} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} /> : <span aria-hidden="true">{initialenVan(ik)}</span>}
        <button
          type="button"
          className="lhv-profielkop__camera"
          aria-label={foto ? "Andere profielfoto kiezen" : "Profielfoto uploaden"}
          title={foto ? "Andere foto" : "Foto uploaden"}
          disabled={bezig}
          onClick={() => invoer.current?.click()}
        >
          <IconCamera {...ICOON} size={18} />
        </button>
      </span>
      <input ref={invoer} type="file" accept="image/png,image/jpeg" hidden onChange={(e) => gekozen(e.target.files?.[0])} />
      {foto && (
        <button type="button" className="lhv-knop--kaal lhv-tekstlink" style={{ color: "inherit", fontSize: 13 }} disabled={bezig} onClick={() => verwijderen.mutate()}>
          Foto verwijderen
        </button>
      )}
      {bijsnijden && (
        <Bijsnijden
          {...bijsnijden}
          rond
          kicker="Mijn profiel"
          titel="Profielfoto bijsnijden"
          uitleg="De foto wordt vierkant en verschijnt rond, in zwart-wit. Versleep het vak naar het deel dat je wilt gebruiken."
          knop="Foto opslaan"
          bezig={upload.isPending}
          bijSluiten={sluitBijsnijden}
          bijKlaar={(uitsnede) => upload.mutate({ bestand: bijsnijden.bestand, uitsnede })}
        />
      )}
    </div>
  );
}

// --- Mijn gegevens --------------------------------------------------------------------------------

function Gegevens({ ik, bijEmail }: { ik: IkAntwoord; bijEmail: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const a = ik.account;
  const [voornaam, setVoornaam] = useState(a.voornaam);
  const [achternaam, setAchternaam] = useState(a.achternaam);
  const [telefoon, setTelefoon] = useState(a.telefoon ?? "");
  const [diplomas, setDiplomas] = useState<Diploma[]>(a.diplomas);
  const [toelichting, setToelichting] = useState(a.diplomaToelichting ?? "");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);
  const gewijzigd =
    voornaam !== a.voornaam ||
    achternaam !== a.achternaam ||
    telefoon !== (a.telefoon ?? "") ||
    toelichting !== (a.diplomaToelichting ?? "") ||
    diplomas.length !== a.diplomas.length ||
    diplomas.some((d) => !a.diplomas.includes(d));

  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    setBezig(true);
    setFout(null);
    try {
      const nieuw = await api<IkAntwoord>("/v1/auth/ik", {
        methode: "PATCH",
        body: { voornaam, achternaam, telefoon: telefoon || null, diplomas, diplomaToelichting: toelichting || null },
      });
      qc.setQueryData(IK_SLEUTEL, nieuw);
      toast("Je gegevens zijn opgeslagen");
    } catch (x) {
      setFout(x as ApiFout);
    } finally {
      setBezig(false);
    }
  };

  const wissel = (d: Diploma) => setDiplomas((l) => (l.includes(d) ? l.filter((x) => x !== d) : DIPLOMA.filter((x) => x === d || l.includes(x))));

  return (
    <form onSubmit={opslaan} noValidate style={{ display: "contents" }}>
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
          Mijn gegevens
        </h2>
      </div>
      {fout && !fout.velden.length && <MeldingFout titel={foutmelding(fout)} />}
      <div className="lhv-rij2">
        <TekstVeld label="Voornaam" verplicht autoComplete="given-name" waarde={voornaam} bijWijzigen={setVoornaam} fout={fout?.veld("voornaam")} />
        <TekstVeld label="Achternaam" verplicht autoComplete="family-name" waarde={achternaam} bijWijzigen={setAchternaam} fout={fout?.veld("achternaam")} />
      </div>
      <div className="lhv-rij2">
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <TekstVeld label="E-mailadres" waarde={a.email} bijWijzigen={() => {}} disabled hulp="Na wijzigen bevestig je het nieuwe adres via een link" />
          <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" style={{ alignSelf: "flex-start", padding: 0 }} onClick={bijEmail}>
            E-mailadres wijzigen
          </button>
        </div>
        <TekstVeld label="Telefoon" type="tel" autoComplete="tel" waarde={telefoon} bijWijzigen={setTelefoon} maxLength={20} fout={fout?.veld("telefoon")} />
      </div>
      {ik.emailInBehandeling && <EmailInBehandeling nieuw={ik.emailInBehandeling} bijOpnieuw={bijEmail} />}
      <div className="lhv-veld" style={{ maxWidth: "none" }} role="group" aria-labelledby="diplomas-label">
        <span className="lhv-veld__label" id="diplomas-label">
          Diploma's
        </span>
        <div className="lhv-tags">
          {DIPLOMA.map((d) => {
            const aan = diplomas.includes(d);
            return (
              <button key={d} type="button" className={`lhv-tag${aan ? " lhv-tag--aan" : ""}`} aria-pressed={aan} onClick={() => wissel(d)}>
                {aan && <IconCheck {...ICOON} size={16} />}
                {DIPLOMA_LABEL[d]}
              </button>
            );
          })}
        </div>
      </div>
      <TekstVeld
        label="Toelichting diploma's"
        waarde={toelichting}
        bijWijzigen={setToelichting}
        maxLength={DIPLOMA_TOELICHTING_MAX}
        placeholder="Bijvoorbeeld een cursus die er niet tussen staat"
        fout={fout?.veld("diplomaToelichting")}
      />
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button className="lhv-knop lhv-knop--primair" disabled={bezig || !gewijzigd}>
          Opslaan
        </button>
      </div>
    </form>
  );
}

function EmailInBehandeling({ nieuw, bijOpnieuw }: { nieuw: string; bijOpnieuw: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const annuleer = async () => {
    try {
      await api("/v1/auth/email", { methode: "DELETE" });
      await qc.invalidateQueries({ queryKey: IK_SLEUTEL });
      toast("Wijziging van je e-mailadres geannuleerd");
    } catch (x) {
      toast(foutmelding(x as ApiFout), "fout");
    }
  };
  return (
    <div className="lhv-letop" role="status">
      <IconMail {...ICOON} style={{ color: "var(--aandacht-tekst)", marginTop: 2 }} />
      <div style={{ flex: 1 }}>
        <strong>Bevestig je nieuwe e-mailadres</strong>
        <p style={{ margin: "2px 0 8px", fontSize: 14 }}>
          We hebben een link gestuurd naar {nieuw}. Tot je bevestigt, log je in met je huidige adres.
        </p>
        <div style={{ display: "flex", gap: "var(--ruimte-2)", flexWrap: "wrap" }}>
          <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={bijOpnieuw}>
            Opnieuw versturen
          </button>
          <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={annuleer}>
            Wijziging annuleren
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Beveiliging ------------------------------------------------------------------------------------

function Beveiliging({ ik, open }: { ik: IkAntwoord; open: (p: Paneelsoort) => void }) {
  const navigate = useNavigate();
  const t = ik.tweestap;
  const gewijzigd = ik.account.wachtwoordGewijzigdOp;
  const schakel = () => {
    if (!t.actief) navigate("/tweestap-instellen", { state: { terug: "/profiel" } });
    else if (!t.verplicht) open("tweestap-uit");
  };
  return (
    <>
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
          Beveiliging
        </h2>
      </div>
      <div className="lhv-instelling" style={{ paddingTop: "var(--ruimte-2)" }}>
        <div>
          <strong>Wachtwoord</strong>
          <p>{gewijzigd ? `Laatst gewijzigd op ${datumLang.format(new Date(gewijzigd))}.` : "Ingesteld bij het activeren van je account."}</p>
        </div>
        <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => open("wachtwoord")}>
          <IconKey {...ICOON} />
          Wachtwoord wijzigen
        </button>
      </div>
      <div className="lhv-instelling">
        <div>
          <strong id="tweestap-label">Tweestapsverificatie</strong>
          <p>
            {t.actief
              ? `Bij het inloggen vragen we ook een code uit je authenticator-app. ${
                  t.herstelcodesOver ? `Nog ${t.herstelcodesOver} van 10 herstelcodes over.` : "Je hebt geen herstelcodes meer: maak nieuwe."
                }`
              : "Zet aan voor extra beveiliging: bij het inloggen vragen we dan ook een code uit je authenticator-app."}
            {t.verplicht && " Verplicht voor clubbeheerders."}
          </p>
          {t.actief && (
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" style={{ padding: 0, marginTop: 6 }} onClick={() => open("herstelcodes")}>
              Nieuwe herstelcodes maken
            </button>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={t.actief}
          aria-labelledby="tweestap-label"
          aria-disabled={t.actief && t.verplicht ? true : undefined}
          className={`lhv-schakelaar${t.actief ? " lhv-schakelaar--aan" : ""}`}
          onClick={schakel}
          title={t.actief && t.verplicht ? "Verplicht voor clubbeheerders" : undefined}
        >
          <span className="lhv-schakelaar__baan" />
          <span style={{ fontSize: 14 }}>{t.actief ? "Aan" : "Uit"}</span>
          {t.actief && t.verplicht && <IconLock {...ICOON} size={16} />}
        </button>
      </div>
    </>
  );
}

function Sessies() {
  const qc = useQueryClient();
  const toast = useToast();
  const uitloggen = useUitloggen();
  const sessies = useQuery({ queryKey: ["sessies"], queryFn: () => api<SessieAntwoord[]>("/v1/auth/sessies") });
  const een = async (s: SessieAntwoord) => {
    try {
      await api(`/v1/auth/sessies/${s.id}`, { methode: "DELETE" });
      await qc.invalidateQueries({ queryKey: ["sessies"] });
      toast(`${s.apparaat ?? "Apparaat"} is uitgelogd`);
    } catch (x) {
      toast(foutmelding(x as ApiFout), "fout");
    }
  };
  const overal = async () => {
    try {
      await api("/v1/auth/overal-uitloggen", { methode: "POST", body: {} });
    } finally {
      await uitloggen();
    }
  };
  return (
    <>
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
          Actieve sessies
        </h2>
        <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={overal}>
          Overal uitloggen
        </button>
      </div>
      {sessies.isPending && <Skelet hoogte={52} />}
      {sessies.isError && <MeldingFout titel={sessies.error.message} />}
      {sessies.data?.map((s) => (
        <div key={s.id} className="lhv-rolregel" style={{ minHeight: 52 }}>
          <ApparaatIcoon apparaat={s.apparaat} />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 500 }}>{s.apparaat ?? "Onbekend apparaat"}</div>
            <div style={{ fontSize: 13, color: "var(--inkt-zacht)" }}>{wanneer(s.laatstGebruiktOp)}</div>
          </div>
          {s.huidig ? (
            <span className="lhv-status lhv-status--succes">Deze sessie</span>
          ) : (
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => een(s)} aria-label={`${s.apparaat ?? "Apparaat"} uitloggen`}>
              Uitloggen
            </button>
          )}
        </div>
      ))}
    </>
  );
}

// --- Panelen ----------------------------------------------------------------------------------------

function WachtwoordPaneel({ ik, sluit }: { ik: IkAntwoord; sluit: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [huidig, setHuidig] = useState("");
  const [nieuw, setNieuw] = useState("");
  const [herhaal, setHerhaal] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [verschil, setVerschil] = useState(false);
  const [bezig, setBezig] = useState(false);
  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    if (nieuw !== herhaal) return setVerschil(true);
    setVerschil(false);
    setBezig(true);
    setFout(null);
    try {
      await api("/v1/auth/wachtwoord", { body: { huidig, nieuw } });
      await qc.invalidateQueries({ queryKey: IK_SLEUTEL });
      await qc.invalidateQueries({ queryKey: ["sessies"] });
      toast("Je wachtwoord is gewijzigd");
      sluit();
    } catch (x) {
      setFout(x as ApiFout);
    } finally {
      setBezig(false);
    }
  };
  const huidigFout = fout?.fout === "huidig_onjuist" ? fout.message : undefined;
  return (
    <Paneel
      kicker="Mijn profiel · Beveiliging"
      titel="Wachtwoord wijzigen"
      bijSluiten={sluit}
      bijVersturen={opslaan}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={sluit}>
            Annuleren
          </button>
          <button className="lhv-knop lhv-knop--primair" disabled={bezig}>
            Wachtwoord opslaan
          </button>
        </>
      }
    >
      {fout && !fout.velden.length && !huidigFout && <MeldingFout titel={foutmelding(fout)} />}
      <WachtwoordVeld label="Huidig wachtwoord" verplicht autoComplete="current-password" waarde={huidig} bijWijzigen={setHuidig} fout={huidigFout} />
      <WachtwoordVeld
        label="Nieuw wachtwoord"
        verplicht
        autoComplete="new-password"
        waarde={nieuw}
        bijWijzigen={setNieuw}
        sterkte
        email={ik.account.email}
        hulp="een zin van een paar woorden werkt goed"
        fout={fout?.veld("wachtwoord")}
      />
      <WachtwoordVeld
        label="Herhaal nieuw wachtwoord"
        verplicht
        autoComplete="new-password"
        placeholder="Typ het nieuwe wachtwoord nog een keer"
        waarde={herhaal}
        bijWijzigen={setHerhaal}
        fout={verschil ? "De twee wachtwoorden zijn niet gelijk" : undefined}
      />
      <div className="lhv-hint">
        <IconInfoCircle {...ICOON} />
        <span>Na wijzigen blijf je hier ingelogd. Op je andere apparaten log je opnieuw in.</span>
      </div>
    </Paneel>
  );
}

function EmailPaneel({ ik, sluit }: { ik: IkAntwoord; sluit: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [nieuwEmail, setNieuwEmail] = useState(ik.emailInBehandeling ?? "");
  const [wachtwoord, setWachtwoord] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);
  const verstuur = async (e: FormEvent) => {
    e.preventDefault();
    setBezig(true);
    setFout(null);
    try {
      await api("/v1/auth/email", { body: { nieuwEmail, wachtwoord } });
      await qc.invalidateQueries({ queryKey: IK_SLEUTEL });
      toast(`Bevestigingslink gestuurd naar ${nieuwEmail}`);
      sluit();
    } catch (x) {
      setFout(x as ApiFout);
    } finally {
      setBezig(false);
    }
  };
  const wwFout = fout?.fout === "huidig_onjuist" ? fout.message : undefined;
  return (
    <Paneel
      kicker="Mijn profiel · Mijn gegevens"
      titel="E-mailadres wijzigen"
      bijSluiten={sluit}
      bijVersturen={verstuur}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={sluit}>
            Annuleren
          </button>
          <button className="lhv-knop lhv-knop--primair" disabled={bezig}>
            Bevestigingslink sturen
          </button>
        </>
      }
    >
      {fout && !fout.velden.length && !wwFout && <MeldingFout titel={foutmelding(fout)} />}
      <TekstVeld label="Huidig e-mailadres" waarde={ik.account.email} bijWijzigen={() => {}} disabled />
      <TekstVeld label="Nieuw e-mailadres" verplicht type="email" autoComplete="email" waarde={nieuwEmail} bijWijzigen={setNieuwEmail} fout={fout?.veld("nieuwEmail")} />
      <WachtwoordVeld label="Je wachtwoord" verplicht autoComplete="current-password" waarde={wachtwoord} bijWijzigen={setWachtwoord} fout={wwFout} hulp="Ter controle dat jij het bent" />
      <div className="lhv-hint">
        <IconInfoCircle {...ICOON} />
        <span>We sturen een link naar het nieuwe adres. Tot je die bevestigt, log je in met je huidige adres.</span>
      </div>
    </Paneel>
  );
}

function TweestapUitPaneel({ sluit }: { sluit: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [wachtwoord, setWachtwoord] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);
  const zetUit = async (e: FormEvent) => {
    e.preventDefault();
    setBezig(true);
    setFout(null);
    try {
      await api("/v1/auth/tweestap/uitzetten", { body: { wachtwoord } });
      await qc.invalidateQueries({ queryKey: IK_SLEUTEL });
      toast("Tweestapsverificatie staat uit");
      sluit();
    } catch (x) {
      setFout(x as ApiFout);
    } finally {
      setBezig(false);
    }
  };
  const wwFout = fout?.fout === "huidig_onjuist" ? fout.message : undefined;
  return (
    <Paneel
      kicker="Mijn profiel · Beveiliging"
      titel="Tweestap uitzetten"
      bijSluiten={sluit}
      bijVersturen={zetUit}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={sluit}>
            Annuleren
          </button>
          <button className="lhv-knop lhv-knop--gevaar" disabled={bezig}>
            Uitzetten
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>Zonder tweestapsverificatie log je alleen met je wachtwoord in. Je herstelcodes vervallen.</p>
      {fout && !wwFout && <MeldingFout titel={foutmelding(fout)} />}
      <WachtwoordVeld label="Je wachtwoord" verplicht autoComplete="current-password" waarde={wachtwoord} bijWijzigen={setWachtwoord} fout={wwFout} />
    </Paneel>
  );
}

function HerstelcodesPaneel({ sluit }: { sluit: () => void }) {
  const qc = useQueryClient();
  const [wachtwoord, setWachtwoord] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);
  const maak = async (e: FormEvent) => {
    e.preventDefault();
    setBezig(true);
    setFout(null);
    try {
      const r = await api<{ herstelcodes: string[] }>("/v1/auth/herstelcodes", { body: { wachtwoord } });
      setCodes(r.herstelcodes);
      await qc.invalidateQueries({ queryKey: IK_SLEUTEL });
    } catch (x) {
      setFout(x as ApiFout);
    } finally {
      setBezig(false);
    }
  };
  if (codes) {
    return (
      <Paneel kicker="Mijn profiel · Beveiliging" titel="Nieuwe herstelcodes" bijSluiten={sluit}>
        <Herstelcodes codes={codes} knop="Klaar" bijKlaar={sluit} />
      </Paneel>
    );
  }
  const wwFout = fout?.fout === "huidig_onjuist" ? fout.message : undefined;
  return (
    <Paneel
      kicker="Mijn profiel · Beveiliging"
      titel="Nieuwe herstelcodes"
      bijSluiten={sluit}
      bijVersturen={maak}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={sluit}>
            Annuleren
          </button>
          <button className="lhv-knop lhv-knop--primair" disabled={bezig}>
            Codes maken
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>Je krijgt 10 nieuwe codes. De oude codes werken daarna niet meer.</p>
      {fout && !wwFout && <MeldingFout titel={foutmelding(fout)} />}
      <WachtwoordVeld label="Je wachtwoord" verplicht autoComplete="current-password" waarde={wachtwoord} bijWijzigen={setWachtwoord} fout={wwFout} />
    </Paneel>
  );
}
