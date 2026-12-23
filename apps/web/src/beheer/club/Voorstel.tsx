/** S37 Voorstel beoordelen: wat de AI-app wil wijzigen, met nu en straks, in één keer goed- of afkeuren (MCP-VST). */
import type { AiVoorstel, AiVoorstelRegel } from "@langshetveld/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconAlertCircle, IconAlertTriangle, IconArrowRight, IconCheck, IconCircleCheck, IconX } from "@tabler/icons-react";
import { Link, useNavigate, useParams } from "react-router";
import { api, ApiFout } from "../../api/client";
import { LaadFout } from "../../componenten/blok";
import { initialen } from "../../componenten/club";
import { ICOON } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { NietGevonden } from "../../schermen/toegang/GeenToegang";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheer, useBeheerLink } from "../omgeving";
import { letOpTekst, momentTekst, regelSub, vervaltTekst, VERVALREDEN_TEKST } from "./teksten";

const KOPPELING = "/beheer/club/mcp-koppeling";

export function VoorstelPagina() {
  const { mag } = useBeheer();
  if (mag("aikoppeling.beheren") !== "ja") return <NietGevonden />;
  return <Voorstel />;
}

const STATUS = {
  open: ["Wacht op jou", "aandacht"],
  verouderd: ["Verouderd", "fout"],
  goedgekeurd: ["Goedgekeurd", "succes"],
  afgewezen: ["Afgewezen", null],
  vervallen: ["Vervallen", null],
} as const;

function Voorstel() {
  const { voorstelId } = useParams();
  const { pad, clubId } = useClubpad();
  const link = useBeheerLink();
  const naar = useNavigate();
  const toast = useToast();
  const qc = useQueryClient();
  const sleutel = ["ai-voorstel", clubId, voorstelId];
  const meld = useMeldFout(sleutel);
  const basis = pad(`/ai-koppeling/voorstellen/${voorstelId}`);
  const q = useQuery({ queryKey: sleutel, queryFn: () => api<AiVoorstel>(basis) });
  const beoordelen = useMutation({
    mutationFn: (wat: "goedkeuren" | "afwijzen") => api<AiVoorstel>(`${basis}/${wat}`, { methode: "POST" }),
    onSuccess: (nieuw, wat) => {
      qc.setQueryData(sleutel, nieuw);
      // Goedkeuren kan spelers, teams en accommodaties raken: alles behalve dit voorstel opnieuw ophalen.
      void qc.invalidateQueries({ predicate: (x) => x.queryKey[0] !== "ai-voorstel" });
      if (wat === "goedkeuren") return toast("Voorstel goedgekeurd en uitgevoerd");
      toast(q.data?.verouderd ? "Voorstel gesloten" : "Voorstel afgewezen");
      void naar(link(KOPPELING));
    },
    onError: (e) => {
      meld(e);
      void q.refetch();
    },
  });

  if (q.error instanceof ApiFout && [400, 404].includes(q.error.status))
    return <NietGevonden tekst="Dit voorstel hoort niet bij de club die je nu open hebt. Ben je beheerder van meer clubs, kies dan eerst de juiste club en open de link opnieuw." />;
  if (q.isError) return <LaadFout opnieuw={() => void q.refetch()} />;
  if (!q.data) return <SkeletBlok regels={10} />;
  const v = q.data;
  const open = v.status === "open";
  const stand = open && v.verouderd ? "verouderd" : v.status;
  const [label, kleur] = STATUS[stand];
  const letOp = v.regels && open && !v.verouderd ? letOpTekst(v.regels) : null;
  const terug = (
    <Link className="lhv-knop lhv-knop--secundair" to={link(KOPPELING)}>
      Terug naar MCP-koppeling
    </Link>
  );
  return (
    <>
      <div className="lhv-paginakop lhv-paginakop--compact lhv-voorstel__kop">
        <div>
          <div className="lhv-mono lhv-paginakop__kicker">
            <Link to={link(KOPPELING)}>07 · Club · MCP-koppeling</Link> · Voorstel
          </div>
          <h1 className="lhv-paginakop__titel">{v.titel}</h1>
        </div>
        <span className={`lhv-status${kleur ? ` lhv-status--${kleur}` : ""}`}>{label}</span>
      </div>
      <p className="lhv-voorstel__meta">
        <span>Gevraagd via de MCP-koppeling · {momentTekst(v.gemaaktOp)}</span>
        {v.kenmerken.map((k) => (
          <span key={k}>{k}</span>
        ))}
        {v.seizoen && <span>Seizoen {v.seizoen}</span>}
        {stand === "open" && <span>Vervalt op {vervaltTekst(v.vervaltOp)}</span>}
      </p>

      {letOp && (
        <div className="lhv-melding lhv-aikoppeling__let-op">
          <IconAlertTriangle {...ICOON} />
          <div>
            <strong>{letOp.titel}</strong>
            <span>{letOp.tekst}</span>
          </div>
        </div>
      )}
      {stand === "verouderd" && (
        <div className="lhv-melding-fout" role="alert">
          <IconAlertCircle {...ICOON} />
          <div>
            <strong>De gegevens zijn intussen gewijzigd. Laat een nieuw voorstel maken.</strong>
            <div>{v.verouderd} Er is niets van dit voorstel uitgevoerd.</div>
          </div>
        </div>
      )}
      {v.status === "goedgekeurd" && v.afgehandeld && (
        <div className="lhv-melding-ok" role="status">
          <IconCircleCheck {...ICOON} />
          <div>
            <strong>
              Goedgekeurd door {v.afgehandeld.door}, {momentTekst(v.afgehandeld.op, "om ")}.
            </strong>
            <div>
              Alles is uitgevoerd. De wijzigingen staan in het <Link to={link("/beheer/privacy/logboek?kanaal=ai_koppeling")}>logboek</Link>.
            </div>
          </div>
        </div>
      )}
      {(v.status === "afgewezen" || v.status === "vervallen") && (
        <div className="lhv-melding lhv-voorstel__klaar" role="status">
          <IconX {...ICOON} />
          <div>
            <strong>
              {v.status === "afgewezen" && v.afgehandeld
                ? `Afgewezen door ${v.afgehandeld.door}, ${momentTekst(v.afgehandeld.op, "om ")}.`
                : v.vervalreden && VERVALREDEN_TEKST[v.vervalreden]}
            </strong>
            <span>Er is niets van dit voorstel uitgevoerd.</span>
          </div>
        </div>
      )}

      {v.regels ? <Regels regels={v.regels} uitgevoerd={v.status === "goedgekeurd"} /> : <p className="lhv-voorstel__gewist">De inhoud van dit voorstel is gewist.</p>}

      <div className="lhv-voorstel__voet">
        {open ? (
          <>
            <span>{v.verouderd ? "Vraag de AI-app om een nieuw voorstel met de actuele gegevens." : "Er is nog niets gewijzigd. Je keurt alles in één keer goed of af."}</span>
            <button type="button" className="lhv-knop lhv-knop--secundair" disabled={beoordelen.isPending} onClick={() => beoordelen.mutate("afwijzen")}>
              {v.verouderd ? "Voorstel sluiten" : "Afwijzen"}
            </button>
            <button type="button" className="lhv-knop lhv-knop--primair" disabled={!!v.verouderd || beoordelen.isPending} onClick={() => beoordelen.mutate("goedkeuren")}>
              <IconCheck {...ICOON} />
              Goedkeuren
            </button>
          </>
        ) : (
          <>
            {v.status === "goedgekeurd" &&
              v.links.slice(0, 4).map((l) => (
                <Link key={l.pad} className="lhv-knop lhv-knop--secundair" to={link(l.pad)}>
                  Naar {l.naam}
                </Link>
              ))}
            {terug}
          </>
        )}
      </div>
    </>
  );
}

