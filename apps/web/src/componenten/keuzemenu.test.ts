import { describe, expect, it } from "vitest";
import { menuPlek } from "./keuzemenu";

const venster = { width: 1200, height: 800 };
const menu = { width: 240, height: 100 };

describe("plek van het keuzemenu", () => {
  it("onder de knop als het past", () => {
    expect(menuPlek({ top: 100, bottom: 130, left: 50, right: 90 }, menu, venster, false)).toEqual({ top: 138, left: 50 });
  });

  it("boven de knop als er onder geen ruimte is (laatste rij van een tabel)", () => {
    expect(menuPlek({ top: 740, bottom: 770, left: 50, right: 90 }, menu, venster, false)).toEqual({ top: 632, left: 50 });
  });

  it("rechts uitgelijnd en binnen het venster", () => {
    expect(menuPlek({ top: 100, bottom: 130, left: 1150, right: 1190 }, menu, venster, true).left).toBe(950);
    expect(menuPlek({ top: 100, bottom: 130, left: 1150, right: 1190 }, menu, venster, false).left).toBe(952);
    expect(menuPlek({ top: 100, bottom: 130, left: 0, right: 30 }, menu, venster, true).left).toBe(8);
  });

  it("past het nergens, dan zo hoog mogelijk binnen het venster", () => {
    expect(menuPlek({ top: 40, bottom: 70, left: 50, right: 90 }, { width: 240, height: 760 }, venster, false).top).toBe(32);
  });
});
