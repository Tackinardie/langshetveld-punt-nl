import { describe, expect, it } from "vitest";
import { leesbaar, logwaarde, type Namen } from "./logboektekst.js";

const namen: Namen = {
  spelers: new Map(),
  oefeningen: new Map([["o1", "Rondo 4-tegen-2"]]),
  velden: new Map([["v2", "Veld 2"]]),
};

describe("Leesbare wijzigingen in het logboek (S22)", () => {
  it("onderdelen van een training", () => {
    const w = [{ veld: "onderdelen", oud: [], nieuw: [{ oefeningId: "o1", titel: null, duur: 15 }, { oefeningId: null, titel: "Partij", duur: null }, { oefeningId: "weg", titel: null, duur: 5 }] }];
    expect(leesbaar("trainingsonderdeel", w, namen)).toEqual([{ veld: "onderdelen", oud: [], nieuw: ["Rondo 4-tegen-2 (15 min)", "Partij", "Verwijderde oefening (5 min)"] }]);
  });

  it("vaste trainingen met dag, tijd en veld", () => {
    const t = { dag: 2, begintijd: "18:00", eindtijd: "19:00", veld_id: "v2", deelveld: "A" };
    expect(leesbaar("vaste_training", [{ veld: "trainingen", oud: [{ ...t, veld_id: null, deelveld: null }], nieuw: [t] }], namen)).toEqual([
      { veld: "trainingen", oud: ["Dinsdag 18:00–19:00"], nieuw: ["Dinsdag 18:00–19:00 op 2A"] },
    ]);
  });

  it("beschikbaarheid als periode", () => {
    const w = [{ veld: "beschikbaarheid", oud: [], nieuw: { soort: "geblesseerd", van: "2026-12-01", tot: "2026-12-20" } }];
    expect(leesbaar("beschikbaarheid", w, namen)).toEqual([{ veld: "beschikbaarheid", oud: [], nieuw: ["Geblesseerd vanaf 1 dec 2026 tot en met 20 dec 2026"] }]);
  });

  it("een veld met zijn naam; gewone velden blijven zoals ze zijn", () => {
    expect(leesbaar("wedstrijd", [{ veld: "veldId", oud: null, nieuw: "v2" }, { veld: "status", oud: "gepland", nieuw: "afgelast" }], namen)).toEqual([
      { veld: "veld", oud: null, nieuw: "Veld 2" },
      { veld: "status", oud: "gepland", nieuw: "afgelast" },
    ]);
  });

  it("waarden als tekst", () => {
    expect([logwaarde(null), logwaarde([]), logwaarde(["a", "b"]), logwaarde(3)]).toEqual(["leeg", "leeg", "a, b", "3"]);
  });
});
