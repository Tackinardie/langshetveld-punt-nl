/**
 * S24 Meerdere spelers toevoegen: een invoertabel op volledig scherm. Start met 5 lege rijen; Tab en
 * Enter gaan naar het volgende veld, na de laatste rij komt vanzelf een nieuwe (maximaal 50). Plakken
 * uit een spreadsheet vult meerdere rijen en kolommen. Onvolledige rijen worden niet opgeslagen en
 * blijven staan; een mogelijk dubbele speler wordt gemeld, maar wel opgeslagen.
 */
import { MAX_RIJEN_PER_KEER, type dubbelControleAntwoord, type dubbeleSpeler, type Geslacht, type meerdereSpelersAntwoord } from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { IconAlertCircle, IconAlertTriangle, IconInfoCircle, IconX } from "@tabler/icons-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import type { z } from "zod";
import { api } from "../../api/client";
import { ICOON, KeuzeVeld } from "../../componenten/formulier";
import { Onopgeslagen } from "../../componenten/onopgeslagen";
import { useToast } from "../../componenten/toast";
import { useClubpad, useMeldFout } from "../gegevens";
import { useBeheerLink } from "../omgeving";
import { Formulierkop } from "../teams/TeamFormulier";
import { useTeams } from "../teams/gegevens";
import { useSpelerBijgewerkt } from "./gegevens";
import { GESLACHT_LABEL, INVOERKOLOM, isLeeg, legeRij, naarInvoer, plakken, rijfouten, rijmelding, spelersTekst, type Invoerkolom, type Invoerrij } from "./regels";

type Dubbel = z.infer<typeof dubbeleSpeler>;
const BEGIN = 5;

const KOP: Record<Invoerkolom, [string, boolean]> = {
  voornaam: ["Voornaam", true],
  tussenvoegsel: ["Tussenv.", false],
  achternaam: ["Achternaam", true],
  geboortejaar: ["Geb.jaar", true],
  geslacht: ["Geslacht", false],
  knvbRelatienummer: ["KNVB-nr.", false],
  teamId: ["Team", false],
};

