/**
 * Exporteren in Analyse (S28): het actieve tabblad als CSV (puntkomma, UTF-8 met BOM, zoals de andere
 * exports) of als PDF-rapport (A4, standaardlettertype). Bevat alleen aantallen, geen namen.
 */
import type { BezettingAntwoord, DoorstroomAntwoord } from "@langshetveld/shared";
import PDFDocument from "pdfkit";

export type Analysegegevens = ({ tabblad: "bezetting" } & BezettingAntwoord) | ({ tabblad: "doorstroom" } & DoorstroomAntwoord);

const csvVeld = (v: unknown) => {
  const t = v === null || v === undefined ? "" : String(v);
  // Formules onschadelijk maken (CSV-injectie), maar getallen als -6 of +3 laten staan.
  const veilig = /^[=+\-@]/.test(t) && !/^[+-]?\d+%?$/.test(t) ? `'${t}` : t;
  return /[";\n\r]/.test(veilig) ? `"${veilig.replaceAll('"', '""')}"` : veilig;
};
const regel = (velden: unknown[]) => velden.map(csvVeld).join(";");
const teken = (n: number) => (n > 0 ? `+${n}` : String(n));
const procent = (p: number | null) => (p === null ? "–" : `${p}%`);

/** De filters als één regel: "Seizoen 2026-2027 · Lichting Onderbouw · Categorie JO9". */
export function filterregel(g: Analysegegevens): string {
  const delen = [`Seizoen ${g.seizoen.naam}${g.seizoen.status === "in_voorbereiding" ? " (in voorbereiding, voorlopige cijfers)" : ""}`, g.lichting ? `Lichting ${g.lichting.naam} (${g.lichting.omschrijving})` : "Hele club of alle eigen lichtingen"];
  if (g.categorie) delen.push(`Categorie ${g.categorie.naam}`);
  if (g.team) delen.push(`Team ${g.team.naam}`);
  return delen.join(" · ");
}

function tabellen(g: Analysegegevens): { titel: string; kop: string[]; rijen: (string | number)[][] }[] {
  if (g.tabblad === "bezetting") {
    return [
      {
        titel: "Teams",
        kop: ["Team", "Spelvorm", "Vast", "Invallers", "Veld", "Verschil", "Coach", "Overige staf"],
        rijen: g.teams.map((t) => [t.naam, `${t.spelvorm}-tegen-${t.spelvorm}`, t.vast, t.invallers, t.spelvorm, teken(t.verschil), t.coach ? "Ja" : "Nee", t.overigeStaf]),
      },
      {
        titel: "Leeftijdsopbouw",
        kop: ["Geboortejaar", "Nu", "Jongens", "Meisjes", "Onbekend", "Totaal"],
        rijen: g.leeftijdsopbouw.map((j) => [j.geboortejaar, j.leeftijdscategorie, j.jongens, j.meisjes, j.onbekend, j.totaal]),
      },
    ];
  }
  const t = g.totaal;
  return [
    {
      titel: g.vorigSeizoen ? `Doorstroom ${g.vorigSeizoen.naam} naar ${g.seizoen.naam}` : "Doorstroom",
      kop: ["Geboortejaar", "Nu", "Vorig seizoen", "Behouden", "Nieuw", "Vertrokken", "Naar andere lichting", "Dit seizoen", "% behouden"],
      rijen: [
        ...g.rijen.map((r) => [r.geboortejaar, r.leeftijdscategorie, r.vorigSeizoen, r.behouden, r.nieuw, r.vertrokken, r.naarAndereLichting, r.ditSeizoen, procent(r.percentageBehouden)]),
        ...(g.vorigSeizoen ? [["Totaal", "", t.vorigSeizoen, t.behouden, t.nieuw, t.vertrokken, t.naarAndereLichting, t.ditSeizoen, procent(t.percentageBehouden)]] : []),
      ],
    },
  ];
}

function kerncijfers(g: Analysegegevens): [string, string][] {
  if (g.tabblad === "bezetting") {
    const k = g.kerncijfers;
    return [
      ["Teams", String(k.teams)],
      ["Spelers", `${k.spelers} (${k.spelersVast} vast in een team)`],
      ["Spelers zonder team", String(k.spelersZonderTeam)],
      ["Teams zonder coach", k.teamsZonderCoach ? `${k.teamsZonderCoach} (${k.teamsZonderCoachNamen.join(", ")})` : "0"],
    ];
  }
  if (!g.vorigSeizoen) return [["Doorstroom", "Doorstroom is beschikbaar vanaf het tweede seizoen"]];
  const t = g.totaal;
  return [
    [g.vorigSeizoen.naam, String(t.vorigSeizoen)],
    ["Vertrokken", String(t.vertrokken)],
    ["Naar andere lichting", String(t.naarAndereLichting)],
    ["Nieuw", `${t.nieuw} (waarvan ${t.vanAndereLichting} uit een andere lichting)`],
    [g.seizoen.naam, String(t.ditSeizoen)],
    ["% behouden", procent(t.percentageBehouden)],
  ];
}

export function analyseCsv(g: Analysegegevens): string {
  const regels = [regel([`Analyse ${g.tabblad}`]), regel([filterregel(g)]), ""];
  for (const [k, v] of kerncijfers(g)) regels.push(regel([k, v]));
  for (const t of tabellen(g)) regels.push("", regel([t.titel]), regel(t.kop), ...t.rijen.map(regel));
  return `﻿${regels.join("\r\n")}\r\n`;
}

/** Het standaardlettertype kent alleen Windows-1252. */
const pdfTekst = (s: string) => s.replaceAll("–", "-").replaceAll("−", "-");

export function analysePdf(club: string, g: Analysegegevens): Promise<Buffer> {
  return new Promise((klaar, mis) => {
    const titel = g.tabblad === "bezetting" ? "Analyse - Bezetting" : "Analyse - Doorstroom";
    const doc = new PDFDocument({ size: "A4", margin: 40, info: { Title: titel, Author: club } });
    const delen: Buffer[] = [];
    doc.on("data", (d: Buffer) => delen.push(d));
    doc.on("end", () => klaar(Buffer.concat(delen)));
    doc.on("error", mis);
    const breedte = doc.page.width - 80;

    doc.font("Helvetica-Bold").fontSize(18).text(titel);
    doc.moveDown(0.2).font("Helvetica").fontSize(9).fillColor("#444");
    doc.text(pdfTekst(`${club} · ${filterregel(g)}`));
    doc.text(`Opgemaakt op ${new Date().toLocaleString("nl-NL", { timeZone: "Europe/Amsterdam" })}`);
    doc.fillColor("black").moveDown(0.8);

    for (const [k, v] of kerncijfers(g)) {
      doc.font("Helvetica-Bold").fontSize(10).text(`${pdfTekst(k)}: `, { continued: true }).font("Helvetica").text(pdfTekst(v));
    }

    for (const t of tabellen(g)) {
      doc.moveDown(1).font("Helvetica-Bold").fontSize(12).text(pdfTekst(t.titel), 40);
      doc.moveDown(0.3);
      const kolom = breedte / t.kop.length;
      const rij = (velden: (string | number)[], vet = false) => {
        if (doc.y > doc.page.height - 70) doc.addPage();
        const y = doc.y;
        doc.font(vet ? "Helvetica-Bold" : "Helvetica").fontSize(8);
        velden.forEach((v, i) => doc.text(pdfTekst(String(v)), 40 + i * kolom, y, { width: kolom - 4, lineBreak: false }));
        doc.y = y + 14;
      };
      rij(t.kop, true);
      doc.moveTo(40, doc.y - 3).lineTo(40 + breedte, doc.y - 3).strokeColor("#999").stroke();
      for (const r of t.rijen) rij(r, r[0] === "Totaal");
      if (t.rijen.length === 0) rij(["Geen gegevens"]);
    }

    if (g.tabblad === "bezetting" && g.leeftijdsopbouw.length > 0) {
      // Staafdiagram: per geboortejaar jongens, meisjes en onbekend op elkaar.
      const hoogte = 140;
      if (doc.y > doc.page.height - hoogte - 90) doc.addPage();
      doc.moveDown(1).font("Helvetica-Bold").fontSize(12).text("Leeftijdsopbouw (diagram)", 40);
      const basis = doc.y + hoogte + 10;
      const max = Math.max(1, ...g.leeftijdsopbouw.map((j) => j.totaal));
      const vak = breedte / g.leeftijdsopbouw.length;
      const staaf = Math.min(40, vak * 0.6);
      g.leeftijdsopbouw.forEach((j, i) => {
        const x = 40 + i * vak + (vak - staaf) / 2;
        let y = basis;
        for (const [n, kleur] of [
          [j.jongens, "#1F6B3A"],
          [j.meisjes, "#6B4FD8"],
          [j.onbekend, "#AAAAAA"],
        ] as const) {
          const h = (n / max) * hoogte;
          if (h > 0) doc.rect(x, y - h, staaf, h).fill(kleur);
          y -= h;
        }
        doc.fillColor("black").font("Helvetica").fontSize(7);
        doc.text(String(j.totaal), x - 5, y - 10, { width: staaf + 10, align: "center", lineBreak: false });
        doc.text(String(j.geboortejaar), x - 5, basis + 3, { width: staaf + 10, align: "center", lineBreak: false });
      });
      doc.y = basis + 16;
      doc.font("Helvetica").fontSize(8).text("Groen: jongens · Paars: meisjes · Grijs: onbekend", 40);
    }
    doc.end();
  });
}
