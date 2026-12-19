/**
 * S32 Bewaartermijnen: de ingestelde termijn (wijzigen in Instellingen), de spelers die binnen 30 dagen
 * worden geanonimiseerd en alle vertrokken spelers, eerstvolgende bovenaan. Per speler: terugzetten naar
 * actief (stopt de termijn) of nu anonimiseren met de naam overgetypt.
 */
import { naamKomtOvereen } from "@langshetveld/shared";
import { useMutation } from "@tanstack/react-query";
import { IconClockHour4, IconSettings, IconUserOff } from "@tabler/icons-react";
import { useState } from "react";
import { Link } from "react-router";
import { api, ApiFout } from "../../api/client";
import { LaadFout, LegeStaat } from "../../componenten/blok";
import { ICOON, TekstVeld } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { useSpelers } from "../spelers/gegevens";
import { useBewaartermijnen, usePrivacyBijgewerkt } from "./gegevens";
import { Privacykop, Privacytabs } from "./Privacy";
import { dagenTot, dagVan, datumKort, type Bewaartermijnen as Antwoord } from "./regels";

type Rij = Antwoord["items"][number];

/** Zoveel vertrokken spelers staan er eerst in de lijst; de rest na "Toon alle". */
const EERST = 5;

function Anonimiseren({ r, bijSluiten }: { r: Rij; bijSluiten: () => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const meld = useMeldFout(["bewaartermijnen", clubId]);
  const bijgewerkt = usePrivacyBijgewerkt();
  const [bevestiging, setBevestiging] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const klopt = naamKomtOvereen(r.naam, bevestiging);
  const m = useMutation({
    mutationFn: () => api(pad(`/bewaartermijnen/${r.spelerId}/anonimiseren`), { body: { bevestiging } }),
    onSuccess: () => {
      bijgewerkt();
      toast(`${r.naam} is geanonimiseerd`);
      bijSluiten();
    },
    onError: (e) => setFout(meld(e)),
  });
  return (
    <Venster
      kicker="Bewaartermijnen"
      titel={`${r.naam} nu anonimiseren?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={!klopt || m.isPending} onClick={() => m.mutate()}>
            {r.naam} anonimiseren
          </button>
        </>
      }
    >
      <p>
        Naam, contactgegevens, profielfoto en KNVB-relatienummer worden gewist; geboortejaar en teamhistorie blijven, zonder naam. Dit kan niet ongedaan worden gemaakt.
      </p>
      <TekstVeld
        label="Typ de naam om te bevestigen"
        verplicht
        autoComplete="off"
        spellCheck={false}
        placeholder={r.naam}
        waarde={bevestiging}
        bijWijzigen={(b) => (setBevestiging(b), setFout(null))}
        fout={fout?.veld("bevestiging")}
        hulp={bevestiging.trim() ? (klopt ? "Komt overeen" : "Komt nog niet overeen") : `Typ ${r.naam}`}
      />
    </Venster>
  );
}

function Tabel({ rijen, vandaag, binnen30, bijAnonimiseren }: { rijen: Rij[]; vandaag: string; binnen30: boolean; bijAnonimiseren: (r: Rij) => void }) {
  const { pad, clubId } = useClubpad();
  const { alleenLezen } = useBeheer();
  const vertrokken = useSpelers("vertrokken");
  const toast = useToast();
  const meld = useMeldFout(["spelers", clubId]);
  const bijgewerkt = usePrivacyBijgewerkt();
  const terug = useMutation({
    mutationFn: (r: Rij) => {
      const versie = vertrokken.data?.items.find((s) => s.id === r.spelerId)?.versie;
      return api(pad(`/spelers/${r.spelerId}/terugzetten`), { body: { versie } });
    },
    onSuccess: (_, r) => {
      bijgewerkt();
      toast(`${r.naam} staat weer bij de actieve spelers`);
    },
    onError: meld,
  });
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="lhv-tabel lhv-bewaartabel">
        <thead>
          <tr>
            <th>Speler</th>
            <th>Vertrokken</th>
            <th>Wordt geanonimiseerd</th>
            {binnen30 && <th>Over</th>}
            <th>
              <span className="lhv-visueel-verborgen">Acties</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rijen.map((r) => {
            const over = dagenTot(r.anonimiseerOp, vandaag);
            return (
              <tr key={r.spelerId}>
                <td>
                  {r.naam}
                  <span className="lhv-persoon__meta" style={{ display: "block" }}>
                    {r.geboortejaar}
                  </span>
                </td>
                <td style={{ whiteSpace: "nowrap" }}>{datumKort(r.vertrekdatum)}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <b>{datumKort(r.anonimiseerOp)}</b>
                </td>
                {binnen30 && (
                  <td className="lhv-tekst--aandacht" style={{ whiteSpace: "nowrap", fontWeight: 600 }}>
                    {over <= 0 ? "Vannacht" : over === 1 ? "1 dag" : `${over} dagen`}
                  </td>
                )}
                <td className="lhv-bewaartabel__acties">
                  {!alleenLezen && (
                    <>
                      <button type="button" className="lhv-knop lhv-knop--secundair lhv-knop--klein" disabled={terug.isPending || !vertrokken.data} onClick={() => terug.mutate(r)}>
                        Terugzetten naar actief
                      </button>
                      <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" onClick={() => bijAnonimiseren(r)}>
                        Nu anonimiseren
                      </button>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Bewaartermijnen() {
  const q = useBewaartermijnen();
  const link = useBeheerLink();
  const vandaag = dagVan(new Date());
  const [alle, setAlle] = useState(false);
  const [anonimiseren, setAnonimiseren] = useState<Rij | null>(null);

  return (
    <>
      <Privacykop />
      <Privacytabs />
      <div className="lhv-overzicht">
        {q.isError ? (
          <LaadFout opnieuw={() => void q.refetch()} />
        ) : !q.data ? (
          <SkeletBlok regels={8} />
        ) : (
          <>
            <div className="lhv-termijnband">
              <div>
                <div className="lhv-mono lhv-termijnband__kicker">Ingestelde bewaartermijn</div>
                <div className="lhv-termijnband__titel">
                  {q.data.bewaartermijnSeizoenen === 1 ? "1 seizoen" : `${q.data.bewaartermijnSeizoenen} seizoenen`} na vertrek
                </div>
              </div>
              <Link className="lhv-knop lhv-termijnband__knop" to={link("/beheer/club/instellingen")}>
                <IconSettings {...ICOON} />
                Wijzigen in Instellingen
              </Link>
            </div>

            {q.data.items.length === 0 ? (
              <LegeStaat icoon={<IconUserOff {...ICOON} />} titel="Geen vertrokken spelers">
                Spelers die vertrekken, komen hier te staan met de datum waarop ze automatisch worden geanonimiseerd.
              </LegeStaat>
            ) : (
              <>
                {q.data.binnen30Dagen > 0 && (
                  <section className="lhv-sectie">
                    <div className="lhv-sectie__kop">
                      <h2 className="lhv-sectie__titel">
                        Binnen 30 dagen · {q.data.binnen30Dagen === 1 ? "1 speler" : `${q.data.binnen30Dagen} spelers`}
                      </h2>
                      <span className="lhv-sectie__extra lhv-tekst--aandacht">
                        <span className="lhv-rijstip" aria-hidden="true" style={{ marginLeft: 0, marginRight: 6 }} />
                        Ook als signaal op Overzicht
                      </span>
                    </div>
                    <Tabel rijen={q.data.items.filter((r) => r.binnen30Dagen)} vandaag={vandaag} binnen30 bijAnonimiseren={setAnonimiseren} />
                  </section>
                )}
                {(() => {
                  const rest = q.data.items.filter((r) => !r.binnen30Dagen);
                  if (rest.length === 0) return null;
                  const zichtbaar = alle ? rest : rest.slice(0, EERST);
                  return (
                    <section className="lhv-sectie">
                      <div className="lhv-sectie__kop">
                        <h2 className="lhv-sectie__titel">
                          {q.data.binnen30Dagen > 0 ? "Overige vertrokken spelers" : "Alle vertrokken spelers"} · {rest.length}
                        </h2>
                        <span className="lhv-mono lhv-sectie__extra">Eerstvolgende bovenaan</span>
                      </div>
                      <Tabel rijen={zichtbaar} vandaag={vandaag} binnen30={false} bijAnonimiseren={setAnonimiseren} />
                      {rest.length > EERST && (
                        <button type="button" className="lhv-knop lhv-knop--tekst lhv-knop--klein" style={{ alignSelf: "flex-start" }} onClick={() => setAlle(!alle)}>
                          {alle ? "Minder tonen" : `+ ${rest.length - EERST} ${rest.length - EERST === 1 ? "speler" : "spelers"}`}
                        </button>
                      )}
                    </section>
                  );
                })()}
              </>
            )}
            <p className="lhv-logvoet">
              <IconClockHour4 {...ICOON} size={16} />
              Een speler wordt pas geanonimiseerd na minstens 30 dagen in deze lijst. Terugzetten naar actief stopt de termijn.
            </p>
          </>
        )}
      </div>
      {anonimiseren && <Anonimiseren r={anonimiseren} bijSluiten={() => setAnonimiseren(null)} />}
    </>
  );
}
