/**
 * Spelers in een team zetten, eruit halen en hun type of rugnummer wijzigen (5.2): één speler direct, meer spelers
 * als voorstel. Beide gebruiken dezelfde functie, op de regels van S12 en S25.
 */
import { leeftijdscategorie, LIDMAATSCHAP_TYPE, RUGNUMMER_MAX, RUGNUMMER_MIN, AI_VOORSTEL_MAX, spelerPastBijTeam } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { haalUitTeam, voegSpelersToe, wijzigSelectiespeler } from "../../api/club/selectie.js";
import { leesSpelers, type Spelerrij } from "../../api/club/spelers.js";
import { teamVoorWijzigen, type Teamrij } from "../../api/club/teamdetail.js";
import { ApiFout, veldFout } from "../../api/fout.js";
import type { Seizoen } from "../../api/seizoen.js";
import { lijstParam } from "../../api/sqlhulp.js";
import { naamVan } from "../../api/teamnaam.js";
import { versieVan } from "../../api/versie.js";
import { invoerId, naamUit } from "../handeling.js";
import { wijziging, type Regel, type Resultaat, type Uitvoering } from "../wijziging.js";

type Type = (typeof LIDMAATSCHAP_TYPE)[number];
type Indeling = { speler: string; team: string } & (
  | { actie: "zetten"; type: Type; rugnummer: number | null; huidigVastTeam: string | null }
  | { actie: "wijzigen"; type?: Type; rugnummer?: number | null; versie: string }
  | { actie: "eruit" }
);

export const spelerobject = (s: Pick<Spelerrij, "id" | "voornaam" | "tussenvoegsel" | "achternaam">) => ({ soort: "speler" as const, id: s.id, naam: naamUit(s) });
export const spelertoelichting = (s: Pick<Spelerrij, "geboortejaar">, z: Seizoen) => `${s.geboortejaar} · ${leeftijdscategorie(s.geboortejaar, z.naam)}`;
export const lidtekst = (l: { type: Type; rugnummer: number | null }) => `${l.type === "vast" ? "Vaste selectie" : "Invaller"}${l.rugnummer === null ? "" : ` · nr. ${l.rugnummer}`}`;

export function pastNiet(s: Spelerrij, team: Pick<Teamrij, "categorie" | "leeftijdsklasse">, teamnaam: string, z: Seizoen): Regel["letOp"] {
  if (spelerPastBijTeam(s, team, z.naam)) return null;
  const lc = leeftijdscategorie(s.geboortejaar, z.naam);
  const jeugd = team.leeftijdsklasse !== null && lc !== `O${team.leeftijdsklasse}`;
  return { label: "Past niet", tekst: jeugd ? `${lc} in een O${team.leeftijdsklasse}-team` : `Past niet bij ${teamnaam}` };
}

/** "sinds 15:02", of "sinds 22 december". */
function sinds(t: Date): string {
  const op = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam", ...o });
  const dag: Intl.DateTimeFormatOptions = { day: "numeric", month: "long" };
  return `sinds ${op(t, dag) === op(new Date(), dag) ? op(t, { hour: "2-digit", minute: "2-digit" }) : op(t, dag)}`;
}

const aantalSpelers = (n: number) => `${n} ${n === 1 ? "speler" : "spelers"}`;

function titelVan(items: Indeling[]): string {
  const n = items.length;
  const soorten = new Set(items.map((i) => i.actie));
  if (soorten.size > 1) return `${n} wijzigingen in teams`;
  if (soorten.has("zetten")) return `${aantalSpelers(n)} in een team zetten`;
  if (soorten.has("eruit")) return `${aantalSpelers(n)} uit ${n === 1 ? "het" : "hun"} team halen`;
  return `Type of rugnummer van ${aantalSpelers(n)} wijzigen`;
}