type Regel = AiVoorstelRegel & { gewijzigd: string | null };

function Regels({ regels, uitgevoerd }: { regels: Regel[]; uitgevoerd: boolean }) {
  const spelers = regels.every((r) => r.object.soort === "speler");
  return (
    <div className="lhv-tabelrol">
      <table className="lhv-tabel lhv-voorstel__tabel">
        <thead>
          <tr>
            <th scope="col">{spelers ? "Speler" : "Onderdeel"}</th>
            <th scope="col">Nu</th>
            <th scope="col">Wordt</th>
            <th scope="col">{uitgevoerd ? "Resultaat" : "Let op"}</th>
          </tr>
        </thead>
        <tbody>
          {regels.map((r, i) => (
            <tr key={i} aria-selected={r.gewijzigd !== null}>
              <td>
                <div className="lhv-persoon">
                  {r.object.soort === "speler" && (
                    <span className="lhv-avatar" aria-hidden="true">
                      {initialen(r.object.naam)}
                    </span>
                  )}
                  <div>
                    <div className="lhv-persoon__naam">{r.object.naam}</div>
                    <div className="lhv-persoon__meta">{regelSub(r)}</div>
                  </div>
                </div>
              </td>
              <td className="lhv-voorstel__nu">
                <div>
                  <div>
                    {uitgevoerd ? <s>{r.nu.tekst}</s> : r.nu.tekst}
                    {r.nu.sub && <div className="lhv-persoon__meta">{r.nu.sub}</div>}
                  </div>
                  <IconArrowRight {...ICOON} size={16} />
                </div>
              </td>
              <td>
                <div className="lhv-persoon__naam">{r.wordt.tekst}</div>
                {r.wordt.sub && <div className="lhv-persoon__meta">{r.wordt.sub}</div>}
              </td>
              <td className="lhv-voorstel__let-op">
                {uitgevoerd ? (
                  <span className="lhv-status lhv-status--succes">Uitgevoerd</span>
                ) : r.gewijzigd !== null ? (
                  <>
                    <span className="lhv-status lhv-status--fout">Gewijzigd</span>
                    <div>{r.gewijzigd}</div>
                  </>
                ) : (
                  r.letOp && (
                    <>
                      <span className="lhv-status lhv-status--aandacht">{r.letOp.label}</span>
                      <div>{r.letOp.tekst}</div>
                    </>
                  )
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
