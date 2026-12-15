/**
 * S17 Spelers importeren (besluit B7): beoordelen per regel (stap 03 en 04), uitvoeren op de achtergrond
 * en binnen 24 uur ongedaan maken. Controleren en uitvoeren gebruiken dezelfde beoordeling, zodat de
 * tellers in stap 03 kloppen met wat de import doet.
 */
import {
  leesImportregel,
  normaliseerTeamnaam,
  type Geslacht,
  type ImportControle,
  type ImportKeuzes,
  type Importwaarden,
  type VOORKEURSVOET,
} from "@langshetveld/shared";
import { sql } from "drizzle-orm";
import type { Database } from "../db/verbinding.js";
import { log } from "../api/logboek.js";
import { naamVan, teamnaamKolommen, type Teamnaamrij } from "../api/teamnaam.js";
import type { Tabel } from "../opslag/tabel.js";

/** De velden van een speler die een import kan zetten. */
export type Spelervelden = {
  voornaam: string;
  tussenvoegsel: string | null;
  achternaam: string;
  geboortejaar: number;
  geslacht: Geslacht | null;
  knvbRelatienummer: string | null;
  voorkeursvoet: (typeof VOORKEURSVOET)[number] | null;
};
const VELDEN = ["voornaam", "tussenvoegsel", "achternaam", "geboortejaar", "geslacht", "knvbRelatienummer", "voorkeursvoet"] as const;
const KOLOM: Record<keyof Spelervelden, string> = {
  voornaam: "voornaam",
  tussenvoegsel: "tussenvoegsel",
  achternaam: "achternaam",
  geboortejaar: "geboortejaar",
  geslacht: "geslacht",
  knvbRelatienummer: "knvb_relatienummer",
  voorkeursvoet: "voorkeursvoet",
};

type Bestaande = Spelervelden & { id: string; status: "actief" | "vertrokken" };

/** Regels van het bestand volgens de koppeling; alleen gekoppelde kolommen worden gelezen. */
export function regelsVolgensKeuzes(tabel: Tabel, keuzes: ImportKeuzes, huidigJaar = new Date().getFullYear()) {
  const overslaan = new Set(keuzes.overslaan);
  return tabel.regels.map((r) => {
    if (overslaan.has(r.regel)) return { regel: r.regel, overgeslagen: true as const };
    const cellen = Object.fromEntries(keuzes.kolommen.map((k) => [k.veld, r.cellen[k.index] ?? null]));
    return { regel: r.regel, overgeslagen: false as const, uitkomst: leesImportregel(cellen, huidigJaar) };
  });
}

const sleutelNaam = (v: { voornaam: string; achternaam: string; geboortejaar: number }) =>
  `${v.voornaam.trim().toLowerCase()}|${v.achternaam.trim().toLowerCase()}|${v.geboortejaar}`;

/** Alle spelers van de club (niet geanonimiseerd), om regels te herkennen zonder query per regel. */
export class Spelerindex {
  private perKnvb = new Map<string, Bestaande>();
  private perNaam = new Map<string, Bestaande[]>();

  static async laad(db: Database): Promise<Spelerindex> {
    const r = await db.execute<Bestaande>(sql`
      select id, voornaam, tussenvoegsel, achternaam, geboortejaar, geslacht, knvb_relatienummer as "knvbRelatienummer",
        voorkeursvoet, status
      from speler where status <> 'geanonimiseerd'`);
    const index = new Spelerindex();
    for (const s of r.rows) index.voegToe(s);
    return index;
  }

  voegToe(s: Bestaande) {
    if (s.knvbRelatienummer) this.perKnvb.set(s.knvbRelatienummer.toLowerCase(), s);
    const k = sleutelNaam(s);
    this.perNaam.set(k, [...(this.perNaam.get(k) ?? []), s]);
  }

  /** Herkend op KNVB-relatienummer, anders op naam en geboortejaar (S17). */
  zoek(w: Importwaarden): { speler: Bestaande } | { fout: string } | null {
    if (w.knvbRelatienummer) {
      const s = this.perKnvb.get(w.knvbRelatienummer.toLowerCase());
      if (s) return { speler: s };
    }
    const kandidaten = this.perNaam.get(sleutelNaam(w)) ?? [];
    if (kandidaten.length > 1) return { fout: "Er zijn meerdere spelers met deze naam en dit geboortejaar; vul het KNVB-relatienummer in" };
    const s = kandidaten[0];
    if (!s) return null;
    if (w.knvbRelatienummer && s.knvbRelatienummer && s.knvbRelatienummer.toLowerCase() !== w.knvbRelatienummer.toLowerCase()) {
      return { fout: `Er is al een speler met deze naam en dit geboortejaar, met KNVB-relatienummer ${s.knvbRelatienummer}` };
    }
    return { speler: s };
  }
}

