/**
 * S33 Wachtscherm voor een account zonder beheerrol en zonder team, bijvoorbeeld als de rol bij een
 * nieuw seizoen hoort. Wie een team heeft, gaat naar de coach-app. Toont de rollen bij de gekozen club, met Mijn profiel en Uitloggen. Licht en in de clubkleuren, zoals Mijn profiel en de
 * e-mails (besluit 22 december 2026); het donkere thema hoort bij de coach-app zelf.
 */
import { CLUBROL_LABEL, tcBereik, TEAMROL_LABEL, type ClubcontextAntwoord } from "@langshetveld/shared";
import { IconHourglassHigh, IconUserCircle } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate } from "react-router";
import { api } from "../../api/client";
import { clubkleuren, Clublogo } from "../../componenten/club";
import { ICOON } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { bestemming, gekozenClub, useIk, useKeuzeInTabblad, useUitloggen } from "../../sessie/sessie";

export function Wachtscherm() {
  const ik = useIk();
  const keuze = useKeuzeInTabblad();
  const uitloggen = useUitloggen();
  const club = ik.data ? (gekozenClub(ik.data, keuze) ?? ik.data.contexten[0] ?? null) : null;
  const context = useQuery({
    queryKey: ["clubcontext", club?.club.id],
    queryFn: () => api<ClubcontextAntwoord>(`/v1/clubs/${club!.club.id}/context`),
    enabled: !!club,
  });

  if (ik.data === null) return <Navigate to="/inloggen" replace />;
  if (ik.data) {
    const naar = bestemming(ik.data, keuze);
    if (naar !== "/wachten") return <Navigate to={naar} replace />;
  }

  return (
    <div className="lhv lhv-app" data-theme="beheer" style={clubkleuren(club?.club)}>
      <div className="lhv-telefoon" style={{ maxWidth: 560, margin: "0 auto" }}>
        {club && (
          <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-3)", padding: "var(--ruimte-4) var(--ruimte-5)", borderBottom: "1px solid var(--lijn)" }}>
            <Clublogo naam={club.club.naam} korteNaam={club.club.korteNaam} logo={club.club.logo} />
            <strong>{club.club.naam}</strong>
          </div>
        )}
        <main className="lhv-telefoon__inhoud">
          {!ik.data ? (
            <SkeletBlok regels={4} />
          ) : (
            <>
              <span
                style={{ display: "inline-flex", width: 64, height: 64, alignItems: "center", justifyContent: "center", borderRadius: "50%", background: "var(--kleur-2)", color: "var(--op-kleur-2)" }}
              >
                <IconHourglassHigh {...ICOON} className="lhv-ico lhv-ico--32" />
              </span>
              <h1>
                Je account <span className="lhv-paginakop__accent">is klaar</span>
              </h1>
              <p style={{ margin: 0, color: "var(--inkt-zacht)", lineHeight: "24px" }}>
                {club
                  ? `Je hebt nog geen team bij ${club.club.naam}. Zodra de clubbeheerder je aan een team koppelt, kun je beginnen.`
                  : "Je hebt nog geen rol bij een club. Zodra een club je een rol geeft, krijg je bericht."}
              </p>
              {club &&
                [club, ...ik.data.contexten.filter((c) => c.staflidId !== club.staflidId)].map((c, i, alle) => (
                  <section key={c.staflidId} className="lhv-clubkaart" style={{ background: "var(--vlak-hoog)" }} aria-label={`Jouw rollen bij ${c.club.naam}`}>
                    <div className="lhv-clubkaart__kop" style={{ borderColor: "var(--lijn-sterk)" }}>
                      <strong style={{ fontSize: 20 }}>{alle.length > 1 ? c.club.naam : "Jouw rollen"}</strong>
                    </div>
                    {c.clubrol !== "geen" && (
                      <div className="lhv-rolregel" style={{ borderColor: "var(--lijn)" }}>
                        <span className="lhv-rolregel__naam">{CLUBROL_LABEL[c.clubrol]}</span>
                        {tcBereik(c) && <span>{tcBereik(c)}</span>}
                      </div>
                    )}
                    {c.teamrollen.map((t) => (
                      <div key={`${t.teamId}${t.rol}`} className="lhv-rolregel" style={{ borderColor: "var(--lijn)" }}>
                        <span className="lhv-rolregel__naam">{TEAMROL_LABEL[t.rol]}</span>
                        <span className="lhv-teamnaam">{t.team}</span>
                      </div>
                    ))}
                    {i === 0 && (
                      <div className="lhv-rolregel" style={{ border: 0 }}>
                        <span className="lhv-rolregel__naam">Seizoen</span>
                        <span>{context.data?.actiefSeizoen?.naam ?? "–"}</span>
                      </div>
                    )}
                  </section>
                ))}
              <span style={{ flex: 1 }} />
              {(ik.data.account.isPlatformbeheerder || ik.data.contexten.some((c) => c.clubrol !== "geen")) && (
                <Link to="/kiezen" className="lhv-knop lhv-knop--secundair" style={{ justifyContent: "center" }}>
                  Naar beheer of andere rol kiezen
                </Link>
              )}
              <Link to="/profiel" className="lhv-knop lhv-knop--secundair" style={{ justifyContent: "center" }}>
                <IconUserCircle {...ICOON} />
                Mijn profiel
              </Link>
              <button type="button" className="lhv-knop lhv-knop--tekst" style={{ justifyContent: "center" }} onClick={uitloggen}>
                Uitloggen
              </button>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
