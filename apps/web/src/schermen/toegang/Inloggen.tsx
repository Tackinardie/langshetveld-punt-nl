/**
 * S01 Inloggen en S34 Tweestapscode. Na een goed wachtwoord volgt bij tweestapsverificatie de code
 * (of een herstelcode); daarna gaat de gebruiker naar zijn werkplek (BEH-ID-08).
 */
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { api, ApiFout, wachttijd } from "../../api/client";
import { Codevakken, MeldingFout, MeldingOk, TekstVeld, Vink, WachtwoordVeld } from "../../componenten/formulier";
import { kleineTekst, Toegang } from "../../componenten/toegang";
import { useToast } from "../../componenten/toast";
import { bestemming, useKeuzeInTabblad, useVerversIk } from "../../sessie/sessie";

type Inlogantwoord = { stap: "klaar"; tweestapInstellen: boolean; herstelcodesOver?: number } | { stap: "tweestap" };

/** De fout bij inloggen of bij de code, in de woorden van het ontwerp. */
function Inlogfout({ fout, code }: { fout: ApiFout; code?: boolean }) {
  if (fout.fout === "geblokkeerd") {
    const s = Number(fout.gegevens.wachtSeconden ?? 60);
    return <MeldingFout titel="Te veel pogingen.">Je kunt over {wachttijd(s)} opnieuw proberen.</MeldingFout>;
  }
  if (fout.fout === "onjuist") {
    const over = fout.gegevens.resterend as number | undefined;
    return (
      <MeldingFout titel={code ? "Deze code klopt niet." : "E-mailadres of wachtwoord klopt niet."}>
        {over !== undefined &&
          `Nog ${over} ${over === 1 ? "poging" : "pogingen"}. Daarna kun je 1 minuut niet inloggen; bij nieuwe fouten wordt dat langer.`}
      </MeldingFout>
    );
  }
  return <MeldingFout titel={fout.message} />;
}

export function Inloggen() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const ververs = useVerversIk();
  const keuze = useKeuzeInTabblad();
  const toast = useToast();
  // Na een nieuw wachtwoord of activeren met tweestapsverificatie komt de gebruiker hier voor de code.
  const vanaf = (useLocation().state as { stap?: "code" } | null)?.stap;
  const [stap, setStap] = useState<"wachtwoord" | "code" | "herstelcode">(vanaf ?? "wachtwoord");
  const [email, setEmail] = useState("");
  const [wachtwoord, setWachtwoord] = useState("");
  const [herstelcode, setHerstelcode] = useState("");
  const [onthouden, setOnthouden] = useState(true);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);

  const verder = async (r: Inlogantwoord) => {
    if (r.stap === "tweestap") {
      setFout(null);
      setStap("code");
      return;
    }
    if (r.herstelcodesOver !== undefined && r.herstelcodesOver <= 3) {
      toast(`Nog ${r.herstelcodesOver} herstelcodes over. Maak nieuwe in Mijn profiel.`);
    }
    const ik = await ververs();
    if (ik) navigate(params.get("terug") ?? bestemming(ik, keuze), { replace: true });
  };

  const verstuur = async (pad: string, body: unknown) => {
    setBezig(true);
    try {
      await verder(await api<Inlogantwoord>(pad, { body }));
    } catch (e) {
      if (e instanceof ApiFout && e.fout === "terug_naar_inloggen") {
        setStap("wachtwoord");
        setFout(new ApiFout(401, "verlopen", "Je inlogpoging is verlopen. Log opnieuw in."));
      } else setFout(e instanceof ApiFout ? e : new ApiFout(0, "onbekend", String(e)));
    } finally {
      setBezig(false);
    }
  };

  if (stap !== "wachtwoord") {
    return (
      <Toegang kicker="Stap 2 van 2" titel={stap === "code" ? "Code invoeren" : "Herstelcode"}>
        {fout && <Inlogfout fout={fout} code />}
        {stap === "code" ? (
          <>
            <p style={{ margin: 0 }}>Voer de code uit je authenticator-app in. Na het zesde cijfer gaan we vanzelf verder.</p>
            <Codevakken label="Code uit je authenticator-app" uit={bezig} bijKlaar={(code) => verstuur("/v1/auth/tweestap", { code, onthouden })} />
          </>
        ) : (
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void verstuur("/v1/auth/tweestap", { herstelcode, onthouden });
            }}
            style={{ display: "contents" }}
          >
            <p style={{ margin: 0 }}>Geen toegang tot je authenticator-app? Gebruik een van je herstelcodes. Elke code werkt één keer.</p>
            <TekstVeld label="Herstelcode" waarde={herstelcode} bijWijzigen={setHerstelcode} autoComplete="off" placeholder="xxxxx-xxxxx" autoFocus />
            <button className="lhv-knop lhv-knop--primair" disabled={bezig}>
              Inloggen
            </button>
          </form>
        )}
        <Vink aan={onthouden} bijWijzigen={setOnthouden}>
          Dit apparaat 30 dagen onthouden
        </Vink>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <button
            type="button"
            className="lhv-knop lhv-knop--tekst"
            style={{ padding: 0, fontWeight: 600 }}
            onClick={() => {
              setFout(null);
              setStap(stap === "code" ? "herstelcode" : "code");
            }}
          >
            {stap === "code" ? "Gebruik een herstelcode" : "Gebruik de code uit je app"}
          </button>
          <button
            type="button"
            className="lhv-knop lhv-knop--tekst"
            style={{ padding: 0, fontWeight: 400 }}
            onClick={() => {
              setFout(null);
              setWachtwoord("");
              setStap("wachtwoord");
            }}
          >
            Terug naar inloggen
          </button>
        </div>
      </Toegang>
    );
  }

  return (
    <Toegang kicker="Welkom terug" titel="Inloggen">
      {fout ? (
        <Inlogfout fout={fout} />
      ) : params.has("gebruikt") ? (
        <MeldingOk titel="Deze uitnodiging is al gebruikt.">Je account is actief. Log in met je e-mailadres en wachtwoord.</MeldingOk>
      ) : params.has("uitgelogd") ? (
        <MeldingOk titel="Je bent uitgelogd." />
      ) : null}
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void verstuur("/v1/auth/inloggen", { email, wachtwoord });
        }}
        style={{ display: "contents" }}
      >
        <TekstVeld label="E-mailadres" type="email" autoComplete="username" waarde={email} bijWijzigen={setEmail} required autoFocus />
        <WachtwoordVeld label="Wachtwoord" autoComplete="current-password" waarde={wachtwoord} bijWijzigen={setWachtwoord} required />
        <Link to="/wachtwoord-vergeten" state={{ email }} style={{ alignSelf: "flex-start", fontWeight: 600 }}>
          Wachtwoord vergeten?
        </Link>
        <button className="lhv-knop lhv-knop--primair" disabled={bezig}>
          Inloggen
        </button>
      </form>
      <p style={kleineTekst}>Nog geen account? Je krijgt een uitnodiging van de clubbeheerder van je club.</p>
    </Toegang>
  );
}
