import { describe, expect, it } from "vitest";
import { clubInitialen, metLogo, opKleur } from "./opmaak.js";
import { e01Uitnodiging, e03WachtwoordHerstellen, e05Beveiligingsmelding } from "./sjablonen.js";

const waterkant = { naam: "v.v. De Waterkant", kleur1: "#1E4FA0", kleur2: "#0E2350", kleur3: "#F2C230" };

describe("e-mails E01–E05", () => {
  it("E01 volgt het ontwerp: onderwerp, rollen, boodschap, knop en link als tekst", () => {
    const m = e01Uitnodiging({
      club: waterkant,
      uitnodiger: "Kees Bakker",
      voornaam: "Lotte",
      rollen: [{ rol: "Trainer", bij: "JO10-1" }],
      boodschap: "Welkom bij JO10-1!",
      url: "https://app.langshetveld.nl/activeren/abc",
      geldigTot: new Date("2026-12-28T12:00:00Z"),
    });
    expect(m.onderwerp).toBe("Kees Bakker nodigt je uit voor v.v. De Waterkant");
    expect(m.afzendernaam).toBe("v.v. De Waterkant via langshetveld.nl");
    expect(m.html).toContain("Account activeren");
    expect(m.html).toContain("maandag 28 december 2026");
    expect(m.tekst).toContain("https://app.langshetveld.nl/activeren/abc");
    expect(m.tekst).toContain("- Trainer: JO10-1");
    expect(m.tekst).toContain("Straks leg je er als trainer ook trainingen en wedstrijden mee vast.");
  });

  it("zet het clublogo op de plek van de initialen (B6e)", () => {
    const m = e03WachtwoordHerstellen({ club: { ...waterkant, logo: "clubs/x/logo/y.png" }, voornaam: "Kees", url: "https://x/y" });
    expect(m.logo).toBe("clubs/x/logo/y.png");
    // Klaargezet met initialen, zodat de mail ook zonder logo weg kan.
    expect(m.html).toContain(">W</div>");
    const met = metLogo(m.html);
    expect(met).toContain('src="cid:clublogo@langshetveld.nl"');
    expect(met).not.toContain(">W</div>");
    // Zonder club geen logo: de mail blijft gelijk.
    const zonder = e03WachtwoordHerstellen({ club: null, voornaam: "<!--clublogo-->", url: "https://x/y" });
    expect(zonder.logo).toBeNull();
    expect(metLogo(zonder.html)).toBe(zonder.html);
  });

  it("escapet invoer van gebruikers", () => {
    const m = e01Uitnodiging({
      club: waterkant,
      uitnodiger: "Kees",
      voornaam: "<script>",
      rollen: [],
      boodschap: '"><img src=x>',
      url: "https://app.langshetveld.nl/activeren/abc",
      geldigTot: new Date(),
    });
    expect(m.html).not.toContain("<script>");
    expect(m.html).not.toContain("<img src=x>");
  });

  it("E05 noemt apparaat en browser, geen plaats (A6), en heeft geen knop", () => {
    const m = e05Beveiligingsmelding({
      club: null,
      voornaam: "Kees",
      wijziging: "wachtwoord_gewijzigd",
      tijd: new Date("2026-12-14T09:12:00Z"),
      apparaat: "Safari op iPad",
      andereApparatenUitgelogd: true,
    });
    expect(m.tekst).toContain("Wachtwoord gewijzigd: 14 dec 2026 · 10:12");
    expect(m.tekst).toContain("Dit gebeurde vanaf Safari op iPad. Je andere apparaten zijn uitgelogd.");
    expect(m.tekst).toContain("Was jij dit niet?");
    expect(m.html).not.toContain("<a href");
    expect(m.afzendernaam).toBe("langshetveld.nl");
  });

  it("E03 heeft de link en de geldigheid van 1 uur", () => {
    const m = e03WachtwoordHerstellen({ club: waterkant, voornaam: "Kees", url: "https://x/wachtwoord/abc" });
    expect(m.onderwerp).toBe("Stel een nieuw wachtwoord in");
    expect(m.tekst).toContain("Deze link is 1 uur geldig.");
  });

  it("kiest leesbare tekstkleuren en initialen", () => {
    expect(opKleur("#F2C230")).toBe("#161618");
    expect(opKleur("#0E2350")).toBe("#EDEEF1");
    expect(clubInitialen({ naam: "SV Oostkade Noord" })).toBe("SO");
    expect(clubInitialen({ naam: "v.v. De Waterkant", korteNaam: "WK" })).toBe("WK");
  });
});
