/**
 * S04 Tweestapsverificatie instellen: QR-code en sleutel, de eerste code bevestigen, daarna de
 * herstelcodes. Verplicht voor clubbeheerders (A5); anderen komen hier via Mijn profiel.
 * De QR-code wordt in de browser gemaakt: het geheim gaat nergens anders heen (V3).
 */
import { useQuery } from "@tanstack/react-query";
import QRCode from "qrcode";
import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { api, ApiFout } from "../../api/client";
import { Codevakken, MeldingFout } from "../../componenten/formulier";
import { Herstelcodes } from "../../componenten/herstelcodes";
import { SkeletBlok } from "../../componenten/skelet";
import { Toegang } from "../../componenten/toegang";
import { bestemming, useIk, useKeuzeInTabblad, useVerversIk } from "../../sessie/sessie";

/** De sleutel in groepjes van vier, makkelijker over te typen. */
export const inGroepjes = (geheim: string) => geheim.replace(/(.{4})(?=.)/g, "$1 ");

export function TweestapInstellen() {
  const ik = useIk();
  const navigate = useNavigate();
  const ververs = useVerversIk();
  const keuze = useKeuzeInTabblad();
  const terug = (useLocation().state as { terug?: string } | null)?.terug;
  const [codes, setCodes] = useState<string[] | null>(null);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);
  const start = useQuery({
    queryKey: ["tweestap-instellen"],
    queryFn: async () => {
      const r = await api<{ geheim: string; otpauth: string }>("/v1/auth/tweestap/instellen", { methode: "POST", body: {} });
      return { ...r, qr: await QRCode.toDataURL(r.otpauth, { margin: 0, width: 296, errorCorrectionLevel: "M" }) };
    },
    enabled: !!ik.data,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  if (ik.data === null) return <Navigate to="/inloggen" replace />;
  const verplicht = !!ik.data?.tweestap.verplicht;
  const kicker = verplicht ? "Verplicht voor clubbeheerders" : "Beveiliging";

  const bevestig = async (code: string) => {
    setBezig(true);
    setFout(null);
    try {
      const r = await api<{ herstelcodes: string[] }>("/v1/auth/tweestap/bevestigen", { body: { code } });
      setCodes(r.herstelcodes);
    } catch (x) {
      const f = x as ApiFout;
      if (f.fout === "niet_gestart") void start.refetch();
      setFout(f);
    } finally {
      setBezig(false);
    }
  };

  if (codes) {
    const verder = async () => {
      const nieuw = await ververs();
      navigate(terug ?? (nieuw ? bestemming(nieuw, keuze) : "/inloggen"), { replace: true });
    };
    const naarBeheer = !terug && ik.data && bestemming({ ...ik.data, tweestapInstellenVereist: false }, keuze) === "/beheer";
    return (
      <Toegang kicker="Tweestapsverificatie staat aan" titel="Bewaar je herstelcodes">
        <Herstelcodes codes={codes} knop={terug ? "Terug naar Mijn profiel" : naarBeheer ? "Naar Overzicht" : "Verder"} bijKlaar={verder} />
      </Toegang>
    );
  }

  return (
    <Toegang kicker={kicker} titel="Tweestapsverificatie">
      <p style={{ margin: 0 }}>
        Je logt voortaan in met je wachtwoord én een code uit een authenticator-app. Zo kan niemand met alleen je wachtwoord bij de gegevens van je
        club.
      </p>
      {start.isError ? (
        <MeldingFout titel={start.error.message} />
      ) : !start.data ? (
        <SkeletBlok regels={3} />
      ) : (
        <div style={{ display: "flex", gap: "var(--ruimte-5)", alignItems: "flex-start", flexWrap: "wrap" }}>
          <img className="lhv-qr" src={start.data.qr} alt="QR-code voor je authenticator-app" />
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-2)" }}>
            <strong style={{ fontWeight: 600 }}>1. Scan de code</strong>
            <span style={{ fontSize: 14, color: "var(--inkt-zacht)" }}>Lukt scannen niet? Typ deze sleutel over:</span>
            <span className="lhv-sleutel" style={{ userSelect: "all" }}>
              {inGroepjes(start.data.geheim)}
            </span>
          </div>
        </div>
      )}
      <strong style={{ fontWeight: 600 }}>2. Vul de 6 cijfers in</strong>
      {fout && <MeldingFout titel={fout.message} />}
      <Codevakken label="Code uit je authenticator-app" bijKlaar={bevestig} uit={bezig || !start.data} />
      {terug && (
        <button type="button" className="lhv-knop lhv-knop--tekst" style={{ alignSelf: "flex-start" }} onClick={() => navigate(terug)}>
          Annuleren
        </button>
      )}
    </Toegang>
  );
}
