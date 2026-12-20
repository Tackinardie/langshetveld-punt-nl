/**
 * Schermafdrukken van de web-app tegen de echte API met voorbeelddata (besluit V2).
 *
 * Vooraf: database met db:migreer, db:voorbeeld en db:demo; API op :8080 en `pnpm dev:web` op :5173.
 * Gebruik: node apps/web/scripts/schermafdrukken.cjs <uitvoermap> [standaard|waterkant|beide] [alles|deel1|deel2|deel3|deel4|deel5|deel6|deel7|deel8]
 * Deel 2 opent panelen en vensters maar slaat niets op, zodat de voorbeelddata gelijk blijft.
 * Deel 3 doorloopt de wizard (het concept blijft bewaard), maakt het seizoen aan en verwijdert het weer.
 * Deel 4 opent vensters en panelen zonder op te slaan; alleen een nieuw leeg team wordt aangemaakt en gearchiveerd.
 * Deel 5 opent panelen en vensters zonder op te slaan; de import wordt gecontroleerd maar niet uitgevoerd.
 * Deel 6 opent panelen en vensters zonder op te slaan; Staf voor een team wordt gecontroleerd maar niet verstuurd.
 * Deel 7 zet eerst (eenmalig, via de API) twaalf spelers op vertrokken en legt vier privacyverzoeken vast,
 *   waarvan twee afgehandeld; daarna opent het panelen en vensters zonder iets uit te voeren. Draai het
 *   op een verse database: de gegevens blijven gewijzigd.
 * Deel 8 zet eerst (eenmalig) de aanmaakdatum van de meeste spelers in het vorige seizoen en laat er vijf
 *   vertrekken na de start van dit seizoen, zodat Doorstroom gevuld is. Voor "Niet in deze versie" zet het
 *   de versie van de club even op Selectie (status actief) en daarna terug.
 * De clubkleuren wisselen we in de database (psql met DATABASE_URL), zodat beide paletten getoond worden.
 */
const { chromium } = require("playwright");
const { createHmac } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { mkdirSync } = require("node:fs");
const path = require("node:path");

const BASIS = process.env.APP_URL ?? "http://localhost:5173";
const WACHTWOORD = "langs het veld demo";
const GEHEIM = "JBSWY3DPEHPK3PXP";
const ACCOUNT = {
  cb: "kees.bakker@voorbeeld.nl",
  tc: "ilse.verbeek@voorbeeld.nl",
  trainer: "daan.visser@voorbeeld.nl",
  platform: "joris.vandam@voorbeeld.nl",
};
const UITNODIGING = { geldig: "demo-uitnodiging-geldig-waterkant-0001", verlopen: "demo-uitnodiging-verlopen-waterkant-0001" };
const LANDSCHAP = { width: 1280, height: 800 };
const PORTRET = { width: 820, height: 1180 };
const TELEFOON = { width: 390, height: 844 };

