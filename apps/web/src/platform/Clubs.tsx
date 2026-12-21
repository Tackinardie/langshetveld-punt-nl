/**
 * P01 Clubs en P02 Club aanmaken (platformbeheer): kerncijfers, tabbladen Actief en Gearchiveerd, de
 * clubtabel met alleen aantallen (D7), en panelen voor een nieuwe club en voor het abonnement.
 */
import { ABONNEMENT_STATUS, REDEN_MAX, VERSIE, type clubAangemaakt } from "@langshetveld/shared";
import { IconArchive, IconDots, IconMailForward, IconPencil, IconPlus, IconReceipt, IconRestore } from "@tabler/icons-react";
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { NavLink } from "react-router";
import type { z } from "zod";
import { api, ApiFout } from "../api/client";
import { Hint, LaadFout, LegeStaat, Segment } from "../componenten/blok";
import { ICOON, KeuzeVeld, TekstVeld, Veld } from "../componenten/formulier";
import { Keuzemenu } from "../componenten/keuzemenu";
import { Paneel } from "../componenten/paneel";
import { Skelet, SkeletBlok } from "../componenten/skelet";
import { useToast } from "../componenten/toast";
import { Venster } from "../componenten/venster";
import { foutmelding } from "../api/client";
import { PLATFORM, useClub, useClubs, useClubsBijgewerkt } from "./gegevens";
import {
  ABONNEMENT_LABEL,
  CLUBSTATUS_KLASSE,
  CLUBSTATUS_LABEL,
  datumKort,
  einddatumVerplicht,
  lopendSeizoen,
  nietActief,
  openBeheerders,
  vandaag,
  VERSIE_LABEL,
  type Clubdetail,
  type Clubrij,
} from "./regels";

type Tabblad = "actief" | "gearchiveerd";

export function Clubs({ tabblad }: { tabblad: Tabblad }) {
  const q = useClubs(tabblad);
  const [nieuw, setNieuw] = useState(false);
  const [abonnement, setAbonnement] = useState<string | null>(null);
  const [archief, setArchief] = useState<{ club: Clubrij; actie: "archiveren" | "heractiveren" } | null>(null);
  const d = q.data;
  return (
    <>
      <div className="lhv-paginakop lhv-paginakop--compact lhv-platformkop">
        <div>
          <div className="lhv-mono lhv-paginakop__kicker">Platform · Clubs</div>
          <h1 className="lhv-paginakop__titel">Clubs{d && ` (${d.kerncijfers.clubs})`}</h1>
        </div>
        <span className="lhv-mono lhv-paginakop__meta">Fase 1 · nieuwe clubs standaard Topklasse · Pilot</span>
        <button type="button" className="lhv-knop lhv-knop--primair lhv-paginakop__actie" onClick={() => setNieuw(true)}>
          <IconPlus {...ICOON} />
          Club toevoegen
        </button>
      </div>
      {q.isError ? (
        <LaadFout opnieuw={() => void q.refetch()} />
      ) : (
        <>
          <Kerncijfers d={d} />
          <nav className="lhv-tabbladen" aria-label="Clubs">
            <NavLink to="/platform" end className="lhv-tabblad">
              Actief{d && ` · ${d.tellers.actief}`}
            </NavLink>
            <NavLink to="/platform/gearchiveerd" className="lhv-tabblad">
              Gearchiveerd{d && ` · ${d.tellers.gearchiveerd}`}
            </NavLink>
          </nav>
          {!d ? (
            <SkeletBlok regels={6} />
          ) : d.items.length === 0 ? (
            tabblad === "actief" ? (
              <LegeStaat
                icoon={<IconPlus {...ICOON} />}
                titel="Nog geen clubs"
                acties={
                  <button type="button" className="lhv-knop lhv-knop--primair" onClick={() => setNieuw(true)}>
                    Club toevoegen
                  </button>
                }
              >
                Een nieuwe club krijgt meteen het lopende seizoen met de spelvormen van de geldende KNVB-standaard, en de eerste clubbeheerder een uitnodiging.
              </LegeStaat>
            ) : (
              <p className="lhv-leeg__tekst">Geen gearchiveerde clubs.</p>
            )
          ) : (
            <Clubtabel items={d.items} bijAbonnement={setAbonnement} bijArchief={(club, actie) => setArchief({ club, actie })} />
          )}
          <Hint>Per club staan hier alleen aantallen. Teams, spelers en staf van een club zijn voor platformbeheer niet zichtbaar.</Hint>
        </>
      )}
      {nieuw && <ClubToevoegen bijSluiten={() => setNieuw(false)} />}
      {abonnement && <Abonnement clubId={abonnement} bijSluiten={() => setAbonnement(null)} />}
      {archief && <Archiveren club={archief.club} actie={archief.actie} bijSluiten={() => setArchief(null)} />}
    </>
  );
}

