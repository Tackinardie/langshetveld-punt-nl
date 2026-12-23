/**
 * S35 Geen toegang: de beheermodule zonder beheerrol, een pagina die niet (meer) bestaat (404, binnen
 * de beheeromgeving) en beheer op een telefoon (onder 700 px breed).
 */
import { CLUBROL_LABEL, type Clubcontext } from "@langshetveld/shared";
import { IconArrowLeft, IconDeviceDesktop, IconDeviceMobile, IconHome } from "@tabler/icons-react";
import { Link, useNavigate } from "react-router";
import logo from "../../beeld/logo-licht.svg";
import { ICOON } from "../../componenten/formulier";
import { kleineTekst, Toegang } from "../../componenten/toegang";
import { useUitloggen, zetKeuze, type Keuze } from "../../sessie/sessie";
import { rollenTekst } from "./Activeren";

export function GeenToegangBeheer({ club }: { club: Clubcontext }) {
  const uitloggen = useUitloggen();
  const navigate = useNavigate();
  const rollen = [
    ...(club.clubrol !== "geen" ? [{ rol: CLUBROL_LABEL[club.clubrol] }] : []),
    ...club.teamrollen.map((t) => ({ rol: t.label.split(" ")[0]!, bij: t.team })),
  ];
  const naarCoachApp = () => {
    const k: Keuze = { staflidId: club.staflidId, werkplek: "coach_app" };
    zetKeuze(k);
    navigate("/wachten");
  };
  return (
    <Toegang kicker="Geen toegang" titel="Dit deel is voor beheer">
      <p style={{ margin: 0 }}>
        De beheermodule is voor clubbeheerders en technisch coördinatoren.
        {rollen.length > 0 && ` Jij bent ${rollenTekst(rollen)} bij ${club.club.naam}.`}
      </p>
      <button type="button" className="lhv-knop lhv-knop--primair" onClick={naarCoachApp}>
        <IconDeviceMobile {...ICOON} />
        Naar de coach-app
      </button>
      <p style={kleineTekst}>Heb je toch beheertaken? Vraag je clubbeheerder om een clubrol.</p>
      <button type="button" className="lhv-knop lhv-knop--tekst" style={{ alignSelf: "flex-start", paddingLeft: 0 }} onClick={uitloggen}>
        Uitloggen
      </button>
    </Toegang>
  );
}

/** 404 binnen de beheeromgeving (de shell staat eromheen). */
export function NietGevonden({ terug = "/beheer", tekst }: { terug?: string; tekst?: string }) {
  const navigate = useNavigate();
  return (
    <div className="lhv-geentoegang">
      <span className="lhv-geentoegang__code" aria-hidden="true">
        404
      </span>
      <h1 className="lhv-leeg__titel" style={{ margin: 0 }}>
        Deze pagina bestaat niet (meer)
      </h1>
      <p className="lhv-leeg__tekst">
        {tekst ??
          "Misschien is het team of de speler gearchiveerd, of hoort het bij een ander seizoen. Controleer de seizoenkiezer of ga terug naar Overzicht."}
      </p>
      <div style={{ display: "flex", gap: "var(--ruimte-3)", flexWrap: "wrap" }}>
        <Link to={terug} className="lhv-knop lhv-knop--primair">
          <IconHome {...ICOON} />
          Naar Overzicht
        </Link>
        <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => navigate(-1)}>
          <IconArrowLeft {...ICOON} />
          Vorige pagina
        </button>
      </div>
    </div>
  );
}

/** 404 buiten de beheeromgeving, bijvoorbeeld een onbekend adres voor het inloggen. */
export function NietGevondenLos() {
  return (
    <Toegang kicker="404" titel="Deze pagina bestaat niet">
      <p style={{ margin: 0 }}>Controleer het adres, of ga naar de startpagina.</p>
      <Link to="/" className="lhv-knop lhv-knop--primair" style={{ alignSelf: "flex-start" }}>
        Naar de startpagina
      </Link>
    </Toegang>
  );
}

/** S35 telefoon: beheer werkt vanaf 700 px breed (tablet of computer). */
export function Telefoon() {
  const uitloggen = useUitloggen();
  return (
    <div className="lhv lhv-app" data-theme="beheer">
      <div className="lhv-telefoon">
        <div style={{ padding: "var(--ruimte-5)" }}>
          <img src={logo} width={200} height={32} alt="langshetveld.nl" />
        </div>
        <main className="lhv-telefoon__inhoud" style={{ justifyContent: "center" }}>
          <span
            style={{ display: "inline-flex", width: 64, height: 64, alignItems: "center", justifyContent: "center", borderRadius: "50%", background: "var(--kleur-2)", color: "var(--op-kleur-2)" }}
          >
            <IconDeviceDesktop {...ICOON} className="lhv-ico lhv-ico--32" />
          </span>
          <h1>Beheer werkt op tablet of computer</h1>
          <p style={{ margin: 0, color: "var(--inkt-zacht)", lineHeight: "24px" }}>
            Op een telefoon is het scherm te klein voor tabellen en invoer. Open langshetveld.nl op je tablet of computer.
          </p>
          <button type="button" className="lhv-knop lhv-knop--tekst" style={{ justifyContent: "center" }} onClick={uitloggen}>
            Uitloggen
          </button>
        </main>
      </div>
    </div>
  );
}
