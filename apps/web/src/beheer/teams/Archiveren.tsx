/**
 * Team archiveren (S12, ook vanuit het rijmenu van S11): een venster met de gevolgen. Spelers worden
 * Zonder team, de staf verliest de rol, vaste trainingen komen vrij en open uitnodigingen vervallen.
 */
import { TEAMROL_LABEL, type archiverenGevolgen, type TeamDetail } from "@langshetveld/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { IconCalendarOff, IconHistory, IconUserOff, IconUsers } from "@tabler/icons-react";
import type { z } from "zod";
import { api } from "../../api/client";
import { ICOON } from "../../componenten/formulier";
import { SkeletBlok } from "../../componenten/skelet";
import { useToast } from "../../componenten/toast";
import { Venster } from "../../componenten/venster";
import { useClubpad, useMeldFout } from "../gegevens";
import { useTeam, useTeamBijgewerkt } from "./gegevens";
import { dagnaam, volledigeNaam } from "./regels";

type Gevolgen = z.infer<typeof archiverenGevolgen>;

const meervoud = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`;

function opsomming(delen: string[]): string {
  return delen.length <= 1 ? (delen[0] ?? "") : `${delen.slice(0, -1).join(", ")} en ${delen.at(-1)}`;
}

/** De regels in het venster, uit de gevolgen van de API en de namen uit het teamdetail. */
export function gevolgregels(g: Gevolgen, team: TeamDetail | undefined): { icoon: "spelers" | "staf" | "training" | "historie"; tekst: string }[] {
  const regels: { icoon: "spelers" | "staf" | "training" | "historie"; tekst: string }[] = [];
  if (g.spelersZonderTeam > 0) regels.push({ icoon: "spelers", tekst: `${meervoud(g.spelersZonderTeam, "speler wordt", "spelers worden")} Zonder team. Ze blijven speler van de club.` });
  if (g.invallers > 0) regels.push({ icoon: "spelers", tekst: `${meervoud(g.invallers, "invaller valt", "invallers vallen")} hier niet meer in; ze blijven in hun eigen team.` });
  const actief = team?.staf.filter((s) => s.status === "actief") ?? [];
  const open = team?.staf.filter((s) => s.status !== "actief") ?? [];
  if (g.stafrollen > 0) {
    const namen = actief.map((s) => `${volledigeNaam(s)} (${TEAMROL_LABEL[s.rol].toLowerCase()})`);
    let tekst = namen.length ? `De staf verliest de rol bij dit team: ${opsomming(namen)}.` : `${meervoud(g.stafrollen, "stafrol vervalt", "stafrollen vervallen")}.`;
    if (g.uitnodigingen > 0) {
      tekst += open.length
        ? ` ${g.uitnodigingen === 1 ? "De uitnodiging" : "De uitnodigingen"} voor ${opsomming(open.map(volledigeNaam))} ${g.uitnodigingen === 1 ? "vervalt" : "vervallen"}.`
        : ` ${meervoud(g.uitnodigingen, "uitnodiging vervalt", "uitnodigingen vervallen")}.`;
    }
    regels.push({ icoon: "staf", tekst });
  }
  if (g.trainingen > 0) {
    const t = team?.trainingen ?? [];
    const tekst =
      t.length === 1 && t[0]!.veldnaam
        ? `De vaste training op ${dagnaam(t[0]!.dag).toLowerCase()} komt vrij op ${t[0]!.veldnaam}.`
        : `${meervoud(g.trainingen, "vaste training komt", "vaste trainingen komen")} vrij op ${g.trainingen === 1 ? "het veld" : "de velden"}.`;
    regels.push({ icoon: "training", tekst });
  }
  regels.push({ icoon: "historie", tekst: "Alle historie blijft bewaard. Herstellen kan via Teams › Gearchiveerd." });
  return regels;
}

const ICONEN = { spelers: IconUsers, staf: IconUserOff, training: IconCalendarOff, historie: IconHistory } as const;

export function Archiveren({ teamId, bijSluiten, kicker }: { teamId: string; bijSluiten: () => void; kicker: string }) {
  const { pad, clubId } = useClubpad();
  const toast = useToast();
  const team = useTeam(teamId);
  const bijgewerkt = useTeamBijgewerkt();
  const meld = useMeldFout(["team", clubId, teamId]);
  const gevolgen = useQuery({ queryKey: ["archiveren", clubId, teamId], queryFn: () => api<Gevolgen>(pad(`/teams/${teamId}/archiveren`)), gcTime: 0 });
  const archiveren = useMutation({
    mutationFn: () => api<TeamDetail>(pad(`/teams/${teamId}/archiveren`), { body: { versie: team.data!.versie } }),
    onSuccess: (t) => {
      bijgewerkt(t);
      toast(`${t.naam} gearchiveerd`);
      bijSluiten();
    },
    onError: meld,
  });
  const naam = team.data?.naam ?? "Team";
  return (
    <Venster
      kicker={kicker}
      titel={`${naam} archiveren?`}
      bijSluiten={bijSluiten}
      voet={
        <>
          <button type="button" className="lhv-knop lhv-knop--secundair" onClick={bijSluiten}>
            Annuleren
          </button>
          <button
            type="button"
            className="lhv-knop lhv-knop--gevaar"
            disabled={!team.data || !gevolgen.data || archiveren.isPending}
            onClick={() => archiveren.mutate()}
          >
            Team archiveren
          </button>
        </>
      }
    >
      {gevolgen.data && team.data ? (
        <ul className="lhv-gevolgen">
          {gevolgregels(gevolgen.data, team.data).map((r) => {
            const Icoon = ICONEN[r.icoon];
            return (
              <li key={r.tekst}>
                <Icoon {...ICOON} />
                <span>{r.tekst}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <SkeletBlok regels={3} />
      )}
    </Venster>
  );
}
