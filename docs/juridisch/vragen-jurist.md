# Vragen voor de jurist

Bij de concepten van 22 december 2026. **Context:** langshetveld.nl is een webapplicatie voor amateurvoetbalclubs. De club is klant, de gebruikers zijn meestal vrijwilligers en veel spelers zijn minderjarig. Er zijn nog geen echte clubs of spelersgegevens in productie. De besluiten J1–J6 staan in [09-juridische-teksten.md](../requirements/09-juridische-teksten.md), bekende tekortkomingen in [verschillen.md](verschillen.md).

## Eerst beantwoorden

1. **Rolverdeling.** Klopt de splitsing: langshetveld.nl verantwoordelijk voor accounts en beveiliging, de club voor de rest? Een clubbeheerder kan foto en diploma's van een account wijzigen, zichtbaar in alle clubs. Is er dan sprake van gezamenlijke verantwoordelijkheid (AVG art. 26)?
2. **Contractpartij.** Welke rechtsvorm past bij deze risico's, en moet die er zijn vóór de pilot? Mag een pilot starten met alleen de verwerkersovereenkomst en een korte pilotafspraak?
3. **Blessures.** Zijn "geblesseerd" en "blessure" zonder details gezondheidsgegevens? Zo ja, welke uitzondering van art. 9 AVG en de UAVG kan een vereniging gebruiken, en is toestemming in een team wel vrij gegeven? Is de neutrale status "niet beschikbaar" beter?
4. **DPIA.** Moet de club of langshetveld.nl een DPIA doen, gezien het volgen van minderjarigen (speeltijd, aanwezigheid, later beoordelingen en ranglijsten)? Kan langshetveld.nl een model leveren?
5. **Anonimiseren.** Zijn de resterende gegevens (geboortejaar, geslacht, posities, team- en wedstrijdhistorie) echt anoniem? Zo nee, hoe lang mogen ze blijven en hoe noemen we dit?

## Privacy

6. **Subverwerkers.** Is GitHub subverwerker, nu de uitrol daar draait met een sleutel die toegang tot de database geeft? Zijn een algemene toestemming en 30 dagen vooraf melden passend?
7. **Doorgifte.** Wat is nodig voor mijn.host, met subverwerkers in het Verenigd Koninkrijk en de VS?
8. **Grondslagen.** Kloppen de grondslagen in de privacyverklaring, in het bijzonder overeenkomst voor een account van een vrijwilliger, en gerechtvaardigd belang voor telefoon, diploma's en foto?
9. **Minderjarigen.** Volstaat toestemming van één ouder voor een foto? Wat moet de club als bewijs bewaren? Mogen contactpersonen en KNVB-relatienummers op deze manier worden vastgelegd? Hoort er een versie van de informatie in begrijpelijke taal voor kinderen bij?
10. **Bewaartermijnen.** Zijn deze te verdedigen: spelers 1 tot 3 seizoenen na vertrek, logboek 2 jaar, inlogpogingen 30 dagen, accounts zonder rol 12 maanden, clubgegevens 90 dagen na contract? Welke termijn past bij afgehandelde privacyverzoeken?
11. **Back-ups.** Volstaat het dat verwijderde gegevens nog hoogstens 30 dagen in back-ups staan, mits ze na terugzetten opnieuw worden verwijderd?
12. **Logboek.** Een clubbeheerder ziet wat vrijwilligers doen en wanneer zij een speler openen. Welke informatieplicht hoort daarbij?
13. **FG en registers.** Is een functionaris voor gegevensbescherming nodig? Welke verwerkingsregisters moet langshetveld.nl zelf hebben?
14. **Datalek.** Is uiterlijk 48 uur passend bij "zonder onredelijke vertraging" (art. 33 lid 2)?

## Contract

15. **Akkoord.** Is een vinkje bij activeren voldoende voor de gebruiksvoorwaarden, en wat moeten we bewaren? Moeten bestaande accounts opnieuw akkoord geven? Klopt het dat de privacyverklaring geen akkoord vraagt?
16. **Minimumleeftijd.** Is 18 jaar voor staf houdbaar, ook tegenover jonge assistent-trainers, en volstaat het dat de club dit bewaakt?
17. **Aansprakelijkheid.** Welke grens is redelijk, ook voor pilotclubs die niets betalen? Moet voor datalekken een hogere grens gelden? Welke verzekering past?
18. **Consumentenrecht.** Kan een kleine vereniging zich beroepen op de regels over algemene voorwaarden, zoals de zwarte en grijze lijst? En hoe zit dat met de vrijwilliger als gebruiker?
19. **Looptijd.** Welke regels gelden voor verlengen en opzeggen per seizoen?
20. **Sluiten van het contract.** Wie mag voor de club tekenen, en volstaat digitaal akkoord?

## Later

21. Wat verandert er bij beoordelingen en notities over spelers, ranglijsten, een portaal voor spelers en ouders, of foto's die buiten de staf worden gedeeld?

## MCP-koppeling

22. **Rolverdeling.** Een club kan met een clubsleutel een AI-app (bijv. Claude) gegevens van spelers laten lezen en wijzigen ([concept](../requirements/10-ai-koppeling.md)). Klopt het dat de AI-aanbieder dan voor de club werkt en geen subverwerker van langshetveld.nl is? Wat moet de clubbeheerder bevestigen?
23. **Persoonlijk abonnement.** Mag een vrijwilliger hiervoor een eigen AI-abonnement gebruiken, zonder verwerkersovereenkomst tussen de club en de aanbieder, ook bij verwerking buiten de EU?
24. **Kinderen.** Is een DPIA nodig, en wat moet de club aan spelers, ouders en staf vertellen?
25. **Gedeelde sleutel.** De toegang gaat met één sleutel per club, zodat niet is vast te leggen welke persoon gegevens inzag of wijzigde. Is dat verdedigbaar als beveiliging van gegevens van kinderen (art. 32)? **Beantwoord:** akkoord met één sleutel per club (gemeld door Martijn, 23 december 2026).

## Zelf in te vullen vóór de afspraak

- Naam, rechtsvorm, adres en KvK-nummer.
- E-mailadressen voor support, privacy en beveiliging, en een vervanger bij afwezigheid.
- Prijzen, staffel, duur van de proefperiode en betaaltermijn.
- Verzekering en gewenste grens voor aansprakelijkheid.
- De verwerkersovereenkomsten van Scaleway en mijn.host, met de bevestigde locaties.