async function deelIn({ db, b }: Uitvoering, items: Indeling[]): Promise<Resultaat> {
  const dubbel = items.findIndex((x, i) => items.findIndex((y) => y.speler === x.speler) !== i);
  if (dubbel >= 0) throw veldFout(`wijzigingen.${dubbel}.speler`, "bestaat_al", "Deze speler staat er twee keer in");
  const teams = new Map<string, { team: Teamrij; seizoen: Seizoen; naam: string }>();
  // Vaste volgorde, zodat twee wijzigingen tegelijk niet op elkaar wachten.
  for (const id of [...new Set(items.map((x) => x.team))].sort()) {
    const t = await teamVoorWijzigen(db, b, id).catch((f: unknown) => {
      if (f instanceof ApiFout && f.status === 404) throw veldFout(`wijzigingen.${items.findIndex((x) => x.team === id)}.team`, "onbekend", "Dit team bestaat niet (meer)");
      throw f;
    });
    teams.set(id, { ...t, naam: naamVan(t.team) });
  }
  const seizoen = [...teams.values()][0]!.seizoen;
  const ander = items.findIndex((x) => teams.get(x.team)!.seizoen.id !== seizoen.id);
  if (ander >= 0) throw veldFout(`wijzigingen.${ander}.team`, "ongeldige_keuze", "Alle teams horen bij hetzelfde seizoen");

  const ids = items.map((x) => x.speler);
  const spelers = new Map((await leesSpelers(db, b, seizoen, sql`sp.id = any(${lijstParam(ids, "uuid")})`, true)).map((s) => [s.id, s]));
  const leden = await db.execute<{ speler_id: string; team_id: string; versie: string; sinds: Date }>(sql`
    select speler_id, team_id, ${versieVan(sql`gewijzigd_op`)} as versie, aangemaakt_op as sinds from teamlidmaatschap
    where speler_id = any(${lijstParam(ids, "uuid")}) and seizoen_id = ${seizoen.id}::uuid and beeindigd_op is null`);
  const lid = (speler: string, team: string) => leden.rows.find((l) => l.speler_id === speler && l.team_id === team);

  // MCP-GEB-06: klopt het beeld van de AI-app nog? Per speler, zodat S37 kan tonen waar het misgaat.
  const regels: { index: number; tekst: string }[] = [];
  items.forEach((x, index) => {
    const s = spelers.get(x.speler);
    const doel = teams.get(x.team)!;
    const afwijking = (): string | null => {
      if (!s || s.status === "geanonimiseerd") return "Bestaat niet (meer)";
      if (s.status !== "actief") return "Is niet (meer) actief";
      const eigen = lid(x.speler, x.team);
      if (x.actie !== "zetten") {
        if (!eigen) return `Zit niet (meer) in ${doel.naam}`;
        return x.actie === "wijzigen" && eigen.versie !== x.versie ? `Is intussen gewijzigd in ${doel.naam}` : null;
      }
      const vast = s.teams.find((t) => t.type === "vast");
      if (eigen) return `Zit ${sinds(new Date(eigen.sinds))} in ${doel.naam}`;
      if ((vast?.teamId ?? null) === x.huidigVastTeam) return null;
      return vast ? `Zit ${sinds(new Date(lid(x.speler, vast.teamId)!.sinds))} in ${naamVan(vast)}` : "Zit niet (meer) vast in een team";
    };
    const tekst = afwijking();
    if (tekst) regels.push({ index, tekst });
  });
  if (regels.length) throw new ApiFout(409, "gewijzigd_door_ander", { melding: "De gegevens zijn anders dan in deze aanroep. Er is niets gewijzigd.", regels });

  const uit: Regel[] = items.map((x) => {
    const s = spelers.get(x.speler)!;
    const doel = teams.get(x.team)!;
    const vast = s.teams.find((t) => t.type === "vast");
    const eigen = s.teams.find((t) => t.teamId === x.team);
    const stand = (naam: string, l: { type: Type; rugnummer: number | null }) => ({ tekst: naam, sub: lidtekst(l) });
    const zonder = { tekst: "Zonder team", sub: null };
    const basis = { object: spelerobject(s), toelichting: spelertoelichting(s, seizoen), veld: "Team", letOp: null };
    if (x.actie === "eruit") return { ...basis, nu: stand(doel.naam, eigen!), wordt: eigen!.type === "vast" ? zonder : { tekst: `Niet meer in ${doel.naam}`, sub: null } };
    const letOp = (type: Type) => (type === "vast" ? pastNiet(s, doel.team, doel.naam, seizoen) : null);
    if (x.actie === "zetten") {
      const nu = x.type === "invaller" ? { tekst: `Niet in ${doel.naam}`, sub: null } : vast ? stand(naamVan(vast), vast) : zonder;
      return { ...basis, nu, wordt: stand(doel.naam, x), letOp: letOp(x.type) };
    }
    const nieuw = { type: x.type ?? eigen!.type, rugnummer: x.rugnummer !== undefined ? x.rugnummer : eigen!.rugnummer };
    const verhuist = nieuw.type === "vast" && eigen!.type === "invaller" && vast ? { label: "Verhuist", tekst: `Gaat uit ${naamVan(vast)}` } : null;
    return { ...basis, nu: stand(doel.naam, eigen!), wordt: stand(doel.naam, nieuw), letOp: verhuist ?? letOp(nieuw.type) };
  });

  /** Een fout van de gedeelde regels hoort bij de speler in deze aanroep. */
  const bijRegel = async (indexen: number[], werk: () => Promise<unknown>) => {
    try {
      await werk();
    } catch (f) {
      if (!(f instanceof ApiFout) || !f.extra.velden) throw f;
      const plek = (veld: string) => indexen[Number(/^spelers\.(\d+)\./.exec(veld)?.[1] ?? 0)]!;
      const velden = f.extra.velden.map((v) => ({ ...v, veld: `wijzigingen.${plek(v.veld)}.${v.veld.split(".").at(-1)}` }));
      throw new ApiFout(f.status, f.fout, { ...f.extra, velden, regels: f.extra.velden.map((v) => ({ index: plek(v.veld), tekst: v.melding })) });
    }
  };
  const per = <A extends Indeling["actie"]>(actie: A) => items.flatMap((x, index) => (x.actie === actie ? [{ x: x as Extract<Indeling, { actie: A }>, index }] : []));
  // Eerst eruit en wijzigen: zo komen rugnummers vrij voor wie erbij komt.
  for (const id of teams.keys()) {
    const weg = per("eruit").filter((r) => r.x.team === id);
    if (weg.length) await bijRegel(weg.map((r) => r.index), () => haalUitTeam(db, b, id, weg.map((r) => r.x.speler)));
  }
  for (const { x, index } of per("wijzigen")) {
    await bijRegel([index], () => wijzigSelectiespeler(db, b, x.team, x.speler, { versie: x.versie, type: x.type, rugnummer: x.rugnummer }));
  }
  for (const [id, t] of teams) {
    const erbij = per("zetten").filter((r) => r.x.team === id);
    if (!erbij.length) continue;
    await bijRegel(erbij.map((r) => r.index), () =>
      voegSpelersToe(db, b, t.team, t.seizoen, erbij.map(({ x }) => ({ spelerId: x.speler, type: x.type, rugnummer: x.rugnummer }))),
    );
  }

  const telling = (actie: Indeling["actie"], woord: string) =>
    [...teams].flatMap(([id, t]) => {
      const n = items.filter((x) => x.actie === actie && x.team === id).length;
      return n ? [`${n} ${woord} ${t.naam}`] : [];
    });
  const nieuw = items.length === 1 ? await db.execute<{ versie: string }>(sql`
    select ${versieVan(sql`gewijzigd_op`)} as versie from teamlidmaatschap
    where speler_id = ${ids[0]}::uuid and team_id = ${items[0]!.team}::uuid and beeindigd_op is null`) : null;
  return {
    titel: titelVan(items),
    seizoen,
    kenmerken: [[...telling("zetten", "naar"), ...telling("eruit", "uit"), ...telling("wijzigen", "in")].join(" · ")],
    regels: uit.filter((r) => JSON.stringify(r.nu) !== JSON.stringify(r.wordt)),
    pad: `/beheer/spelers/${ids[0]}`,
    links: [...teams].map(([id, t]) => ({ naam: t.naam, pad: `/beheer/teams/${id}/selectie` })),
    versie: nieuw?.rows[0]?.versie ?? null,
    spelerIds: ids,
  };
}