function Kerncijfers({ d }: { d: ReturnType<typeof useClubs>["data"] }) {
  if (!d)
    return (
      <div className="lhv-tegels" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="lhv-tegel">
            <Skelet breedte={90} hoogte={12} />
            <Skelet breedte={60} hoogte={48} />
            <Skelet breedte={140} hoogte={14} />
          </div>
        ))}
      </div>
    );
  const k = d.kerncijfers;
  // Op het tabblad Gearchiveerd tellen de rijen niet mee voor "nog niet actief".
  const open = d.items.length > 0 && d.items[0]?.status !== "gearchiveerd" ? nietActief(d.items) : 0;
  return (
    <div className="lhv-tegels lhv-platformtegels">
      <div className="lhv-tegel">
        <span className="lhv-mono lhv-tegel__label">Clubs</span>
        <span className="lhv-tegel__getal">{k.clubs}</span>
        {open > 0 ? (
          <span className="lhv-tegel__sub lhv-tegel__sub--aandacht">
            <span className="lhv-stip" style={{ width: 8, height: 8, boxShadow: "none" }} />
            {open === 1 ? "1 clubbeheerder nog niet actief" : `${open} clubbeheerders nog niet actief`}
          </span>
        ) : (
          <span className="lhv-tegel__sub">Niet gearchiveerd</span>
        )}
      </div>
      <div className="lhv-tegel">
        <span className="lhv-mono lhv-tegel__label">Actieve teams</span>
        <span className="lhv-tegel__getal">{k.actieveTeams}</span>
        <span className="lhv-tegel__sub">Grondslag voor de prijs</span>
      </div>
      <div className="lhv-tegel">
        <span className="lhv-mono lhv-tegel__label">Actieve gebruikers</span>
        <span className="lhv-tegel__getal">{k.actieveGebruikers}</span>
        <span className="lhv-tegel__sub">Staf met minimaal één rol</span>
      </div>
      <div className="lhv-tegel">
        <span className="lhv-mono lhv-tegel__label">Uitnodigingen</span>
        <span className="lhv-tegel__getal">{k.openUitnodigingen}</span>
        <span className="lhv-tegel__sub">Nog niet geaccepteerd</span>
      </div>
    </div>
  );
}

