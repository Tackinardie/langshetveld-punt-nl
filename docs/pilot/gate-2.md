# Proef met drie coaches (Gate 2)

**Besluit (Martijn, 24 december 2026, CA3):** Gate 2 is een proef met een fictief team. Het advies was om daarna ook een pilot met het eigen team te doen; die hoort niet bij de gate. Gevolgen:

- De proef wacht niet op de jurist en productie. Die blijven wel nodig vóór de eerste echte speler ([spoor B](../backlog/fase-2.md)).
- We weten na Gate 2 of een coach er zonder uitleg uitkomt, maar niet of coaches de app week na week blijven gebruiken. Wanneer we dat testen, hoort bij de invulling van Gate 3.

Dit is het draaiboek voor de begeleider. De tester krijgt alleen de [opdracht](opdracht-coach.md) en één [teamblad](teambladen-coach.md).

**Doel.** Een coach die langshetveld.nl niet kent, bereidt zonder uitleg een wedstrijd en een training voor, vult een gespeelde wedstrijd in en vindt de cijfers terug.

**Testers.** Drie coaches of trainers die de schermen nooit hebben gezien, elk apart. Minstens één van een jeugdteam dat kleiner speelt dan 11 tegen 11, en één van een team dat 11 tegen 11 speelt.

**Apparaat.** De eigen tablet van de tester. Samen minstens één iPad en één Android-tablet. Dit is ook de eerste controle van de app op een echte tablet.

**Duur.** Ongeveer een uur per tester. Dat is een schatting; noteer de tijd per opdracht.

## Vooraf klaarzetten

Eén keer, op <https://test.langshetveld.nl>, als clubbeheerder van v.v. Lindewaard:

- [ ] **Club.** v.v. Lindewaard is nog actief, met 2026-2027 als actief seizoen. Is de club gearchiveerd, zet haar dan terug in Platformbeheer › Clubs.
- [ ] **Teams.** Kijk of deze teams nog kloppen. De teambladen gaan uit van de spelers uit `docs/testdata/spelers-lindewaard-320.csv`.

  | Tester | Team | Spelvorm | Speeltijd | Spelers |
  | --- | --- | --- | --- | --- |
  | A | JO11-1 | 8 tegen 8 | 2 × 30 minuten | 11 |
  | B | JO12-1 | 8 tegen 8 | 2 × 30 minuten | 12 |
  | C | JO14-1 | 11 tegen 11 | 2 × 35 minuten | 14 |

  Extra spelers in een team zijn geen probleem. Een ontbrekende speler wel: zet die terug, anders klopt het teamblad niet.
- [ ] **Tweestapsverificatie voor alle staf** staat uit (Club › Instellingen). Anders heeft elke tester ook een authenticator-app nodig.
- [ ] **Jouw eigen toegang.** Geef jezelf bij de drie teams de rol Coach. Daarna staat "Naar coach-app" in je profielmenu.

Per tester, hoogstens een paar dagen vooraf:

- [ ] **Uitnodiging.** Nodig een coach uit met een verzonnen naam en een `+`-adres van je eigen mailbox (`jouwnaam+coach-a@…`), alleen voor het team van die tester. Zo staan er geen gegevens van de tester op test. Activeer het account niet zelf.
- [ ] **Geblesseerde speler.** Zet in beheer de speler van het teamblad op geblesseerd, vanaf vandaag en zonder einddatum.
- [ ] **Gespeelde wedstrijd.** Voeg in de coach-app de gespeelde wedstrijd van het teamblad toe, op de afgelopen zaterdag. Vul verder niets in.
- [ ] **Gehouden training.** Voeg een training toe op een dag in de afgelopen week. Vul de aanwezigheid niet in.
- [ ] **Teamblad.** Druk het blad van dit team af en vul de datums met de hand in.
- [ ] **Vlak voor de start** <https://test.langshetveld.nl> openen. Na een stille periode duurt de eerste keer ongeveer 30 seconden.

Loop de proef vooraf één keer zelf door op een tablet, met een ander team. Daarna kun je bij een tester rustig kijken in plaats van zoeken.

## Tijdens de test

Stuur de link uit de uitnodigingsmail naar de tablet van de tester. Zeg verder niets over de app.

Laat stiltes vallen en wijs niets aan. Vraagt de tester iets, vraag dan terug: "Wat zou je nu proberen?" Zit iemand ongeveer twee minuten vast, help dan in stappen en noteer hoever je moest gaan:

| Hulp | Wat je doet |
| --- | --- |
| 0 | Niets; de tester komt er zelf uit |
| 1 | Een open vraag of de opdracht nog eens voorlezen |
| 2 | Je wijst de plek aan of vertelt wat er moet gebeuren |

