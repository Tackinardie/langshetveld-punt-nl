/** Lezen: spelers zoeken en één speler bekijken. */
import { GESLACHT, leeftijdscategorie } from "@langshetveld/shared";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { eenSpeler, leesSpelers, rijVan, teamhistorieVan } from "../../api/club/spelers.js";
import { leesTeam } from "../../api/club/teamdetail.js";
import { nietGevonden } from "../../api/fout.js";
import { kiesSeizoen } from "../../api/seizoen.js";
import { naamVan } from "../../api/teamnaam.js";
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

/** De velden van een speler uit tabel 5.3, en niets anders. */
const uitSpeler = z.strictObject({
  id: z.string(),
  naam: z.string(),
  geboortejaar: z.number().int(),
  leeftijdscategorie: z.string(),
  geslacht: z.string().nullable(),
  status: z.string(),
  teams: z.array(z.strictObject({ team: uitVerwijzing, type: z.string(), rugnummer: z.number().int().nullable() })),
  posities: z.array(z.string()),
  voorkeursvoet: z.string().nullable(),
  beschikbaarheid: uitBeschikbaar,
  signalen: z.array(z.string()).describe("geen_team, past_niet (past niet in de leeftijdsklasse van het team) of mogelijk_dubbel."),
  versie: uitVersie,
});

function spelerVan(r: ReturnType<typeof rijVan>): z.input<typeof uitSpeler> {
  return {
    id: r.id,
    naam: naamUit(r),
    geboortejaar: r.geboortejaar,
    leeftijdscategorie: r.leeftijdscategorie,
    geslacht: r.geslacht,
    status: r.status,
    teams: r.teams.map((t) => ({ team: { id: t.teamId, naam: t.naam }, type: t.type, rugnummer: t.rugnummer })),
    posities: r.voorkeursposities,
    voorkeursvoet: r.voorkeursvoet,
    beschikbaarheid: beschikbaarVan(r.onbeschikbaar),
    signalen: r.signalen,
    versie: r.versie,
  };
}

const patroon = (t: string) => `%${t.replace(/[\\%_]/g, (x) => `\\${x}`)}%`;