function Clubtabel({
  items,
  bijAbonnement,
  bijArchief,
}: {
  items: Clubrij[];
  bijAbonnement: (id: string) => void;
  bijArchief: (c: Clubrij, actie: "archiveren" | "heractiveren") => void;
}) {
  return (
    <div className="lhv-tabelrol">
      <table className="lhv-tabel lhv-clubtabel">
        <thead>
          <tr>
            <th>Club</th>
            <th>Status</th>
            <th>Versie · abonnement</th>
            <th>Teams · gebruikers</th>
            <th className="lhv-clubtabel__aangemaakt">Aangemaakt</th>
            <th>Clubbeheerder</th>
            <th>
              <span className="lhv-visueel-verborgen">Acties</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <tr key={c.id}>
              <td>
                <div className="lhv-clubtabel__naam">{c.naam}</div>
                <div className="lhv-clubtabel__sub">{c.plaats}</div>
              </td>
              <td>
                <span className={`lhv-status${CLUBSTATUS_KLASSE[c.status]}`}>{CLUBSTATUS_LABEL[c.status]}</span>
              </td>
              <td>
                <button type="button" className="lhv-versiepil" onClick={() => bijAbonnement(c.id)} aria-label={`Abonnement van ${c.naam} wijzigen`}>
                  {VERSIE_LABEL[c.abonnement.versie]} · <b>{ABONNEMENT_LABEL[c.abonnement.status]}</b>
                </button>
                {c.abonnement.einddatum && <div className="lhv-clubtabel__sub">Tot {datumKort(c.abonnement.einddatum)}</div>}
              </td>
              <td>
                {c.actieveTeams} · {c.actieveGebruikers}
              </td>
              <td className="lhv-clubtabel__aangemaakt">{datumKort(c.aangemaaktOp)}</td>
              <td>
                <Beheerders club={c} />
              </td>
              <td style={{ width: 56, textAlign: "right" }}>
                <Keuzemenu rechts knopKlasse="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon" knopLabel={`Acties voor ${c.naam}`} knop={<IconDots {...ICOON} />}>
                  {(sluit) => (
                    <>
                      <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), bijAbonnement(c.id))}>
                        <IconReceipt {...ICOON} />
                        Abonnement wijzigen
                      </button>
                      {c.status === "gearchiveerd" ? (
                        <button type="button" role="menuitem" className="lhv-menu__item" onClick={() => (sluit(), bijArchief(c, "heractiveren"))}>
                          <IconRestore {...ICOON} />
                          Heractiveren
                        </button>
                      ) : (
                        <button type="button" role="menuitem" className="lhv-menu__item lhv-menu__item--gevaar" onClick={() => (sluit(), bijArchief(c, "archiveren"))}>
                          <IconArchive {...ICOON} />
                          Archiveren
                        </button>
                      )}
                    </>
                  )}
                </Keuzemenu>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** De clubbeheerder(s); wie nog niet actief is, met e-mailadres, "Adres wijzigen" en "Opnieuw versturen". */
function Beheerders({ club }: { club: Clubrij }) {
  const toast = useToast();
  const bijgewerkt = useClubsBijgewerkt();
  const [wijzig, setWijzig] = useState<Clubrij["clubbeheerders"][number] | null>(null);
  const opnieuw = useMutation({
    mutationFn: () => api<{ verstuurd: number }>(`${PLATFORM}/clubs/${club.id}/uitnodiging-opnieuw`, { methode: "POST", body: {} }),
    onSuccess: (a) => {
      bijgewerkt();
      toast(a.verstuurd === 1 ? "Uitnodiging opnieuw verstuurd" : `${a.verstuurd} uitnodigingen opnieuw verstuurd`);
    },
    onError: (e) => toast(e instanceof ApiFout ? foutmelding(e) : "Er ging iets mis. Probeer het opnieuw.", "fout"),
  });
  if (club.clubbeheerders.length === 0) return <span className="lhv-clubtabel__sub">Geen clubbeheerder</span>;
  const open = openBeheerders(club);
  return (
    <div className="lhv-clubtabel__beheerders">
      {[...club.clubbeheerders].sort((a, b) => Number(b.status === "actief") - Number(a.status === "actief")).map((b) => (
        <div key={b.accountId}>
          {b.status === "actief" ? (
            b.naam
          ) : (
            <>
              <span className="lhv-clubtabel__email">{b.email}</span>
              {club.status !== "gearchiveerd" && (
                <button
                  type="button"
                  className="lhv-knop--kaal lhv-tekstlink lhv-clubtabel__opnieuw"
                  aria-label={`E-mailadres van ${b.naam} wijzigen`}
                  onClick={() => setWijzig(b)}
                >
                  <IconPencil {...ICOON} size={16} />
                  Adres wijzigen
                </button>
              )}
            </>
          )}
        </div>
      ))}
      {wijzig && <AdresWijzigen club={club} beheerder={wijzig} bijSluiten={() => setWijzig(null)} />}
      {open.length > 0 && club.status !== "gearchiveerd" && (
        <button type="button" className="lhv-knop--kaal lhv-tekstlink lhv-clubtabel__opnieuw" disabled={opnieuw.isPending} onClick={() => opnieuw.mutate()}>
          <IconMailForward {...ICOON} size={16} />
          Opnieuw versturen
        </button>
      )}
    </div>
  );
}

/**
 * P01: het e-mailadres van een clubbeheerder die nog niet is geactiveerd. De oude link vervalt; het nieuwe
 * adres krijgt een nieuwe uitnodiging, of een melding als het al een actief account heeft.
 */
