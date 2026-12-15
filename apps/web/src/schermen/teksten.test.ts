import { describe, expect, it } from "vitest";
import { wanneer } from "./profiel/Profiel";
import { rollenTekst } from "./toegang/Activeren";
import { inGroepjes } from "./toegang/TweestapInstellen";

describe("teksten", () => {
  it("rollen in de welkomsttekst van S02", () => {
    expect(rollenTekst([{ rol: "Trainer", bij: "JO10-1" }])).toBe("trainer van JO10-1");
    expect(rollenTekst([{ rol: "Clubbeheerder" }, { rol: "Coach", bij: "MO11-1" }, { rol: "Technisch coördinator", bij: "Hele club" }])).toBe(
      "clubbeheerder, coach van MO11-1 en technisch coördinator voor de hele club",
    );
  });
  it("laatst gebruikt bij een sessie (S21)", () => {
    const nu = new Date("2026-12-15T15:00:00");
    expect(wanneer("2026-12-15T14:59:30", nu)).toBe("nu");
    expect(wanneer("2026-12-15T14:30:00", nu)).toBe("30 minuten geleden");
    expect(wanneer("2026-12-15T09:05:00", nu)).toBe("vandaag 09:05");
    expect(wanneer("2026-12-14T21:14:00", nu)).toBe("gisteren 21:14");
    expect(wanneer("2026-12-12T10:00:00", nu)).toBe("3 dagen geleden");
    expect(wanneer("2026-09-02T10:00:00", nu)).toBe("2 september 2026");
  });
  it("tweestapssleutel in groepjes van vier", () => {
    expect(inGroepjes("JBSWY3DPEHPK3PXP")).toBe("JBSW Y3DP EHPK 3PXP");
  });
});