const speler = invoerId("Id van de speler (uit spelers_zoeken of team_bekijken).");
const team = invoerId("Id van het team (uit teams_lijst). Een team hoort bij één seizoen.");
const type = z.enum(LIDMAATSCHAP_TYPE).describe("vast (een speler heeft één vast team) of invaller.");
const rugnummer = z.number().int().min(RUGNUMMER_MIN).max(RUGNUMMER_MAX).nullable();
const huidigVastTeam = z
  .uuid("Gebruik een id uit een eerder antwoord")
  .nullable()
  .describe("Het vaste team waar de speler volgens jouw laatste gegevens nu in zit, of null als hij geen vast team heeft. Klopt dit niet meer, dan wordt er niets gewijzigd.");
const versieLid = z.string().min(1).describe("De versie van de speler in dit team, uit team_bekijken.");

export const spelerInTeamZetten = wijziging({
  werking: "direct",
  naam: "speler_in_team_zetten",
  titel: "Speler in een team zetten",
  beschrijving:
    "Zet één speler in een team, vast of als invaller. Een speler die al ergens anders vast speelt, verhuist dan naar dit team. Gaat het om meer spelers, gebruik dan voorstel_teamindeling.",
  actie: "speler.koppelen",
  invoer: { speler, team, type: type.default("vast"), rugnummer: rugnummer.default(null), huidigVastTeam },
  voer: (o, p) => deelIn(o, [{ ...p, actie: "zetten" }]),
});

