# Coach-app op de tablet (fase 2, spoor A)

Ontwerp voor de schermen van de coach-app op tablet, op basis van [01-algemeen.md](01-algemeen.md) (hoofdstuk 6 en 8.1), de herkenbaarheid uit fase 1 (2.7) en de API van [07-wedstrijden-en-trainingen.md](07-wedstrijden-en-trainingen.md). De telefoon (live registreren, offline) volgt in fase 3.

Status: 24 december 2026. Alle zestien schermen zijn ontworpen en goedgekeurd (CA1, CA4); stap A1 is klaar met de [backlog](../backlog/fase-2-coach-app.md). Stap A2 (fundament, C01–C03), stap A3 (programma en selectie, C04–C06), stap A4 (opstelling, C07), stap A5 (trainingen en aanwezigheid, C08–C10), stap A6 (wedstrijd achteraf invullen, C11 en C12), stap A7 (speeltijd en spelers, C13–C15) en stap A8 (teamdashboard, C16) zijn gebouwd. Daarmee zijn alle schermen klaar. Volgende: de proef voor Gate 2 (CA3).

## Uitgangspunten

- **Altijd donker** (BEH-ID-01), met kleur 3 van de club als actiekleur. Geen beheerband en geen verticale menubalk.
- **Eén team tegelijk.** De teamnaam linksboven toont en wisselt het team. Alles op het scherm gaat over dat team.
- **Maximaal twee tikken** van het startscherm naar het werk van dat moment. De grootste tegel is steeds de eerstvolgende actie (LF-02).
- **Slepen kan altijd ook met tikken:** eerst op de speler, dan op de plek. Dat werkt ook met een toetsenbord (NFR-GEB-04).
- **Geen ranglijst van jeugdspelers** (LF-10). Spelers staan op rugnummer of positie, nooit standaard op doelpunten of speeltijd.
- **Rechten volgens W2.** Wie iets niet mag wijzigen, ziet hetzelfde scherm zonder knoppen om te wijzigen.
- **Formaten:** 1180 × 820 (landschap) en 820 × 1180 (portret), met dezelfde grens van 1100 px als de beheermodule.

## Navigatie

Bovenbalk met clublogo, teamnaam (teamkeuze) en profielmenu ("Naar beheer" alleen met een beheerrol, BEH-ID-05). Onderin een tabbalk met vijf onderdelen: Start, Wedstrijden, Trainingen, Team en Statistieken.

## Schermen

Alleen de Must-eisen die nodig zijn voor Gate 2. Should en Could volgen op basis van de proef (hoofdstuk 10 van het algemene document).

| Scherm | Inhoud | Eisen | Bouwstap | Ontwerp |
| --- | --- | --- | --- | --- |
| C01 Start | Tegels met de eerstvolgende actie, selectie, trainingen en statistieken | LF-02 | A2 | Goedgekeurd |
| C02 Teamkeuze en profielmenu | Wisselen van team, naar beheer, uitloggen | BEH-ID-05, 06 | A2 | Goedgekeurd |
| C03 Op het beginscherm zetten | Uitleg per apparaat | TECH-05 | A2 | Goedgekeurd |
| C04 Programma | Komende en gespeelde wedstrijden | TAB-WVB-01 | A3 | Goedgekeurd |
| C05 Wedstrijd toevoegen of wijzigen | Ook afgelasten en verwijderen | TAB-WVB-01 | A3 | Goedgekeurd |
| C06 Wedstrijd · Selectie | Spelerskaarten met beschikbaarheid, basis of wissel volgt in C07 | TAB-WVB-02, LF-03 | A3 | Goedgekeurd |
| C07 Wedstrijd · Opstelling | Veld, formatie, wisselspelers en speeltijd tot nu toe | TAB-WVB-03, 05, LF-04 | A4 | Goedgekeurd |
| C08 Trainingskalender | Vaste en losse trainingen, afgelasten | TAB-TRN-01 | A5 | Goedgekeurd |
| C09 Training toevoegen of wijzigen | Losse training of één training uit de reeks | TAB-TRN-01 | A5 | Goedgekeurd |
| C10 Training · Aanwezigheid | Aanwezig, afgemeld, afwezig of geblesseerd per speler | TAB-TRN-02 | A5 | Goedgekeurd |
| C11 Wedstrijd · Verloop invullen | Doelpunten, wissels en kaarten na afloop invoeren en corrigeren | TAB-ANA-03 | A6 | Goedgekeurd |
| C12 Wedstrijd · Verslag | Uitslag, tijdlijn, opstelling en speeltijd | TAB-ANA-02 | A6 | Goedgekeurd |
| C13 Team | Alle spelers als kaart | LF-03 | A7 | Goedgekeurd |
| C14 Spelersprofiel | Speeltijd, opkomst, doelpunten, assists, kaarten en posities | TAB-ONT-01 | A7 | Goedgekeurd |
| C15 Speeltijd van het team | Speeltijd en basisplaatsen per speler over het seizoen | TAB-WVB-05 | A7 | Goedgekeurd |
| C16 Teamdashboard | Resultaten, doelsaldo, doelpunten per periode en opkomst | TAB-ANA-01 | A8 | Goedgekeurd |

