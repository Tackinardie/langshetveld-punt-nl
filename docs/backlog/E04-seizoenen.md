# E04 Seizoenen

Seizoenen beheren en het volgende seizoen voorbereiden. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.3 (S09, S10) en flow 6.4. Gebouwd in stap 3 (API) en stap 5 deel 3.

Gemeenschappelijk: code `apps/web/src/beheer/seizoenen/`, API `apps/api/src/api/seizoen.ts`; tests `apps/api/src/api/seizoenen.test.ts`, `apps/web/src/beheer/deel3.test.ts`, `packages/shared/src/seizoen.test.ts`.

## US-04.01 Seizoenen (S09)

Als clubbeheerder wil ik zien welk seizoen actief is, welk wordt voorbereid en welke zijn afgesloten, en het volgende seizoen activeren.

- Ontwerp: `seizoenen/Seizoenen-Lijst.jpg`, `Seizoenen-Een-Waterkant.jpg`, `Seizoenen-Activeren.jpg`, `Seizoen-Afgesloten-Kiezer.jpg`
- Adres: `/beheer/seizoenen` · code `Seizoenen.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Tijdlijn en lijst, nieuwste bovenaan, met status en tellers per seizoen.
- ✓ Bekijken, Einddatum wijzigen, Activeren en Verwijderen, elk alleen bij de juiste status.
- ✓ Venster Activeren met de gevolgen en aantallen; vóór de startdatum een extra vinkje.
- ✓ Maximaal één seizoen Actief en één In voorbereiding; geen overlap in datums.
- ✓ Activeren verandert niets aan het oude seizoen; daarna tonen alle schermen het nieuwe seizoen.
- ✓ Seizoenkiezer in de bovenbalk met banner bij een ander seizoen dan het actieve; seizoen in het adres (V5).
- ✓ Bij één seizoen de hint "Bereid het volgende seizoen voor vanaf het voorjaar".

## US-04.02 Nieuw seizoen voorbereiden (S10)

Als clubbeheerder wil ik het volgende seizoen klaarzetten zonder alles opnieuw in te voeren.

- Ontwerp: `seizoenen/Seizoen-Nieuw-01.jpg` t/m `Seizoen-Nieuw-05.jpg`, `Seizoen-Nieuw-02-Portret.jpg`
- Adres: `/beheer/seizoenen/nieuw` · code `Wizard.tsx`, `regels.ts`
- Status: ◐

Acceptatiecriteria
- ✓ Wizard in vijf stappen als volledig scherm; het concept wordt automatisch bewaard en is later te hervatten.
- ✓ Stap 01: naam, datums en de keuze voor de spelvormen (overnemen of nieuwe KNVB-standaard) met de verschillen.
- ✓ Stap 02: per team Doorschuiven, Behouden of Niet meenemen, met de standaardkeuzes; een O19-team kan niet doorschuiven; naamconflicten worden opgelost met het volgnummer.
- ✓ Stap 03: vaste spelers gaan mee, invallers niet; blok "Nog in te delen"; vertrokken spelers nooit.
- ✓ Stap 04: staf per team met "Blijft" en "Iedereen blijft".
- ✓ Stap 05: samenvatting en vooruitblik op de signalen.
- ✓ De wizard verandert niets aan het actieve seizoen; teamnamen zijn uniek in het nieuwe seizoen.
- ◐ Stap 04 kiest alleen uit bestaande stafleden; nieuwe mensen uitnodigen gaat na het aanmaken via S29.
- ⏱ Een seizoen met 20 teams en 350 spelers is in minder dan 15 minuten voor te bereiden: 5 minuten in de acceptatietest van 23 december 2026, maar met een deel van de spelers in teams; de pilotclub moet het met een volle club bevestigen. De wachttijd van het systeem is [gemeten](prestatiemetingen.md): hoogstens 0,9 seconde per stap met 60 teams en 1.000 spelers.
