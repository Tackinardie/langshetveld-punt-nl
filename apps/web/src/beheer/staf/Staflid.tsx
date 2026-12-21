/**
 * S19 Staflid detail: kop met foto of initialen, naam, e-mailadres, telefoon en laatst ingelogd; blokken
 * Rollen (gekozen seizoen), Clubrol, Eerdere seizoenen en Kwalificaties. In landschap rechts naast een
 * smalle lijst, in portret als volledig scherm. De technisch coördinator ziet alles alleen-lezen.
 */
import { DIPLOMA, DIPLOMA_LABEL, DIPLOMA_TOELICHTING_MAX, TEAMROL_LABEL, type Diploma, type Teamrol, type Uitsnede } from "@langshetveld/shared";
import { useMutation } from "@tanstack/react-query";
import { IconCamera, IconCheck, IconChevronLeft, IconDots, IconMailForward, IconPlus, IconSearch, IconTrash, IconUpload, IconUserOff } from "@tabler/icons-react";
import { useMemo, useState, type FormEvent } from "react";
import { uitsnedeQuery, useFotokeuze } from "../../componenten/bijsnijden";
import { Link, useNavigate, useParams } from "react-router";
import { api, ApiFout } from "../../api/client";
import { LaadFout } from "../../componenten/blok";
import { ICOON, KeuzeVeld } from "../../componenten/formulier";
import { Keuzemenu } from "../../componenten/keuzemenu";
import { Paneel } from "../../componenten/paneel";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";
import { datumTekst } from "../club/teksten";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { PORTRET } from "../spelers/Speler";
import { useTeams } from "../teams/gegevens";
import { useMediaQuery } from "../useSchermbreedte";
import { bereikFout, Clubrolkiezer, naarClubrolInvoer, useBereikUitleg, type Clubrolkeuze } from "./Bereik";
import { useStaf, useStafBijgewerkt, useStaflid } from "./gegevens";
import { clubrolTekst, geledenTekst, ROL_OPTIES, sorteerStaf, stafinitialen, stafMeta, stafnaam, staftreffer, type StaflidDetail } from "./regels";
import { Accountlabel, OpnieuwVersturen, Stafkop, Staftabs, UitnodigingIntrekken, useStafrechten } from "./Staf";

/** Route /beheer/staf/:staflidId: lijst en detail naast elkaar, of het detail alleen. */
export function StaflidPagina() {
  const { staflidId = "" } = useParams();
  const portret = useMediaQuery(PORTRET);
  const q = useStaflid(staflidId);
  if (q.error instanceof ApiFout && (q.error.status === 404 || q.error.status === 400)) return <NietGevonden />;
  const detail = q.isError ? (
    <LaadFout opnieuw={() => void q.refetch()} />
  ) : !q.data ? (
    <SkeletBlok regels={10} />
  ) : (
    <Staflidetail key={q.data.id} s={q.data} portret={portret} />
  );
  if (portret) return detail;
  return (
    <>
      <Stafkop compact />
      <Staftabs detail />
      <div className="lhv-split">
        <Smallelijst gekozen={staflidId} />
        <div className="lhv-detail">{detail}</div>
      </div>
    </>
  );
}

function Smallelijst({ gekozen }: { gekozen: string }) {
  const q = useStaf();
  const link = useBeheerLink();
  const [zoek, setZoek] = useState("");
  const items = useMemo(() => sorteerStaf((q.data?.items ?? []).filter((s) => staftreffer(s, zoek)), { kolom: "naam", oplopend: true }), [q.data, zoek]);
  return (
    <div className="lhv-split__lijst">
      <div className="lhv-split__zoek">
        <label className="lhv-zoekveld" style={{ maxWidth: "none" }}>
          <IconSearch {...ICOON} />
          <input type="search" placeholder="Zoek op naam of e-mailadres" aria-label="Zoek in de lijst" value={zoek} onChange={(e) => setZoek(e.target.value)} />
        </label>
      </div>
      <nav className="lhv-split__items" aria-label="Staf">
        {!q.data ? (
          <div style={{ padding: "var(--ruimte-4)" }}>
            <SkeletBlok regels={6} />
          </div>
        ) : items.length === 0 ? (
          <p className="lhv-leeg__tekst" style={{ padding: "var(--ruimte-4) var(--ruimte-6)" }}>
            Geen staf gevonden.
          </p>
        ) : (
          items.map((s) => (
            <Link key={s.id} to={link(`/beheer/staf/${s.id}`)} className="lhv-lijstitem" aria-current={s.id === gekozen ? "true" : undefined}>
              <span className="lhv-avatar" aria-hidden="true">
                {s.profielfoto ? <img src={s.profielfoto} alt="" /> : stafinitialen(s)}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="lhv-lijstitem__naam" style={{ display: "block" }}>
                  {stafnaam(s)}
                </span>
                <span className="lhv-lijstitem__meta" style={{ display: "block" }}>
                  {stafMeta(s, q.data.seizoen.naam)}
                </span>
              </span>
              {(s.geenRolInSeizoen || s.uitnodiging?.status === "verlopen") && <span className="lhv-rijstip" aria-label={s.geenRolInSeizoen ? "Geen rol in dit seizoen" : "Uitnodiging verlopen"} />}
            </Link>
          ))
        )}
      </nav>
    </div>
  );
}