function AdresWijzigen({ club, beheerder, bijSluiten }: { club: Clubrij; beheerder: Clubrij["clubbeheerders"][number]; bijSluiten: () => void }) {
  const toast = useToast();
  const bijgewerkt = useClubsBijgewerkt();
  const [email, setEmail] = useState("");
  const [reden, setReden] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const opslaan = useMutation({
    mutationFn: () =>
      api<{ verstuurd: "uitnodiging" | "melding" }>(`${PLATFORM}/clubs/${club.id}/clubbeheerders/${beheerder.accountId}/email`, {
        body: { email: email.trim(), reden },
      }),
    onSuccess: (a) => {
      bijgewerkt();
      toast(a.verstuurd === "uitnodiging" ? `Nieuwe uitnodiging verstuurd naar ${email.trim()}` : `${email.trim()} heeft al een account en kreeg een melding`);
      bijSluiten();
    },
    onError: (e) => {
      if (e instanceof ApiFout && e.velden.length > 0) setFout(e);
      else toast(e instanceof ApiFout ? foutmelding(e) : "Er ging iets mis. Probeer het opnieuw.", "fout");
    },
  });
  return (
    <Venster
      kicker={`${club.naam} · ${club.plaats}`}
      titel="E-mailadres van de clubbeheerder wijzigen"
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={!email.trim() || !reden.trim() || opslaan.isPending} onClick={() => opslaan.mutate()}>
            Wijzigen en uitnodigen
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        {beheerder.naam} heeft het account nog niet geactiveerd. De link in de uitnodiging naar {beheerder.email} werkt na het wijzigen niet meer;
        het nieuwe adres krijgt een nieuwe uitnodiging.
      </p>
      <TekstVeld label="Nieuw e-mailadres" verplicht type="email" waarde={email} bijWijzigen={setEmail} fout={fout?.veld("email")} />
      <TekstVeld label="Reden" verplicht waarde={reden} bijWijzigen={setReden} maxLength={REDEN_MAX} hulp="Komt in het logboek van de club" fout={fout?.veld("reden")} />
    </Venster>
  );
}

// --- P02 Club aanmaken -----------------------------------------------------------------------------

