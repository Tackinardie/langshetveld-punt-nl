/**
 * S31 Instellingen: bewaartermijn, profielfoto's van spelers, tweestapsverificatie voor alle staf en
 * (vanaf fase 2) wie evaluaties ziet. Een wijziging met gevolgen vraagt eerst om bevestiging.
 */
import { BEWAARTERMIJN_SEIZOENEN, EVALUATIE_ROLLEN, type bewaartermijnGevolgen, type instellingen } from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconAlertTriangle, IconCheck, IconEyeOff, IconShieldLock } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { z } from "zod";
import { api, ApiFout, foutmelding } from "../../api/client";
import { Hint, LaadFout, Schakelaar, Segment } from "../../componenten/blok";
import { ICOON } from "../../componenten/formulier";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useClubpad, useConcept, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";

type Instellingen = z.infer<typeof instellingen>;
type Gevolgen = z.infer<typeof bewaartermijnGevolgen>;
type Velden = Omit<Instellingen, "versie">;

const ROL_LABEL: Record<(typeof EVALUATIE_ROLLEN)[number], string> = {
  coach: "Coach",
  trainer: "Trainer",
  assistent: "Assistent",
  teammanager: "Teammanager",
  technisch_coordinator: "Technisch coördinator",
  clubbeheerder: "Clubbeheerder",
};

const seizoenen = (n: number) => `${n} ${n === 1 ? "seizoen" : "seizoenen"}`;

export function InstellingenTab() {
  const { pad, clubId } = useClubpad();
  const q = useQuery({ queryKey: ["instellingen", clubId], queryFn: () => api<Instellingen>(pad("/club/instellingen")) });
  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;
  return <InstellingenFormulier instellingen={q.data} />;
}

