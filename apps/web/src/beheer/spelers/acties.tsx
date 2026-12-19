/**
 * Acties op één of meer spelers (S14 actiebalk, S15 knoppen en Meer): beschikbaarheid wijzigen, naar
 * ander team of aan team koppelen, en op vertrokken zetten met de gevolgen en het einde van de bewaartermijn.
 */
import { BESCHIKBAARHEID_KEUZE, type selectieAntwoord, type SpelerDetail, type vertrekGevolgen } from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { IconInfoCircle } from "@tabler/icons-react";
import { useState } from "react";
import type { z } from "zod";
import { api, ApiFout } from "../../api/client";
import { Hint, Segment } from "../../componenten/blok";
import { ICOON, KeuzeVeld, TekstVeld } from "../../componenten/formulier";
import { Paneel } from "../../componenten/paneel";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useClubpad, useMeldFout } from "../gegevens";
import { useTeams } from "../teams/gegevens";
import { useSpelerBijgewerkt } from "./gegevens";
import { BESCHIKBAARHEID, beschikbaarheidHint, datumLang, hoofdteam, spelernaam, spelersTekst, vandaag, type Beschikbaarheid, type SpelerRij } from "./regels";

type Doel = Pick<SpelerRij, "id" | "voornaam" | "tussenvoegsel" | "achternaam" | "teams" | "onbeschikbaar">;

function kickerVan(spelers: Doel[], achter: string) {
  if (spelers.length !== 1) return `${spelersTekst(spelers.length)} · ${achter}`;
  const s = spelers[0]!;
  const team = hoofdteam(s);
  return `${spelernaam(s)}${team ? ` · ${team.naam}` : ""}`;
}

/** Paneel Beschikbaarheid: status, periode van en optioneel tot; bewust geen toelichting (geen medische gegevens). */
export function BeschikbaarheidPaneel({ spelers, bijSluiten }: { spelers: Doel[]; bijSluiten: (klaar: boolean) => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useSpelerBijgewerkt();
  const meld = useMeldFout(["spelers", clubId]);
  const een = spelers.length === 1 ? spelers[0]! : null;
  const [soort, setSoort] = useState<Beschikbaarheid>(een?.onbeschikbaar?.soort ?? "beschikbaar");
  const [van, setVan] = useState(vandaag());
  const [tot, setTot] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const body = { soort, van, tot: soort === "beschikbaar" || !tot ? null : tot };
  const m = useMutation({
    mutationFn: async () => {
      if (een) return api<SpelerDetail>(pad(`/spelers/${een.id}/beschikbaarheid`), { body });
      await api(pad("/spelers/beschikbaarheid"), { body: { ...body, spelerIds: spelers.map((s) => s.id) } });
      return undefined;
    },
    onSuccess: (d) => {
      bijgewerkt(d);
      toast(een ? `${spelernaam(een)}: ${BESCHIKBAARHEID[soort][0].toLowerCase()}` : `Beschikbaarheid van ${spelersTekst(spelers.length)} gewijzigd`);
      bijSluiten(true);
    },
    onError: (e) => setFout(meld(e)),
  });
  const totFout = tot && van && tot < van ? "De einddatum ligt vóór de begindatum" : fout?.veld("tot");
  const voornaam = een?.voornaam ?? "De speler";
  return (
    <Paneel
      kicker={kickerVan(spelers, "Spelers")}
      titel="Beschikbaarheid"
      bijSluiten={() => bijSluiten(false)}
      bijVersturen={(e) => {
        e.preventDefault();
        if (van && !totFout) m.mutate();
      }}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => bijSluiten(false)}>
            Annuleren
          </button>
          <button type="submit" className="lhv-knop lhv-knop--primair" disabled={!van || !!totFout || m.isPending}>
            Opslaan
          </button>
        </>
      }
    >
      <div role="radiogroup" aria-label="Status" className="lhv-keuzes">
        {BESCHIKBAARHEID_KEUZE.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={soort === k}
            className={`lhv-keuze${soort === k ? " lhv-keuze--aan" : ""}`}
            style={{ font: "inherit", color: "inherit", cursor: "pointer" }}
            onClick={() => setSoort(k)}
          >
            <span className="lhv-radio" />
            {BESCHIKBAARHEID[k][0]}
          </button>
        ))}
      </div>
      <div className="lhv-rij2">
        <TekstVeld label={soort === "beschikbaar" ? "Vanaf" : "Van"} type="date" verplicht waarde={van} bijWijzigen={setVan} fout={fout?.veld("van")} />
        {soort !== "beschikbaar" && <TekstVeld label="Tot en met" type="date" waarde={tot} min={van} bijWijzigen={setTot} hulp="Optioneel" fout={totFout || undefined} />}
      </div>
      <Hint>{een ? beschikbaarheidHint(soort, voornaam, body.tot) : beschikbaarheidHint(soort, "elke speler", body.tot)}</Hint>
      <div className="lhv-optioneel">
        <IconInfoCircle {...ICOON} />
        <span>Er is bewust geen toelichtingsveld: zo leggen we geen medische gegevens vast.</span>
      </div>
    </Paneel>
  );
}