function ClubToevoegen({ bijSluiten }: { bijSluiten: () => void }) {
  const toast = useToast();
  const bijgewerkt = useClubsBijgewerkt();
  const [w, setW] = useState({
    naam: "",
    plaats: "",
    knvbRelatiecode: "",
    voornaam: "",
    achternaam: "",
    email: "",
    versie: "topklasse" as (typeof VERSIE)[number],
    status: "pilot" as (typeof ABONNEMENT_STATUS)[number],
    einddatum: "",
  });
  const zet = <K extends keyof typeof w>(k: K, v: (typeof w)[K]) => setW((x) => ({ ...x, [k]: v }));
  const [fout, setFout] = useState<ApiFout | null>(null);
  const seizoen = lopendSeizoen(vandaag());
  const aanmaken = useMutation({
    mutationFn: () =>
      api<z.infer<typeof clubAangemaakt>>(`${PLATFORM}/clubs`, {
        body: {
          naam: w.naam,
          plaats: w.plaats,
          knvbRelatiecode: w.knvbRelatiecode.trim() || null,
          clubbeheerder: { voornaam: w.voornaam, achternaam: w.achternaam, email: w.email },
          versie: w.versie,
          status: w.status,
          einddatum: w.einddatum || null,
        },
      }),
    onSuccess: (a) => {
      bijgewerkt();
      toast(`${a.club.naam} aangemaakt met seizoen ${a.seizoen.naam}; de uitnodiging is verstuurd`);
      bijSluiten();
    },
    onError: (e) => {
      if (e instanceof ApiFout) {
        setFout(e);
        if (e.velden.length === 0) toast(foutmelding(e), "fout");
      } else toast("Er ging iets mis. Probeer het opnieuw.", "fout");
    },
  });
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    aanmaken.mutate();
  };
  const v = (veld: string) => fout?.veld(veld);
  const klaar = w.naam.trim() && w.plaats.trim() && w.voornaam.trim() && w.achternaam.trim() && w.email.trim() && (!einddatumVerplicht(w.status) || w.einddatum);
  return (
    <Paneel
      breed
      kicker="Platform · Clubs"
      titel="Club toevoegen"
      bijSluiten={bijSluiten}
      bijVersturen={versturen}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!klaar || aanmaken.isPending}>
            Club aanmaken en uitnodigen
          </button>
        </>
      }
    >
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">01</span>
          <h3 className="lhv-sectie__titel">Club</h3>
        </div>
        <TekstVeld label="Clubnaam" verplicht waarde={w.naam} bijWijzigen={(x) => zet("naam", x)} hulp="Uniek op het platform" fout={v("naam")} maxLength={80} />
        <div className="lhv-rij2">
          <TekstVeld label="Plaats" verplicht waarde={w.plaats} bijWijzigen={(x) => zet("plaats", x)} fout={v("plaats")} maxLength={60} />
          <TekstVeld label="KNVB-relatiecode" waarde={w.knvbRelatiecode} bijWijzigen={(x) => zet("knvbRelatiecode", x)} placeholder="Optioneel" fout={v("knvbRelatiecode")} maxLength={20} />
        </div>
      </section>
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">02</span>
          <h3 className="lhv-sectie__titel">Eerste clubbeheerder</h3>
        </div>
        <div className="lhv-rij2">
          <TekstVeld label="Voornaam" verplicht waarde={w.voornaam} bijWijzigen={(x) => zet("voornaam", x)} fout={v("clubbeheerder.voornaam")} maxLength={40} />
          <TekstVeld label="Achternaam" verplicht waarde={w.achternaam} bijWijzigen={(x) => zet("achternaam", x)} fout={v("clubbeheerder.achternaam")} maxLength={60} />
        </div>
        <TekstVeld
          label="E-mailadres"
          type="email"
          verplicht
          waarde={w.email}
          bijWijzigen={(x) => zet("email", x)}
          hulp="Krijgt een uitnodiging met de rol clubbeheerder, 14 dagen geldig."
          fout={v("clubbeheerder.email")}
        />
      </section>
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">03</span>
          <h3 className="lhv-sectie__titel">Abonnement</h3>
        </div>
        <div className="lhv-rij2">
          <KeuzeVeld label="Versie" waarde={w.versie} opties={VERSIE.map((x) => ({ waarde: x, label: VERSIE_LABEL[x] }))} bijWijzigen={(x) => zet("versie", x)} fout={v("versie")} />
          <KeuzeVeld
            label="Status"
            waarde={w.status}
            opties={ABONNEMENT_STATUS.map((x) => ({ waarde: x, label: ABONNEMENT_LABEL[x] }))}
            bijWijzigen={(x) => zet("status", x)}
            hulp={w.status === "pilot" || w.status === "proef" ? "Pilot en Proef geven alle functies van Topklasse" : undefined}
            fout={v("status")}
          />
        </div>
        <TekstVeld
          label="Einddatum"
          type="date"
          verplicht={einddatumVerplicht(w.status)}
          waarde={w.einddatum}
          bijWijzigen={(x) => zet("einddatum", x)}
          hulp={einddatumVerplicht(w.status) ? "Verplicht bij Proef en Opgezegd" : "Optioneel; de ingangsdatum is vandaag"}
          fout={v("einddatum")}
        />
      </section>
      <Hint>
        Bij aanmaken staat seizoen {seizoen} klaar als actief seizoen, met de spelvormen van de geldende KNVB-standaard.
      </Hint>
    </Paneel>
  );
}

// --- Abonnement (zijpaneel van P01) ----------------------------------------------------------------

const UITZONDERING_OPTIES = [
  { waarde: "volgens_versie", label: "Volgens versie" },
  { waarde: "aan", label: "Aan" },
  { waarde: "uit", label: "Uit" },
] as const;

function Abonnement({ clubId, bijSluiten }: { clubId: string; bijSluiten: () => void }) {
  const q = useClub(clubId);
  if (q.isError)
    return (
      <Paneel breed kicker="Platform · Clubs" titel="Abonnement" bijSluiten={bijSluiten}>
        <LaadFout opnieuw={() => void q.refetch()} />
      </Paneel>
    );
  if (!q.data)
    return (
      <Paneel breed kicker="Platform · Clubs" titel="Abonnement" bijSluiten={bijSluiten}>
        <SkeletBlok regels={10} />
      </Paneel>
    );
  return <AbonnementFormulier key={q.data.objectversie} club={q.data} bijSluiten={bijSluiten} />;
}

