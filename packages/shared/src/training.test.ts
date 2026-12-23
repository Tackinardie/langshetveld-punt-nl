import { describe, expect, it } from "vitest";
import { weekdata } from "./training.js";

describe("elke week (US-15.02)", () => {
  it("tot en met de einddatum, ook over het verzetten van de klok en de jaarwisseling", () => {
    expect(weekdata("2026-10-12", "2026-11-02")).toEqual(["2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02"]);
    expect(weekdata("2026-12-28", "2027-01-10")).toEqual(["2026-12-28", "2027-01-04"]);
    expect(weekdata("2026-10-12", "2026-10-12")).toEqual(["2026-10-12"]);
    expect(weekdata("2026-10-12", "2026-10-11")).toEqual([]);
  });
});
