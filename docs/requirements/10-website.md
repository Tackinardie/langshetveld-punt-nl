# Website langshetveld.nl

De openbare website, gebouwd op 22 december 2026 in `apps/web/src/site`. Nieuwe clubs lezen wat het platform doet; bestaande clubs vinden hun ingang en de stand van zaken. De website voegt geen functies toe aan het platform.

## Opzet

| Onderdeel | Wat |
| --- | --- |
| Opening | Een 3D-scène op een avondveld: de lampen gaan aan, het regent, een bal ligt in nat gras en de kop staat als metershoge letters op het veld. Bij het scrollen vertrekt de bal, loopt er een ring van 60 minuten vol (speeltijd) en eindigt het beeld recht boven het veld met de opstelling (overzicht). Letters, bal en ring kleuren mee met de gekozen clubkleur |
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
- **WS3 Eigen 3D-scène.** Op verzoek van Martijn (22 december 2026) is het getekende veld vervangen door een filmische opening, met de open bibliotheek three.js. Alles wordt op het apparaat zelf berekend: geen foto's, video, 3D-modellen of externe diensten. Geen cookies en geen statistieken, dus geen cookiemelding. De scène laadt los van de pagina en tekent met minder pixels als een apparaat het niet bijhoudt. Kan een apparaat geen 3D tonen, dan staat er een stilstaand beeld (`beeld/opening.webp`) met de gewone kop.
- **WS4 Eigen rekenregels.** De proefwedstrijd gebruikt `wedstrijdregels` uit `packages/shared`, dezelfde als het platform. Spelers staan op rugnummer, niet op speeltijd (LF-10).
- **WS5 Beperk beweging.** Met die instelling is de opening één stilstaand beeld en staan de drie teksten onder elkaar.
- **WS6 Eerlijk over de stand.** Bij alles wat nog niet werkt, staat dat het in ontwikkeling is of later komt. De website noemt geen punten uit `docs/juridisch/verschillen.md` als afgerond.

## Afwijkingen van ontwerp en design system

- S01: het logo op de inlogschermen is een link naar de website.
- De balk bovenaan de website is donker in plaats van in de accentkleur, zodat hij bij de avondscène past.
- Grotere koppen (tot 250 px) en bewegingen langer dan 400 ms: de website is een etalage, geen werkscherm.
- Rondingen groter dan 4 px alleen bij afgebeelde voorwerpen (telefoon, laptop, toegangspas).

## Open punten

1. **Contactadres.** Besluit van Martijn (22 december 2026): het adres is `info@langshetveld.nl`. Martijn maakt de mailbox aan bij mijn.host; die moet werken vóór de website openbaar wordt.
2. **Domein in productie.** Productie staat nu ingesteld op `app.langshetveld.nl`. Voor een openbare website ligt `langshetveld.nl` voor de hand. Te besluiten vóór de eerste productie-uitrol.
3. **Juridische pagina's.** De voet linkt naar de privacyverklaring en gebruiksvoorwaarden; die teksten volgen in fase 2 (besluit J8).
4. **Vindbaarheid.** De pagina wordt in de browser opgebouwd. Voor goede vindbaarheid in zoekmachines kan de tekst later vooraf worden meegeleverd.

## Bij het hervatten

De website is op 22 december 2026 voorlopig afgerond en wordt weer opgepakt zodra de applicatie verder is. Dan in elk geval:

- Teksten en standen bijwerken in `apps/web/src/site/inhoud.ts`: wat "in ontwikkeling" of "later" heet en inmiddels werkt, en de ingang voor coaches en trainers.
- De proefwedstrijd en de verkleinde beheermodule vergelijken met de echte schermen.
- De opening bekijken op een echte telefoon en een oudere laptop; tot nu toe alleen nagebootst.
- Inloggen vanaf de website testen met een echt account, ook met meerdere rollen.
- De open punten hierboven afhandelen vóór de website openbaar wordt.