Van elke verplichte toestand is één voorbeeld ontworpen, dat voor alle schermen geldt: leeg, laden, fout, alleen inzien, Niet in deze versie, niet opgeslagen, gewijzigd door een ander en een bevestiging. Geen toegang gebruikt S35.

## Formaties

De formatie telt de keeper mee en is samen altijd gelijk aan de spelvorm. Vak 1 is de keeper; daarna tellen de vakken van achter naar voren en van links naar rechts.

| Spelvorm | Keuzes (de eerste is de standaard) |
| --- | --- |
| 4-tegen-4 | 1-2-1, 1-1-2 |
| 6-tegen-6 | 1-2-1-2, 1-2-2-1, 1-3-2, 1-2-3 |
| 8-tegen-8 | 1-3-2-2, 1-3-1-3, 1-2-3-2, 1-3-3-1 |
| 9-tegen-9 | 1-3-2-3, 1-3-3-2, 1-4-3-1, 1-3-4-1 |
| 11-tegen-11 | 1-4-3-3, 1-4-4-2, 1-3-4-3, 1-4-2-3-1 |

De keuzes voor 4, 6 en 9 zijn bij stap A4 door Claude voorgesteld en staan in `packages/shared/src/formaties.ts`; ze zijn eenvoudig aan te passen. Bij 4-tegen-4 speelt niemand op doel: vak 1 heet daar "achterste speler". Correctie: TAB-WVB-03 en `07-wedstrijden-en-trainingen.md` noemden 1-3-2-3 als voorbeeld bij 8-tegen-8. Dat zijn negen spelers; het voorbeeld is nu 1-3-1-3.

## Keuzes bij het ontwerp

- Selectie en opstelling zijn twee tabbladen van dezelfde wedstrijd en worden met één knop Opslaan bewaard, omdat de API ze in één keer opslaat met een versie.
- Een geblesseerde of afwezige speler staat in een aparte groep onderaan. De coach kan hem toch kiezen, want beschikbaarheid is een voorstel (D4).
- Bij de opstelling staat de speeltijd per speler op volgorde van rugnummer, zodat het geen ranglijst wordt.

- **Verloop invullen (C11) heeft geen knop Opslaan.** Elke gebeurtenis wordt direct bewaard, omdat de API een logboek van gebeurtenissen gebruikt (TECH-03). Wijzigen is intrekken en opnieuw vastleggen. De app legt begin en einde van de helften zelf vast. De coach vult de minuut binnen de helft in; de tijdlijn toont de doorlopende minuut.
- **Terugkerende trainingen (C08, C09).** De vaste trainingen beheert de club in de beheermodule (S12); de trainer ziet ze in de kalender en kan er één wijzigen of afgelasten. "Elke week" bij een nieuwe training maakt losse trainingen tot een einddatum, los van de vaste reeks (TAB-TRN-01).
- **Versies:** alleen trainingen toevoegen en wijzigen valt buiten Aftrap. De kalender, afgelasten, aanwezigheid, speeltijd, verslag en dashboard zitten in elke versie (functiecatalogus).
- **Aanwezigheid (C10)** begint leeg. "Iedereen aanwezig" vult alles in, daarna zet de trainer de uitzonderingen.
- **Speeltijd (C15)** toont een streep voor het gemiddelde, zodat verschillen zichtbaar zijn zonder ranglijst. De API levert de minste speeltijd bovenaan; de app sorteert op rugnummer (LF-10).
- **Uitslagen** staan als thuis – uit, met eronder gewonnen, gelijk of verloren.

