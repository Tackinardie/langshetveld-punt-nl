/**
 * Route /profiel: Mijn profiel (S21) in de omgeving waar de gebruiker werkt. In beheer met menubalk
 * en bovenbalk, in platformbeheer met die van het platform, en anders (staf zonder beheerrol, of op
 * een telefoon) als losse pagina met een terugknop. De losse pagina staat in de kleuren van de club
 * (de gekozen club, anders de eerste); alleen in platformbeheer blijft het standaardpalet (BEH-ID-09).
 */
import { IconArrowLeft } from "@tabler/icons-react";
import { useEffect } from "react";
import { Link } from "react-router";
import logo from "../../beeld/logo-licht.svg";
import { BeheerOmgeving, PlatformShell } from "../../beheer/Shell";
import { TELEFOON, useMediaQuery } from "../../beheer/useSchermbreedte";
import { clubkleuren } from "../../componenten/club";
import { ICOON } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { useIngelogd } from "../../sessie/ingelogd";
import { bestemming, geldigeKeuze, gekozenClub, heeftBeheerrol, stijlclub, useIk, useKeuzeInTabblad } from "../../sessie/sessie";
import { Profiel } from "./Profiel";

function ProfielInhoud() {
  const ik = useIk().data;
  return ik ? <Profiel ik={ik} /> : <SkeletBlok regels={6} />;
}

export function ProfielPagina() {
  const { ik, omleiding } = useIngelogd();
  const inTabblad = useKeuzeInTabblad();
  const telefoon = useMediaQuery(TELEFOON);
  useEffect(() => {
    document.title = "Mijn profiel · langshetveld.nl";
  }, []);
  if (omleiding) return omleiding;
  if (!ik) return <SkeletBlok regels={6} />;
  const keuze = geldigeKeuze(ik, inTabblad);
  if (!telefoon && keuze && "platform" in keuze) {
    return (
      <PlatformShell ik={ik}>
        <ProfielInhoud />
      </PlatformShell>
    );
  }
  const club = gekozenClub(ik, inTabblad);
  if (!telefoon && club && heeftBeheerrol(club) && !(keuze && "werkplek" in keuze && keuze.werkplek === "coach_app")) {
    return (
      <BeheerOmgeving>
        <ProfielInhoud />
      </BeheerOmgeving>
    );
  }
  return (
    <div className="lhv lhv-app" data-theme="beheer" style={{ overflowY: "auto", ...clubkleuren(stijlclub(ik, inTabblad)?.club) }}>
      <header className="lhv-bovenbalk" style={{ padding: "0 var(--ruimte-5)" }}>
        <Link to={bestemming(ik, inTabblad)} className="lhv-knop lhv-knop--tekst" style={{ paddingLeft: 0, textDecoration: "none" }}>
          <IconArrowLeft {...ICOON} />
          Terug
        </Link>
        <img src={logo} width={160} height={26} alt="langshetveld.nl" style={{ marginLeft: "auto" }} />
      </header>
      <main className="lhv-inhoud" style={{ padding: "0 var(--ruimte-5) var(--ruimte-7)", maxWidth: 1280, margin: "0 auto" }}>
        <Profiel ik={ik} />
      </main>
    </div>
  );
}
