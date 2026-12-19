/**
 * S07 Clubgegevens: naam, korte naam, plaats en KNVB-relatiecode; daaronder de clubbeheerders en de
 * versie van de club (alleen te lezen).
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { IconAlertTriangle, IconUserPlus } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, ApiFout } from "../../api/client";
import { Hint } from "../../componenten/blok";
import { initialen } from "../../componenten/club";
import { ICOON, TekstVeld } from "../../componenten/formulier";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { relatieveTijd } from "../overzicht/Overzicht";
import { useClubpad, useConcept, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { LaadFout } from "../../componenten/blok";
import { useClubgegevens, type Clubgegevens } from "./Club";
import { datumTekst, hoofdletter } from "./teksten";

type Velden = Pick<Clubgegevens, "naam" | "korteNaam" | "plaats" | "knvbRelatiecode">;

export function Gegevens() {
  const q = useClubgegevens();
  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={8} />;
  return (
    <div className="lhv-tweeblok">
      <GegevensFormulier gegevens={q.data} />
      <div className="lhv-formblok">
        <Clubbeheerders gegevens={q.data} />
        <Versie gegevens={q.data} />
      </div>
    </div>
  );
}

function GegevensFormulier({ gegevens }: { gegevens: Clubgegevens }) {
  const { mag } = useBeheer();
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const toast = useToast();
  const meld = useMeldFout(["clubgegevens", clubId]);
  const bron: Velden = { naam: gegevens.naam, korteNaam: gegevens.korteNaam, plaats: gegevens.plaats, knvbRelatiecode: gegevens.knvbRelatiecode };
  const c = useConcept(bron);
  const [fout, setFout] = useState<ApiFout | null>(null);
  const uit = mag("club.wijzigen") !== "ja";
  const opslaan = useMutation({
    mutationFn: () => api<Clubgegevens>(pad("/club"), { methode: "PATCH", body: { versie: gegevens.versie, ...c.wijzigingen } }),
    onSuccess: (nieuw) => {
      qc.setQueryData(["clubgegevens", clubId], nieuw);
      // De naam staat in de beheerband en de bovenbalk (S07).
      void qc.invalidateQueries({ queryKey: ["clubcontext", clubId] });
      void qc.invalidateQueries({ queryKey: ["ik"] });
      c.wis();
      setFout(null);
      toast("Clubgegevens opgeslagen");
    },
    onError: (e) => setFout(meld(e)),
  });
  const w = c.waarden!;
  const versturen = (e: FormEvent) => {
    e.preventDefault();
    if (c.gewijzigd) opslaan.mutate();
  };
  const tekst = (v: string | null) => v ?? "";
  const leeg = (v: string) => (v.trim() === "" ? null : v);
  return (
    <form className="lhv-formblok" onSubmit={versturen} noValidate>
      <Onopgeslagen gewijzigd={c.gewijzigd} />
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
          Gegevens
        </h2>
      </div>
      <div className="lhv-rij2">
        <TekstVeld label="Naam" verplicht waarde={w.naam} bijWijzigen={(v) => c.zet("naam", v)} fout={fout?.veld("naam")} disabled={uit} maxLength={80} />
        <TekstVeld
          label="Korte naam"
          waarde={tekst(w.korteNaam)}
          bijWijzigen={(v) => c.zet("korteNaam", leeg(v))}
          hulp="In de beheerband en in e-mails"
          fout={fout?.veld("korteNaam")}
          disabled={uit}
          maxLength={20}
        />
      </div>
      <div className="lhv-rij2">
        <TekstVeld label="Plaats" verplicht waarde={w.plaats} bijWijzigen={(v) => c.zet("plaats", v)} fout={fout?.veld("plaats")} disabled={uit} maxLength={60} />
        <TekstVeld
          label="KNVB-relatiecode"
          waarde={tekst(w.knvbRelatiecode)}
          bijWijzigen={(v) => c.zet("knvbRelatiecode", leeg(v))}
          hulp="Staat in Sportlink onder Vereniging"
          fout={fout?.veld("knvbRelatiecode")}
          disabled={uit}
          maxLength={20}
        />
      </div>
      {!uit && (
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "var(--ruimte-3)" }}>
          {c.gewijzigd && (
            <button type="button" className="lhv-knop lhv-knop--tekst" onClick={() => (c.wis(), setFout(null))}>
              Annuleren
            </button>
          )}
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!c.gewijzigd || opslaan.isPending}>
            Opslaan
          </button>
        </div>
      )}
    </form>
  );
}

function Clubbeheerders({ gegevens }: { gegevens: Clubgegevens }) {
  const { context, mag } = useBeheer();
  const link = useBeheerLink();
  const beheerders = gegevens.clubbeheerders;
  return (
    <>
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
          Clubbeheerders
        </h2>
        {mag("staf.beheren") === "ja" && (
          <Link className="lhv-knop lhv-knop--secundair lhv-knop--klein" to={link("/beheer/staf/uitnodigen?clubrol=clubbeheerder")}>
            <IconUserPlus {...ICOON} />
            Clubbeheerder toevoegen
          </Link>
        )}
      </div>
      {beheerders.map((b) => {
        const naam = `${b.voornaam} ${b.achternaam}`;
        const jij = b.staflidId === context.staflidId;
        return (
          <div key={b.staflidId} className="lhv-rolregel" style={{ minHeight: 56 }}>
            <div className="lhv-persoon" style={{ flex: 1 }}>
              <span className="lhv-avatar" aria-hidden="true">
                {initialen(naam)}
              </span>
              <div>
                <div className="lhv-persoon__naam">
                  {jij ? naam : <Link to={link(`/beheer/staf/${b.staflidId}`)}>{naam}</Link>}
                </div>
                <div className="lhv-persoon__meta">
                  {b.email} · {b.laatstIngelogdOp ? `laatst ingelogd ${relatieveTijd(b.laatstIngelogdOp)}` : "nog niet ingelogd"}
                </div>
              </div>
            </div>
            {jij && (
              <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
                Jij
              </span>
            )}
          </div>
        );
      })}
      {beheerders.length === 1 && (
        <div className="lhv-letop">
          <IconAlertTriangle {...ICOON} />
          <span>Voeg een tweede clubbeheerder toe, zodat de club bereikbaar blijft bij afwezigheid.</span>
        </div>
      )}
    </>
  );
}

function Versie({ gegevens }: { gegevens: Clubgegevens }) {
  const a = gegevens.abonnement;
  return (
    <>
      <div className="lhv-blok__kop">
        <h2 className="lhv-blok__titel" style={{ fontSize: 22 }}>
          Versie
        </h2>
      </div>
      <div className="lhv-versieblok">
        <div>
          <div className="lhv-mono" style={{ opacity: 0.85 }}>
            Versie · status
          </div>
          <div className="lhv-versieblok__naam">{hoofdletter(a.versie)}</div>
        </div>
        <div style={{ marginLeft: "auto", textAlign: "right" }}>
          <span className="lhv-status lhv-status--accent">{hoofdletter(a.status)}</span>
          <div className="lhv-mono" style={{ marginTop: 6, opacity: 0.9 }}>
            {a.einddatum ? `Tot ${datumTekst(a.einddatum)}` : "Geen einddatum"}
          </div>
        </div>
      </div>
      <Hint>Vragen over jullie versie? Neem contact op met langshetveld.nl.</Hint>
    </>
  );
}