export const spelerInTeamWijzigen = wijziging({
  werking: "direct",
  naam: "speler_in_team_wijzigen",
  titel: "Type of rugnummer wijzigen",
  beschrijving: "Wijzigt van één speler in een team het type (vast of invaller) of het rugnummer. Gaat het om meer spelers, gebruik dan voorstel_teamindeling.",
  actie: "speler.koppelen",
  invoer: { speler, team, versie: versieLid, type: type.optional(), rugnummer: rugnummer.optional().describe("null haalt het rugnummer weg.") },
  voer: (o, p) => deelIn(o, [{ ...p, actie: "wijzigen" }]),
});

export const spelerUitTeamHalen = wijziging({
  werking: "direct",
  naam: "speler_uit_team_halen",
  titel: "Speler uit een team halen",
  beschrijving: "Haalt één speler uit een team. Hij blijft speler van de club. Gaat het om meer spelers, gebruik dan voorstel_teamindeling.",
  actie: "speler.koppelen",
  invoer: { speler, team },
  voer: (o, p) => deelIn(o, [{ ...p, actie: "eruit" }]),
});

export const voorstelTeamindeling = wijziging({
  werking: "voorstel",
  naam: "voorstel_teamindeling",
  titel: "Teamindeling voorstellen",
  beschrijving: `Maakt één voorstel om meer spelers in een team te zetten, eruit te halen of hun type of rugnummer te wijzigen, hoogstens ${AI_VOORSTEL_MAX} spelers in één seizoen. Er verandert niets tot een clubbeheerder het goedkeurt.`,
  actie: "speler.koppelen",
  invoer: {
    wijzigingen: z
      .array(
        z.discriminatedUnion("actie", [
          z.strictObject({ actie: z.literal("zetten"), speler, team, type: type.default("vast"), rugnummer: rugnummer.default(null), huidigVastTeam }),
          z.strictObject({ actie: z.literal("wijzigen"), speler, team, versie: versieLid, type: type.optional(), rugnummer: rugnummer.optional() }),
          z.strictObject({ actie: z.literal("eruit"), speler, team }),
        ]),
      )
      .min(1)
      .max(AI_VOORSTEL_MAX, `Een voorstel bevat hoogstens ${AI_VOORSTEL_MAX} wijzigingen`),
  },
  voer: (o, p) => deelIn(o, p.wijzigingen),
});
