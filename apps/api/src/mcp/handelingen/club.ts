/** Lezen: context, Overzicht, staf, spelvormen en lichtingen. */
import { AI_NIVEAU_LABEL, CLUBROL_LABEL, TEAMROL_LABEL, type OverzichtSignaal } from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { vandaag } from "../../api/club/analyse.js";
import { leesLichtingen } from "../../api/club/lichtingen.js";
import { kernVan } from "../../api/club/overzicht.js";
import { leesSeizoenen } from "../../api/club/seizoenen.js";
import { leesRegels, regelVan } from "../../api/club/spelvormen.js";
import { kiesSeizoen } from "../../api/seizoen.js";
import { leesStaf } from "../../api/stafleden.js";
import { naamVan } from "../../api/teamnaam.js";
import { deelVan, handeling, invoerDeel, invoerSeizoen, naamUit, seizoenVan, uitDeel, uitSeizoen, uitVerwijzing } from "../handeling.js";

export const clubContext = handeling({
  naam: "club_context",
  titel: "Club en seizoenen",
  beschrijving:
    "Geeft de club, wat deze sleutel mag, de datum van vandaag en alle seizoenen met hun id. Begin hiermee. Zonder seizoen gaan de andere vragen over het actieve seizoen.",
  niveau: "lezen",
  invoer: z.strictObject({}),
  uitvoer: z.strictObject({
    club: z.string(),
    sleutel: z.string().describe("Wat deze sleutel mag."),
    vandaag: z.string(),
    seizoenen: z.array(uitSeizoen),
  }),
  werk: async ({ db, toegang }) => {
    const c = await db.execute<{ naam: string }>(sql`select naam from club where id = huidige_club()`);
    const seizoenen = await leesSeizoenen(db);
    return {
      antwoord: {
        club: c.rows[0]!.naam,
        sleutel: AI_NIVEAU_LABEL[toegang.niveau],
        vandaag: vandaag(),
        seizoenen: seizoenen.map((s) => ({ id: s.id, naam: s.naam, startdatum: s.startdatum, einddatum: s.einddatum, status: s.status })),
      },
    };
  },
});

/**
 * Wat er van een signaal naar de AI-app gaat (5.3). "spelers" en "teams" met namen; de andere alleen als
 * aantal, want uitnodigingen, privacyverzoeken en bewaartermijnen staan niet in tabel 5.3.
 */
const SIGNAAL: Record<OverzichtSignaal, { titel: string; regels: "spelers" | "teams" | "aantal" } | null> = {
  team_zonder_coach: { titel: "Teams zonder coach", regels: "teams" },
  team_zonder_spelers: { titel: "Teams zonder spelers", regels: "teams" },
  team_te_weinig_spelers: { titel: "Teams met te weinig spelers", regels: "teams" },
  speler_zonder_team: { titel: "Spelers zonder vast team", regels: "spelers" },
  speler_past_niet: { titel: "Spelers die niet in de leeftijdsklasse van hun team passen", regels: "spelers" },
  mogelijk_dubbel: { titel: "Spelers die mogelijk dubbel zijn ingevoerd", regels: "spelers" },
  uitnodiging_verlopen: { titel: "Verlopen uitnodigingen", regels: "aantal" },
  uitnodiging_verloopt_binnenkort: { titel: "Uitnodigingen die binnenkort verlopen", regels: "aantal" },
  bewaartermijn_verloopt: { titel: "Bewaartermijnen die binnenkort verlopen", regels: "aantal" },
  privacyverzoek_verloopt: { titel: "Privacyverzoeken die binnenkort af moeten zijn", regels: "aantal" },
  volgend_seizoen_niet_voorbereid: { titel: "Het volgende seizoen is nog niet voorbereid", regels: "aantal" },
  clubprofiel_onvolledig: { titel: "Het clubprofiel is niet volledig", regels: "aantal" },
  // De sleutel en wat een clubbeheerder nog moet beoordelen horen niet bij wat de AI-app kan zien (5.2).
  ai_voorstel_open: null,
  ai_sleutel_vervangen: null,
  ai_sleutel_verloopt: null,
};

export const overzicht = handeling({
  naam: "overzicht",
  titel: "Overzicht en signalen",
  beschrijving:
    "Geeft de kerncijfers van een seizoen en de signalen die aandacht vragen, zoals teams zonder coach en spelers zonder team. Per signaal staan er hoogstens 50 regels in; alle spelers bij een signaal vind je met spelers_zoeken, alle teams met teams_lijst.",
  niveau: "lezen",
  invoer: z.strictObject({ seizoen: invoerSeizoen() }),
  uitvoer: z.strictObject({
    seizoen: uitSeizoen,
    kerncijfers: z.strictObject({
      spelersMetTeam: z.number().int(),
      spelersZonderTeam: z.number().int(),
      teams: z.number().int(),
      teamsZonderCoach: z.number().int(),
      stafleden: z.number().int(),
      stafledenZonderRol: z.number().int(),
      openUitnodigingen: z.number().int(),
    }),
    signalen: z.array(
      z.strictObject({
        signaal: z.string(),
        titel: z.string(),
        aantal: z.number().int(),
        regels: z.array(uitVerwijzing.extend({ toelichting: z.string().nullable() })),
      }),
    ),
  }),
  werk: async ({ db, b }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const { signalen, kerncijfers: k } = await kernVan(db, b, seizoen);
    const spelers = new Set<string>();
    const uit = signalen.flatMap((s) => {
      const soort = SIGNAAL[s.soort];
      if (!soort) return [];
      const regels = soort.regels === "aantal" ? [] : s.regels.map((r) => ({ id: r.id!, naam: r.naam, toelichting: r.toelichting }));
      if (soort.regels === "spelers") for (const r of regels) spelers.add(r.id);
      return [{ signaal: s.soort, titel: soort.titel, aantal: s.aantal, regels }];
    });
    return {
      antwoord: {
        seizoen: seizoenVan(seizoen),
        kerncijfers: {
          spelersMetTeam: k.spelers.metTeam,
          spelersZonderTeam: k.spelers.zonderTeam,
          teams: k.teams.actief,
          teamsZonderCoach: k.teams.zonderCoach,
          stafleden: k.staf.stafleden,
          stafledenZonderRol: k.staf.zonderRol,
          openUitnodigingen: k.uitnodigingen.totaal,
        },
        signalen: uit,
      },
      gelezen: { onderdeel: "Overzicht", filters: [`seizoen ${seizoen.naam}`], spelers: spelers.size },
    };
  },
});

