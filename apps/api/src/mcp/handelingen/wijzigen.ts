/** Bewerken (5.2): spelers, teams, vaste trainingen en accommodaties, op de regels van de API (MCP-GEB-01). */
import {
  accommodatieAanmaken,
  accommodatieWijzigen,
  AI_VOORSTEL_MAX,
  DEELVELD,
  spelerAanmaken,
  spelerWijzigen,
  teamAanmaken,
  teamWijzigen,
  trainingenOpslaan,
  veldAanmaken,
  veldWijzigen,
  vertrekken,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { z } from "zod";
import {
  leesAccommodaties,
  leesVelden,
  maakAccommodatie,
  maakVeld,
  wijzigAccommodatie,
  wijzigVeld,
} from "../../api/club/accommodaties.js";
import { eenSpeler, rijVan, voegSpelerToe, wijzigSpeler, zetTerug, zetVertrokken } from "../../api/club/spelers.js";
import { actueelDetail, leesTeam } from "../../api/club/teamdetail.js";
import { archiveerTeam, herstelTeam, maakTeam, wijzigTeam, zetTrainingen } from "../../api/club/teams.js";
import { ApiFout, nietGevonden } from "../../api/fout.js";
import type { Seizoen } from "../../api/seizoen.js";
import { naamVan } from "../../api/teamnaam.js";
import type { Wijziging } from "../../api/versie.js";
import { invoerId, invoerSeizoen } from "../handeling.js";
import { NIEUW, pas, wijziging, type Regel, type Resultaat, type Uitvoering } from "../wijziging.js";
import { spelerInTeamWijzigen, spelerInTeamZetten, spelerobject, spelertoelichting, spelerUitTeamHalen, voorstelTeamindeling } from "./indeling.js";
import { DAG } from "./teams.js";

const versie = (bron: string) => z.string().min(1).describe(`De versie uit ${bron}. Heeft iemand anders intussen iets gewijzigd, dan wordt er niets opgeslagen.`);
/** Bij een andere versie volgt een fout; de actuele gegevens haalt de AI-app zelf op, volgens 5.3. */
const zonderDetails = async () => null;

// --- Weergave van velden --------------------------------------------------------------------------------

const VELD: Record<string, string> = {
  voorkeursposities: "Posities",
  timeOut: "Time-out",
  minutenPerPeriode: "Minuten per periode",
  spelvorm: "Spelers op het veld",
  maxWissels: "Hoogstens zoveel wissels",
  spelvormAfwijkend: "Afwijkend van de club",
};
const veldnaam = (v: string) => VELD[v] ?? v.charAt(0).toUpperCase() + v.slice(1).replace(/[A-Z]/g, (x) => ` ${x.toLowerCase()}`);
const waarde = (w: unknown): string => {
  if (w === null || w === undefined || w === "") return "Leeg";
  if (typeof w === "boolean") return w ? "Ja" : "Nee";
  if (Array.isArray(w)) return w.length ? w.map(waarde).join(", ") : "Leeg";
  return String(w).replaceAll("_", " ");
};
const stand = (tekst: string, sub: string | null = null) => ({ tekst, sub });
const veldregels = (object: Regel["object"], toelichting: string | null, wijzigingen: Wijziging[]): Regel[] =>
  wijzigingen.map((w) => ({ object, toelichting, veld: veldnaam(w.veld), nu: stand(waarde(w.oud)), wordt: stand(waarde(w.nieuw)), letOp: null }));
const samen = (...delen: (string | null | undefined | false)[]) => delen.filter(Boolean).join(" · ") || null;

// --- Spelers ----------------------------------------------------------------------------------------------

const s = spelerAanmaken.shape;
const w = spelerWijzigen.shape;
const POSITIES = "Voorkeursposities, de belangrijkste eerst.";

const spelerToevoegen = wijziging({
  werking: "direct",
  naam: "speler_toevoegen",
  titel: "Speler toevoegen",
  beschrijving:
    "Voegt één speler toe, zonder team. Zet hem daarna in een team met speler_in_team_zetten. Bestaat er al een speler met dezelfde naam en hetzelfde geboortejaar, dan komt er een melding: vraag de gebruiker of het echt een andere speler is en stuur dan pas dubbelBevestigd mee.",
  actie: "speler.aanmaken",
  invoer: {
    voornaam: s.voornaam,
    tussenvoegsel: s.tussenvoegsel,
    achternaam: s.achternaam,
    geboortejaar: s.geboortejaar,
    geslacht: s.geslacht,
    voorkeursvoet: s.voorkeursvoet,
    posities: s.voorkeursposities.describe(POSITIES),
    dubbelBevestigd: s.dubbelBevestigd,
  },
  voer: async ({ db, b }, { posities, ...p }) => {
    const { id, seizoen } = await voegSpelerToe(db, b, pas(spelerAanmaken, { ...p, voorkeursposities: posities }));
    const n = await eenSpeler(db, b, seizoen, id);
    return {
      titel: "Speler toevoegen",
      seizoen,
      kenmerken: [],
      regels: [
        {
          object: spelerobject(n),
          toelichting: spelertoelichting(n, seizoen),
          veld: "Speler",
          nu: NIEUW,
          wordt: stand("Nieuwe speler", samen(n.geslacht && waarde(n.geslacht), n.voorkeursvoet && `voorkeursvoet ${n.voorkeursvoet}`, n.voorkeursposities.length > 0 && waarde(n.voorkeursposities))),
          letOp: null,
        },
      ],
      pad: `/beheer/spelers/${id}`,
      links: [{ naam: "speler", pad: `/beheer/spelers/${id}` }],
      versie: n.versie,
      spelerIds: [id],
    };
  },
});

const spelerWijzig = wijziging({
  werking: "direct",
  naam: "speler_wijzigen",
  titel: "Speler wijzigen",
  beschrijving:
    "Wijzigt naam, geboortejaar, geslacht, voorkeursvoet of posities van één speler. Stuur alleen de velden mee die veranderen. Contactpersonen, KNVB-relatienummer, foto en beschikbaarheid zijn alleen in de beheermodule te wijzigen.",
  actie: "speler.wijzigen",
  invoer: {
    speler: invoerId("Id van de speler (uit spelers_zoeken)."),
    versie: versie("spelers_zoeken of speler_bekijken"),
    voornaam: w.voornaam,
    tussenvoegsel: w.tussenvoegsel,
    achternaam: w.achternaam,
    geboortejaar: w.geboortejaar,
    geslacht: w.geslacht,
    voorkeursvoet: w.voorkeursvoet,
    posities: w.voorkeursposities.describe(`${POSITIES} Vervangt alle posities.`),
  },
  voer: async ({ db, b }, { speler, posities, ...p }) => {
    const { seizoen, wijzigingen } = await wijzigSpeler(db, b, speler, pas(spelerWijzigen, { ...p, voorkeursposities: posities }), zonderDetails);
    const n = await eenSpeler(db, b, seizoen, speler);
    const nieuw = rijVan(n, seizoen);
    const regels = veldregels(spelerobject(n), spelertoelichting(n, seizoen), wijzigingen);
    const jaar = regels.find((r) => r.veld === "Geboortejaar");
    if (jaar && nieuw.signalen.includes("past_niet")) jaar.letOp = { label: "Past niet", tekst: `${nieuw.leeftijdscategorie} past niet bij ${nieuw.teams[0]!.naam}` };
    return {
      titel: "Gegevens van een speler wijzigen",
      seizoen,
      kenmerken: [],
      regels,
      pad: `/beheer/spelers/${speler}`,
      links: [{ naam: "speler", pad: `/beheer/spelers/${speler}` }],
      versie: n.versie,
      spelerIds: [speler],
    };
  },
});

const spelersMetVersie = z
  .array(z.strictObject({ speler: invoerId("Id van de speler (uit spelers_zoeken)."), versie: versie("spelers_zoeken of speler_bekijken") }))
  .min(1)
  .max(AI_VOORSTEL_MAX, `Een voorstel bevat hoogstens ${AI_VOORSTEL_MAX} wijzigingen`);

/** Eén regel per speler; een fout hoort bij de speler in de aanroep (S37, Verouderd). */
async function perSpeler(
  { db, b }: Uitvoering,
  spelers: { speler: string; versie: string }[],
  werk: (p: { speler: string; versie: string }) => Promise<{ oud: Parameters<typeof rijVan>[0]; seizoen: Seizoen }>,
  regel: (oud: ReturnType<typeof rijVan>) => Pick<Regel, "nu" | "wordt">,
  titel: string,
  kenmerken: string[],
): Promise<Resultaat> {
  const regels: Regel[] = [];
  let seizoen: Seizoen | null = null;
  let laatste: string | null = null;
  for (const [index, p] of spelers.entries()) {
    try {
      const r = await werk(p);
      seizoen = r.seizoen;
      regels.push({ object: spelerobject(r.oud), toelichting: spelertoelichting(r.oud, r.seizoen), veld: "Status", ...regel(rijVan(r.oud, r.seizoen)), letOp: null });
      if (spelers.length === 1) laatste = (await eenSpeler(db, b, r.seizoen, p.speler)).versie;
    } catch (f) {
      if (!(f instanceof ApiFout)) throw f;
      const tekst = f.fout === "gewijzigd_door_ander" ? "Is intussen gewijzigd" : f.status === 404 ? "Bestaat niet (meer)" : f.message;
      throw new ApiFout(409, "gewijzigd_door_ander", { melding: "De gegevens zijn anders dan in deze aanroep. Er is niets gewijzigd.", regels: [{ index, tekst }] });
    }
  }
  const n = spelers.length;
  return {
    titel: `${n} ${n === 1 ? "speler" : "spelers"} ${titel}`,
    seizoen,
    kenmerken,
    regels,
    pad: `/beheer/spelers/${spelers[0]!.speler}`,
    links: n === 1 ? [{ naam: "speler", pad: `/beheer/spelers/${spelers[0]!.speler}` }] : [],
    versie: laatste,
    spelerIds: spelers.map((p) => p.speler),
  };
}

const datumTekst = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("nl-NL", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });

