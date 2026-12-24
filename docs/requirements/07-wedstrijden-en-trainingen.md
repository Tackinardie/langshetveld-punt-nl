# Wedstrijden, trainingen en gebeurtenissen (stap 4)

Ontwerp volgens besluit D9 (`04-datamodel.md`): de datalaag en de API voor wedstrijden, opstellingen, periodes, gebeurtenissen, trainingen en aanwezigheid, zonder schermen. Gebaseerd op BE-EVT-01 t/m 07, TECH-03 en TECH-04 en de eisen voor tablet (6.2 t/m 6.5) en telefoon (7.1 t/m 7.4) uit het algemene document. Besluiten W1–W6 staan onderaan.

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
| `wedstrijdspeler` | Selectie per wedstrijd: speler, geselecteerd ja/nee, basis of wissel, positie op het veld (vak in de formatie), rugnummer. De formatie (bijv. 1-3-1-3) staat bij de wedstrijd | TAB-WVB-02, 03, TEL-VW-02, 03 |
| `gebeurtenis` | Wedstrijd, team, soort, periode, tijd in de periode (seconden), tijdstip op het toestel, toestel, ontvangen op, speler (optioneel), tweede speler (assist of wissel erin), toelichting (kort), en bij een correctie de gebeurtenis die wordt ingetrokken of vervangen | BE-EVT-03, 04, TEL-LIVE-01 t/m 09 |
| `gebeurtenissoort` | Eigen soorten per club (naam, icoon, actief), naast de vaste soorten uit `packages/shared` | BE-EVT-06, TEL-LIVE-07 |
| `training` | Team, datum, begin- en eindtijd, veld en deelveld, thema, status (gepland, afgelast; gehouden = verstreken en niet afgelast), afkomstig van een vaste training of los gepland | BE-EVT-02, TAB-TRN-01 |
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

- `teams/{teamId}/wedstrijden` (lijst, aanmaken, ook met eigen sleutel) en `wedstrijden/{id}` (lezen, wijzigen met versie, afgelasten, verwijderen zolang er geen gebeurtenissen zijn). `teams/{teamId}/wedstrijdopties` geeft het formulier het seizoen, de velden en de standaard van het team.
- `wedstrijden/{id}/selectie` (lezen en in één keer opslaan, met beschikbaarheid uit D4 als voorstel).
- `wedstrijden/{id}/gebeurtenissen/sync`: het toestel stuurt nieuwe gebeurtenissen in een bundel en krijgt alles terug wat er sinds zijn laatste volgnummer bij is gekomen, ook van andere toestellen. Een bekende sleutel wordt overgeslagen.
- `wedstrijden/{id}/verslag`: stand, tijdlijn, opstelling, speeltijd per speler (TAB-ANA-02).
- `teams/{teamId}/trainingskalender`, `trainingen/{id}`, `trainingen/{id}/onderdelen`, `oefeningen` en `gebeurtenissoorten`.
- `trainingen/{id}/aanwezigheid` en `wedstrijden/{id}/aanwezigheid`.
- `teams/{teamId}/speeltijd` en `teams/{teamId}/spelers/{spelerId}/seizoen` (TAB-ONT-01, TAB-WVB-05), beide over het seizoen van het team.
- `teams/{teamId}/dashboard`: resultaten, doelpunten per helft of kwart en opkomst per training (TAB-ANA-01).

Alles volgens B2 t/m B7 (fouten, versies, `Idempotency-Key`, logboek, OpenAPI). Gebeurtenissen komen niet één voor één in het logboek; aanmaken, wijzigen en verwijderen van wedstrijden en trainingen wel, en correcties na afloop ook.

## Besluiten