function AbonnementFormulier({ club, bijSluiten }: { club: Clubdetail; bijSluiten: () => void }) {
  const toast = useToast();
  const bijgewerkt = useClubsBijgewerkt();
  const a = club.abonnement;
  const [versie, setVersie] = useState(a.versie);
  const [status, setStatus] = useState(a.status);
  const [einddatum, setEinddatum] = useState(a.einddatum ?? "");
  const [notitie, setNotitie] = useState(a.notitie ?? "");
  const [uitz, setUitz] = useState<Record<string, (typeof UITZONDERING_OPTIES)[number]["waarde"]>>(
    Object.fromEntries(club.functies.map((f) => [f.code, f.uitzondering])),
  );
  const [reden, setReden] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const gewijzigdeUitz = club.functies.filter((f) => uitz[f.code] !== f.uitzondering).map((f) => ({ functieCode: f.code, stand: uitz[f.code]! }));
  const wijzigingen = {
    ...(versie !== a.versie ? { versie } : {}),
    ...(status !== a.status ? { status } : {}),
    ...((einddatum || null) !== a.einddatum ? { einddatum: einddatum || null } : {}),
    ...((notitie.trim() || null) !== a.notitie ? { notitie: notitie.trim() || null } : {}),
    ...(gewijzigdeUitz.length ? { uitzonderingen: gewijzigdeUitz } : {}),
  };
  const gewijzigd = Object.keys(wijzigingen).length > 0;
  const opslaan = useMutation({
    mutationFn: () => api<Clubdetail>(`${PLATFORM}/clubs/${club.id}/abonnement`, { methode: "PATCH", body: { objectversie: club.objectversie, ...wijzigingen, reden } }),
    onSuccess: () => {
      bijgewerkt();
      toast(`Abonnement van ${club.naam} opgeslagen`);
      bijSluiten();
    },
    onError: (e) => {
      if (e instanceof ApiFout) {
        setFout(e);
        if (e.fout === "gewijzigd_door_ander") bijgewerkt();
        if (e.velden.length === 0) toast(foutmelding(e), "fout");
      } else toast("Er ging iets mis. Probeer het opnieuw.", "fout");
    },
  });
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    if (gewijzigd && reden.trim()) opslaan.mutate();
  };
  const ontbreektEind = einddatumVerplicht(status) && !einddatum;
  return (
    <Paneel
      breed
      kicker={`${club.naam} · ${club.plaats}`}
      titel="Abonnement"
      bijSluiten={bijSluiten}
      bijVersturen={versturen}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!gewijzigd || !reden.trim() || ontbreektEind || opslaan.isPending}>
            Opslaan
          </button>
        </>
      }
    >
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">01</span>
          <h3 className="lhv-sectie__titel">Versie</h3>
        </div>
        <Segment label="Versie" opties={VERSIE.map((x) => ({ waarde: x, label: VERSIE_LABEL[x] }))} waarde={versie} bijWijzigen={setVersie} />
        <span className="lhv-veld__hulp">In fase 1 krijgen alle clubs Topklasse.</span>
      </section>
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">02</span>
          <h3 className="lhv-sectie__titel">Abonnement</h3>
        </div>
        <div className="lhv-rij2">
          <KeuzeVeld
            label="Status"
            waarde={status}
            opties={ABONNEMENT_STATUS.map((x) => ({ waarde: x, label: ABONNEMENT_LABEL[x] }))}
            bijWijzigen={setStatus}
            hulp="Pilot en Proef geven alle functies van Topklasse"
            fout={fout?.veld("status")}
          />
          <Veld label="Ingangsdatum" hulp="Vast sinds het aanmaken">
            {(id) => (
              <span className="lhv-veld__invoer lhv-vastveld" id={id} aria-readonly="true">
                {datumKort(a.ingangsdatum)}
              </span>
            )}
          </Veld>
        </div>
        <div className="lhv-rij2">
          <TekstVeld
            label="Einddatum"
            type="date"
            verplicht={einddatumVerplicht(status)}
            waarde={einddatum}
            min={a.ingangsdatum}
            bijWijzigen={setEinddatum}
            hulp="Verplicht bij Proef en Opgezegd"
            fout={fout?.veld("einddatum")}
          />
          <Veld label="Actieve teams" hulp="Berekend · grondslag voor de prijs">
            {(id) => (
              <span className="lhv-veld__invoer lhv-vastveld lhv-vastveld--berekend" id={id} aria-readonly="true">
                {club.actieveTeams}
              </span>
            )}
          </Veld>
        </div>
      </section>
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">03</span>
          <h3 className="lhv-sectie__titel">Uitzonderingen</h3>
          <span className="lhv-veld__hulp" style={{ marginLeft: "auto" }}>
            Optioneel
          </span>
        </div>
        <div className="lhv-uitzonderingen">
          {club.functies.map((f) => (
            <div key={f.code} className="lhv-uitzondering">
              <div>
                <div>{f.naam}</div>
                <div className="lhv-veld__hulp">{f.inVersie ? "Zit in de versie" : "Zit niet in de versie"}</div>
              </div>
              <Segment klein label={`Uitzondering voor ${f.naam}`} opties={UITZONDERING_OPTIES} waarde={uitz[f.code]!} bijWijzigen={(x) => setUitz((u) => ({ ...u, [f.code]: x }))} />
            </div>
          ))}
        </div>
        <span className="lhv-veld__hulp">Een uitzondering gaat voor op de versie. Privacy en beveiliging staan altijd aan.</span>
      </section>
      <section className="lhv-sectie">
        <div className="lhv-sectie__kop">
          <span className="lhv-sectie__nr">04</span>
          <h3 className="lhv-sectie__titel">Notitie en reden</h3>
        </div>
        <Veld label="Notitie" hulp={`Alleen zichtbaar voor platformbeheer · ${notitie.length} / 500`} fout={fout?.veld("notitie")}>
          {(id, beschrijving) => (
            <span className="lhv-veld__invoer">
              <textarea id={id} rows={2} maxLength={500} value={notitie} aria-describedby={beschrijving} onChange={(e) => setNotitie(e.target.value)} />
            </span>
          )}
        </Veld>
        <TekstVeld
          label="Reden van de wijziging"
          verplicht
          waarde={reden}
          bijWijzigen={setReden}
          placeholder="Bijv. verlenging pilot afgesproken"
          maxLength={REDEN_MAX}
          hulp="Komt met datum en naam in het logboek van de club"
          fout={fout?.veld("reden")}
        />
      </section>
    </Paneel>
  );
}

