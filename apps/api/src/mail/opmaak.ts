/**
 * Gedeelde opmaak van de e-mails E01–E05 (besluit A7), naar het ontwerp Mail-E01 in docs/ontwerp
 * (css/mail.css). HTML met tabellen en inline stijlen, zodat de mail ook in Outlook goed staat; de
 * donkere modus (Mail-E01-Donker) via prefers-color-scheme voor programma's die dat ondersteunen.
 * Elke mail heeft ook een platte-tekstversie; de link onder de knop staat ook als tekst in de mail.
 */

/** Huisstijl van een club in de kop van de mail; zonder club die van langshetveld.nl. */
export type Afzenderclub = {
  naam: string;
  korteNaam?: string | null;
  kleur1?: string | null;
  kleur2?: string | null;
  kleur3?: string | null;
  /** Sleutel van het logo in de bucket; de verzender zet het bij het versturen inline in de mail (B6e). */
  logo?: string | null;
};

export type Mailinhoud = {
  club: Afzenderclub | null;
  titel: string;
  groet: string;
  /** Alinea's vóór de lijst; tekst met **vet** wordt vet. */
  inleiding: string[];
  lijst?: { links: string; rechts?: string; klein?: boolean }[];
  citaat?: string | null;
  /** Alinea's na de lijst. */
  vervolg?: string[];
  knop?: { tekst: string; url: string };
  klein?: string[];
  waarschuwing?: { vet: string; tekst: string };
  voet: string;
};

const STANDAARD = { kleur1: "#222225", kleur2: "#1F6B3A", kleur3: "#C8F03C" };
const LICHT = "#EDEEF1";
const DONKER = "#161618";
const FONT_TEKST = "Barlow, 'Segoe UI', Helvetica, Arial, sans-serif";
const FONT_KOP = "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
const FONT_LABEL = "'IBM Plex Mono', Consolas, monospace";