| # | Onderwerp | Voorstel | Waarom |
| --- | --- | --- | --- |
| W1 | Afbakening stap 4 | Wel: wedstrijden met selectie, opstelling en periodes, gebeurtenissen met synchronisatie, trainingen met onderdelen, de oefeningenbibliotheek (zonder tekening), aanwezigheid en de berekende uitslag, speeltijd en statistieken. Niet nu, maar met de schermen in fase 2: evaluaties per training en speler (TAB-TRN-05), beoordelingen en notities per speler (TAB-ONT-02, 03), wedstrijddoelen (TAB-WVB-06), het wisselschema vooraf (TAB-WVB-04), de iCal-feed (INT-03) en wedstrijden in de veldbezetting (S07) | D9 noemt precies deze onderdelen; evaluaties en beoordelingen hangen sterk af van het scherm en van de open vraag over het beoordelingskader |
| W2 | Rechten per teamrol | Coach: alles voor het eigen team. Assistent: selectie en opstelling inzien, live registreren, aanwezigheid. Trainer: trainingen plannen en wijzigen, aanwezigheid; wedstrijden inzien. Teammanager: wedstrijdprogramma aanmaken en wijzigen, live registreren, aanwezigheid. Alle teamrollen zien alles van het eigen team. Clubbeheerder: alles inzien en wijzigen (bijv. bij een afmelding van de coach). Technisch coördinator: alles inzien binnen bereik, niet wijzigen | De rechtenmatrix van fase 1 regelt dit nog niet; dit sluit aan bij wat de rollen langs het veld doen |
| W3 | Blessures (gezondheidsgegevens) | Alleen dát een speler geblesseerd is en wanneer (gebeurtenis blessure, aanwezigheid geblesseerd), nooit welke blessure. Het veld toelichting bij een blessure en bij aanwezigheid bestaat dan niet. Zichtbaar voor de staf van het team, clubbeheerder en technisch coördinator binnen bereik | Een blessureomschrijving is een gezondheidsgegeven (bijzonder persoonsgegeven, AVG art. 9); dat willen we niet verwerken |
| W4 | Volledig verwijderen van een speler | Aanwezigheid, selecties, kaarten, notities en zijn naam bij gebeurtenissen verdwijnen; een doelpunt blijft bestaan zonder scorer ("onbekend"), zodat de uitslag van de wedstrijd blijft kloppen. Anonimiseren laat alles staan onder "Geanonimiseerde speler" | Fase 1 zegt bij verwijderen "ook diens bijdrage aan team- en wedstrijdcijfers"; letterlijk zou dan de uitslag veranderen. Een doelpunt zonder naam is geen persoonsgegeven meer. Dit is een kleine afwijking van de tekst |
| W5 | Samen registreren: dubbel vastgelegd | Registreren twee toestellen hetzelfde (doelpunt van dezelfde kant binnen 20 seconden; dezelfde wissel of kaart voor dezelfde speler binnen 60 seconden), dan telt het één keer en heet het "samengevoegd". Na afloop kan de coach dat ongedaan maken. Al het andere telt gewoon mee. Bij Aftrap (zonder `live.samen-registreren`) registreert alleen het eerste toestel; een tweede kan meekijken | TEL-SYN-01 vraagt om samenvoegen; twee echte doelpunten binnen 20 seconden komen in de praktijk niet voor, twee mensen die hetzelfde doelpunt tikken wel |
| W6 | Trainingen uit vaste trainingen | Bij activeren van een seizoen, en bij het wijzigen van een vaste training, maakt het systeem de trainingen tot het einde van het seizoen aan. Een wijziging van de vaste training past alleen toekomstige trainingen aan die nog niet zelf zijn gewijzigd of afgelast. Losse trainingen kunnen erbij | Zo staat het hele programma in de kalender (TAB-TRN-01), werkt aanwezigheid per datum en kan één training worden afgelast zonder de reeks te breken |

Vastgesteld op 15 december 2026.

## Keuzes bij de bouw

**Deel 1: rechten, datamodel, rekenregels en wedstrijden**

