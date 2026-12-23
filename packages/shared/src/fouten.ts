/**
 * Foutstructuur van de API (API-05, besluit B3): { fout, melding, velden: [{ veld, code, melding }] }.
 * De meldingen staan hier, zodat de front-end dezelfde teksten kan tonen.
 */
import type { z } from "zod";

export type Veldfout = { veld: string; code: string; melding: string };
export type Foutantwoord = { fout: string; melding: string; velden?: Veldfout[] } & Record<string, unknown>;

export const FOUTMELDING = {
  ongeldig: "Controleer de gemarkeerde velden",
  niet_gevonden: "Deze pagina bestaat niet (meer).",
  niet_ingelogd: "Log opnieuw in",
  geen_recht: "Je hebt geen toegang tot deze pagina. Vraag je clubbeheerder om toegang.",
  geen_toegang_beheer: "De beheermodule is voor clubbeheerders en technisch coördinatoren.",
  functie_niet_in_versie: "Deze functie zit niet in de versie van jullie club.",
  seizoen_afgesloten: "Dit seizoen is afgesloten en kan niet meer worden gewijzigd.",
  gewijzigd_door_ander: "Iemand anders heeft dit intussen gewijzigd",
  in_gebruik: "Dit is nog in gebruik en kan daarom niet worden verwijderd of gearchiveerd.",
  bestaat_al: "Dit bestaat al.",
  verzoek_loopt_nog: "Dit verzoek wordt nog verwerkt.",
  origin: "Dit verzoek komt niet van langshetveld.nl.",
  te_veel: "Te veel verzoeken. Probeer het later opnieuw.",
  intern: "Er ging iets mis. Probeer het opnieuw.",
  account_al_actief: "Deze clubbeheerder heeft het account al geactiveerd. Het e-mailadres wijzigt hij zelf in Mijn profiel.",
  database_bezet: "Dit duurde te lang. Er is niets gewijzigd. Probeer het opnieuw.",
  buiten_bereik: "Dit valt buiten je bereik. Vraag de clubbeheerder om dit te doen.",
  geen_bereik: "Er is nog geen lichting aan je gekoppeld. Vraag de clubbeheerder om je bereik in te stellen.",
  team_gearchiveerd: "Dit team is gearchiveerd. Herstel het team eerst.",
  mogelijk_dubbel: "Deze speler staat er misschien al in",
  geanonimiseerd: "Deze speler is geanonimiseerd en kan niet meer worden gewijzigd.",
  speler_niet_actief: "Deze speler is niet actief.",
  bestand_te_groot: "Dit bestand is te groot. Er is niets opgeslagen.",
  ongeldig_bestandstype: "Dit type bestand wordt niet ondersteund. Er is niets opgeslagen.",
  fotos_uit: "Profielfoto's van spelers staan uit voor deze club (Club › Instellingen).",
  geen_toestemming: "Leg eerst de toestemming voor een foto vast (Speler bewerken).",
  bestand_onleesbaar: "Dit bestand kan niet worden gelezen. Er is niets ingelezen.",
  te_veel_regels: "Dit bestand heeft te veel regels. Er is niets ingelezen.",
  import_bezig: "Er loopt al een import voor deze club. Wacht tot die klaar is.",
  import_gestart: "Deze import is al gestart of afgerond.",
  laatste_clubbeheerder: "De club heeft altijd minstens één clubbeheerder. Maak eerst iemand anders clubbeheerder.",
  eigen_clubrol: "Je kunt je eigen clubrol niet zelf wijzigen of intrekken. Vraag een andere clubbeheerder.",
  uitnodiging_niet_open: "Deze uitnodiging staat niet (meer) open.",
  verzoek_afgehandeld: "Dit privacyverzoek is al afgehandeld.",
  verkeerde_soort: "Dit hoort niet bij dit soort privacyverzoek.",
  niet_vertrokken: "Deze speler staat niet (meer) op vertrokken.",
  export_te_groot: "Deze export is te groot. Kies een kortere periode of meer filters.",
  club_gearchiveerd: "Deze club is gearchiveerd. Heractiveer de club eerst.",
  club_niet_gearchiveerd: "Deze club is niet gearchiveerd.",
  geen_uitnodiging: "Alle clubbeheerders van deze club hebben hun account al geactiveerd.",
  standaard_gepubliceerd: "Deze KNVB-standaard is gepubliceerd en kan niet meer worden gewijzigd.",
  standaard_leeg: "Voeg eerst minstens één regel toe.",
  wedstrijd_heeft_gebeurtenissen: "Voor deze wedstrijd is al iets geregistreerd. Afgelasten kan wel.",
  training_uit_reeks: "Deze training hoort bij de vaste trainingen van het team. Afgelasten kan wel.",
  ander_toestel: "Deze wedstrijd wordt al op een ander toestel geregistreerd. Samen registreren zit niet in de versie van jullie club.",
  ongedaan_maken_niet_mogelijk: "Deze import kan niet (meer) ongedaan worden gemaakt; dat kan tot 24 uur na afronden.",
  ai_koppeling_niet_beschikbaar: "De MCP-koppeling is nu niet beschikbaar. langshetveld.nl heeft haar uitgezet.",
  ai_koppeling_staat_uit: "De MCP-koppeling staat uit.",
  ai_voorstel_verouderd: "De gegevens zijn intussen gewijzigd. Laat een nieuw voorstel maken.",
  ai_voorstel_niet_open: "Dit voorstel is al afgehandeld of vervallen.",
  ai_voorstel_te_veel: "Er staan te veel voorstellen open. Laat een clubbeheerder die eerst beoordelen.",
  ai_sleutel_vervalt: "Met deze geldigheid is de sleutel direct verlopen. Bevestig dat eerst.",
  code_onjuist: "Deze code klopt niet. Wacht op een nieuwe code en probeer het opnieuw.",
  // Inloggen en account (stap 2); de schermen S01–S04, S21 en S34 tonen waar nodig hun eigen tekst.
  onjuist: "Dit klopt niet",
  geblokkeerd: "Te veel mislukte pogingen. Wacht even en probeer het opnieuw.",
  tweestap_instellen_vereist: "Stel eerst tweestapsverificatie in",
  terug_naar_inloggen: "Log opnieuw in",
  onbekend: "Deze link is niet (meer) geldig",
  gebruikt: "Deze link is al gebruikt",
  verlopen: "Deze link is verlopen",
  niet_verlopen: "Deze uitnodiging is nog geldig",
  geen_akkoord: "Ga akkoord met de gebruiksvoorwaarden en de privacyverklaring",
  wachtwoord_ongeldig: "Kies een ander wachtwoord",
  huidig_onjuist: "Je huidige wachtwoord klopt niet",
  niet_gestart: "Start het instellen van tweestapsverificatie opnieuw",
  verplicht: "Tweestapsverificatie is verplicht en kan niet uit",
  niet_actief: "Tweestapsverificatie staat niet aan",
} as const;
export type Foutcode = keyof typeof FOUTMELDING;

