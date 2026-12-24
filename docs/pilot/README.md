# Test met een pilotclub (Gate 1)

Voor de coach-app is er een eigen draaiboek: [Gate 2](gate-2.md).

**Uitkomst:** de test is gedaan en Gate 1 is gehaald (besluit van Martijn, 23 december 2026). Er kwamen geen punten uit die nu opgelost moeten worden. De tijden en de hulp per opdracht zijn niet doorgegeven.

Draaiboek voor de begeleider. De tester krijgt alleen de [opdracht](opdracht-tester.md).

**Doel.** Iemand die langshetveld.nl niet kent, richt als clubbeheerder zelfstandig een fictieve club in op de testomgeving (Definition of Done in `02-fase-1-back-end-en-beheer.md`, hoofdstuk 9).

**Tester.** Het liefst iemand die bij een club de ledenadministratie of de teamindeling doet, en die de schermen nooit heeft gezien.

**Duur.** Nog niet bekend; noteer de tijd per opdracht. Plan twee afspraken, één per deel, of een ruime pauze ertussen. Alles blijft bewaard.

## Vooraf klaarzetten

- [ ] **Club aanmaken.** Platformbeheer › Club toevoegen: `v.v. Lindewaard`, plaats Lindewaard. Club en plaats zijn verzonnen. Deze test heeft een eigen club (besluit van Martijn, 23 december 2026), zodat v.v. De Waterkant ongemoeid blijft.
- [ ] **Clubbeheerder.** Vul een verzonnen naam in en een `+`-adres van je eigen mailbox (`jouwnaam+pilot@…`), niet het adres van de tester. Zo staan er geen gegevens van de tester in de testomgeving. Open de uitnodiging zelf en geef de tester het apparaat met de activatiepagina. De link is 14 dagen geldig: maak de club dus kort voor de test aan.
- [ ] **Bestanden** op het apparaat van de tester: `docs/testdata/spelers-lindewaard-320.csv`, `docs/testdata/logo-lindewaard.png` en `teams-en-staf.xlsx`. Dat laatste bestand bevat `+`-adressen van je eigen mailbox en staat daarom alleen lokaal in `docs/testdata/lokaal/`, niet in de openbare repo. Alle uitnodigingen voor de staf komen bij jou binnen.
- [ ] **Authenticator-app** op een telefoon van de tester of van jou.
- [ ] **Apparaat.** Een tablet of computer, geen telefoon. Gebruik een privévenster, zodat jouw eigen sessie niet in de weg zit.
- [ ] **Vlak voor de start** <https://test.langshetveld.nl> openen. Na een stille periode duurt de eerste keer ongeveer 30 seconden; dat hoort bij de testomgeving.
- [ ] **Opnemen?** Alleen als de tester dat vooraf goed vindt. Noteer in de bevindingen geen naam van de tester.

## Tijdens de test

Laat stiltes vallen en wijs niets aan. Vraagt de tester iets, vraag dan terug: "Wat zou je nu proberen?" Zit iemand ongeveer twee minuten vast, help dan in stappen en noteer hoever je moest gaan:

| Hulp | Wat je doet |
| --- | --- |
| 0 | Niets; de tester komt er zelf uit |
| 1 | Een open vraag of de opdracht nog eens voorlezen |
| 2 | Je wijst de plek aan of vertelt wat er moet gebeuren |

Na 30 minuten zonder activiteit moet de tester opnieuw inloggen. Dat is zo bedoeld.