## Keuzes bij de bouw

Stap A2 (23 december 2026):

- **Adres bepaalt de werkplek.** De coach-app staat onder `/coach`, beheer onder `/beheer`. Wie een van beide opent, werkt daar; het gekozen team geldt per tabblad.
- **Apart laden.** De code van een werkplek wordt pas geladen bij het openen (CA2). Een coach laadt daardoor ruim 40% minder code dan voorheen.
- **Wedstrijd voorop.** Na afloop vraagt het startscherm een week lang om het verloop, tot een dag voor de volgende wedstrijd.
- **Clubkleuren op donker.** Valt kleur 3 weg tegen de donkere ondergrond of tegen kleur 2 (minder dan 3:1), dan kiest de app een leesbare tint.
- **Nieuwe versie.** De app kijkt bij terugkeren of er een nieuwe versie is en laadt die bij het volgende scherm. Er is nog geen service worker; die komt met offline werken in fase 3.
- **Wachtscherm S33** is er alleen nog voor wie geen team en geen beheerrol heeft; de tekst is daarop aangepast.
- **Nieuwe route** `GET /teams/{teamId}/spelers`, voor elke teamrol: spelers met rugnummer en alleen de soort onbeschikbaarheid (W3). In `TEAMRECHTEN` heet het recht `team.spelers`.

Stap A3 (23 december 2026):

