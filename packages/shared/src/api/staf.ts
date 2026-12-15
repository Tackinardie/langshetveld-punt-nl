/**
 * Schema's voor Staf: het stafoverzicht (S18) met het tabblad Uitnodigingen, het staflid-detail (S19),
 * Staf uitnodigen (S20) en Staf voor een team (S29). Besluit B11 bepaalt wat een technisch
 * coördinator ziet.
 */
import { z } from "zod";
import {
  ACCOUNT_STATUS,
  CLUBROL,
  DIPLOMA,
  DIPLOMA_TOELICHTING_MAX,
  EINDE_REDEN,
  PERSOONLIJKE_BOODSCHAP_MAX,
  TEAMROL,
} from "../keuzelijsten.js";
import { datum, optioneleTekst, tekst, tijdstip, uuid, versie } from "./algemeen.js";
import { seizoenKort } from "./club.js";
import { teamDetail } from "./teams.js";

/** S29: hoeveel rijen en intrekkingen één keer instellen mag hebben. */
export const MAX_STAF_PER_KEER = 30;
/** S20: rollen in teams per uitnodiging. */
export const MAX_ROLLEN_PER_UITNODIGING = 20;

const email = () => z.email("Vul een geldig e-mailadres in").max(254);

// --- Bouwstenen ----------------------------------------------------------------------------------

export const stafTeamrol = z.object({
  stafrolId: uuid(),
  teamId: uuid(),
  /** "JO11-2" */
  teamnaam: z.string(),
  rol: z.enum(TEAMROL),
  seizoen: z.object({ id: uuid(), naam: z.string() }),
  begonnenOp: datum(),
});
export type StafTeamrol = z.infer<typeof stafTeamrol>;

export const stafClubrol = z.object({
  clubrol: z.enum(CLUBROL),
  /** Alleen bij technisch coördinator: bereik hele club, anders de lichtingen. */
  heleClub: z.boolean(),
  lichtingen: z.array(z.object({ id: uuid(), naam: z.string() })),
});

/** Status van een openstaande activatie-uitnodiging; verlopen volgt uit de datum. */
export const OPEN_UITNODIGING_STATUS = ["gepland", "verstuurd", "verlopen"] as const;

export const openUitnodiging = z.object({
  id: uuid(),
  status: z.enum(OPEN_UITNODIGING_STATUS),
  verstuurdOp: tijdstip().nullable(),
  verlooptOp: tijdstip().nullable(),
  /** Bij gepland: het seizoen bij welks activering hij wordt verstuurd. */
  seizoen: z.object({ id: uuid(), naam: z.string() }).nullable(),
});

// --- S18 Stafoverzicht ---------------------------------------------------------------------------

export const stafRij = z.object({
  id: uuid(),
  voornaam: z.string(),
  achternaam: z.string(),
  email: z.string(),
  telefoon: z.string().nullable(),
  /** Tijdelijke link (B6e), of leeg: dan toont de front-end initialen. */
  profielfoto: z.string().nullable(),
  /** Niet geactiveerd: uitgenodigd, account nog niet geactiveerd. */
  accountStatus: z.enum(ACCOUNT_STATUS),
  laatstIngelogdOp: tijdstip().nullable(),
  clubrol: stafClubrol,
  /** Lopende rollen in teams in het gekozen seizoen (bij een technisch coördinator: binnen zijn bereik). */
  rollen: z.array(stafTeamrol),
  /** Label "Geen rol in 2027-2028": geen rol in een team in het gekozen seizoen en geen clubrol. */
  geenRolInSeizoen: z.boolean(),
  /** De openstaande activatie-uitnodiging, als die er is. */
  uitnodiging: openUitnodiging.nullable(),
});
export type StafRij = z.infer<typeof stafRij>;

export const stafQuery = z.object({ seizoen: uuid().optional() });

export const stafAntwoord = z.object({
  seizoen: seizoenKort,
  /** Alle zichtbare stafleden; zoeken, filteren en sorteren doet de front-end. */
  items: z.array(stafRij),
  tellers: z.object({
    /** Het aantal actieve stafleden in de paginakop. */
    stafleden: z.number().int(),
    /** De teller op het tabblad Uitnodigingen: openstaand en verlopen. */
    uitnodigingen: z.number().int(),
  }),
});