function InstellingenFormulier({ instellingen }: { instellingen: Instellingen }) {
  const { mag } = useBeheer();
  const { pad, clubId } = useClubpad();
  const qc = useQueryClient();
  const toast = useToast();
  const meld = useMeldFout(["instellingen", clubId]);
  const { versie, ...bron } = instellingen;
  const c = useConcept<Velden>(bron);
  const w = c.waarden!;
  const uit = mag("club.wijzigen") !== "ja";
  const [bevestigen, setBevestigen] = useState<{ gevolgen: Gevolgen | null } | null>(null);
  const [bezigMetGevolgen, setBezigMetGevolgen] = useState(false);

  const opslaan = useMutation({
    mutationFn: () => api<Instellingen>(pad("/club/instellingen"), { methode: "PATCH", body: { versie, ...c.wijzigingen } }),
    onSuccess: (nieuw) => {
      qc.setQueryData(["instellingen", clubId], nieuw);
      void qc.invalidateQueries({ queryKey: ["overzicht", clubId] });
      c.wis();
      setBevestigen(null);
      toast("Instellingen opgeslagen");
    },
    onError: (e) => {
      setBevestigen(null);
      meld(e);
    },
  });

  const korter = w.bewaartermijnSeizoenen < bron.bewaartermijnSeizoenen;
  const fotosUit = bron.profielfotosSpelers && !w.profielfotosSpelers;
  const tweestapAan = !bron.tweestapVerplichtStaf && w.tweestapVerplichtStaf;

  const versturen = async (e: FormEvent) => {
    e.preventDefault();
    if (!c.gewijzigd) return;
    if (!korter && !fotosUit && !tweestapAan) return opslaan.mutate();
    let gevolgen: Gevolgen | null = null;
    if (korter) {
      setBezigMetGevolgen(true);
      try {
        gevolgen = await api<Gevolgen>(pad(`/club/instellingen/bewaartermijn-gevolgen?bewaartermijnSeizoenen=${w.bewaartermijnSeizoenen}`));
      } catch (f) {
        setBezigMetGevolgen(false);
        if (f instanceof ApiFout) toast(foutmelding(f), "fout");
        return;
      }
      setBezigMetGevolgen(false);
    }
    setBevestigen({ gevolgen });
  };

  const zetRol = (rol: (typeof EVALUATIE_ROLLEN)[number]) => {
    const aan = w.evaluatiesZichtbaarVoor.includes(rol);
    const nieuw = aan ? w.evaluatiesZichtbaarVoor.filter((r) => r !== rol) : [...w.evaluatiesZichtbaarVoor, rol];
    // Vaste volgorde, zodat dezelfde keuze niet als wijziging telt.
    c.zet("evaluatiesZichtbaarVoor", EVALUATIE_ROLLEN.filter((r) => nieuw.includes(r)));
  };

  return (
    <form onSubmit={versturen} noValidate>
      <Onopgeslagen gewijzigd={c.gewijzigd && !opslaan.isSuccess} />
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-5)", maxWidth: 900 }}>
        <section className="lhv-instelgroep" aria-labelledby="groep-privacy">
          <div className="lhv-blok__kop">
            <h2 className="lhv-blok__titel" style={{ fontSize: 22 }} id="groep-privacy">
              Privacy
            </h2>
          </div>
          <div className="lhv-instelling">
            <div>
              <strong>Bewaartermijn na vertrek</strong>
              <p>
                Zo lang blijven de gegevens van een vertrokken speler bewaard. Daarna worden naam en contactgegevens geanonimiseerd; statistieken blijven
                anoniem bestaan.
              </p>
            </div>
            <div>
              <Segment
                label="Bewaartermijn na vertrek"
                opties={BEWAARTERMIJN_SEIZOENEN.map((n) => ({ waarde: n as number, label: seizoenen(n) }))}
                waarde={w.bewaartermijnSeizoenen}
                bijWijzigen={(n) => c.zet("bewaartermijnSeizoenen", n)}
                uit={uit}
              />
            </div>
          </div>
          <div className="lhv-instelling">
            <div>
              <strong>Profielfoto's van spelers</strong>
              <p>Staf mag een foto bij een speler zetten. Foto's van staf zijn altijd toegestaan.</p>
            </div>
            <div>
              <Schakelaar label="Profielfoto's van spelers" aan={w.profielfotosSpelers} uit={uit} bijWijzigen={(a) => c.zet("profielfotosSpelers", a)} />
            </div>
          </div>
        </section>
        <section className="lhv-instelgroep" aria-labelledby="groep-toegang">
          <div className="lhv-blok__kop">
            <h2 className="lhv-blok__titel" style={{ fontSize: 22 }} id="groep-toegang">
              Toegang
            </h2>
          </div>
          <div className="lhv-instelling">
            <div>
              <strong>Tweestapsverificatie voor alle staf</strong>
              <p>Iedereen met een rol logt in met wachtwoord en een code. Voor clubbeheerders staat dit altijd aan.</p>
            </div>
            <div>
              <Schakelaar
                label="Tweestapsverificatie voor alle staf"
                aan={w.tweestapVerplichtStaf}
                uit={uit}
                bijWijzigen={(a) => c.zet("tweestapVerplichtStaf", a)}
              />
            </div>
          </div>
        </section>
        <section className="lhv-instelgroep" aria-labelledby="groep-coachapp">
          <div className="lhv-blok__kop">
            <h2 className="lhv-blok__titel" style={{ fontSize: 22 }} id="groep-coachapp">
              Coach-app
            </h2>
            <span className="lhv-mono" style={{ color: "var(--inkt-zacht)" }}>
              Werkt vanaf fase 2
            </span>
          </div>
          <div className="lhv-instelling">
            <div>
              <strong>Evaluaties zichtbaar voor</strong>
              <p>Welke rollen de evaluaties van spelers in de coach-app mogen lezen.</p>
            </div>
            <div>
              <div className="lhv-tags" role="group" aria-label="Evaluaties zichtbaar voor">
                {EVALUATIE_ROLLEN.map((r) => {
                  const aan = w.evaluatiesZichtbaarVoor.includes(r);
                  return (
                    <button key={r} type="button" className={`lhv-tag${aan ? " lhv-tag--aan" : ""}`} aria-pressed={aan} disabled={uit} onClick={() => zetRol(r)}>
                      {aan && <IconCheck {...ICOON} size={16} />}
                      {ROL_LABEL[r]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
        <Hint>Elke wijziging komt in het logboek, met de oude en de nieuwe waarde.</Hint>
      </div>
      {!uit && (
        <div className="lhv-opslaanbalk" style={{ maxWidth: 900 }}>
          <span className="lhv-opslaanbalk__ruimte" />
          {c.gewijzigd && (
            <button type="button" className="lhv-knop lhv-knop--tekst" onClick={c.wis}>
              Annuleren
            </button>
          )}
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!c.gewijzigd || opslaan.isPending || bezigMetGevolgen}>
            Opslaan
          </button>
        </div>
      )}
      {bevestigen && (
        <Bevestigen
          van={bron.bewaartermijnSeizoenen}
          naar={w.bewaartermijnSeizoenen}
          gevolgen={bevestigen.gevolgen}
          fotosUit={fotosUit}
          tweestapAan={tweestapAan}
          bezig={opslaan.isPending}
          bijSluiten={() => setBevestigen(null)}
          bijAkkoord={() => opslaan.mutate()}
        />
      )}
    </form>
  );
}

/** S31 Gevolgen: kortere bewaartermijn, profielfoto's uit, tweestapsverificatie verplicht. */
function Bevestigen({
  van,
  naar,
  gevolgen,
  fotosUit,
  tweestapAan,
  bezig,
  bijSluiten,
  bijAkkoord,
}: {
  van: number;
  naar: number;
  gevolgen: Gevolgen | null;
  fotosUit: boolean;
  tweestapAan: boolean;
  bezig: boolean;
  bijSluiten: () => void;
  bijAkkoord: () => void;
}) {
  const link = useBeheerLink();
  const termijn = gevolgen !== null;
  return (
    <Venster
      kicker={termijn ? "Instellingen · Privacy" : "Instellingen"}
      titel={termijn ? "Bewaartermijn verkorten?" : "Instellingen opslaan?"}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button type="button" className={`lhv-knop ${termijn ? "lhv-knop--gevaar" : "lhv-knop--primair"}`} disabled={bezig} onClick={bijAkkoord}>
            {termijn ? "Termijn verkorten" : "Opslaan"}
          </button>
        </>
      }
    >
      {termijn && (
        <p style={{ margin: 0 }}>
          Van {seizoenen(van)} naar {seizoenen(naar)}.
        </p>
      )}
      <ul className="lhv-gevolgen">
        {gevolgen && (
          <>
            <li>
              <IconAlertTriangle {...ICOON} />
              <span>
                {gevolgen.eerder === 0 ? (
                  "Er worden daardoor geen vertrokken spelers eerder geanonimiseerd."
                ) : (
                  <>
                    <strong>
                      {gevolgen.eerder} vertrokken {gevolgen.eerder === 1 ? "speler wordt" : "spelers worden"}
                    </strong>{" "}
                    daardoor eerder geanonimiseerd: in de nacht na opslaan.
                  </>
                )}
              </span>
            </li>
            <li>
              <IconAlertTriangle {...ICOON} />
              <span>Hun statistieken blijven anoniem bestaan. Terugzetten kan daarna niet meer.</span>
            </li>
          </>
        )}
        {fotosUit && (
          <li>
            <IconEyeOff {...ICOON} />
            <span>Bestaande profielfoto's van spelers worden direct verborgen en na 30 dagen verwijderd.</span>
          </li>
        )}
        {tweestapAan && (
          <li>
            <IconShieldLock {...ICOON} />
            <span>Staf zonder tweestapsverificatie moet die direct instellen, ook als ze nu al zijn ingelogd.</span>
          </li>
        )}
      </ul>
      {gevolgen && gevolgen.eerder > 0 && (
        <Link to={link("/beheer/privacy/bewaartermijnen")} className="lhv-knop lhv-knop--tekst" style={{ padding: 0, alignSelf: "flex-start" }}>
          Bekijk de {gevolgen.eerder} {gevolgen.eerder === 1 ? "speler" : "spelers"}
        </Link>
      )}
    </Venster>
  );
}
