# Wedstrijden, trainingen en gebeurtenissen (stap 4)

Concept-ontwerp volgens besluit D9 (`04-datamodel.md`): de datalaag en de API voor wedstrijden, opstellingen, periodes, gebeurtenissen, trainingen en aanwezigheid, zonder schermen. Gebaseerd op BE-EVT-01 t/m 07, TECH-03 en TECH-04 en de eisen voor tablet (6.2 t/m 6.5) en telefoon (7.1 t/m 7.4) uit het algemene document. Besluiten W1–W6 staan onderaan en worden eerst voorgelegd.

## Uitgangspunten

- **Het team per seizoen is het scharnierpunt.** Een wedstrijd of training hoort bij één team (en daarmee bij één seizoen en één club). Row-level security en sleutels zoals in D10.
- **Gebeurtenissen zijn een logboek dat alleen groeit** (TECH-03). Niets wordt overschreven: ongedaan maken en corrigeren zijn zelf ook gebeurtenissen. Uitslag, speeltijd en statistieken worden altijd berekend en nooit opgeslagen (domeinmodel, BE-EVT-05).
- **Eén berekening voor app en server.** De rekenregels (stand, speeltijd per speler, wie staat er op het veld) komen in `packages/shared`, zodat de telefoon offline precies hetzelfde rekent als de server.
- **Offline eerst** (TECH-04, TEL-SYN-02). De app maakt zelf de sleutel (UUID versie 7) van een gebeurtenis, en ook van een wedstrijd of opstelling die zonder verbinding wordt gemaakt. Opnieuw versturen geeft dus nooit een dubbeling (BE-EVT-04).
- **Functies per versie** (D8): `live.registratie`, `live.samen-registreren`, `live.eigen-gebeurtenissen`, `wedstrijd.wisselschema`, `wedstrijd.verslag` en `seizoen.speeltijd` staan al in de catalogus en worden in de API gecontroleerd.

## Gegevens

| Tabel | Inhoud | Eis |
| --- | --- | --- |
| `wedstrijd` | Team, aanvang (datum en tijd), tegenstander, thuis of uit, soort (competitie, beker, oefen), veld (eigen veld) of locatie (tekst, bij uit), status (gepland, bezig, gespeeld, afgelast), en de wedstrijdduur bij aanmaken overgenomen van het team (periodes, minuten, wisselregel, spelvorm), per wedstrijd aan te passen | BE-EVT-01, TAB-WVB-01 |
| `wedstrijdspeler` | Selectie per wedstrijd: speler, geselecteerd ja/nee, basis of wissel, positie op het veld (vak in de formatie), rugnummer. De formatie (bijv. 1-3-2-3) staat bij de wedstrijd | TAB-WVB-02, 03, TEL-VW-02, 03 |
| `gebeurtenis` | Wedstrijd, team, soort, periode, tijd in de periode (seconden), tijdstip op het toestel, toestel, ontvangen op, speler (optioneel), tweede speler (assist of wissel erin), toelichting (kort), en bij een correctie de gebeurtenis die wordt ingetrokken of vervangen | BE-EVT-03, 04, TEL-LIVE-01 t/m 09 |
| `gebeurtenissoort` | Eigen soorten per club (naam, icoon, actief), naast de vaste soorten uit `packages/shared` | BE-EVT-06, TEL-LIVE-07 |
| `training` | Team, datum, begin- en eindtijd, veld en deelveld, thema, status (gepland, gehouden, afgelast), afkomstig van een vaste training of los gepland | BE-EVT-02, TAB-TRN-01 |
| `trainingsonderdeel` | Onderdelen van een training op volgorde: oefening of vrije titel, duur, thema, beschrijving | BE-EVT-02, TAB-TRN-03 |
| `oefening` | Clubbibliotheek: naam, thema, duur, beschrijving; de tekening van de veldopstelling (TAB-TRN-04, Could) volgt met het scherm in fase 2 | TAB-TRN-04 |
| `aanwezigheid` | Per speler per training of wedstrijd: aanwezig, afgemeld, afwezig zonder bericht, geblesseerd; met een korte reden bij afgemeld | TAB-TRN-02, TEL-OVR-01, domeinmodel |

**Vaste soorten gebeurtenis:** periode begonnen, periode beëindigd, doelpunt voor, doelpunt tegen, eigen doelpunt, wissel, gele kaart, rode kaart, tijdstraf, blessure, schot, kans, corner, balverovering, notitie, en de technische soorten ingetrokken en vervangen.

## Rekenregels (in `packages/shared`)

- **Klok en periodes:** een periode loopt van "periode begonnen" tot "periode beëindigd". Starten twee toestellen dezelfde periode, dan telt de vroegste.
- **Stand:** doelpunten voor en tegen (eigen doelpunt van de tegenstander telt voor), minus ingetrokken.
- **Speeltijd per speler** (BE-EVT-05): vanaf de basisopstelling bij de start van elke periode, bijgewerkt door wissels, tot het einde van de periode of een rode kaart. Doorlopend wisselen zonder maximum (TEL-LIVE-04). Over het seizoen: speeltijd en aantal basisplaatsen (TAB-WVB-05).
- **Ongedaan maken binnen 10 seconden** (TEL-LIVE-09) is in de app een gewone intrekking; de server kent geen tijdgrens, zodat de coach na afloop alles kan corrigeren (TAB-ANA-03).
- Uitslag en statistieken gelden voor alle leeftijden, ook onder JO13 (BE-EVT-07).

## API (hoofdlijnen)

