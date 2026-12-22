# E01 Toegang en account

Inloggen, activeren, wachtwoord, tweestapsverificatie, contextkeuze, profiel en de schermen voor geen toegang. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.1 en `05-authenticatie.md` (A1–A8). Gebouwd in stap 2 (API) en stap 5 deel 1 (schermen).

Gemeenschappelijk: code in `apps/web/src/schermen/toegang/` en `apps/api/src/auth/`; tests `apps/api/src/auth/*.test.ts`, `packages/shared/src/wachtwoord.test.ts`, `apps/web/src/sessie/sessie.test.ts`, `apps/web/src/schermen/teksten.test.ts`.

## US-01.01 Inloggen (S01)

Als gebruiker wil ik snel en veilig inloggen, zodat ik bij de club en rol kom waar ik werk.

- Ontwerp: `toegang/Toegang-Inloggen.jpg`, `toegang/Toegang-Inloggen-Fout.jpg`
- Adres: `/inloggen` · code `Inloggen.tsx`, `auth/inloggen.ts`, `auth/blokkade.ts`
- Tests: `auth/auth.test.ts`, `auth/blokkade.test.ts`
- Status: ✓

Acceptatiecriteria
- ✓ Met tweestapsverificatie volgt het codescherm (S34).
- ✓ Bij één club en één rol direct naar het startscherm van die rol, anders naar S05.
- ✓ Na 5 mislukte pogingen binnen 15 minuten is het e-mailadres tijdelijk geblokkeerd, oplopend 1, 5, 15 en 60 minuten; een geslaagde inlog zet de teller terug.
- ✓ Vanaf de derde mislukte poging noemt de melding het aantal resterende pogingen.
- ✓ De melding zegt nooit of het e-mailadres bestaat.
- ✓ Een mislukte poging op het account van een clubbeheerder komt in het logboek van de club(s).
- ✓ Foute tweestapscodes en herstelcodes tellen mee; er geldt ook een limiet per IP-adres (A4).

## US-01.02 Account activeren (S02)

Als uitgenodigd staflid of clubbeheerder wil ik vanuit de uitnodiging mijn account aanmaken.

- Ontwerp: `toegang/Toegang-Activeren.jpg`, `Toegang-LinkVerlopen.jpg`, `Toegang-LinkGebruikt.jpg`, `Toegang-LinkAangevraagd.jpg`
- Adres: `/uitnodiging/:sleutel` · code `Activeren.tsx`, `auth/uitnodiging.ts`
- Status: ◐ (afwijkingen deel 1)

Acceptatiecriteria
- ✓ Welkomsttekst met clubnaam en rollen; e-mailadres vast; naam voorgevuld en te wijzigen.
- ✓ Wachtwoord minimaal 10 tekens, geen veelgebruikt wachtwoord, niet het eigen e-mailadres (A8), met sterkte-indicator.
- ✓ Clubbeheerders gaan na activeren verplicht naar S04.
- ✓ Link verlopen: "Vraag een nieuwe uitnodiging aan" zet het signaal "Uitnodiging verlopen" op Overzicht; een tweede aanvraag binnen 24 uur geeft geen nieuw signaal.
- ✓ Link al gebruikt: naar S01 met de melding "Deze uitnodiging is al gebruikt".
- ◐ Verlopen link zonder datum en naam van de clubbeheerder: de API geeft alleen de toestand van de link.
- ◐ Profielfoto: niet bij activeren maar daarna via Mijn profiel (S21); de pagina zegt dat.
- ○ Akkoord met gebruiksvoorwaarden en privacyverklaring: de pagina's bestaan, de teksten zijn concept ([docs/juridisch](../juridisch/README.md)) en worden in fase 2 afgerond en geplaatst (besluit J8). De versie van het akkoord bewaren en voor de privacyverklaring geen akkoord meer vragen volgt in [fase 2](fase-2.md) (V9).

## US-01.03 Wachtwoord vergeten (S03)

Als gebruiker wil ik een nieuw wachtwoord instellen als ik het mijne kwijt ben.

- Ontwerp: `toegang/Toegang-WachtwoordVergeten.jpg`, `Toegang-NieuwWachtwoord.jpg`, `Toegang-HerstelVerlopen.jpg`
- Adres: `/wachtwoord-vergeten`, `/wachtwoord/:sleutel` · code `Wachtwoord.tsx`, `auth/wachtwoord.ts`
- Status: ✓

Acceptatiecriteria
- ✓ Altijd de melding "Als dit adres bij ons bekend is, ontvang je een e-mail".
- ✓ De link is 1 uur geldig; verlopen of gebruikt geeft "Nieuwe link sturen".
- ✓ Na opslaan direct ingelogd en alle andere sessies uitgelogd; met tweestapsverificatie volgt S34.

## US-01.04 Tweestapsverificatie instellen (S04)

Als clubbeheerder of platformbeheerder (verplicht) of staflid (optioneel of via de clubinstelling) wil ik mijn account extra beveiligen.

- Ontwerp: `toegang/Toegang-2FA-Instellen.jpg`, `Toegang-2FA-Herstelcodes.jpg`
- Adres: `/tweestap-instellen` · code `TweestapInstellen.tsx`, `auth/tweestap.ts`
- Tests: `auth/tweestap.test.ts`
- Status: ✓