/** TOTP (RFC 6238) voor het demogeheim; elke code werkt één keer, dus per tijdvak één login. */
function base32(tekst) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of tekst) bits += abc.indexOf(c).toString(2).padStart(5, "0");
  return Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
}
function totp(tijdvak) {
  const teller = Buffer.alloc(8);
  teller.writeBigUInt64BE(BigInt(tijdvak));
  const h = createHmac("sha1", base32(GEHEIM)).update(teller).digest();
  const o = h[h.length - 1] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
let laatsteTijdvak = 0;
async function volgendeCode() {
  let t = Math.floor(Date.now() / 30000);
  if (t <= laatsteTijdvak) {
    // Hetzelfde tijdvak is al gebruikt: wacht op het volgende.
    await new Promise((r) => setTimeout(r, (laatsteTijdvak + 1) * 30000 - Date.now() + 200));
    t = laatsteTijdvak + 1;
  }
  laatsteTijdvak = t;
  return totp(t);
}

function palet(soort) {
  const kleuren = soort === "waterkant" ? "'#1E4FA0', '#0E2350', '#F2C230'" : "null, null, null";
  execFileSync("psql", [process.env.DATABASE_URL, "-qc", `update club set (kleur_1, kleur_2, kleur_3) = (${kleuren}) where naam = 'v.v. De Waterkant'`]);
}

async function inloggen(context, email) {
  const kop = { origin: BASIS };
  const r = await context.request.post(`${BASIS}/api/v1/auth/inloggen`, { data: { email, wachtwoord: WACHTWOORD }, headers: kop });
  if (!r.ok()) throw new Error(`Inloggen ${email}: ${r.status()} ${await r.text()}`);
  if ((await r.json()).stap === "tweestap") {
    const t = await context.request.post(`${BASIS}/api/v1/auth/tweestap`, { data: { code: await volgendeCode(), onthouden: true }, headers: kop });
    if (!t.ok()) throw new Error(`Tweestap ${email}: ${t.status()} ${await t.text()}`);
  }
}

async function main() {
  const uit = process.argv[2] ?? "schermafdrukken";
  const paletten = process.argv[3] && process.argv[3] !== "beide" ? [process.argv[3]] : ["standaard", "waterkant"];
  const onderdeel = process.argv[4] ?? "alles";
  const doe = (deel) => onderdeel === "alles" || onderdeel === deel;
  mkdirSync(uit, { recursive: true });
  const browser = await chromium.launch();
  const foto = async (page, naam) => {
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(uit, `${naam}.png`) });
    console.log(naam);
  };
  /** Een nieuwe browser (eigen cookies), optioneel ingelogd. */
  const nieuw = async (formaat, email) => {
    const context = await browser.newContext({ viewport: formaat, deviceScaleFactor: 2, locale: "nl-NL" });
    if (email) await inloggen(context, email);
    const page = await context.newPage();
    page.on("pageerror", (e) => console.error(`Fout in de pagina: ${e.message}`));
    // Een open wijziging vraagt bij het verlaten om bevestiging; de schermafdrukken gooien die weg.
    page.on("dialog", (d) => void d.accept());
    return { context, page };
  };

  // Toegang zonder club: altijd het standaardpalet.
  palet("standaard");
  if (doe("deel1")) for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
    const { context, page } = await nieuw(formaat);
    await page.goto(`${BASIS}/inloggen`);
    await foto(page, `S01-inloggen-${stand}`);
    if (stand === "landschap") {
      await page.getByRole("textbox", { name: "E-mailadres" }).fill(ACCOUNT.cb);
      await page.getByLabel("Wachtwoord", { exact: true }).fill("verkeerd wachtwoord");
      await page.getByRole("button", { name: "Inloggen" }).click();
      await page.getByRole("alert").waitFor();
      await foto(page, "S01-inloggen-fout");
      await page.getByLabel("Wachtwoord", { exact: true }).fill(WACHTWOORD);
      await page.getByRole("button", { name: "Inloggen" }).click();
      await page.getByRole("group", { name: "Code uit je authenticator-app" }).waitFor();
      await foto(page, "S34-tweestapscode");
      await page.goto(`${BASIS}/wachtwoord-vergeten`);
      await foto(page, "S03-wachtwoord-vergeten");
      await page.goto(`${BASIS}/uitnodiging/${UITNODIGING.verlopen}`);
      await foto(page, "S02-link-verlopen");
      await page.goto(`${BASIS}/bestaat-niet`);
      await foto(page, "S35-niet-gevonden-los");
    }
    await context.close();
  }

  // Platformbeheer kent geen clubkleuren: alleen het standaardpalet.
  if (doe("deel9")) await deel9();
  if (doe("deel7")) await privacyVoorbereiden();
  if (doe("deel8")) await analyseVoorbereiden();
  for (const soort of paletten) {
    palet(soort);
    if (doe("deel2")) await deel2(soort);
    if (doe("deel3")) await deel3(soort);
    if (doe("deel4")) await deel4(soort);
    if (doe("deel5")) await deel5(soort);
    if (doe("deel6")) await deel6(soort);
    if (doe("deel7")) await deel7(soort);
    if (doe("deel8")) await deel8(soort);
    if (!doe("deel1")) continue;
    // S02 activeren in de kleuren van de club die uitnodigt.
    {
      const { context, page } = await nieuw(LANDSCHAP);
      await page.goto(`${BASIS}/uitnodiging/${UITNODIGING.geldig}`);
      await page.getByLabel("Kies een wachtwoord").fill("een zin van woorden");
      await foto(page, `S02-activeren-${soort}`);
      await context.close();
    }
    // S05 contextkeuze en beheer als technisch coördinator (ook coach van MO11-1).
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      const { context, page } = await nieuw(formaat, ACCOUNT.tc);
      await page.goto(`${BASIS}/kiezen`);
      await foto(page, `S05-contextkeuze-${soort}-${stand}`);
      await page.getByRole("button", { name: "Verder naar beheer" }).click();
      await page.waitForURL("**/beheer");
      await foto(page, `beheer-tc-${soort}-${stand}`);
      if (stand === "landschap") {
        await page.getByRole("button", { name: /wissel van club of rol/ }).click();
        await foto(page, `beheer-contextwisselaar-${soort}`);
        await page.keyboard.press("Escape");
        await page.goto(`${BASIS}/tweestap-instellen`);
        await page.locator("img.lhv-qr").waitFor();
        await foto(page, `S04-tweestap-instellen-${soort}`);
      }
      await context.close();
    }
    // Beheer en Mijn profiel als clubbeheerder.
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      const { context, page } = await nieuw(formaat, ACCOUNT.cb);
      await page.goto(`${BASIS}/beheer`);
      await foto(page, `beheer-overzicht-${soort}-${stand}`);
      if (stand === "landschap") {
        await page.getByRole("button", { name: /^Seizoen/ }).click();
        await foto(page, `beheer-seizoenkiezer-${soort}`);
        await page.keyboard.press("Escape");
        await page.goto(`${BASIS}/beheer/teams?seizoen=2025-2026`);
        await page.getByText("Je bekijkt een afgesloten seizoen.").waitFor();
        await foto(page, `beheer-afgesloten-seizoen-${soort}`);
        await page.goto(`${BASIS}/beheer/bestaat-niet`);
        await foto(page, `S35-niet-gevonden-${soort}`);
      }
      await page.goto(`${BASIS}/profiel`);
      await page.getByText("Deze sessie").waitFor();
      await foto(page, `S21-profiel-${soort}-${stand}`);
      if (stand === "landschap") {
        await page.getByRole("button", { name: "Wachtwoord wijzigen" }).click();
        await page.getByRole("textbox", { name: "Nieuw wachtwoord", exact: true }).fill("een langere zin van woorden");
        await foto(page, `S21-wachtwoord-wijzigen-${soort}`);
      }
      await context.close();
    }
    // S33 wachtscherm en S35 geen toegang als trainer.
    {
      const { context, page } = await nieuw(TELEFOON, ACCOUNT.trainer);
      await page.goto(`${BASIS}/`);
      await page.waitForURL("**/wachten");
      await page.getByText("Jouw rollen").waitFor();
      await foto(page, `S33-wachtscherm-${soort}`);
      await context.close();
    }
    {
      const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.trainer);
      await page.goto(`${BASIS}/beheer`);
      await foto(page, `S35-geen-toegang-beheer-${soort}`);
      await context.close();
    }
  }

  // Beheer op een telefoon en platformbeheer.
  if (doe("deel1")) {
    const { context, page } = await nieuw(TELEFOON, ACCOUNT.tc);
    await page.goto(`${BASIS}/beheer`);
    await foto(page, "S35-telefoon");
    await context.close();
  }
  if (doe("deel1")) {
    const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.platform);
    await page.goto(`${BASIS}/platform`);
    await foto(page, "platform-clubs");
    await context.close();
  }
  palet("waterkant");
  await browser.close();

  /** Deel 2: Overzicht (S06) en Club (S07, S30, S31, S08, S26, S27). */
  async function deel2(soort) {
    const tab = (naam) => `${BASIS}/beheer/club/${naam}`;
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      const { context, page } = await nieuw(formaat, ACCOUNT.cb);
      const f = (naam) => foto(page, `${naam}-${soort}-${stand}`);
      const paneel = () => page.locator(".lhv-paneel").waitFor();
      await page.goto(`${BASIS}/beheer`);
      await page.locator("a.lhv-tegel").first().waitFor();
      await f("S06-overzicht");
      if (stand === "landschap") {
        await page.getByRole("button", { name: /zonder coach/ }).first().click();
        await page.locator(".lhv-signaal__sub").first().waitFor();
        await f("S06-signaal-open");
        await page.getByRole("button", { name: /Snel toevoegen/ }).click();
        await f("S06-snel-toevoegen");
        await page.keyboard.press("Escape");
      }
      await page.goto(tab("gegevens"));
      await page.getByText("Clubbeheerders").first().waitFor();
      await f("S07-clubgegevens");
      await page.goto(tab("huisstijl"));
      await page.getByText("Voorbeeld").first().waitFor();
      await f("S30-huisstijl");
      if (stand === "landschap") {
        await page.getByLabel("Kleur 3 · accent: hexcode").fill("#E5392E");
        await page.getByText("Lijkt op de kleur voor meldingen").waitFor();
        await f("S30-huisstijl-statuskleur");
      }
      await page.goto(tab("instellingen"));
      await page.getByRole("radio", { name: "1 seizoen" }).waitFor();
      await f("S31-instellingen");
      if (stand === "landschap") {
        await page.getByRole("radio", { name: "1 seizoen" }).click();
        await page.getByRole("button", { name: "Opslaan" }).click();
        await page.getByRole("alertdialog", { name: "Bewaartermijn verkorten?" }).waitFor();
        await f("S31-bevestigen");
      }
      await page.goto(tab("accommodaties"));
      await page.locator(".lhv-plattegrond").first().waitFor();
      await f("S08-accommodaties");
      if (stand === "landschap") {
        await page.getByRole("button", { name: "Acties voor Veld 1" }).click();
        await page.getByRole("menuitem", { name: "Bewerken" }).click();
        await paneel();
        await f("S08-veld-bewerken");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Plattegrond bewerken" }).click();
        await page.getByRole("button", { name: "Kwartslag draaien" }).scrollIntoViewIfNeeded();
        await f("S08-plattegrond-bewerken");
        await page.goto(tab("accommodaties"));
        await page.getByRole("radio", { name: "Bezetting" }).click();
        await page.locator(".lhv-rooster").waitFor();
        await f("S08-bezetting");
      }
      await page.goto(tab("spelvormen"));
      await page.getByRole("button", { name: "Acties voor O10" }).waitFor();
      await f("S26-spelvormen");
      if (stand === "landschap") {
        await page.getByRole("button", { name: "Acties voor O10" }).click();
        await page.getByRole("menuitem", { name: "Bewerken" }).click();
        await paneel();
        await f("S26-spelvorm-bewerken");
      }
      await page.goto(tab("lichtingen"));
      await page.getByRole("button", { name: "Senioren bewerken" }).waitFor();
      await f("S27-lichtingen");
      if (stand === "landschap") {
        await page.getByRole("button", { name: "Onderbouw bewerken" }).click();
        await paneel();
        await f("S27-lichting-bewerken");
      }
      await context.close();
    }
    // De technisch coördinator ziet zijn lichting en de club alleen-lezen.
    {
      const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.tc);
      await page.goto(`${BASIS}/beheer`);
      await page.locator("a.lhv-tegel").first().waitFor();
      await foto(page, `S06-overzicht-tc-${soort}`);
      await page.goto(tab("spelvormen"));
      await page.locator("table, [role=table]").first().waitFor();
      await foto(page, `S26-spelvormen-tc-${soort}`);
      await context.close();
    }
  }

  async function deel3(soort) {
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      const { context, page } = await nieuw(formaat, ACCOUNT.cb);
      const f = (naam) => foto(page, `${naam}-${soort}-${stand}`);
      const volgende = (naam) => page.getByRole("button", { name: `Volgende: ${naam}` }).click();
      await page.goto(`${BASIS}/beheer/seizoenen`);
      await page.locator(".lhv-seizoen").first().waitFor();
      await f("S09-seizoenen");
      await page.goto(`${BASIS}/beheer/seizoenen/nieuw`);
      await page.locator(".lhv-stappen").waitFor();
      // Een bewaard concept opent bij de laatste stap: begin bij stap 01.
      const stap1 = page.locator(".lhv-stappen button", { hasText: "Seizoen" });
      if (await stap1.isEnabled()) await stap1.click();
      await page.getByLabel("Naam").waitFor();
      await f("S10-stap1-seizoen");
      await volgende("teams");
      await page.getByText("Nieuw team toevoegen").waitFor();
      await f("S10-stap2-teams");
      if (stand === "landschap") {
        const keuze = page.getByRole("radiogroup", { name: "Keuze voor JO9-1" });
        await keuze.getByRole("radio", { name: "Behouden" }).click();
        await page.getByText("komt dubbel voor").first().waitFor();
        await page.getByText("komt dubbel voor").first().scrollIntoViewIfNeeded();
        await f("S10-stap2-naamconflict");
        await keuze.getByRole("radio", { name: "Doorschuiven" }).click();
        await page.getByText("komt dubbel voor").first().waitFor({ state: "detached" });
        await page.getByRole("button", { name: "Nieuw team toevoegen" }).click();
        await page.getByRole("alertdialog").waitFor();
        await f("S10-nieuw-team");
        await page.keyboard.press("Escape");
      }
      await volgende("spelers");
      await page.locator("table select").first().waitFor();
      await f("S10-stap3-spelers");
      await volgende("staf");
      await page.getByRole("button", { name: "Iedereen blijft" }).waitFor();
      await f("S10-stap4-staf");
      if (stand === "landschap") {
        await page.getByRole("button", { name: /staflid kiezen/i }).first().click();
        await page.getByRole("alertdialog").waitFor();
        await f("S10-staflid-kiezen");
        await page.keyboard.press("Escape");
      }
      await volgende("controle");
      await page.getByRole("button", { name: "Seizoen aanmaken" }).waitFor();
      await f("S10-stap5-controle");
      await context.close();
    }
    // Aanmaken, S09 met een seizoen in voorbereiding, en het seizoen daarna weer verwijderen.
    const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.cb);
    const f = (naam, stand = "landschap") => foto(page, `${naam}-${soort}-${stand}`);
    await page.goto(`${BASIS}/beheer/seizoenen/nieuw`);
    await page.getByRole("button", { name: "Seizoen aanmaken" }).click();
    await page.locator(".lhv-seizoen--voorbereiding").waitFor();
    await f("S09-in-voorbereiding");
    const menu = () => page.getByRole("button", { name: /^Acties voor \d{4}-\d{4}$/ }).first();
    await menu().click();
    await f("S09-menu");
    await page.getByRole("menuitem", { name: "Einddatum wijzigen" }).click();
    await page.getByRole("alertdialog").waitFor();
    await f("S09-einddatum");
    await page.keyboard.press("Escape");
    await page.locator(".lhv-seizoen--voorbereiding").getByRole("button", { name: "Activeren" }).click();
    await page.getByRole("alertdialog").getByText(/toch nu activeren/).waitFor();
    await f("S09-activeren");
    await page.keyboard.press("Escape");
    await page.setViewportSize(PORTRET);
    await f("S09-in-voorbereiding", "portret");
    await menu().click();
    await page.getByRole("menuitem", { name: "Verwijderen" }).click();
    await page.getByRole("alertdialog").waitFor();
    await f("S09-verwijderen", "portret");
    await page.getByRole("button", { name: "Seizoen verwijderen" }).click();
    await page.locator(".lhv-seizoen--voorbereiding").waitFor({ state: "detached" });
    await context.close();
  }

  async function deel4(soort) {
    const team = (page, naam) => page.locator("a.lhv-teamnaam", { hasText: new RegExp(`^${naam}$`) }).click();
    const tab = (page, naam) => page.locator(".lhv-tabblad", { hasText: naam }).click();
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      const { context, page } = await nieuw(formaat, ACCOUNT.cb);
      const f = (naam) => foto(page, `${naam}-${soort}-${stand}`);
      await page.goto(`${BASIS}/beheer/teams`);
      await page.locator(".lhv-teamtabel").waitFor();
      await f("S11-teams");
      if (stand === "landschap") {
        await page.getByRole("button", { name: /^Signaal/ }).click();
        await f("S11-filter-signaal");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Acties voor JO11-2" }).click();
        await f("S11-rijmenu");
        await page.keyboard.press("Escape");
      }
      await team(page, "JO11-2");
      await page.waitForURL(/selectie/);
      await page.locator(".lhv-selectietabel").first().waitFor();
      await f("S12-selectie");
      if (stand === "landschap") {
        await page.getByRole("button", { name: /^Rugnummer van .*: 2\. Wijzigen/ }).click();
        await page.getByRole("textbox", { name: /^Rugnummer van/ }).fill("1");
        await f("S12-rugnummer-bezet");
        await page.keyboard.press("Escape");
        const rij = page.locator(".lhv-selectietabel tr").nth(2);
        await rij.getByRole("button", { name: /^Acties voor/ }).click();
        await f("S12-spelermenu");
        await page.getByRole("menuitem", { name: "Uit team halen" }).click();
        await page.getByRole("alertdialog").waitFor();
        await f("S12-uit-team");
        await page.keyboard.press("Escape");
        await page.locator(".lhv-selectietabel input[type=checkbox]").nth(0).check();
        await page.locator(".lhv-selectietabel input[type=checkbox]").nth(1).check();
        await page.getByRole("button", { name: "Naar ander team" }).first().click();
        await page.getByRole("alertdialog").getByRole("combobox").selectOption({ label: "JO11-1" });
        await f("S12-naar-ander-team");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Wis keuze" }).click();
      }
      await page.getByRole("button", { name: "Spelers toevoegen" }).first().click();
      await page.locator(".lhv-kandidaat").first().waitFor();
      await page.locator(".lhv-kandidaat input[type=checkbox]").first().check();
      const elders = page.locator(".lhv-kandidaat", { hasText: "· vast" }).first();
      await elders.locator("input[type=checkbox]").check();
      await f("S25-spelers-toevoegen");
      if (stand === "landschap") {
        await page.getByRole("button", { name: /^Toevoegen aan JO11-2/ }).click();
        await page.getByRole("alertdialog").waitFor();
        await f("S25-verhuizen");
        await page.keyboard.press("Escape");
      }
      await page.keyboard.press("Escape");
      await tab(page, "Staf");
      await page.locator(".lhv-tabel").waitFor();
      await f("S12-staf");
      await tab(page, "Trainingen");
      await page.getByRole("button", { name: "Trainingsmoment toevoegen" }).waitFor();
      await f("S12-trainingen");
      if (stand === "landschap") {
        await page.getByRole("button", { name: "Meer" }).click();
        await page.getByRole("menuitem", { name: "Archiveren" }).click();
        await page.getByRole("alertdialog").getByText(/Zonder team/).first().waitFor();
        await f("S12-archiveren");
        await page.keyboard.press("Escape");
      }
      await page.getByRole("link", { name: "Bewerken" }).click();
      await page.getByLabel("Speeltijd").selectOption("2x25");
      await page.getByLabel("Niveau").fill("3e klasse");
      await f("S13-bewerken");
      await page.goto(`${BASIS}/beheer/teams/nieuw`);
      await page.waitForFunction(() => Number(document.querySelector("#inhoud input[type=number]")?.value) > 0);
      await f("S13-stap1-team");
      await page.getByRole("button", { name: "Volgende: staf" }).click();
      await page.getByPlaceholder("Naam of e-mailadres").fill("Visser");
      await page.locator(".lhv-stafzoek__optie").first().click();
      await page.getByPlaceholder("Naam of e-mailadres").fill("lotte.kramer@voorbeeld.nl");
      await page.locator(".lhv-stafzoek__optie", { hasText: "Uitnodigen" }).click();
      await page.getByPlaceholder("Voornaam").fill("Lotte");
      await page.getByPlaceholder("Achternaam").fill("Kramer");
      await f("S13-stap2-staf");
      await page.getByRole("button", { name: "Volgende: spelers" }).click();
      await page.locator(".lhv-kandidaat").first().waitFor();
      await page.locator(".lhv-kandidaat input[type=checkbox]").nth(0).check();
      await page.locator(".lhv-kandidaat input[type=checkbox]").nth(1).check();
      await f("S13-stap3-spelers");
      await page.getByRole("button", { name: "Volgende: controle" }).click();
      await f("S13-stap4-controle");
      await context.close();
    }
    // Een leeg team aanmaken (Nu aanmaken na stap 01), archiveren en het archief tonen.
    const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.cb);
    const f = (naam, stand = "landschap") => foto(page, `${naam}-${soort}-${stand}`);
    await page.goto(`${BASIS}/beheer/teams/nieuw`);
    await page.waitForFunction(() => Number(document.querySelector("#inhoud input[type=number]")?.value) > 0);
    await page.getByRole("button", { name: "Nu aanmaken" }).click();
    await page.waitForURL(/selectie/);
    await page.getByText("Nog geen spelers").waitFor();
    await f("S12-nieuw-leeg");
    await page.getByRole("button", { name: "Meer" }).click();
    await page.getByRole("menuitem", { name: "Archiveren" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Team archiveren" }).click();
    await page.locator(".lhv-toast", { hasText: "gearchiveerd" }).waitFor();
    await page.goto(`${BASIS}/beheer/teams/gearchiveerd`);
    await page.locator(".lhv-teamtabel").waitFor();
    await f("S11-gearchiveerd");
    await page.locator("a.lhv-teamnaam").first().click();
    await page.locator(".lhv-banner--alleenlezen").waitFor();
    await f("S12-gearchiveerd");
    await context.close();
    // De technisch coördinator: spelers koppelen mag, de rest is alleen lezen.
    {
      const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.tc);
      const f = (naam) => foto(page, `${naam}-${soort}-landschap`);
      await page.goto(`${BASIS}/beheer/teams`);
      await page.locator(".lhv-teamtabel").waitFor();
      await f("S11-teams-tc");
      await page.locator("a.lhv-teamnaam").first().click();
      await page.waitForURL(/selectie/);
      await tab(page, "Trainingen");
      await page.locator(".lhv-tabel").waitFor();
      await f("S12-trainingen-tc");
      await context.close();
    }
  }
  /** Deel 5: Spelers (S14–S17, S24). Slaat niets op. */
  async function deel5(soort) {
    const rijen = (page) => page.locator(".lhv-spelertabel tbody tr");
    const importbestand = path.join(require("node:os").tmpdir(), "lhv-import-voorbeeld.csv");
    require("node:fs").writeFileSync(importbestand, [
      "Roepnaam;Tussenvoegsel;Achternaam;Geboortedatum;Geslacht;Relatiecode;Team",
      "Mila;;Hendriks;14-03-2016;V;;JO11-1",
      "Jesse;van;Leeuwen;02-11-2015;M;;Onbekend team",
      "Bram;;;;M;;",
      "Esra;;Yildiz;1925;V;;",
      "",
    ].join("\n"));
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      const { context, page } = await nieuw(formaat, ACCOUNT.cb);
      const f = (naam) => foto(page, `${naam}-${soort}-${stand}`);
      await page.goto(`${BASIS}/beheer/spelers`);
      await rijen(page).first().waitFor();
      await f("S14-spelers");
      if (stand === "landschap") {
        await page.getByRole("button", { name: "Geboortejaar" }).click();
        await f("S14-filter-geboortejaar");
        await page.getByRole("menuitem", { name: "2016" }).click();
        await rijen(page).nth(0).locator("input[type=checkbox]").check();
        await rijen(page).nth(1).locator("input[type=checkbox]").check();
        await f("S14-actiebalk");
        await page.getByRole("button", { name: "Beschikbaarheid wijzigen" }).click();
        await page.getByRole("radio", { name: "Geblesseerd" }).click();
        await f("S14-beschikbaarheid-meer");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Speler toevoegen" }).click();
        await f("S14-toevoegen-menu");
        await page.keyboard.press("Escape");
      }
      await page.goto(`${BASIS}/beheer/spelers/zonder-team`);
      await rijen(page).first().waitFor();
      await f("S14-zonder-team");
      await page.goto(`${BASIS}/beheer/spelers/vertrokken`);
      await page.waitForLoadState("networkidle");
      await f("S14-vertrokken");
      if (await rijen(page).first().isVisible()) {
        await rijen(page).first().locator(".lhv-spelernaam").click();
        await page.locator(".lhv-spelerbanner").waitFor();
        await f("S15-vertrokken");
      }
      await page.goto(`${BASIS}/beheer/spelers`);
      await rijen(page).first().waitFor();
      await rijen(page).first().locator(".lhv-spelernaam").click();
      await page.locator(".lhv-detailkop").waitFor();
      await f("S15-detail");
      if (stand === "landschap") {
        await page.getByRole("button", { name: "Meer acties" }).click();
        await f("S15-meer");
        await page.getByRole("menuitem", { name: "Naar ander team" }).click();
        await page.getByRole("alertdialog").getByLabel("Team", { exact: true }).selectOption({ index: 2 });
        await f("S15-naar-ander-team");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Beschikbaarheid wijzigen" }).click();
        await page.getByRole("radio", { name: "Geschorst" }).click();
        await page.getByLabel("Tot en met").fill("2027-01-31");
        await f("S15-beschikbaarheid");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Meer acties" }).click();
        await page.getByRole("menuitem", { name: "Op vertrokken zetten" }).click();
        await page.getByText(/worden geanonimiseerd op/).waitFor();
        await f("S15-vertrekken");
        await page.keyboard.press("Escape");
      }
      await page.getByRole("link", { name: "Bewerken" }).click();
      await page.waitForURL(/bewerken/);
      await page.getByRole("tab", { name: /Kenmerken/ }).waitFor();
      await f("S16-bewerken");
      if (stand === "landschap") {
        await page.getByRole("tab", { name: /Kenmerken/ }).click();
        await f("S16-kenmerken");
        await page.getByRole("tab", { name: /contact/i }).click();
        await f("S16-contact");
        if (await page.getByRole("tab", { name: /Toestemming/ }).isVisible()) {
          await page.getByRole("tab", { name: /Toestemming/ }).click();
          await f("S16-toestemming");
        }
      }
      await page.goto(`${BASIS}/beheer/spelers/nieuw`);
      await page.getByLabel("Voornaam").fill("Daan");
      await page.getByLabel("Achternaam").fill("Aksoy");
      await page.getByLabel("Geboortejaar *").selectOption("2016");
      await page.getByText(/Er is al een speler Daan Aksoy uit 2016/).waitFor();
      await f("S16-nieuw-dubbel");
      await page.goto(`${BASIS}/beheer/spelers/meerdere`);
      await page.getByLabel("Voornaam, rij 1").focus();
      await page.evaluate(() => {
        const dt = new DataTransfer();
        dt.setData("text/plain", "Lotte\t\tde Wit\t2017\tV\nFenna\tvan\t\t2017\tV\nDaan\t\tAksoy\t2016\tM\nTies\t\tJong\t1930\tM\n");
        document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      });
      await page.getByText(/Er is al een Daan Aksoy uit 2016/).waitFor();
      await f("S24-meerdere");
      await page.goto(`${BASIS}/beheer/spelers/importeren`);
      await page.locator(".lhv-dropzone").waitFor();
      await f("S17-bestand");
      await page.locator(".lhv-dropzone input[type=file]").setInputFiles(importbestand);
      await page.locator(".lhv-koppel").waitFor();
      await f("S17-kolommen");
      await page.getByRole("button", { name: "Volgende" }).click();
      await page.locator(".lhv-telling").waitFor();
      await f("S17-controle");
      await page.getByRole("button", { name: "Volgende" }).click();
      await page.getByLabel("Team voor Onbekend team").waitFor();
      await f("S17-teams");
      await context.close();
    }
    // De technisch coördinator: geen import, historie of vertrekken.
    const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.tc);
    await page.goto(`${BASIS}/beheer/spelers`);
    await rijen(page).first().waitFor();
    await rijen(page).first().locator(".lhv-spelernaam").click();
    await page.locator(".lhv-detailkop").waitFor();
    await foto(page, `S15-detail-tc-${soort}-landschap`);
    await context.close();
  }
  /** Voorbeeldsituatie voor deel 7 via de API: vertrokken spelers en privacyverzoeken (eenmalig). */
  async function privacyVoorbereiden() {
    const sql = (q) => execFileSync("psql", [process.env.DATABASE_URL, "-Atc", q]).toString().trim();
    const clubId = sql("select id from club where naam = 'v.v. De Waterkant'");
    if (Number(sql(`select count(*) from speler where club_id = '${clubId}' and status = 'vertrokken'`)) > 0) return;
    const { context } = await nieuw(LANDSCHAP, ACCOUNT.cb);
    const kop = { origin: BASIS };
    const post = async (pad, data) => {
      const r = await context.request.post(`${BASIS}/api/v1/clubs/${clubId}${pad}`, { data, headers: kop });
      if (!r.ok()) throw new Error(`${pad}: ${r.status()} ${await r.text()}`);
      return r.status() === 204 ? null : r.json();
    };
    const spelers = sql(`select id from speler where club_id = '${clubId}' and status = 'actief' order by geboortejaar desc, achternaam, voornaam limit 12`).split("\n");
    // Drie spelers die binnen 30 dagen worden geanonimiseerd (lang geleden vertrokken, al een tijd in de lijst).
    await post("/spelers/vertrekken", { spelerIds: spelers.slice(0, 3), vertrekdatum: "2024-06-30" });
    for (const [i, dagen] of [[0, 11], [1, 5], [2, 1]])
      sql(`update speler set vertrokken_op = now() - interval '${dagen} days' where id = '${spelers[i]}'`);
    await post("/spelers/vertrekken", { spelerIds: spelers.slice(3, 6), vertrekdatum: "2025-06-30" });
    await post("/spelers/vertrekken", { spelerIds: spelers.slice(6, 12), vertrekdatum: "2026-06-30" });
    // Vier verzoeken: anonimiseren (krap) en inzage open, export en correctie afgehandeld.
    const staflid = sql("select s.id from staflid s join account a on a.id = s.account_id where a.email = 'ilse.verbeek@voorbeeld.nl'");
    const actief = sql(`select id from speler where club_id = '${clubId}' and status = 'actief' order by achternaam desc limit 2`).split("\n");
    const dag = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
    await post("/privacyverzoeken", { persoonsoort: "speler", persoonId: spelers[0], soort: "anonimiseren", ingediendDoor: "persoon", ontvangenOp: dag(27) });
    await post("/privacyverzoeken", { persoonsoort: "speler", persoonId: actief[0], soort: "inzage", ingediendDoor: "ouder_verzorger", ontvangenOp: dag(12) });
    const exp = await post("/privacyverzoeken", { persoonsoort: "speler", persoonId: actief[1], soort: "export", ingediendDoor: "ouder_verzorger", ontvangenOp: dag(70) });
    await post(`/privacyverzoeken/${exp.id}/afhandelen`, { uitkomst: "Gegevens per e-mail aan de ouder gestuurd" });
    const cor = await post("/privacyverzoeken", { persoonsoort: "staflid", persoonId: staflid, soort: "correctie", ingediendDoor: "persoon", ontvangenOp: dag(90) });
    await post(`/privacyverzoeken/${cor.id}/afhandelen`, { uitkomst: "Telefoonnummer aangepast" });
    await context.close();
  }

  /** Voorbeeldsituatie voor Doorstroom (eenmalig): de meeste spelers waren vorig seizoen al lid, vijf vertrekken. */
  async function analyseVoorbereiden() {
    const sql = (q) => execFileSync("psql", [process.env.DATABASE_URL, "-Atc", q]).toString().trim();
    const clubId = sql("select id from club where naam = 'v.v. De Waterkant'");
    if (Number(sql(`select count(*) from speler where club_id = '${clubId}' and aangemaakt_op < '2026-01-01'`)) > 0) return;
    // De trigger voor technische velden zet aangemaakt_op vast; daarom zonder triggers (replica).
    sql(`set session_replication_role = replica; update speler set aangemaakt_op = '2025-08-15 12:00+02'
      where club_id = '${clubId}' and status = 'actief' and abs(hashtext(id::text)) % 100 < 82`);
    const { context } = await nieuw(LANDSCHAP, ACCOUNT.cb);
    const spelers = sql(`select id from speler where club_id = '${clubId}' and status = 'actief' and aangemaakt_op < '2026-01-01'
      and geboortejaar between 2015 and 2019 order by md5(id::text) limit 5`).split("\n");
    const r = await context.request.post(`${BASIS}/api/v1/clubs/${clubId}/spelers/vertrekken`, {
      data: { spelerIds: spelers, vertrekdatum: "2026-09-15" },
      headers: { origin: BASIS },
    });
    if (!r.ok()) throw new Error(`vertrekken: ${r.status()} ${await r.text()}`);
    await context.close();
  }

  /**
   * Deel 9: platformbeheer, P01 Clubs, P02 Club aanmaken en P03 KNVB-standaarden. Laat geen gegevens
   * achter: de nieuwe club wordt niet aangemaakt (dubbele naam) en het KNVB-concept wordt aan het eind
   * weer verwijderd.
   */
  async function deel9() {
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      const { context, page } = await nieuw(formaat, ACCOUNT.platform);
      const f = (naam) => foto(page, `${naam}-${stand}`);
      const paneel = () => page.locator(".lhv-paneel").waitFor();
      await page.goto(`${BASIS}/platform`);
      await page.locator(".lhv-clubtabel").waitFor();
      await f("P01-clubs");
      await page.locator(".lhv-versiepil").first().click();
      await paneel();
      await page.getByLabel("Status").selectOption("proef");
      await page.getByLabel(/Reden van de wijziging/).fill("Proefperiode afgesproken");
      await f("P01-abonnement");
      await page.keyboard.press("Escape");
      await page.locator(".lhv-paneel").waitFor({ state: "detached" });
      if (stand === "landschap") {
        await page.getByRole("button", { name: /^Acties voor/ }).first().click();
        await page.locator(".lhv-menu").waitFor();
        await f("P01-menu");
        await page.getByRole("menuitem", { name: "Archiveren" }).click();
        await page.getByRole("alertdialog").waitFor();
        await f("P01-archiveren");
        await page.getByRole("alertdialog").getByRole("button", { name: "Annuleren" }).click();
        await page.getByRole("link", { name: /Gearchiveerd/ }).click();
        await page.waitForLoadState("networkidle");
        await f("P01-gearchiveerd-leeg");
      }
      await page.goto(`${BASIS}/platform`);
      await page.getByRole("button", { name: "Club toevoegen" }).click();
      await paneel();
      await f("P02-club-toevoegen");
      await page.getByLabel(/Clubnaam/).fill("v.v. De Waterkant");
      await page.getByLabel(/^Plaats/).fill("Riverdam");
      await page.getByLabel(/Voornaam/).fill("Fenna");
      await page.getByLabel(/Achternaam/).fill("Mulder");
      await page.getByLabel(/E-mailadres/).fill("fenna.mulder@voorbeeld.nl");
      await page.getByRole("button", { name: "Club aanmaken en uitnodigen" }).click();
      await page.locator(".lhv-veld__fout").first().waitFor();
      await f("P02-naam-bestaat");
      await page.keyboard.press("Escape");
      await page.goto(`${BASIS}/platform/knvb`);
      await page.locator(".lhv-knvbtabel").waitFor();
      await f("P03-knvb-gepubliceerd");
      if (stand === "landschap") {
        await page.getByRole("button", { name: /voorbereiden/ }).click();
        await page.getByRole("button", { name: "Concept aanmaken" }).click();
        await page.locator(".lhv-status--aandacht").waitFor();
        await page.getByRole("button", { name: "Acties voor O10" }).click();
        await page.getByRole("menuitem", { name: "Bewerken" }).click();
        await paneel();
        await page.getByLabel("Minuten per periode").fill("30");
        await page.getByLabel(/Link naar/).fill("https://www.knvb.nl/spelvormen");
        await f("P03-regel-bewerken");
        await page.getByRole("button", { name: "Opslaan" }).click();
        await page.locator(".lhv-paneel").waitFor({ state: "detached" });
        await page.getByRole("button", { name: "Acties voor O13" }).click();
        await page.getByRole("menuitem", { name: "Bewerken" }).click();
        await paneel();
        await page.getByLabel("Wisselregel").selectOption("maximaal");
        await page.getByRole("button", { name: "Opslaan" }).click();
        await page.locator(".lhv-paneel").waitFor({ state: "detached" });
        await page.locator(".lhv-knvbtabel__oud").nth(1).waitFor();
        await f("P03-knvb-concept");
        await page.getByRole("button", { name: "Publiceren" }).click();
        await page.getByRole("alertdialog").waitFor();
        await f("P03-publiceren");
        await page.getByRole("alertdialog").getByRole("button", { name: "Annuleren" }).click();
      } else {
        // Het concept staat er nog van de landschapsronde.
        await page.getByLabel("Seizoen").selectOption({ label: "2027-2028" }).catch(() => undefined);
        await page.locator(".lhv-knvbtabel__oud").first().waitFor();
        await f("P03-knvb-concept");
        await page.getByRole("button", { name: "Concept verwijderen" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Verwijderen" }).click();
        await page.locator(".lhv-status--aandacht").waitFor({ state: "detached" });
      }
      await context.close();
    }
  }

  async function deel8(soort) {
    const sql = (q) => execFileSync("psql", [process.env.DATABASE_URL, "-Atc", q]).toString().trim();
    const klaar = async (page) => {
      await page.locator(".lhv-analyse").waitFor();
      await page.waitForLoadState("networkidle");
      await page.locator(".lhv-analyse [aria-busy]").waitFor({ state: "detached" }).catch(() => undefined);
    };
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      // Technisch coördinator Onderbouw: de lichting staat vast (slotje).
      const { context, page } = await nieuw(formaat, ACCOUNT.tc);
      await page.goto(`${BASIS}/beheer/analyse`);
      await klaar(page);
      await foto(page, `S28-bezetting-tc-${soort}-${stand}`);
      await page.locator(".lhv-leeftijdsopbouw").scrollIntoViewIfNeeded();
      const staven = page.locator(".lhv-staaf");
      await staven.nth(1).hover();
      await foto(page, `S28-leeftijdsopbouw-tc-${soort}-${stand}`);
      await page.getByRole("link", { name: "Doorstroom" }).click();
      await klaar(page);
      await foto(page, `S28-doorstroom-tc-${soort}-${stand}`);
      if (stand === "landschap") {
        await page.locator(".lhv-doorstroomtabel .lhv-getallink").first().click();
        await page.getByRole("dialog").locator(".lhv-spelerlijst").waitFor();
        await foto(page, `S28-doorstroom-spelers-tc-${soort}`);
        await page.keyboard.press("Escape");
        await page.getByRole("link", { name: /Speeltijd/ }).click();
        await page.locator(".lhv-leeg").waitFor();
        await foto(page, `S28-fase2-speeltijd-tc-${soort}`);
      }
      await context.close();
    }
    {
      // Clubbeheerder: hele club, een categorie gekozen, staaf aangeklikt, exportmenu.
      const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.cb);
      await page.goto(`${BASIS}/beheer/analyse`);
      await klaar(page);
      await foto(page, `S28-bezetting-cb-${soort}`);
      await page.locator(".lhv-leeftijdsopbouw").scrollIntoViewIfNeeded();
      await page.locator(".lhv-staaf").nth(3).click();
      await page.getByRole("dialog").locator(".lhv-spelerlijst").waitFor();
      await foto(page, `S28-leeftijdsopbouw-spelers-cb-${soort}`);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Als tabel" }).click();
      await foto(page, `S28-leeftijdsopbouw-tabel-cb-${soort}`);
      await page.getByRole("button", { name: "Bezetting exporteren" }).click();
      await page.getByRole("menuitem", { name: "PDF-rapport" }).waitFor();
      await page.evaluate(() => document.querySelector(".lhv-app main, main")?.scrollTo(0, 0));
      await foto(page, `S28-exporteren-cb-${soort}`);
      await page.keyboard.press("Escape");
      await page.getByLabel("Lichting").selectOption({ label: "Bovenbouw" });
      await klaar(page);
      await foto(page, `S28-bovenbouw-cb-${soort}`);
      // Terug naar de hele club, zodat een volgende run hetzelfde begint.
      await page.getByLabel("Lichting").selectOption({ label: "Hele club" });
      await klaar(page);
      await context.close();
    }
    if (soort === "standaard") {
      // Een pilot krijgt alle functies; daarom ook even de status actief.
      const status = sql("select status from abonnement where club_id = (select id from club where naam = 'v.v. De Waterkant')");
      sql("update abonnement set versie = 'selectie', status = 'actief' where club_id = (select id from club where naam = 'v.v. De Waterkant')");
      try {
        const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.cb);
        await page.goto(`${BASIS}/beheer/analyse`);
        await page.locator(".lhv-slotblok").waitFor();
        await foto(page, "S28-niet-in-versie");
        await context.close();
      } finally {
        sql(`update abonnement set versie = 'topklasse', status = '${status}' where club_id = (select id from club where naam = 'v.v. De Waterkant')`);
      }
    }
  }

  async function deel7(soort) {
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      const { context, page } = await nieuw(formaat, ACCOUNT.cb);
      const f = (naam) => foto(page, `${naam}-${soort}-${stand}`);
      await page.goto(`${BASIS}/beheer/privacy`);
      await page.locator(".lhv-loglijst li").first().waitFor();
      await f("S22-logboek");
      if (stand === "landschap") {
        await page.locator(".lhv-loglijst li", { hasText: "Gewijzigd" }).first().locator(".lhv-logklik").click({ position: { x: 24, y: 20 } });
        await page.getByRole("dialog").waitFor();
        await f("S22-detail");
        await page.getByRole("dialog").getByRole("button", { name: "Sluiten" }).last().click();
        await page.getByRole("button", { name: "Actie", exact: true }).click();
        await f("S22-filter-actie");
        await page.keyboard.press("Escape");
        await page.getByLabel("Zoek op naam van het object").fill("qqq");
        await page.getByText("Geen regels gevonden voor 'qqq'").waitFor();
        await f("S22-geen-resultaat");
      }
      await page.goto(`${BASIS}/beheer/privacy/verzoeken`);
      await page.locator(".lhv-verzoektabel tbody tr").first().waitFor();
      await f("S23-verzoeken");
      if (stand === "landschap") {
        await page.getByRole("link", { name: "Nieuw verzoek" }).click();
        await page.getByLabel("Zoek een speler of staflid op naam").fill("de");
        await page.locator(".lhv-persoonlijst").waitFor();
        await f("S23-nieuw-persoon");
        await page.locator(".lhv-persoonlijst button").first().click();
        await page.getByRole("button", { name: "Volgende" }).click();
        await page.getByRole("radiogroup", { name: "Soort verzoek" }).waitFor();
        await f("S23-nieuw-verzoek");
        await page.goto(`${BASIS}/beheer/privacy/verzoeken`);
        await page.locator(".lhv-verzoektabel tbody tr", { hasText: "Inzage" }).getByRole("link", { name: "Afhandelen" }).click();
        await page.getByRole("button", { name: /Overzicht \(PDF\)/ }).waitFor();
        await f("S23-inzage");
        await page.goto(`${BASIS}/beheer/privacy/verzoeken`);
      }
      const anon = page.locator(".lhv-verzoektabel tbody tr", { hasText: "Anonimiseren" });
      const naam = await anon.locator("td b").first().innerText();
      await anon.getByRole("link", { name: "Afhandelen" }).click();
      await page.getByLabel(/Typ de naam om te bevestigen/).fill(naam);
      await page.getByText("Komt overeen").waitFor();
      await page.mouse.wheel(0, 600);
      await f("S23-uitvoeren");
      await page.goto(`${BASIS}/beheer/privacy/bewaartermijnen`);
      await page.locator(".lhv-bewaartabel tbody tr").first().waitFor();
      await f("S32-bewaartermijnen");
      if (stand === "landschap") {
        await page.getByRole("button", { name: "Nu anonimiseren" }).first().click();
        await page.getByRole("alertdialog").waitFor();
        await f("S32-nu-anonimiseren");
        await page.keyboard.press("Escape");
      }
      await context.close();
    }
  }

  async function deel6(soort) {
    const rijen = (page) => page.locator(".lhv-staftabel tbody tr");
    const plak = (page, tekst) =>
      page.evaluate((t) => {
        const dt = new DataTransfer();
        dt.setData("text/plain", t);
        document.activeElement.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
      }, tekst);
    for (const [stand, formaat] of [["landschap", LANDSCHAP], ["portret", PORTRET]]) {
      const { context, page } = await nieuw(formaat, ACCOUNT.cb);
      const f = (naam) => foto(page, `${naam}-${soort}-${stand}`);
      await page.goto(`${BASIS}/beheer/staf`);
      await rijen(page).first().waitFor();
      await f("S18-staf");
      if (stand === "landschap") {
        await page.getByRole("button", { name: /Staf uitnodigen/ }).click();
        await f("S18-uitnodigen-menu");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Rol", exact: true }).click();
        await f("S18-filter-rol");
        await page.keyboard.press("Escape");
        await rijen(page).nth(0).locator("input[type=checkbox]").check();
        await rijen(page).nth(1).locator("input[type=checkbox]").check();
        await rijen(page).nth(2).locator("input[type=checkbox]").check();
        await f("S18-actiebalk");
      }
      await page.goto(`${BASIS}/beheer/staf/uitnodigingen`);
      await page.waitForLoadState("networkidle");
      await f("S18-uitnodigingen");
      await page.goto(`${BASIS}/beheer/staf`);
      await page.getByPlaceholder("Zoek op naam of e-mailadres").fill("Ilse");
      await rijen(page).first().locator("a").first().click();
      await page.locator(".lhv-detailkop").waitFor();
      await f("S19-detail-tc");
      await page.goto(`${BASIS}/beheer/staf`);
      await page.getByPlaceholder("Zoek op naam of e-mailadres").fill("Daan Visser");
      await rijen(page).first().locator("a").first().click();
      await page.locator(".lhv-detailkop").waitFor();
      await f("S19-detail");
      if (stand === "landschap") {
        await page.getByRole("button", { name: "Rol toevoegen" }).first().click();
        await page.getByRole("dialog").waitFor();
        await f("S19-rol-toevoegen");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: /^Wijzigen/ }).first().click();
        await page.getByRole("radio", { name: "Technisch coördinator" }).click();
        await page.getByRole("radio", { name: /Lichtingen/ }).click();
        await page.getByRole("dialog").locator(".lhv-tags .lhv-tag").first().click();
        await f("S19-clubrol");
        await page.keyboard.press("Escape");
        await page.getByRole("button", { name: "Meer acties" }).click();
        await f("S19-meer");
        await page.getByRole("menuitem", { name: /Toegang tot de club intrekken/ }).click();
        await page.getByRole("alertdialog").waitFor();
        await f("S19-toegang-intrekken");
        await page.keyboard.press("Escape");
      }
      await page.goto(`${BASIS}/beheer/staf/uitnodigen`);
      await page.getByRole("textbox", { name: "E-mailadres" }).waitFor();
      await f("S20-uitnodigen");
      if (stand === "landschap") {
        await page.getByRole("textbox", { name: "E-mailadres" }).fill("sanne.nieuw@voorbeeld.nl");
        await page.getByRole("dialog").getByLabel("Voornaam").fill("Sanne");
        await page.getByRole("dialog").getByLabel("Achternaam").fill("de Boer");
        await page.getByLabel("Team, regel 1").selectOption({ index: 1 });
        await page.getByLabel("Rol, regel 1").selectOption("trainer");
        await page.getByRole("radio", { name: "Technisch coördinator" }).click();
        await page.getByText("Hele club").waitFor();
        await f("S20-ingevuld");
        await page.getByRole("button", { name: /Voorbeeld/ }).click();
        await page.locator(".lhv-mailvoorbeeld").waitFor();
        // Een afgeschermd iframe (sandbox) bereikt nooit "networkidle": hier dus zonder wachten op het netwerk.
        await page.waitForTimeout(600);
        await page.screenshot({ path: path.join(uit, `S20-mailvoorbeeld-${soort}-${stand}.png`) });
        await page.keyboard.press("Escape");
        await page.getByRole("textbox", { name: "E-mailadres" }).fill(ACCOUNT.trainer);
        await page.locator(".lhv-melding-kaart").waitFor();
        await f("S20-bestaand");
      }
      await page.goto(`${BASIS}/beheer/staf/team`);
      const team = page.getByLabel("Team", { exact: true });
      await team.waitFor();
      await f("S29-kies-team");
      // Het eerste team met staf.
      const aantal = await team.locator("option").count();
      for (let i = 1; i < aantal; i++) {
        await team.selectOption({ index: i });
        await page.locator(".lhv-stafinvoer").waitFor();
        await page.waitForLoadState("networkidle");
        if ((await page.locator(".lhv-huidigestaf li").count()) > 0) break;
      }
      await f("S29-team");
      await page.getByLabel("Persoon, rij 1").focus();
      await plak(page, `${ACCOUNT.tc}\t\t\tAssistent\nsanne.nieuw@voorbeeld.nl\tSanne\tde Boer\tTrainer\nmo.nieuw@voorbeeld.nl\tMo\tAmrani\tTM\nrik.nieuw@voorbeeld.nl\tRik\t\tTrainer\n`);
      await page.locator(".lhv-huidigestaf li").first().getByRole("button", { name: /intrekken/ }).click();
      await page.getByLabel("Voornaam, rij 5").focus();
      await page.locator(".lhv-invoer--status .lhv-status").nth(1).waitFor();
      await f("S29-ingevuld");
      if (stand === "landschap") {
        await page.getByLabel("Persoon, rij 5").fill("kuip");
        await page.locator(".lhv-stafzoek__lijst").waitFor();
        await f("S29-zoeken");
      }
      await context.close();
    }
    // De technisch coördinator: alleen inzien en exporteren.
    const { context, page } = await nieuw(LANDSCHAP, ACCOUNT.tc);
    await page.goto(`${BASIS}/beheer/staf`);
    await rijen(page).first().waitFor();
    await foto(page, `S18-staf-tc-${soort}-landschap`);
    await rijen(page).first().locator("a").first().click();
    await page.locator(".lhv-detailkop").waitFor();
    await foto(page, `S19-detail-tc-inzien-${soort}-landschap`);
    await context.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
