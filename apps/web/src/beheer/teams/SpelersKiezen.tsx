/**
 * S25 Spelers aan team toevoegen: een lijst van actieve clubspelers met zoeken, het standaardfilter
 * (geboortejaar en geslacht van het team) en per gekozen speler vast of invaller en een rugnummer.
 * Dezelfde lijst staat in stap 03 van Team toevoegen (S13). Spelers worden hier niet aangemaakt.
 */
import type { kandidatenAntwoord, selectieAntwoord, Teamcategorie } from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { IconArrowsExchange, IconSearch, IconX } from "@tabler/icons-react";
import { useState } from "react";
import { Link } from "react-router";
import type { z } from "zod";
import { api } from "../../api/client";
import { Segment } from "../../componenten/blok";
import { ICOON, Vink } from "../../componenten/formulier";
import { Paneel } from "../../componenten/paneel";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { useTeamBijgewerkt } from "./gegevens";
import { dubbeleRugnummers, gevolgTekst, huidigTekst, kandidatenlijst, pastTekst, verhuizers, volledigeNaam, type Kandidaat, type Keuze } from "./regels";

type Kandidaten = z.infer<typeof kandidatenAntwoord>;
type SelectieAntwoord = z.infer<typeof selectieAntwoord>;

/** Kandidaten voor een bestaand team, of voor een nieuw team op categorie en leeftijdsklasse. */
export function useKandidaten(doel: { teamId: string } | { categorie: Teamcategorie; leeftijdsklasse: number | null }) {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  const query =
    "teamId" in doel
      ? `team=${doel.teamId}`
      : `categorie=${doel.categorie}${doel.leeftijdsklasse ? `&leeftijdsklasse=${doel.leeftijdsklasse}` : ""}`;
  return useQuery({
    queryKey: ["kandidaten", clubId, seizoenId, query],
    queryFn: () => api<Kandidaten>(metSeizoen(`/teams/kandidaten?${query}`)),
  });
}