type Actie = "rol" | "clubrol" | "foto" | "toegang" | "uitnodiging" | { intrekken: StaflidDetail["rollen"][number] } | null;

function Staflidetail({ s, portret }: { s: StaflidDetail; portret: boolean }) {
  const recht = useStafrechten();
  const { seizoen, context } = useBeheer();
  const link = useBeheerLink();
  const navigate = useNavigate();
  const [actie, setActie] = useState<Actie>(null);
  const uitleg = useBereikUitleg({ ...s.clubrol, lichtingen: s.clubrol.lichtingen });
  const kop = clubrolTekst(s.clubrol) ?? (s.rollen[0] ? `${TEAMROL_LABEL[s.rollen[0].rol]} · ${s.rollen[0].teamnaam}` : "Staflid");
  const jij = s.id === context.staflidId;
  const open = s.accountStatus === "niet_geactiveerd" && s.uitnodiging;
  const seizoensnaam = seizoen?.naam ?? "";

  return (
    <article className={`lhv-spelerdetail${portret ? " lhv-spelerdetail--vol" : ""}`}>
      {portret && (
        <Link to={link("/beheer/staf")} className="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-terug">
          <IconChevronLeft {...ICOON} />
          Staf
        </Link>
      )}
      <header className="lhv-detailkop">
        <span className="lhv-detailkop__foto" aria-hidden="true">
          {s.profielfoto ? <img src={s.profielfoto} alt="" /> : stafinitialen(s)}
        </span>
        <div style={{ minWidth: 0, position: "relative", zIndex: 1 }}>
          <div className="lhv-mono">{kop}</div>
          <h2 className="lhv-detailkop__naam">{stafnaam(s)}</h2>
          <div className="lhv-detailkop__meta lhv-mono">
            <span>{s.email}</span>
            {s.telefoon && <span>{s.telefoon}</span>}
            <span>{s.laatstIngelogdOp ? `Laatst ingelogd ${geledenTekst(s.laatstIngelogdOp).toLowerCase()}` : "Nog nooit ingelogd"}</span>
          </div>
        </div>
      </header>

      <div className="lhv-detailacties">
        <Accountlabel status={s.accountStatus} />
        {s.uitnodiging && (
          <span className="lhv-persoon__meta">
            {s.uitnodiging.status === "verlopen"
              ? `Uitnodiging verlopen${s.uitnodiging.verlooptOp ? ` op ${datumTekst(s.uitnodiging.verlooptOp.slice(0, 10))}` : ""}`
              : s.uitnodiging.status === "gepland"
                ? `Uitnodiging gaat bij activeren van ${s.uitnodiging.seizoen?.naam ?? "het seizoen"}`
                : `Uitnodiging geldig tot ${s.uitnodiging.verlooptOp ? datumTekst(s.uitnodiging.verlooptOp.slice(0, 10)) : "—"}`}
          </span>
        )}
        <span style={{ flex: 1 }} />
        {recht.beheren && (
          <>
            {open && s.uitnodiging!.status !== "gepland" && <OpnieuwVersturen uitnodiging={{ id: s.uitnodiging!.id, email: s.email }} />}
            <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" onClick={() => setActie("foto")}>
              <IconCamera {...ICOON} />
              Foto wijzigen
            </button>
            <button type="button" className="lhv-knop lhv-knop--primair lhv-knop--klein" onClick={() => setActie("rol")}>
              <IconPlus {...ICOON} />
              Rol toevoegen
            </button>
            <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--secundair lhv-knop--klein lhv-knop--icoon" knopLabel="Meer acties" knop={<IconDots {...ICOON} />}>
              {(sluit) => (
                <>
                  {open && (
                    <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), setActie("uitnodiging"))}>
                      <IconMailForward {...ICOON} />
                      Uitnodiging intrekken
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="lhv-menu__item lhv-menu__item--gevaar"
                    disabled={jij}
                    title={jij ? "Je kunt je eigen toegang niet intrekken" : undefined}
                    onClick={() => (sluit(), setActie("toegang"))}
                  >
                    <IconUserOff {...ICOON} />
                    Toegang tot de club intrekken
                  </button>
                </>
              )}
            </Keuzemenu>
          </>
        )}
      </div>

      <div className="lhv-detailblokken">
        <section>
          <h3 className="lhv-detailblok__titel">Rollen {seizoensnaam}</h3>
          {s.rollen.length === 0 && <p className="lhv-persoon__meta">Geen rol in een team in {seizoensnaam}.</p>}
          {s.rollen.map((r) => (
            <div key={r.stafrolId} className="lhv-gegeven">
              <span>
                {TEAMROL_LABEL[r.rol]}{" "}
                <Link to={link(`/beheer/teams/${r.teamId}/staf`)} style={{ fontWeight: 600 }}>
                  {r.teamnaam}
                </Link>
              </span>
              {recht.beheren && (
                <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => setActie({ intrekken: r })}>
                  Intrekken
                </button>
              )}
            </div>
          ))}
          {recht.beheren && (
            <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" style={{ alignSelf: "flex-start" }} onClick={() => setActie("rol")}>
              <IconPlus {...ICOON} />
              Rol toevoegen
            </button>
          )}
        </section>
        <section>
          <h3 className="lhv-detailblok__titel">Clubrol</h3>
          <div className="lhv-gegeven">
            <span>{clubrolTekst(s.clubrol) ?? "Geen clubrol"}</span>
            {recht.beheren && (
              <button
                type="button"
                className="lhv-knop lhv-knop--tekst lhv-knop--klein"
                disabled={jij}
                title={jij ? "Je eigen clubrol wijzigt een andere clubbeheerder" : undefined}
                onClick={() => setActie("clubrol")}
              >
                Wijzigen
              </button>
            )}
          </div>
          {uitleg && <p className="lhv-persoon__meta">{uitleg}</p>}
          {jij && recht.beheren && <p className="lhv-persoon__meta">Je eigen clubrol kan alleen een andere clubbeheerder wijzigen.</p>}
        </section>
        <section>
          <h3 className="lhv-detailblok__titel">Eerdere seizoenen</h3>
          {s.eerdereRollen.length === 0 && <p className="lhv-persoon__meta">Geen eerdere rollen.</p>}
          {s.eerdereRollen.map((r) => (
            <div key={r.stafrolId} className="lhv-gegeven">
              <span className="lhv-gegeven__label lhv-mono">{r.seizoen.naam}</span>
              <span className="lhv-gegeven__waarde">
                {TEAMROL_LABEL[r.rol]} {r.teamnaam}
                {r.beeindigdOp && r.seizoen.naam === seizoensnaam && (
                  <span className="lhv-gegeven__label" style={{ fontWeight: 400 }}>
                    {" "}
                    (tot {datumTekst(r.beeindigdOp)})
                  </span>
                )}
              </span>
            </div>
          ))}
        </section>
        <Kwalificaties s={s} beheren={recht.beheren} />
      </div>

      {actie === "rol" && <RolToevoegen s={s} bijSluiten={() => setActie(null)} />}
      {actie === "clubrol" && <ClubrolWijzigen s={s} bijSluiten={() => setActie(null)} />}
      {actie === "foto" && <FotoPaneel s={s} bijSluiten={() => setActie(null)} />}
      {actie === "toegang" && <ToegangIntrekken s={s} bijSluiten={() => setActie(null)} />}
      {actie === "uitnodiging" && s.uitnodiging && (
        <UitnodigingIntrekken
          uitnodiging={{ id: s.uitnodiging.id, email: s.email, voornaam: s.voornaam, achternaam: s.achternaam }}
          bijSluiten={() => setActie(null)}
          naIntrekken={() => void navigate(link("/beheer/staf"), { replace: true })}
        />
      )}
      {actie && typeof actie === "object" && <RolIntrekken s={s} rol={actie.intrekken} bijSluiten={() => setActie(null)} />}
    </article>
  );
}

