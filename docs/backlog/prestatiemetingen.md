# Prestatiemetingen fase 1

Gemeten op 23 december 2026 in een tijdelijke omgeving op een Mac, op `main` na pull request 72.

**Opzet**
- Fictieve club met 1.000 spelers, 60 teams, 45 stafleden en 100.000 logboekregels, verspreid over twee jaar.
- API in dezelfde container en met dezelfde grenzen als op test: 0,56 processor en 1 GB geheugen. PostgreSQL 16 met 1 processor en 2 GB. Alle vragen lopen via de rechten per club (row-level security).
- Schermen gemeten in Chromium met de productieversie van de web-app, met een lege cache en vijf keer per scherm, van openen tot de gegevens in beeld staan. "Trage tablet" is een vier keer vertraagde processor met een nagebootste 4G-verbinding (9 Mbit/s, 85 ms vertraging).

**Uitkomsten** (mediaan, met de traagste meting tussen haakjes)

| Scherm | Eis | Mac op volle snelheid | Trage tablet | Uitkomst |
| --- | --- | --- | --- | --- |
| Overzicht laden (S06) | 2 s | 0,3 s (0,8 s) | 0,9 s (1,4 s) | ✓ |
| Spelers zoeken (S14) | 300 ms | 9–59 ms (62 ms) | 13–226 ms (231 ms) | ✓ |
| Logboek over 2 jaar, zoeken (S22) | 2 s | 0,5 s (0,5 s) | 0,4 s (0,5 s) | ✓ |
| Wizard Nieuw seizoen (S10), langste wachttijd per stap | geen eigen eis | 0,3 s | 0,9 s | ✓ |

- Zoeken in het logboek is inclusief de 0,3 seconde die het scherm wacht tot het typen stopt. De andere filters (soort, actie, kanaal, periode) zijn op de API gemeten: hoogstens 0,13 seconde.
- Bij Spelers is het wissen van de zoekterm het traagst: dan komen alle 1.000 rijen terug. De andere filters zijn niet apart gemeten; ze gebruiken dezelfde filterfunctie en dezelfde tabel. Sorteren (geen eis) duurt op de trage tablet 250 ms (289 ms), en de spelerslijst laden 1,5 s (1,6 s).
- De wizard is één keer per snelheid doorlopen, met 60 teams en 1.000 spelers en zonder iets aan te passen: ruim meer dan de 20 teams en 350 spelers uit de eis.

**Wat dit niet aantoont**
- De processor van de Mac is sneller dan die van Scaleway. Ter controle van de marge is de API ook gemeten met een kwart van de rekenkracht (API en database): Overzicht 1,5 s (1,9 s) en het logboek hoogstens 1,2 s. In dat ongunstige geval blijft voor het laden van Overzicht zelf bijna geen tijd over. Overzicht heeft dus de kleinste marge en is het eerste om na te meten zodra er een grote club op Scaleway staat.
- De koude start van de API (ongeveer 30 seconden na een stille periode op test) telt niet mee; zie besluit T11.
- Er is met één gebruiker tegelijk gemeten.
- De eis van 15 minuten voor een nieuw seizoen gaat over de tijd die een gebruiker nodig heeft. De tijd uit de pilottest is niet doorgegeven; het systeem zelf is hooguit enkele seconden van die tijd.