/** De lijst zelf, met de keuzes van buiten (zodat stap 03 van S13 ze kan bewaren tussen de stappen). */
export function Kandidatenlijst({
  kandidaten,
  team,
  keuzes,
  bijWijzigen,
  bezet = [],
}: {
  kandidaten: Kandidaat[] | undefined;
  team: { naam: string; categorie: Teamcategorie; leeftijdsklasse: number | null };
  keuzes: Keuze[];
  bijWijzigen: (k: Keuze[]) => void;
  /** Rugnummers die in het team al zijn vergeven. */
  bezet?: number[];
}) {
  const { seizoen } = useBeheer();
  const link = useBeheerLink();
  const [zoek, setZoek] = useState("");
  const filter = seizoen ? pastTekst(team, seizoen.naam) : null;
  const [alleenPassend, setAlleenPassend] = useState(filter !== null);
  if (!kandidaten) return <SkeletBlok regels={6} />;
  const lijst = kandidatenlijst(kandidaten, { zoek, alleenPassend });
  const dubbel = dubbeleRugnummers(keuzes, bezet);
  const wijzig = (spelerId: string, w: Partial<Keuze>) => bijWijzigen(keuzes.map((k) => (k.spelerId === spelerId ? { ...k, ...w } : k)));
  return (
    <div className="lhv-kandidaten">
      <label className="lhv-zoekveld" style={{ maxWidth: "none" }}>
        <IconSearch {...ICOON} />
        <input type="search" placeholder="Zoek op naam" aria-label="Zoek op naam" value={zoek} onChange={(e) => setZoek(e.target.value)} />
      </label>
      <div className="lhv-filters" style={{ justifyContent: "space-between" }}>
        <div className="lhv-filters">
          {filter &&
            (alleenPassend ? (
              <button type="button" className="lhv-filter lhv-filter--aan" onClick={() => setAlleenPassend(false)} aria-label={`Filter ${filter} uitzetten`}>
                {filter}
                <IconX {...ICOON} />
              </button>
            ) : (
              <button type="button" className="lhv-filter" onClick={() => setAlleenPassend(true)}>
                Alleen {filter.toLowerCase()}
              </button>
            ))}
        </div>
        <span className="lhv-mono" style={{ fontSize: 12, color: "var(--inkt-zacht)" }}>
          Zonder team bovenaan
        </span>
      </div>
      {lijst.length === 0 ? (
        <p className="lhv-leeg__tekst">Geen spelers gevonden{alleenPassend ? " met dit filter" : ""}.</p>
      ) : (
        <ul className="lhv-kandidatenlijst">
          {lijst.map((k) => {
            const keuze = keuzes.find((x) => x.spelerId === k.spelerId);
            const gevolg = keuze ? gevolgTekst(k, keuze.type, team.naam) : null;
            return (
              <li key={k.spelerId} className="lhv-kandidaat">
                <div className="lhv-kandidaat__kop">
                  <Vink
                    aan={!!keuze}
                    bijWijzigen={(aan) =>
                      bijWijzigen(aan ? [...keuzes, { spelerId: k.spelerId, type: "vast", rugnummer: null }] : keuzes.filter((x) => x.spelerId !== k.spelerId))
                    }
                  >
                    <span className="lhv-persoon__naam">{volledigeNaam(k)}</span>
                    <span className="lhv-persoon__meta" style={{ display: "block" }}>
                      {huidigTekst(k)}
                    </span>
                  </Vink>
                  <span className="lhv-mono" style={{ fontSize: 13, color: "var(--inkt-zacht)" }}>
                    {k.geboortejaar}
                  </span>
                </div>
                {keuze && (
                  <div className="lhv-kandidaat__keuze">
                    <div className="lhv-kandidaat__invoer">
                      <Segment
                        label={`Vast of invaller: ${volledigeNaam(k)}`}
                        opties={[
                          { waarde: "vast" as const, label: "Vast" },
                          { waarde: "invaller" as const, label: "Invaller" },
                        ]}
                        waarde={keuze.type}
                        bijWijzigen={(type) => wijzig(k.spelerId, { type })}
                      />
                      <input
                        className={`lhv-cel${dubbel.has(k.spelerId) ? " lhv-cel--fout" : ""}`}
                        style={{ width: 72 }}
                        inputMode="numeric"
                        placeholder="Nr."
                        aria-label={`Rugnummer van ${volledigeNaam(k)}`}
                        aria-invalid={dubbel.has(k.spelerId) || undefined}
                        value={keuze.rugnummer ?? ""}
                        onChange={(e) => {
                          const n = e.target.value.replace(/\D/g, "").slice(0, 2);
                          wijzig(k.spelerId, { rugnummer: n === "" || n === "0" ? null : Number(n) });
                        }}
                      />
                    </div>
                    {dubbel.has(k.spelerId) && <div className="lhv-rijmelding lhv-rijmelding--fout">Rugnummer {keuze.rugnummer} is al vergeven in {team.naam}.</div>}
                    {gevolg && (
                      <div className="lhv-kandidaat__gevolg">
                        <IconArrowsExchange {...ICOON} />
                        {gevolg}
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="lhv-persoon__meta">
        Speler staat er niet bij? Voeg hem eerst toe via <Link to={link("/beheer/spelers")}>Spelers</Link>.
      </p>
    </div>
  );
}

/** Het paneel vanuit het teamdetail (S12 › Selectie › Spelers toevoegen). */
export function SpelersToevoegen({
  team,
  bezet,
  bijSluiten,
}: {
  team: { id: string; naam: string; categorie: Teamcategorie; leeftijdsklasse: number | null };
  bezet: number[];
  bijSluiten: () => void;
}) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useTeamBijgewerkt();
  const meld = useMeldFout(["team", clubId, team.id]);
  const kandidaten = useKandidaten({ teamId: team.id });
  const [keuzes, setKeuzes] = useState<Keuze[]>([]);
  const [bevestigen, setBevestigen] = useState(false);
  const verhuis = verhuizers(keuzes, kandidaten.data?.items ?? []);
  const dubbel = dubbeleRugnummers(keuzes, bezet);
  const toevoegen = useMutation({
    mutationFn: () => api<SelectieAntwoord>(pad(`/teams/${team.id}/spelers`), { body: { spelers: keuzes } }),
    onSuccess: (a) => {
      bijgewerkt(a.team);
      const n = keuzes.length;
      toast(`${n} ${n === 1 ? "speler" : "spelers"} toegevoegd aan ${team.naam}${a.verhuisd.length ? `; ${a.verhuisd.length} verhuisd` : ""}`);
      bijSluiten();
    },
    onError: (e) => {
      setBevestigen(false);
      meld(e);
    },
  });
  const versturen = () => (verhuis.length > 0 ? setBevestigen(true) : toevoegen.mutate());
  return (
    <>
      <Paneel
        kicker={`${team.naam} · Selectie`}
        titel="Spelers toevoegen"
        bijSluiten={bijSluiten}
        bijVersturen={(e) => {
          e.preventDefault();
          versturen();
        }}
        voet={
          <>
            <span className="lhv-mono lhv-balk__tekst" style={{ marginRight: "auto", whiteSpace: "nowrap" }}>
              {keuzes.length} {keuzes.length === 1 ? "speler" : "spelers"} gekozen
            </span>
            <button type="submit" className="lhv-knop lhv-knop--primair" disabled={keuzes.length === 0 || dubbel.size > 0 || toevoegen.isPending}>
              Toevoegen aan {team.naam}
            </button>
          </>
        }
      >
        <Kandidatenlijst kandidaten={kandidaten.data?.items} team={team} keuzes={keuzes} bijWijzigen={setKeuzes} bezet={bezet} />
      </Paneel>
      {bevestigen && (
        <Venster
          kicker={`${team.naam} · Selectie`}
          titel={verhuis.length === 1 ? "Speler verhuist" : `${verhuis.length} spelers verhuizen`}
          bijSluiten={() => setBevestigen(false)}
          voet={
            <>
              <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => setBevestigen(false)}>
                Annuleren
              </button>
              <button type="button" className="lhv-knop lhv-knop--primair" disabled={toevoegen.isPending} onClick={() => toevoegen.mutate()}>
                Toevoegen en verhuizen
              </button>
            </>
          }
        >
          <ul className="lhv-gevolgen">
            {verhuis.map((k) => (
              <li key={k.spelerId}>
                <IconArrowsExchange {...ICOON} />
                <span>
                  {volledigeNaam(k)} verhuist van {k.huidigTeam?.naam} naar {team.naam}
                </span>
              </li>
            ))}
          </ul>
        </Venster>
      )}
    </>
  );
}