const voorstelVertrokken = wijziging({
  werking: "voorstel",
  naam: "voorstel_spelers_vertrokken",
  titel: "Spelers op vertrokken zetten, voorstellen",
  beschrijving:
    "Maakt een voorstel om één of meer spelers op vertrokken te zetten. Zij gaan dan uit hun teams en de bewaartermijn van hun gegevens start. Er verandert niets tot een clubbeheerder het goedkeurt.",
  actie: "speler.vertrekken",
  invoer: { spelers: spelersMetVersie, vertrekdatum: vertrekken.shape.vertrekdatum.describe("Datum van vertrek, als JJJJ-MM-DD.") },
  voer: (o, p) =>
    perSpeler(
      o,
      p.spelers,
      (x) => zetVertrokken(o.db, o.b, x.speler, { versie: x.versie, vertrekdatum: p.vertrekdatum }, zonderDetails),
      (oud) => ({ nu: stand("Actief", oud.teams.map((t) => t.naam).join(", ") || "Zonder team"), wordt: stand("Vertrokken", "Zonder team") }),
      "op vertrokken zetten",
      [`Vertrekdatum ${datumTekst(p.vertrekdatum)}`],
    ),
});

const voorstelTerugzetten = wijziging({
  werking: "voorstel",
  naam: "voorstel_spelers_terugzetten",
  titel: "Vertrokken spelers terugzetten, voorstellen",
  beschrijving: "Maakt een voorstel om één of meer vertrokken spelers weer actief te maken. Zij hebben dan nog geen team. Er verandert niets tot een clubbeheerder het goedkeurt.",
  actie: "speler.vertrekken",
  invoer: { spelers: spelersMetVersie },
  voer: (o, p) =>
    perSpeler(
      o,
      p.spelers,
      (x) => zetTerug(o.db, o.b, x.speler, x.versie, zonderDetails),
      () => ({ nu: stand("Vertrokken"), wordt: stand("Actief", "Zonder team") }),
      "terugzetten",
      [],
    ),
});

