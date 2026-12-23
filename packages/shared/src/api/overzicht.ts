/**
 * Schema's voor Overzicht (S06): kerncijfers, signalen (Aandacht nodig), welkomstchecklist, recente
 * activiteit en, voor een technisch coördinator, zijn bereik. Alles in één verzoek per club en seizoen.
 */
import { z } from "zod";
import { tijdstip, uuid } from "./algemeen.js";
import { seizoenKort } from "./club.js";
import { logboekRij, type Logboekrij } from "./privacy.js";

/** De signalen van S06, in de volgorde van de tabel in de specificatie. */
export const OVERZICHT_SIGNAAL = [
  "team_zonder_coach",
  "team_zonder_spelers",
  "team_te_weinig_spelers",
  "speler_zonder_team",
  "speler_past_niet",
  "uitnodiging_verlopen",
  "mogelijk_dubbel",
  "uitnodiging_verloopt_binnenkort",
  "bewaartermijn_verloopt",
  "volgend_seizoen_niet_voorbereid",
  "clubprofiel_onvolledig",
  "privacyverzoek_verloopt",
  "ai_voorstel_open",
  "ai_sleutel_vervangen",
  "ai_sleutel_verloopt",
] as const;
export type OverzichtSignaal = (typeof OVERZICHT_SIGNAAL)[number];

export const SIGNAAL_ERNST = ["aandacht", "info"] as const;
export type SignaalErnst = (typeof SIGNAAL_ERNST)[number];

/** Ernst per signaal (S06): Aandacht is een oranje stip, Info een grijze. */
export const ERNST_VAN: Record<OverzichtSignaal, SignaalErnst> = {
  team_zonder_coach: "aandacht",
  team_zonder_spelers: "aandacht",
  team_te_weinig_spelers: "aandacht",
  speler_zonder_team: "aandacht",
  speler_past_niet: "aandacht",
  uitnodiging_verlopen: "aandacht",
  mogelijk_dubbel: "info",
  uitnodiging_verloopt_binnenkort: "info",
  bewaartermijn_verloopt: "info",
  volgend_seizoen_niet_voorbereid: "info",
  clubprofiel_onvolledig: "info",
  privacyverzoek_verloopt: "aandacht",
  ai_voorstel_open: "aandacht",
  ai_sleutel_vervangen: "aandacht",
  ai_sleutel_verloopt: "info",
};

/** Alleen voor de clubbeheerder (S06); een technisch coördinator ziet ze niet. */
export const ALLEEN_CLUBBEHEERDER: readonly OverzichtSignaal[] = [
  "bewaartermijn_verloopt",
  "volgend_seizoen_niet_voorbereid",
  "clubprofiel_onvolledig",
  "privacyverzoek_verloopt",
  "ai_voorstel_open",
  "ai_sleutel_vervangen",
  "ai_sleutel_verloopt",
];

/** Bij een signaal hoogstens zoveel regels; het aantal telt ze allemaal. */
export const SIGNAAL_MAX_REGELS = 50;
/** S06: een uitnodiging verloopt binnenkort bij nog 3 dagen of minder. */
export const UITNODIGING_BINNENKORT_DAGEN = 3;
/** S06: de bewaartermijn verloopt binnen 30 dagen. */
export const BEWAARTERMIJN_SIGNAAL_DAGEN = 30;
/** S06: het seizoen eindigt binnen 60 dagen zonder seizoen in voorbereiding. */
export const VOLGEND_SEIZOEN_SIGNAAL_DAGEN = 60;
/** S06: Recente activiteit toont de laatste 10 wijzigingen. */
export const RECENTE_ACTIVITEIT_AANTAL = 10;

export const signaalRegel = z.object({
  /** Het team, de speler, het staflid, de uitnodiging, het privacyverzoek of het seizoen waar de link naartoe gaat. */
  id: uuid().nullable(),
  naam: z.string(),
  /** Bijv. "nog geen coach", "coach gestopt op 2 december", "verloopt over 2 dagen". */
  toelichting: z.string().nullable(),
});

export const signaal = z.object({
  soort: z.enum(OVERZICHT_SIGNAAL),
  ernst: z.enum(SIGNAAL_ERNST),
  aantal: z.number().int(),
  regels: z.array(signaalRegel),
});
export type Signaal = z.infer<typeof signaal>;

export const CHECKLIST_STAP = ["huisstijl", "teams", "spelers", "staf"] as const;

