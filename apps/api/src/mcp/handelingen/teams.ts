/** Lezen: teams, met selectie, staf en vaste trainingen, en de accommodaties. */
import { deelveldletters, TEAMROL_LABEL } from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { bezettingVan, leesAccommodaties, leesVelden } from "../../api/club/accommodaties.js";
import { detailVan, leesTeam, leesTeams, overzichtVan } from "../../api/club/teamdetail.js";
import { kiesSeizoen } from "../../api/seizoen.js";
import {
  beschikbaarVan,
  deelVan,
  handeling,
  invoerDeel,
  invoerId,
  invoerSeizoen,
  naamUit,
  seizoenVan,
  uitBeschikbaar,
  uitDeel,
  uitSeizoen,
  uitVersie,
  uitVerwijzing,
} from "../handeling.js";

/** Dag van de week, 1 = maandag. */
export const DAG = ["", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"];

const uitTeam = z.strictObject({
  id: z.string(),
  naam: z.string(),
  groep: z.string(),
  status: z.string(),
  niveau: z.string().nullable(),
  spelersOpVeld: z.number().int(),
  vasteSpelers: z.number().int(),
  invallers: z.number().int(),
  coaches: z.array(uitVerwijzing),
  overigeStaf: z.number().int(),
  trainingsdagen: z.array(z.string()),
  signalen: z.array(z.string()).describe("geen_coach, geen_spelers of te_weinig_spelers."),
  versie: uitVersie,
});

type Teamoverzicht = Awaited<ReturnType<typeof overzichtVan>>[number];
const stafnaam = (s: { voornaam: string | null; achternaam: string | null }) => naamUit(s) || "Voormalig staflid";
const teamVan = (t: Teamoverzicht): z.input<typeof uitTeam> => ({
  id: t.id,
  naam: t.naam,
  groep: t.groep,
  status: t.status,
  niveau: t.niveau,
  spelersOpVeld: t.spelvorm,
  vasteSpelers: t.aantalVast,
  invallers: t.aantalInvallers,
  coaches: t.coaches.map((c) => ({ id: c.staflidId, naam: stafnaam(c) })),
  overigeStaf: t.overigeStaf,
  trainingsdagen: t.trainingdagen.map((d) => DAG[d]!),
  signalen: t.signalen,
  versie: t.versie,
});

export const teamsLijst = handeling({
  naam: "teams_lijst",
  titel: "Teams",
  beschrijving: "Geeft de teams van een seizoen met aantallen, coaches, trainingsdagen en signalen. Zonder status komen alleen actieve teams terug.",
  niveau: "lezen",
  invoer: z.strictObject({
    seizoen: invoerSeizoen(),
    status: z.enum(["actief", "gearchiveerd", "alle"]).default("actief"),
    signaal: z.enum(["geen_coach", "geen_spelers", "te_weinig_spelers"]).optional(),
    ...invoerDeel,
  }),
  uitvoer: z.strictObject({ seizoen: uitSeizoen, items: z.array(uitTeam), ...uitDeel }),
  werk: async ({ db, b }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const waar: SQL[] = [sql`t.seizoen_id = ${seizoen.id}::uuid`];
    if (p.status !== "alle") waar.push(sql`t.status = ${p.status}`);
    const teams = (await overzichtVan(db, await leesTeams(db, b, sql.join(waar, sql` and `)))).filter((t) => !p.signaal || t.signalen.includes(p.signaal));
    const deel = deelVan(teams, p);
    return { antwoord: { seizoen: seizoenVan(seizoen), ...deel, items: deel.items.map(teamVan) } };
  },
});

const uitSelectiespeler = z.strictObject({
  id: z.string(),
  naam: z.string(),
  geboortejaar: z.number().int(),
  rugnummer: z.number().int().nullable(),
  posities: z.array(z.string()),
  voorkeursvoet: z.string().nullable(),
  beschikbaarheid: uitBeschikbaar,
  vastTeam: uitVerwijzing.nullable().describe("Bij een invaller: het eigen team."),
  versie: uitVersie.describe("Van deze speler in dit team; stuur mee bij speler_in_team_wijzigen."),
});

const uitTraining = z.strictObject({
  dag: z.string(),
  begintijd: z.string(),
  eindtijd: z.string(),
  veld: uitVerwijzing.nullable(),
  deelveld: z.string().nullable(),
  overlaptMet: z.array(uitVerwijzing).describe("Teams die op hetzelfde moment op hetzelfde (deel)veld trainen."),
});

export const teamBekijken = handeling({
  naam: "team_bekijken",
  titel: "Team bekijken",
  beschrijving: "Geeft één team met de selectie (vaste spelers en invallers), de staf met rollen en de vaste trainingen.",
  niveau: "lezen",
  invoer: z.strictObject({ team: invoerId("Id van het team (uit teams_lijst). Een team hoort bij één seizoen.") }),
  uitvoer: z.strictObject({
    seizoen: uitSeizoen,
    team: uitTeam,
    vasteSpelers: z.array(uitSelectiespeler),
    invallers: z.array(uitSelectiespeler),
    geanonimiseerd: z.number().int().describe("Spelers in de selectie die zijn geanonimiseerd; zij staan niet in de lijsten."),
    staf: z.array(z.strictObject({ id: z.string(), naam: z.string(), rol: z.string() })),
    trainingen: z.array(uitTraining),
  }),
  werk: async ({ db, b }, p) => {
    const team = await leesTeam(db, b, p.team);
    const seizoen = await kiesSeizoen(db, team.seizoen_id);
    const t = await detailVan(db, team, seizoen);
    type Rij = (typeof t.selectie.vast)[number];
    const metNaam = (l: Rij[]) => l.filter((s) => s.voornaam !== null);
    const spelerVan = (s: Rij): z.input<typeof uitSelectiespeler> => ({
      id: s.spelerId,
      naam: naamUit(s),
      geboortejaar: s.geboortejaar,
      rugnummer: s.rugnummer,
      posities: s.voorkeursposities,
      voorkeursvoet: s.voorkeursvoet,
      beschikbaarheid: beschikbaarVan(s.onbeschikbaar),
      vastTeam: s.vastTeam ? { id: s.vastTeam.id, naam: s.vastTeam.naam } : null,
      versie: s.versie,
    });
    const vast = metNaam(t.selectie.vast);
    const invallers = metNaam(t.selectie.invallers);
    const spelers = vast.length + invallers.length;
    return {
      antwoord: {
        seizoen: seizoenVan(seizoen),
        team: teamVan(t),
        vasteSpelers: vast.map(spelerVan),
        invallers: invallers.map(spelerVan),
        geanonimiseerd: t.selectie.vast.length + t.selectie.invallers.length - spelers,
        staf: t.staf.map((s) => ({ id: s.staflidId, naam: stafnaam(s), rol: TEAMROL_LABEL[s.rol] })),
        trainingen: t.trainingen.map((x) => ({
          dag: DAG[x.dag]!,
          begintijd: x.begintijd,
          eindtijd: x.eindtijd,
          veld: x.veldId ? { id: x.veldId, naam: x.veldnaam! } : null,
          deelveld: x.deelveld,
          overlaptMet: x.conflicten.map((c) => ({ id: c.id, naam: c.naam })),
        })),
      },
      gelezen: { onderdeel: "Selectie", filters: [`seizoen ${seizoen.naam}`], spelers, object: { type: "team", id: t.id, naam: t.naam } },
    };
  },
});

export const accommodatiesLijst = handeling({
  naam: "accommodaties_lijst",
  titel: "Accommodaties en velden",
  beschrijving: "Geeft de accommodaties met adres en velden: ondergrond, afmeting, verlichting en deelvelden.",
  niveau: "lezen",
  invoer: z.strictObject({}),
  uitvoer: z.strictObject({
    items: z.array(
      z.strictObject({
        id: z.string(),
        naam: z.string(),
        adres: z.string().nullable(),
        status: z.string(),
        versie: uitVersie,
        velden: z.array(
          z.strictObject({
            id: z.string(),
            naam: z.string(),
            ondergrond: z.string(),
            afmeting: z.string(),
            verlichting: z.boolean(),
            deelvelden: z.array(z.string()),
            versie: uitVersie,
          }),
        ),
      }),
    ),
  }),
  werk: async ({ db }) => {
    const velden = await leesVelden(db);
    return {
      antwoord: {
        items: (await leesAccommodaties(db)).map((a) => ({
          id: a.id,
          naam: a.naam,
          adres: [[a.straat, a.huisnummer].filter(Boolean).join(" "), [a.postcode, a.plaats].filter(Boolean).join(" ")].filter(Boolean).join(", ") || null,
          status: a.status,
          versie: a.versie,
          velden: velden
            .filter((v) => v.accommodatieId === a.id)
            .map((v) => ({ id: v.id, naam: v.naam, ondergrond: v.ondergrond, afmeting: v.afmeting, verlichting: v.verlichting, deelvelden: [...deelveldletters(v.opdeling)], versie: v.versie })),
        })),
      },
    };
  },
});

export const veldbezetting = handeling({
  naam: "veldbezetting",
  titel: "Veldbezetting",
  beschrijving: "Geeft het weekrooster van een accommodatie uit de vaste trainingen: welk team wanneer op welk (deel)veld traint, en waar trainingen overlappen.",
  niveau: "lezen",
  invoer: z.strictObject({ accommodatie: invoerId("Id van de accommodatie (uit accommodaties_lijst)."), seizoen: invoerSeizoen() }),
  uitvoer: z.strictObject({
    seizoen: uitSeizoen,
    trainingen: z.array(
      z.strictObject({
        dag: z.string(),
        begintijd: z.string(),
        eindtijd: z.string(),
        veld: uitVerwijzing,
        deelveld: z.string().nullable(),
        team: uitVerwijzing,
        overlapt: z.boolean(),
      }),
    ),
  }),
  werk: async ({ db }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const r = await bezettingVan(db, p.accommodatie, seizoen);
    const veldnaam = new Map(r.velden.map((v) => [v.id, v.naam]));
    return {
      antwoord: {
        seizoen: seizoenVan(seizoen),
        trainingen: r.blokken.map((x) => ({
          dag: DAG[x.dag]!,
          begintijd: x.begintijd,
          eindtijd: x.eindtijd,
          veld: { id: x.veldId, naam: veldnaam.get(x.veldId)! },
          deelveld: x.deelveld,
          team: { id: x.teamId, naam: x.teamnaam },
          overlapt: x.conflict,
        })),
      },
    };
  },
});