// --- Teams --------------------------------------------------------------------------------------------------

const t = teamWijzigen.shape;
const teamvelden = {
  spelersOpVeld: t.spelvorm.describe("4, 6, 8, 9 of 11. Zonder dit veld gelden de spelvorm en speeltijd van de club (spelvormen_lijst)."),
  periodes: t.periodes,
  minutenPerPeriode: t.minutenPerPeriode,
  timeOut: t.timeOut,
  wisselregel: t.wisselregel,
  maxWissels: t.maxWissels,
  veldafmeting: t.veldafmeting,
};
const LEEFTIJD = "Alleen bij JO en MO, bijvoorbeeld 11 voor JO11.";
const VETERANEN = "Alleen bij veteranen: het id van de veteranencategorie (uit spelvormen_lijst).";
const teamId = invoerId("Id van het team (uit teams_lijst). Een team hoort bij één seizoen.");
const teamversie = versie("teams_lijst of team_bekijken");
const teamobject = (id: string, naam: string) => ({ soort: "team" as const, id, naam });
const teamresultaat = (id: string, naam: string, r: Pick<Resultaat, "titel" | "seizoen" | "regels" | "versie">): Resultaat => ({
  ...r,
  kenmerken: [],
  pad: `/beheer/teams/${id}`,
  links: [{ naam, pad: `/beheer/teams/${id}` }],
  spelerIds: [],
});

