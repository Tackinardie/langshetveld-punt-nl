/**
 * S02 Account activeren via de link uit E01. Bij een verlopen link vraagt de gebruiker een nieuwe
 * uitnodiging aan (de clubbeheerder ziet die op Overzicht); een gebruikte link stuurt naar inloggen.
 */
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { api, ApiFout } from "../../api/client";
import { clubkleuren } from "../../componenten/club";
import { MeldingFout, MeldingOk, TekstVeld, Vink, WachtwoordVeld } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { kleineTekst, Toegang } from "../../componenten/toegang";
import { bestemming, useKeuzeInTabblad, useVerversIk } from "../../sessie/sessie";

type Rol = { rol: string; bij?: string | null };
type Toestand =
  | { status: "onbekend" }
  | { status: "gebruikt" }
  | { status: "verlopen" }
  | {
      status: "geldig";
      email: string;
      voornaam: string;
      achternaam: string;
      club: { naam: string; kleur1: string | null; kleur2: string | null; kleur3: string | null };
      rollen: Rol[];
    };

/** "trainer van JO10-1 en coach van JO11-2" */
export function rollenTekst(rollen: Rol[]): string {
  const delen = rollen.map((r) => {
    const rol = r.rol.toLowerCase();
    if (!r.bij) return rol;
    return r.bij === "Hele club" ? `${rol} voor de hele club` : `${rol} van ${r.bij}`;
  });
  return delen.length > 1 ? `${delen.slice(0, -1).join(", ")} en ${delen.at(-1)}` : (delen[0] ?? "");
}

