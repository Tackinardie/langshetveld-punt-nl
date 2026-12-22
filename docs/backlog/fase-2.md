# Fase 2: privacy en beveiliging

Besluit J7 (22 december 2026): de open [verschillen](../juridisch/verschillen.md) tussen de juridische teksten en de applicatie worden niet meer in fase 1 opgelost, maar na de pilot, als onderdeel van fase 2. V3, V4, V5 en V11 zijn in fase 1 al opgelost. De uitleg per nummer staat in de verschillenlijst; hier staat wat klaar betekent. De stories van de coach-app komen erbij zodra de schermen zijn ontworpen.

| Nr | Punt | Klaar als | Epic | Wie |
| --- | --- | --- | --- | --- |
| V1 | Versleuteling van opgeslagen gegevens | database en buckets staan versleuteld in Terraform; duidelijk is of de back-ups dat ook zijn | E11 | bouw, Martijn (console) |
| V2 | Regio van de back-ups | vastgelegd in Terraform en gecontroleerd in de console | E11 | bouw, Martijn (console) |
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

## Tijdens de pilot

De app doet deze dingen dan nog niet. Daarom:

- Teksten die een pilotclub krijgt, beloven ze niet. Elke zin met `[NOG NIET WAAR: V…]` in [docs/juridisch](../juridisch/README.md) wordt voor de pilot aangepast of geschrapt.
- Werken met echte gegevens van spelers betekent dat V1, V8, V14 en V18 op dat moment een bekend risico zijn. Bespreek dit met de jurist en de pilotclub (vraag 2 in [vragen-jurist.md](../juridisch/vragen-jurist.md)).
- V1 wordt later meer werk: versleuteling geldt niet vanzelf voor bestanden die er al staan.
