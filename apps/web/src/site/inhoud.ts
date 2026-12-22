/** Teksten en gegevens van de website. Beloof alleen wat er is: de stand per onderdeel staat erbij. */

/** Moet bestaan vóór de website openbaar wordt (docs/requirements/10-website.md, open punt 1). */
export const CONTACT = "info@langshetveld.nl";
export const AANMELDEN = `mailto:${CONTACT}?subject=${encodeURIComponent("Onze club wil langshetveld.nl proberen")}&body=${encodeURIComponent(
  "Club:\nPlaats:\nAantal teams (ongeveer):\nMijn functie bij de club:\nTelefoonnummer (als je liever gebeld wordt):\n",
)}`;

export type Palet = { naam: string; kleur1: string; kleur2: string; kleur3: string };
export const PALETTEN: Palet[] = [
  { naam: "Standaard", kleur1: "#222225", kleur2: "#1F6B3A", kleur3: "#C8F03C" },
  { naam: "Blauw-geel", kleur1: "#1E4FA0", kleur2: "#0E2350", kleur3: "#F2C230" },
  { naam: "Rood-wit", kleur1: "#A3182B", kleur2: "#5E0F1C", kleur3: "#F3E9E4" },
  { naam: "Oranje-zwart", kleur1: "#222225", kleur2: "#3A2A20", kleur3: "#FF9A3D" },
  { naam: "Paars-roze", kleur1: "#5B2A86", kleur2: "#34184F", kleur3: "#FFB3D1" },
];

export type Rol = {
  id: string;
  naam: string;
  werkplek: "Beheermodule" | "Coach-app" | "Portaal";
  apparaat: string;
  stand: "Werkt nu" | "In ontwikkeling" | "Later";
  zin: string;
  doet: string[];
  toegang: string;
  knop?: { tekst: string; naar: string };
};
export const ROLLEN: Rol[] = [
  {
    id: "clubbeheerder",
    naam: "Clubbeheerder",
    werkplek: "Beheermodule",
    apparaat: "Tablet of computer",
    stand: "Werkt nu",
    zin: "Je richt de club in en houdt hem op orde.",
    doet: ["Seizoenen, teams, spelers en staf beheren", "Coaches en trainers uitnodigen", "Clubkleuren, velden en bewaartermijnen instellen"],
    toegang: "Je krijgt een uitnodiging per e-mail van langshetveld.nl, of van een andere clubbeheerder. Inloggen gaat altijd in twee stappen.",
    knop: { tekst: "Naar de beheermodule", naar: "/beheer" },
  },
  {
    id: "coordinator",
    naam: "Technisch coördinator",
    werkplek: "Beheermodule",
    apparaat: "Tablet of computer",
    stand: "Werkt nu",
    zin: "Je overziet de hele club, of alleen jouw lichtingen.",
    doet: ["Bezetting en doorstroom per lichting bekijken", "Spelers toevoegen en tussen teams verplaatsen", "Beschikbaarheid bijhouden"],
    toegang: "De clubbeheerder nodigt je uit en kiest of je de hele club ziet of een of meer lichtingen.",
    knop: { tekst: "Naar de beheermodule", naar: "/beheer" },
  },
  {
    id: "coach",
    naam: "Coach of trainer",
    werkplek: "Coach-app",
    apparaat: "Tablet en telefoon",
    stand: "In ontwikkeling",
    zin: "Je bereidt voor op de tablet en registreert langs de lijn op je telefoon.",
    doet: ["Selectie en opstelling maken", "Trainingen plannen en aanwezigheid bijhouden", "Doelpunten, wissels en kaarten vastleggen"],
    toegang: "De clubbeheerder koppelt je aan je team en nodigt je uit. Je account activeren kan nu al; zodra de app klaar is, staat je team erin.",
    knop: { tekst: "Naar mijn account", naar: "/start" },
  },
  {
    id: "teammanager",
    naam: "Teammanager",
    werkplek: "Coach-app",
    apparaat: "Tablet en telefoon",
    stand: "In ontwikkeling",
    zin: "Je regelt het team eromheen en springt bij langs de lijn.",
    doet: ["Aanwezigheid en beschikbaarheid bijhouden", "Score en wissels registreren", "Geen toegang tot evaluaties en notities over spelers"],
    toegang: "De clubbeheerder koppelt je aan je team en nodigt je uit.",
    knop: { tekst: "Naar mijn account", naar: "/start" },
  },
  {
    id: "speler",
    naam: "Speler of ouder",
    werkplek: "Portaal",
    apparaat: "Nog te bepalen",
    stand: "Later",
    zin: "Je ziet straks je eigen speeltijd en aanwezigheid, of die van je kind.",
    doet: ["Eigen speeltijd en aanwezigheid bekijken", "Beschikbaarheid doorgeven", "Nooit gegevens van andere spelers"],
    toegang: "Dit portaal komt na de coach-app. Tot die tijd heb je geen account nodig. Vragen over gegevens stel je aan je club.",
  },
];