export const VELDFOUTMELDING = {
  verplicht: "Vul dit veld in",
  te_lang: "Dit is te lang",
  te_kort: "Dit is te kort",
  te_klein: "Dit getal is te klein",
  te_groot: "Dit getal is te groot",
  ongeldig: "Deze waarde klopt niet",
  ongeldige_keuze: "Kies een van de mogelijkheden",
  bestaat_al: "Deze naam bestaat al",
  onbekend_veld: "Dit veld bestaat niet",
  onbekend: "Dit bestaat niet (meer)",
  overlap: "Deze periode overlapt met een ander seizoen",
  buiten_bereik: "Dit valt buiten je bereik",
  ongeldig_bestand: "Dit bestand kan niet worden gelezen",
  buiten_afbeelding: "Het uitsnedevak valt buiten de afbeelding",
} as const;
export type Veldfoutcode = keyof typeof VELDFOUTMELDING;

export function veldfout(veld: string, code: Veldfoutcode, melding?: string): Veldfout {
  return { veld, code, melding: melding ?? VELDFOUTMELDING[code] };
}

/** Zet de fouten van een zod-schema om naar veldfouten met Nederlandse meldingen. */
export function veldfoutenUitZod(issues: readonly z.core.$ZodIssue[]): Veldfout[] {
  return issues.map((i) => {
    const veld = i.path.map(String).join(".") || "(verzoek)";
    // Een melding die het schema zelf meegeeft (bijv. "Gebruik de vorm 2026-2027") gaat voor.
    const eigen = i.message && !i.message.startsWith("Invalid") && !i.message.startsWith("Too ") && !i.message.startsWith("Unrecognized") ? i.message : undefined;
    switch (i.code) {
      case "invalid_type":
        return veldfout(veld, i.input === undefined ? "verplicht" : "ongeldig", eigen);
      case "too_big":
        return veldfout(veld, i.origin === "string" || i.origin === "array" ? "te_lang" : "te_groot", eigen);
      case "too_small":
        if (i.origin === "string" && i.minimum === 1) return veldfout(veld, "verplicht", eigen);
        return veldfout(veld, i.origin === "string" || i.origin === "array" ? "te_kort" : "te_klein", eigen);
      case "invalid_value":
        return veldfout(veld, "ongeldige_keuze", eigen);
      case "unrecognized_keys":
        return veldfout(i.keys.join(", ") || veld, "onbekend_veld");
      default:
        return veldfout(veld, "ongeldig", eigen);
    }
  });
}
