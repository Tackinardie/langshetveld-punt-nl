/**
 * S13 Team toevoegen (wizard in vier stappen) en Team bewerken. Alleen stap 01 is verplicht: daarna
 * kan het team al worden aangemaakt. Spelvormwaarden komen uit Club › Spelvormen; alleen een andere
 * waarde gaat mee naar de API, die dan het label Afwijkend zet. Nieuwe uitnodigingen uit stap 02
 * gaan na het aanmaken via Staf voor een team (S29), omdat het team dan pas bestaat.
 */
import {
  LEEFTIJDSKLASSE_MAX,
  LEEFTIJDSKLASSE_MIN,
  MINUTEN_PER_PERIODE_MAX,
  MINUTEN_PER_PERIODE_MIN,
  SPELVORM,
  TEAMCATEGORIE,
  TEAMROL,
  TEAMROL_LABEL,
  VELDAFMETING,
  VOLGNUMMER_MAX,
  WISSELREGEL,
  teamnaam,
  type spelvormen,
  type stafAntwoord,
  type TeamDetail,
  type Teamcategorie,
  type Teamrol,
  type teamStafAntwoord,
  type teamVoorstel,
} from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconCheck, IconInfoCircle, IconMail, IconSearch, IconX } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { LaadFout, Schakelaar } from "../../componenten/blok";
import { ICOON, KeuzeVeld, MeldingFout, TekstVeld, Veld } from "../../componenten/formulier";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";
import { speeltijdTekst, spelvormTekst, VELDAFMETING_KORT, VELDAFMETING_LABEL, WISSELREGEL_LABEL } from "../club/teksten";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { useTeam, useTeams } from "./gegevens";
import { CATEGORIE_LABEL, geborenIn, verhuizers, volledigeNaam, type Keuze } from "./regels";
import { Kandidatenlijst, useKandidaten } from "./SpelersKiezen";
import {
  aantalWijzigingen,
  afwijkingen,
  isEmail,
  metLeeftijd,
  speeltijdOpties,
  STANDAARD,
  teamWijzigingen,
  volgendeRol,
  type Stafkeuze,
  type Teamvelden,
  type Waarden,
} from "./formulierregels";

type Voorstel = z.infer<typeof teamVoorstel>;
type Spelvormen = z.infer<typeof spelvormen>;
type StafAntwoord = z.infer<typeof stafAntwoord>;
type TeamStafAntwoord = z.infer<typeof teamStafAntwoord>;


const STAPPEN = [
  { naam: "Team", soort: "Verplicht" },
  { naam: "Staf", soort: "Optioneel" },
  { naam: "Spelers", soort: "Optioneel" },
  { naam: "Controle", soort: "" },
] as const;


function naamVan(v: Pick<Teamvelden, "categorie" | "leeftijdsklasse" | "veteranencategorieId" | "volgnummer">, vet: { id: string; naam: string }[]) {
  return teamnaam({ ...v, veteranencategorieNaam: vet.find((c) => c.id === v.veteranencategorieId)?.naam ?? null });
}

function useVeteranencategorieen() {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  const q = useQuery({ queryKey: ["spelvormen", clubId, seizoenId], queryFn: () => api<Spelvormen>(metSeizoen("/spelvormen")) });
  return (q.data?.veteranencategorieen ?? []).filter((c) => c.status === "actief");
}

// --- Stap 01 en Bewerken: de teamvelden ------------------------------------------------------------

