/** Lezen: Analyse (S28), bezetting en doorstroom. Alleen aantallen, geen spelers. */
import { analyseQuery, functieVoor } from "@langshetveld/shared";
import { z } from "zod";
import { bezetting, doorstroom, groepVan } from "../../api/club/analyse.js";
import { kiesSeizoen } from "../../api/seizoen.js";
import { handeling, invoerId, invoerSeizoen, seizoenVan, uitSeizoen, uitVerwijzing } from "../handeling.js";

const functie = functieVoor("analyse.inzien");
const filters = {
  seizoen: invoerSeizoen(),
  lichting: invoerId("Id van een lichting (uit lichtingen_lijst).").optional(),
  categorie: analyseQuery.shape.categorie.describe("Bijvoorbeeld JO9, MO15, heren, vrouwen of G."),
};
const kop = { seizoen: uitSeizoen, lichting: z.string().nullable(), categorie: z.string().nullable() };
const getal = z.number().int();

export const analyseBezetting = handeling({
  naam: "analyse_bezetting",
  titel: "Analyse: bezetting",
  beschrijving: "Geeft per team het aantal vaste spelers en invallers tegenover de spelvorm, en de leeftijdsopbouw per geboortejaar. Voor de hele club, een lichting, een categorie of een team.",
  niveau: "lezen",
  functie,
  invoer: z.strictObject({ ...filters, team: invoerId("Id van een team in dit seizoen.").optional() }),
  uitvoer: z.strictObject({
    ...kop,
    kerncijfers: z.strictObject({ teams: getal, spelers: getal, spelersVast: getal, spelersZonderTeam: getal, teamsZonderCoach: getal }),
    teams: z.array(
      uitVerwijzing.extend({
        spelersOpVeld: getal,
        vasteSpelers: getal,
        invallers: getal,
        verschil: getal.describe("Vaste spelers min spelers op het veld; negatief is een tekort."),
        heeftCoach: z.boolean(),
        overigeStaf: getal,
      }),
    ),
    leeftijdsopbouw: z.array(z.strictObject({ geboortejaar: getal, leeftijdscategorie: z.string(), jongens: getal, meisjes: getal, onbekend: getal, totaal: getal })),
  }),
  werk: async ({ db, b }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const r = await bezetting(db, b, seizoen, await groepVan(db, b, seizoen, p));
    const k = r.kerncijfers;
    return {
      antwoord: {
        seizoen: seizoenVan(seizoen),
        lichting: r.lichting?.naam ?? null,
        categorie: r.categorie?.naam ?? null,
        kerncijfers: { teams: k.teams, spelers: k.spelers, spelersVast: k.spelersVast, spelersZonderTeam: k.spelersZonderTeam, teamsZonderCoach: k.teamsZonderCoach },
        teams: r.teams.map((t) => ({
          id: t.id,
          naam: t.naam,
          spelersOpVeld: t.spelvorm,
          vasteSpelers: t.vast,
          invallers: t.invallers,
          verschil: t.verschil,
          heeftCoach: t.coach,
          overigeStaf: t.overigeStaf,
        })),
        leeftijdsopbouw: r.leeftijdsopbouw.map((l) => ({
          geboortejaar: l.geboortejaar,
          leeftijdscategorie: l.leeftijdscategorie,
          jongens: l.jongens,
          meisjes: l.meisjes,
          onbekend: l.onbekend,
          totaal: l.totaal,
        })),
      },
    };
  },
});

const stroom = {
  vorigSeizoen: getal,
  behouden: getal,
  nieuw: getal,
  vanAndereLichting: getal,
  vertrokken: getal,
  naarAndereLichting: getal,
  ditSeizoen: getal,
  percentageBehouden: getal.nullable(),
};
type Stroom = Awaited<ReturnType<typeof doorstroom>>["totaal"];
const stroomVan = (s: Stroom) => ({
  vorigSeizoen: s.vorigSeizoen,
  behouden: s.behouden,
  nieuw: s.nieuw,
  vanAndereLichting: s.vanAndereLichting,
  vertrokken: s.vertrokken,
  naarAndereLichting: s.naarAndereLichting,
  ditSeizoen: s.ditSeizoen,
  percentageBehouden: s.percentageBehouden,
});

export const analyseDoorstroom = handeling({
  naam: "analyse_doorstroom",
  titel: "Analyse: doorstroom",
  beschrijving: "Vergelijkt een seizoen met het vorige, per geboortejaar: behouden, nieuw en vertrokken spelers. Zonder vorig seizoen zijn er geen rijen.",
  niveau: "lezen",
  functie,
  invoer: z.strictObject(filters),
  uitvoer: z.strictObject({
    ...kop,
    vergelekenMet: uitSeizoen.nullable(),
    rijen: z.array(z.strictObject({ geboortejaar: getal, leeftijdscategorie: z.string(), ...stroom })),
    totaal: z.strictObject(stroom),
  }),
  werk: async ({ db, b }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const r = await doorstroom(db, seizoen, await groepVan(db, b, seizoen, p));
    return {
      antwoord: {
        seizoen: seizoenVan(seizoen),
        lichting: r.lichting?.naam ?? null,
        categorie: r.categorie?.naam ?? null,
        vergelekenMet: r.vorigSeizoen,
        rijen: r.rijen.map((x) => ({ geboortejaar: x.geboortejaar, leeftijdscategorie: x.leeftijdscategorie, ...stroomVan(x) })),
        totaal: stroomVan(r.totaal),
      },
    };
  },
});
