/** Een verkleinde beheermodule in de gekozen clubkleuren, met de voorbeeldgetallen van De Waterkant. */
import { IconCalendar, IconChartBar, IconHome, IconLock, IconShield, IconShirtSport, IconUsers, IconUserStar } from "@tabler/icons-react";

export type Beeld = "overzicht" | "teams" | "analyse";
const MENU = [
  ["Overzicht", IconHome, "overzicht"],
  ["Spelers", IconUsers, ""],
  ["Teams", IconShirtSport, "teams"],
  ["Analyse", IconChartBar, "analyse"],
  ["Seizoenen", IconCalendar, ""],
  ["Staf", IconUserStar, ""],
  ["Club", IconShield, ""],
  ["Privacy", IconLock, ""],
] as const;

const SIGNALEN = [
  [14, "spelers zonder team"],
  [2, "teams zonder coach"],
  [2, "uitnodigingen verlopen"],
  [1, "team met te weinig spelers"],
] as const;
const TEAMS = [
  ["JO13-1", "11 tegen 11", 16, "Sanne Mulder"],
  ["JO11-1", "8 tegen 8", 11, "Sanne Mulder"],
  ["JO11-2", "8 tegen 8", 12, "Peter Smit"],
  ["MO13-1", "11 tegen 11", 14, ""],
  ["JO9-3", "6 tegen 6", 8, ""],
] as const;
const JAREN = [
  ["2014", 26],
  ["2015", 31],
  ["2016", 38],
  ["2017", 34],
  ["2018", 22],
  ["2019", 17],
] as const;

export function Beheerbeeld({ beeld }: { beeld: Beeld }) {
  const kop = { overzicht: "Overzicht", teams: "Teams", analyse: "Bezetting" }[beeld];
  return (
    <div className="site-laptop" role="img" aria-label={`Voorbeeld van de beheermodule: ${kop}`}>
      <div className="site-laptop__scherm" aria-hidden="true">
        <div className="site-mini">
          <header>
            <span>Beheer · v.v. De Waterkant</span>
            <span>Clubbeheerder · Kees Bakker</span>
          </header>
          <nav>
            {MENU.map(([naam, Icoon, id]) => (
              <span key={naam} data-aan={id === beeld || undefined}>
                <Icoon size="1.7em" stroke={1.5} />
                {naam}
              </span>
            ))}
          </nav>
          <main key={beeld}>
            <h4>{kop}</h4>
            {beeld === "overzicht" && (
              <>
                <div className="site-mini__cijfers">
                  {[["Spelers", 320], ["Teams", 18], ["Staf", 45], ["Uitnodigingen", 5]].map(([n, c]) => (
                    <div key={n}>
                      {n}
                      <b>{c}</b>
                    </div>
                  ))}
                </div>
                <h5>Aandacht nodig</h5>
                {SIGNALEN.map(([n, t]) => (
                  <p key={t}>
                    <i />
                    <b>{n}</b>
                    {t}
                    <u>Bekijken</u>
                  </p>
                ))}
              </>
            )}
            {beeld === "teams" &&
              TEAMS.map(([n, s, a, c]) => (
                <p key={n}>
                  <b className="site-mini__team">{n}</b>
                  <span>{s}</span>
                  <span>{a} spelers</span>
                  {c ? <span>{c}</span> : <span data-let="">Geen coach</span>}
                </p>
              ))}
            {beeld === "analyse" && (
              <div className="site-mini__staven">
                {JAREN.map(([j, n]) => (
                  <div key={j}>
                    <b>{n}</b>
                    <i style={{ height: `${(n / 38) * 76}%` }} />
                    {j}
                  </div>
                ))}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