export const overzichtAntwoord = z.object({
  seizoen: seizoenKort,
  /** Seizoen in voorbereiding en de startdatum is bereikt: "Seizoen 2027-2028 kan worden geactiveerd". */
  kanWordenGeactiveerd: z.boolean(),
  /** Alleen voor de clubbeheerder van een nieuwe club; leeg als hij verborgen of klaar is. */
  checklist: z
    .object({
      stappen: z.array(z.object({ stap: z.enum(CHECKLIST_STAP), klaar: z.boolean() })),
      klaar: z.number().int(),
    })
    .nullable(),
  kerncijfers: z.object({
    /** Actieve spelers met een vaste selectie in dit seizoen; subregel: zonder team. */
    spelers: z.object({ metTeam: z.number().int(), zonderTeam: z.number().int() }),
    /** Actieve teams; subregel: zonder coach. */
    teams: z.object({ actief: z.number().int(), zonderCoach: z.number().int() }),
    /** Stafleden zoals in S18; subregel: zonder rol in een team in dit seizoen. */
    staf: z.object({ stafleden: z.number().int(), zonderRol: z.number().int() }),
    /** Openstaande en verlopen uitnodigingen zoals in S18; subregel: verlopen. */
    uitnodigingen: z.object({ totaal: z.number().int(), verlopen: z.number().int() }),
  }),
  /** Aandacht nodig: eerst Aandacht, dan Info; binnen een ernst het hoogste aantal eerst. Leeg bij een afgesloten seizoen. */
  signalen: z.array(signaal),
  /** Clubbeheerder: de laatste 10 wijzigingen, zonder inzage. Technisch coördinator: leeg. */
  recenteActiviteit: z.array(logboekRij.extend({ omschrijving: z.string() })),
  /** Technisch coördinator zonder hele club: Jouw bereik. */
  bereik: z
    .object({
      lichtingen: z.array(z.object({ id: uuid(), naam: z.string(), omschrijving: z.string() })),
      teams: z.array(z.object({ id: uuid(), naam: z.string() })),
    })
    .nullable(),
  berekendOp: tijdstip(),
});
export type OverzichtAntwoord = z.infer<typeof overzichtAntwoord>;

export const checklistVerbergen = z.strictObject({ verborgen: z.boolean() });

const SOORTNAAM: Record<Logboekrij["objecttype"], string> = {
  club: "Club",
  clubinstellingen: "Clubinstellingen",
  abonnement: "Abonnement",
  seizoen: "Seizoen",
  spelvorm: "Spelvorm",
  veteranencategorie: "Veteranencategorie",
  lichting: "Lichting",
  accommodatie: "Accommodatie",
  veld: "Veld",
  team: "Team",
  vaste_training: "Training",
  speler: "Speler",
  teamlidmaatschap: "Selectie",
  beschikbaarheid: "Beschikbaarheid",
  contactpersoon: "Contactpersoon",
  staflid: "Staflid",
  stafrol: "Rol",
  uitnodiging: "Uitnodiging",
  import: "Import",
  privacyverzoek: "Privacyverzoek",
  wedstrijd: "Wedstrijd",
  wedstrijdselectie: "Wedstrijdselectie",
  gebeurtenis: "Registratie",
  gebeurtenissoort: "Soort registratie",
  training: "Training",
  trainingsonderdeel: "Trainingsonderdeel",
  oefening: "Oefening",
  aanwezigheid: "Aanwezigheid",
  ai_koppeling: "MCP-koppeling",
};

const ACTIENAAM: Record<Logboekrij["actie"], string> = {
  aangemaakt: "aangemaakt",
  gewijzigd: "gewijzigd",
  gearchiveerd: "gearchiveerd",
  hersteld: "hersteld",
  verwijderd: "verwijderd",
  ingezien: "ingezien",
  geimporteerd: "geïmporteerd",
  import_ongedaan_gemaakt: "ongedaan gemaakt",
  geexporteerd: "geëxporteerd",
  rol_toegekend: "rol toegekend",
  rol_ingetrokken: "rol ingetrokken",
  ingelogd: "ingelogd",
  inloggen_mislukt: "inloggen mislukt",
  privacyverzoek: "privacyverzoek vastgelegd",
  geanonimiseerd: "geanonimiseerd",
  persoonsgegevens_gewist: "persoonsgegevens gewist",
  mail_niet_bezorgd: "e-mail niet bezorgd",
};

/** Recente activiteit (S06): één regel per wijziging, bijv. "Team JO17-1 aangemaakt". */
export function logboekzin(r: Pick<Logboekrij, "actie" | "objecttype" | "objectnaam" | "persoon">): string {
  const naam = r.objectnaam ?? r.persoon?.naam;
  const wat = naam ? `${SOORTNAAM[r.objecttype]} ${naam}` : SOORTNAAM[r.objecttype];
  const bij = r.persoon && r.persoon.naam !== naam ? ` (${r.persoon.naam})` : "";
  return `${wat}${bij} ${ACTIENAAM[r.actie]}`;
}
