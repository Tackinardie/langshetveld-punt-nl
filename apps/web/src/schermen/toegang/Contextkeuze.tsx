/**
 * S05 Contextkeuze: per club de rollen met hun werkplek (clubrol → Beheer, teamrol → coach-app) en,
 * voor platformbeheerders, platformbeheer. De keuze geldt voor dit tabblad (V4); met "Onthoud mijn
 * keuze" ook voor een volgende keer (A8g).
 */
import { CLUBROL_LABEL, tcBereik, type Clubcontext, type IkAntwoord } from "@langshetveld/shared";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { api, ApiFout } from "../../api/client";
import { clubkleuren, Clublogo } from "../../componenten/club";
import { MeldingFout, Vink } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { kleineTekst, Toegang } from "../../componenten/toegang";
import { bestemming, geldigeKeuze, useIk, useKeuzeInTabblad, zetKeuze, type Keuze } from "../../sessie/sessie";

type Optie = { sleutel: string; label: string; werkplek: "beheer" | "coach_app" | "platform"; keuze: Keuze };

export function clubrolLabel(c: Clubcontext): string | null {
  if (c.clubrol === "geen") return null;
  const label = CLUBROL_LABEL[c.clubrol];
  const bereik = tcBereik(c);
  return bereik ? `${label} · ${bereik}` : label;
}

/** De keuzes per club, in de volgorde van S05: eerst de clubrol, dan de teamrollen. */
export function optiesVan(c: Clubcontext): Optie[] {
  const opties: Optie[] = [];
  const clubrol = clubrolLabel(c);
  if (clubrol) opties.push({ sleutel: `${c.staflidId}:beheer`, label: clubrol, werkplek: "beheer", keuze: { staflidId: c.staflidId, werkplek: "beheer" } });
  for (const t of c.teamrollen) {
    opties.push({
      sleutel: `${c.staflidId}:${t.teamId}:${t.rol}`,
      label: t.label,
      werkplek: "coach_app",
      keuze: { staflidId: c.staflidId, werkplek: "coach_app", teamId: t.teamId },
    });
  }
  return opties;
}

const PLATFORM: Optie = { sleutel: "platform", label: "Platformbeheerder", werkplek: "platform", keuze: { platform: true } };

function beginOptie(ik: IkAntwoord, keuze: Keuze | null): string | null {
  const k = geldigeKeuze(ik, keuze);
  if (!k) return null;
  if ("platform" in k) return PLATFORM.sleutel;
  const c = ik.contexten.find((x) => x.staflidId === k.staflidId);
  const opties = c ? optiesVan(c) : [];
  return (opties.find((o) => o.werkplek === (k.werkplek ?? "beheer")) ?? opties[0])?.sleutel ?? null;
}

const KNOP = { beheer: "Verder naar beheer", coach_app: "Verder naar coach-app", platform: "Verder naar platformbeheer" };
const WERKPLEK = { beheer: "Beheer", coach_app: "Coach-app", platform: "Platform" };

export function Contextkeuze() {
  const ik = useIk();
  if (ik.isPending) {
    return (
      <Toegang kicker="Welkom" titel="Waar ga je werken?">
        <SkeletBlok regels={4} />
      </Toegang>
    );
  }
  if (!ik.data) return <Navigate to="/inloggen" replace />;
  if (ik.data.tweestapInstellenVereist) return <Navigate to="/tweestap-instellen" replace />;
  return <Kiezen ik={ik.data} />;
}

function Kiezen({ ik }: { ik: IkAntwoord }) {
  const navigate = useNavigate();
  const inTabblad = useKeuzeInTabblad();
  const [gekozen, setGekozen] = useState(() => beginOptie(ik, inTabblad));
  const [onthouden, setOnthouden] = useState(true);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const [bezig, setBezig] = useState(false);

  const alle = [...ik.contexten.flatMap(optiesVan), ...(ik.account.isPlatformbeheerder ? [PLATFORM] : [])];
  const optie = alle.find((o) => o.sleutel === gekozen);

  const verder = async () => {
    if (!optie) return;
    setBezig(true);
    setFout(null);
    try {
      if (onthouden) {
        const k = optie.keuze;
        await api("/v1/auth/keuze", { methode: "PUT", body: "platform" in k ? { platform: true } : { staflidId: k.staflidId } });
      }
      zetKeuze(optie.keuze);
      navigate(bestemming(ik, optie.keuze), { replace: true });
    } catch (x) {
      setFout(x as ApiFout);
    } finally {
      setBezig(false);
    }
  };

  const rolknop = (o: Optie) => (
    <button
      key={o.sleutel}
      type="button"
      role="radio"
      aria-checked={gekozen === o.sleutel}
      className={`lhv-rolknop${gekozen === o.sleutel ? " lhv-rolknop--aan" : ""}`}
      onClick={() => setGekozen(o.sleutel)}
    >
      <span className="lhv-radio" aria-hidden="true" />
      {o.label}
      <span className={`lhv-werkplek${o.werkplek === "coach_app" ? " lhv-werkplek--coach" : ""}`}>{WERKPLEK[o.werkplek]}</span>
    </button>
  );

  return (
    <Toegang kicker={`Hoi ${ik.account.voornaam}`} titel="Waar ga je werken?">
      {fout && <MeldingFout titel={fout.message} />}
      <div role="radiogroup" aria-label="Club en rol" style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-4)" }}>
        {ik.contexten.map((c) => (
          <section key={c.staflidId} className="lhv-clubkaart" style={clubkleuren(c.club)} aria-label={c.club.naam}>
            <div className="lhv-clubkaart__kop">
              <Clublogo naam={c.club.naam} korteNaam={c.club.korteNaam} logo={c.club.logo} />
              <strong>{c.club.naam}</strong>
            </div>
            {optiesVan(c).map(rolknop)}
          </section>
        ))}
        {ik.account.isPlatformbeheerder && (
          <section className="lhv-clubkaart" aria-label="Platformbeheer">
            <div className="lhv-clubkaart__kop">
              <strong>Platformbeheer</strong>
            </div>
            {rolknop(PLATFORM)}
          </section>
        )}
      </div>
      <Vink aan={onthouden} bijWijzigen={setOnthouden}>
        Onthoud mijn keuze
      </Vink>
      <button className="lhv-knop lhv-knop--primair" onClick={verder} disabled={!optie || bezig}>
        {optie ? KNOP[optie.werkplek] : "Kies waar je gaat werken"}
      </button>
      <p style={kleineTekst}>Wisselen kan later altijd via de clubnaam bovenin.</p>
    </Toegang>
  );
}