export const STAPPEN = [
  { titel: "Meld je club", tekst: "Wij zetten je club klaar en sturen de eerste clubbeheerder een uitnodiging." },
  { titel: "Haal je spelers binnen", tekst: "Importeer de ledenlijst uit Excel of CSV. Fouten zie je vóór het opslaan." },
  { titel: "Maak teams en nodig staf uit", tekst: "Spelvorm en wedstrijdduur volgen uit de leeftijdscategorie, volgens de KNVB." },
  { titel: "Activeer het seizoen", tekst: "De uitnodigingen gaan de deur uit en iedereen ziet zijn eigen plek." },
];

/** Uit de versietabel in docs/requirements/01-algemeen.md, hoofdstuk 2. */
export const VERSIES: { naam: string; voor: string }[] = [
  { naam: "Aftrap", voor: "Beginnen met speeltijd, uitslagen en aanwezigheid" },
  { naam: "Selectie", voor: "Ook plannen en spelers volgen" },
  { naam: "Topklasse", voor: "Met technisch kader en eigen jeugdopleiding" },
];
export const FUNCTIES: { naam: string; in: [boolean, boolean, boolean]; komt?: boolean }[] = [
  { naam: "Seizoenen, teams, spelers, staf en import", in: [true, true, true] },
  { naam: "Privacy, logboek en inloggen in twee stappen", in: [true, true, true] },
  { naam: "Live registratie en speeltijd", in: [true, true, true], komt: true },
  { naam: "Selectie, opstelling en aanwezigheid", in: [true, true, true], komt: true },
  { naam: "Wedstrijdverslag en teamdashboard", in: [true, true, true], komt: true },
  { naam: "Eigen clubkleuren", in: [false, true, true] },
  { naam: "Export naar PDF en CSV", in: [false, true, true] },
  { naam: "Trainingen plannen met een oefeningenbibliotheek", in: [false, true, true], komt: true },
  { naam: "Wisselschema en samen registreren", in: [false, true, true], komt: true },
  { naam: "Spelersontwikkeling: beoordelingen en notities", in: [false, true, true], komt: true },
  { naam: "Technisch coördinator en analyse", in: [false, false, true] },
  { naam: "Ontwikkeling over meerdere seizoenen", in: [false, false, true], komt: true },
];

export const PRIVACY = [
  { groot: "2015", klein: "Geboortejaar, geen geboortedatum", tekst: "Ook geen BSN, geen adres en geen medische gegevens. Een blessure is alleen een periode." },
  { groot: "1 club", klein: "Strikt gescheiden", tekst: "Een coach ziet zijn eigen teams, een club alleen de eigen gegevens. De database dwingt dat af." },
  { groot: "Wie, wat, wanneer", klein: "Alles in het logboek", tekst: "De club ziet wie iets heeft gewijzigd en handelt verzoeken om inzage of verwijdering zelf af." },
  { groot: "2 stappen", klein: "Verplicht voor beheerders", tekst: "Inloggen met wachtwoord en een code. De club kan dat ook voor alle staf verplichten." },
];

export const ROUTE: { naam: string; stand: string; tekst: string; ver: 0 | 1 | 2 }[] = [
  { naam: "Beheermodule", stand: "Gebouwd, pilot in voorbereiding", tekst: "Seizoenen, teams, spelers, staf, privacy en analyse.", ver: 0 },
  { naam: "Coach-app op tablet", stand: "Volgende stap, in ontwikkeling", tekst: "Selectie, opstelling, trainingen, aanwezigheid en teamdashboard.", ver: 1 },
  { naam: "Coach-app op telefoon", stand: "Daarna", tekst: "Live registreren langs de lijn, ook zonder bereik.", ver: 2 },
  { naam: "Spelers en ouders", stand: "Later", tekst: "Een eigen portaal, en een wachtlijst per leeftijdsklasse.", ver: 2 },
];

export const VRAGEN = [
  { v: "Vervangt dit Sportlink?", a: "Nee. De ledenadministratie en contributie blijven waar ze zijn. Je haalt je spelers binnen met een export naar Excel of CSV. Een automatische koppeling is er nog niet." },
  { v: "Wat kost het?", a: "Je betaalt straks per club per seizoen, afhankelijk van de versie en het aantal actieve teams. Spelers en stafleden zijn onbeperkt. De bedragen maken we nog bekend. Een nieuwe club begint met een proefperiode waarin alles aanstaat." },
  { v: "Kan ik als coach zonder mijn club beginnen?", a: "Nog niet. De club is eigenaar van de gegevens en nodigt de staf uit. Laat je bestuur of technisch coördinator contact opnemen." },
  { v: "Moeten we iets installeren?", a: "Nee, alles werkt in de browser. De beheermodule gebruik je op een tablet of computer. De coach-app kun je straks op je beginscherm zetten." },
  { v: "Kunnen jeugdspelers met elkaar worden vergeleken?", a: "Niet in de coach-app: daar komen bij jeugdteams geen ranglijsten of totaalscores. Alleen de technisch coördinator en de clubbeheerder kunnen straks in Analyse spelers rangschikken." },
];
