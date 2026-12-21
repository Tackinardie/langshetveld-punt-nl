/**
 * Bestandsmodule (besluit B6): clublogo (S30), profielfoto's en de achtergrond van de plattegrond (S08),
 * met opslag in het geheugen in plaats van de bucket. Fictieve club v.v. De Waterkant.
 */
import { eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "../db/schema/index.js";
import { maakPool } from "../db/verbinding.js";
import { geheugenOpslag, type Geheugenopslag } from "../opslag/opslag.js";
import type { Browser } from "../test/auth.js";
import { maakTestapp } from "../test/auth.js";
import { ingelogdStaflid } from "../test/beheer.js";
import { maakTestclub, type Testclub } from "../test/clubs.js";
import { maakTestdatabase, TEST_DATABASE_URL, type Testdatabase } from "../test/database.js";

/** Een effen afbeelding; met `draai` krijgt een JPEG een EXIF-stand (6 = 90° rechtsom) en een maker. */
async function afbeelding(breedte: number, hoogte: number, soort: "png" | "jpeg", draai?: number) {
  const basis = sharp({ create: { width: breedte, height: hoogte, channels: 3, background: { r: 30, g: 79, b: 160 } } });
  if (soort === "png") return basis.png().toBuffer();
  const metExif = draai ? basis.withMetadata({ orientation: draai }).withExif({ IFD0: { Artist: "Fotograaf Waterkant" } }) : basis;
  return metExif.jpeg().toBuffer();
}

const SVG = Buffer.from(
  `<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="100" height="50" viewBox="0 0 100 50"><rect width="100" height="50" fill="#1E4FA0"/></svg>`,
);
const SVG_EXTERN = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10"><image xlink:href="file:///etc/passwd" width="10" height="10"/></svg>`,
);

const sleutelUitLink = (url: string) => new URL(url).pathname.slice(1);