/**
 * Naar ander team (S15, één speler, met rugnummer) of Aan team koppelen (S14, meerdere spelers). Een
 * nieuwe vaste selectie vervangt de oude; als invaller komt het team erbij.
 */
export function TeamKoppelen({ spelers, bijSluiten }: { spelers: Doel[]; bijSluiten: (klaar: boolean) => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useSpelerBijgewerkt();
  const meld = useMeldFout(["spelers", clubId]);
  const teams = useTeams("actief");
  const een = spelers.length === 1 ? spelers[0]! : null;
  const huidig = een ? hoofdteam(een) : null;
  const opties = (teams.data?.items ?? []).filter((t) => !een || !een.teams.some((x) => x.teamId === t.id && x.type === "vast"));
  const [teamId, setTeamId] = useState("");
  const [type, setType] = useState<"vast" | "invaller">("vast");
  const [rugnummer, setRugnummer] = useState("");
  const [fout, setFout] = useState<ApiFout | null>(null);
  const doel = opties.find((t) => t.id === teamId);
  const nummer = rugnummer.trim() ? Number(rugnummer) : null;
  const nummerFout = nummer !== null && (!Number.isInteger(nummer) || nummer < 1 || nummer > 99) ? "Kies een rugnummer van 1 tot en met 99" : fout?.veld("rugnummer");
  const m = useMutation({
    mutationFn: async () => {
      if (een) return api<SpelerDetail>(pad(`/spelers/${een.id}/team`), { body: { teamId, type, rugnummer: nummer } });
      await api<z.infer<typeof selectieAntwoord>>(pad(`/teams/${teamId}/spelers`), {
        body: { spelers: spelers.map((s) => ({ spelerId: s.id, type, rugnummer: null })) },
      });
      return undefined;
    },
    onSuccess: (d) => {
      bijgewerkt(d);
      toast(`${een ? spelernaam(een) : spelersTekst(spelers.length)} ${type === "vast" ? "in de selectie van" : "als invaller bij"} ${doel?.naam ?? "het team"}`);
      bijSluiten(true);
    },
    onError: (e) => setFout(meld(e)),
  });
  const gevolg =
    type === "vast"
      ? een && huidig?.type === "vast"
        ? `${spelernaam(een)} verhuist van ${huidig.naam} naar ${doel?.naam ?? "het gekozen team"}.`
        : "Een vaste selectie in een ander team wordt vervangen door dit team."
      : "Als invaller komt het team erbij; een vaste selectie blijft staan.";
  return (
    <Venster
      kicker={kickerVan(spelers, "Spelers")}
      titel={een ? "Naar ander team" : "Aan team koppelen"}
      bijSluiten={() => bijSluiten(false)}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => bijSluiten(false)}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--primair" disabled={!teamId || !!nummerFout || m.isPending} onClick={() => m.mutate()}>
            {een ? "Verplaatsen" : "Koppelen"}
          </button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-4)" }}>
        <KeuzeVeld
          label="Team"
          waarde={teamId}
          opties={[{ waarde: "", label: teams.data ? "Kies een team" : "Teams laden …" }, ...opties.map((t) => ({ waarde: t.id, label: t.naam }))]}
          bijWijzigen={setTeamId}
          fout={fout?.veld("teamId")}
        />
        <div className="lhv-veld">
          <span className="lhv-veld__label">Rol in het team</span>
          <Segment
            label="Rol in het team"
            opties={[
              { waarde: "vast", label: "Vast" },
              { waarde: "invaller", label: "Invaller" },
            ]}
            waarde={type}
            bijWijzigen={setType}
          />
        </div>
        {een && <TekstVeld label="Rugnummer" inputMode="numeric" waarde={rugnummer} bijWijzigen={setRugnummer} hulp="Optioneel" fout={nummerFout} />}
        <p className="lhv-persoon__meta" style={{ margin: 0 }}>
          {gevolg}
        </p>
      </div>
    </Venster>
  );
}