const teamToevoegen = wijziging({
  werking: "direct",
  naam: "team_toevoegen",
  titel: "Team toevoegen",
  beschrijving:
    "Maakt een team aan in een seizoen, zonder spelers en staf. De naam volgt uit categorie, leeftijdsklasse en volgnummer: JO, 11 en 2 geeft JO11-2. Staf koppelen kan alleen in de beheermodule.",
  actie: "team.beheren",
  invoer: {
    seizoen: invoerSeizoen(),
    categorie: teamAanmaken.shape.categorie,
    leeftijdsklasse: teamAanmaken.shape.leeftijdsklasse.describe(LEEFTIJD),
    veteranencategorie: teamAanmaken.shape.veteranencategorieId.describe(VETERANEN),
    volgnummer: teamAanmaken.shape.volgnummer,
    ...teamvelden,
    niveau: teamAanmaken.shape.niveau,
  },
  voer: async ({ db, b }, { veteranencategorie, spelersOpVeld, ...p }) => {
    const { id, naam, seizoen } = await maakTeam(db, b, pas(teamAanmaken, { ...p, veteranencategorieId: veteranencategorie, spelvorm: spelersOpVeld }));
    const n = await leesTeam(db, b, id);
    return teamresultaat(id, naam, {
      titel: `Team ${naam} toevoegen`,
      seizoen,
      regels: [
        {
          object: teamobject(id, naam),
          toelichting: null,
          veld: "Team",
          nu: NIEUW,
          wordt: stand("Nieuw team", samen(`${n.spelvorm}-tegen-${n.spelvorm}`, `${n.periodes} × ${n.minutenPerPeriode} min`, n.niveau)),
          letOp: null,
        },
      ],
      versie: n.versie,
    });
  },
});

/** Deze velden vormen samen de naam; die staat als één regel in het resultaat. */
const IN_NAAM = ["categorie", "leeftijdsklasse", "veteranencategorieId", "volgnummer"];

const teamWijzig = wijziging({
  werking: "direct",
  naam: "team_wijzigen",
  titel: "Team wijzigen",
  beschrijving:
    "Wijzigt de gegevens van één team: categorie, leeftijdsklasse, volgnummer, niveau, spelvorm en speeltijd. Stuur alleen de velden mee die veranderen. Spelers en trainingen hebben eigen handelingen; staf koppelen kan alleen in de beheermodule.",
  actie: "team.beheren",
  invoer: {
    team: teamId,
    versie: teamversie,
    categorie: t.categorie,
    leeftijdsklasse: t.leeftijdsklasse.describe(LEEFTIJD),
    veteranencategorie: t.veteranencategorieId.describe(VETERANEN),
    volgnummer: t.volgnummer,
    ...teamvelden,
    niveau: t.niveau,
  },
  voer: async ({ db, b }, { team, veteranencategorie, spelersOpVeld, ...p }) => {
    const { oud, seizoen, wijzigingen } = await wijzigTeam(db, b, team, pas(teamWijzigen, { ...p, veteranencategorieId: veteranencategorie, spelvorm: spelersOpVeld }));
    const n = await leesTeam(db, b, team);
    const naam = naamVan(n);
    const object = teamobject(team, naam);
    const naamregel: Wijziging[] = naamVan(oud) === naam ? [] : [{ veld: "naam", oud: naamVan(oud), nieuw: naam }];
    return teamresultaat(team, naam, {
      titel: `Team ${naamVan(oud)} wijzigen`,
      seizoen,
      regels: veldregels(object, null, [...naamregel, ...wijzigingen.filter((x) => !IN_NAAM.includes(x.veld))]),
      versie: n.versie,
    });
  },
});