| Opdracht | Schermen | Klaar als | Let op | Tijd | Hulp |
| --- | --- | --- | --- | --- | --- |
| 1 Aan de slag | S02, S04 | Overzicht staat open | Is duidelijk waarom de tweede stap nodig is? Worden de herstelcodes bewaard? | | |
| 2 Herkenbaar | S30 | Logo en drie kleuren zichtbaar | Gaat de tester via de checklist of via Club? | | |
| 3 Sportpark | S08 | Drie velden op de plattegrond | Is "opdeling" duidelijk? | | |
| 4 Teams | S26, S13, S12 | 21 teams, training bij JO11-1 | Vindt de tester de eigen categorie Heren 35+ en begrijpt die de vraag over de lichting? Wordt 21 keer dezelfde handeling vervelend? | | |
| 5 Spelers | S17, S25 | 320 spelers, nog 55 zonder team | Is de controlestap duidelijk? Vindt de tester de spelers zonder team? | | |
| 6 Staf | S20, S29, S18 | Iedereen uitgenodigd, Jeroen Peters niet meer bij JO9-1 | Ontdekt de tester dat plakken uit Excel kan, met de vier kolommen vanaf E-mailadres? Is rol intrekken of uitnodiging intrekken duidelijk? | | |
| 7 Klopt alles? | S06, S14, S11, S22 | Drie antwoorden: 55 spelers, JO9-1, de tester zelf met het tijdstip van de import | Leest de tester Overzicht of gaat die zelf tellen? | | |
| 8 Volgend seizoen | S09, S10 | 2027-2028 staat op In voorbereiding | Zie hieronder | | |

De verwachte antwoorden bij 5 en 7 kloppen als alle teams vóór de import bestonden. Voegt de tester een team later toe, dan staan er meer spelers zonder team.

### Extra aandacht: de wizard Nieuw seizoen

In de eigen test bleken het veel schermen en veel keuzes, op een moment dat een club het vaak nog niet weet. Zeg hier niets over en noteer:

- Tijd van het openen van de wizard tot "Seizoen aanmaken" (eis: binnen 15 minuten).
- Bij welke stap de tester aarzelt, en wat die dan zegt.
- Begrijpt de tester dat spelers en staf later mogen, of probeert die alles in te vullen?
- Begrijpt de tester dat het huidige seizoen gewoon doorloopt?

Laat het nieuwe seizoen **niet activeren**: dan wordt 2026-2027 afgesloten en alleen-lezen.

## Vragen na afloop

1. Wat kostte de meeste moeite?
2. Wat ging makkelijker dan verwacht?
3. Welk woord of welke knop begreep je niet meteen?
4. Hoe doet jouw club dit nu, en wat zou je hier missen?
5. Weet jouw club in het voorjaar al genoeg om een nieuw seizoen klaar te zetten? Wat wel en wat niet?
6. Zou je dit zonder hulp voor je eigen club durven doen? Geef een cijfer van 1 tot 10.

## Bevindingen

Eén regel per bevinding. **Blokkerend:** de tester komt niet verder zonder hulp 2. **Hinderlijk:** het lukt, maar met zoeken of fouten. **Wens:** het werkt, maar kan prettiger.

| Nr. | Opdracht | Scherm | Wat gebeurde er? | Wat zei de tester? | Ernst |
| --- | --- | --- | --- | --- | --- |
| 1 | | | | | |
| 2 | | | | | |
| 3 | | | | | |
| 4 | | | | | |
| 5 | | | | | |

## Wanneer is Gate 1 gehaald?

Voorstel; Martijn beslist na de test:

- Alle acht opdrachten zijn afgerond zonder hulp 2.
- Het nieuwe seizoen staat klaar binnen 15 minuten.
- Er zijn geen blokkerende bevindingen meer open. Na een oplossing wordt alleen de betreffende opdracht overgedaan, het liefst door iemand anders.

De testset heeft dezelfde spelers en staf als die van De Waterkant: 21 teams, 320 spelers en 42 stafleden naast de clubbeheerder. De Definition of Done noemt De Waterkant met 18 teams, 320 spelers en 45 stafleden; het verschil verandert de handelingen niet.

## Na de test

- [ ] Bevindingen en tijden doorgeven, zodat ze in de backlog komen.
- [ ] De pilotclub archiveren in Platformbeheer › Clubs, als er niet meer mee wordt getest.
- [ ] Het account van de club uit de authenticator-app van de tester verwijderen, de gedownloade bestanden wissen en een eventuele opname verwijderen zodra de bevindingen zijn verwerkt.
