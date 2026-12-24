/**
 * Overzicht (S06): kerncijfers, signalen (Aandacht nodig), welkomstchecklist, recente activiteit en,
 * voor een technisch coördinator, zijn bereik. Alles in één verzoek, berekend op het moment van opvragen.
 *
 * De aantallen komen uit dezelfde functies als de lijsten waar een tik naartoe gaat (S11, S14, S18),
 * zodat Overzicht en de gefilterde lijst altijd hetzelfde aantal tonen.
 */
import {
  ALLEEN_CLUBBEHEERDER,
  BEWAARTERMIJN_SIGNAAL_DAGEN,
  ERNST_VAN,
  PRIVACYVERZOEK_SIGNAAL_DAGEN,
  RECENTE_ACTIVITEIT_AANTAL,
  SIGNAAL_MAX_REGELS,
  UITNODIGING_BINNENKORT_DAGEN,
  VOLGEND_SEIZOEN_SIGNAAL_DAGEN,
  checklistVerbergen,
  logboekzin,
  overzichtAntwoord,
  seizoenQuery,
  type OverzichtAntwoord,
  type OverzichtSignaal,
  type Signaal,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type { AuthOmgeving } from "../../auth/omgeving.js";
import type { Database } from "../../db/verbinding.js";
import type { Opslag } from "../../opslag/opslag.js";
import { inClub, teamBinnenBereik, type Beheercontext } from "../beheer.js";
import { signalenVanKoppeling } from "../aikoppeling.js";
import { anonimiseerDatum } from "../bewaartermijn.js";
import { spelernaam, staflidnaam } from "../privacy.js";
import { kiesSeizoen, seizoenKort, type Seizoen } from "../seizoen.js";
import { lijstParam } from "../sqlhulp.js";
import { OPEN_ACTIVATIE, leesStaf, staflidZichtbaar, uitnodigingStatus } from "../stafleden.js";
import { naamVan } from "../teamnaam.js";
import { eigenLichtingen, leesLichtingkeuzes, vandaag } from "./analyse.js";
import { clubParams } from "./params.js";
import { leesLogboek, logboekrijVan } from "./privacy.js";
import { leesSpelers, rijVan as spelerrijVan } from "./spelers.js";
import { leesTeams, overzichtVan } from "./teamdetail.js";

type B = Pick<Beheercontext, "heleClub" | "rol" | "functies">;
type Regel = Signaal["regels"][number];

/** "2 december": een datum (2026-12-02) of een tijdstip, in Nederlandse tijd. */
const datumTekst = (d: string | Date) => {
  const t = typeof d === "string" ? new Date(/^\d{4}-\d\d-\d\d$/.test(d) ? `${d}T12:00:00Z` : d) : d;
  return new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", day: "numeric", month: "long" }).format(t);
};
const dagenTekst = (n: number) => (n <= 0 ? "vandaag" : n === 1 ? "morgen" : `over ${n} dagen`);

/** Zet regels per soort om in signalen: alleen soorten met regels, eerst Aandacht, dan het hoogste aantal. */
function maakSignalen(per: Map<OverzichtSignaal, Regel[]>): Signaal[] {
  return [...per]
    .filter(([, regels]) => regels.length > 0)
    .map(([soort, regels]) => ({ soort, ernst: ERNST_VAN[soort], aantal: regels.length, regels: regels.slice(0, SIGNAAL_MAX_REGELS) }))
    .sort((a, b) => Number(a.ernst === "info") - Number(b.ernst === "info") || b.aantal - a.aantal);
}

type Kern = { signalen: Signaal[]; kerncijfers: OverzichtAntwoord["kerncijfers"] };

/**
 * De kerncijfers en signalen van een seizoen, binnen het bereik. Gedeeld met het bevestigingsvenster
 * van Seizoen activeren (S09), dat de signalen van het nieuwe seizoen toont.
 */
export async function kernVan(db: Database, b: B, seizoen: Seizoen): Promise<Kern> {
  const per = new Map<OverzichtSignaal, Regel[]>();
  const voeg = (soort: OverzichtSignaal, r: Regel) => per.set(soort, [...(per.get(soort) ?? []), r]);
  const vandaagStr = vandaag();

  // Teams (S11): dezelfde rijen en signalen als de teamlijst.
  const teams = await overzichtVan(db, await leesTeams(db, b, sql`t.seizoen_id = ${seizoen.id}::uuid and t.status = 'actief'`));
  const zonderCoach = teams.filter((t) => t.signalen.includes("geen_coach")).map((t) => t.id);
  const gestopt = zonderCoach.length
    ? await db.execute<{ team_id: string; tot: string }>(sql`
        select team_id, max(beeindigd_op)::text as tot from stafrol
        where rol = 'coach' and beeindigd_op is not null and team_id = any(${lijstParam(zonderCoach, "uuid")}) group by team_id`)
    : { rows: [] };
  const stopDatum = new Map(gestopt.rows.map((x) => [x.team_id, x.tot]));
  for (const t of teams) {
    if (t.signalen.includes("geen_coach")) {
      const tot = stopDatum.get(t.id);
      voeg("team_zonder_coach", { id: t.id, naam: t.naam, toelichting: tot ? `coach gestopt op ${datumTekst(tot)}` : "nog geen coach" });
    }
    if (t.signalen.includes("geen_spelers")) voeg("team_zonder_spelers", { id: t.id, naam: t.naam, toelichting: "nog geen vaste spelers" });
    if (t.signalen.includes("te_weinig_spelers")) {
      voeg("team_te_weinig_spelers", { id: t.id, naam: t.naam, toelichting: `${t.aantalVast} van ${t.spelvorm} spelers voor ${t.spelvorm}-tegen-${t.spelvorm}` });
    }
  }

  // Spelers (S14): actieve spelers binnen het bereik, met de signalen uit de spelerslijst.
  const spelers = (await leesSpelers(db, b, seizoen, sql`sp.status = 'actief'`)).map((s) => spelerrijVan(s, seizoen));
  const naam = (s: (typeof spelers)[number]) => [s.voornaam, s.tussenvoegsel, s.achternaam].filter(Boolean).join(" ");
  for (const s of spelers) {
    if (s.signalen.includes("geen_team")) voeg("speler_zonder_team", { id: s.id, naam: naam(s), toelichting: `${s.leeftijdscategorie} · geboren ${s.geboortejaar}` });
    if (s.signalen.includes("past_niet")) {
      const vast = s.teams.find((t) => t.type === "vast");
      voeg("speler_past_niet", { id: s.id, naam: naam(s), toelichting: `${s.leeftijdscategorie} in ${vast?.naam ?? "team"}` });
    }
    if (s.signalen.includes("mogelijk_dubbel")) voeg("mogelijk_dubbel", { id: s.id, naam: naam(s), toelichting: `geboren ${s.geboortejaar}` });
  }
  const zonderTeam = per.get("speler_zonder_team")?.length ?? 0;

  // Staf (S18): stafleden die dit staflid ziet; zonder rol in een team in dit seizoen.
  const staf = await leesStaf(db, b, seizoen);

  // Uitnodigingen (S18 › Uitnodigingen): open activaties, verlopen apart.
  const u = await db.execute<{ id: string; naam: string; status: string; verloopt_op: Date | null; dagen: number | null; aanvraag: Date | null }>(sql`
    select u.id, trim(a.voornaam || ' ' || a.achternaam) as naam, ${uitnodigingStatus} as status, u.verloopt_op,
      ceil(extract(epoch from (u.verloopt_op - now())) / 86400)::int as dagen, u.nieuwe_aanvraag_op as aanvraag
    from uitnodiging u join staflid s on s.id = u.staflid_id join account a on a.id = s.account_id
    where ${OPEN_ACTIVATIE} and s.status = 'actief' and ${staflidZichtbaar(b, seizoen.id)}
    order by u.verloopt_op nulls last, a.achternaam`);
  for (const x of u.rows) {
    if (x.status === "verlopen") {
      voeg("uitnodiging_verlopen", {
        id: x.id,
        naam: x.naam,
        toelichting: x.aanvraag ? `vraagt om een nieuwe uitnodiging (${datumTekst(x.aanvraag)})` : x.verloopt_op ? `verlopen op ${datumTekst(x.verloopt_op)}` : "verlopen",
      });
    } else if (x.status === "verstuurd" && x.dagen !== null && x.dagen <= UITNODIGING_BINNENKORT_DAGEN) {
      voeg("uitnodiging_verloopt_binnenkort", { id: x.id, naam: x.naam, toelichting: `verloopt ${dagenTekst(x.dagen)}` });
    }
  }

  if (b.rol === "clubbeheerder") {
    // Bewaartermijn (S32): wordt binnen 30 dagen geanonimiseerd.
    const bw = await db.execute<{ id: string; naam: string; datum: string }>(sql`
      select * from (select sp.id, ${spelernaam("sp")} as naam, ${anonimiseerDatum("sp")}::text as datum
        from speler sp where sp.status = 'vertrokken') x
      where x.datum::date <= ${vandaagStr}::date + ${BEWAARTERMIJN_SIGNAAL_DAGEN}::int order by x.datum, x.naam`);
    for (const x of bw.rows) voeg("bewaartermijn_verloopt", { id: x.id, naam: x.naam, toelichting: `wordt geanonimiseerd op ${datumTekst(x.datum)}` });

    // Privacyverzoeken (S23): open, met nog 7 dagen of minder tot de uiterste datum.
    const pv = await db.execute<{ id: string; naam: string; datum: string }>(sql`
      select v.id, v.uiterste_datum::text as datum,
        case when v.persoonsoort = 'speler' then ${spelernaam("sp")} else ${staflidnaam("st", "sa")} end as naam
      from privacyverzoek v
      left join speler sp on v.persoonsoort = 'speler' and sp.id = v.persoon_id
      left join staflid st on v.persoonsoort = 'staflid' and st.id = v.persoon_id
      left join account sa on sa.id = st.account_id
      where v.status = 'open' and v.uiterste_datum <= ${vandaagStr}::date + ${PRIVACYVERZOEK_SIGNAAL_DAGEN}::int
      order by v.uiterste_datum`);
    for (const x of pv.rows) voeg("privacyverzoek_verloopt", { id: x.id, naam: x.naam, toelichting: `afhandelen vóór ${datumTekst(x.datum)}` });

    // MCP-koppeling (S36): vervangen na vertrek van een beheerder, en verlopen.
    for (const x of await signalenVanKoppeling(db, b.functies)) voeg(x.soort, x.regel);

    // Volgend seizoen (S09): het actieve seizoen eindigt binnen 60 dagen en er is geen seizoen in voorbereiding.
    if (seizoen.status === "actief") {
      const v = await db.execute<{ dagen: number; voorbereid: boolean }>(sql`
        select (${seizoen.einddatum}::date - ${vandaagStr}::date)::int as dagen,
          exists (select 1 from seizoen where status = 'in_voorbereiding') as voorbereid`);
      const r = v.rows[0]!;
      if (r.dagen <= VOLGEND_SEIZOEN_SIGNAAL_DAGEN && !r.voorbereid) {
        voeg("volgend_seizoen_niet_voorbereid", { id: seizoen.id, naam: `Seizoen ${seizoen.naam}`, toelichting: `eindigt op ${datumTekst(seizoen.einddatum)}` });
      }
    }

    // Clubprofiel (S30): geen logo of geen clubkleuren, als die in de versie zitten. Eén eigen kleur is
    // genoeg: wie kleur 1 bewust op standaard laat en alleen kleur 2 of 3 kiest, heeft clubkleuren ingesteld.
    const c = (await db.execute<{ logo: string | null; kleuren: boolean }>(sql`
      select logo, ${heeftKleuren} as kleuren from club where id = huidige_club()`)).rows[0]!;
    if (b.functies.has("huisstijl.logo") && !c.logo) voeg("clubprofiel_onvolledig", { id: null, naam: "Logo", toelichting: "nog geen logo ingesteld" });
    if (b.functies.has("huisstijl.kleuren") && !c.kleuren) voeg("clubprofiel_onvolledig", { id: null, naam: "Clubkleuren", toelichting: "nog geen clubkleuren ingesteld" });
  }

  const verlopen = u.rows.filter((x) => x.status === "verlopen").length;
  return {
    // Een afgesloten seizoen toont geen signalen (S06, Toestanden).
    signalen: seizoen.status === "afgesloten" ? [] : maakSignalen(per).filter((s) => b.rol === "clubbeheerder" || !ALLEEN_CLUBBEHEERDER.includes(s.soort)),
    kerncijfers: {
      spelers: { metTeam: spelers.length - zonderTeam, zonderTeam },
      teams: { actief: teams.length, zonderCoach: zonderCoach.length },
      staf: { stafleden: staf.length, zonderRol: staf.filter((s) => s.rollen.length === 0).length },
      uitnodigingen: { totaal: u.rows.length, verlopen },
    },
  };
}

/** Signaal en checklist: de club heeft minstens één eigen kleur (de andere blijven standaard). */
const heeftKleuren = sql`coalesce(kleur_1, kleur_2, kleur_3) is not null`;

async function checklistVan(db: Database, b: B, seizoen: Seizoen): Promise<OverzichtAntwoord["checklist"]> {
  if (b.rol !== "clubbeheerder") return null;
  const r = (
    await db.execute<{ verborgen: boolean; huisstijl: boolean; logo: boolean; kleuren: boolean; teams: boolean; spelers: boolean; staf: boolean }>(sql`
      select c.welkomstchecklist_verborgen as verborgen, c.logo is not null as logo, ${heeftKleuren} as kleuren,
        exists (select 1 from team where seizoen_id = ${seizoen.id}::uuid) as teams,
        exists (select 1 from speler) as spelers,
        exists (select 1 from uitnodiging) as staf
      from club c where c.id = huidige_club()`)
  ).rows[0]!;
  if (r.verborgen) return null;
  const huisstijl = (r.logo || !b.functies.has("huisstijl.logo")) && (r.kleuren || !b.functies.has("huisstijl.kleuren"));
  const stappen = [
    { stap: "huisstijl" as const, klaar: huisstijl },
    { stap: "teams" as const, klaar: r.teams },
    { stap: "spelers" as const, klaar: r.spelers },
    { stap: "staf" as const, klaar: r.staf },
  ];
  const klaar = stappen.filter((s) => s.klaar).length;
  return klaar === stappen.length ? null : { stappen, klaar };
}

async function bereikVan(db: Database, b: B, seizoen: Seizoen): Promise<OverzichtAntwoord["bereik"]> {
  if (b.heleClub) return null;
  const lichtingen = await leesLichtingkeuzes(db, eigenLichtingen(b));
  const teams = await db.execute<{ id: string; categorie: "JO"; leeftijdsklasse: number | null; volgnummer: number; veteranencategorie_naam: string | null }>(sql`
    select t.id, t.categorie, t.leeftijdsklasse, t.volgnummer, v.naam as veteranencategorie_naam
    from team t left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where t.seizoen_id = ${seizoen.id}::uuid and t.status = 'actief' and ${teamBinnenBereik(b, "t")}
    order by array_position(array['JO', 'MO', 'heren', 'vrouwen', 'G', 'veteranen']::text[], t.categorie), t.leeftijdsklasse, t.volgnummer`);
  return {
    lichtingen: lichtingen.map(({ id, naam, omschrijving }) => ({ id, naam, omschrijving })),
    teams: teams.rows.map((t) => ({ id: t.id, naam: naamVan(t) })),
  };
}

async function recenteActiviteit(db: Database, opslag: Opslag, b: B): Promise<OverzichtAntwoord["recenteActiviteit"]> {
  if (b.rol !== "clubbeheerder") return [];
  // Alleen wijzigingen: geen inzage, export of inloggen.
  const rijen = await leesLogboek(db, sql`l.actie not in ('ingezien', 'geexporteerd', 'ingelogd', 'inloggen_mislukt')`, RECENTE_ACTIVITEIT_AANTAL);
  return Promise.all(
    rijen.map(async (x) => {
      const rij = await logboekrijVan(opslag, x);
      return { ...rij, omschrijving: logboekzin(rij) };
    }),
  );
}

export async function overzichtroutes(app: FastifyInstance, omg: AuthOmgeving) {
  const { pool, opslag } = omg;
  const r = app.withTypeProvider<ZodTypeProvider>();
  const tags = ["Overzicht"];

  r.get(
    "/overzicht",
    {
      config: { actie: "overzicht.inzien" },
      schema: {
        tags,
        summary: "Kerncijfers, signalen, checklist en recente activiteit in één verzoek (S06)",
        params: clubParams,
        querystring: seizoenQuery,
        response: { 200: overzichtAntwoord },
      },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        const b = req.beheer!;
        const seizoen = await kiesSeizoen(db, req.query.seizoen);
        const kern = await kernVan(db, b, seizoen);
        return {
          seizoen: seizoenKort(seizoen),
          kanWordenGeactiveerd: seizoen.status === "in_voorbereiding" && seizoen.startdatum <= vandaag(),
          checklist: await checklistVan(db, b, seizoen),
          ...kern,
          recenteActiviteit: await recenteActiviteit(db, opslag, b),
          bereik: await bereikVan(db, b, seizoen),
          berekendOp: new Date().toISOString(),
        };
      }),
  );

  r.put(
    "/overzicht/checklist",
    {
      config: { actie: "club.wijzigen" },
      schema: { tags, summary: "Welkomstchecklist verbergen of weer tonen (S06, flow 6.1)", params: clubParams, body: checklistVerbergen, response: { 200: checklistVerbergen } },
    },
    async (req) =>
      inClub(pool, req, async (db) => {
        await db.execute(sql`update club set welkomstchecklist_verborgen = ${req.body.verborgen} where id = huidige_club()`);
        return req.body;
      }),
  );
}