type Team = { id: string; naam: string };

/** Teams in het seizoen die niet zijn gearchiveerd, op genormaliseerde naam. */
export async function teamsInSeizoen(db: Database, seizoenId: string): Promise<Map<string, Team>> {
  const r = await db.execute<Teamnaamrij & { id: string }>(sql`
    select t.id, ${teamnaamKolommen} from team t
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where t.seizoen_id = ${seizoenId}::uuid and t.status = 'actief'`);
  return new Map(r.rows.map((t) => [normaliseerTeamnaam(naamVan(t)), { id: t.id, naam: naamVan(t) }]));
}

/** Het team voor een naam uit het bestand: eerst de keuze uit stap 04, anders herkend op naam. */
export function teamVoor(naam: string, keuzes: ImportKeuzes, teams: Map<string, Team>): Team | null {
  const gekozen = keuzes.teams.find((t) => normaliseerTeamnaam(t.naam) === normaliseerTeamnaam(naam));
  if (gekozen) return gekozen.teamId ? ([...teams.values()].find((t) => t.id === gekozen.teamId) ?? null) : null;
  return teams.get(normaliseerTeamnaam(naam)) ?? null;
}

export type Beoordeling =
  | { soort: "fout"; reden: string }
  | { soort: "nieuw"; velden: Spelervelden }
  | { soort: "bijgewerkt" | "ongewijzigd"; speler: Bestaande; wijzigingen: Partial<Spelervelden> };

/** Wat een regel doet met de spelers (zonder team). Een lege cel wist nooit een bestaande waarde. */
export function beoordeel(w: Importwaarden, index: Spelerindex, gezien: Map<string, number>, regel: number): Beoordeling {
  const gevonden = index.zoek(w);
  if (gevonden && "fout" in gevonden) return { soort: "fout", reden: gevonden.fout };
  const sleutel = gevonden ? `id:${gevonden.speler.id}` : `naam:${sleutelNaam(w)}`;
  const eerder = gezien.get(sleutel) ?? (w.knvbRelatienummer ? gezien.get(`knvb:${w.knvbRelatienummer.toLowerCase()}`) : undefined);
  if (eerder !== undefined) return { soort: "fout", reden: `Deze speler staat al op regel ${eerder}` };
  gezien.set(sleutel, regel);
  if (w.knvbRelatienummer) gezien.set(`knvb:${w.knvbRelatienummer.toLowerCase()}`, regel);

  const velden: Spelervelden = {
    voornaam: w.voornaam,
    tussenvoegsel: w.tussenvoegsel,
    achternaam: w.achternaam,
    geboortejaar: w.geboortejaar,
    geslacht: w.geslacht,
    knvbRelatienummer: w.knvbRelatienummer,
    voorkeursvoet: w.voorkeursvoet,
  };
  if (!gevonden) return { soort: "nieuw", velden };
  const s = gevonden.speler;
  if (s.status === "vertrokken") return { soort: "fout", reden: "Deze speler is vertrokken; zet hem eerst terug (Spelers › Vertrokken)" };
  const wijzigingen: Partial<Spelervelden> = {};
  for (const v of VELDEN) {
    const nieuw = velden[v];
    if (nieuw !== null && nieuw !== s[v]) (wijzigingen as Record<string, unknown>)[v] = nieuw;
  }
  return { soort: Object.keys(wijzigingen).length ? "bijgewerkt" : "ongewijzigd", speler: s, wijzigingen };
}

type Lidmaatschap = { speler_id: string; team_id: string; team: string; rugnummer: number | null };

