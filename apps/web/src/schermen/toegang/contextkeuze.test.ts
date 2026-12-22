import type { Clubcontext } from "@langshetveld/shared";
import { describe, expect, it } from "vitest";
import { clubrolLabel } from "./Contextkeuze";

const c = (p: Partial<Clubcontext>) => ({ clubrol: "technisch_coordinator", tcHeleClub: false, tcLichtingen: [], ...p }) as Clubcontext;

describe("clubrol met bereik (S05, bovenbalk)", () => {
  it("noemt de lichtingen van een technisch coördinator", () => {
    expect(clubrolLabel(c({ tcHeleClub: true }))).toBe("Technisch coördinator · Hele club");
    expect(clubrolLabel(c({ tcLichtingen: ["Bovenbouw", "Onderbouw"] }))).toBe("Technisch coördinator · Bovenbouw, Onderbouw");
    expect(clubrolLabel(c({}))).toBe("Technisch coördinator");
    expect(clubrolLabel(c({ clubrol: "clubbeheerder" }))).toBe("Clubbeheerder");
    expect(clubrolLabel(c({ clubrol: "geen" }))).toBeNull();
  });
});
