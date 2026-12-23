/**
 * De vijf e-mails van fase 1 (7.4, E01–E05), naar de ontwerpen in docs/ontwerp (Mail-E01 t/m E05).
 * Elke functie geeft onderwerp, HTML en platte tekst; versturen gaat via de wachtrij (besluit A7).
 */
import type { MailSoort } from "@langshetveld/shared";
import { afzendernaam, bouwMail, type Afzenderclub } from "./opmaak.js";

export type Mail = {
  soort: MailSoort;
  afzendernaam: string;
  onderwerp: string;
  html: string;
  tekst: string;
  /** Sleutel van het clublogo in de bucket, of null (B6e). */
  logo: string | null;
};

/** Een rol in een mail: bijv. { rol: "Trainer", bij: "JO10-1" } of { rol: "Clubbeheerder" }. */
export type Mailrol = { rol: string; bij?: string | null };

const TIJDZONE = "Europe/Amsterdam";

function datumLang(d: Date): string {
  return new Intl.DateTimeFormat("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TIJDZONE,
  }).format(d);
}

function datumKort(d: Date): string {
  const delen = new Intl.DateTimeFormat("nl-NL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TIJDZONE,
  }).formatToParts(d);
  const w = (t: string) => delen.find((p) => p.type === t)?.value ?? "";
  return `${w("day")} ${w("month").replace(".", "")} ${w("year")} · ${w("hour")}:${w("minute")}`;
}

function rolTekst(r: Mailrol): string {
  return r.bij ? `${r.rol.toLowerCase()} van ${r.bij}` : r.rol.toLowerCase();
}

function voetClub(club: Afzenderclub | null, reden: string): string {
  return club
    ? `Verstuurd via langshetveld.nl namens ${club.naam}. ${reden} Op deze e-mail kun je niet antwoorden.`
    : `Verstuurd door langshetveld.nl. ${reden} Op deze e-mail kun je niet antwoorden.`;
}

function maak(soort: MailSoort, club: Afzenderclub | null, onderwerp: string, inhoud: Parameters<typeof bouwMail>[0]): Mail {
  return { soort, afzendernaam: afzendernaam(club), onderwerp, ...bouwMail(inhoud), logo: club?.logo ?? null };
}

/** E01: uitnodiging voor een nieuw account (S20, S29, P02). Geldig 14 dagen. */
export function e01Uitnodiging(p: {
  club: Afzenderclub;
  uitnodiger: string;
  voornaam: string;
  rollen: Mailrol[];
  boodschap?: string | null;
  url: string;
  geldigTot: Date;
}): Mail {
  const teamrol = p.rollen.find((r) => r.bij && !/coördinator/i.test(r.rol));
  return maak("E01", p.club, `${p.uitnodiger} nodigt je uit voor ${p.club.naam}`, {
    club: p.club,
    titel: "Je bent uitgenodigd",
    groet: `Hoi ${p.voornaam},`,
    inleiding: [
      `${p.uitnodiger} nodigt je uit voor **${p.club.naam}** op langshetveld.nl. Je krijgt ${p.rollen.length === 1 ? "deze rol" : "deze rollen"}:`,
    ],
    lijst: p.rollen.map((r) => ({ links: r.rol, rechts: r.bij ?? undefined })),
    citaat: p.boodschap,
    vervolg: [
      `Met langshetveld.nl houdt de club teams, spelers en staf op één plek bij.${
        teamrol ? ` Straks leg je er als ${teamrol.rol.toLowerCase()} ook trainingen en wedstrijden mee vast.` : ""
      }`,
    ],
    knop: { tekst: "Account activeren", url: p.url },
    klein: [`Deze uitnodiging is 14 dagen geldig, tot ${datumLang(p.geldigTot)}.`],
    voet: voetClub(
      p.club,
      `Je krijgt deze e-mail omdat ${p.uitnodiger} je heeft uitgenodigd${p.rollen[0] ? ` als ${rolTekst(p.rollen[0])}` : ""}.`,
    ),
  });
}