/** Lopende vaste lidmaatschappen in het seizoen en bezette rugnummers per team. */
export async function selecties(db: Database, seizoenId: string) {
  const r = await db.execute<Teamnaamrij & Lidmaatschap & { type: string }>(sql`
    select tl.speler_id, tl.team_id, tl.rugnummer, tl.type, ${teamnaamKolommen}
    from teamlidmaatschap tl
    join team t on t.club_id = tl.club_id and t.id = tl.team_id
    left join veteranencategorie v on v.club_id = t.club_id and v.id = t.veteranencategorie_id
    where tl.seizoen_id = ${seizoenId}::uuid and tl.beeindigd_op is null`);
  const vast = new Map<string, { teamId: string; team: string }>();
  const inTeam = new Set<string>();
  const nummers = new Set<string>();
  for (const l of r.rows) {
    if (l.type === "vast") vast.set(l.speler_id, { teamId: l.team_id, team: naamVan(l) });
    inTeam.add(`${l.team_id}|${l.speler_id}`);
    if (l.rugnummer !== null) nummers.add(`${l.team_id}|${l.rugnummer}`);
  }
  return { vast, inTeam, nummers };
}
export type Selecties = Awaited<ReturnType<typeof selecties>>;

export type Teamactie = { teamId: string; team: string; rugnummer: number | null } | null;

/**
 * Stap 04: of de speler in het team komt. Een speler die al vast in een ander team speelt, wordt niet
 * verplaatst; een bezet rugnummer valt weg. Beide komen als melding terug.
 */
export function beoordeelTeam(
  w: Importwaarden,
  spelerId: string | null,
  keuzes: ImportKeuzes,
  teams: Map<string, Team> | null,
  sel: Selecties | null,
): { actie: Teamactie; melding: string | null } {
  if (!w.team || !teams || !sel) return { actie: null, melding: null };
  const team = teamVoor(w.team, keuzes, teams);
  if (!team) return { actie: null, melding: null };
  if (spelerId) {
    if (sel.inTeam.has(`${team.id}|${spelerId}`)) return { actie: null, melding: null };
    const elders = sel.vast.get(spelerId);
    if (elders) return { actie: null, melding: `Staat al vast in ${elders.team}; niet verplaatst naar ${team.naam}` };
  }
  if (w.rugnummer !== null && sel.nummers.has(`${team.id}|${w.rugnummer}`)) {
    return { actie: { teamId: team.id, team: team.naam, rugnummer: null }, melding: `Rugnummer ${w.rugnummer} is al vergeven in ${team.naam}; zonder rugnummer toegevoegd` };
  }
  return { actie: { teamId: team.id, team: team.naam, rugnummer: w.rugnummer }, melding: null };
}

/** Stap 03 en 04: de controle, zonder iets op te slaan. */
export async function controleer(
  db: Database,
  tabel: Tabel,
  keuzes: ImportKeuzes,
  seizoenId: string,
): Promise<ImportControle> {
  const index = await Spelerindex.laad(db);
  const metTeam = keuzes.kolommen.some((k) => k.veld === "team");
  const teams = metTeam ? await teamsInSeizoen(db, seizoenId) : null;
  const sel = metTeam ? await selecties(db, seizoenId) : null;
  const gezien = new Map<string, number>();
  const uitslag: ImportControle = { nieuw: 0, bijgewerkt: 0, ongewijzigd: 0, fout: 0, overgeslagen: 0, fouten: [], meldingen: [], teams: null };
  const teamtelling = new Map<string, { naam: string; aantal: number }>();
  for (const r of regelsVolgensKeuzes(tabel, keuzes)) {
    if (r.overgeslagen) {
      uitslag.overgeslagen++;
      continue;
    }
    if (!r.uitkomst.ok) {
      uitslag.fout++;
      uitslag.fouten.push({ regel: r.regel, reden: r.uitkomst.reden });
      continue;
    }
    const w = r.uitkomst.waarden;
    const b = beoordeel(w, index, gezien, r.regel);
    if (b.soort === "fout") {
      uitslag.fout++;
      uitslag.fouten.push({ regel: r.regel, reden: b.reden });
      continue;
    }
    if (w.team) {
      const k = normaliseerTeamnaam(w.team);
      teamtelling.set(k, { naam: teamtelling.get(k)?.naam ?? w.team, aantal: (teamtelling.get(k)?.aantal ?? 0) + 1 });
    }
    const t = beoordeelTeam(w, b.soort === "nieuw" ? null : b.speler.id, keuzes, teams, sel);
    if (t.melding) uitslag.meldingen.push({ regel: r.regel, reden: t.melding });
    // Alleen een team erbij is ook bijwerken.
    const soort = b.soort === "ongewijzigd" && t.actie ? "bijgewerkt" : b.soort;
    uitslag[soort]++;
  }
  if (teams) {
    uitslag.teams = [...teamtelling.values()].map((t) => ({ naam: t.naam, aantal: t.aantal, team: teamVoor(t.naam, keuzes, teams) }));
  }
  return uitslag;
}