function Teamvelden({
  v,
  zet,
  club,
  fout,
  bestaand,
  naamHint,
  bewerken,
}: {
  v: Teamvelden;
  zet: (w: Partial<Teamvelden>) => void;
  /** De clubwaarden: bij bewerken "Club: … · Terugzetten" als de waarde afwijkt. */
  club: Waarden | null;
  fout: ApiFout | null;
  bestaand?: string;
  naamHint?: string;
  bewerken?: boolean;
}) {
  const { seizoen } = useBeheer();
  const vet = useVeteranencategorieen();
  const w = v.waarden;
  const zetW = (n: Partial<Waarden>) => zet({ waarden: { ...w, ...n } });
  const terug = (velden: (keyof Waarden)[], tekst: string) =>
    bewerken && club && velden.some((k) => w[k] !== club[k]) ? (
      <span>
        Club: {tekst} ·{" "}
        <button
          type="button"
          className="lhv-knop--kaal lhv-link"
          onClick={() => zetW(Object.fromEntries(velden.map((k) => [k, club[k]])) as Partial<Waarden>)}
        >
          Terugzetten
        </button>
      </span>
    ) : undefined;
  const veld = (n: string) => fout?.veld(n);
  const vrij = fout?.fout === "bestaat_al" ? Number(fout.gegevens.vrijVolgnummer) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-4)", minWidth: 0 }}>
      <div className="lhv-rij3">
        <KeuzeVeld<Teamcategorie>
          label="Categorie"
          waarde={v.categorie}
          opties={TEAMCATEGORIE.filter((c) => c !== "veteranen" || vet.length > 0 || v.categorie === "veteranen").map((c) => ({ waarde: c, label: CATEGORIE_LABEL[c] }))}
          bijWijzigen={(categorie) =>
            zet({
              categorie,
              leeftijdsklasse: metLeeftijd(categorie) ? (v.leeftijdsklasse ?? 11) : null,
              veteranencategorieId: categorie === "veteranen" ? (v.veteranencategorieId ?? vet[0]?.id ?? null) : null,
            })
          }
          fout={veld("categorie")}
        />
        {metLeeftijd(v.categorie) ? (
          <KeuzeVeld<number>
            label="Leeftijdsklasse"
            waarde={v.leeftijdsklasse ?? 11}
            opties={Array.from({ length: LEEFTIJDSKLASSE_MAX - LEEFTIJDSKLASSE_MIN + 1 }, (_, i) => ({ waarde: i + LEEFTIJDSKLASSE_MIN, label: `O${i + LEEFTIJDSKLASSE_MIN}` }))}
            bijWijzigen={(leeftijdsklasse) => zet({ leeftijdsklasse })}
            hulp={seizoen && v.leeftijdsklasse ? `Geboren in ${geborenIn(v.leeftijdsklasse, seizoen.naam)}` : undefined}
            fout={veld("leeftijdsklasse")}
          />
        ) : v.categorie === "veteranen" ? (
          <KeuzeVeld<string>
            label="Veteranencategorie"
            waarde={v.veteranencategorieId ?? ""}
            opties={vet.map((c) => ({ waarde: c.id, label: c.naam }))}
            bijWijzigen={(veteranencategorieId) => zet({ veteranencategorieId })}
            hulp="Uit Club › Spelvormen"
            fout={veld("veteranencategorieId")}
          />
        ) : (
          <span />
        )}
        <Veld label="Volgnummer" verplicht hulp={vrij ? undefined : naamHint} fout={veld("volgnummer")}>
          {(id, beschrijving) => (
            <span className="lhv-veld__invoer">
              <input
                id={id}
                type="number"
                inputMode="numeric"
                min={1}
                max={VOLGNUMMER_MAX}
                value={v.volgnummer || ""}
                aria-describedby={beschrijving}
                onChange={(e) => zet({ volgnummer: Number(e.target.value) })}
              />
            </span>
          )}
        </Veld>
      </div>
      {vrij !== null && vrij > 0 && (
        <div>
          <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => zet({ volgnummer: vrij })}>
            Gebruik volgnummer {vrij}
          </button>
        </div>
      )}
      {bestaand && <span className="lhv-veld__hulp" style={{ marginTop: -8 }}>{bestaand}</span>}

      <section className="lhv-sectie" style={{ marginTop: "var(--ruimte-2)" }}>
        <div className="lhv-sectie__kop">
          <h2 className="lhv-sectie__titel" style={{ fontSize: 20 }}>
            Spelvorm
          </h2>
          <span className="lhv-mono lhv-sectie__extra" style={{ fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase" }}>
            Uit Club › Spelvormen
          </span>
        </div>
        <div className="lhv-rij2">
          <KeuzeVeld<number>
            label="Spelvorm"
            waarde={w.spelvorm}
            opties={SPELVORM.map((n) => ({ waarde: n as number, label: spelvormTekst(n) }))}
            bijWijzigen={(spelvorm) => zetW({ spelvorm })}
            hulp={terug(["spelvorm"], club ? spelvormTekst(club.spelvorm) : "")}
            fout={veld("spelvorm")}
          />
          <KeuzeVeld<string>
            label="Speeltijd"
            waarde={`${w.periodes}x${w.minutenPerPeriode}`}
            opties={speeltijdOpties(w, club)
              .filter((o) => {
                const m = Number(o.split("x")[1]);
                return m >= MINUTEN_PER_PERIODE_MIN && m <= MINUTEN_PER_PERIODE_MAX;
              })
              .map((o) => {
                const [p = 2, m = 30] = o.split("x").map(Number);
                return { waarde: o, label: speeltijdTekst({ periodes: p, minutenPerPeriode: m }) };
              })}
            bijWijzigen={(o) => {
              const [periodes = 2, minutenPerPeriode = 30] = o.split("x").map(Number);
              zetW({ periodes, minutenPerPeriode });
            }}
            hulp={terug(["periodes", "minutenPerPeriode"], club ? speeltijdTekst(club) : "")}
            fout={veld("periodes") ?? veld("minutenPerPeriode")}
          />
        </div>
        <div className="lhv-rij2">
          <KeuzeVeld<string>
            label="Wisselregel"
            waarde={w.wisselregel}
            opties={WISSELREGEL.map((r) => ({ waarde: r, label: WISSELREGEL_LABEL[r] }))}
            bijWijzigen={(r) => {
              const wisselregel = r as Waarden["wisselregel"];
              zetW({ wisselregel, maxWissels: wisselregel === "maximaal" ? (w.maxWissels ?? club?.maxWissels ?? 5) : null });
            }}
            hulp={terug(["wisselregel", "maxWissels"], club ? (club.wisselregel === "doorlopend" ? "Doorlopend" : `Max. ${club.maxWissels}`) : "")}
            fout={veld("wisselregel")}
          />
          <KeuzeVeld<string>
            label="Veldafmeting"
            waarde={w.veldafmeting}
            opties={VELDAFMETING.map((a) => ({ waarde: a, label: VELDAFMETING_LABEL[a] }))}
            bijWijzigen={(a) => zetW({ veldafmeting: a as Waarden["veldafmeting"] })}
            hulp={terug(["veldafmeting"], club ? VELDAFMETING_KORT[club.veldafmeting] : "")}
            fout={veld("veldafmeting")}
          />
        </div>
        <div className="lhv-rij2">
          {w.wisselregel === "maximaal" && (
            <Veld label="Maximaal aantal wissels" fout={veld("maxWissels")}>
              {(id, beschrijving) => (
                <span className="lhv-veld__invoer">
                  <input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={20}
                    value={w.maxWissels ?? ""}
                    aria-describedby={beschrijving}
                    onChange={(e) => zetW({ maxWissels: e.target.value === "" ? null : Number(e.target.value) })}
                  />
                </span>
              )}
            </Veld>
          )}
          <TekstVeld label="Niveau" waarde={v.niveau} bijWijzigen={(niveau) => zet({ niveau })} placeholder="Optioneel, bijv. 3e klasse" maxLength={30} fout={veld("niveau")} />
          <div style={{ display: "flex", alignItems: "center", gap: "var(--ruimte-3)", alignSelf: "end", minHeight: 48 }}>
            <Schakelaar label="Time-out" aan={w.timeOut} bijWijzigen={(timeOut) => zetW({ timeOut })} />
            <span>Time-out</span>
            {terug(["timeOut"], club?.timeOut ? "met time-out" : "zonder time-out") && (
              <span className="lhv-veld__hulp">{terug(["timeOut"], club?.timeOut ? "met time-out" : "zonder time-out")}</span>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

/** De gekleurde voorbeeldkaart rechts: naam en de belangrijkste gegevens. */
function Voorbeeld({ naam, regels }: { naam: string; regels: [string, ReactNode][] }) {
  return (
    <aside className="lhv-voorbeeld" aria-label="Voorbeeld">
      <div className="lhv-mono" style={{ fontSize: 12, letterSpacing: ".08em", textTransform: "uppercase" }}>
        Voorbeeld
      </div>
      <div className="lhv-voorbeeld__naam">{naam}</div>
      <dl className="lhv-voorbeeld__regels">
        {regels.map(([k, w]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{w}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}

function spelvormRegels(w: Waarden, club: Waarden | null, niveau: string): [string, ReactNode][] {
  const af = (k: (keyof Waarden)[]) => (club && k.some((x) => w[x] !== club[x]) ? " · afwijkend" : "");
  const r: [string, ReactNode][] = [
    ["Spelvorm", spelvormTekst(w.spelvorm) + af(["spelvorm"])],
    ["Speeltijd", speeltijdTekst(w) + af(["periodes", "minutenPerPeriode"])],
    ["Veld", VELDAFMETING_KORT[w.veldafmeting] + af(["veldafmeting"])],
  ];
  if (niveau.trim()) r.push(["Niveau", niveau.trim()]);
  return r;
}

// --- Team toevoegen (wizard) -----------------------------------------------------------------------

export function TeamNieuw() {
  const { pad, metSeizoen, clubId, seizoenId } = useClubpad();
  const { mag } = useBeheer();
  const link = useBeheerLink();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const meld = useMeldFout();
  const vet = useVeteranencategorieen();
  const teams = useTeams("actief");
  const [stap, setStap] = useState(1);
  const [bereikt, setBereikt] = useState(1);
  const [v, setV] = useState<Teamvelden>({ categorie: "JO", leeftijdsklasse: 11, veteranencategorieId: null, volgnummer: 0, waarden: STANDAARD, niveau: "" });
  const [staf, setStaf] = useState<Stafkeuze[]>([]);
  const [spelers, setSpelers] = useState<Keuze[]>([]);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const boven = useRef<HTMLDivElement>(null);

  // Het voorstel (eerste vrije volgnummer en clubwaarden) bij elke andere categorie.
  const sleutel = `${v.categorie}|${v.leeftijdsklasse ?? ""}|${v.veteranencategorieId ?? ""}`;
  const voorstel = useQuery({
    queryKey: ["teamvoorstel", clubId, seizoenId, sleutel],
    queryFn: () => {
      const q = new URLSearchParams({ categorie: v.categorie });
      if (v.leeftijdsklasse && metLeeftijd(v.categorie)) q.set("leeftijdsklasse", String(v.leeftijdsklasse));
      if (v.veteranencategorieId && v.categorie === "veteranen") q.set("veteranencategorieId", v.veteranencategorieId);
      return api<Voorstel>(metSeizoen(`/teams/voorstel?${q}`));
    },
    enabled: v.categorie !== "veteranen" || v.veteranencategorieId !== null,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const toegepast = useRef<string | null>(null);
  useEffect(() => {
    if (!voorstel.data || toegepast.current === sleutel) return;
    toegepast.current = sleutel;
    const d = voorstel.data;
    setV((x) => ({ ...x, volgnummer: d.volgnummer, waarden: d.spelvorm ?? STANDAARD }));
  }, [voorstel.data, sleutel]);
  const club = voorstel.data?.spelvorm ?? null;

  const naam = v.volgnummer ? naamVan(v, vet) : "…";
  const zelfde = (teams.data?.items ?? []).filter(
    (t) => t.categorie === v.categorie && (t.leeftijdsklasse ?? null) === (metLeeftijd(v.categorie) ? v.leeftijdsklasse : null) && t.veteranencategorieId === (v.categorie === "veteranen" ? v.veteranencategorieId : null),
  );
  const naamHint =
    zelfde.length === 0
      ? undefined
      : zelfde.length === 1
        ? `${zelfde[0]!.naam} bestaat al`
        : `${zelfde.slice(0, -1).map((t) => t.naam).join(", ")} en ${zelfde.at(-1)!.naam} bestaan al`;
  const dubbel = zelfde.some((t) => t.volgnummer === v.volgnummer);
  const stap1Klaar = v.volgnummer >= 1 && v.volgnummer <= VOLGNUMMER_MAX && !dubbel && (v.categorie !== "veteranen" || v.veteranencategorieId !== null);
  const kandidaten = useKandidaten({ categorie: v.categorie, leeftijdsklasse: metLeeftijd(v.categorie) ? v.leeftijdsklasse : null });
  const verhuis = verhuizers(spelers, kandidaten.data?.items ?? []);
  const nieuweUitnodigingen = staf.filter((s) => !s.staflidId);
  const stafOnvolledig = nieuweUitnodigingen.some((s) => !s.voornaam.trim() || !s.achternaam.trim() || !isEmail(s.email));
  const gewijzigd = stap > 1 || staf.length > 0 || spelers.length > 0 || v.niveau !== "";

  const naar = (n: number) => {
    if (n > 1 && !stap1Klaar) return;
    setStap(n);
    setBereikt((b) => Math.max(b, n));
    boven.current?.scrollIntoView({ block: "start" });
  };

  const aanmaken = useMutation({
    mutationFn: async () => {
      const team = await api<TeamDetail>(pad("/teams"), {
        body: {
          ...(seizoenId ? { seizoen: seizoenId } : {}),
          categorie: v.categorie,
          leeftijdsklasse: metLeeftijd(v.categorie) ? v.leeftijdsklasse : null,
          veteranencategorieId: v.categorie === "veteranen" ? v.veteranencategorieId : null,
          volgnummer: v.volgnummer,
          ...afwijkingen(v.waarden, club),
          niveau: v.niveau.trim() || null,
          staf: staf.filter((s) => s.staflidId).map((s) => ({ staflidId: s.staflidId!, rol: s.rol })),
          spelers,
        },
      });
      let uitnodigenMislukt: unknown = null;
      if (nieuweUitnodigingen.length) {
        try {
          await api<TeamStafAntwoord>(pad(`/teams/${team.id}/staf`), {
            methode: "PUT",
            body: { rijen: nieuweUitnodigingen.map((s) => ({ email: s.email.trim(), voornaam: s.voornaam.trim(), achternaam: s.achternaam.trim(), rol: s.rol })) },
          });
        } catch (e) {
          uitnodigenMislukt = e;
        }
      }
      return { team, uitnodigenMislukt };
    },
    onSuccess: ({ team, uitnodigenMislukt }) => {
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "teamvoorstel" });
      qc.removeQueries({ queryKey: ["teamvoorstel", clubId] });
      if (uitnodigenMislukt) {
        toast(
          `${team.naam} aangemaakt, maar de uitnodigingen zijn niet verstuurd${uitnodigenMislukt instanceof ApiFout ? `: ${uitnodigenMislukt.message}` : ""}. Nodig ze opnieuw uit bij Staf.`,
          "fout",
        );
      } else {
        toast(`${team.naam} aangemaakt`);
      }
      navigate(link(`/beheer/teams/${team.id}/selectie`));
    },
    onError: (e) => {
      const f = meld(e);
      setFout(f);
      if (f?.velden.some((x) => !x.veld.startsWith("spelers") && !x.veld.startsWith("staf"))) setStap(1);
    },
  });

  if (mag("team.beheren") !== "ja") return <NietGevonden />;

  const stafRegels: [string, ReactNode][] = staf.map((s) => [TEAMROL_LABEL[s.rol], `${volledigeNaam(s)}${s.staflidId ? "" : " · uitnodiging"}`]);
  const voorbeeldRegels: [string, ReactNode][] =
    stap === 1
      ? spelvormRegels(v.waarden, club, v.niveau)
      : [...(stafRegels.length ? stafRegels : [["Staf", "nog geen"] as [string, ReactNode]]), ["Spelers", spelers.length ? `${spelers.length}` : "nog geen"]];

  return (
    <div className="lhv-teamformulier" ref={boven}>
      <Onopgeslagen gewijzigd={gewijzigd && !aanmaken.isPending && !aanmaken.isSuccess} />
      <Formulierkop kicker="03 · Teams · Nieuw team" titel="Team toevoegen" terug="/beheer/teams" />
      <nav aria-label="Stappen">
        <ol className="lhv-stappen lhv-stappen--wizard">
          {STAPPEN.map((s, i) => {
            const n = i + 1;
            const klaar = n < stap || (n < bereikt && n !== stap);
            return (
              <li key={s.naam} style={{ display: "contents" }}>
                {i > 0 && <span className="lhv-stap__lijn" aria-hidden="true" />}
                <button
                  type="button"
                  className={`lhv-stap${klaar ? " lhv-stap--klaar" : ""}`}
                  aria-current={n === stap ? "step" : undefined}
                  disabled={n === stap || n > bereikt || (n > 1 && !stap1Klaar)}
                  onClick={() => naar(n)}
                >
                  <span className="lhv-stap__nr">{klaar ? <IconCheck size={16} stroke={2} aria-hidden /> : String(n).padStart(2, "0")}</span>
                  <span className="lhv-stap__tekst">
                    {s.naam}
                    {s.soort && <span className={`lhv-stap__soort${s.soort === "Verplicht" ? " lhv-stap__soort--verplicht" : ""}`}>{s.soort}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>
      {fout && !fout.velden.length && fout.fout !== "gewijzigd_door_ander" && <MeldingFout titel={fout.message} />}
      <div className="lhv-wizard">
        <div style={{ minWidth: 0 }}>
          {stap === 1 && (
            <Teamvelden
              v={v}
              zet={(w) => {
                setV((x) => ({ ...x, ...w }));
                setFout(null);
              }}
              club={club}
              fout={fout}
              naamHint={dubbel ? undefined : naamHint}
              bestaand={dubbel ? `${naam} bestaat al. Kies een ander volgnummer.` : undefined}
            />
          )}
          {stap === 2 && <StafKiezen naam={naam} rijen={staf} bijWijzigen={setStaf} fout={fout} />}
          {stap === 3 && (
            <Kandidatenlijst
              kandidaten={kandidaten.data?.items}
              team={{ naam, categorie: v.categorie, leeftijdsklasse: metLeeftijd(v.categorie) ? v.leeftijdsklasse : null }}
              keuzes={spelers}
              bijWijzigen={setSpelers}
            />
          )}
          {stap === 4 && <Controle v={v} naam={naam} club={club} staf={staf} spelers={spelers} verhuis={verhuis.map((k) => `${volledigeNaam(k)} van ${k.huidigTeam?.naam ?? "ander team"}`)} naarStap={naar} />}
        </div>
        <Voorbeeld naam={naam} regels={voorbeeldRegels} />
      </div>
      <div className="lhv-balk lhv-wizardbalk">
        {stap > 1 && (
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => naar(stap - 1)}>
            Vorige
          </button>
        )}
        <span style={{ flex: 1 }} />
        {stap === 1 && (
          <>
            <span className="lhv-mono lhv-balk__tekst">Na deze stap kun je het team al aanmaken</span>
            <button type="button" className="lhv-knop lhv-knop--secundair" disabled={!stap1Klaar || aanmaken.isPending} onClick={() => aanmaken.mutate()}>
              Nu aanmaken
            </button>
          </>
        )}
        {(stap === 2 || stap === 3) && (
          <button type="button" className="lhv-knop lhv-knop--tekst" onClick={() => (stap === 2 ? setStaf([]) : setSpelers([]), naar(stap + 1))}>
            Overslaan
          </button>
        )}
        {stap === 3 && spelers.length > 0 && (
          <span className="lhv-mono lhv-balk__tekst">
            {spelers.length} {spelers.length === 1 ? "speler" : "spelers"} gekozen
          </span>
        )}
        {stap < 4 ? (
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={!stap1Klaar || (stap === 2 && stafOnvolledig)} onClick={() => naar(stap + 1)}>
            Volgende: {STAPPEN[stap]!.naam.toLowerCase()}
          </button>
        ) : (
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={aanmaken.isPending || stafOnvolledig} onClick={() => aanmaken.mutate()}>
            Team aanmaken
          </button>
        )}
      </div>
    </div>
  );
}

export function Formulierkop({ kicker, titel, terug }: { kicker: string; titel: string; terug: string }) {
  const link = useBeheerLink();
  return (
    <div className="lhv-wizardkop" style={{ padding: 0 }}>
      <div>
        <div className="lhv-mono lhv-paginakop__kicker">{kicker}</div>
        <h1 className="lhv-paginakop__titel">{titel}</h1>
      </div>
      <span style={{ flex: 1 }} />
      <Link className="lhv-knop lhv-knop--tekst" style={{ textDecoration: "none" }} to={link(terug)}>
        <IconX {...ICOON} />
        Annuleren
      </Link>
    </div>
  );
}

// --- Stap 02 Staf ----------------------------------------------------------------------------------

function StafKiezen({ naam, rijen, bijWijzigen, fout }: { naam: string; rijen: Stafkeuze[]; bijWijzigen: (r: Stafkeuze[]) => void; fout: ApiFout | null }) {
  const { metSeizoen, clubId, seizoenId } = useClubpad();
  const { mag } = useBeheer();
  const staf = useQuery({
    queryKey: ["staf", clubId, seizoenId],
    queryFn: () => api<StafAntwoord>(metSeizoen("/staf")),
    enabled: mag("staf.inzien") !== "nee",
  });
  const [zoek, setZoek] = useState("");
  const z = zoek.trim().toLowerCase();
  const gekozen = new Set(rijen.map((r) => r.staflidId ?? r.email.toLowerCase()));
  const treffers = useMemo(
    () =>
      z.length < 2
        ? []
        : (staf.data?.items ?? [])
            .filter((s) => !gekozen.has(s.id) && `${s.voornaam} ${s.achternaam} ${s.email}`.toLowerCase().includes(z))
            .slice(0, 6),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [z, staf.data, rijen],
  );
  const nieuwAdres = isEmail(zoek) && !(staf.data?.items ?? []).some((s) => s.email.toLowerCase() === z) && !gekozen.has(z);
  const zet = (i: number, w: Partial<Stafkeuze>) => bijWijzigen(rijen.map((r, j) => (j === i ? { ...r, ...w } : r)));
  const voegToe = (r: Omit<Stafkeuze, "sleutel" | "rol">) => {
    bijWijzigen([...rijen, { ...r, sleutel: crypto.randomUUID(), rol: volgendeRol(rijen) }]);
    setZoek("");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-4)" }}>
      <p style={{ margin: 0 }}>Wie begeleidt {naam}? Zoek een bestaand staflid of vul een e-mailadres in voor een uitnodiging.</p>
      <div>
        <div className="lhv-staflijn lhv-staflijn--kop lhv-mono" aria-hidden="true">
          <span>Persoon</span>
          <span>Status</span>
          <span>Rol</span>
          <span />
        </div>
        {rijen.map((r, i) => (
          <div key={r.sleutel} className="lhv-staflijn">
            <div style={{ minWidth: 0 }}>
              {r.staflidId ? (
                <>
                  <div style={{ fontWeight: 500 }}>{volledigeNaam(r)}</div>
                  <div className="lhv-persoon__meta">{r.meta}</div>
                </>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ display: "flex", gap: 6 }}>
                    <input
                      className={`lhv-cel${fout?.veld(`rijen.${i}.voornaam`) ? " lhv-cel--fout" : ""}`}
                      aria-label={`Voornaam bij ${r.email}`}
                      placeholder="Voornaam"
                      maxLength={40}
                      value={r.voornaam}
                      onChange={(e) => zet(i, { voornaam: e.target.value })}
                    />
                    <input className="lhv-cel" aria-label={`Achternaam bij ${r.email}`} placeholder="Achternaam" maxLength={60} value={r.achternaam} onChange={(e) => zet(i, { achternaam: e.target.value })} />
                  </div>
                  <div className="lhv-persoon__meta">{r.email}</div>
                </div>
              )}
            </div>
            <span>
              <span className={`lhv-status${r.staflidId ? " lhv-status--succes" : " lhv-status--aandacht"}`}>{r.staflidId ? "Staflid" : "Nieuwe uitnodiging"}</span>
            </span>
            <select className="lhv-cel" aria-label={`Rol van ${r.staflidId ? volledigeNaam(r) : r.email}`} value={r.rol} onChange={(e) => zet(i, { rol: e.target.value as Teamrol })}>
              {TEAMROL.map((rol) => (
                <option key={rol} value={rol}>
                  {TEAMROL_LABEL[rol]}
                </option>
              ))}
            </select>
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon" aria-label={`${r.staflidId ? volledigeNaam(r) : r.email} weghalen`} onClick={() => bijWijzigen(rijen.filter((_, j) => j !== i))}>
              <IconX {...ICOON} />
            </button>
          </div>
        ))}
        <div className="lhv-staflijn" style={{ gridTemplateColumns: "minmax(0, 1fr)" }}>
          <div className="lhv-stafzoek">
            <label className="lhv-zoekveld" style={{ maxWidth: 360 }}>
              <IconSearch {...ICOON} />
              <span className="lhv-visueel-verborgen">Staflid zoeken of e-mailadres invullen</span>
              <input type="search" placeholder="Naam of e-mailadres" value={zoek} onChange={(e) => setZoek(e.target.value)} autoComplete="off" />
            </label>
            {(treffers.length > 0 || nieuwAdres) && (
              <ul className="lhv-stafzoek__lijst" role="listbox" aria-label="Gevonden">
                {treffers.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected="false"
                      className="lhv-stafzoek__optie"
                      onClick={() =>
                        voegToe({
                          staflidId: s.id,
                          email: s.email,
                          voornaam: s.voornaam,
                          achternaam: s.achternaam,
                          meta: ["Bestaand staflid", ...s.rollen.map((r) => `${TEAMROL_LABEL[r.rol].toLowerCase()} ${r.teamnaam}`)].join(" · "),
                        })
                      }
                    >
                      <strong>
                        {s.voornaam} {s.achternaam}
                      </strong>
                      <span className="lhv-persoon__meta">{s.email}</span>
                    </button>
                  </li>
                ))}
                {nieuwAdres && (
                  <li>
                    <button type="button" role="option" aria-selected="false" className="lhv-stafzoek__optie" onClick={() => voegToe({ staflidId: null, email: zoek.trim(), voornaam: "", achternaam: "", meta: "" })}>
                      <IconMail {...ICOON} />
                      <span>
                        Uitnodigen: <strong>{zoek.trim()}</strong>
                      </span>
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>
        </div>
      </div>
      {rijen.some((r) => !r.staflidId) && (
        <p className="lhv-hint" style={{ margin: 0 }}>
          <IconInfoCircle {...ICOON} />
          Nieuwe stafleden krijgen na het aanmaken een uitnodiging per e-mail, of bij een seizoen in voorbereiding bij het activeren.
        </p>
      )}
    </div>
  );
}

// --- Stap 04 Controle ------------------------------------------------------------------------------

function Controle({
  v,
  naam,
  club,
  staf,
  spelers,
  verhuis,
  naarStap,
}: {
  v: Teamvelden;
  naam: string;
  club: Waarden | null;
  staf: Stafkeuze[];
  spelers: Keuze[];
  verhuis: string[];
  naarStap: (n: number) => void;
}) {
  const afwijkend = Object.keys(afwijkingen(v.waarden, club)).length > 0;
  const blok = (titel: string, n: number, inhoud: ReactNode) => (
    <section className="lhv-samenvatting__blok">
      <div className="lhv-groeplabel" style={{ paddingTop: 0 }}>
        <span>{titel}</span>
        {n > 0 && (
          <button type="button" className="lhv-knop--kaal lhv-link" onClick={() => naarStap(n)}>
            Wijzigen
          </button>
        )}
      </div>
      {inhoud}
    </section>
  );
  const vast = spelers.filter((s) => s.type === "vast").length;
  return (
    <div className="lhv-samenvatting">
      {blok(
        "Team",
        1,
        <p style={{ margin: 0 }}>
          <strong>{naam}</strong> · {spelvormTekst(v.waarden.spelvorm)} · {speeltijdTekst(v.waarden)} · {VELDAFMETING_KORT[v.waarden.veldafmeting]}
          {v.niveau.trim() && ` · ${v.niveau.trim()}`}
          {afwijkend && <span className="lhv-label-afwijkend">Afwijkend</span>}
        </p>,
      )}
      {blok(
        "Staf",
        2,
        staf.length ? (
          <ul className="lhv-opsomming">
            {staf.map((s) => (
              <li key={s.sleutel}>
                {volledigeNaam(s)} · {TEAMROL_LABEL[s.rol].toLowerCase()}
                {!s.staflidId && " · krijgt een uitnodiging"}
              </li>
            ))}
          </ul>
        ) : (
          <p style={{ margin: 0 }} className="lhv-persoon__meta">
            Nog geen staf. Het team krijgt het signaal Geen coach.
          </p>
        ),
      )}
      {blok(
        "Spelers",
        3,
        <p style={{ margin: 0 }}>
          {spelers.length ? `${vast} vast · ${spelers.length - vast} ${spelers.length - vast === 1 ? "invaller" : "invallers"}` : "Nog geen spelers. Je voegt ze later toe in het teamdetail."}
        </p>,
      )}
      {blok(
        "Verhuizen",
        0,
        verhuis.length ? (
          <ul className="lhv-opsomming">
            {verhuis.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        ) : (
          <p style={{ margin: 0 }} className="lhv-persoon__meta">
            Er verhuist niemand uit een ander team.
          </p>
        ),
      )}
    </div>
  );
}

// --- Team bewerken ---------------------------------------------------------------------------------

export function TeamBewerken() {
  const { teamId = "" } = useParams();
  const q = useTeam(teamId);
  if (q.isError) return (q.error as ApiFout).status === 404 ? <NietGevonden /> : <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;
  if (q.data.status === "gearchiveerd") return <NietGevonden />;
  return <Bewerken key={q.data.versie} team={q.data} />;
}

const veldenVan = (t: TeamDetail): Teamvelden => ({
  categorie: t.categorie,
  leeftijdsklasse: t.leeftijdsklasse,
  veteranencategorieId: t.veteranencategorieId,
  volgnummer: t.volgnummer,
  waarden: {
    spelvorm: t.spelvorm,
    periodes: t.periodes,
    minutenPerPeriode: t.minutenPerPeriode,
    timeOut: t.timeOut,
    wisselregel: t.wisselregel,
    maxWissels: t.maxWissels,
    veldafmeting: t.veldafmeting,
  },
  niveau: t.niveau ?? "",
});


function Bewerken({ team }: { team: TeamDetail }) {
  const { pad, clubId } = useClubpad();
  const { mag, alleenLezen } = useBeheer();
  const link = useBeheerLink();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const toast = useToast();
  const meld = useMeldFout(["team", clubId, team.id]);
  const vet = useVeteranencategorieen();
  const bron = useMemo(() => veldenVan(team), [team]);
  const [v, setV] = useState<Teamvelden>(bron);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const wijzigingen = teamWijzigingen(bron, v);
  const aantal = aantalWijzigingen(wijzigingen);
  const naam = v.volgnummer ? naamVan(v, vet) : team.naam;
  const opslaan = useMutation({
    mutationFn: () => api<TeamDetail>(pad(`/teams/${team.id}`), { methode: "PATCH", body: { versie: team.versie, ...wijzigingen } }),
    onSuccess: (t) => {
      qc.setQueryData(["team", clubId, t.id], t);
      void qc.invalidateQueries({ predicate: (q) => !(q.queryKey[0] === "team" && q.queryKey[2] === t.id) });
      toast(`${t.naam} opgeslagen`);
      navigate(link(`/beheer/teams/${t.id}/selectie`));
    },
    onError: (e) => setFout(meld(e)),
  });
  if (mag("team.beheren") !== "ja" || alleenLezen) return <NietGevonden />;
  const naamGewijzigd = "volgnummer" in wijzigingen || "categorie" in wijzigingen;

  return (
    <form
      className="lhv-teamformulier"
      onSubmit={(e) => {
        e.preventDefault();
        if (aantal > 0) opslaan.mutate();
      }}
    >
      <Onopgeslagen gewijzigd={aantal > 0 && !opslaan.isPending && !opslaan.isSuccess} />
      <Formulierkop kicker={`03 · Teams · ${team.naam}`} titel="Team bewerken" terug={`/beheer/teams/${team.id}/selectie`} />
      {fout && !fout.velden.length && fout.fout !== "gewijzigd_door_ander" && <MeldingFout titel={fout.message} />}
      <div className="lhv-wizard">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-4)", minWidth: 0 }}>
          <Teamvelden
            v={v}
            zet={(w) => {
              setV((x) => ({ ...x, ...w }));
              setFout(null);
            }}
            club={team.clubwaarden}
            fout={fout}
            bewerken
            naamHint={naamGewijzigd ? `De naam wordt ${naam}` : "De naam verandert mee"}
          />
          <p className="lhv-hint" style={{ margin: 0 }}>
            <IconInfoCircle {...ICOON} />
            <span>
              Staf en spelers wijzig je in het teamdetail, op de tabbladen <Link to={link(`/beheer/teams/${team.id}/staf`)}>Staf</Link> en{" "}
              <Link to={link(`/beheer/teams/${team.id}/selectie`)}>Selectie</Link>.
            </span>
          </p>
        </div>
        <Voorbeeld naam={naam} regels={spelvormRegels(v.waarden, team.clubwaarden, v.niveau)} />
      </div>
      <div className="lhv-balk lhv-wizardbalk">
        <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => navigate(link(`/beheer/teams/${team.id}/selectie`))}>
          Annuleren
        </button>
        <span style={{ flex: 1 }} />
        {aantal > 0 && (
          <span className="lhv-mono lhv-balk__tekst">
            {aantal} {aantal === 1 ? "wijziging" : "wijzigingen"}
          </span>
        )}
        <button type="submit" className="lhv-knop lhv-knop--primair" disabled={aantal === 0 || opslaan.isPending}>
          Opslaan
        </button>
      </div>
    </form>
  );
}
