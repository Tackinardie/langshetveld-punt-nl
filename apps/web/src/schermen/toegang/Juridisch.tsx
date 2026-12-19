/** Gebruiksvoorwaarden en privacyverklaring (S02): de teksten volgen vóór de livegang. */
import { Link } from "react-router";
import { Toegang } from "../../componenten/toegang";

export function Juridisch({ soort }: { soort: "voorwaarden" | "privacy" }) {
  const titel = soort === "voorwaarden" ? "Gebruiksvoorwaarden" : "Privacyverklaring";
  return (
    <Toegang kicker="langshetveld.nl" titel={titel}>
      <p style={{ margin: 0 }}>
        De {titel.toLowerCase()} van langshetveld.nl staat hier vóór de livegang. Vragen? Neem contact op met de clubbeheerder van je club.
      </p>
      <Link to="/inloggen" style={{ alignSelf: "flex-start" }}>
        Naar inloggen
      </Link>
    </Toegang>
  );
}