- Rechten per teamrol (W2) staan in `packages/shared/src/teamrechten.ts` (`TEAMRECHTEN`): `wedstrijd.inzien`, `wedstrijd.beheren` (programma), `wedstrijd.selectie`, `wedstrijd.registreren` (functie `live.registratie`), `wedstrijd.verslag` (functie `wedstrijd.verslag`), `team.dashboard` (functie `wedstrijd.verslag`, fase 2 stap A8) en `seizoen.speeltijd` (functie `seizoen.speeltijd`). Een route van een team heeft actie `team`; de API controleert dan per team: eerst een lopende teamrol, dan de clubbeheerder, dan de technisch coördinator (alleen inzien, binnen bereik). Zonder band met het team antwoordt de API 404, met een band maar zonder recht 403. Wie via een teamrol iets wijzigt, komt in het logboek met kanaal coach-app.
- Tabellen `wedstrijd`, `wedstrijdspeler` (selectie: alleen geselecteerde spelers, basis of wissel, vak in de formatie, rugnummer), `gebeurtenis` en `gebeurtenissoort`, met row-level security per club. De api-rol mag gebeurtenissen alleen lezen en toevoegen, niet wijzigen of verwijderen (TECH-03).
- Een doelpunt tegen met een speler is een eigen doelpunt van die speler. Een eigen doelpunt van de tegenstander is een gewoon doelpunt voor zonder scorer; daarom is er geen aparte soort.
- Correcties zijn gebeurtenissen: `ingetrokken` (ongedaan maken, ook na afloop) en `niet_samenvoegen` (W5 terugdraaien), elk met een verwijzing naar de gebeurtenis. Een intrekking kan zelf worden ingetrokken.
- W5 in de rekenregels: samenvoegen als twee toestellen hetzelfde vastleggen (doelpunt van dezelfde kant binnen 20 seconden; dezelfde wissel, gele of rode kaart of tijdstraf voor dezelfde speler binnen 60 seconden). De tijd telt op de wedstrijdklok als beide in dezelfde periode zijn vastgelegd, anders op het tijdstip van het toestel. De gebeurtenis die telt, neemt een scorer of assist over van de andere. Van de start en het einde van een periode telt de vroegste.
- Speeltijd: de basis staat op het veld bij de start van periode 1; daarna loopt de stand van het veld door. Een wissel in de rust heeft periode = de volgende periode en seconde 0. Een rode kaart haalt de speler van het veld.
- Synchroniseren (`POST /wedstrijden/{id}/gebeurtenissen`): het toestel stuurt `toestel`, `sinds` (het laatste volgnummer dat het kent) en nieuwe gebeurtenissen; het krijgt alles na `sinds` terug, de stand en de status. Een bekende sleutel wordt overgeslagen. De status wordt "bezig" bij de eerste gebeurtenis en "gespeeld" als de laatste periode is beëindigd. Zonder `live.samen-registreren` (Aftrap) geeft een tweede toestel tijdens de wedstrijd 409 `ander_toestel`; meekijken (zonder gebeurtenissen) kan wel. Na het geplande einde, of zodra de wedstrijd gespeeld is, mag elk toestel invullen en corrigeren (sinds stap A6 van fase 2): W5 gaat over live registreren, en een coach vult het verloop vaak op een ander toestel in. Gebeurtenissen komen niet in het logboek, correcties na afloop (status gespeeld) wel, als één regel per synchronisatie.
- Wedstrijd aanmaken neemt de wedstrijdduur van het team over; de aanvang moet in het seizoen van het team vallen. De app mag zelf de sleutel kiezen; dezelfde sleutel nog eens geeft de bestaande wedstrijd (200). Verwijderen kan alleen zolang er niets is geregistreerd (409 `wedstrijd_heeft_gebeurtenissen`); afgelasten kan altijd. Wijzigen kan niet in een afgesloten seizoen of bij een gearchiveerd team.
- Selectie: in één keer opslaan met versie; ten hoogste zoveel basisspelers als de spelvorm, elk vak één keer, alleen actieve spelers (ook van buiten het team). De kandidaten zijn de spelers van het team met hun beschikbaarheid op de dag van de wedstrijd (D4).
- Speeltijd over het seizoen (`GET /teams/{teamId}/speeltijd`): over de gespeelde wedstrijden van het team, met ook de spelers die nog niet speelden, de minste speeltijd bovenaan.
- W4 in de database: de verwijzingen van een gebeurtenis naar spelers zijn `ON DELETE SET NULL` op alleen die kolom; het doelpunt blijft, zonder naam. Het opruimen van kaarten, notities en aanwezigheid bij volledig verwijderen staat bij deel 2.
- Het seizoen van één speler (`GET /teams/{teamId}/spelers/{spelerId}/seizoen`, fase 2 stap A7, TAB-ONT-01): een regel per gespeelde wedstrijd en per training, ook uit andere teams van dat seizoen. Alleen teams waarvan de gebruiker `seizoen.speeltijd` heeft (`teamMetToegang`, dezelfde regel als `teamToegang`); hoort de speler niet bij het gevraagde team, dan 404. De route hangt onder een team in plaats van onder `spelers/{id}`, zoals eerst bedacht: zo gelden de teamrechten van W2 en ligt het seizoen vast. De reden van een afmelding gaat niet mee.
- De speeltijd per team geeft sinds stap A7 ook per speler het type en rugnummer, het aantal wedstrijden met opstelling (`metOpstelling`) en de gespeelde tijd daarvan (`speelduur`).

**Deel 2: trainingen, oefeningen en aanwezigheid**

