/**
 * S23 Inzage en Export: alle gegevens over één speler of staflid, als JSON en als PDF.
 *
 * Bewust niet in het overzicht: gegevens van andere personen. Bij de logboekregels die een staflid
 * zelf heeft geschreven staan daarom alleen tijd, actie en soort object, zonder de gewijzigde waarden
 * (die gaan over spelers of andere stafleden). Bij een wissel of assist staat de andere speler er niet bij.
 *
 * Een staflid krijgt hier wat onder de club valt. Voor sessies, inlogpogingen en het akkoord met de
 * voorwaarden is langshetveld.nl zelf verantwoordelijk (besluit J1); die ziet de club niet.
 */
import {
  CLUBROL_LABEL,
  DIPLOMA_LABEL,
  TEAMROL_LABEL,
  type Diploma,
  type Gegevensoverzicht,
  type Teamrol,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import PDFDocument from "pdfkit";
import type { Database } from "../db/verbinding.js";
import { voorstellenOver } from "./aivoorstel.js";
import { nietGevonden } from "./fout.js";
import { spelernaam, staflidnaam } from "./privacy.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "./teamnaam.js";

type Waarde = string | number | boolean | null;
type Item = Record<string, Waarde>;

const lokaleTijd = (kolom: string) =>
  sql.raw(`to_char(${kolom} at time zone 'Europe/Amsterdam', 'YYYY-MM-DD HH24:MI')`);

const wijzigingTekst = (w: unknown): string | null => {
  if (!Array.isArray(w) || w.length === 0) return null;
  const t = (v: unknown) => (v === null || v === undefined ? "leeg" : typeof v === "object" ? JSON.stringify(v) : String(v));
  return w.map((x: { veld?: string; oud?: unknown; nieuw?: unknown }) => `${x.veld}: ${t(x.oud)} → ${t(x.nieuw)}`).join("; ");
};

type Logrij = { tijd: string; actie: string; objecttype: string; objectnaam: string | null; wie: string; kanaal: string; wijzigingen: unknown };

async function logboekOver(db: Database, kolom: "speler_id" | "staflid_id", id: string): Promise<Item[]> {
  const r = await db.execute<Logrij>(sql`
    select ${lokaleTijd("l.tijd")} as tijd, l.actie, l.objecttype, l.objectnaam, l.kanaal, l.wijzigingen,
      case when l.actor_staflid_id is null and l.kanaal = 'ai_koppeling' then 'MCP-koppeling (clubsleutel)' when l.actor_staflid_id is null then 'Systeem' else ${staflidnaam("ast", "aa")} end as wie
    from logboek l
    left join staflid ast on ast.id = l.actor_staflid_id left join account aa on aa.id = ast.account_id
    where l.${sql.raw(kolom)} = ${id}::uuid order by l.tijd, l.id`);
  return r.rows.map((x) => ({
    Tijd: x.tijd,
    Actie: x.actie,
    Object: x.objectnaam ? `${x.objecttype} ${x.objectnaam}` : x.objecttype,
    Door: x.wie,
    Kanaal: x.kanaal,
    Wijzigingen: wijzigingTekst(x.wijzigingen),
  }));
}

/** Eerdere en lopende privacyverzoeken van deze persoon (S23). */
async function verzoekenVan(db: Database, soort: "speler" | "staflid", id: string): Promise<Item[]> {
  const r = await db.execute<{ soort: string; ingediend_door: string; ontvangen: string; status: string; afgehandeld: string | null; uitkomst: string | null }>(sql`
    select soort, ingediend_door, ontvangen_op::text as ontvangen, status, ${lokaleTijd("afgehandeld_op")} as afgehandeld, uitkomst
    from privacyverzoek where persoonsoort = ${soort} and persoon_id = ${id}::uuid order by ontvangen_op, aangemaakt_op`);
  return r.rows.map((v) => ({
    Soort: leesbaar(v.soort),
    "Ingediend door": leesbaar(v.ingediend_door),
    Ontvangen: v.ontvangen,
    Status: leesbaar(v.status),
    Afgehandeld: v.afgehandeld,
    Uitkomst: v.uitkomst,
  }));
}

/** Een waarde uit een keuzelijst als gewone tekst: "gele_kaart" wordt "gele kaart". */
const leesbaar = (waarde: string): string => waarde.replaceAll("_", " ");

/** Selecties, gebeurtenissen en aanwezigheid van een speler (stap 4). */
async function wedstrijdenEnTrainingen(db: Database, id: string) {
  const teamjoin = sql`join team t on t.club_id = x.club_id and t.id = x.team_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id`;
  const selecties = await db.execute<Teamnaamrij & { aanvang: string; tegenstander: string; basis: boolean; vak: number | null; rugnummer: number | null }>(sql`
    select ${lokaleTijd("x.aanvang")} as aanvang, x.tegenstander, ${teamnaamKolommen}, ws.basis, ws.vak, ws.rugnummer
    from wedstrijdspeler ws join wedstrijd x on x.club_id = ws.club_id and x.id = ws.wedstrijd_id ${teamjoin}
    where ws.speler_id = ${id}::uuid order by x.aanvang, x.id`);
  const gebeurtenissen = await db.execute<
    Teamnaamrij & { aanvang: string; tegenstander: string; soort: string; eigen: string | null; periode: number | null; seconde: number | null; tweede: boolean; toelichting: string | null; ingetrokken: boolean }
  >(sql`
    select ${lokaleTijd("x.aanvang")} as aanvang, x.tegenstander, ${teamnaamKolommen}, g.soort, gs.naam as eigen, g.periode, g.seconde,
      g.speler_id is distinct from ${id}::uuid as tweede, g.toelichting,
      exists (select 1 from gebeurtenis i where i.club_id = g.club_id and i.verwijst_naar = g.id and i.soort = 'ingetrokken') as ingetrokken
    from gebeurtenis g join wedstrijd x on x.club_id = g.club_id and x.id = g.wedstrijd_id ${teamjoin}
    left join gebeurtenissoort gs on gs.club_id = g.club_id and gs.id = g.gebeurtenissoort_id
    where ${id}::uuid in (g.speler_id, g.tweede_speler_id) order by x.aanvang, x.id, g.periode, g.seconde, g.volgnummer`);
  const aanwezig = await db.execute<Teamnaamrij & { soort: string; datum: string; status: string; reden: string | null }>(sql`
    select x.soort, x.datum, ${teamnaamKolommen}, x.status, x.reden
    from (
      select a.club_id, tr.team_id, 'training' as soort, tr.datum::text as datum, a.status, a.reden
      from aanwezigheid a join training tr on tr.club_id = a.club_id and tr.id = a.training_id where a.speler_id = ${id}::uuid
      union all
      select a.club_id, w.team_id, 'wedstrijd', to_char(w.aanvang at time zone 'Europe/Amsterdam', 'YYYY-MM-DD'), a.status, a.reden
      from aanwezigheid a join wedstrijd w on w.club_id = a.club_id and w.id = a.wedstrijd_id where a.speler_id = ${id}::uuid
    ) x ${teamjoin} order by x.datum, x.soort`);
  const rol = (g: { soort: string; tweede: boolean }): string | null =>
    g.soort === "wissel" ? (g.tweede ? "erin" : "eruit") : g.tweede ? (g.soort === "doelpunt_voor" ? "assist" : "tweede speler") : null;
  return [
    {
      titel: "Wedstrijdselecties",
      items: selecties.rows.map((x) => ({
        Wedstrijd: x.aanvang,
        Team: naamVan(x),
        Tegenstander: x.tegenstander,
        Opstelling: x.basis ? "basis" : "wissel",
        Vak: x.vak,
        Rugnummer: x.rugnummer,
      })),
    },
    {
      titel: "Gebeurtenissen in wedstrijden",
      items: gebeurtenissen.rows.map((g) => ({
        Wedstrijd: g.aanvang,
        Team: naamVan(g),
        Tegenstander: g.tegenstander,
        Gebeurtenis: g.eigen ?? leesbaar(g.soort),
        Rol: rol(g),
        Periode: g.periode,
        Minuut: g.seconde === null ? null : Math.floor(g.seconde / 60) + 1,
        Toelichting: g.toelichting,
        Ingetrokken: g.ingetrokken,
      })),
    },
    {
      titel: "Aanwezigheid",
      items: aanwezig.rows.map((a) => ({ Datum: a.datum, Soort: a.soort, Team: naamVan(a), Status: leesbaar(a.status), Reden: a.reden })),
    },
  ];
}

async function clubnaam(db: Database): Promise<string> {
  const r = await db.execute<{ naam: string }>(sql`select naam from club where id = huidige_club()`);
  return r.rows[0]!.naam;
}

export async function gegevensSpeler(db: Database, id: string): Promise<Gegevensoverzicht> {
  const r = await db.execute<{
    naam: string;
    voornaam: string | null;
    tussenvoegsel: string | null;
    achternaam: string | null;
    geboortejaar: number;
    geslacht: string | null;
    knvb_relatienummer: string | null;
    voorkeursvoet: string | null;
    voorkeursposities: string[];
    status: string;
    vertrekdatum: string | null;
    profielfoto: string | null;
    foto_toestemming: boolean | null;
    foto_toestemming_datum: string | null;
    aangemaakt: string;
  }>(sql`
    select ${spelernaam("sp")} as naam, sp.voornaam, sp.tussenvoegsel, sp.achternaam, sp.geboortejaar, sp.geslacht,
      sp.knvb_relatienummer, sp.voorkeursvoet, sp.voorkeursposities, sp.status, sp.vertrekdatum::text, sp.profielfoto,
      sp.foto_toestemming, sp.foto_toestemming_datum::text, ${lokaleTijd("sp.aangemaakt_op")} as aangemaakt
    from speler sp where sp.id = ${id}::uuid`);
  const sp = r.rows[0];
  if (!sp) throw nietGevonden();
  const teams = await db.execute<Teamnaamrij & { seizoen: string; type: string; rugnummer: number | null; van: string; tot: string | null; reden: string | null }>(sql`
    select z.naam as seizoen, ${teamnaamKolommen}, m.type, m.rugnummer, m.begonnen_op::text as van, m.beeindigd_op::text as tot, m.einde_reden as reden
    from teamlidmaatschap m
    join team t on t.club_id = m.club_id and t.id = m.team_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    join seizoen z on z.id = m.seizoen_id
    where m.speler_id = ${id}::uuid order by m.begonnen_op, z.naam`);
  const contacten = await db.execute<{ naam: string; relatie: string | null; email: string | null; telefoon: string | null }>(sql`
    select naam, relatie, email, telefoon from contactpersoon where speler_id = ${id}::uuid order by volgorde`);
  const beschikbaar = await db.execute<{ soort: string; van: string; tot: string | null }>(sql`
    select soort, van::text, tot::text from beschikbaarheid where speler_id = ${id}::uuid order by van`);
  return {
    persoon: { soort: "speler", id, naam: sp.naam },
    club: await clubnaam(db),
    opgemaaktOp: new Date().toISOString(),
    onderdelen: [
      {
        titel: "Persoonsgegevens",
        items: [
          {
            Voornaam: sp.voornaam,
            Tussenvoegsel: sp.tussenvoegsel,
            Achternaam: sp.achternaam,
            Geboortejaar: sp.geboortejaar,
            Geslacht: sp.geslacht,
            "KNVB-relatienummer": sp.knvb_relatienummer,
            Voorkeursvoet: sp.voorkeursvoet,
            Voorkeursposities: sp.voorkeursposities.join(", ") || null,
            Status: sp.status,
            Vertrekdatum: sp.vertrekdatum,
            Profielfoto: sp.profielfoto !== null,
            "Toestemming foto": sp.foto_toestemming,
            "Datum toestemming": sp.foto_toestemming_datum,
            "Vastgelegd op": sp.aangemaakt,
          },
        ],
      },
      {
        titel: "Teams",
        items: teams.rows.map((t) => ({
          Seizoen: t.seizoen,
          Team: naamVan(t),
          Soort: t.type,
          Rugnummer: t.rugnummer,
          Van: t.van,
          Tot: t.tot,
          Reden: t.reden,
        })),
      },
      { titel: "Contactpersonen", items: contacten.rows.map((c) => ({ Naam: c.naam, Relatie: c.relatie, "E-mailadres": c.email, Telefoon: c.telefoon })) },
      { titel: "Beschikbaarheid", items: beschikbaar.rows.map((b) => ({ Soort: b.soort, Van: b.van, Tot: b.tot })) },
      ...(await wedstrijdenEnTrainingen(db, id)),
      { titel: "Privacyverzoeken", items: await verzoekenVan(db, "speler", id) },
      { titel: "Voorstellen via de MCP-koppeling", items: (await voorstellenOver(db, id)).map((v) => ({ ...v })) },
      { titel: "Logboek", items: await logboekOver(db, "speler_id", id) },
    ],
  };
}

export async function gegevensStaflid(db: Database, id: string): Promise<Gegevensoverzicht> {
  const r = await db.execute<{
    naam: string;
    voornaam: string | null;
    achternaam: string | null;
    email: string | null;
    telefoon: string | null;
    diplomas: Diploma[] | null;
    diploma_toelichting: string | null;
    profielfoto: string | null;
    account_status: string | null;
    laatst_ingelogd: string | null;
    tweestap_sinds: string | null;
    clubrol: string;
    tc_hele_club: boolean;
    status: string;
    lichtingen: string[];
  }>(sql`
    select ${staflidnaam("s", "a")} as naam, a.voornaam, a.achternaam, a.email, a.telefoon, a.diplomas, a.diploma_toelichting,
      a.profielfoto, a.status as account_status, ${lokaleTijd("a.laatst_ingelogd_op")} as laatst_ingelogd,
      ${lokaleTijd("a.tweestap_actief_sinds")} as tweestap_sinds, s.clubrol, s.tc_hele_club, s.status,
      array(select li.naam from staflid_lichting sl join lichting li on li.id = sl.lichting_id
            where sl.staflid_id = s.id order by li.naam) as lichtingen
    from staflid s left join account a on a.id = s.account_id where s.id = ${id}::uuid`);
  const st = r.rows[0];
  if (!st) throw nietGevonden();
  const rollen = await db.execute<Teamnaamrij & { seizoen: string; rol: Teamrol; van: string; tot: string | null }>(sql`
    select z.naam as seizoen, ${teamnaamKolommen}, r.rol, r.begonnen_op::text as van, r.beeindigd_op::text as tot
    from stafrol r
    join team t on t.club_id = r.club_id and t.id = r.team_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    join seizoen z on z.id = t.seizoen_id
    where r.staflid_id = ${id}::uuid order by r.begonnen_op, z.naam`);
  const uitnodigingen = await db.execute<{ email: string; soort: string; status: string; verstuurd: string | null; verloopt: string | null }>(sql`
    select email, soort, status, ${lokaleTijd("verstuurd_op")} as verstuurd, ${lokaleTijd("verloopt_op")} as verloopt
    from uitnodiging where staflid_id = ${id}::uuid order by aangemaakt_op`);
  const door = await db.execute<{ tijd: string; actie: string; objecttype: string; objectnaam: string | null; kanaal: string }>(sql`
    select ${lokaleTijd("tijd")} as tijd, actie, objecttype, objectnaam, kanaal from logboek
    where actor_staflid_id = ${id}::uuid order by tijd, id`);
  return {
    persoon: { soort: "staflid", id, naam: st.naam },
    club: await clubnaam(db),
    opgemaaktOp: new Date().toISOString(),
    onderdelen: [
      {
        titel: "Account",
        items: [
          {
            Voornaam: st.voornaam,
            Achternaam: st.achternaam,
            "E-mailadres": st.email,
            Telefoon: st.telefoon,
            "Diploma's": (st.diplomas ?? []).map((d) => DIPLOMA_LABEL[d]).join(", ") || null,
            "Toelichting diploma's": st.diploma_toelichting,
            Profielfoto: st.profielfoto !== null,
            Account: st.account_status,
            "Laatst ingelogd": st.laatst_ingelogd,
            "Tweestapsverificatie sinds": st.tweestap_sinds,
          },
        ],
      },
      {
        titel: "Clubrol",
        items: [
          {
            Clubrol: st.clubrol === "geen" ? "Geen" : CLUBROL_LABEL[st.clubrol as keyof typeof CLUBROL_LABEL],
            Bereik: st.clubrol === "technisch_coordinator" ? (st.tc_hele_club ? "Hele club" : st.lichtingen.join(", ")) : null,
            Status: st.status,
          },
        ],
      },
      {
        titel: "Teamrollen",
        items: rollen.rows.map((x) => ({ Seizoen: x.seizoen, Team: naamVan(x), Rol: TEAMROL_LABEL[x.rol], Van: x.van, Tot: x.tot })),
      },
      {
        titel: "Uitnodigingen",
        items: uitnodigingen.rows.map((u) => ({ "E-mailadres": u.email, Soort: u.soort, Status: u.status, Verstuurd: u.verstuurd, Verloopt: u.verloopt })),
      },
      { titel: "Privacyverzoeken", items: await verzoekenVan(db, "staflid", id) },
      { titel: "Logboek over deze persoon", items: await logboekOver(db, "staflid_id", id) },
      {
        titel: "Logboek: handelingen van deze persoon",
        items: door.rows.map((x) => ({ Tijd: x.tijd, Actie: x.actie, Object: x.objectnaam ? `${x.objecttype} ${x.objectnaam}` : x.objecttype, Kanaal: x.kanaal })),
      },
    ],
  };
}

/** Het standaardlettertype kent alleen Windows-1252: de pijl wordt "->". */
const toon = (v: Waarde): string => (v === null ? "–" : v === true ? "ja" : v === false ? "nee" : String(v).replaceAll("→", "->"));

/** Het overzicht als PDF (A4, standaardlettertype). */
export function gegevensPdf(o: Gegevensoverzicht): Promise<Buffer> {
  return new Promise((klaar, mis) => {
    const doc = new PDFDocument({ size: "A4", margin: 50, info: { Title: `Gegevensoverzicht ${o.persoon.naam}`, Author: o.club } });
    const delen: Buffer[] = [];
    doc.on("data", (d: Buffer) => delen.push(d));
    doc.on("end", () => klaar(Buffer.concat(delen)));
    doc.on("error", mis);
    doc.font("Helvetica-Bold").fontSize(18).text("Gegevensoverzicht");
    doc.moveDown(0.3).font("Helvetica").fontSize(10);
    doc.text(`${o.persoon.soort === "speler" ? "Speler" : "Staflid"}: ${o.persoon.naam}`);
    doc.text(`Club: ${o.club}`);
    doc.text(`Opgemaakt op: ${new Date(o.opgemaaktOp).toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam" })}`);
    for (const deel of o.onderdelen) {
      doc.moveDown(1).font("Helvetica-Bold").fontSize(13).text(deel.titel);
      doc.moveDown(0.3).font("Helvetica").fontSize(9);
      if (deel.items.length === 0) doc.fillColor("#666").text("Geen gegevens").fillColor("black");
      for (const item of deel.items) {
        for (const [veld, waarde] of Object.entries(item)) doc.text(`${veld}: ${toon(waarde)}`);
        doc.moveDown(0.5);
      }
    }
    doc.end();
  });
}