type Trainingen = Awaited<ReturnType<typeof actueelDetail>>["trainingen"];
const trainingstekst = (l: Trainingen) =>
  l.length
    ? l.map((x) => [`${DAG[x.dag]} ${x.begintijd}–${x.eindtijd}`, x.veldnaam && `${x.veldnaam}${x.deelveld ? ` (deel ${x.deelveld})` : ""}`].filter(Boolean).join(", ")).join("; ")
    : "Geen vaste trainingen";

const trainingenWijzigen = wijziging({
  werking: "direct",
  naam: "team_trainingen_wijzigen",
  titel: "Vaste trainingen wijzigen",
  beschrijving:
    "Vervangt alle vaste trainingen van één team, hoogstens 5 per week. Stuur dus ook de trainingen mee die blijven (uit team_bekijken). Overlap met een ander team wordt gemeld, maar niet geweigerd.",
  actie: "team.beheren",
  invoer: {
    team: teamId,
    versie: teamversie,
    trainingen: z
      .array(
        z.strictObject({
          dag: z.enum(["maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"]),
          begintijd: z.string().describe("Als UU:MM."),
          eindtijd: z.string().describe("Als UU:MM."),
          veld: z.uuid("Gebruik een id uit een eerder antwoord").nullable().default(null).describe("Id van het veld (uit accommodaties_lijst)."),
          deelveld: z.enum(DEELVELD).nullable().default(null).describe("Alleen als het veld is opgedeeld."),
        }),
      )
      .max(5),
  },
  voer: async ({ db, b }, p) => {
    const voor = trainingstekst((await actueelDetail(db, b, p.team)).trainingen);
    const trainingen = p.trainingen.map(({ dag, veld, ...x }) => ({ ...x, dag: DAG.indexOf(dag), veldId: veld }));
    const { seizoen } = await zetTrainingen(db, b, p.team, pas(trainingenOpslaan, { versie: p.versie, trainingen }));
    const n = await actueelDetail(db, b, p.team);
    const na = trainingstekst(n.trainingen);
    const overlap = [...new Set(n.trainingen.flatMap((x) => x.conflicten.map((c) => c.naam)))];
    return teamresultaat(p.team, n.naam, {
      titel: `Vaste trainingen van ${n.naam} wijzigen`,
      seizoen,
      regels:
        voor === na
          ? []
          : [
              {
                object: teamobject(p.team, n.naam),
                toelichting: null,
                veld: "Vaste trainingen",
                nu: stand(voor),
                wordt: stand(na),
                letOp: overlap.length ? { label: "Overlap", tekst: `Zelfde veld en tijd als ${overlap.join(", ")}` } : null,
              },
            ],
      versie: n.versie,
    });
  },
});

const aantal = (n: number, een: string, meer: string) => `${n} ${n === 1 ? een : meer}`;

