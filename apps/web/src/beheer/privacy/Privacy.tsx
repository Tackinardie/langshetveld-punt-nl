/**
 * Privacy en logboek (hoofdmenu 08): paginakop met de tabbladen Logboek (S22), Privacyverzoeken (S23)
 * en Bewaartermijnen (S32). Alleen voor clubbeheerders (rechtenmatrix: logboek.inzien, privacy.beheren).
 */
import { Navigate, NavLink } from "react-router";
import { Paginakop } from "../Voorlopig";
import { useBeheer, useBeheerLink } from "../omgeving";
import { useBewaartermijnen, useVerzoeken } from "./gegevens";

export function Privacykop() {
  return <Paginakop kicker="08 · Privacy en logboek" titel="Privacy en logboek" meta="Alleen voor clubbeheerders" />;
}

export function Privacytabs() {
  const link = useBeheerLink();
  const v = useVerzoeken();
  const b = useBewaartermijnen();
  const open = v.data?.items.filter((x) => x.status === "open") ?? [];
  const signaal = open.some((x) => x.signaal);
  const binnen30 = (b.data?.binnen30Dagen ?? 0) > 0;
  return (
    <nav className="lhv-tabbladen" aria-label="Privacy en logboek">
      <NavLink to={link("/beheer/privacy/logboek")} className="lhv-tabblad">
        Logboek
      </NavLink>
      <NavLink to={link("/beheer/privacy/verzoeken")} className="lhv-tabblad">
        Privacyverzoeken{open.length > 0 && ` · ${open.length}`}
        {signaal && <span className="lhv-rijstip" aria-label="Er is een verzoek met een uiterste datum binnen 7 dagen" />}
      </NavLink>
      <NavLink to={link("/beheer/privacy/bewaartermijnen")} className="lhv-tabblad">
        Bewaartermijnen
        {binnen30 && <span className="lhv-rijstip" aria-label="Er worden binnen 30 dagen spelers geanonimiseerd" />}
      </NavLink>
    </nav>
  );
}

/** /beheer/privacy: naar het eerste tabblad dat de gebruiker mag zien. */
export function PrivacyStart() {
  const link = useBeheerLink();
  const { mag } = useBeheer();
  return <Navigate to={link(mag("logboek.inzien") === "ja" ? "/beheer/privacy/logboek" : "/beheer/privacy/verzoeken")} replace />;
}
