/** De opmaak van Inloggen (S01): beeld links in kleur 2, formulier rechts. Ook voor S02–S05 en S35. */
import type { CSSProperties, ReactNode } from "react";
import logo from "../beeld/logo-donker.svg";
import veld from "../beeld/veld-lijnen.svg";

export function Toegang({
  kicker,
  titel,
  children,
  stijl,
}: {
  kicker: ReactNode;
  titel: ReactNode;
  children: ReactNode;
  /** Clubkleuren, bijvoorbeeld bij een uitnodiging (S02). */
  stijl?: CSSProperties;
}) {
  return (
    <div className="lhv lhv-app" data-theme="beheer" style={stijl}>
      <div className="lhv-toegang">
        <div className="lhv-toegang__beeld">
          <a href="/" aria-label="langshetveld.nl, naar de website" style={{ position: "relative", alignSelf: "flex-start" }}>
            <img src={logo} width={230} height={37} alt="" style={{ display: "block" }} />
          </a>
          <div style={{ position: "relative" }}>
            <h2 className="lhv-toegang__titel">
              Alles van je club,
              <br />
              <em>langs het veld.</em>
            </h2>
            <p style={{ margin: "var(--ruimte-4) 0 0", maxWidth: 380, opacity: 0.85 }}>
              Teams, spelers en staf op één plek. Voor clubbeheerders, technisch coördinatoren en coaches.
            </p>
          </div>
          <span className="lhv-mono" style={{ opacity: 0.7, position: "relative" }}>
            langshetveld.nl
          </span>
          <img className="lhv-toegang__veld" src={veld} alt="" aria-hidden="true" />
        </div>
        <main className="lhv-toegang__form">
          <div>
            <div className="lhv-mono lhv-paginakop__kicker">{kicker}</div>
            <h1>{titel}</h1>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}

export const kleineTekst = { margin: 0, fontSize: 14, color: "var(--inkt-zacht)" } as const;