/** E02: een bestaand account krijgt een of meer nieuwe rollen. */
export function e02NieuweRol(p: {
  club: Afzenderclub;
  toekenner: string;
  voornaam: string;
  nieuweRollen: Mailrol[];
  bestaandeRollen: Mailrol[];
  url: string;
}): Mail {
  const bestaand = p.bestaandeRollen.map(rolTekst);
  const zin =
    bestaand.length === 0
      ? "Je logt in met je gewone e-mailadres en wachtwoord."
      : `Je bestaande ${bestaand.length === 1 ? "rol" : "rollen"} als ${opsomming(bestaand)} ${
          bestaand.length === 1 ? "blijft" : "blijven"
        }. Je logt in met je gewone e-mailadres en wachtwoord.`;
  return maak("E02", p.club, `Je hebt een nieuwe rol bij ${p.club.naam}`, {
    club: p.club,
    titel: p.nieuweRollen.length === 1 ? "Je hebt een nieuwe rol" : "Je hebt nieuwe rollen",
    groet: `Hoi ${p.voornaam},`,
    inleiding: [
      `${p.toekenner} heeft je bij **${p.club.naam}** ${p.nieuweRollen.length === 1 ? "een nieuwe rol" : "nieuwe rollen"} gegeven:`,
    ],
    lijst: p.nieuweRollen.map((r) => ({ links: r.rol, rechts: r.bij ?? undefined })),
    vervolg: [zin],
    knop: { tekst: "Naar langshetveld.nl", url: p.url },
    voet: voetClub(p.club, "Je krijgt deze e-mail omdat je rollen bij de club zijn gewijzigd."),
  });
}

/** E03: wachtwoord herstellen (S03). Geldig 1 uur. */
export function e03WachtwoordHerstellen(p: { club: Afzenderclub | null; voornaam: string; url: string }): Mail {
  return maak("E03", p.club, "Stel een nieuw wachtwoord in", {
    club: p.club,
    titel: "Nieuw wachtwoord",
    groet: `Hoi ${p.voornaam},`,
    inleiding: [
      "Je hebt gevraagd om een nieuw wachtwoord voor langshetveld.nl. Kies hieronder een nieuw wachtwoord van minimaal 10 tekens.",
    ],
    knop: { tekst: "Nieuw wachtwoord instellen", url: p.url },
    klein: [
      "Deze link is 1 uur geldig. Na het instellen word je op je andere apparaten uitgelogd.",
      "Heb je dit niet aangevraagd? Dan kun je deze e-mail negeren.",
    ],
    voet: voetClub(
      p.club,
      "Je krijgt deze e-mail omdat iemand een nieuw wachtwoord heeft aangevraagd voor dit adres.",
    ),
  });
}

/** E04: nieuw e-mailadres bevestigen (S21), naar het nieuwe adres. Geldig 24 uur. */
export function e04EmailBevestigen(p: {
  club: Afzenderclub | null;
  voornaam: string;
  nieuwEmail: string;
  oudEmail: string;
  url: string;
}): Mail {
  return maak("E04", p.club, "Bevestig je nieuwe e-mailadres", {
    club: p.club,
    titel: "Bevestig je e-mailadres",
    groet: `Hoi ${p.voornaam},`,
    inleiding: [
      `Je wilt voortaan inloggen met **${p.nieuwEmail}**. Tot je dit adres bevestigt, log je in met je oude adres ${p.oudEmail}.`,
    ],
    knop: { tekst: "E-mailadres bevestigen", url: p.url },
    klein: ["Deze link is 24 uur geldig. Niet door jou aangevraagd? Negeer deze e-mail; er verandert dan niets."],
    voet: voetClub(p.club, "Je krijgt deze e-mail omdat dit adres in Mijn profiel is ingevuld."),
  });
}

export type Beveiligingswijziging =
  | "wachtwoord_gewijzigd"
  | "email_gewijzigd"
  | "tweestap_aangezet"
  | "tweestap_uitgezet"
  | "tweestap_gereset";

