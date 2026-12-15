/**
 * S03 Wachtwoord vergeten: e-mailadres opgeven (altijd hetzelfde antwoord, A8i), en via de link uit
 * E03 een nieuw wachtwoord kiezen. Daarna is de gebruiker ingelogd; met tweestap volgt de code.
 */
import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { api, ApiFout } from "../../api/client";
import { MeldingFout, MeldingOk, TekstVeld, WachtwoordVeld } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { kleineTekst, Toegang } from "../../componenten/toegang";
import { bestemming, useKeuzeInTabblad, useVerversIk } from "../../sessie/sessie";

export function WachtwoordVergeten({ verlopen = false }: { verlopen?: boolean }) {
  const start = (useLocation().state as { email?: string } | null)?.email ?? "";
  const [email, setEmail] = useState(start);
  const [verstuurd, setVerstuurd] = useState(false);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);

  const verstuur = async (e?: FormEvent) => {
    e?.preventDefault();
    setBezig(true);
    setFout(null);
    try {
      await api("/v1/auth/wachtwoord-vergeten", { body: { email } });
      setVerstuurd(true);
    } catch (x) {
      setFout(x as ApiFout);
    } finally {
      setBezig(false);
    }
  };

  return (
    <Toegang
      kicker="Wachtwoord vergeten"
      titel={verstuurd ? "Check je mail" : verlopen ? "Deze link is verlopen" : "Nieuw wachtwoord aanvragen"}
    >
      {verstuurd ? (
        <MeldingOk titel="Als dit adres bij ons bekend is, ontvang je een e-mail.">
          Met een link om een nieuw wachtwoord te kiezen. De link is 1 uur geldig.
        </MeldingOk>
      ) : verlopen ? (
        <MeldingFout titel="Een herstellink is 1 uur geldig.">Of hij is al gebruikt. Vraag een nieuwe link aan.</MeldingFout>
      ) : (
        <p style={{ margin: 0 }}>Vul je e-mailadres in. Je krijgt een link om een nieuw wachtwoord te kiezen.</p>
      )}
      {fout && <MeldingFout titel={fout.message} />}
      <form onSubmit={verstuur} style={{ display: "contents" }}>
        <TekstVeld
          label="E-mailadres"
          type="email"
          autoComplete="username"
          waarde={email}
          bijWijzigen={setEmail}
          required
          autoFocus={!start}
          fout={fout?.veld("email")}
        />
        <button className={`lhv-knop ${verstuurd ? "lhv-knop--secundair" : "lhv-knop--primair"}`} disabled={bezig}>
          {verstuurd ? "Opnieuw versturen" : verlopen ? "Nieuwe link sturen" : "Link sturen"}
        </button>
      </form>
      <Link to="/inloggen" style={{ alignSelf: "flex-start" }}>
        Terug naar inloggen
      </Link>
      <p style={kleineTekst}>Na het kiezen van een nieuw wachtwoord word je op al je andere apparaten uitgelogd.</p>
    </Toegang>
  );
}

export function NieuwWachtwoord() {
  const { sleutel = "" } = useParams();
  const navigate = useNavigate();
  const ververs = useVerversIk();
  const keuze = useKeuzeInTabblad();
  const [wachtwoord, setWachtwoord] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);
  const link = useQuery({
    queryKey: ["herstellink", sleutel],
    queryFn: () => api<{ status: "geldig" | "verlopen" | "gebruikt" }>("/v1/auth/wachtwoord-herstel", { body: { sleutel } }),
    retry: false,
  });

  if (link.isPending) {
    return (
      <Toegang kicker="Wachtwoord vergeten" titel="Kies een nieuw wachtwoord">
        <SkeletBlok regels={3} />
      </Toegang>
    );
  }
  if (link.isError || link.data.status !== "geldig") return <WachtwoordVergeten verlopen />;

  const opslaan = async (e: FormEvent) => {
    e.preventDefault();
    setBezig(true);
    setFout(null);
    try {
      const r = await api<{ stap: "klaar" | "tweestap" }>("/v1/auth/wachtwoord-herstel/instellen", { body: { sleutel, wachtwoord } });
      if (r.stap === "tweestap") {
        navigate("/inloggen", { replace: true, state: { stap: "code" } });
        return;
      }
      const ik = await ververs();
      if (ik) navigate(bestemming(ik, keuze), { replace: true });
    } catch (x) {
      const f = x as ApiFout;
      if (f.fout === "verlopen" || f.fout === "gebruikt") void link.refetch();
      setFout(f);
    } finally {
      setBezig(false);
    }
  };

  return (
    <Toegang kicker="Wachtwoord vergeten" titel="Kies een nieuw wachtwoord">
      {fout && !fout.velden.length && <MeldingFout titel={fout.message} />}
      <form onSubmit={opslaan} style={{ display: "contents" }}>
        <WachtwoordVeld
          label="Nieuw wachtwoord"
          autoComplete="new-password"
          waarde={wachtwoord}
          bijWijzigen={setWachtwoord}
          sterkte
          required
          autoFocus
          fout={fout?.veld("wachtwoord")}
        />
        <button className="lhv-knop lhv-knop--primair" disabled={bezig}>
          Wachtwoord opslaan
        </button>
      </form>
      <p style={kleineTekst}>
        Na opslaan log je hier direct in. Op al je andere apparaten word je uitgelogd. Staat tweestapsverificatie aan, dan vragen we daarna je code.
      </p>
    </Toegang>
  );
}