const voorstelArchiveren = wijziging({
  werking: "voorstel",
  naam: "voorstel_team_archiveren",
  titel: "Team archiveren, voorstellen",
  beschrijving: "Maakt een voorstel om één team te archiveren. De spelers hebben dan geen team meer, de staf geen rol en de trainingen vervallen. Er verandert niets tot een clubbeheerder het goedkeurt.",
  actie: "team.beheren",
  invoer: { team: teamId, versie: teamversie },
  voer: async ({ db, b }, p) => {
    const { team, seizoen, gevolgen: g } = await archiveerTeam(db, b, p.team, p.versie);
    const naam = naamVan(team);
    const rij = (veld: string, nu: string, wordt: string): Regel => ({ object: teamobject(team.id, naam), toelichting: null, veld, nu: stand(nu), wordt: stand(wordt), letOp: null });
    return teamresultaat(team.id, naam, {
      titel: `Team ${naam} archiveren`,
      seizoen,
      regels: [
        rij("Status", "Actief", "Gearchiveerd"),
        ...(g.spelersZonderTeam ? [rij("Vaste spelers", aantal(g.spelersZonderTeam, "speler", "spelers"), "Zonder team")] : []),
        ...(g.invallers ? [rij("Invallers", aantal(g.invallers, "invaller", "invallers"), "Niet meer in dit team")] : []),
        ...(g.stafrollen ? [rij("Staf", aantal(g.stafrollen, "rol", "rollen"), "Beëindigd")] : []),
        ...(g.trainingen ? [rij("Vaste trainingen", aantal(g.trainingen, "training", "trainingen"), "Vervallen")] : []),
        ...(g.uitnodigingen ? [rij("Uitnodigingen", aantal(g.uitnodigingen, "open uitnodiging", "open uitnodigingen"), "Vervallen")] : []),
      ],
      versie: (await leesTeam(db, b, team.id)).versie,
    });
  },
});

const voorstelHerstellen = wijziging({
  werking: "voorstel",
  naam: "voorstel_team_herstellen",
  titel: "Team herstellen, voorstellen",
  beschrijving:
    "Maakt een voorstel om één gearchiveerd team te herstellen, met de spelers en staf van toen. Spelers die intussen elders vast spelen of vertrokken zijn, komen niet terug. Er verandert niets tot een clubbeheerder het goedkeurt.",
  actie: "team.beheren",
  invoer: { team: teamId, versie: teamversie },
  voer: async ({ db, b }, p) => {
    const { team, seizoen, nietTerug } = await herstelTeam(db, b, p.team, p.versie);
    const n = await actueelDetail(db, b, team.id, seizoen);
    const spelers = n.aantalVast + n.aantalInvallers;
    const object = teamobject(team.id, n.naam);
    return teamresultaat(team.id, n.naam, {
      titel: `Team ${n.naam} herstellen`,
      seizoen,
      regels: [
        { object, toelichting: null, veld: "Status", nu: stand("Gearchiveerd"), wordt: stand("Actief"), letOp: null },
        {
          object,
          toelichting: null,
          veld: "Selectie en staf",
          nu: stand("Leeg"),
          wordt: stand(aantal(spelers, "speler terug", "spelers terug"), aantal(n.aantalStaf, "staflid terug", "stafleden terug")),
          letOp: nietTerug.length ? { label: "Niet terug", tekst: `${aantal(nietTerug.length, "speler", "spelers")} elders vast of niet actief` } : null,
        },
      ],
      versie: n.versie,
    });
  },
});

// --- Accommodaties ------------------------------------------------------------------------------------------

const PAD = "/beheer/club/accommodaties";
const plekresultaat = (r: Pick<Resultaat, "titel" | "regels" | "versie">): Resultaat => ({
  ...r,
  seizoen: null,
  kenmerken: [],
  pad: PAD,
  links: [{ naam: "Accommodaties", pad: PAD }],
  spelerIds: [],
});
const accommodatieId = invoerId("Id van de accommodatie (uit accommodaties_lijst).");
const eenPlek = async (db: Uitvoering["db"], id: string) => {
  const [a] = await leesAccommodaties(db, sql`id = ${id}::uuid`);
  if (!a) throw nietGevonden();
  return a;
};

const accommodatieToevoegen = wijziging({
  werking: "direct",
  naam: "accommodatie_toevoegen",
  titel: "Accommodatie toevoegen",
  beschrijving: "Voegt een accommodatie (sportpark) toe, met adres. Velden voeg je daarna toe met veld_toevoegen.",
  actie: "accommodatie.beheren",
  invoer: accommodatieAanmaken.shape,
  voer: async ({ db }, p) => {
    const a = await eenPlek(db, await maakAccommodatie(db, p));
    const adres = samen([a.straat, a.huisnummer].filter(Boolean).join(" "), a.postcode, a.plaats);
    return plekresultaat({
      titel: `Accommodatie ${a.naam} toevoegen`,
      regels: [{ object: { soort: "accommodatie", id: a.id, naam: a.naam }, toelichting: null, veld: "Accommodatie", nu: NIEUW, wordt: stand("Nieuwe accommodatie", adres), letOp: null }],
      versie: a.versie,
    });
  },
});