export function Meerdere() {
  const { pad, clubId } = useClubpad();
  const link = useBeheerLink();
  const toast = useToast();
  const bijgewerkt = useSpelerBijgewerkt();
  const meld = useMeldFout(["spelers", clubId]);
  const teams = useTeams("actief");
  const teamlijst = useMemo(() => (teams.data?.items ?? []).map((t) => ({ id: t.id, naam: t.naam })), [teams.data]);
  const [rijen, setRijen] = useState<Invoerrij[]>(() => Array.from({ length: BEGIN }, legeRij));
  const [teamVoorAlle, setTeamVoorAlle] = useState("");
  const [focusRij, setFocusRij] = useState<number | null>(null);
  const [geprobeerd, setGeprobeerd] = useState(false);
  const [serverfouten, setServerfouten] = useState<Record<number, string>>({});
  const tabel = useRef<HTMLTableElement>(null);

  // Na de laatste rij verschijnt vanzelf een nieuwe, tot het maximum.
  useEffect(() => {
    const laatste = rijen.at(-1);
    if (laatste && !isLeeg(laatste) && rijen.length < MAX_RIJEN_PER_KEER) setRijen((r) => [...r, legeRij()]);
  }, [rijen]);

  const zet = (i: number, kolom: Invoerkolom, waarde: string) => {
    setRijen((r) => r.map((x, j) => (j === i ? { ...x, [kolom]: waarde } : x)));
    const sleutel = rijen[i]?.sleutel;
    if (sleutel !== undefined && serverfouten[sleutel]) setServerfouten(({ [sleutel]: _, ...rest }) => rest);
  };

  const fouten = rijen.map((r) => rijfouten(r));
  const compleet = rijen.filter((r, i) => !isLeeg(r) && fouten[i]!.length === 0);
  const onvolledig = rijen.filter((r, i) => !isLeeg(r) && fouten[i]!.length > 0).length;

  // Controle op dubbele spelers voor de complete rijen, vertraagd tijdens het typen.
  const controleRijen = compleet.map((r) => ({ voornaam: r.voornaam.trim(), achternaam: r.achternaam.trim(), geboortejaar: Number(r.geboortejaar) }));
  const [vertraagd, setVertraagd] = useState(controleRijen);
  const sleutel = JSON.stringify(controleRijen);
  useEffect(() => {
    const t = setTimeout(() => setVertraagd(JSON.parse(sleutel) as typeof controleRijen), 500);
    return () => clearTimeout(t);
  }, [sleutel]);
  const controle = useQuery({
    queryKey: ["dubbel", clubId, vertraagd],
    queryFn: () => api<z.infer<typeof dubbelControleAntwoord>>(pad("/spelers/dubbel"), { body: { rijen: vertraagd } }),
    enabled: vertraagd.length > 0,
    staleTime: 30_000,
  });
  const dubbelVan = (r: Invoerrij): Dubbel | null => {
    const i = vertraagd.findIndex((v) => v.voornaam === r.voornaam.trim() && v.achternaam === r.achternaam.trim() && v.geboortejaar === Number(r.geboortejaar));
    if (i < 0) return null;
    return controle.data?.rijen.find((x) => x.index === i)?.spelers[0] ?? null;
  };
  const aantalDubbel = compleet.filter((r) => dubbelVan(r)).length;

  const opslaan = useMutation({
    mutationFn: (lijst: Invoerrij[]) =>
      api<z.infer<typeof meerdereSpelersAntwoord>>(pad("/spelers/meerdere"), {
        body: { teamId: teamVoorAlle || null, rijen: lijst.map(naarInvoer) },
      }).then((a) => ({ a, lijst })),
    onSuccess: ({ a, lijst }) => {
      const weg = new Set(a.opgeslagen.map((o) => lijst[o.index]!.sleutel));
      const nieuweFouten: Record<number, string> = {};
      for (const f of a.fouten) nieuweFouten[lijst[f.index]!.sleutel] = f.velden.map((v) => v.melding).join("; ");
      setServerfouten(nieuweFouten);
      const over = rijen.filter((r) => !weg.has(r.sleutel));
      setRijen(over.some((r) => !isLeeg(r)) ? over : Array.from({ length: BEGIN }, legeRij));
      setGeprobeerd(false);
      if (a.opgeslagen.length) {
        bijgewerkt();
        toast(`${spelersTekst(a.opgeslagen.length)} toegevoegd`);
      }
      if (a.fouten.length) toast(`${a.fouten.length === 1 ? "1 rij is" : `${a.fouten.length} rijen zijn`} niet opgeslagen; zie de melding bij de rij`, "fout");
    },
    onError: meld,
  });

  /** Enter gaat naar het volgende veld, zoals Tab. */
  const volgende = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const velden = [...(tabel.current?.querySelectorAll<HTMLElement>("[data-cel]") ?? [])];
    const i = velden.indexOf(e.currentTarget);
    // Een nieuwe rij staat er al zodra de laatste rij iets bevat.
    velden[i + 1]?.focus();
  };

  const plak = (i: number, kolom: Invoerkolom) => (e: React.ClipboardEvent) => {
    const tekst = e.clipboardData.getData("text/plain");
    if (!/[\t\n]/.test(tekst.replace(/\n$/, ""))) return;
    e.preventDefault();
    setRijen((r) => plakken(r, { rij: i, kolom }, tekst, teamlijst, MAX_RIJEN_PER_KEER));
  };

  const ingevuld = rijen.some((r) => !isLeeg(r));

  return (
    <div className="lhv-teamformulier lhv-meerdere">
      <Onopgeslagen gewijzigd={ingevuld && !opslaan.isPending} />
      <Formulierkop kicker="02 · Spelers · Meerdere" titel="Meerdere spelers toevoegen" terug="/beheer/spelers" />
      <div className="lhv-meerdere__boven">
        <div className="lhv-hint" style={{ flex: 1, alignSelf: "center" }}>
          <IconInfoCircle {...ICOON} />
          <span>
            Tip: kopieer kolommen uit Excel (voornaam, tussenvoegsel, achternaam, geboortejaar …) en plak ze in de eerste cel. Maximaal {MAX_RIJEN_PER_KEER} rijen per keer. Kenmerken,
            contactpersonen en toestemmingen vul je later aan via Speler bewerken.
          </span>
        </div>
        <div style={{ width: 280 }}>
          <KeuzeVeld
            label="Team voor alle rijen"
            waarde={teamVoorAlle}
            opties={[{ waarde: "", label: "Geen team" }, ...teamlijst.map((t) => ({ waarde: t.id, label: t.naam }))]}
            bijWijzigen={setTeamVoorAlle}
            hulp="Als vaste selectie; de kolom Team gaat voor"
          />
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <table className="lhv-invoertabel" ref={tabel}>
          <thead>
            <tr>
              <th style={{ width: 36 }}>#</th>
              {INVOERKOLOM.map((k) => (
                <th key={k}>
                  {KOP[k][0]}
                  {KOP[k][1] && <b aria-hidden="true"> *</b>}
                </th>
              ))}
              <th style={{ width: 44 }}>
                <span className="lhv-visueel-verborgen">Verwijderen</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rijen.map((r, i) => {
              const rf = fouten[i]!;
              const toon = (geprobeerd || (focusRij !== null && focusRij !== i)) && rf.length > 0;
              const foutVelden = new Set(toon ? rf.map((f) => f.veld) : []);
              const d = !isLeeg(r) && rf.length === 0 ? dubbelVan(r) : null;
              const server = serverfouten[r.sleutel];
              const melding = server ?? (toon ? rijmelding(rf) : null);
              const cel = (k: Invoerkolom) => `lhv-cel lhv-celinvoer${foutVelden.has(k) ? " lhv-cel--fout" : ""}`;
              const gemeen = (k: Invoerkolom) => ({
                "data-cel": true,
                "aria-label": `${KOP[k][0]}, rij ${i + 1}`,
                "aria-invalid": foutVelden.has(k) || undefined,
                onKeyDown: volgende,
                onFocus: () => setFocusRij(i),
                onPaste: plak(i, k),
              });
              return [
                <tr key={r.sleutel}>
                  <td>
                    <span className="lhv-rijnr">{i + 1}</span>
                  </td>
                  {INVOERKOLOM.map((k) => (
                    <td key={k} className={`lhv-invoer--${k}`}>
                      {k === "geslacht" ? (
                        <select className={cel(k)} value={r.geslacht} onChange={(e) => zet(i, k, e.target.value)} {...gemeen(k)}>
                          <option value="">—</option>
                          {(Object.keys(GESLACHT_LABEL) as Geslacht[]).map((g) => (
                            <option key={g} value={g}>
                              {g === "jongen_man" ? "Jongen/man" : g === "meisje_vrouw" ? "Meisje/vrouw" : "Anders"}
                            </option>
                          ))}
                        </select>
                      ) : k === "teamId" ? (
                        <select className={cel(k)} value={r.teamId} onChange={(e) => zet(i, k, e.target.value)} {...gemeen(k)}>
                          <option value="">{teamVoorAlle ? "Zoals boven" : "—"}</option>
                          {teamlijst.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.naam}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          className={cel(k)}
                          value={r[k]}
                          autoComplete="off"
                          inputMode={k === "geboortejaar" ? "numeric" : undefined}
                          maxLength={k === "geboortejaar" ? 4 : k === "tussenvoegsel" ? 15 : 60}
                          onChange={(e) => zet(i, k, e.target.value)}
                          {...gemeen(k)}
                        />
                      )}
                    </td>
                  ))}
                  <td>
                    {!isLeeg(r) && (
                      <button
                        type="button"
                        className="lhv-knop lhv-knop--tekst lhv-knop--klein lhv-knop--icoon"
                        aria-label={`Rij ${i + 1} verwijderen`}
                        title="Rij verwijderen"
                        onClick={() => setRijen((x) => (x.length > 1 ? x.filter((_, j) => j !== i) : [legeRij()]))}
                      >
                        <IconX {...ICOON} />
                      </button>
                    )}
                  </td>
                </tr>,
                (melding || d) && (
                  <tr key={`${r.sleutel}-melding`}>
                    <td />
                    <td colSpan={INVOERKOLOM.length + 1}>
                      {melding ? (
                        <div className="lhv-rijmelding lhv-rijmelding--fout">
                          <IconAlertCircle {...ICOON} size={16} />
                          {melding}
                        </div>
                      ) : (
                        d && (
                          <div className="lhv-rijmelding lhv-rijmelding--dubbel">
                            <IconAlertTriangle {...ICOON} size={16} />
                            <span>
                              Er is al een {d.naam} uit {d.geboortejaar}
                              {d.status !== "actief" ? " (vertrokken)" : ""}.{" "}
                              <Link to={link(`/beheer/spelers/${d.id}`)} target="_blank">
                                Bekijk
                              </Link>{" "}
                              · Deze rij wordt toch toegevoegd; verwijder de rij als het om dezelfde speler gaat.
                            </span>
                          </div>
                        )
                      )}
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>

      <div className="lhv-balk lhv-wizardbalk">
        <span className="lhv-mono lhv-balk__tekst" style={{ flex: 1 }}>
          {[
            onvolledig > 0 && <span key="o" style={{ color: "var(--fout-tekst)" }}>{onvolledig === 1 ? "1 rij onvolledig" : `${onvolledig} rijen onvolledig`}</span>,
            aantalDubbel > 0 && <span key="d" style={{ color: "var(--aandacht-tekst)" }}>{aantalDubbel} mogelijk dubbel</span>,
          ]
            .filter(Boolean)
            .flatMap((x, i) => (i ? [<span key={`s${i}`}> · </span>, x] : [x]))}
        </span>
        <button
          type="button"
          className="lhv-knop lhv-knop--primair"
          disabled={compleet.length === 0 || opslaan.isPending}
          onClick={() => {
            setGeprobeerd(true);
            opslaan.mutate(compleet);
          }}
        >
          {compleet.length === 1 ? "1 speler opslaan" : `${compleet.length} spelers opslaan`}
        </button>
      </div>
    </div>
  );
}