// --- Uitvoeren ---------------------------------------------------------------------------------------

export type Regelresultaat =
  | { soort: "fout"; regel: number; reden: string }
  | { soort: "overgeslagen" | "ongewijzigd" | "nieuw" | "bijgewerkt"; regel: number; melding?: string | null };

/** Past één regel toe binnen de transactie van een blok; schrijft de regel voor ongedaan maken. */
export async function pasToe(
  db: Database,
  importId: string,
  regel: ReturnType<typeof regelsVolgensKeuzes>[number],
  ctx: { index: Spelerindex; gezien: Map<string, number>; keuzes: ImportKeuzes; teams: Map<string, Team> | null; sel: Selecties | null; seizoenId: string },
): Promise<Regelresultaat> {
  if (regel.overgeslagen) return { soort: "overgeslagen", regel: regel.regel };
  if (!regel.uitkomst.ok) return { soort: "fout", regel: regel.regel, reden: regel.uitkomst.reden };
  const w = regel.uitkomst.waarden;
  const b = beoordeel(w, ctx.index, ctx.gezien, regel.regel);
  if (b.soort === "fout") return { soort: "fout", regel: regel.regel, reden: b.reden };
  const t = beoordeelTeam(w, b.soort === "nieuw" ? null : b.speler.id, ctx.keuzes, ctx.teams, ctx.sel);

  let spelerId: string;
  let oud: Record<string, unknown> | null = null;
  let nieuw: Record<string, unknown>;
  if (b.soort === "nieuw") {
    const v = b.velden;
    const r = await db.execute<{ id: string }>(sql`
      insert into speler (club_id, voornaam, tussenvoegsel, achternaam, geboortejaar, geslacht, knvb_relatienummer, voorkeursvoet)
      values (huidige_club(), ${v.voornaam}, ${v.tussenvoegsel}, ${v.achternaam}, ${v.geboortejaar}, ${v.geslacht},
        ${v.knvbRelatienummer}, ${v.voorkeursvoet})
      returning id`);
    spelerId = r.rows[0]!.id;
    ctx.index.voegToe({ ...v, id: spelerId, status: "actief" });
    nieuw = { ...v };
    await log(db, { actie: "aangemaakt", objecttype: "speler", objectId: spelerId, spelerId, importId });
  } else {
    spelerId = b.speler.id;
    nieuw = { ...b.wijzigingen };
    if (b.soort === "bijgewerkt") {
      oud = Object.fromEntries(Object.keys(b.wijzigingen).map((k) => [k, b.speler[k as keyof Spelervelden]]));
      const delen = Object.entries(b.wijzigingen).map(([k, v]) => sql`${sql.identifier(KOLOM[k as keyof Spelervelden])} = ${v}`);
      await db.execute(sql`update speler set ${sql.join(delen, sql`, `)} where id = ${spelerId}::uuid`);
      Object.assign(b.speler, b.wijzigingen);
      await log(db, {
        actie: "gewijzigd",
        objecttype: "speler",
        objectId: spelerId,
        spelerId,
        importId,
        wijzigingen: Object.keys(b.wijzigingen).map((k) => ({ veld: k, oud: oud![k], nieuw: nieuw[k] })),
      });
    }
  }
  if (t.actie) {
    const l = await db.execute<{ id: string }>(sql`
      insert into teamlidmaatschap (club_id, team_id, seizoen_id, speler_id, type, rugnummer)
      values (huidige_club(), ${t.actie.teamId}::uuid, ${ctx.seizoenId}::uuid, ${spelerId}::uuid, 'vast', ${t.actie.rugnummer})
      returning id`);
    nieuw.lidmaatschapId = l.rows[0]!.id;
    ctx.sel!.vast.set(spelerId, { teamId: t.actie.teamId, team: t.actie.team });
    ctx.sel!.inTeam.add(`${t.actie.teamId}|${spelerId}`);
    if (t.actie.rugnummer !== null) ctx.sel!.nummers.add(`${t.actie.teamId}|${t.actie.rugnummer}`);
    await log(db, { actie: "aangemaakt", objecttype: "teamlidmaatschap", objectId: l.rows[0]!.id, objectnaam: t.actie.team, spelerId, importId });
  }
  const soort = b.soort === "nieuw" ? "nieuw" : b.soort === "bijgewerkt" || t.actie ? "bijgewerkt" : "ongewijzigd";
  if (soort !== "ongewijzigd") {
    await db.execute(sql`
      insert into spelerimport_regel (club_id, import_id, speler_id, soort, oude_waarden, nieuwe_waarden)
      values (huidige_club(), ${importId}::uuid, ${spelerId}::uuid, ${soort},
        ${oud ? JSON.stringify(oud) : null}::jsonb, ${JSON.stringify(nieuw)}::jsonb)`);
  }
  return { soort, regel: regel.regel, melding: t.melding };
}