- Rechten (W2) in `TEAMRECHTEN`: `training.inzien` (alle teamrollen; tc binnen bereik), `training.beheren` (coach en trainer; functie `trainingen`), `training.afgelasten` (coach en trainer, zonder functie, zodat ook Aftrap trainingen kan afgelasten), `aanwezigheid.registreren` (alle teamrollen; functie `seizoen.speeltijd`) en `oefening.beheren` (coach of trainer van een team van de club, of de clubbeheerder; functie `trainingen`).
- De reeks (W6, `apps/api/src/api/trainingreeks.ts`) wordt gemaakt bij activeren van een seizoen, bij elke wijziging van de vaste trainingen (S12) en bij archiveren van een team (dan vervallen de onaangeroerde toekomstige trainingen). Omdat vaste trainingen bij elke wijziging in hun geheel worden vervangen, koppelt de reeks op datum en begintijd. Een training telt als aangeroerd als iemand hem heeft gewijzigd, afgelast, of er aanwezigheid of onderdelen bij zijn; die blijft staan en neemt de plek van die dag in, zodat er geen tweede training bijkomt. Onaangeroerde trainingen met dezelfde begintijd krijgen de nieuwe eindtijd en het nieuwe veld; de rest vervalt of komt erbij. Alles vanaf vandaag tot het einde van het seizoen; het verleden blijft ongemoeid.
- Afwijking van de ontwerptabel: de status van een training is gepland of afgelast. "Gehouden" wordt berekend (datum verstreken en niet afgelast) in plaats van opgeslagen, zodat er geen nachtelijke taak nodig is.
- De kalender van een team staat onder `GET/POST /teams/{teamId}/trainingskalender`, omdat `/teams/{teamId}/trainingen` al de vaste trainingen van S12 is. Een losse training kan met een eigen sleutel worden aangemaakt (dezelfde sleutel nog eens geeft de bestaande). Een training uit de reeks kan niet worden verwijderd (409 `training_uit_reeks`), alleen afgelast; een losse training zonder aanwezigheid wel.
- Onderdelen worden in één keer opgeslagen met de versie van de training (maximaal 20). Een onderdeel met een oefening neemt titel, thema en beschrijving van de oefening over zolang het die zelf niet heeft. Oefeningen worden gearchiveerd, niet verwijderd; de naam is uniek binnen de club.
- Aanwezigheid: per speler aanwezig, afgemeld (met optionele reden), afwezig zonder bericht of geblesseerd. Bij geblesseerd wordt geen reden vastgelegd (W3). Opslaan gaat per genoemde speler; leeg maken haalt de registratie weg. De lijst bevat de spelers van het team plus wie van buiten het team is geregistreerd. Bij een afgelaste training kan geen aanwezigheid worden vastgelegd. In het logboek komt één regel per keer opslaan, zonder namen.
- De speeltijd over het seizoen toont ook het aantal gehouden trainingen en per speler het aantal keer aanwezig en het aantal trainingen waarbij iets is ingevuld (`vastgelegdTrainingen`, fase 2 stap A5); de opkomst is het eerste gedeeld door het laatste.
- Aanvulling fase 2, stap A5: `GET /teams/{teamId}/trainingsopties` (seizoen, velden met opdeling, vaste trainingen; recht `training.beheren`), `wekelijksTot` bij het aanmaken van losse trainingen, het rugnummer bij de aanwezigheid, en de kolom `training.reeksdatum` (migratie 0031): de oorspronkelijke dag van een verplaatste training uit de reeks. De reeks (W6) koppelt op die dag.
- W4: bij volledig verwijderen van een speler verwijdert de databasefunctie `gebeurtenissen_wis_speler` zijn kaarten, tijdstraffen, blessures, notities en andere gebeurtenissen; doelpunten, wissels en periodes blijven, zonder zijn naam. Selecties en aanwezigheid gaan mee met de speler. De api-rol kan gebeurtenissen zelf nog steeds niet wijzigen of verwijderen. Bij anonimiseren blijven de cijfers staan onder "Geanonimiseerde speler".
- Aanvulling op W4 (V5, 22 december 2026): bij anonimiseren verdwijnen blessures en notities over de speler, de toelichting bij zijn andere gebeurtenissen en de reden van een afmelding; aanwezigheid "geblesseerd" wordt "afgemeld". Dit gaat via de databasefunctie `gebeurtenissen_anonimiseer_speler`. Uitslag en speeltijd veranderen niet.
