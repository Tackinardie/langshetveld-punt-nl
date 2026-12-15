/**
 * S17 Spelers importeren (besluit B7) tegen een echte PostgreSQL 16, met opslag in het geheugen.
 * Fictieve club v.v. De Waterkant met JO11-2; het bestand komt uit een fictieve ledenadministratie.
 */
import { eq, sql } from "drizzle-orm";
import ExcelJS from "exceljs";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../db/schema/index.js";
import { maakPool } from "../db/verbinding.js";
import { verwerkImporten } from "../import/verwerking.js";
import { geheugenOpslag, type Geheugenopslag } from "../opslag/opslag.js";
import { herkenScheidingsteken, uitgepakteGrootte } from "../opslag/tabel.js";
import type { Browser } from "../test/auth.js";
import { maakTestapp } from "../test/auth.js";
import { ingelogdStaflid } from "../test/beheer.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";

/** Een export uit een fictieve ledenadministratie, in Windows-1252 met puntkomma's, met een adreskolom. */
const LEDENLIJST = [
  "Relatienummer;Roepnaam;Tussenvoegsel;Achternaam;Geb. datum;Geslacht;Adres;Team",
  "WKT0001;Daan;van der;Berg;15-03-2016;M;Dijkweg 1;JO11-2",
  "WKT0002;Sanne;;de Vries;02-11-2016;V;Dijkweg 2;jo11-2",
  "WKT0003;Mees;;Bakker;2016-07-01;M;Dijkweg 3;JO11-9",
  ";Zoë;;Jansen;31-02-2016;V;Dijkweg 4;",
  ";;;Leeg;2016;M;;",
  ";Lieke;;Jansen;2015-05-05;V;Dijkweg 5;",
  "WKT0001;Daan;van der;Berg;15-03-2016;M;Dijkweg 1;JO11-2",
].join("\r\n");

const kolommenVoor = (analyse: { kolommen: { index: number; voorstel: string | null }[] }) =>
  analyse.kolommen.filter((k) => k.voorstel).map((k) => ({ index: k.index, veld: k.voorstel! }));

