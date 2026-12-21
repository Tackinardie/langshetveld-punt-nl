import { describe, expect, it } from "vitest";
import { codeVoor, controleerCode, maakTweestapGeheim, otpauthAdres, tijdvak, tweestapUitgever } from "./tweestap.js";

describe("tweestapscode (TOTP, besluit A8c)", () => {
  const geheim = maakTweestapGeheim();
  const nu = Date.UTC(2026, 11, 14, 10, 0, 15);

  it("accepteert de code van nu en van één tijdvak ernaast", () => {
    expect(controleerCode(geheim, codeVoor(geheim, nu), null, nu)).toBe(tijdvak(nu));
    expect(controleerCode(geheim, codeVoor(geheim, nu - 30_000), null, nu)).toBe(tijdvak(nu) - 1);
    expect(controleerCode(geheim, codeVoor(geheim, nu + 30_000), null, nu)).toBe(tijdvak(nu) + 1);
    expect(controleerCode(geheim, codeVoor(geheim, nu - 90_000), null, nu)).toBeNull();
  });

  it("een code werkt maar één keer", () => {
    const code = codeVoor(geheim, nu);
    expect(controleerCode(geheim, code, tijdvak(nu), nu)).toBeNull();
    expect(controleerCode(geheim, codeVoor(geheim, nu - 30_000), tijdvak(nu), nu)).toBeNull();
  });

  it("weigert onzin en geeft een adres voor de QR-code", () => {
    expect(controleerCode(geheim, "12345", null, nu)).toBeNull();
    expect(controleerCode(geheim, "abcdef", null, nu)).toBeNull();
    expect(otpauthAdres(geheim, "sanne@voorbeeld.nl")).toMatch(/^otpauth:\/\/totp\/langshetveld\.nl:sanne%40voorbeeld\.nl\?/);
  });
});

describe("uitgever in de authenticator-app", () => {
  it("noemt de omgeving buiten productie", () => {
    expect(tweestapUitgever("prod")).toBe("langshetveld.nl");
    expect(tweestapUitgever("test")).toBe("langshetveld.nl (test)");
    const adres = otpauthAdres(maakTweestapGeheim(), "sanne@voorbeeld.nl", tweestapUitgever("test"));
    expect(adres).toMatch(/^otpauth:\/\/totp\/langshetveld\.nl%20\(test\):sanne%40voorbeeld\.nl\?/);
    expect(adres).toContain("issuer=langshetveld.nl%20(test)");
  });
});
