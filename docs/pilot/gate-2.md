# Voorstel: invulling van Gate 2 (CA3)

Status: voorstel van 24 december 2026, nog niet vastgesteld. Martijn besluit; daarna komt het besluit in [11-coach-app.md](../requirements/11-coach-app.md).

## Het voorstel in het kort

Gate 2 krijgt twee delen. De gate is gehaald als beide delen zijn geslaagd.

| | Deel 1: proef met een fictief team | Deel 2: pilot met het eigen team |
| --- | --- | --- |
| Vraag | Komt een coach er zonder uitleg uit? | Gebruikt een coach de app week na week, en kloppen de cijfers? |
| Wie | Drie coaches, elk apart | Eén club, minstens vier teams, vier speelweken |
| Gegevens | Verzonnen spelers van v.v. Lindewaard | Echte spelers |
| Waar | Testomgeving | Productie |
| Kan beginnen | Zodra de proef is voorbereid | Als spoor B klaar is voor echte gegevens |

## Waarom twee delen

Twee documenten spreken elkaar nu tegen. De [roadmap](../roadmap.html) laat coaches bij Gate 2 met hun eigen team testen, dus met echte kinderen in het systeem. De [backlog van fase 2](../backlog/fase-2.md) staat tijdens de pilot alleen fictieve gegevens toe, zolang er geen verwerkersovereenkomst is.

Met twee delen klopt het allebei. Fouten in de bediening vinden we nu al, terwijl de jurist nog bezig is, en niet pas met echte spelers.

| Andere mogelijkheid | Voordeel | Nadeel |
| --- | --- | --- |
| Alleen een fictief team | Snel klaar, wacht niet op de jurist | We weten niet of coaches de app blijven gebruiken. Echte gegevens komen dan voor het eerst in fase 3, tegelijk met live registreren |
| Alleen het eigen team | Eén ronde | Alles wacht op de jurist en productie. Fouten in de bediening komen pas dan boven |

## Deel 1: proef met een fictief team

**Wie.** Drie coaches of trainers die de app nooit hebben gezien. Minstens één van een jeugdteam dat kleiner speelt dan 11 tegen 11, en één van een team dat 11 tegen 11 speelt.

**Hoe.** Ieder op een eigen tablet, met een begeleider ernaast zoals bij [Gate 1](README.md). Samen gebruiken ze minstens één iPad en één Android-tablet. Zo is meteen de controle op een echte tablet gedaan. Elke tester krijgt een eigen team, zodat ze elkaar niet in de weg zitten. Schatting: ongeveer een uur per persoon.

| Opdracht | Schermen | Klaar als |
| --- | --- | --- |
| 1 Inloggen en de app op het beginscherm zetten | S02, C01, C03 | De app opent vanaf het icoon, zonder adresbalk |
| 2 De wedstrijd van zaterdag toevoegen | C04, C05 | De wedstrijd staat op het startscherm |
| 3 De selectie kiezen; één speler is geblesseerd | C06 | De selectie is opgeslagen zonder die speler |
| 4 Een opstelling maken | C07 | Alle plekken op het veld zijn gevuld |
| 5 Een training toevoegen en de aanwezigheid van de vorige invullen | C08–C10 | Beide staan in de kalender |
| 6 Een gespeelde wedstrijd invullen vanaf een papieren wedstrijdformulier | C11, C12 | Uitslag, doelpunten en wissels in het verslag kloppen met het formulier |
| 7 Drie vragen beantwoorden, bijvoorbeeld: wie speelde het minst? | C13–C16 | De antwoorden kloppen |

**Geslaagd als:**

1. alle drie de testers alle opdrachten afronden zonder hulp 2 (de begeleider wijst het aan of zegt wat er moet gebeuren);
2. opdracht 6 binnen 10 minuten lukt;
3. de app op de iPad en de Android-tablet te installeren is en goed werkt;
4. er geen blokkerende bevindingen meer open staan. Na een oplossing doet iemand alleen die opdracht opnieuw.

## Deel 2: pilot met het eigen team

**Wie.** Eén club met een clubbeheerder die meedoet en minstens vier teams van verschillende leeftijden. Onder die teams minstens één dat kleiner speelt dan 11 tegen 11.

**Hoe.** Vier speelweken. De clubbeheerder zet alleen de teams klaar die meedoen, zodat er niet meer spelers in het systeem staan dan nodig. De coaches krijgen geen uitleg vooraf, wel een adres voor vragen. Elke week een kort gesprek of bericht per coach.

**Eerst nodig, vóór de eerste echte speler:**

| Onderwerp | Punten | Bron |
| --- | --- | --- |
| Juridische teksten ingevuld, getoetst, geplaatst en getekend | JT1–JT5 | [fase-2.md](../backlog/fase-2.md) |
| Versleuteling, toestemming van ouders voor foto's, back-up en herstel, locatie van de mail | V1, V8, V14, V18 | [fase-2.md](../backlog/fase-2.md) |
| Akkoord met de voorwaarden aantoonbaar | V9 | [roadmap](../roadmap.html), stap B2 |
| Eigen controle van het inlogdeel | IC1 | [fase-2.md](../backlog/fase-2.md) |
| Productie live | deel D | [uitrol.md](../uitrol.md) |
| Deel 1 geslaagd | | dit voorstel |

Volgens de backlog staan deze punten op 24 december 2026 nog allemaal open. De MCP-koppeling blijft uit in productie; de pilot heeft haar niet nodig.

**Geslaagd als:**

1. elk team minstens drie gespeelde wedstrijden heeft met selectie, opstelling en verloop. Een afgelaste wedstrijd telt niet; dan loopt de pilot voor dat team door;
2. bij minstens driekwart van de gehouden trainingen de aanwezigheid is ingevuld;
3. de uitslag en de speeltijd van één wedstrijd per team kloppen met de eigen aantekeningen van de coach;
4. minstens drie van de vier coaches de app willen blijven gebruiken. Doen er meer teams mee, dan driekwart van de coaches;
5. er geen blokkerende bevindingen open staan, er geen ingevoerde gegevens zijn kwijtgeraakt en niemand gegevens van een ander team of een andere club heeft gezien die niet voor die persoon bedoeld zijn.

## Planning

Datums staan er bewust niet in: de doorlooptijd van de jurist bepaalt wanneer deel 2 kan beginnen. Wel twee dingen om rekening mee te houden:

- Deel 1 past goed in de winterstop, als coaches meer tijd hebben.
- Deel 2 heeft vier speelweken nodig vóór het einde van de competitie. Lukt dat dit voorjaar niet, dan wordt het de start van seizoen 2027-2028.

## Wat er na het besluit gebeurt

- [ ] Het besluit vastleggen als CA3, en de roadmap en de backlog van fase 2 gelijk maken.
- [ ] Voor deel 1: een opdrachtblad voor de tester, papieren wedstrijdformulieren en een draaiboek voor de begeleider, zoals bij Gate 1.
- [ ] Op test controleren of v.v. Lindewaard nog actief is en drie teams met een coach heeft. De uitnodigingen gaan naar `+`-adressen van Martijn, zodat er geen gegevens van testers op test staan.
- [ ] Drie coaches vragen voor deel 1 en alvast een club zoeken voor deel 2 (Martijn).

De aantallen (drie testers, vier teams, vier weken, 10 minuten, driekwart) zijn een voorstel, geen gemeten waarden; ze zijn los van elkaar aan te passen.

**Volgt als apart besluit:** of het ontwerpen van fase 3 na deel 1 mag beginnen, of pas na heel Gate 2.