export const spelersZoeken = handeling({
  naam: "spelers_zoeken",
  titel: "Spelers zoeken",
  beschrijving:
    "Zoekt en filtert spelers van de hele club, met hun teams in een seizoen. Voorbeeld: spelers van O9 zonder vast team met leeftijdscategorie O9 en signaal geen_team. Staan er spelers met dezelfde naam in, noem dan ook geboortejaar en team. Zonder status komen alleen actieve spelers terug.",
  niveau: "lezen",
  invoer: z.strictObject({
    seizoen: invoerSeizoen(),
    zoek: z.string().trim().min(1).max(100).optional().describe("Deel van de naam."),
    status: z.enum(["actief", "vertrokken", "alle"]).default("actief"),
    team: invoerId("Alleen spelers in dit team, vast of als invaller.").optional(),
    leeftijdscategorie: z
      .string()
      .regex(/^(O\d{1,2}|Senioren)$/i, "Gebruik O7 tot en met O19 of Senioren")
      .optional()
      .describe("De leeftijd in het gekozen seizoen: O7 tot en met O19 of Senioren."),
    geboortejaar: z.number().int().min(1900).max(2100).optional(),
    geslacht: z.enum(GESLACHT).optional(),
    signaal: z.enum(["geen_team", "past_niet", "mogelijk_dubbel"]).optional(),
    beschikbaarheid: z.enum(["beschikbaar", "niet beschikbaar"]).optional().describe("Vandaag."),
    ...invoerDeel,
  }),
  uitvoer: z.strictObject({ seizoen: uitSeizoen, items: z.array(uitSpeler), ...uitDeel }),
  werk: async ({ db, b }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const waar: SQL[] = [p.status === "alle" ? sql`sp.status <> 'geanonimiseerd'` : sql`sp.status = ${p.status}`];
    // De filters voor het logboek (MCP-LOG-02): leesbaar, en van de zoekterm alleen dát er is gezocht.
    const filters = [`seizoen ${seizoen.naam}`, `status ${p.status}`];
    if (p.zoek) {
      waar.push(sql`concat_ws(' ', sp.voornaam, sp.tussenvoegsel, sp.achternaam) ilike ${patroon(p.zoek)}`);
      filters.push("zoekterm");
    }
    if (p.team) {
      const team = await leesTeam(db, b, p.team);
      waar.push(sql`exists (select 1 from teamlidmaatschap x where x.speler_id = sp.id and x.team_id = ${p.team}::uuid and x.beeindigd_op is null)`);
      filters.push(`team ${naamVan(team)}`);
    }
    if (p.geboortejaar) {
      waar.push(sql`sp.geboortejaar = ${p.geboortejaar}::int`);
      filters.push(`geboortejaar ${p.geboortejaar}`);
    }
    if (p.geslacht) {
      waar.push(sql`sp.geslacht = ${p.geslacht}`);
      filters.push(`geslacht ${p.geslacht}`);
    }
    if (p.leeftijdscategorie) filters.push(p.leeftijdscategorie);
    if (p.signaal) filters.push(`signaal ${p.signaal}`);
    if (p.beschikbaarheid) filters.push(p.beschikbaarheid);
    if (p.vanaf) filters.push(`vanaf ${p.vanaf}`);
    const lc = p.leeftijdscategorie?.toLowerCase();
    const rijen = (await leesSpelers(db, b, seizoen, sql.join(waar, sql` and `)))
      .filter((s) => !lc || leeftijdscategorie(s.geboortejaar, seizoen.naam).toLowerCase() === lc)
      .map((s) => rijVan(s, seizoen))
      .filter((r) => !p.signaal || r.signalen.includes(p.signaal))
      .filter((r) => !p.beschikbaarheid || beschikbaarVan(r.onbeschikbaar) === p.beschikbaarheid);
    const deel = deelVan(rijen, p);
    return {
      antwoord: { seizoen: seizoenVan(seizoen), ...deel, items: deel.items.map(spelerVan) },
      gelezen: { onderdeel: "Spelers", filters, spelers: deel.items.length },
    };
  },
});

export const spelerBekijken = handeling({
  naam: "speler_bekijken",
  titel: "Speler bekijken",
  beschrijving:
    "Geeft één speler met de teams in een seizoen en de teams van eerdere seizoenen. Contactpersonen, KNVB-relatienummer, foto en de reden van afwezigheid geeft de koppeling nooit.",
  niveau: "lezen",
  invoer: z.strictObject({ speler: invoerId("Id van de speler (uit spelers_zoeken of team_bekijken)."), seizoen: invoerSeizoen() }),
  uitvoer: z.strictObject({
    seizoen: uitSeizoen,
    speler: uitSpeler,
    teamhistorie: z.array(
      z.strictObject({ team: uitVerwijzing, seizoen: uitVerwijzing, type: z.string(), rugnummer: z.number().int().nullable() }),
    ),
  }),
  werk: async ({ db, b }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const s = await eenSpeler(db, b, seizoen, p.speler);
    if (s.status === "geanonimiseerd") throw nietGevonden();
    const historie = await teamhistorieVan(db, s.id);
    return {
      antwoord: {
        seizoen: seizoenVan(seizoen),
        speler: spelerVan(rijVan(s, seizoen)),
        teamhistorie: historie.map((h) => ({
          team: { id: h.teamId, naam: h.naam },
          seizoen: { id: h.seizoen.id, naam: h.seizoen.naam },
          type: h.type,
          rugnummer: h.rugnummer,
        })),
      },
      gelezen: { onderdeel: "Speler", filters: [`seizoen ${seizoen.naam}`], spelers: 1, object: { type: "speler", id: s.id } },
    };
  },
});
