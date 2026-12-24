# Fase 2: privacy, beveiliging en juridische teksten

Besluit J7 (22 december 2026): de open [verschillen](../juridisch/verschillen.md) tussen de juridische teksten en de applicatie worden niet meer in fase 1 opgelost, maar na de pilot, als onderdeel van fase 2. V3, V4, V5 en V11 zijn in fase 1 al opgelost. De uitleg per nummer staat in de verschillenlijst; hier staat wat klaar betekent. De stories van de coach-app komen erbij zodra de schermen zijn ontworpen.

## Juridische teksten afronden

Besluit J8 (22 december 2026). In deze volgorde, vóór de eerste club met echte persoonsgegevens:

| Nr | Punt | Klaar als | Wie |
| --- | --- | --- | --- |
| JT1 | Invulplekken | bedrijfsgegevens, contactadressen, prijzen en verzekering staan in de [concepten](../juridisch/README.md) | Martijn |
| JT2 | Overeenkomsten met leveranciers | verwerkersovereenkomsten met Scaleway en mijn.host zijn geregeld en de locaties bevestigd (V2, V18) | Martijn |
| JT3 | Juridische toets | de [vragenlijst](../juridisch/vragen-jurist.md) is met een jurist besproken en de teksten zijn aangepast | Martijn, jurist |
| JT4 | Teksten en app gelijk | geen `[NOG NIET WAAR]` meer: het punt is gebouwd of de zin is aangepast | bouw |
| JT5 | Plaatsing | gebruiksvoorwaarden en privacyverklaring staan in de app; clubovereenkomst en verwerkersovereenkomst kunnen worden getekend | bouw |

## Verschillen oplossen

| Nr | Punt | Klaar als | Epic | Wie |
| --- | --- | --- | --- | --- |
| V1 ✓ | Versleuteling van opgeslagen gegevens (op test, 24 december 2026; nog te doen: eerste snapshot bekijken, state-bucket) | database en buckets staan versleuteld in Terraform; duidelijk is of de back-ups dat ook zijn | E11 | bouw, Martijn (console) |
| V2 | Regio van de back-ups (in Terraform en op test; nog te doen: controle in de console) | vastgelegd in Terraform en gecontroleerd in de console | E11 | bouw, Martijn (console) |
| V6 | Club exporteren en verwijderen | platformbeheer kan alle gegevens van een club leveren en ze 90 dagen na het contract verwijderen (J2) | E10 | bouw |
| V7 | Accounts zonder rol | de nachtelijke taak verwijdert ze na 12 maanden (J3) | E07, E11 | bouw |
| V8 | Toestemming van ouders voor een foto | de app legt vast wie toestemming gaf en let op spelers jonger dan 16 jaar | E06 | bouw, na de jurist |
| V9 | Akkoord met de voorwaarden | de versie wordt bewaard, bij een nieuwe versie volgt een nieuwe vraag, en voor de privacyverklaring vraagt de app geen akkoord meer | E01 | bouw, na de jurist |
| V10 | Minimumleeftijd van 18 jaar voor staf | de app noemt die bij uitnodigen en activeren (J6) | E01, E07 | bouw |
| V12 | Openbaar adres van de database | toegang via het netwerk beperkt, of met reden zo gelaten | E11 | bouw |
| V13 | Support in clubgegevens | apart databaseaccount en een vast script dat elke handeling in het logboek zet | E11 | bouw |
| V14 | Herstel en back-up van bestanden | bestanden hebben een back-up; de herstelprocedure is geschreven, getest en verwijdert gewiste personen opnieuw | E11 | bouw |
| V15 | Betekenis van "anoniem" | advies van de jurist verwerkt in de app en de teksten | E08 | jurist, bouw |
| V16 | Afloop van een abonnement | een club wordt na 30 dagen vanzelf alleen-lezen | E10 | bouw |
| V17 | Bewaartermijn van privacyverzoeken | termijn gekozen en in de nachtelijke taak | E08 | jurist, bouw |
| V18 | Locatie van de mail bij mijn.host | verwerking binnen de EU schriftelijk bevestigd, of overgestapt | E11 | Martijn |

## Eigen controle van het inlogdeel

Besluit van 22 december 2026, nu de externe beveiligingstest buiten scope is. Onderdeel van stap B2 in de [roadmap](../roadmap.html), vóór de eerste productie-uitrol. Dit vervangt geen onafhankelijke test.

| Nr | Punt | Klaar als | Epic | Wie |
| --- | --- | --- | --- | --- |
| IC1 | Inlogdeel nalopen op bekende aanvalsmethoden, op de testomgeving | inloggen en blokkade, tweestapsverificatie en herstelcodes, wachtwoord vergeten, uitnodigingen, sessies, CSRF en toegang tot andere clubs zijn gecontroleerd; bevindingen staan in een kort verslag en ernstige zijn opgelost | E01, E11 | Claude, Martijn beoordeelt |

## Tijdens de pilot

Dit geldt ook voor de proef van [Gate 2](../pilot/gate-2.md): die gebruikt een fictief team (besluit CA3, 24 december 2026). De punten hierboven zijn daarom geen voorwaarde voor Gate 2, wel voor de eerste echte spelersgegevens.

De juridische teksten zijn dan nog concept en de app doet bovenstaande dingen nog niet. Daarom:

- **Alleen fictieve gegevens van spelers en contactpersonen**, zoals die van v.v. De Waterkant. Zonder gesloten verwerkersovereenkomst mag een club geen echte persoonsgegevens laten verwerken (AVG art. 28).
- Wil een club toch met echte gegevens werken, dan eerst JT1 tot en met JT5 en minstens V1, V8, V14 en V18.
- Ook testgebruikers hebben een account met hun eigen naam en e-mailadres. Houd die groep klein, vertel hun wat er wordt bewaard en verwijder de accounts na de pilot.
- De concepten gaan niet naar een club.
- V1 geldt voor bestanden die na 24 december 2026 zijn opgeslagen. Oudere bestanden staan alleen op test en zijn fictief.