export const uitnodigingRij = z.object({
  id: uuid(),
  staflidId: uuid(),
  email: z.string(),
  voornaam: z.string(),
  achternaam: z.string(),
  /** Lopende rollen in teams in seizoenen die niet zijn afgesloten. */
  rollen: z.array(stafTeamrol),
  clubrol: stafClubrol,
  status: z.enum(OPEN_UITNODIGING_STATUS),
  verstuurdOp: tijdstip().nullable(),
  verstuurdDoor: z.string().nullable(),
  verlooptOp: tijdstip().nullable(),
  seizoen: z.object({ id: uuid(), naam: z.string() }).nullable(),
});

export const uitnodigingenAntwoord = z.object({
  /** Verlopen bovenaan, daarna de nieuwste. */
  items: z.array(uitnodigingRij),
  tellers: z.object({ open: z.number().int(), verlopen: z.number().int() }),
});

export const stafExport = z.strictObject({
  seizoen: uuid().optional(),
  staflidIds: z.array(uuid()).min(1).max(1000),
});

// --- S19 Staflid detail --------------------------------------------------------------------------

export const staflidDetail = stafRij.extend({
  diplomas: z.array(z.enum(DIPLOMA)),
  diplomaToelichting: z.string().nullable(),
  /** Rollen uit eerdere seizoenen en beëindigde rollen; alleen lezen, nieuwste bovenaan. */
  eerdereRollen: z.array(
    stafTeamrol.extend({ beeindigdOp: datum().nullable(), eindeReden: z.enum(EINDE_REDEN).nullable() }),
  ),
  /** Versie van het account (B5), voor Kwalificaties. */
  versie: versie(),
});
export type StaflidDetail = z.infer<typeof staflidDetail>;

export const staflidWijzigen = z.strictObject({
  versie: versie(),
  diplomas: z.array(z.enum(DIPLOMA)).max(DIPLOMA.length).optional(),
  diplomaToelichting: optioneleTekst(DIPLOMA_TOELICHTING_MAX).optional(),
});

export const teamrolInvoer = z.strictObject({ teamId: uuid(), rol: z.enum(TEAMROL) });

export const bereik = z.strictObject({
  heleClub: z.boolean(),
  lichtingIds: z.array(uuid()).max(50).default([]),
});

const metBereik = <T extends { clubrol: (typeof CLUBROL)[number]; bereik?: z.infer<typeof bereik> | undefined }>(
  w: T,
  ctx: z.core.$RefinementCtx,
) => {
  if (w.clubrol !== "technisch_coordinator") return;
  if (!w.bereik || (!w.bereik.heleClub && w.bereik.lichtingIds.length === 0)) {
    ctx.addIssue({ code: "custom", path: ["bereik"], message: "Kies de hele club of één of meer lichtingen" });
  }
};

export const clubrolWijzigen = z
  .strictObject({ clubrol: z.enum(CLUBROL), bereik: bereik.optional() })
  .superRefine(metBereik);

// --- S20 Staf uitnodigen -------------------------------------------------------------------------

/** Wat er gebeurt bij dit e-mailadres (S20 meldingen). */
export const UITNODIGING_SITUATIE = ["nieuw_account", "bestaand_account", "openstaande_uitnodiging", "bestaand_staflid"] as const;
export type UitnodigingSituatie = (typeof UITNODIGING_SITUATIE)[number];

export const uitnodigenControle = z.strictObject({ email: email() });
export const uitnodigenControleAntwoord = z.object({
  situatie: z.enum(UITNODIGING_SITUATIE),
  /** Bij een bestaand staflid van deze club. */
  staflidId: uuid().nullable(),
});