export function escape(tekst: string): string {
  return tekst
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** **vet** naar <strong>, na escapen. */
function opmaak(tekst: string): string {
  return escape(tekst).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}

function zonderOpmaak(tekst: string): string {
  return tekst.replace(/\*\*(.+?)\*\*/g, "$1");
}

/** Tekstkleur met voldoende contrast op een achtergrondkleur (zoals op-kleur-* in het design system). */
export function opKleur(achtergrond: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(achtergrond);
  if (!m) return LICHT;
  const n = Number.parseInt(m[1]!, 16);
  const kanaal = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * kanaal((n >> 16) & 255) + 0.7152 * kanaal((n >> 8) & 255) + 0.0722 * kanaal(n & 255);
  return l > 0.4 ? DONKER : LICHT;
}

/**
 * De plek van het clublogo in de kop. In de klaargezette mail staan daar de initialen; heeft de club een
 * logo, dan vervangt metLogo ze bij het versturen. De tekens < en > uit invoer zijn altijd ge-escapet, dus
 * tekst van een gebruiker kan deze markering niet namaken.
 */
const LOGO_BEGIN = "<!--clublogo-->";
const LOGO_EIND = "<!--/clublogo-->";
export const LOGO_CID = "clublogo@langshetveld.nl";

/** Zet het logo op de plek van de initialen; `bron` is `cid:…` in een mail of een data-link in het voorbeeld (S20). */
export function metLogo(html: string, bron: string = `cid:${LOGO_CID}`): string {
  const van = html.indexOf(LOGO_BEGIN);
  const tot = html.indexOf(LOGO_EIND);
  if (van < 0 || tot < van) return html;
  const img = `<img src="${escape(bron)}" width="44" height="44" alt="" style="display:block;width:44px;height:44px;border:0">`;
  return html.slice(0, van) + img + html.slice(tot + LOGO_EIND.length);
}

/** Initialen voor een club zonder logo (D10m), en als het logo bij het versturen niet te lezen is: bijv. "WK". */
export function clubInitialen(club: Afzenderclub): string {
  if (club.korteNaam && club.korteNaam.length <= 3) return club.korteNaam.toUpperCase();
  const woorden = club.naam
    .split(/\s+/)
    .filter((w) => w && !w.includes(".") && !["de", "het", "'t"].includes(w.toLowerCase()));
  const letters = woorden.length >= 2 ? woorden[0]![0]! + woorden[1]![0]! : (woorden[0] ?? club.naam).slice(0, 1);
  return letters.toUpperCase();
}

export function afzendernaam(club: Afzenderclub | null): string {
  return club ? `${club.naam} via langshetveld.nl` : "langshetveld.nl";
}

export function bouwMail(m: Mailinhoud): { html: string; tekst: string } {
  const k1 = m.club?.kleur1 ?? STANDAARD.kleur1;
  const k2 = m.club?.kleur2 ?? STANDAARD.kleur2;
  const k3 = m.club?.kleur3 ?? STANDAARD.kleur3;
  const kopNaam = m.club?.naam ?? "langshetveld.nl";
  const p = (tekst: string, stijl = "") =>
    `<p style="margin:0 0 16px 0;font-size:16px;line-height:25px;${stijl}">${opmaak(tekst)}</p>`;

  const logo = m.club
    ? `<td width="44" style="padding-right:12px">${LOGO_BEGIN}<div style="width:44px;height:44px;line-height:44px;border-radius:50%;background:${k1};color:${opKleur(k1)};box-shadow:inset 0 0 0 2px ${k3};text-align:center;font-family:${FONT_KOP};font-weight:800;font-size:17px">${escape(clubInitialen(m.club))}</div>${LOGO_EIND}</td>`
    : "";

  const lijst = m.lijst?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="lhv-lijst" style="margin:0 0 16px 0;background:#F4F5F7;border-left:4px solid ${k1}"><tr><td style="padding:12px 16px">${m.lijst
        .map(
          (r) =>
            `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="font-size:16px;line-height:25px;font-weight:500">${escape(r.links)}</td>${
              r.rechts
                ? `<td align="right" style="${r.klein ? `font-family:${FONT_LABEL};font-size:13px;font-weight:500` : `font-family:${FONT_KOP};font-weight:800;font-size:18px`}">${escape(r.rechts)}</td>`
                : ""
            }</tr></table>`,
        )
        .join("")}</td></tr></table>`
    : "";

  const citaat = m.citaat
    ? `<p class="lhv-citaat" style="margin:0 0 16px 0;padding:4px 0 4px 16px;border-left:2px solid #C9CCD3;color:#44474F;font-style:italic;font-size:16px;line-height:25px">"${escape(m.citaat)}"</p>`
    : "";

  const knop = m.knop
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px 0"><tr><td style="border-radius:4px;background:${k1}"><a href="${escape(m.knop.url)}" style="display:inline-block;padding:14px 24px;font-family:${FONT_TEKST};font-size:16px;font-weight:600;color:${opKleur(k1)};text-decoration:none;border-radius:4px">${escape(m.knop.tekst)}</a></td></tr></table>
<p class="lhv-zacht" style="margin:0 0 16px 0;font-size:13px;line-height:19px;color:#5B5F68;word-break:break-all">Werkt de knop niet? Kopieer deze link in je browser:<br><a href="${escape(m.knop.url)}" style="color:${k1}">${escape(m.knop.url)}</a></p>`
    : "";

  const waarschuwing = m.waarschuwing
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 16px 0"><tr><td style="padding:12px 16px;border:1px solid #C9CCD3;border-left:4px solid #B42318;border-radius:4px;font-size:15px;line-height:22px"><strong>${escape(m.waarschuwing.vet)}</strong> ${escape(m.waarschuwing.tekst)}</td></tr></table>`
    : "";

  const html = `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(m.titel)}</title>
<style>
@media (prefers-color-scheme: dark) {
  .lhv-achtergrond { background:#0E0F11 !important; }
  .lhv-mail { background:#1B1D21 !important; color:#EDEEF1 !important; }
  .lhv-lijst { background:#24272C !important; }
  .lhv-citaat { color:#C5C8CF !important; border-color:#3A3D44 !important; }
  .lhv-zacht { color:#A9ADB6 !important; }
  .lhv-voet { color:#8E929B !important; border-color:#2C2F35 !important; }
}
</style>
</head>
<body style="margin:0;padding:0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="lhv-achtergrond" style="background:#E4E6EA">
<tr><td align="center" style="padding:32px 8px 48px 8px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" class="lhv-mail" style="width:600px;max-width:100%;background:#ffffff;color:#161618;border-radius:4px;font-family:${FONT_TEKST}">
<tr><td style="padding:20px 32px;background:${k2};color:${opKleur(k2)};border-radius:4px 4px 0 0">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>${logo}<td style="font-family:${FONT_KOP};font-weight:800;font-size:22px;text-transform:uppercase;letter-spacing:.02em;color:${opKleur(k2)}">${escape(kopNaam)}</td></tr></table>
</td></tr>
<tr><td style="height:6px;line-height:6px;font-size:0;background:${k3}">&nbsp;</td></tr>
<tr><td style="padding:32px 32px 16px 32px">
<h1 style="margin:0 0 16px 0;font-family:${FONT_KOP};font-weight:800;font-size:34px;line-height:34px;text-transform:uppercase">${escape(m.titel)}</h1>
${p(m.groet)}
${m.inleiding.map((t) => p(t)).join("\n")}
${lijst}
${citaat}
${(m.vervolg ?? []).map((t) => p(t)).join("\n")}
${waarschuwing}
${knop}
${(m.klein ?? []).map((t) => `<p class="lhv-zacht" style="margin:0 0 16px 0;font-size:14px;line-height:21px;color:#5B5F68">${opmaak(t)}</p>`).join("\n")}
</td></tr>
<tr><td class="lhv-voet" style="padding:20px 32px 24px 32px;border-top:1px solid #E4E6EA;font-size:12px;line-height:18px;color:#6B6F78">
<p style="margin:0 0 10px 0">${escape(m.voet)}</p>
<p style="margin:0">langshetveld.nl · alles van je club, langs het veld</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
`;

  const regels: string[] = [m.titel.toUpperCase(), "", m.groet, ""];
  for (const t of m.inleiding) regels.push(zonderOpmaak(t), "");
  if (m.lijst?.length) {
    for (const r of m.lijst) regels.push(`- ${r.links}${r.rechts ? `: ${r.rechts}` : ""}`);
    regels.push("");
  }
  if (m.citaat) regels.push(`"${m.citaat}"`, "");
  for (const t of m.vervolg ?? []) regels.push(zonderOpmaak(t), "");
  if (m.waarschuwing) regels.push(`${m.waarschuwing.vet} ${m.waarschuwing.tekst}`, "");
  if (m.knop) regels.push(`${m.knop.tekst}:`, m.knop.url, "");
  for (const t of m.klein ?? []) regels.push(zonderOpmaak(t), "");
  regels.push("--", m.voet, "langshetveld.nl · alles van je club, langs het veld", "");

  return { html, tekst: regels.join("\n") };
}
