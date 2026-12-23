/**
 * Twee fictieve clubs voor de tests op clubscheiding: v.v. De Waterkant en SV Oostkade.
 * Per club van elke clubtabel minstens één regel. Wordt klaargezet als eigenaar (zonder clubcontext).
 */
import * as s from "../db/schema/index.js";
import type { Database } from "../db/verbinding.js";

export type Testclub = Awaited<ReturnType<typeof maakTestclub>>;

const spelvorm8 = {
  spelvorm: 8,
  periodes: 2,
  minutenPerPeriode: 30,
  timeOut: true,
  wisselregel: "doorlopend",
  veldafmeting: "half",
} as const;

export async function maakTestclub(db: Database, naam: string, plaats: string, kort: string) {
  const [club] = await db.insert(s.club).values({ naam, plaats }).returning();
  const clubId = club!.id;
  await db.insert(s.abonnement).values({ clubId, notitie: `Pilot ${kort}` });
  await db
    .insert(s.abonnementUitzondering)
    .values({ clubId, functieCode: "analyse", stand: "aan", reden: "Proef met Analyse" });

  await db.insert(s.aiKoppeling).values({ clubId });
  await db.insert(s.aiVoorstel).values({
    clubId,
    handeling: "voorstel_teamindeling",
    titel: `Oud voorstel ${kort}`,
    status: "vervallen",
    vervalreden: "verlopen",
    vervaltOp: new Date("2026-08-01T10:00:00Z"),
    afgehandeldOp: new Date("2026-08-01T10:00:00Z"),
  });
  await db.insert(s.aiWijziging).values({ clubId, direct: false, aanroep: `aanroep-${kort}` });

  const [seizoen] = await db
    .insert(s.seizoen)
    .values({ clubId, naam: "2026-2027", startdatum: "2026-07-01", einddatum: "2027-06-30", status: "actief" })
    .returning();
  await db.insert(s.seizoenConcept).values({ clubId });
  const [veteranen] = await db.insert(s.veteranencategorie).values({ clubId, naam: "Heren 35+" }).returning();
  await db.insert(s.spelvorm).values({ clubId, seizoenId: seizoen!.id, categorie: "O11", ...spelvorm8 });
  const [lichting] = await db.insert(s.lichting).values({ clubId, naam: "Onderbouw" }).returning();
  await db
    .insert(s.lichtingCategorie)
    .values({ clubId, lichtingId: lichting!.id, categorie: "JO", leeftijdsklasse: 11 });
  const [accommodatie] = await db.insert(s.accommodatie).values({ clubId, naam: `Sportpark ${kort}` }).returning();
  const [veld] = await db
    .insert(s.veld)
    .values({
      clubId,
      accommodatieId: accommodatie!.id,
      naam: "Veld 2",
      ondergrond: "kunstgras",
      afmeting: "heel",
      verlichting: true,
      opdeling: "helften",
    })
    .returning();
  const [team] = await db
    .insert(s.team)
    .values({ clubId, seizoenId: seizoen!.id, categorie: "JO", leeftijdsklasse: 11, volgnummer: 2, ...spelvorm8 })
    .returning();
  await db.insert(s.vasteTraining).values({
    clubId,
    teamId: team!.id,
    dag: 2,
    begintijd: "17:30",
    eindtijd: "18:45",
    veldId: veld!.id,
    deelveld: "A",
  });

  const [speler] = await db
    .insert(s.speler)
    .values({ clubId, voornaam: "Daan", tussenvoegsel: "van der", achternaam: `Berg ${kort}`, geboortejaar: 2016 })
    .returning();
  await db.insert(s.contactpersoon).values({ clubId, spelerId: speler!.id, volgorde: 1, naam: `Ouder ${kort}` });
  await db.insert(s.beschikbaarheid).values({ clubId, spelerId: speler!.id, soort: "geblesseerd", van: "2026-12-01" });
  const [lidmaatschap] = await db
    .insert(s.teamlidmaatschap)
    .values({ clubId, teamId: team!.id, seizoenId: seizoen!.id, spelerId: speler!.id, rugnummer: 7 })
    .returning();
  const [spelerimport] = await db.insert(s.spelerimport).values({ clubId, bestandsnaam: "leden.csv" }).returning();
  await db.insert(s.spelerimportRegel).values({
    clubId,
    importId: spelerimport!.id,
    spelerId: speler!.id,
    soort: "nieuw",
    nieuweWaarden: { voornaam: "Daan" },
  });

  const [account] = await db
    .insert(s.account)
    .values({ email: `sanne.${kort.toLowerCase()}@voorbeeld.nl`, voornaam: "Sanne", achternaam: `de Vries ${kort}` })
    .returning();
  const [staflid] = await db
    .insert(s.staflid)
    .values({ clubId, accountId: account!.id, clubrol: "clubbeheerder" })
    .returning();
  await db.insert(s.staflidLichting).values({ clubId, staflidId: staflid!.id, lichtingId: lichting!.id });
  await db.insert(s.stafrol).values({ clubId, staflidId: staflid!.id, teamId: team!.id, rol: "coach" });
  await db.insert(s.uitnodiging).values({
    clubId,
    staflidId: staflid!.id,
    email: account!.email,
    status: "verstuurd",
    tokenHash: `hash-${kort}`,
    verstuurdOp: new Date(),
    verlooptOp: new Date(Date.now() + 14 * 86_400_000),
  });
  await db.insert(s.idempotentie).values({ clubId, staflidId: staflid!.id, sleutel: `sleutel-${kort}`, route: "POST /test" });
  await db.insert(s.analysefilter).values({ clubId, staflidId: staflid!.id, filters: { seizoen: null, lichting: null, categorie: null, team: null } });
  const [wedstrijd] = await db
    .insert(s.wedstrijd)
    .values({
      clubId,
      teamId: team!.id,
      aanvang: new Date("2026-12-12T09:00:00Z"),
      tegenstander: `Tegenstander ${kort}`,
      thuisUit: "thuis",
      soort: "competitie",
      spelvorm: team!.spelvorm,
      periodes: team!.periodes,
      minutenPerPeriode: team!.minutenPerPeriode,
      timeOut: team!.timeOut,
      wisselregel: team!.wisselregel,
      maxWissels: team!.maxWissels,
      veldafmeting: team!.veldafmeting,
    })
    .returning();
  await db.insert(s.wedstrijdspeler).values({ clubId, wedstrijdId: wedstrijd!.id, spelerId: speler!.id, basis: true, vak: 1 });
  await db.insert(s.gebeurtenissoort).values({ clubId, naam: `Balverovering ${kort}` });
  await db.insert(s.gebeurtenis).values({
    clubId,
    wedstrijdId: wedstrijd!.id,
    soort: "doelpunt_voor",
    periode: 1,
    seconde: 300,
    tijdstip: new Date("2026-12-12T09:05:00Z"),
    toestel: `toestel-${kort}`,
    spelerId: speler!.id,
  });
  const [training] = await db
    .insert(s.training)
    .values({ clubId, teamId: team!.id, datum: "2026-12-14", begintijd: "17:30", eindtijd: "18:45", thema: "Positiespel" })
    .returning();
  const [oefening] = await db.insert(s.oefening).values({ clubId, naam: `Rondo ${kort}`, duur: 15 }).returning();
  await db.insert(s.trainingsonderdeel).values({ clubId, trainingId: training!.id, volgorde: 1, oefeningId: oefening!.id, duur: 15 });
  await db.insert(s.aanwezigheid).values({ clubId, trainingId: training!.id, spelerId: speler!.id, status: "aanwezig" });
  await db.insert(s.privacyverzoek).values({
    clubId,
    persoonsoort: "speler",
    persoonId: speler!.id,
    soort: "inzage",
    ingediendDoor: "ouder_verzorger",
    ontvangenOp: "2026-12-01",
  });
  await db.insert(s.logboek).values({
    clubId,
    actorStaflidId: staflid!.id,
    kanaal: "beheermodule",
    actie: "gewijzigd",
    objecttype: "teamlidmaatschap",
    objectId: lidmaatschap!.id,
    spelerId: speler!.id,
    wijzigingen: [{ veld: "achternaam", oud: "Berg", nieuw: `Berg ${kort}` }],
  });

  return {
    clubId,
    seizoenId: seizoen!.id,
    veteranencategorieId: veteranen!.id,
    lichtingId: lichting!.id,
    accommodatieId: accommodatie!.id,
    veldId: veld!.id,
    teamId: team!.id,
    spelerId: speler!.id,
    accountId: account!.id,
    staflidId: staflid!.id,
  };
}