Acceptatiecriteria
- ✓ QR-code (in de browser gemaakt) en handmatige sleutel; zonder geldige code geen afronding.
- ✓ 10 herstelcodes, één keer getoond, met kopiëren en downloaden.
- ✓ Verplicht voor het account zodra één club het vereist (A5).
- ✓ De code heet in de authenticator-app per omgeving anders: "langshetveld.nl" (productie), "langshetveld.nl (test)".

## US-01.05 Tweestapscode bij inloggen (S34)

Als gebruiker met tweestapsverificatie wil ik inloggen afronden met een code.

- Ontwerp: `toegang/Toegang-Code.jpg`
- Code: `Inloggen.tsx`, `auth/tweestap.ts`, `auth/apparaat.ts` · tests `auth/apparaat.test.ts`
- Status: ✓

Acceptatiecriteria
- ✓ Zes vakjes die doorspringen; plakken werkt; versturen na het zesde cijfer.
- ✓ "Dit apparaat 30 dagen onthouden" (standaard aan); vervalt na 30 dagen, nieuw wachtwoord, overal uitloggen of opnieuw instellen.
- ✓ Een herstelcode werkt één keer; daarna de melding met het aantal resterende codes.
- ✓ Foute codes tellen in dezelfde blokkade als S01.

## US-01.06 Contextkeuze (S05)

Als gebruiker met rollen bij meer clubs of teams wil ik kiezen in welke club en rol ik werk.

- Ontwerp: `toegang/Toegang-Contextkeuze.jpg`
- Adres: `/kiezen` · code `Contextkeuze.tsx`, `auth/clubcontext.ts`
- Status: ✓

Acceptatiecriteria
- ✓ Kaart per club met rollen en werkplek (Beheer of Coach-app); platformbeheerder ziet een kaart Platformbeheer.
- ✓ Keuze onthouden; altijd bereikbaar via de contextwisselaar; wisselen zonder opnieuw in te loggen.
- ✓ De gekozen club geldt per tabblad (V4).
- ✓ Bij een technisch coördinator staat het bereik erbij: "Hele club" of de namen van de lichtingen.

## US-01.07 Mijn profiel (S21)

Als gebruiker wil ik mijn eigen gegevens en beveiliging beheren.

- Ontwerp: `profiel/Profiel-Clubbeheerder-Portret.jpg`, `Profiel-TC.jpg`, `Profiel-Wachtwoord.jpg`, `Profiel-Foto.jpg`
- Adres: `/profiel`, `/bevestigen/:sleutel` · code `schermen/profiel/`, `auth/account.ts`, `auth/sessies.ts`
- Status: ✓

Acceptatiecriteria
- ✓ Naam, telefoon en diploma's wijzigen; rollen per club en team alleen-lezen, met werkplek.
- ✓ E-mailadres wijzigen met bevestiging via het nieuwe adres (E04); tot dan de melding met "Opnieuw versturen" en "Wijziging annuleren".
- ✓ Nieuw wachtwoord: de huidige sessie blijft, alle andere worden uitgelogd.
- ✓ Tweestapsverificatie aan en uit (voor clubbeheerders vast aan), resterende herstelcodes en nieuwe codes maken.
- ✓ Actieve sessies met één sessie of overal uitloggen.
- ✓ Profielfoto uploaden, bijsnijden en verwijderen (`PUT` en `DELETE /v1/auth/profielfoto`), ook voor staf zonder clubrol.
- ✓ Buiten de beheermodule (staf zonder beheerrol, telefoon) in de kleuren van de club; in platformbeheer het standaardpalet.

## US-01.08 Wachtscherm staf (S33)

Als staflid zonder clubrol wil ik zien dat mijn account klaar is, zolang de coach-app er nog niet is.

- Ontwerp: `toegang/Toegang-Wachtscherm-Staf.jpg`
- Adres: `/wachten` · code `Wachtscherm.tsx`
- Status: ◐

Acceptatiecriteria
- ✓ Lichte stijl in de clubkleuren (besluit 22 december 2026; het ontwerp was donker), zonder menubalk; titel "Je account is klaar"; rollen per club.
- ✓ Na activeren en bij elke keer inloggen; een link naar `/beheer/` toont S35.
- ◐ Het seizoen staat alleen bij de eerst gekozen club.

## US-01.09 Geen toegang en niet gevonden (S35)

Als gebruiker wil ik begrijpen waarom ik een pagina niet zie en waar ik wel heen kan.

- Ontwerp: `toegang/Toegang-GeenToegangBeheer.jpg`, `Toegang-NietGevonden.jpg`, `Toegang-Telefoon.jpg`
- Code: `GeenToegang.tsx`
- Status: ◐

Acceptatiecriteria
- ✓ Varianten geen toegang, geen toegang tot de beheermodule, niet gevonden en telefoon.
- ✓ Ingelogd met beheerband en menubalk; anders in de opmaak van S01.
- ✓ Iets van een andere club of buiten het bereik ziet eruit als niet gevonden.
- ◐ Telefoon: zonder "Link naar mijn e-mail sturen" (geen API).