const { versie: _versieA, ...accommodatievelden } = accommodatieWijzigen.shape;
const accommodatieWijzig = wijziging({
  werking: "direct",
  naam: "accommodatie_wijzigen",
  titel: "Accommodatie wijzigen",
  beschrijving: "Wijzigt de naam of het adres van één accommodatie. Stuur alleen de velden mee die veranderen.",
  actie: "accommodatie.beheren",
  invoer: { accommodatie: accommodatieId, versie: versie("accommodaties_lijst"), ...accommodatievelden },
  voer: async ({ db }, { accommodatie, ...p }) => {
    const { oud, wijzigingen } = await wijzigAccommodatie(db, accommodatie, p, zonderDetails);
    const a = await eenPlek(db, accommodatie);
    return plekresultaat({ titel: `Accommodatie ${oud.naam} wijzigen`, regels: veldregels({ soort: "accommodatie", id: a.id, naam: a.naam }, null, wijzigingen), versie: a.versie });
  },
});

const eenVeld = async (db: Uitvoering["db"], id: string) => {
  const [v] = await leesVelden(db, sql`id = ${id}::uuid`);
  if (!v) throw nietGevonden();
  return v;
};

const veldToevoegen = wijziging({
  werking: "direct",
  naam: "veld_toevoegen",
  titel: "Veld toevoegen",
  beschrijving: "Voegt een veld toe aan een accommodatie. De plek op de plattegrond zet je in de beheermodule.",
  actie: "accommodatie.beheren",
  invoer: { accommodatie: accommodatieId, ...veldAanmaken.shape },
  voer: async ({ db }, { accommodatie, ...p }) => {
    const a = await eenPlek(db, accommodatie);
    const v = await eenVeld(db, await maakVeld(db, accommodatie, p));
    return plekresultaat({
      titel: `${v.naam} toevoegen bij ${a.naam}`,
      regels: [
        {
          object: { soort: "veld", id: v.id, naam: v.naam },
          toelichting: a.naam,
          veld: "Veld",
          nu: NIEUW,
          wordt: stand("Nieuw veld", samen(v.ondergrond, `afmeting ${v.afmeting}`, v.verlichting ? "met verlichting" : "zonder verlichting", v.opdeling !== "niet" && `in ${v.opdeling}`)),
          letOp: null,
        },
      ],
      versie: v.versie,
    });
  },
});

const { versie: _versieV, ...veldvelden } = veldWijzigen.shape;
const veldWijzig = wijziging({
  werking: "direct",
  naam: "veld_wijzigen",
  titel: "Veld wijzigen",
  beschrijving: "Wijzigt naam, ondergrond, afmeting, verlichting of opdeling van één veld. Een opdeling met vaste trainingen kan niet weg.",
  actie: "accommodatie.beheren",
  invoer: { veld: invoerId("Id van het veld (uit accommodaties_lijst)."), versie: versie("accommodaties_lijst"), ...veldvelden },
  voer: async ({ db }, { veld, ...p }) => {
    const nu = await eenVeld(db, veld);
    const a = await eenPlek(db, nu.accommodatieId);
    const { oud, wijzigingen } = await wijzigVeld(db, nu.accommodatieId, veld, p);
    const v = await eenVeld(db, veld);
    return plekresultaat({ titel: `${oud.naam} van ${a.naam} wijzigen`, regels: veldregels({ soort: "veld", id: v.id, naam: v.naam }, a.naam, wijzigingen), versie: v.versie });
  },
});

export const WIJZIGINGEN = [
  spelerToevoegen,
  spelerWijzig,
  spelerInTeamZetten,
  spelerInTeamWijzigen,
  spelerUitTeamHalen,
  teamToevoegen,
  teamWijzig,
  trainingenWijzigen,
  accommodatieToevoegen,
  accommodatieWijzig,
  veldToevoegen,
  veldWijzig,
  voorstelTeamindeling,
  voorstelArchiveren,
  voorstelHerstellen,
  voorstelVertrokken,
  voorstelTerugzetten,
];