export function Activeren() {
  const { sleutel = "" } = useParams();
  const uitnodiging = useQuery({
    queryKey: ["uitnodiging", sleutel],
    queryFn: () => api<Toestand>("/v1/auth/uitnodiging", { body: { sleutel } }),
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  if (uitnodiging.isPending) {
    return (
      <Toegang kicker="Uitnodiging" titel="Account activeren">
        <SkeletBlok regels={5} />
      </Toegang>
    );
  }
  if (uitnodiging.isError) {
    return (
      <Toegang kicker="Uitnodiging" titel="Account activeren">
        <MeldingFout titel={uitnodiging.error.message} />
        <button className="lhv-knop lhv-knop--secundair" onClick={() => void uitnodiging.refetch()}>
          Opnieuw proberen
        </button>
      </Toegang>
    );
  }
  const t = uitnodiging.data;
  if (t.status === "gebruikt") return <Navigate to="/inloggen?gebruikt" replace />;
  if (t.status === "verlopen") return <LinkVerlopen sleutel={sleutel} />;
  if (t.status === "onbekend") {
    return (
      <Toegang kicker="Uitnodiging" titel="Deze link werkt niet">
        <MeldingFout titel="We kennen deze uitnodiging niet.">
          Controleer of je de hele link uit de e-mail hebt gebruikt, of vraag je clubbeheerder om een nieuwe uitnodiging.
        </MeldingFout>
        <Link to="/inloggen" style={{ alignSelf: "flex-start" }}>
          Ik heb al een account: naar inloggen
        </Link>
      </Toegang>
    );
  }
  return <Formulier sleutel={sleutel} t={t} />;
}

function Formulier({ sleutel, t }: { sleutel: string; t: Extract<Toestand, { status: "geldig" }> }) {
  const navigate = useNavigate();
  const ververs = useVerversIk();
  const keuze = useKeuzeInTabblad();
  const [voornaam, setVoornaam] = useState(t.voornaam);
  const [achternaam, setAchternaam] = useState(t.achternaam);
  const [wachtwoord, setWachtwoord] = useState("");
  const [akkoord, setAkkoord] = useState(false);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);

  const activeer = async (e: FormEvent) => {
    e.preventDefault();
    setBezig(true);
    setFout(null);
    try {
      const r = await api<{ stap: "klaar" | "tweestap"; tweestapInstellen?: boolean }>("/v1/auth/uitnodiging/activeren", {
        body: { sleutel, voornaam, achternaam, wachtwoord, akkoord },
      });
      if (r.stap === "tweestap") return navigate("/inloggen", { replace: true, state: { stap: "code" } });
      const ik = await ververs();
      if (r.tweestapInstellen) return navigate("/tweestap-instellen", { replace: true });
      if (ik) navigate(bestemming(ik, keuze), { replace: true });
    } catch (x) {
      const f = x as ApiFout;
      if (f.fout === "gebruikt") return navigate("/inloggen?gebruikt", { replace: true });
      setFout(f);
    } finally {
      setBezig(false);
    }
  };

  const geenAkkoord = fout?.fout === "geen_akkoord";
  return (
    <Toegang kicker={`Uitnodiging van ${t.club.naam}`} titel="Account activeren" stijl={clubkleuren(t.club)}>
      <p style={{ margin: 0 }}>
        Welkom! Je bent uitgenodigd als <strong>{rollenTekst(t.rollen)}</strong>. Maak je account af, dan kun je aan de slag.
      </p>
      {fout && !fout.velden.length && !geenAkkoord && <MeldingFout titel={fout.message} />}
      <form onSubmit={activeer} style={{ display: "contents" }} noValidate>
        <TekstVeld label="E-mailadres" waarde={t.email} bijWijzigen={() => {}} disabled hulp="Komt uit de uitnodiging" />
        <div className="lhv-rij2">
          <TekstVeld
            label="Voornaam"
            verplicht
            autoComplete="given-name"
            waarde={voornaam}
            bijWijzigen={setVoornaam}
            fout={fout?.veld("voornaam")}
          />
          <TekstVeld
            label="Achternaam"
            verplicht
            autoComplete="family-name"
            waarde={achternaam}
            bijWijzigen={setAchternaam}
            fout={fout?.veld("achternaam")}
          />
        </div>
        <WachtwoordVeld
          label="Kies een wachtwoord"
          verplicht
          autoComplete="new-password"
          waarde={wachtwoord}
          bijWijzigen={setWachtwoord}
          sterkte
          email={t.email}
          autoFocus
          fout={fout?.veld("wachtwoord")}
        />
        <p style={kleineTekst}>Een profielfoto kun je na het activeren toevoegen via Mijn profiel.</p>
        <div>
          <Vink aan={akkoord} bijWijzigen={setAkkoord}>
            Ik ga akkoord met de{" "}
            <a href="/gebruiksvoorwaarden" target="_blank" rel="noreferrer">
              gebruiksvoorwaarden
            </a>{" "}
            en de{" "}
            <a href="/privacyverklaring" target="_blank" rel="noreferrer">
              privacyverklaring
            </a>
            .
          </Vink>
          {geenAkkoord && (
            <span className="lhv-veld__fout" role="alert" style={{ marginTop: 6 }}>
              Ga akkoord met de gebruiksvoorwaarden en de privacyverklaring om verder te gaan.
            </span>
          )}
        </div>
        <button className="lhv-knop lhv-knop--primair" disabled={bezig}>
          Account activeren
        </button>
      </form>
    </Toegang>
  );
}

function LinkVerlopen({ sleutel }: { sleutel: string }) {
  const [aangevraagd, setAangevraagd] = useState(false);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);
  const vraagAan = async () => {
    setBezig(true);
    setFout(null);
    try {
      await api("/v1/auth/uitnodiging/aanvragen", { body: { sleutel } });
      setAangevraagd(true);
    } catch (x) {
      setFout(x as ApiFout);
    } finally {
      setBezig(false);
    }
  };

  if (aangevraagd) {
    return (
      <Toegang kicker="Uitnodiging" titel="Aanvraag verstuurd">
        <MeldingOk titel="De clubbeheerder heeft je aanvraag gekregen.">
          Je krijgt een nieuwe e-mail zodra de uitnodiging opnieuw is verstuurd.
        </MeldingOk>
        <p style={{ margin: 0 }}>Je kunt dit venster sluiten. Een tweede aanvraag binnen 24 uur sturen we niet door.</p>
        <Link to="/inloggen" style={{ alignSelf: "flex-start" }}>
          Naar inloggen
        </Link>
      </Toegang>
    );
  }
  return (
    <Toegang kicker="Uitnodiging" titel="Deze link is verlopen">
      <MeldingFout titel="Je uitnodiging is verlopen.">Een uitnodiging is 14 dagen geldig.</MeldingFout>
      {fout && <MeldingFout titel={fout.message} />}
      <p style={{ margin: 0 }}>
        Vraag een nieuwe uitnodiging aan. De clubbeheerder ziet je aanvraag op Overzicht en stuurt je een nieuwe link.
      </p>
      <button className="lhv-knop lhv-knop--primair" onClick={vraagAan} disabled={bezig}>
        Vraag een nieuwe uitnodiging aan
      </button>
      <Link to="/inloggen" style={{ alignSelf: "flex-start" }}>
        Ik heb al een account: naar inloggen
      </Link>
    </Toegang>
  );
}