export const stafUitnodigen = z
  .strictObject({
    email: email(),
    voornaam: tekst(40),
    achternaam: tekst(60),
    telefoon: optioneleTekst(20).default(null),
    rollen: z.array(teamrolInvoer).max(MAX_ROLLEN_PER_UITNODIGING).default([]),
    clubrol: z.enum(CLUBROL).default("geen"),
    bereik: bereik.optional(),
    boodschap: optioneleTekst(PERSOONLIJKE_BOODSCHAP_MAX).default(null),
  })
  .superRefine((w, ctx) => {
    if (w.rollen.length === 0 && w.clubrol === "geen") {
      ctx.addIssue({ code: "custom", path: ["rollen"], message: "Kies minimaal één rol in een team of een clubrol" });
    }
    const gezien = new Set<string>();
    w.rollen.forEach((r, i) => {
      const k = `${r.teamId}|${r.rol}`;
      if (gezien.has(k)) ctx.addIssue({ code: "custom", path: ["rollen", i, "rol"], message: "Deze rol bij dit team staat er al" });
      gezien.add(k);
    });
    metBereik(w, ctx);
  });
export type StafUitnodigen = z.infer<typeof stafUitnodigen>;

/** Wat er na uitnodigen is verstuurd: E01 (activatie), E02 (melding), gepland (bij activeren seizoen) of niets. */
export const VERSTUURD = ["activatie", "melding", "gepland", "niets"] as const;

export const uitnodigenAntwoord = z.object({
  situatie: z.enum(UITNODIGING_SITUATIE),
  verstuurd: z.enum(VERSTUURD),
  staflid: staflidDetail,
});

export const mailVoorbeeld = z.object({ onderwerp: z.string(), html: z.string(), tekst: z.string() });

// --- S29 Staf voor een team ----------------------------------------------------------------------

export const stafInvoerrij = z
  .strictObject({
    /** Een bestaand staflid, of een e-mailadres met naam. */
    staflidId: uuid().optional(),
    email: email().optional(),
    voornaam: tekst(40).optional(),
    achternaam: tekst(60).optional(),
    rol: z.enum(TEAMROL),
  })
  .superRefine((r, ctx) => {
    if (r.staflidId) return;
    if (!r.email) ctx.addIssue({ code: "custom", path: ["email"], message: "Kies een staflid of vul een e-mailadres in" });
  });

export const teamStafInstellen = z
  .strictObject({
    rijen: z.array(stafInvoerrij).max(MAX_STAF_PER_KEER).default([]),
    /** Lopende rollen bij dit team die worden ingetrokken. */
    intrekken: z.array(uuid()).max(MAX_STAF_PER_KEER).default([]),
  })
  .refine((w) => w.rijen.length > 0 || w.intrekken.length > 0, { message: "Er is niets te doen", path: ["rijen"] });

export const STAF_RIJSTATUS = ["bestaand_staflid", "nieuwe_uitnodiging", "heeft_rol_al"] as const;

export const teamStafControle = z.object({
  rijen: z.array(
    z.object({
      status: z.enum(STAF_RIJSTATUS),
      staflidId: uuid().nullable(),
      /** Bij een nieuw adres: of er al een account bestaat (dan geen activatielink maar een melding). */
      bestaandAccount: z.boolean(),
    }),
  ),
  samenvatting: z.object({
    /** "2 stafleden krijgen een rol" */
    rollen: z.number().int(),
    /** "2 nieuwe uitnodigingen" */
    uitnodigingen: z.number().int(),
    /** "1 rol wordt ingetrokken" */
    ingetrokken: z.number().int(),
  }),
  /** Hint "Dit team heeft nog geen coach" (niet blokkerend). */
  geenCoach: z.boolean(),
  /** Mails gaan pas bij activeren van het seizoen. */
  seizoenInVoorbereiding: z.boolean(),
});
export type TeamStafControle = z.infer<typeof teamStafControle>;

export const teamStafAntwoord = z.object({
  samenvatting: teamStafControle.shape.samenvatting,
  /** Het teamdetail (S12), voor "Staf van JO11-2 bijgewerkt" op het tabblad Staf. */
  team: teamDetail,
});

export const toegangIngetrokken = z.object({
  /** Een nooit geactiveerd staflid gaat helemaal weg (D2); anders blijft het staflid zonder rollen. */
  verwijderd: z.boolean(),
});
