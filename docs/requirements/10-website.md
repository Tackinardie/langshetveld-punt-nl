# Website langshetveld.nl

De openbare website, gebouwd op 22 december 2026 in `apps/web/src/site`. Nieuwe clubs lezen wat het platform doet; bestaande clubs vinden hun ingang en de stand van zaken. De website voegt geen functies toe aan het platform.

## Opzet

| Onderdeel | Wat |
| --- | --- |
| Opening | Een getekend veld van v.v. De Waterkant. Tijdens het scrollen stijgt het beeld van de zijlijn naar het overzicht van boven: van registreren naar inzicht |
| Neem de telefoon even over | Proefwedstrijd: de bezoeker legt doelpunten en wissels vast en ziet de speeltijd meelopen. Voorbeeld van de coach-app, met de vermelding dat die in ontwikkeling is |
| De club op orde | Verkleinde beheermodule (overzicht, teams, bezetting) en een clubkleurkiezer die de hele pagina kleurt |
| In vier passes begonnen | Van aanmelden tot een actief seizoen |
| Eén ingang, jouw werkplek | Per rol een toegangspas, zie hieronder; ook hulp bij inloggen |
| Drie versies | De versietabel uit `01-algemeen.md`, met per functie of die met de coach-app komt. Zonder prijzen |
| Privacy, stand van zaken, vragen | Voor nieuwe en bestaande clubs |

## Toegang per rol

Er is één inlog. De gebruiker kiest geen rol om binnen te komen: het account bepaalt de werkplek (BEH-ID-08, S05). De website legt per rol uit hoe je toegang krijgt en wijst direct naar de goede plek.

| Rol | Krijgt toegang via | Ingang | Komt uit bij |
| --- | --- | --- | --- |
| Clubbeheerder | uitnodiging van platformbeheer of een andere clubbeheerder; tweestapsverificatie verplicht | `/beheer` | beheermodule |
| Technisch coördinator | uitnodiging van de clubbeheerder, met bereik club of lichtingen | `/beheer` | beheermodule |
| Coach, trainer, assistent, teammanager | uitnodiging van de clubbeheerder, gekoppeld aan een team | `/start` | nu het wachtscherm (S33), later de coach-app |
| Speler of ouder | nog geen account (fase 4) | geen | uitleg op de website |
| Platformbeheerder | bestaand account met die rol | `/platform`, link in de voet | platformbeheer |
| Meerdere rollen | – | `/start` | contextkeuze (S05) |

Wie niet is ingelogd, komt bij elke ingang eerst op Inloggen (S01) en daarna op de gevraagde plek. Is de bezoeker al ingelogd, dan heet de knop bovenaan "Naar je werkplek".

## Keuzes bij de bouw

- **WS1 Adres.** `/` is de website. Wat `/` eerst deed (doorsturen naar inloggen of de werkplek) staat nu op `/start`.
- **WS2 Los geladen.** De website en de app zijn aparte delen van dezelfde front-end, zodat een bezoeker de beheermodule niet ophaalt. Er is geen extra hosting nodig.
- **WS3 Zelf getekend.** Het veld is een eigen tekening op een canvas, zonder 3D-bibliotheek, foto's of externe diensten. Geen cookies en geen statistieken, dus geen cookiemelding.
- **WS4 Eigen rekenregels.** De proefwedstrijd gebruikt `wedstrijdregels` uit `packages/shared`, dezelfde als het platform. Spelers staan op rugnummer, niet op speeltijd (LF-10).
- **WS5 Beperk beweging.** Met die instelling staat het veld stil en staan de drie teksten van de opening onder elkaar.
- **WS6 Eerlijk over de stand.** Bij alles wat nog niet werkt, staat dat het in ontwikkeling is of later komt. De website noemt geen punten uit `docs/juridisch/verschillen.md` als afgerond.

## Afwijkingen van ontwerp en design system

- S01: het logo op de inlogschermen is een link naar de website.
- Grotere koppen (tot 216 px) en bewegingen langer dan 400 ms: de website is een etalage, geen werkscherm.
- Rondingen groter dan 4 px alleen bij afgebeelde voorwerpen (telefoon, laptop, toegangspas).

## Open punten

1. **Contactadres.** "Club aanmelden" opent een e-mail aan `info@langshetveld.nl`. Bestaat dat adres niet, dan moet het worden aangemaakt of vervangen (`CONTACT` in `apps/web/src/site/inhoud.ts`).
2. **Domein in productie.** Productie staat nu ingesteld op `app.langshetveld.nl`. Voor een openbare website ligt `langshetveld.nl` voor de hand. Te besluiten vóór de eerste productie-uitrol.
3. **Juridische pagina's.** De voet linkt naar de privacyverklaring en gebruiksvoorwaarden; die teksten volgen in fase 2 (besluit J8).
4. **Vindbaarheid.** De pagina wordt in de browser opgebouwd. Voor goede vindbaarheid in zoekmachines kan de tekst later vooraf worden meegeleverd.