// --- Archiveren en heractiveren --------------------------------------------------------------------

function Archiveren({ club, actie, bijSluiten }: { club: Clubrij; actie: "archiveren" | "heractiveren"; bijSluiten: () => void }) {
  const toast = useToast();
  const bijgewerkt = useClubsBijgewerkt();
  const [reden, setReden] = useState("");
  const uitvoeren = useMutation({
    mutationFn: () => api(`${PLATFORM}/clubs/${club.id}/${actie}`, { body: { reden } }),
    onSuccess: () => {
      bijgewerkt();
      toast(actie === "archiveren" ? `${club.naam} gearchiveerd` : `${club.naam} is weer actief`);
      bijSluiten();
    },
    onError: (e) => toast(e instanceof ApiFout ? foutmelding(e) : "Er ging iets mis. Probeer het opnieuw.", "fout"),
  });
  return (
    <Venster
      kicker={`${club.naam} · ${club.plaats}`}
      titel={actie === "archiveren" ? "Club archiveren?" : "Club heractiveren?"}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button
            type="button"
            className={`lhv-knop ${actie === "archiveren" ? "lhv-knop--gevaar" : "lhv-knop--primair"}`}
            disabled={!reden.trim() || uitvoeren.isPending}
            onClick={() => uitvoeren.mutate()}
          >
            {actie === "archiveren" ? "Archiveren" : "Heractiveren"}
          </button>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        {actie === "archiveren"
          ? "Niemand van de club kan nog inloggen in de club. De gegevens blijven bewaard; heractiveren kan later."
          : "De staf van de club kan weer inloggen, met dezelfde rollen en gegevens als bij het archiveren."}
      </p>
      <TekstVeld label="Reden" verplicht waarde={reden} bijWijzigen={setReden} maxLength={REDEN_MAX} hulp="Komt in het logboek van de club" />
    </Venster>
  );
}