export const stafLijst = handeling({
  naam: "staf_lijst",
  titel: "Staf",
  beschrijving:
    "Geeft de actieve stafleden met hun rol in de club en hun rollen in teams in een seizoen. E-mailadressen, telefoonnummers en diploma's geeft de koppeling nooit.",
  niveau: "lezen",
  invoer: z.strictObject({ seizoen: invoerSeizoen(), ...invoerDeel }),
  uitvoer: z.strictObject({
    seizoen: uitSeizoen,
    items: z.array(
      z.strictObject({
        id: z.string(),
        naam: z.string(),
        clubrol: z.string().nullable(),
        rollen: z.array(z.strictObject({ rol: z.string(), team: uitVerwijzing })),
      }),
    ),
    ...uitDeel,
  }),
  werk: async ({ db, b }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const deel = deelVan(await leesStaf(db, b, seizoen), p);
    return {
      antwoord: {
        seizoen: seizoenVan(seizoen),
        ...deel,
        items: deel.items.map((s) => ({
          id: s.id,
          naam: naamUit(s),
          clubrol: s.clubrol === "geen" ? null : CLUBROL_LABEL[s.clubrol],
          rollen: s.rollen.map((r) => ({ rol: TEAMROL_LABEL[r.rol], team: { id: r.teamId, naam: naamVan(r) } })),
        })),
      },
    };
  },
});

export const spelvormenLijst = handeling({
  naam: "spelvormen_lijst",
  titel: "Spelvormen",
  beschrijving: "Geeft per categorie de spelvorm in een seizoen: spelers op het veld, speeltijd, wissels en veldafmeting.",
  niveau: "lezen",
  invoer: z.strictObject({ seizoen: invoerSeizoen() }),
  uitvoer: z.strictObject({
    seizoen: uitSeizoen,
    items: z.array(
      z.strictObject({
        categorie: z.string(),
        veteranencategorie: z.string().nullable().describe("Id, alleen bij een categorie voor veteranen."),
        spelersOpVeld: z.number().int(),
        periodes: z.number().int(),
        minutenPerPeriode: z.number(),
        timeOut: z.boolean(),
        wisselregel: z.string(),
        maxWissels: z.number().int().nullable(),
        veldafmeting: z.string(),
        aangepast: z.boolean().describe("De club wijkt af van de KNVB-standaard."),
        actieveTeams: z.number().int(),
      }),
    ),
  }),
  werk: async ({ db }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const regels = (await leesRegels(db, seizoen.id)).map(regelVan);
    return {
      antwoord: {
        seizoen: seizoenVan(seizoen),
        items: regels.map((r) => ({
          categorie: r.naam,
          veteranencategorie: r.veteranencategorieId,
          spelersOpVeld: r.spelvorm,
          periodes: r.periodes,
          minutenPerPeriode: r.minutenPerPeriode,
          timeOut: r.timeOut,
          wisselregel: r.wisselregel,
          maxWissels: r.maxWissels,
          veldafmeting: r.veldafmeting,
          aangepast: r.bron === "aangepast",
          actieveTeams: r.actieveTeams,
        })),
      },
    };
  },
});

export const lichtingenLijst = handeling({
  naam: "lichtingen_lijst",
  titel: "Lichtingen",
  beschrijving: "Geeft de lichtingen (groepen van categorieën, zoals onderbouw) met hun technisch coördinatoren en het aantal teams en spelers in een seizoen.",
  niveau: "lezen",
  invoer: z.strictObject({ seizoen: invoerSeizoen() }),
  uitvoer: z.strictObject({
    seizoen: uitSeizoen,
    items: z.array(
      z.strictObject({
        id: z.string(),
        naam: z.string(),
        status: z.string(),
        categorieen: z.array(z.string()),
        technischCoordinatoren: z.array(uitVerwijzing),
        teams: z.number().int(),
        spelers: z.number().int(),
      }),
    ),
  }),
  werk: async ({ db, b }, p) => {
    const seizoen = await kiesSeizoen(db, p.seizoen);
    const lichtingen = await leesLichtingen(db, b, seizoen.id);
    return {
      antwoord: {
        seizoen: seizoenVan(seizoen),
        items: lichtingen.map((l) => ({
          id: l.id,
          naam: l.naam,
          status: l.status,
          categorieen: l.categorieen.map((c) => c.naam),
          technischCoordinatoren: l.technischCoordinatoren.map((t) => ({ id: t.staflidId, naam: naamUit(t) })),
          teams: l.teams,
          spelers: l.spelers,
        })),
      },
    };
  },
});