describe.skipIf(!TEST_DATABASE_URL)("Spelers importeren (S17)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let opslag: Geheugenopslag;
  let waterkant: Testclub;
  let cb: Browser;
  let tc: Browser;
  let basis: string;
  let jo112: string;
  let lieke: string;

  const db = () => tdb.beheerDb;
  const upload = (inhoud: Buffer, type = "text/csv", naam = "ledenlijst.csv") =>
    cb.upload(`${basis}/spelers/importen?bestandsnaam=${naam}`, inhoud, type, "POST");

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    pool = maakPool(tdb.url);
    opslag = geheugenOpslag();
    app = maakTestapp(pool, opslag);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    cb = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" })).browser;
    tc = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "technisch_coordinator", heleClub: true })).browser;
    // De testclub heeft al JO11-2 met een speler; die speler en zijn gegevens halen we weg voor een schone lijst.
    for (const t of ["spelerimport_regel", "spelerimport", "teamlidmaatschap", "beschikbaarheid", "contactpersoon", "speler"]) {
      await db().execute(sql`delete from ${sql.identifier(t)}`);
    }
    const [team] = await db().select().from(s.team).where(eq(s.team.seizoenId, waterkant.seizoenId));
    jo112 = team!.id;
    // Lieke staat er al in, zonder KNVB-relatienummer en zonder geslacht.
    const [l] = await db().insert(s.speler).values({ clubId: waterkant.clubId, voornaam: "Lieke", achternaam: "Jansen", geboortejaar: 2015 }).returning();
    lieke = l!.id;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  it("herkent scheidingsteken en de uitgepakte grootte van een zip", () => {
    expect(herkenScheidingsteken('a;b;"c,d"\n1;2;3')).toBe(";");
    expect(herkenScheidingsteken("a,b,c")).toBe(",");
    expect(herkenScheidingsteken("a\tb")).toBe("\t");
    expect(uitgepakteGrootte(Buffer.from("geen zip"))).toBe(Number.POSITIVE_INFINITY);
  });

  let importId: string;
  let keuzes: { kolommen: { index: number; veld: string }[]; overslaan: number[]; teams: { naam: string; teamId: string | null }[] };

  it("stap 01: leest het bestand en stelt per kolom een veld voor; de adreskolom wordt overgeslagen en niet getoond", async () => {
    const res = await upload(Buffer.from(LEDENLIJST, "latin1"));
    expect(res.statusCode).toBe(201);
    const a = res.json();
    importId = a.id;
    expect(a.aantalRegels).toBe(7);
    expect(a.kolommen.map((k: { voorstel: string | null }) => k.voorstel)).toEqual([
      "knvbRelatienummer",
      "voornaam",
      "tussenvoegsel",
      "achternaam",
      "geboortedatum",
      "geslacht",
      null,
      "team",
    ]);
    expect(a.kolommen[1].voorbeelden).toEqual(["Daan", "Sanne", "Mees"]);
    expect(a.kolommen[6]).toMatchObject({ naam: "Adres", voorbeelden: [] });
    // Windows-1252 is herkend: de ë van Zoë is goed gelezen (zie de foutregel hieronder).
    keuzes = { kolommen: kolommenVoor(a), overslaan: [], teams: [] };
    const [rij] = await db().select().from(s.spelerimport).where(eq(s.spelerimport.id, importId));
    expect(rij!.status).toBe("concept");
    expect(opslag.bestanden.has(rij!.bestand!)).toBe(true);
  });

  it("stap 03 en 04: telt nieuw, bijgewerkt en fout, met regelnummers en de teams; er wordt niets opgeslagen", async () => {
    const res = await cb.post(`${basis}/spelers/importen/${importId}/controle`, keuzes);
    expect(res.statusCode).toBe(200);
    const c = res.json();
    expect(c).toMatchObject({ nieuw: 3, bijgewerkt: 1, ongewijzigd: 0, fout: 3, overgeslagen: 0 });
    expect(c.fouten).toEqual([
      { regel: 5, reden: "Geboortedatum is geen geldige datum (bijv. 15-03-2016)" },
      { regel: 6, reden: "Voornaam ontbreekt" },
      { regel: 8, reden: "Deze speler staat al op regel 2" },
    ]);
    expect(c.teams).toEqual([
      { naam: "JO11-2", aantal: 2, team: { id: jo112, naam: "JO11-2" } },
      { naam: "JO11-9", aantal: 1, team: null },
    ]);
    expect((await db().select().from(s.speler)).length).toBe(1);

    // Zonder verplichte kolom geen controle.
    const zonder = await cb.post(`${basis}/spelers/importen/${importId}/controle`, { ...keuzes, kolommen: keuzes.kolommen.filter((k) => k.veld !== "achternaam") });
    expect(zonder.statusCode).toBe(422);
    expect(zonder.json().velden[0].veld).toBe("kolommen");
  });

  it("importeert op de achtergrond, één tegelijk, en verwijdert daarna het bestand", async () => {
    const [voor] = await db().select().from(s.spelerimport).where(eq(s.spelerimport.id, importId));
    keuzes.teams = [{ naam: "JO11-9", teamId: jo112 }];
    keuzes.overslaan = [6];
    const res = await cb.post(`${basis}/spelers/importen/${importId}/uitvoeren`, keuzes);
    expect(res.statusCode).toBe(202);
    expect(res.json()).toMatchObject({ status: "bezig", verwerkt: 0 });
    expect((await upload(Buffer.from(LEDENLIJST, "latin1"))).json().fout).toBe("import_bezig");
    expect((await cb.post(`${basis}/spelers/importen/${importId}/uitvoeren`, keuzes)).json().fout).toBe("import_gestart");

    expect(await verwerkImporten(pool, opslag)).toBe(1);
    const st = (await cb.get(`${basis}/spelers/importen/${importId}`)).json();
    expect(st).toMatchObject({ status: "afgerond", verwerkt: 7, nieuw: 3, bijgewerkt: 1, ongewijzigd: 0, fout: 2 });
    expect(st.ongedaanMakenTot).not.toBeNull();
    expect(opslag.bestanden.has(voor!.bestand!)).toBe(false);

    const spelers = await db().select().from(s.speler).orderBy(s.speler.voornaam);
    expect(spelers.map((x) => `${x.voornaam} ${x.geboortejaar} ${x.knvbRelatienummer ?? "-"} ${x.geslacht ?? "-"}`)).toEqual([
      "Daan 2016 WKT0001 jongen_man",
      "Lieke 2015 - meisje_vrouw",
      "Mees 2016 WKT0003 jongen_man",
      "Sanne 2016 WKT0002 meisje_vrouw",
    ]);
    const leden = await db().select().from(s.teamlidmaatschap).where(eq(s.teamlidmaatschap.teamId, jo112));
    expect(leden.length).toBe(3);
    const regels = await db().select().from(s.logboek).where(eq(s.logboek.importId, importId));
    expect(regels.some((r) => r.actie === "geimporteerd")).toBe(true);
    // Geen adres en geen volledige geboortedatum in de database.
    const alles = JSON.stringify(await db().execute(sql`select * from speler`)) + JSON.stringify(await db().execute(sql`select * from spelerimport_regel`));
    expect(alles).not.toContain("Dijkweg");
    expect(alles).not.toContain("15-03");
  });

  it("een herhaalde import van hetzelfde bestand maakt geen dubbele spelers", async () => {
    const a = (await upload(Buffer.from(LEDENLIJST, "latin1"))).json();
    const c = (await cb.post(`${basis}/spelers/importen/${a.id}/controle`, { kolommen: kolommenVoor(a), teams: [{ naam: "JO11-9", teamId: jo112 }] })).json();
    expect(c).toMatchObject({ nieuw: 0, bijgewerkt: 0, ongewijzigd: 4 });
  });

  it("ongedaan maken: nieuwe spelers weg, velden terug, behalve wat daarna met de hand is gewijzigd", async () => {
    const [sanne] = await db().select().from(s.speler).where(eq(s.speler.voornaam, "Sanne"));
    await db().update(s.speler).set({ voorkeursvoet: "links" }).where(eq(s.speler.id, sanne!.id));
    const res = await cb.post(`${basis}/spelers/importen/${importId}/ongedaan-maken`);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ verwijderd: 2, teruggezet: 1, blijvenStaan: 1 });
    const spelers = await db().select().from(s.speler).orderBy(s.speler.voornaam);
    expect(spelers.map((x) => x.voornaam)).toEqual(["Lieke", "Sanne"]);
    expect(spelers.find((x) => x.id === lieke)!.geslacht).toBeNull();
    expect((await db().select().from(s.teamlidmaatschap)).map((l) => l.spelerId)).toEqual([sanne!.id]);
    expect((await cb.get(`${basis}/spelers/importen/${importId}`)).json()).toMatchObject({ status: "ongedaan_gemaakt", ongedaanMakenTot: null });
    expect((await cb.post(`${basis}/spelers/importen/${importId}/ongedaan-maken`)).json().fout).toBe("ongedaan_maken_niet_mogelijk");
  });

  it("leest Excel (.xlsx), ook datumcellen", async () => {
    const boek = new ExcelJS.Workbook();
    const blad = boek.addWorksheet("Leden");
    blad.addRow(["Voornaam", "Achternaam", "Geboortedatum", "KNVB-relatienummer"]);
    blad.addRow(["Noah", "Visser", new Date(Date.UTC(2014, 8, 9)), "WKT0010"]);
    const inhoud = Buffer.from(await boek.xlsx.writeBuffer());
    const res = await upload(inhoud, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "leden.xlsx");
    expect(res.statusCode).toBe(201);
    const a = res.json();
    expect(a.kolommen.map((k: { voorstel: string | null }) => k.voorstel)).toEqual(["voornaam", "achternaam", "geboortedatum", "knvbRelatienummer"]);
    expect(a.kolommen[2].voorbeelden).toEqual(["2014-09-09"]);
    await cb.post(`${basis}/spelers/importen/${a.id}/uitvoeren`, { kolommen: kolommenVoor(a) });
    await verwerkImporten(pool, opslag);
    const [noah] = await db().select().from(s.speler).where(eq(s.speler.voornaam, "Noah"));
    expect(noah).toMatchObject({ geboortejaar: 2014, knvbRelatienummer: "WKT0010" });
  });

  it("een import van 500 spelers duurt minder dan 30 seconden (S17)", async () => {
    const regels = ["Voornaam;Achternaam;Geboortejaar;Team", ...Array.from({ length: 500 }, (_, i) => `Speler;Snel${i};2016;JO11-2`)];
    const a = (await upload(Buffer.from(regels.join("\n")), "text/csv", "groot.csv")).json();
    const start = Date.now();
    await cb.post(`${basis}/spelers/importen/${a.id}/uitvoeren`, { kolommen: kolommenVoor(a) });
    await verwerkImporten(pool, opslag);
    expect(Date.now() - start).toBeLessThan(30_000);
    expect((await cb.get(`${basis}/spelers/importen/${a.id}`)).json()).toMatchObject({ status: "afgerond", nieuw: 500, verwerkt: 500 });
  }, 60_000);

  it("weigert te veel regels, onleesbare bestanden en andere rollen; het sjabloon is te downloaden", async () => {
    const veel = ["Voornaam;Achternaam;Geboortejaar", ...Array.from({ length: 2001 }, (_, i) => `Speler;Nummer${i};2015`)].join("\n");
    const te = await upload(Buffer.from(veel));
    expect(te.statusCode).toBe(422);
    expect(te.json().fout).toBe("te_veel_regels");
    const kapot = await upload(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(100)]), "application/octet-stream", "kapot.xlsx");
    expect(kapot.json().fout).toBe("bestand_onleesbaar");
    expect((await tc.upload(`${basis}/spelers/importen?bestandsnaam=x.csv`, Buffer.from(LEDENLIJST), "text/csv", "POST")).statusCode).toBe(403);
    const sjabloon = await cb.get(`${basis}/spelers/importen/sjabloon`);
    expect(sjabloon.statusCode).toBe(200);
    expect(sjabloon.headers["content-type"]).toContain("text/csv");
    expect(sjabloon.body).toContain("Voornaam;Tussenvoegsel;Achternaam");
  });
});