describe.skipIf(!TEST_DATABASE_URL)("Bestanden (B6)", () => {
  let tdb: Testdatabase;
  let pool: pg.Pool;
  let app: FastifyInstance;
  let opslag: Geheugenopslag;
  let waterkant: Testclub;
  let cb: Browser;
  let tc: Browser;
  let basis: string;
  let spelerId: string;
  let accommodatieId: string;

  const db = () => tdb.beheerDb;

  beforeAll(async () => {
    tdb = await maakTestdatabase();
    waterkant = await maakTestclub(db(), "v.v. De Waterkant", "Riverdam", "Waterkant");
    pool = maakPool(tdb.url);
    opslag = geheugenOpslag();
    app = maakTestapp(pool, opslag);
    await app.ready();
    basis = `/v1/clubs/${waterkant.clubId}`;
    cb = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "clubbeheerder" })).browser;
    tc = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "technisch_coordinator", lichtingIds: [waterkant.lichtingId] })).browser;
    const [daan] = await db()
      .insert(s.speler)
      .values({ clubId: waterkant.clubId, voornaam: "Daan", tussenvoegsel: "van der", achternaam: "Berg", geboortejaar: 2016 })
      .returning();
    spelerId = daan!.id;
    const [sportpark] = await db().insert(s.accommodatie).values({ clubId: waterkant.clubId, naam: "Sportpark De Waterkant" }).returning();
    accommodatieId = sportpark!.id;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    await pool?.end();
    await tdb?.opruimen();
  });

  describe("clublogo (S30)", () => {
    it("zet een PNG om naar 512 × 512 px en geeft een tijdelijke link", async () => {
      const res = await cb.upload(`${basis}/club/huisstijl/logo`, await afbeelding(800, 600, "png"), "image/png");
      expect(res.statusCode).toBe(200);
      const logo = res.json().logo as string;
      expect(logo).toMatch(/^https:\/\/opslag\.test\/clubs\/.+\/logo\/.+\.png\?verloopt=/);
      const bestand = opslag.bestanden.get(sleutelUitLink(logo))!;
      expect(bestand.type).toBe("image/png");
      expect(await sharp(bestand.inhoud).metadata()).toMatchObject({ width: 512, height: 512, format: "png" });
      // De context en Mijn clubs (S05) geven dezelfde link, nooit de sleutel zelf.
      expect((await cb.get(`${basis}/context`)).json().club.logo).toBe(logo);
      const ik = (await cb.get("/v1/auth/ik")).json() as { contexten: { club: { logo: string | null } }[] };
      expect(ik.contexten[0]!.club.logo).toBe(logo);
    });

    it("zet een SVG om naar PNG en weigert een SVG met verwijzingen", async () => {
      const voor = [...opslag.bestanden.keys()];
      const res = await cb.upload(`${basis}/club/huisstijl/logo?x=0&y=0&grootte=50`, SVG, "image/svg+xml");
      expect(res.statusCode).toBe(200);
      const sleutel = sleutelUitLink(res.json().logo);
      expect(await sharp(opslag.bestanden.get(sleutel)!.inhoud).metadata()).toMatchObject({ width: 512, height: 512, format: "png" });
      // Het vorige logo is uit de bucket verwijderd.
      expect(voor.filter((k) => k.includes("/logo/")).every((k) => !opslag.bestanden.has(k))).toBe(true);

      const extern = await cb.upload(`${basis}/club/huisstijl/logo`, SVG_EXTERN, "image/svg+xml");
      expect(extern.statusCode).toBe(422);
      expect(extern.json().velden[0]).toMatchObject({ veld: "bestand", code: "ongeldig_bestand" });
    });

    it("controleert de inhoud, de grootte, het type en het recht", async () => {
      const aantal = opslag.bestanden.size;
      const nep = await cb.upload(`${basis}/club/huisstijl/logo`, Buffer.from("geen afbeelding"), "image/png");
      expect(nep.statusCode).toBe(422);
      expect(nep.json().velden[0].code).toBe("ongeldig_bestand");
      const groot = await cb.upload(`${basis}/club/huisstijl/logo`, Buffer.alloc(2 * 1024 * 1024 + 1, 1), "image/png");
      expect(groot.statusCode).toBe(413);
      expect(groot.json().fout).toBe("bestand_te_groot");
      const pdf = await cb.upload(`${basis}/club/huisstijl/logo`, Buffer.from("%PDF-1.4"), "application/pdf");
      expect(pdf.statusCode).toBe(415);
      expect(pdf.json().fout).toBe("ongeldig_bestandstype");
      const buiten = await cb.upload(`${basis}/club/huisstijl/logo?x=700&y=0&grootte=200`, await afbeelding(800, 600, "png"), "image/png");
      expect(buiten.statusCode).toBe(422);
      expect(buiten.json().velden[0].code).toBe("buiten_afbeelding");
      expect((await tc.upload(`${basis}/club/huisstijl/logo`, await afbeelding(100, 100, "png"), "image/png")).statusCode).toBe(403);
      expect(opslag.bestanden.size).toBe(aantal);
    });

    it("verwijdert het logo en het bestand", async () => {
      const voor = (await cb.get(`${basis}/club/huisstijl`)).json().logo as string;
      const res = await cb.delete(`${basis}/club/huisstijl/logo`);
      expect(res.statusCode).toBe(200);
      expect(res.json().logo).toBeNull();
      expect(opslag.bestanden.has(sleutelUitLink(voor))).toBe(false);
      const regels = await db().select().from(s.logboek).where(eq(s.logboek.objecttype, "club"));
      expect(regels.filter((r) => JSON.stringify(r.wijzigingen).includes('"logo"')).length).toBe(3);
    });
  });

  describe("profielfoto", () => {
    const url = () => `${basis}/spelers/${spelerId}/profielfoto`;

    it("kan alleen als de club foto's toestaat en de toestemming is vastgelegd", async () => {
      const foto = await afbeelding(300, 300, "jpeg");
      expect((await cb.upload(url(), foto, "image/jpeg")).json().fout).toBe("fotos_uit");
      await db().update(s.club).set({ profielfotosSpelers: true }).where(eq(s.club.id, waterkant.clubId));
      expect((await cb.upload(url(), foto, "image/jpeg")).json().fout).toBe("geen_toestemming");
      expect(opslag.bestanden.size).toBe(0);
    });

    it("draait volgens EXIF, snijdt bij tot 400 × 400 in zwart-wit en verwijdert metadata", async () => {
      const versie = ((await cb.get(`${basis}/spelers/${spelerId}`)).json() as { versie: string }).versie;
      expect((await cb.patch(`${basis}/spelers/${spelerId}`, { versie, fotoToestemming: true })).statusCode).toBe(200);
      // 600 × 300 met stand 6 staat rechtop als 300 × 600; het vak onderaan past alleen na draaien.
      const foto = await afbeelding(600, 300, "jpeg", 6);
      expect((await sharp(foto).metadata()).exif).toBeDefined();
      const res = await tc.upload(`${url()}?x=0&y=250&grootte=300`, foto, "image/jpeg");
      expect(res.statusCode).toBe(200);
      const link = res.json().profielfoto as string;
      const meta = await sharp(opslag.bestanden.get(sleutelUitLink(link))!.inhoud).metadata();
      expect(meta).toMatchObject({ width: 400, height: 400, format: "jpeg", channels: 1 });
      expect(meta.exif).toBeUndefined();
      expect(meta.orientation).toBeUndefined();
    });

    it("toestemming intrekken haalt de foto weg, ook uit de bucket", async () => {
      const d = (await cb.get(`${basis}/spelers/${spelerId}`)).json() as { versie: string; profielfoto: string };
      const res = await cb.patch(`${basis}/spelers/${spelerId}`, { versie: d.versie, fotoToestemming: false });
      expect(res.statusCode).toBe(200);
      expect(res.json().profielfoto).toBeNull();
      expect(opslag.bestanden.has(sleutelUitLink(d.profielfoto))).toBe(false);
      const [rij] = await db().select().from(s.speler).where(eq(s.speler.id, spelerId));
      expect(rij!.profielfoto).toBeNull();
    });

    it("verwijderen haalt het bestand direct weg", async () => {
      const d = (await cb.get(`${basis}/spelers/${spelerId}`)).json() as { versie: string };
      await cb.patch(`${basis}/spelers/${spelerId}`, { versie: d.versie, fotoToestemming: true });
      const geplaatst = (await cb.upload(url(), await afbeelding(500, 500, "png"), "image/png")).json().profielfoto as string;
      expect(opslag.bestanden.has(sleutelUitLink(geplaatst))).toBe(true);
      const res = await cb.delete(url());
      expect(res.statusCode).toBe(200);
      expect(res.json().profielfoto).toBeNull();
      expect(opslag.bestanden.has(sleutelUitLink(geplaatst))).toBe(false);
    });
  });

  describe("achtergrond van de plattegrond (S08)", () => {
    const url = () => `${basis}/accommodaties/${accommodatieId}/plattegrond/achtergrond`;

    it("verkleint tot maximaal 2.400 px breed en houdt het type", async () => {
      const res = await cb.upload(url(), await afbeelding(3000, 1500, "jpeg"), "image/jpeg");
      expect(res.statusCode).toBe(200);
      const link = res.json().plattegrondAchtergrond as string;
      const meta = await sharp(opslag.bestanden.get(sleutelUitLink(link))!.inhoud).metadata();
      expect(meta).toMatchObject({ width: 2400, height: 1200, format: "jpeg" });
      const lijst = (await cb.get(`${basis}/accommodaties`)).json() as { items: { plattegrondAchtergrond: string | null }[] };
      expect(lijst.items[0]!.plattegrondAchtergrond).toBe(link);
    });

    it("verwijdert de achtergrond; een onbekende accommodatie geeft 404 en laat niets achter", async () => {
      const aantal = opslag.bestanden.size;
      const res = await cb.delete(url());
      expect(res.json().plattegrondAchtergrond).toBeNull();
      expect(opslag.bestanden.size).toBe(aantal - 1);
      const onbekend = await cb.upload(
        `${basis}/accommodaties/00000000-0000-4000-8000-000000000000/plattegrond/achtergrond`,
        await afbeelding(100, 100, "png"),
        "image/png",
      );
      expect(onbekend.statusCode).toBe(404);
      expect(opslag.bestanden.size).toBe(aantal - 1);
      const [rij] = await db().select().from(s.accommodatie).where(eq(s.accommodatie.id, accommodatieId));
      expect(rij!.plattegrondAchtergrond).toBeNull();
    });
  });

  describe("eigen profielfoto (S21)", () => {
    it("uploadt, vervangt en verwijdert de foto van het eigen account, zonder clubrol", async () => {
      const coach = (await ingelogdStaflid(app, db(), waterkant.clubId, { clubrol: "geen" })).browser;
      const res = await coach.upload("/v1/auth/profielfoto?x=100&y=0&grootte=300", await afbeelding(500, 300, "png"), "image/png");
      expect(res.statusCode, res.body).toBe(200);
      const eerste = res.json().account.profielfoto as string;
      expect(eerste).toMatch(/^https:\/\/opslag\.test\/accounts\/.+\.jpg\?verloopt=/);
      expect(await sharp(opslag.bestanden.get(sleutelUitLink(eerste))!.inhoud).metadata()).toMatchObject({ width: 400, height: 400, format: "jpeg", channels: 1 });
      // Vervangen: de vorige foto gaat uit de bucket.
      const tweede = (await coach.upload("/v1/auth/profielfoto", await afbeelding(200, 200, "jpeg"), "image/jpeg")).json().account.profielfoto as string;
      expect(opslag.bestanden.has(sleutelUitLink(eerste))).toBe(false);
      expect(opslag.bestanden.has(sleutelUitLink(tweede))).toBe(true);
      // Alleen PNG of JPG, en een sessie is nodig.
      expect((await coach.upload("/v1/auth/profielfoto", SVG, "image/svg+xml")).statusCode).toBe(422);
      const weg = await coach.delete("/v1/auth/profielfoto");
      expect(weg.statusCode).toBe(200);
      expect(weg.json().account.profielfoto).toBeNull();
      expect(opslag.bestanden.has(sleutelUitLink(tweede))).toBe(false);
      // Zonder sessie (en zonder herkomst van de front-end) wordt het verzoek geweigerd.
      expect([401, 403]).toContain((await app.inject({ method: "DELETE", url: "/v1/auth/profielfoto" })).statusCode);
    });
  });
});
