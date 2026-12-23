/**
 * Hoofdmenu 07 Club: zeven tabbladen (S07, S30, S31, S08, S26, S27, S36). Een technisch coördinator ziet alleen
 * Spelvormen en Lichtingen, zonder te kunnen wijzigen. Elk tabblad heeft zijn eigen Opslaan en waarschuwt
 * bij weggaan met onopgeslagen wijzigingen.
 */
import type { Actie, clubgegevens } from "@langshetveld/shared";
import { useQuery } from "@tanstack/react-query";
import { Navigate, NavLink, Outlet, useLocation } from "react-router";
import type { z } from "zod";
import { api } from "../../api/client";
import { useClubpad } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";

export type Clubgegevens = z.infer<typeof clubgegevens>;

export const CLUBTABS: { pad: string; label: string; actie: Actie }[] = [
  { pad: "gegevens", label: "Clubgegevens", actie: "club.inzien" },
  { pad: "huisstijl", label: "Huisstijl", actie: "club.inzien" },
  { pad: "instellingen", label: "Instellingen", actie: "club.inzien" },
  { pad: "accommodaties", label: "Accommodaties", actie: "accommodatie.inzien" },
  { pad: "spelvormen", label: "Spelvormen", actie: "spelvorm.inzien" },
  { pad: "lichtingen", label: "Lichtingen", actie: "lichting.inzien" },
  // S36: ook zichtbaar als de functie niet in de versie van de club zit; het tabblad legt dan uit waarom.
  { pad: "mcp-koppeling", label: "MCP-koppeling", actie: "aikoppeling.beheren" },
];

export function useClubtabs() {
  const { mag } = useBeheer();
  return CLUBTABS.filter((t) => mag(t.actie) !== "nee" && (mag(t.actie) !== "niet_in_versie" || t.actie === "aikoppeling.beheren"));
}

export function useClubgegevens() {
  const { pad, clubId } = useClubpad();
  const { mag } = useBeheer();
  return useQuery({
    queryKey: ["clubgegevens", clubId],
    queryFn: () => api<Clubgegevens>(pad("/club")),
    enabled: mag("club.inzien") === "ja",
  });
}

export function Club() {
  const { context } = useBeheer();
  const tabs = useClubtabs();
  const link = useBeheerLink();
  const gegevens = useClubgegevens();
  if (tabs.length === 0) return <NietGevonden />;
  const meta = gegevens.data ? `${gegevens.data.naam} · ${gegevens.data.plaats}` : context.club.naam;
  return (
    <>
      <div className="lhv-paginakop lhv-paginakop--compact">
        <div>
          <div className="lhv-mono lhv-paginakop__kicker">07 · Club</div>
          <h1 className="lhv-paginakop__titel">Club</h1>
        </div>
        <span className="lhv-mono lhv-paginakop__meta">{meta}</span>
      </div>
      <nav className="lhv-tabbladen" aria-label="Onderdelen van Club">
        {tabs.map((t) => (
          <NavLink key={t.pad} to={link(`/beheer/club/${t.pad}`)} className="lhv-tabblad">
            {t.label}
          </NavLink>
        ))}
      </nav>
      <div className="lhv-clubtab">
        <Outlet />
      </div>
    </>
  );
}

/** /beheer/club: naar het eerste tabblad dat deze gebruiker ziet. */
export function ClubStart() {
  const tabs = useClubtabs();
  const { search } = useLocation();
  const eerste = tabs[0];
  if (!eerste) return <NietGevonden />;
  return <Navigate replace to={{ pathname: `/beheer/club/${eerste.pad}`, search }} />;
}

/** Een tabblad dat deze gebruiker niet mag zien, toont Niet gevonden (zoals een onbekend adres). */
export function Tabwacht({ actie, children }: { actie: Actie; children: React.ReactNode }) {
  const { mag } = useBeheer();
  const r = mag(actie);
  if (r !== "ja" && r !== "bereik") return <NietGevonden />;
  return <>{children}</>;
}