/** Op vertrokken zetten: vertrekdatum, de teams die vervallen en het einde van de bewaartermijn. */
export function Vertrekken({ spelers, versie, bijSluiten }: { spelers: Doel[]; versie?: string; bijSluiten: (klaar: boolean) => void }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const bijgewerkt = useSpelerBijgewerkt();
  const meld = useMeldFout(["spelers", clubId], ["speler", clubId]);
  const een = spelers.length === 1 ? spelers[0]! : null;
  const [datum, setDatum] = useState(vandaag());
  const eerste = spelers[0]!;
  const gevolgen = useQuery({
    queryKey: ["vertrekgevolgen", clubId, eerste.id, datum],
    queryFn: () => api<z.infer<typeof vertrekGevolgen>>(pad(`/spelers/${eerste.id}/vertrekken?vertrekdatum=${datum}`)),
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(datum),
  });
  const m = useMutation({
    mutationFn: async () => {
      if (een && versie !== undefined) return api<SpelerDetail>(pad(`/spelers/${een.id}/vertrekken`), { body: { versie, vertrekdatum: datum } });
      await api(pad("/spelers/vertrekken"), { body: { spelerIds: spelers.map((s) => s.id), vertrekdatum: datum } });
      return undefined;
    },
    onSuccess: (d) => {
      bijgewerkt(d);
      toast(`${een ? spelernaam(een) : spelersTekst(spelers.length)} op vertrokken gezet`);
      bijSluiten(true);
    },
    onError: meld,
  });
  const teams = een ? (gevolgen.data?.teams ?? []) : [];
  return (
    <Venster
      kicker={kickerVan(spelers, "Spelers")}
      titel="Op vertrokken zetten"
      bijSluiten={() => bijSluiten(false)}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={() => bijSluiten(false)}>
            Annuleren
          </button>
          <button type="button" className="lhv-knop lhv-knop--gevaar" disabled={!datum || m.isPending} onClick={() => m.mutate()}>
            Op vertrokken zetten
          </button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--ruimte-4)" }}>
        <TekstVeld label="Vertrekdatum" type="date" verplicht waarde={datum} bijWijzigen={setDatum} />
        <ul className="lhv-opsomming" style={{ margin: 0 }}>
          {een ? (
            teams.length ? (
              <li>
                Vervalt: {teams.map((t) => `${t.naam} (${t.type === "vast" ? "vast" : "invaller"})`).join(", ")}.
              </li>
            ) : (
              <li>{spelernaam(een)} staat in geen team van een lopend seizoen.</li>
            )
          ) : (
            <li>De teamlidmaatschappen in het actieve seizoen en een seizoen in voorbereiding vervallen.</li>
          )}
          <li>
            {gevolgen.data
              ? `De gegevens worden geanonimiseerd op ${datumLang(gevolgen.data.bewaartermijnTot)} (bewaartermijn van de club).`
              : "Na de bewaartermijn van de club worden de gegevens geanonimiseerd."}
          </li>
          <li>Terugzetten naar actief kan tot die datum.</li>
        </ul>
      </div>
    </Venster>
  );
}