- **Volgende stap in het programma.** "Selectie kiezen" en "Opstelling maken" staan er vanaf twee weken voor de wedstrijd, alleen voor wie dat mag; daarvoor staat er "Gepland". Een voorbije wedstrijd zonder verloop staat bij Gespeeld met "Verloop invullen".
- **Wijzigen vanaf de wedstrijd.** Naast Opslaan staat een potlood om de wedstrijd te wijzigen. Dat stond niet in het ontwerp; zonder die knop was wijzigen alleen bij afgelaste wedstrijden bereikbaar.
- **Selectie en opstelling zijn één concept.** Wisselen tussen de tabbladen bewaart wijzigingen; bij weggaan vraagt de app of ze opgeslagen moeten worden. Gaat een opgestelde speler uit de selectie en er weer in, dan krijgt die de eigen plek terug als die vrij is.
- **Andere spelvorm.** De opstelling past dan niet meer en wordt leeggemaakt; de selectie blijft. Zodra het verloop is ingevuld, liggen spelvorm en duur in de app vast.
- **Tijden** gelden altijd in Nederland, ook op een toestel in een andere tijdzone.
- **Meldingen** staan in de coach-app midden in de bovenbalk, omdat ze rechtsboven de knop Opslaan bedekken (A3: linksonder, maar daar staan bij de opstelling de wissels).
- **Stijl afgebakend.** De stijl van de coach-app geldt alleen nog binnen de coach-app. In A2 kon ze na het wisselen de weergave van beheer veranderen.
- **API:** `GET /teams/{teamId}/wedstrijdopties` (recht `wedstrijd.beheren`), per wedstrijd het aantal gekozen en opgestelde spelers, wie de selectie als laatste opsloeg, en bij spelers de voorkeursposities en de profielfoto (alleen als de club foto's toestaat en er toestemming is).
- Het opkomstpercentage telde ook trainingen mee waarvoor nog niets was ingevuld; dat is in stap A5 opgelost.

Stap A4 (23 december 2026):

- **Slepen hoeft niet precies.** Loslaten op het veld kiest de dichtstbijzijnde plek; een bezette plek ruilt beide spelers. Naar de wissels slepen haalt een speler van het veld.
- **Tikken doet hetzelfde**, in beide volgordes (speler en dan plek, of plek en dan speler), en werkt ook met het toetsenbord. Is een speler op het veld gekozen, dan staat bij de wissels een knop om die eraf te halen; die knop stond niet in het ontwerp.
- **Lege plekken** staan gestippeld op het veld met hun naam. Een onvolledige opstelling is op te slaan en herkenbaar aan "6 van 8".
- **Andere formatie.** De spelers verdelen zich zo over de nieuwe plekken dat ze samen zo min mogelijk verschuiven; de keeper blijft keeper.
- **Beschikbaarheid** blijft zichtbaar: een geblesseerde, geschorste of afwezige speler is ook op het veld en bij de wissels gemarkeerd.
- **Dezelfde voornaam** krijgt op het veld de eerste letter van de achternaam erbij.
- **API:** een formatie waarvan het aantal spelers niet bij de spelvorm past, wordt geweigerd. Er zijn geen nieuwe routes en geen migraties.

Stap A5 (23 december 2026):

- **Kalender.** Een dag aantikken toont de details ernaast. Bij het openen staat vandaag gekozen, of anders de eerstvolgende training die doorgaat. Vandaag is onderstreept; dat stond niet in het ontwerp.
- **Afgelasten** vraagt bevestiging, net als bij een wedstrijd, en is terug te draaien met "Toch laten doorgaan".
- **Nieuwe training.** Tijden en veld zijn vooraf ingevuld met die van de eerste vaste training van het team.
- **Elke week** maakt in één keer alle losse trainingen tot en met de einddatum. Daarna wijzig je ze één voor één.
- **Verplaatste vaste training.** Zet een trainer een vaste training op een andere dag, dan komt er op de oude dag geen nieuwe training bij als de club later de vaste trainingen wijzigt.
- **Iedereen aanwezig** vult alleen spelers in die nog leeg zijn. Een afmelding die al was ingevuld, blijft staan; de knop heet dan "Rest aanwezig". Nog eens tikken op een keuze haalt haar weg.
- **Reden bij afgemeld** staat als veld onder de speler en mag leeg blijven. Bij geblesseerd is er geen veld (W3).
- **Tegelijk invullen.** Alleen gewijzigde spelers worden opgeslagen, zodat twee trainers elkaars spelers niet overschrijven. Vullen zij dezelfde speler in, dan geldt de laatste.
- **Nog in te vullen** is een gehouden training zolang niemand op aanwezig staat; alleen vooraf ingevulde afmeldingen tellen niet als ingevuld.
- **Opkomst** wordt per speler berekend over de gehouden trainingen waarbij voor die speler iets is ingevuld. Geblesseerd telt als niet aanwezig.

Stap A6 (24 december 2026):

- **Klaar rondt af.** Bij de eerste gebeurtenis legt de app het begin van alle helften vast, en pas bij Klaar het einde. Zo blijft een half ingevulde wedstrijd op Start staan en telt de uitslag pas mee als de coach klaar is. Staat er nog niets, dan vraagt de app of het 0 – 0 is gebleven.
- **Zonder opstelling** vraagt de app eerst om de opstelling (C07). "Verder zonder opstelling" kan ook, voor wie alleen de uitslag wil vastleggen of de opstelling niet mag maken. Wissels en speeltijd zijn er dan niet.
- **Wissel in de rust** is een eigen keuze tussen de helften, zonder minuut. Bij vier kwarten staat er tussen elk kwart een.
- **Wissel die niet meer klopt.** Verwijdert de coach een wissel, dan kan een latere onmogelijk worden. De app wijst die aan, en Klaar kan pas als alle wissels kloppen; anders kloppen de minuten niet.
- **Minuut.** Minuut 15 is 15:00 op de wedstrijdklok, zodat een speler die dan wisselt 15 minuten heeft gespeeld. Extra tijd uit live registratie toont als 30+2'.
- **Eigen doelpunt** kan bij een doelpunt van de tegenstander, en mag leeg blijven. Dat stond niet in het ontwerp.
- **Wijzigen** gebeurt in hetzelfde formulier als toevoegen, met Annuleren en Verwijderen erbij. Een bevestiging staat onder de knop, zodat de stand vrij blijft.
- **Twee keer in dezelfde minuut.** De app voegt wat de coach achteraf toevoegt nooit samen met iets van een ander toestel (W5); de coach ziet het verloop immers voor zich.
- **Verslag** opent vanuit het programma en vanaf Start. Het is er ook voor wie niet mag wijzigen, dan zonder knoppen.

Stap A7 (24 december 2026):

- **Meer teams.** Het spelersprofiel telt ook wedstrijden en trainingen uit andere teams van dit seizoen mee, maar alleen uit teams waarvan de gebruiker de cijfers mag zien (W2). Bij zo'n wedstrijd staat het team, en bovenaan staat "Cijfers van 2 teams samen". De kaart op Team en de tabel Speeltijd gaan alleen over het gekozen team.
- **Gemiddelde.** De streep is het gemiddelde van iedereen die nu in het team zit, ook van invallers en van wie nog niet speelde. Wie niet (meer) in het team zit maar wel meespeelde, staat onderaan en telt niet mee.
- **Zonder opstelling** is de speeltijd van een wedstrijd niet bekend. Zo'n wedstrijd telt niet mee in "Van de … minuten"; dat staat onder de tabel. In het profiel staat dan een streepje bij de minuten.
- **Gespeelde tijd.** Balken gaan over de tijd die echt is gespeeld, niet over de geplande duur. Dat scheelt zodra live registratie extra tijd vastlegt.
- **Posities** zijn de plekken waar de speler begon, met de namen uit de opstelling ("Middenvelder links"). Invallen staat er als aparte regel bij; schuiven tijdens de wedstrijd leggen we niet vast.
- **Trainingen.** Bij één afwezigheid staat de datum, bij meer het aantal. De reden van een afmelding toont het profiel niet.

Stap A8 (24 december 2026):

- **Tabbladen.** Statistieken opent op Teamdashboard; Speeltijd staat ernaast.
- **Doelpunten per periode.** Speelt het team in kwarten, dan staan er vier kwarten. Heeft het zowel in helften als in kwarten gespeeld, dan tellen twee kwarten als één helft. Een wedstrijd zonder helften telt alleen mee in de stand.
- **Opkomst.** De grafiek toont de laatste tien trainingen waarbij de aanwezigheid is ingevuld; het gemiddelde gaat over die trainingen. Een volle kolom betekent dat iedereen er was. "Van 15" is het aantal spelers waarvoor iets is ingevuld.
- **Laatste wedstrijden** zijn de twee laatste met een uitslag; een tik opent het verslag.
- **Te weinig gegevens.** Zonder wedstrijden en trainingen staat er een uitleg. Ontbreekt één van de twee, dan staat de uitleg in dat blok.
- **Schermlezers** krijgen de grafieken als tabel.
- **Recht.** Nieuw teamrecht `team.dashboard` (W2): alle teamrollen, en de technisch coördinator binnen zijn bereik. Het hoort bij dezelfde functie als het verslag, "Wedstrijdverslag en teamdashboard", en zit dus in elke versie.

De API heeft nu alles voor de schermen C01–C16.

## Besluiten

| Nr. | Besluit | Datum |
| --- | --- | --- |
| CA1 | De stijl van C01, C06 en C07 is de basis voor alle schermen van de coach-app | 23 december 2026 |
| CA2 | Beheer en coach-app zijn één app met twee werkplekken, die elk apart laden; afweging onderaan (T4) | 23 december 2026 |
| CA4 | Alle schermen C01–C16 en de toestanden zijn goedgekeurd, met de keuzes hierboven | 23 december 2026 |
| CA3 | Gate 2 is een proef met een fictief team op de testomgeving: drie coaches, elk op een eigen tablet, zonder uitleg vooraf. Een pilot met het eigen team hoort niet bij de gate. Opdrachten en criteria staan in het [draaiboek](../pilot/gate-2.md) | 24 december 2026 |

### CA2: één app of twee

Besluit: **één app met twee werkplekken**, waarbij de code van de coach-app en van beheer elk pas wordt geladen als je die werkplek opent.

| | Eén app, twee werkplekken | Twee apps |
| --- | --- | --- |
| Inloggen en wisselen | Eén keer inloggen; "Naar beheer" en "Naar coach-app" wisselen direct, met de overgang van BEH-ID-06 | Eén keer inloggen kan ook, maar wisselen laadt een andere app; die overgang moet apart worden gebouwd |
| Icoon op de tablet | Eén icoon; opent op de werkplek van de gebruiker | Twee iconen met een eigen naam |
| Bouw en uitrol | Eén bouw en één uitrol; inloggen, clubkleuren en componenten bestaan al | Tweede bouw en uitrol; gedeelde delen eerst naar een eigen pakket |
| Snelheid | Alleen goed als de werkplekken apart laden (nu zit alles in één bestand) | Vanzelf klein |
| Storing of fout in een uitrol | Raakt beide werkplekken | Raakt één app |
| Offline op de telefoon (fase 3) | Kan; de offline opslag geldt dan alleen voor de coach-app | Kan, met een duidelijker scheiding |

De mappen blijven gescheiden (`apps/web/src/beheer`, `apps/web/src/coach`), zodat splitsen bij fase 3 mogelijk blijft.