| Opdracht | Schermen | Klaar als | Let op | Tijd | Hulp |
| --- | --- | --- | --- | --- | --- |
| 1 Aan de slag | S02, C01, C03 | De app opent vanaf het icoon, zonder adresbalk | Vindt de tester zelf waar je de app op het beginscherm zet? Moet die daarna opnieuw inloggen? | | |
| 2 Wedstrijd plannen | C04, C05 | De wedstrijd staat op het startscherm | Begint de tester op Start of bij Wedstrijden? | | |
| 3 Selectie | C06 | Opgeslagen, zonder de geblesseerde speler | Valt op wie geblesseerd is? Is duidelijk dat Opslaan nodig is? | | |
| 4 Opstelling | C07 | Alle plekken gevuld en opgeslagen | Slepen of tikken? Wordt de formatie gevonden? | | |
| 5 Trainingen | C08–C10 | Nieuwe training in de kalender; aanwezigheid van de vorige opgeslagen | Gebruikt de tester "Iedereen aanwezig"? | | |
| 6 Gespeelde wedstrijd | C06, C07, C11, C12 | Het verslag klopt met het teamblad | Zie hieronder | | |
| 7 Terugkijken | C14–C16 | Drie juiste antwoorden | Waar zoekt de tester als eerste? | | |

### Extra aandacht: de gespeelde wedstrijd

Dit is het meeste werk voor een coach en het onderdeel dat elke week terugkomt. Noteer:

- De tijd van het openen van de wedstrijd tot de knop Klaar, dus met selectie en opstelling erbij.
- Of de tester begrijpt dat eerst de opstelling nodig is.
- Of de wissel in de rust lukt.
- Of de tester een vergissing zelf herstelt.

### Antwoorden

Gecontroleerd op 24 december 2026: het verloop van de drie wedstrijden is lokaal in de app ingevuld en gaf deze antwoorden. De selectie en de opstelling zijn daarbij via de API klaargezet, niet met de hand. Klopt een antwoord niet, kijk dan eerst of het verloop volledig is ingevuld.

| Team | Uitslag | Minste minuten (van wie meedeed) | Doelpunten na rust | Plek en assists |
| --- | --- | --- | --- | --- |
| JO11-1 | 3 – 2 gewonnen | Levi Koster, 25 | 2 | Finn Kramer: middenvelder links, 1 assist |
| JO12-1 | 2 – 3 gewonnen (uit) | Dex Visser, 25 | 2 | Thijs Boukhari: middenvelder centraal, 1 assist |
| JO14-1 | 2 – 2 gelijk | Mohammed Wouters, 20 | 1 | Sem van Beek: middenvelder rechts, 1 assist |

## Vragen na afloop

1. Wat kostte de meeste moeite?
2. Wat ging makkelijker dan verwacht?
3. Welk woord of welke knop begreep je niet meteen?
4. Hoe houd je opstelling, speeltijd en aanwezigheid nu bij?
5. Zou je na elke wedstrijd de tijd nemen om dit in te vullen? Waarom wel of niet?
6. Wat zou je missen als je dit morgen met je eigen team ging gebruiken?
7. Zou je de app willen gebruiken? Geef een cijfer van 1 tot 10.

Vraag 5 en 7 zijn belangrijk: ze zijn bij Gate 2 de enige aanwijzing of coaches de app zouden blijven gebruiken.

## Bevindingen

Eén regel per bevinding, zonder de naam van de tester. **Blokkerend:** de tester komt niet verder zonder hulp 2. **Hinderlijk:** het lukt, maar met zoeken of fouten. **Wens:** het werkt, maar kan prettiger.

| Nr. | Tester | Tablet | Opdracht | Wat gebeurde er? | Wat zei de tester? | Ernst |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |
| 4 | | | | | | |
| 5 | | | | | | |

## Wanneer is Gate 2 gehaald?

1. Alle drie de testers ronden alle zeven opdrachten af zonder hulp 2.
2. Opdracht 6 lukt binnen 10 minuten.
3. De app is op een iPad en op een Android-tablet te installeren en werkt daar goed.
4. Er staan geen blokkerende bevindingen meer open. Na een oplossing doet iemand alleen die opdracht opnieuw, het liefst een ander.

De 10 minuten zijn een keuze vooraf, geen gemeten waarde. Martijn beslist na de proef.

## Na de test

- [ ] Bevindingen en tijden doorgeven, zodat ze in de backlog komen.
- [ ] De accounts van de testers intrekken en de app van hun tablet verwijderen.
- [ ] Jouw eigen coachrollen bij Lindewaard intrekken als je ze niet meer nodig hebt.