// --- Kwalificaties ---------------------------------------------------------------------------------

function Kwalificaties({ s, beheren }: { s: StaflidDetail; beheren: boolean }) {
  const { metSeizoen, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useStafBijgewerkt();
  const meld = useMeldFout(["staflid", clubId]);
  const [toelichting, setToelichting] = useState(s.diplomaToelichting ?? "");
  const m = useMutation({
    mutationFn: (w: { diplomas?: Diploma[]; diplomaToelichting?: string | null }) => api<StaflidDetail>(metSeizoen(`/staf/${s.id}`), { methode: "PATCH", body: { versie: s.versie, ...w } }),
    onSuccess: (d) => {
      bijgewerkt(d);
      toast("Kwalificaties opgeslagen");
    },
    onError: meld,
  });
  const gewijzigd = (toelichting.trim() || null) !== (s.diplomaToelichting ?? null);
  const diplomas = beheren ? DIPLOMA : DIPLOMA.filter((d) => s.diplomas.includes(d));
  return (
    <section>
      <h3 className="lhv-detailblok__titel">Kwalificaties</h3>
      {diplomas.length === 0 && !s.diplomaToelichting && <p className="lhv-persoon__meta">Geen diploma's vastgelegd.</p>}
      <div className="lhv-tags" role="group" aria-label="Diploma's">
        {diplomas.map((d) => {
          const aan = s.diplomas.includes(d);
          return beheren ? (
            <button
              key={d}
              type="button"
              aria-pressed={aan}
              disabled={m.isPending}
              className={`lhv-tag${aan ? " lhv-tag--aan" : ""}`}
              onClick={() => m.mutate({ diplomas: aan ? s.diplomas.filter((x) => x !== d) : [...s.diplomas, d] })}
            >
              {aan && <IconCheck size={14} stroke={2.5} aria-hidden="true" />}
              {DIPLOMA_LABEL[d]}
            </button>
          ) : (
            <span key={d} className="lhv-tag lhv-tag--aan">
              <IconCheck size={14} stroke={2.5} aria-hidden="true" />
              {DIPLOMA_LABEL[d]}
            </span>
          );
        })}
      </div>
      {beheren ? (
        <form
          className="lhv-toelichting"
          onSubmit={(e) => {
            e.preventDefault();
            if (gewijzigd) m.mutate({ diplomaToelichting: toelichting.trim() || null });
          }}
        >
          <label className="lhv-veld__label" htmlFor={`toelichting-${s.id}`}>
            Toelichting
          </label>
          <span className="lhv-veld__invoer">
            <input
              id={`toelichting-${s.id}`}
              maxLength={DIPLOMA_TOELICHTING_MAX}
              placeholder="Bijvoorbeeld EHBO-diploma, geldig tot 2028"
              value={toelichting}
              onChange={(e) => setToelichting(e.target.value)}
            />
          </span>
          {gewijzigd && (
            <button type="submit" className="lhv-knop lhv-knop--secundair lhv-knop--klein" disabled={m.isPending}>
              Opslaan
            </button>
          )}
        </form>
      ) : (
        s.diplomaToelichting && <p>{s.diplomaToelichting}</p>
      )}
    </section>
  );
}

// --- Panelen en vensters ---------------------------------------------------------------------------

function RolToevoegen({ s, bijSluiten }: { s: StaflidDetail; bijSluiten: () => void }) {
  const { metSeizoen, clubId } = useClubpad();
  const { seizoen } = useBeheer();
  const toast = useToast();
  const bijgewerkt = useStafBijgewerkt();
  const meld = useMeldFout(["staflid", clubId]);
  const teams = useTeams("actief");
  const [teamId, setTeamId] = useState("");
  const [rol, setRol] = useState<Teamrol | "">("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const al = s.rollen.some((r) => r.teamId === teamId && r.rol === rol);
  const m = useMutation({
    mutationFn: () => api<StaflidDetail>(metSeizoen(`/staf/${s.id}/rollen`), { body: { teamId, rol } }),
    onSuccess: (d) => {
      bijgewerkt(d);
      const team = teams.data?.items.find((t) => t.id === teamId)?.naam ?? "";
      toast(`${stafnaam(d)} is nu ${TEAMROL_LABEL[rol as Teamrol].toLowerCase()} van ${team}`);
      bijSluiten();
    },
    onError: (e) => setFout(meld(e)),
  });
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    if (teamId && rol && !al) m.mutate();
  };
  return (
    <Paneel
      kicker={`${stafnaam(s)} · Staf`}
      titel="Rol toevoegen"
      bijSluiten={bijSluiten}
      bijVersturen={versturen}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!teamId || !rol || al || m.isPending}>
            Rol toevoegen
          </button>
        </>
      }
    >
      <KeuzeVeld
        label={`Team in ${seizoen?.naam ?? "het seizoen"}`}
        waarde={teamId}
        opties={[{ waarde: "", label: "Kies een team" }, ...(teams.data?.items ?? []).map((t) => ({ waarde: t.id, label: t.naam }))]}
        bijWijzigen={setTeamId}
        fout={fout?.veld("teamId")}
      />
      <KeuzeVeld
        label="Rol"
        waarde={rol}
        opties={[{ waarde: "" as const, label: "Kies een rol" }, ...ROL_OPTIES]}
        bijWijzigen={setRol}
        fout={al ? `${s.voornaam} heeft deze rol al` : fout?.veld("rol")}
      />
      {s.accountStatus === "actief" && (
        <p className="lhv-persoon__meta">{s.voornaam} krijgt een e-mail met een melding over de nieuwe rol; activeren is niet nodig.</p>
      )}
    </Paneel>
  );
}