// --- Ongedaan maken ----------------------------------------------------------------------------------

type Huidig = Spelervelden & { profielfoto: string | null; status: string };

/**
 * Verwijdert nieuwe spelers en zet bijgewerkte velden terug, tenzij ze daarna met de hand zijn gewijzigd:
 * dan blijven ze staan. Lidmaatschappen die de import maakte, verdwijnen mee als ze nog lopen.
 */
export async function maakOngedaan(db: Database, importId: string) {
  const regels = await db.execute<{ speler_id: string; soort: "nieuw" | "bijgewerkt"; oude_waarden: Record<string, unknown> | null; nieuwe_waarden: Record<string, unknown> }>(sql`
    select speler_id, soort, oude_waarden, nieuwe_waarden from spelerimport_regel
    where import_id = ${importId}::uuid order by aangemaakt_op desc`);
  const uitslag = { verwijderd: 0, teruggezet: 0, blijvenStaan: 0 };
  for (const r of regels.rows) {
    const h = await db.execute<Huidig>(sql`
      select voornaam, tussenvoegsel, achternaam, geboortejaar, geslacht, knvb_relatienummer as "knvbRelatienummer",
        voorkeursvoet, profielfoto, status
      from speler where id = ${r.speler_id}::uuid for update`);
    const huidig = h.rows[0];
    if (!huidig) continue;
    const lidId = typeof r.nieuwe_waarden.lidmaatschapId === "string" ? r.nieuwe_waarden.lidmaatschapId : null;
    const gelijk = (velden: Record<string, unknown>) =>
      Object.entries(velden).every(([k, v]) => k === "lidmaatschapId" || huidig[k as keyof Spelervelden] === v);

    if (r.soort === "nieuw") {
      const ander = await db.execute(sql`
        select 1 from teamlidmaatschap where speler_id = ${r.speler_id}::uuid and id is distinct from ${lidId}::uuid
        union all select 1 from contactpersoon where speler_id = ${r.speler_id}::uuid
        union all select 1 from beschikbaarheid where speler_id = ${r.speler_id}::uuid
        limit 1`);
      if (huidig.status !== "actief" || huidig.profielfoto || ander.rows.length || !gelijk(r.nieuwe_waarden)) {
        uitslag.blijvenStaan++;
        continue;
      }
      await db.execute(sql`delete from teamlidmaatschap where speler_id = ${r.speler_id}::uuid`);
      await db.execute(sql`delete from speler where id = ${r.speler_id}::uuid`);
      await log(db, { actie: "verwijderd", objecttype: "speler", objectId: r.speler_id, spelerId: r.speler_id, importId });
      uitslag.verwijderd++;
      continue;
    }

    // Bijgewerkt: per veld terug als het nog de waarde van de import heeft.
    const terug = Object.entries(r.oude_waarden ?? {}).filter(([k]) => huidig[k as keyof Spelervelden] === r.nieuwe_waarden[k]);
    const handmatig = Object.keys(r.oude_waarden ?? {}).length > terug.length;
    if (terug.length) {
      const delen = terug.map(([k, v]) => sql`${sql.identifier(KOLOM[k as keyof Spelervelden])} = ${v}`);
      await db.execute(sql`update speler set ${sql.join(delen, sql`, `)} where id = ${r.speler_id}::uuid`);
      await log(db, {
        actie: "gewijzigd",
        objecttype: "speler",
        objectId: r.speler_id,
        spelerId: r.speler_id,
        importId,
        wijzigingen: terug.map(([k, v]) => ({ veld: k, oud: r.nieuwe_waarden[k], nieuw: v })),
      });
    }
    let lidWeg = false;
    if (lidId) {
      const weg = await db.execute(sql`delete from teamlidmaatschap where id = ${lidId}::uuid and beeindigd_op is null returning id`);
      lidWeg = weg.rows.length > 0;
    }
    if (handmatig || (lidId && !lidWeg)) uitslag.blijvenStaan++;
    else uitslag.teruggezet++;
  }
  return uitslag;
}
