import { describe, expect, it } from "vitest";
import { leeftijdsklasse, seizoenNaamSchema } from "./seizoen.js";
import { wachtwoordSchema } from "./wachtwoord.js";

describe("seizoen", () => {
  it("accepteert 2026-2027 en weigert 2026-2028", () => {
    expect(seizoenNaamSchema.safeParse("2026-2027").success).toBe(true);
    expect(seizoenNaamSchema.safeParse("2026-2028").success).toBe(false);
  });

  it("berekent de leeftijdsklasse", () => {
    expect(leeftijdsklasse(2015, "2026-2027")).toBe(12);
    expect(leeftijdsklasse(2016, "2026-2027")).toBe(11);
  });
});

describe("wachtwoord", () => {
  it("eist minimaal 10 tekens", () => {
    expect(wachtwoordSchema.safeParse("kort").success).toBe(false);
    expect(wachtwoordSchema.safeParse("lang-genoeg-1").success).toBe(true);
  });
});