Onder `/v1/clubs/{clubId}`:

- `teams/{teamId}/wedstrijden` (lijst, aanmaken, ook met eigen sleutel) en `wedstrijden/{id}` (lezen, wijzigen met versie, afgelasten, verwijderen zolang er geen gebeurtenissen zijn).
- `wedstrijden/{id}/selectie` (lezen en in één keer opslaan, met beschikbaarheid uit D4 als voorstel).
- `wedstrijden/{id}/gebeurtenissen/sync`: het toestel stuurt nieuwe gebeurtenissen in een bundel en krijgt alles terug wat er sinds zijn laatste volgnummer bij is gekomen, ook van andere toestellen. Een bekende sleutel wordt overgeslagen.
- `wedstrijden/{id}/verslag`: stand, tijdlijn, opstelling, speeltijd per speler (TAB-ANA-02).
- `teams/{teamId}/trainingen`, `trainingen/{id}`, `trainingen/{id}/onderdelen`, `oefeningen` en `gebeurtenissoorten`.
- `trainingen/{id}/aanwezigheid` en `wedstrijden/{id}/aanwezigheid`.
- `teams/{teamId}/speeltijd?seizoen=…` en `spelers/{id}/statistieken?seizoen=…` (TAB-ONT-01, TAB-WVB-05).

Alles volgens B2 t/m B7 (fouten, versies, `Idempotency-Key`, logboek, OpenAPI). Gebeurtenissen komen niet één voor één in het logboek; aanmaken, wijzigen en verwijderen van wedstrijden en trainingen wel, en correcties na afloop ook.

## Besluiten ter voorlegging

| # | Onderwerp | Voorstel | Waarom |
| --- | --- | --- | --- |
| W1 | Afbakening stap 4 | Wel: wedstrijden met selectie, opstelling en periodes, gebeurtenissen met synchronisatie, trainingen met onderdelen, de oefeningenbibliotheek (zonder tekening), aanwezigheid en de berekende uitslag, speeltijd en statistieken. Niet nu, maar met de schermen in fase 2: evaluaties per training en speler (TAB-TRN-05), beoordelingen en notities per speler (TAB-ONT-02, 03), wedstrijddoelen (TAB-WVB-06), het wisselschema vooraf (TAB-WVB-04), de iCal-feed (INT-03) en wedstrijden in de veldbezetting (S07) | D9 noemt precies deze onderdelen; evaluaties en beoordelingen hangen sterk af van het scherm en van de open vraag over het beoordelingskader |
| W2 | Rechten per teamrol | Coach: alles voor het eigen team. Assistent: selectie en opstelling inzien, live registreren, aanwezigheid. Trainer: trainingen plannen en wijzigen, aanwezigheid; wedstrijden inzien. Teammanager: wedstrijdprogramma aanmaken en wijzigen, live registreren, aanwezigheid. Alle teamrollen zien alles van het eigen team. Clubbeheerder: alles inzien en wijzigen (bijv. bij een afmelding van de coach). Technisch coördinator: alles inzien binnen bereik, niet wijzigen | De rechtenmatrix van fase 1 regelt dit nog niet; dit sluit aan bij wat de rollen langs het veld doen |
| W3 | Blessures (gezondheidsgegevens) | Alleen dát een speler geblesseerd is en wanneer (gebeurtenis blessure, aanwezigheid geblesseerd), nooit welke blessure. Het veld toelichting bij een blessure en bij aanwezigheid bestaat dan niet. Zichtbaar voor de staf van het team, clubbeheerder en technisch coördinator binnen bereik | Een blessureomschrijving is een gezondheidsgegeven (bijzonder persoonsgegeven, AVG art. 9); dat willen we niet verwerken |
| W4 | Volledig verwijderen van een speler | Aanwezigheid, selecties, kaarten, notities en zijn naam bij gebeurtenissen verdwijnen; een doelpunt blijft bestaan zonder scorer ("onbekend"), zodat de uitslag van de wedstrijd blijft kloppen. Anonimiseren laat alles staan onder "Geanonimiseerde speler" | Fase 1 zegt bij verwijderen "ook diens bijdrage aan team- en wedstrijdcijfers"; letterlijk zou dan de uitslag veranderen. Een doelpunt zonder naam is geen persoonsgegeven meer. Dit is een kleine afwijking van de tekst |
| W5 | Samen registreren: dubbel vastgelegd | Registreren twee toestellen hetzelfde (doelpunt van dezelfde kant binnen 20 seconden; dezelfde wissel of kaart voor dezelfde speler binnen 60 seconden), dan telt het één keer en heet het "samengevoegd". Na afloop kan de coach dat ongedaan maken. Al het andere telt gewoon mee. Bij Aftrap (zonder `live.samen-registreren`) registreert alleen het eerste toestel; een tweede kan meekijken | TEL-SYN-01 vraagt om samenvoegen; twee echte doelpunten binnen 20 seconden komen in de praktijk niet voor, twee mensen die hetzelfde doelpunt tikken wel |
| W6 | Trainingen uit vaste trainingen | Bij activeren van een seizoen, en bij het wijzigen van een vaste training, maakt het systeem de trainingen tot het einde van het seizoen aan. Een wijziging van de vaste training past alleen toekomstige trainingen aan die nog niet zelf zijn gewijzigd of afgelast. Losse trainingen kunnen erbij | Zo staat het hele programma in de kalender (TAB-TRN-01), werkt aanwezigheid per datum en kan één training worden afgelast zonder de reeks te breken |