function RolIntrekken({ s, rol, bijSluiten }: { s: StaflidDetail; rol: StaflidDetail["rollen"][number]; bijSluiten: () => void }) {
  const { metSeizoen, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useStafBijgewerkt();
  const meld = useMeldFout(["staflid", clubId]);
  const laatste = s.rollen.length === 1 && s.clubrol.clubrol === "geen";
  const m = useMutation({
    mutationFn: () => api<StaflidDetail>(metSeizoen(`/staf/${s.id}/rollen/${rol.stafrolId}/intrekken`), { methode: "POST" }),
    onSuccess: (d) => {
      bijgewerkt(d);
      toast(`Rol ${TEAMROL_LABEL[rol.rol].toLowerCase()} van ${rol.teamnaam} ingetrokken`);
      bijSluiten();
    },
    onError: meld,
  });
  return (
    <Venster
      kicker={stafnaam(s)}
      titel={`${TEAMROL_LABEL[rol.rol]} van ${rol.teamnaam} intrekken?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={m.isPending} onClick={() => m.mutate()}>
            Rol intrekken
          </button>
        </>
      }
    >
      <p>
        Het intrekken werkt direct, ook als {s.voornaam} nu is ingelogd. Wat al is vastgelegd, blijft bewaard met de naam erbij.
        {laatste && ` Dit is de laatste rol: het account blijft bestaan en kan later opnieuw rollen krijgen.`}
        {laatste && s.accountStatus === "niet_geactiveerd" && " De openstaande uitnodiging vervalt."}
      </p>
    </Venster>
  );
}

function ClubrolWijzigen({ s, bijSluiten }: { s: StaflidDetail; bijSluiten: () => void }) {
  const { metSeizoen, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useStafBijgewerkt();
  const meld = useMeldFout(["staflid", clubId]);
  const [k, setK] = useState<Clubrolkeuze>({ clubrol: s.clubrol.clubrol, heleClub: s.clubrol.heleClub, lichtingIds: s.clubrol.lichtingen.map((l) => l.id) });
  const [toonFout, setToonFout] = useState(false);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const m = useMutation({
    mutationFn: () => api<StaflidDetail>(metSeizoen(`/staf/${s.id}/clubrol`), { methode: "PUT", body: naarClubrolInvoer(k) }),
    onSuccess: (d) => {
      bijgewerkt(d);
      toast(`Clubrol van ${stafnaam(d)} gewijzigd`);
      bijSluiten();
    },
    onError: (e) => setFout(meld(e)),
  });
  const bf = bereikFout(k);
  return (
    <Paneel
      kicker={`${stafnaam(s)} · Staf`}
      titel="Clubrol wijzigen"
      bijSluiten={bijSluiten}
      bijVersturen={(e) => {
        e.preventDefault();
        setToonFout(true);
        if (!bf) m.mutate();
      }}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={m.isPending}>
            Opslaan
          </button>
        </>
      }
    >
      <Clubrolkiezer waarde={k} bijWijzigen={setK} fout={(toonFout && bf) || fout?.veld("bereik")} />
      {k.clubrol === "clubbeheerder" && s.clubrol.clubrol !== "clubbeheerder" && (
        <p className="lhv-persoon__meta">Een clubbeheerder kan alles in de club, ook staf uitnodigen, privacyverzoeken afhandelen en het logboek inzien.</p>
      )}
    </Paneel>
  );
}

function FotoPaneel({ s, bijSluiten }: { s: StaflidDetail; bijSluiten: () => void }) {
  const { metSeizoen, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useStafBijgewerkt();
  const meld = useMeldFout(["staflid", clubId]);
  const m = useMutation({
    mutationFn: (f: { bestand: File; uitsnede?: Uitsnede } | null) =>
      f
        ? api<StaflidDetail>(metSeizoen(`/staf/${s.id}/profielfoto${uitsnedeQuery(f.uitsnede)}`), { methode: "PUT", bestand: f.bestand })
        : api<StaflidDetail>(metSeizoen(`/staf/${s.id}/profielfoto`), { methode: "DELETE" }),
    onSuccess: (d, f) => {
      keuze.sluit();
      bijgewerkt(d);
      toast(f ? "Profielfoto opgeslagen" : "Profielfoto verwijderd");
      bijSluiten();
    },
    onError: meld,
  });
  const keuze = useFotokeuze({
    kicker: `${stafnaam(s)} · Staf`,
    bezig: m.isPending,
    bijUpload: (bestand, uitsnede) => m.mutate({ bestand, uitsnede }),
    bijFout: (melding) => toast(melding, "fout"),
  });
  return (
    <Paneel
      kicker={`${stafnaam(s)} · Staf`}
      titel="Profielfoto"
      bijSluiten={bijSluiten}
      voet={
        <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
          Sluiten
        </button>
      }
    >
      <div className="lhv-uploaden">
        <span className="lhv-detailkop__foto lhv-fotovoorbeeld" aria-hidden="true">
          {s.profielfoto ? <img src={s.profielfoto} alt="" /> : stafinitialen(s)}
        </span>
        <div style={{ flex: 1 }}>
          <strong>{s.profielfoto ? "Profielfoto" : "Nog geen foto"}</strong>
          <div className="lhv-persoon__meta">PNG of JPEG, maximaal 2 MB. Een foto die niet vierkant is, snijd je eerst bij. De foto is zichtbaar voor de staf van de club.</div>
        </div>
      </div>
      {keuze.elementen}
      <div style={{ display: "flex", gap: "var(--ruimte-3)" }}>
        <button type="button" className="lhv-knop lhv-knop--primair" disabled={m.isPending} onClick={keuze.kies}>
          <IconUpload {...ICOON} />
          {s.profielfoto ? "Vervangen" : "Foto uploaden"}
        </button>
        {s.profielfoto && (
          <button type="button" className="lhv-knop lhv-knop--secundair" disabled={m.isPending} onClick={() => m.mutate(null)}>
            <IconTrash {...ICOON} />
            Verwijderen
          </button>
        )}
      </div>
    </Paneel>
  );
}

function ToegangIntrekken({ s, bijSluiten }: { s: StaflidDetail; bijSluiten: () => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useStafBijgewerkt();
  const navigate = useNavigate();
  const link = useBeheerLink();
  const meld = useMeldFout(["staflid", clubId]);
  const m = useMutation({
    mutationFn: () => api<{ verwijderd: boolean }>(pad(`/staf/${s.id}/toegang-intrekken`), { methode: "POST" }),
    onSuccess: (d) => {
      bijgewerkt();
      toast(`Toegang van ${stafnaam(s)} ingetrokken`);
      bijSluiten();
      if (d.verwijderd) void navigate(link("/beheer/staf"), { replace: true });
    },
    onError: meld,
  });
  const aantal = s.rollen.length + (s.clubrol.clubrol === "geen" ? 0 : 1);
  return (
    <Venster
      kicker={stafnaam(s)}
      titel="Toegang tot de club intrekken?"
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={m.isPending} onClick={() => m.mutate()}>
            Toegang intrekken
          </button>
        </>
      }
    >
      <p>
        {aantal === 0 ? "Er zijn geen lopende rollen." : `Alle ${aantal === 1 ? "rol" : `${aantal} rollen`} vervallen in één keer, ook de clubrol.`} Het intrekken
        werkt direct, ook in een lopende sessie.
        {s.accountStatus === "actief"
          ? " Het account en de historie blijven bestaan; later opnieuw rollen geven kan."
          : " Het account is nooit geactiveerd en wordt daarom helemaal verwijderd."}
      </p>
    </Venster>
  );
}
