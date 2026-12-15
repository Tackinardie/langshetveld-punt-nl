import { describe, expect, it } from "vitest";
import { controleerWachtwoord } from "./wachtwoord.js";

describe("controleerWachtwoord (besluit A8b)", () => {
  it("accepteert een goed wachtwoord", () => {
    expect(controleerWachtwoord("Kaas-is-lekker-op-zaterdag", "sanne@voorbeeld.nl")).toEqual([]);
  });

  it("weigert te kort en te lang", () => {
    expect(controleerWachtwoord("Kort-1", null)).toContain("te_kort");
    expect(controleerWachtwoord("x".repeat(129) + "!", null)).toContain("te_lang");
  });

  it("weigert veelgebruikte wachtwoorden, ook met cijfers of tekens erachter", () => {
    for (const w of ["1234567890", "Wachtwoord1", "voetbal123", "Password2024!", "Feyenoord1908", "qwertyuiop"]) {
      expect(controleerWachtwoord(w, null), w).toContain("veelgebruikt");
    }
  });

  it("weigert het eigen e-mailadres", () => {
    expect(controleerWachtwoord("sanne.devries@voorbeeld.nl", "Sanne.deVries@voorbeeld.nl")).toContain(
      "gelijk_aan_email",
    );
    expect(controleerWachtwoord("sanne.devries2026", "sanne.devries@voorbeeld.nl")).toContain("gelijk_aan_email");
  });
});