const WIJZIGING_LABEL: Record<Beveiligingswijziging, string> = {
  wachtwoord_gewijzigd: "Wachtwoord gewijzigd",
  email_gewijzigd: "E-mailadres gewijzigd",
  tweestap_aangezet: "Tweestapsverificatie aangezet",
  tweestap_uitgezet: "Tweestapsverificatie uitgezet",
  tweestap_gereset: "Tweestapsverificatie opnieuw ingesteld",
};

/** E05: beveiligingsmelding, zonder knop. Besluit A6: apparaat en browser, geen plaats. */
export function e05Beveiligingsmelding(p: {
  club: Afzenderclub | null;
  voornaam: string;
  wijziging: Beveiligingswijziging;
  tijd: Date;
  apparaat: string | null;
  andereApparatenUitgelogd?: boolean;
  nieuwEmail?: string;
}): Mail {
  const zinnen: string[] = [];
  if (p.wijziging === "email_gewijzigd" && p.nieuwEmail) {
    zinnen.push(`Je logt voortaan in met **${p.nieuwEmail}**.`);
  }
  if (p.apparaat) zinnen.push(`Dit gebeurde vanaf ${p.apparaat}.`);
  else if (p.wijziging === "tweestap_gereset") zinnen.push("Dit is gedaan door support van langshetveld.nl, op verzoek van je club.");
  if (p.andereApparatenUitgelogd) zinnen.push("Je andere apparaten zijn uitgelogd.");
  return maak("E05", p.club, "Er is iets gewijzigd aan je account", {
    club: p.club,
    titel: "Je account is gewijzigd",
    groet: `Hoi ${p.voornaam},`,
    inleiding: [],
    lijst: [{ links: WIJZIGING_LABEL[p.wijziging], rechts: datumKort(p.tijd), klein: true }],
    vervolg: zinnen.length ? [zinnen.join(" ")] : [],
    waarschuwing: { vet: "Was jij dit niet?", tekst: "Neem direct contact op met je clubbeheerder." },
    voet: voetClub(
      p.club,
      "Je krijgt deze e-mail omdat er iets is gewijzigd aan je account. Deze melding kun je niet uitzetten.",
    ),
  });
}

/**
 * MCP-SLE-08: variant van E05 aan alle clubbeheerders als er een nieuwe clubsleutel voor de MCP-koppeling is.
 * De sleutel zelf staat er niet in.
 */
export function e05Clubsleutel(p: {
  club: Afzenderclub;
  voornaam: string;
  soort: "gemaakt" | "vervangen";
  door: string;
  tijd: Date;
  niveau: string;
  geldigTot: Date;
}): Mail {
  const wat = p.soort === "gemaakt" ? "Clubsleutel gemaakt" : "Clubsleutel vervangen";
  return maak("E05", p.club, "Er is een nieuwe sleutel voor de MCP-koppeling", {
    club: p.club,
    titel: "Nieuwe clubsleutel",
    groet: `Hoi ${p.voornaam},`,
    inleiding: [],
    lijst: [
      { links: wat, rechts: datumKort(p.tijd), klein: true },
      { links: "Door", rechts: p.door, klein: true },
      { links: "Wat de sleutel mag", rechts: p.niveau, klein: true },
      { links: "Geldig tot en met", rechts: datumLang(p.geldigTot), klein: true },
    ],
    vervolg: [
      `Met deze sleutel kan een AI-app, zoals Claude, gegevens van ${p.club.naam} lezen.${p.soort === "vervangen" ? " De oude sleutel werkt niet meer." : ""}`,
    ],
    waarschuwing: { vet: "Klopt dit niet?", tekst: "Zet de MCP-koppeling uit in de beheermodule, bij Club." },
    voet: voetClub(p.club, "Je krijgt deze e-mail omdat je clubbeheerder bent. Deze melding kun je niet uitzetten."),
  });
}

function opsomming(delen: string[]): string {
  if (delen.length <= 1) return delen.join("");
  return `${delen.slice(0, -1).join(", ")} en ${delen.at(-1)}`;
}
