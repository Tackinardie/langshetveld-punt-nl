# langshetveld.nl – Algemeen requirementsdocument

Dec 13, 2026 · @Martijn Tack · Versie 0.3 (concept)

## 1. Inleiding

langshetveld.nl geeft coaches en trainers in het amateurvoetbal één plek om vast te leggen wat er tijdens wedstrijden en trainingen gebeurt, op teamniveau en per speler. Dit document beschrijft de functionele en niet-functionele eisen voor de eerste versies van het platform.

**Probleem.** Registratie langs het veld gebeurt nu op papier, in WhatsApp-groepen of in losse spreadsheets. Speeltijd, aanwezigheid en ontwikkeling van spelers zijn daardoor slecht te volgen over een seizoen heen, en kennis gaat verloren bij een wisseling van staf.

**Doel.** Het platform maakt registratie snel genoeg om tijdens een wedstrijd te doen en rijk genoeg om er na afloop op te sturen: eerlijke speeltijdverdeling, aanwezigheid, prestaties en individuele ontwikkeling.

**Doelgroep.**

- Coaches, trainers, assistenten en teammanagers van amateurteams (jeugd en senioren), meestal vrijwilligers
- Clubbeheerders en technisch coördinatoren die teams, spelers en staf inrichten en de club analyseren
- Op termijn: spelers en ouders die (beperkt) meekijken

**Leeswijzer.** Hoofdstuk 2 tot en met 4 leggen scope, rollen en het domeinmodel vast. Hoofdstuk 5 tot en met 7 bevatten de functionele eisen per laag: back-end, tablet en telefoon. Hoofdstuk 8 tot en met 11 behandelen kwaliteitseisen, integraties, prioritering en open vragen. Elke eis heeft een uniek ID (bijv. BE-CLB-01) zodat er in backlog en tests naar verwezen kan worden. Het tabblad Fase 1 werkt de beheermodule uit tot op scherm-, veld- en rechtenniveau; waar dit tabblad en Fase 1 van elkaar verschillen, geldt Fase 1.

## 2. Scope en fasering

We bouwen eerst de back-end met het beheer van clubs, teams, spelers, coaches en trainers; daarna volgt de coach-app voor tablet en telefoon. Elk apparaat krijgt een eigen rol:

| Kanaal | Primaire gebruiker | Focus | Diepgang |
| --- | --- | --- | --- |
| Back-end (API + data) | Alle kanalen | Beheer, opslag, rechten, rapportagedata | Volledig |
| Tablet | Clubbeheerder, technisch coördinator, coach, trainer | Beheermodule; in de coach-app wedstrijd- en trainingsvoorbereiding, analyse en spelersontwikkeling | Uitgebreid |
| Telefoon | Coach, trainer, assistent, teammanager | Live registratie langs het veld tijdens wedstrijden | Beperkt en snel |

De beheermodule werkt ook op een computer (desktopbrowser vanaf 1280 px breed). Op de telefoon is geen beheer mogelijk; daar staat alleen de coach-app.

**Fasering.**

1. **Fase 1 – Back-end en beheer.** Datamodel, API, authenticatie, rollen en rechten, beheer van clubs, seizoenen, teams, spelers en staf. Beheer gebeurt in de beheermodule op tablet en computer, door clubbeheerders en technisch coördinatoren; coaches en trainers werken vanaf fase 2 in de coach-app.
2. **Fase 2 – Coach-app op tablet.** Volledige coach- en trainerfunctionaliteit: selectie, opstelling, trainingsplanning, aanwezigheid, evaluaties en dashboards.
3. **Fase 3 – Coach-app op telefoon.** Live wedstrijdregistratie met offline werking en synchronisatie.
4. **Fase 4 – Uitbreidingen.** Spelers- en ouderportaal, koppelingen met externe bronnen, geavanceerde analyses en een wachtlijst voor kinderen die nog geen plek in een team hebben (TAB-ANA-06).

Fase 1 is verder uitgewerkt in Fase 1 – Back-end en beheer.

**Buiten scope (eerste versies).**

- Koppeling met Sportlink of andere KNVB-data; spelers en teams komen in de eerste versie via handmatige invoer of import (CSV of Excel) binnen
- Videoanalyse en het opslaan van beeldmateriaal
- Contributie, betalingen en ledenadministratie (dat blijft in het bestaande clubsysteem)
- Communicatie en chat tussen staf, spelers en ouders
- Wedstrijdprogrammering, scheidsrechterzaken en officieel digitaal wedstrijdformulier
- GPS- of wearable-data
- Registratie van de VOG (verklaring omtrent het gedrag) van stafleden
- Externe beveiligingstest van het inlogdeel; op zijn vroegst na fase 4

**Versies van het platform.** langshetveld.nl wordt per club aangeboden in drie versies (vastgesteld 13 december 2026). Later worden dit betaalde abonnementen per club. In fase 1 is alles daarvoor ingericht (tabblad Fase 1, 4.12), maar krijgen alle clubs nog alle functies.

| Onderdeel | Aftrap | Selectie | Topklasse |
| --- | --- | --- | --- |
| Voor wie | Clubs die willen beginnen met speeltijd, uitslagen en aanwezigheid | Clubs die trainers ook laten plannen en spelers laten volgen | Clubs met een technisch kader en een eigen jeugdopleiding |
| Beheermodule: seizoenen, teams, spelers, staf en import | ✓ | ✓ | ✓ |
| Clublogo | ✓ | ✓ | ✓ |
| Eigen clubkleuren (anders het standaardpalet) | – | ✓ | ✓ |
| Live registratie op de telefoon: klok, uitslag, doelpunten, wissels, kaarten en speeltijd | ✓ | ✓ | ✓ |
| Selectie, opstelling, aanwezigheid en speeltijd over het seizoen | ✓ | ✓ | ✓ |
| Wedstrijdverslag en teamdashboard | ✓ | ✓ | ✓ |
| Samen registreren met meerdere toestellen | – | ✓ | ✓ |
| Wisselschema vooraf plannen | – | ✓ | ✓ |
| Extra gebeurtenissen, snelknoppen en eigen gebeurtenistypes | – | ✓ | ✓ |
| Trainingen plannen, oefeningen en clubbibliotheek | – | ✓ | ✓ |
| Spelersontwikkeling: beoordelingen en notities | – | ✓ | ✓ |
| Export (PDF, CSV) en agenda-feed | – | ✓ | ✓ |
| Technisch coördinator en Analyse (bezetting, doorstroom, ranglijsten) | – | – | ✓ |
| Ontwikkeling over meerdere seizoenen | – | – | ✓ |
| Spelers- en ouderportaal (fase 4) | – | – | ✓ |
| Publieke API (INT-05) | – | – | ✓ |
| MCP-koppeling (INT-06) | – | – | ✓ |
| Support | E-mail | E-mail | E-mail, met voorrang in het weekend |

**Spelregels voor versies.**

- Het aantal teams, spelers en stafleden is in elke versie onbeperkt. De prijs geldt per club per seizoen en hangt af van de versie en het aantal actieve teams (staffel); de bedragen volgen later.
- Privacy- en beveiligingsfuncties (toestemmingen, logboek, bewaartermijnen, inzage- en verwijderverzoeken, tweestapsverificatie) zitten in elke versie.
- Een nieuwe club begint met een proefperiode in Topklasse en kiest daarna een versie. Pilotclubs houden Topklasse zonder kosten zolang de pilot loopt.
- Opwaarderen werkt direct; afwaarderen gaat in aan het eind van de lopende periode.
- Bij afwaarderen gaan geen gegevens verloren: alles blijft zichtbaar, maar functies buiten de versie zijn vergrendeld. Clubkleuren worden het standaardpalet en een technisch coördinator kan niet meer bij Analyse.
- Bij een verlopen abonnement wordt de club na 30 dagen alleen-lezen; de bewaartermijnen (NFR-PRV-06) blijven gelden.
- Betalen en facturen lopen eerst buiten het platform; een betaalkoppeling volgt in een latere fase.

## 3. Gebruikersrollen en rechten

Rechten worden altijd toegekend per club of per team, nooit platformbreed, behalve voor de platformbeheerder. Eén persoon kan meerdere rollen hebben, bijvoorbeeld trainer van JO11-1 en speler in het vijfde seniorenteam. Clubbeheerder en technisch coördinator werken in de beheermodule; coach, trainer, assistent en teammanager werken alleen in de coach-app (vanaf fase 2). Wie beide soorten rollen heeft, wisselt met de vaste knop "Naar coach-app". De rechten per scherm in de beheermodule staan in het tabblad Fase 1, hoofdstuk 5.

| Rol | Bereik | Mag | Mag niet |
| --- | --- | --- | --- |
| Platformbeheerder | Hele platform | Clubs aanmaken en blokkeren, support, audit-log inzien | Inhoudelijke spelersdata inzien zonder supportaanvraag |
| Clubbeheerder | Eén club | Seizoenen, teams, spelers en staf beheren; rollen toekennen; clubinstellingen | Wedstrijdregistraties van teams wijzigen |
| Technisch coördinator | Eén club: hele club of eigen lichting(en), zonder eigen team | Binnen zijn bereik: teamdata en rapportages lezen, analyses en ranglijsten maken, spelers toevoegen en tussen teams verplaatsen, beschikbaarheid wijzigen; spelvormen en lichtingen inzien | Clubinstellingen wijzigen, staf beheren, teams of spelers archiveren |
| Coach (hoofdtrainer) | Eigen team(s) | Selectie, opstelling, wedstrijd- en trainingsregistratie, evaluaties, notities | Data van andere teams inzien; spelers aanmaken |
| Trainer / assistent | Eigen team(s) | Trainingen plannen en registreren, aanwezigheid, live registratie | Spelers toevoegen of verwijderen uit het team |
| Teammanager | Eigen team(s) | Aanwezigheid, beschikbaarheid, live registratie (score, wissels) | Evaluaties en notities over spelers inzien |
| Speler / ouder (fase 4) | Eigen profiel of kind | Eigen speeltijd, aanwezigheid en vrijgegeven evaluaties inzien; beschikbaarheid doorgeven | Data van andere spelers inzien |

**Eisen.**

- **RBAC-01** Het systeem ondersteunt rolgebaseerde toegang met scope club of team.
- **RBAC-02** Een gebruiker kan meerdere rollen bij meerdere teams en clubs combineren en wisselt van context zonder opnieuw in te loggen.
- **RBAC-03** Een clubbeheerder kan per club instellen welke rollen evaluaties en vertrouwelijke notities mogen inzien.
- **RBAC-04** Elke wijziging van rollen en rechten wordt vastgelegd in een audit-log (wie, wat, wanneer).

## 4. Domeinmodel

De club is de eigenaar van alle data; het team per seizoen is het scharnierpunt waar spelers, staf, wedstrijden en trainingen samenkomen.

*Diagram: Alles hangt aan de club; registraties hangen aan het team (domeinmodel · 11 kernobjecten)*

Spelers en stafleden bestaan los van teams, zodat hun historie meegaat bij een teamwissel of een nieuw seizoen.

**Kernregels.**

- Een speler hoort bij één club, maar kan per seizoen in meerdere teams spelen (vaste selectie of invaller).
- Een staflid kan bij meerdere teams en meerdere clubs een rol hebben.
- Een wedstrijd bestaat uit periodes (helften of kwarten), een opstelling met wissels en een reeks gebeurtenissen.
- Speeltijd, uitslag en statistieken worden berekend uit opstelling en gebeurtenissen, nooit los opgeslagen.
- Aanwezigheid wordt per speler vastgelegd voor zowel trainingen als wedstrijden.

## 5. Functionele requirements back-end en beheer

De back-end is de enige bron van waarheid: alle front-ends lezen en schrijven via dezelfde API. Prioriteit volgt MoSCoW (M = must, S = should, C = could).

### 5.1 Clubbeheer

| ID | Requirement | Prio |
| --- | --- | --- |
| BE-CLB-01 | Platformbeheerder kan een club aanmaken met naam, plaats, logo, maximaal drie clubkleuren en KNVB-relatiecode (optioneel). | M |
| BE-CLB-02 | Clubbeheerder kan clubgegevens en instellingen wijzigen (o.a. huisstijl, spelvormen en wedstrijdduur per leeftijdscategorie, lichtingen en privacyinstellingen). | M |
| BE-CLB-03 | Clubbeheerder kan accommodaties en velden vastleggen (naam, adres, ondergrond kunstgras of natuurgras, verlichting, opdeling in deelvelden en plek op de plattegrond). | S |
| BE-CLB-04 | Een club kan meerdere clubbeheerders hebben; minimaal één is verplicht. | M |
| BE-CLB-05 | Een club kan worden gearchiveerd; data blijft dan alleen-lezen beschikbaar tot de bewaartermijn verloopt. | S |

### 5.2 Seizoenen

| ID | Requirement | Prio |
| --- | --- | --- |
| BE-SZN-01 | Clubbeheerder kan seizoenen aanmaken met start- en einddatum (standaard 1 juli – 30 juni). Het eerste seizoen wordt automatisch aangemaakt bij het aanmaken van de club. | M |
| BE-SZN-02 | Teams, selecties en staftoewijzingen horen bij één seizoen; historische seizoenen blijven raadpleegbaar. | M |
| BE-SZN-03 | Bij een nieuw seizoen kan de clubbeheerder teams en spelers uit het vorige seizoen kopiëren en doorschuiven (bijv. JO11 naar JO12). | S |

### 5.3 Teambeheer

| ID | Requirement | Prio |
| --- | --- | --- |
| BE-TM-01 | Clubbeheerder kan teams aanmaken met leeftijdscategorie (JO/MO 7 t/m 19, senioren, vrouwen en door de club zelf toegevoegde veteranencategorieën), volgnummer en optioneel niveau; de teamnaam (bijv. JO11-2) ontstaat automatisch. De spelvorm (4-tegen-4, 6-tegen-6, 8-tegen-8, 11-tegen-11) volgt uit de categorie. | M |
| BE-TM-02 | De club legt per seizoen per leeftijdscategorie de spelvorm vast (standaard volgens de KNVB): wedstrijdduur, aantal helften of kwarten, aantal spelers op het veld, wisselregel en veldafmeting. Per team is dit aan te passen; het team krijgt dan het label Afwijkend. | M |
| BE-TM-03 | Clubbeheerder kan staf (coach, trainer, assistent, teammanager) aan een team koppelen. Bij het aanmaken van een team kunnen staf en spelers in één keer worden gekoppeld. | M |
| BE-TM-04 | Teams kunnen een vaste trainingsplanning hebben (dagen, tijden, veld). | S |
| BE-TM-05 | Een team kan worden gearchiveerd zonder verlies van historische registraties. | M |

### 5.4 Spelersbeheer

| ID | Requirement | Prio |
| --- | --- | --- |
| BE-SPL-01 | Clubbeheerder of technisch coördinator kan in de beheermodule een speler aanmaken met voornaam, tussenvoegsel, achternaam, geboortejaar, geslacht, KNVB-relatienummer, rugnummer, voorkeursvoet en voorkeursposities; alleen voornaam, achternaam en geboortejaar zijn verplicht. Coaches maken geen spelers aan, ook niet in de coach-app. | M |
| BE-SPL-02 | Een speler is clubbreed uniek en kan per seizoen aan één of meer teams worden gekoppeld (vaste selectie of dispensatie/invaller). | M |
| BE-SPL-03 | Spelers kunnen in bulk worden geïmporteerd via CSV of Excel (.xlsx), bijv. een export uit de ledenadministratie. | S |
| BE-SPL-04 | Een speler kan een profielfoto hebben, alleen met vastgelegde toestemming. | C |
| BE-SPL-05 | Een speler kan tijdelijk onbeschikbaar worden gemarkeerd (blessure, schorsing, afwezig) met periode, zonder medische details. | M |
| BE-SPL-06 | Spelers kunnen naar een ander team worden verplaatst; de historie blijft aan de speler gekoppeld. | M |
| BE-SPL-07 | Contactgegevens van ouders of verzorgers kunnen worden vastgelegd voor jeugdspelers. | S |

### 5.5 Beheer van coaches en trainers

| ID | Requirement | Prio |
| --- | --- | --- |
| BE-STF-01 | Clubbeheerder kan een stafaccount uitnodigen via e-mail; de uitgenodigde activeert zelf het account. Eén uitnodiging kan in één keer meerdere rollen bij meerdere teams bevatten. | M |
| BE-STF-02 | Stafleden hebben een profiel met naam, contactgegevens, rol(len), en optioneel een profielfoto en diploma's (bijv. UEFA C, Pupillentrainer). | M |
| BE-STF-03 | Een staflid kan aan meerdere teams en clubs gekoppeld zijn. | M |
| BE-STF-04 | Clubbeheerder kan toegang van een staflid per team intrekken; registraties blijven bewaard met naam van de auteur. | M |

### 5.6 Wedstrijden, trainingen en registraties (datalaag)

| ID | Requirement | Prio |
| --- | --- | --- |
| BE-EVT-01 | De back-end slaat wedstrijden op met datum, tijd, tegenstander, thuis/uit, competitie/beker/oefen en veld. | M |
| BE-EVT-02 | De back-end slaat trainingen op met datum, tijd, veld, thema en oefeningen. | M |
| BE-EVT-03 | Elke registratie (doelpunt, wissel, kaart, schot, notitie) is een tijdgestempelde gebeurtenis gekoppeld aan wedstrijd, team en optioneel speler. | M |
| BE-EVT-04 | Gebeurtenissen dragen een client-ID en tijdstempel zodat offline vastgelegde gegevens zonder dubbelingen synchroniseren. | M |
| BE-EVT-05 | Speeltijd per speler wordt afgeleid uit opstelling en wissels, niet handmatig ingevoerd. | M |
| BE-EVT-06 | Het gebeurtenistype is uitbreidbaar per club (eigen categorieën, bijv. 'balverovering'). | S |
| BE-EVT-07 | Uitslagen en statistieken worden voor alle leeftijdscategorieën vastgelegd, ook voor teams onder JO13. | M |

## 6. Functionele requirements tablet

De tablet is de werkplek voor de coach-app (coach, trainer, assistent en teammanager: voorbereiden en terugkijken) en, samen met de computer, voor de beheermodule (clubbeheerder en technisch coördinator). Ontwerpdoel is landschap én portret, vanaf 10 inch, met aanraakbediening en eventueel een toetsenbord.

### 6.1 Beheermodule (fase 1)

| ID | Requirement | Prio |
| --- | --- | --- |
| TAB-BEH-01 | Alle beheerfuncties uit hoofdstuk 5 zijn te bedienen in de beheermodule op tablet en computer, uitgewerkt in het tabblad Fase 1; niet in de coach-app en niet op de telefoon. | M |
| TAB-BEH-02 | Overzicht per seizoen van teams, staf en aantallen spelers, met signalen (team zonder coach, speler zonder team). | S |
| TAB-BEH-03 | Importwizard voor spelers (CSV of Excel) met voorbeeld en foutcontrole vóór opslaan. | S |

### 6.2 Wedstrijdvoorbereiding (coach)

| ID | Requirement | Prio |
| --- | --- | --- |
| TAB-WVB-01 | Coach ziet het wedstrijdprogramma van het team en kan wedstrijden aanmaken of wijzigen. | M |
| TAB-WVB-02 | Coach stelt de wedstrijdselectie samen op basis van beschikbaarheid. | M |
| TAB-WVB-03 | Coach maakt een basisopstelling door spelers op een veldweergave te slepen, met formatie (bijv. 1-4-3-3, 1-3-1-3 bij 8-tegen-8). | M |
| TAB-WVB-04 | Coach kan een wisselschema vooraf plannen, met verwachte speeltijd per speler. | S |
| TAB-WVB-05 | Het systeem toont speeltijd en aantal basisplaatsen per speler over het seizoen, zodat eerlijke verdeling zichtbaar is. | M |
| TAB-WVB-06 | Coach kan wedstrijddoelen of aandachtspunten per team en per speler vastleggen. | S |

### 6.3 Trainingen (trainer)

| ID | Requirement | Prio |
| --- | --- | --- |
| TAB-TRN-01 | Trainer plant trainingen in een kalender, eenmalig of terugkerend. | M |
| TAB-TRN-02 | Trainer registreert aanwezigheid per training (aanwezig, afgemeld, afwezig zonder bericht, geblesseerd). | M |
| TAB-TRN-03 | Trainer stelt een training samen uit oefeningen met duur, thema en beschrijving. | S |
| TAB-TRN-04 | Oefeningen staan in een herbruikbare clubbibliotheek, met eenvoudige tekening van de veldopstelling. | C |
| TAB-TRN-05 | Trainer kan na afloop een korte evaluatie per training en per speler vastleggen. | S |

### 6.4 Spelersontwikkeling en evaluatie

| ID | Requirement | Prio |
| --- | --- | --- |
| TAB-ONT-01 | Coach heeft per speler een profiel met speeltijd, aanwezigheid, doelpunten, assists, kaarten en posities over het seizoen. | M |
| TAB-ONT-02 | Coach kan spelers periodiek beoordelen op een clubbreed instelbaar kader (bijv. techniek, inzicht, communicatie, inzet) met een schaal van 1 tot 5. | S |
| TAB-ONT-03 | Coach kan vrije notities per speler maken, gemarkeerd als intern (alleen staf) of deelbaar (later zichtbaar voor speler/ouder). | S |
| TAB-ONT-04 | Ontwikkeling van beoordelingen is over meerdere seizoenen zichtbaar, ook na teamwissel. | C |

### 6.5 Analyse en rapportage

| ID | Requirement | Prio |
| --- | --- | --- |
| TAB-ANA-01 | Teamdashboard met resultaten, doelsaldo, doelpunten per periode en aanwezigheid. | M |
| TAB-ANA-02 | Wedstrijdverslag na afloop: tijdlijn van gebeurtenissen, opstelling, speeltijd per speler. | M |
| TAB-ANA-03 | Coach kan live geregistreerde gegevens na afloop corrigeren en aanvullen. | M |
| TAB-ANA-04 | Export van team- en spelersoverzichten naar PDF en CSV. | S |
| TAB-ANA-05 | Technisch coördinator analyseert een hele lichting in een eigen analysescherm (zie Fase 1, S28): bezetting en doorstroom vanaf fase 1, speeltijd, aanwezigheid, resultaten en ontwikkeling vanaf fase 2. | M (deel fase 1), S (deel fase 2) |
| TAB-ANA-06 | Wachtlijst: kinderen die zich aanmelden terwijl er in hun leeftijdsklasse geen plek is, komen op een wachtlijst per categorie en leeftijdsklasse, met geboortejaar, geslacht en datum van aanmelding. De technisch coördinator ziet per lichting hoeveel kinderen per leeftijdsklasse wachten en hoe lang al, naast de vrije plekken in de teams (bezetting tegen spelvorm), zodat hij kan beslissen over extra teams of grotere selecties. Vanaf de wachtlijst plaats je een kind direct in een team. Toekomstige functionaliteit, niet in fase 1. | C (fase 4) |

## 7. Functionele requirements telefoon

De telefoon doet één ding goed: vastleggen wat er op het veld gebeurt, met één hand, in regen en fel zonlicht, zonder dat de coach de wedstrijd mist. Elke registratie kost maximaal twee tikken; alles wat meer vraagt, hoort op de tablet.

### 7.1 Voor de wedstrijd

| ID | Requirement | Prio |
| --- | --- | --- |
| TEL-VW-01 | Gebruiker opent de eerstvolgende wedstrijd van zijn team direct vanaf het startscherm. | M |
| TEL-VW-02 | De op de tablet voorbereide selectie en opstelling worden geladen; snelle aanpassing (speler wisselen, afwezige eruit) is mogelijk. | M |
| TEL-VW-03 | Zonder voorbereiding kan een opstelling in maximaal 1 minuut worden gemaakt via een lijst. | S |

### 7.2 Tijdens de wedstrijd

| ID | Requirement | Prio |
| --- | --- | --- |
| TEL-LIVE-01 | Wedstrijdklok met start, pauze, rust, volgende periode en einde; ondersteunt helften en kwarten. | M |
| TEL-LIVE-02 | Doelpunt vóór of tegen registreren met één tik; scorer en assist optioneel direct of later invullen. | M |
| TEL-LIVE-03 | Wissel registreren door speler eruit en speler erin te kiezen; speeltijd loopt automatisch mee. | M |
| TEL-LIVE-04 | Doorlopende wissels (jeugd) worden ondersteund, zonder maximum aantal. | M |
| TEL-LIVE-05 | Overzicht van actuele speeltijd per speler, met signaal bij spelers die achterlopen op het wisselschema. | S |
| TEL-LIVE-06 | Kaarten (geel, rood, tijdstraf) en blessures registreren. | M |
| TEL-LIVE-07 | Configureerbare snelknoppen voor extra gebeurtenissen (schot, kans, corner, balverovering). | S |
| TEL-LIVE-08 | Korte notitie of spraakmemo koppelen aan een moment en optioneel aan een speler. | C |
| TEL-LIVE-09 | Laatste registratie ongedaan maken binnen 10 seconden. | M |
| TEL-LIVE-10 | Scherm blijft aan tijdens een lopende wedstrijd. | M |

### 7.3 Samen registreren en na afloop

| ID | Requirement | Prio |
| --- | --- | --- |
| TEL-SYN-01 | Twee of meer stafleden kunnen dezelfde wedstrijd tegelijk registreren; gebeurtenissen worden samengevoegd. | S |
| TEL-SYN-02 | Alle registraties werken offline en synchroniseren automatisch zodra er verbinding is. | M |
| TEL-SYN-03 | Na afloop toont de telefoon een samenvatting (uitslag, scorers, speeltijd) en kan de uitslag gedeeld worden als tekst of afbeelding. | S |
| TEL-SYN-04 | Uitgebreide correctie en analyse gebeuren op de tablet (zie TAB-ANA-03). | M |

### 7.4 Overige functies op de telefoon

| ID | Requirement | Prio |
| --- | --- | --- |
| TEL-OVR-01 | Aanwezigheid bij een training snel afvinken. | S |
| TEL-OVR-02 | Programma en uitslagen van het eigen team bekijken. | M |
| TEL-OVR-03 | Geen beheerfuncties (clubs, teams, spelers aanmaken) op de telefoon. | M |

## 8. Niet-functionele requirements

Het grootste deel van de spelers is minderjarig; privacy en dataminimalisatie zijn daarom ontwerpuitgangspunt, geen latere toevoeging.

| ID | Categorie | Requirement | Prio |
| --- | --- | --- | --- |
| NFR-PRV-01 | Privacy (AVG) | Alleen gegevens die nodig zijn voor registratie: geen BSN, geen volledig adres, geboortejaar in plaats van geboortedatum. | M |
| NFR-PRV-02 | Privacy (AVG) | Geen medische gegevens; blessures alleen als status 'geblesseerd' met periode. | M |
| NFR-PRV-03 | Privacy (AVG) | Toestemming van ouders/verzorgers vastleggen voor spelers jonger dan 16 jaar (foto's, delen buiten de staf). | M |
| NFR-PRV-04 | Privacy (AVG) | De club is verwerkingsverantwoordelijke, langshetveld.nl verwerker; een standaard verwerkersovereenkomst is beschikbaar. | M |
| NFR-PRV-05 | Privacy (AVG) | Inzage-, correctie-, export- en verwijderverzoek per speler uitvoerbaar door clubbeheerder. | M |
| NFR-PRV-06 | Privacy (AVG) | Instelbare bewaartermijn per club; standaard 2 seizoenen na vertrek van een speler, daarna verwijderen of anonimiseren. | M |
| NFR-PRV-07 | Privacy (AVG) | Data opgeslagen en verwerkt binnen de EU. | M |
| NFR-SEC-01 | Beveiliging | Inloggen met e-mail en wachtwoord; tweestapsverificatie verplicht voor clubbeheerders en de platformbeheerder en door de club verplicht te stellen voor alle staf. | M |
| NFR-SEC-02 | Beveiliging | Versleuteling in transit (TLS 1.2+) en at rest. | M |
| NFR-SEC-03 | Beveiliging | Strikte scheiding van data per club (multi-tenant), afgedwongen in de API. | M |
| NFR-SEC-04 | Beveiliging | Audit-log van inzage en wijzigingen in spelersdata. | S |
| NFR-OFF-01 | Offline | Telefoon werkt volledig offline tijdens een wedstrijd, inclusief klok en speeltijd. | M |
| NFR-OFF-02 | Offline | Na herstel van verbinding synchroniseert de app zonder dataverlies of dubbele gebeurtenissen. | M |
| NFR-PRF-01 | Performance | Een registratie op de telefoon is binnen 200 ms zichtbaar bevestigd. | M |
| NFR-PRF-02 | Performance | Tablet-schermen laden binnen 2 seconden op een 4G-verbinding. | S |
| NFR-BES-01 | Beschikbaarheid | 99,5% per maand, met extra aandacht voor zaterdag en zondag tussen 08:00 en 18:00. | S |
| NFR-GEB-01 | Gebruiksgemak | Bediening met één hand op de telefoon; aanraakdoelen minimaal 48 px. | M |
| NFR-GEB-02 | Gebruiksgemak | Hoog contrast en leesbaar in fel zonlicht; de coach-app is donker en heeft een lichte modus met hoog contrast voor buiten (LF-09). | S |
| NFR-GEB-03 | Gebruiksgemak | Een nieuwe coach kan zonder instructie een wedstrijd registreren. | M |
| NFR-GEB-04 | Toegankelijkheid | WCAG 2.1 niveau AA voor de beheermodule en de coach-app op tablet. | S |
| NFR-TAL-01 | Taal | Nederlands als standaardtaal; teksten voorbereid op vertaling. | M |
| NFR-PLT-01 | Platform | De PWA werkt in Safari op iOS/iPadOS en in Chrome op Android (laatste twee hoofdversies) en is installeerbaar op het beginscherm. De beheermodule werkt daarnaast op een computer in de laatste twee hoofdversies van Chrome, Edge, Safari en Firefox. | M |

### 8.1 Look and feel coach-app

De coach-app op tablet (fase 2) en telefoon (fase 3) voelt aan als de menu's van de EA FIFA- en EA Sports FC-games: donker, energiek en visueel, met spelers als kaarten en het veld als werkplek. Het is een eigen ontwerp: logo's, lettertypes, kaartontwerpen en andere merkelementen van EA worden niet overgenomen. De beheermodule houdt de lichte, rustigere stijl uit het tabblad Fase 1, met dezelfde lettertypes, clubkleuren en basiscomponenten, zodat het één product blijft.

| ID | Element | Afspraak | Prio |
| --- | --- | --- | --- |
| LF-01 | Basis | Donkere achtergrond (inkt #161618 en een iets lichtere tint voor vlakken) met de drie clubkleuren als heldere accenten; tekstkleur vast (licht op donker) | M |
| LF-02 | Startscherm | Tegelmenu met grote tegels: de eerstvolgende actie (bijv. "Volgende wedstrijd – za 10:30 vs. SV Oostkade") is de grootste tegel, daarnaast Selectie, Trainingen, Statistieken | M |
| LF-03 | Spelerskaart | Elke speler als staande kaart met foto of silhouet, rugnummer, positie en kerncijfers van het seizoen (speeltijd, doelpunten, assists, aanwezigheid). Kaartkleur volgt de clubkleuren | M |
| LF-04 | Opstelling | Veld van bovenaf met spelersfiches op hun positie; slepen om te wisselen; formatiekeuze; wisselspelers als rij kaarten onder het veld | M |
| LF-05 | Statistieken | Balken en radardiagram voor het beoordelingskader per speler; vergelijken over periodes van dezelfde speler | S |
| LF-06 | Koppen en vlakken | Grote, smalle koppen in hoofdletters (zoals in fase 1) en schuine snijlijnen in kopblokken en tegels | S |
| LF-07 | Live wedstrijd (telefoon) | Scorebalk bovenin in de stijl van een tv-graphic: teams, stand, klok en periode; daaronder grote knoppen en een tijdlijn met iconen per gebeurtenis | M |
| LF-08 | Beweging | Vlotte overgangen en inschuivende kaarten; een korte viering bij een doelpunt. Animaties vertragen een registratie nooit (NFR-PRF-01) en volgen de instelling "beperk beweging" | S |
| LF-09 | Buiten op het veld | Voor de live registratie is een lichte modus met hoog contrast beschikbaar voor fel zonlicht (NFR-GEB-02) | M |
| LF-10 | Jeugd | Bij jeugdteams geen ranglijsten of totaalscores die spelers tegen elkaar afzetten; spelerskaarten tonen bij jeugd geen beoordelingscijfer op de voorkant. Uitzondering: de technisch coördinator en de clubbeheerder mogen in de beheermodule (Analyse, S28) jeugdspelers wel rangschikken; die ranglijsten zijn alleen voor hen zichtbaar | M |

De coach-app en de beheermodule zijn voor de gebruiker altijd duidelijk van elkaar te onderscheiden: de beheermodule is licht met een vaste beheerband bovenaan, de coach-app is donker en game-achtig. Wisselen gaat via een vaste knop. De afspraken staan in het tabblad Fase 1, paragraaf 2.7.

## 9. Integraties en technische uitgangspunten

De back-end is API-first opgezet, zodat tablet, telefoon en latere koppelingen dezelfde logica gebruiken.

**Technische uitgangspunten.**

- **TECH-01** Eén gedocumenteerde API (REST of GraphQL, met OpenAPI- of schema-specificatie) voor alle clients.
- **TECH-02** Multi-tenant datamodel met club als tenant; elke query is gefilterd op club en rol.
- **TECH-03** Wedstrijdregistratie als append-only gebeurtenissenlog; standen en speeltijd zijn afgeleide gegevens.
- **TECH-04** Offline-first werking via service worker en lokale opslag in de browser (IndexedDB), met een synchronisatieprotocol en conflictafhandeling.
- **TECH-05** Tablet en telefoon worden gebouwd als één Progressive Web App (PWA) met een responsive layout per apparaat; geen native apps in de app stores.
- **TECH-06** Geautomatiseerde back-ups met hersteltest; hersteltijd maximaal 24 uur.

**Integraties.**

| ID | Koppeling | Doel | Prio |
| --- | --- | --- | --- |
| INT-01 | Import via CSV of Excel, export via CSV | Spelers en teams inladen, overzichten exporteren | M |
| INT-02 | Sportlink / KNVB-data | Teams, spelers en wedstrijdprogramma automatisch overnemen | Buiten scope eerste versie |
| INT-03 | Agenda (iCal-feed) | Wedstrijden en trainingen in de eigen agenda van staf | S |
| INT-04 | Delen via WhatsApp en andere apps | Uitslag of samenvatting delen via de deelfunctie van het toestel | S |
| INT-05 | Publieke API voor clubs | Clubs kunnen eigen website of dashboard voeden | C |
| INT-06 | MCP-koppeling, fase 1 | Clubbeheerder geeft een clubsleutel uit waarmee een AI-app kan lezen en bewerken binnen de club; uitgewerkt in [10-ai-koppeling.md](10-ai-koppeling.md) | S |

## 10. Prioritering en releaseplanning

De eerste publieke versie (MVP) bevat alle Must-requirements uit fase 1 tot en met 3; Should en Could volgen per release op basis van feedback uit de pilots.

*Diagram: Back-end eerst; elke volgende fase start na een geslaagde pilot (roadmap · 4 fasen, 3 pilot-gates)*

Elke fase wordt eerst getest bij een of meer pilotclubs; pas na een geslaagde gate start de volgende fase breed. Data per mijlpaal leggen we vast zodra team, budget en pilotclubs bekend zijn.

**Volgorde binnen fase 2 en 3** (vastgesteld op 22 december 2026, uitgewerkt in de [roadmap](../roadmap.html)).

- **Fase 2, spoor A (de app):** schermen ontwerpen, fundament van de app, programma en selectie, opstelling, trainingen en aanwezigheid, wedstrijd achteraf invullen, speeltijd en spelersprofiel, teamdashboard.
- **Fase 2, spoor B (klaar voor echte gegevens), tegelijk met spoor A:** juridische teksten en jurist, privacy en beveiliging, productie live. Spoor B is geen voorwaarde voor Gate 2 (besluit van 24 december 2026), wel voor de eerste echte spelersgegevens.
- **Fase 3:** schermen ontwerpen, wedstrijd openen, offline werken, klok en doelpunten, wissels, kaarten en blessures, proef langs het veld.
- De Should- en Could-eisen van een fase zijn geen voorwaarde voor de gate en volgen op basis van de pilot.

**Gate 2** (vastgesteld op 24 december 2026, CA3 in [11-coach-app.md](11-coach-app.md)): een proef met een fictief team op de testomgeving, met drie coaches op een eigen tablet. Zie het [draaiboek](../pilot/gate-2.md).

Nog open: de invulling van Gate 3, met daarin wanneer coaches voor het eerst met hun eigen team werken.

**Prioriteringsregels.**

- **Must**: zonder deze functie is het platform niet bruikbaar of niet AVG-proof.
- **Should**: belangrijk voor adoptie, maar een tijdelijke workaround is mogelijk.
- **Could**: waardevol, maar uitstelbaar zonder schade voor de pilots.

## 11. Aannames, open vragen en besluiten

**Aannames.**

- De club is de klant en contractpartij; individuele coaches zonder club kunnen (nog) geen account aanmaken.
- Clubs hebben hun ledenadministratie in Sportlink; langshetveld.nl vervangt die niet.
- Coaches en trainers gebruiken hun eigen telefoon en tablet; er is geen apparaatbeheer nodig.
- Op sportparken is mobiele dekking wisselend; offline werking is daarom verplicht.

**Open vragen.**

- [ ] Prijzen per versie en de staffel per aantal teams; komt er naast de proefperiode ook een gratis instapversie?
- [ ] Mogen individuele coaches zelfstandig starten en later hun team aan een club koppelen?
- [ ] Welk beoordelingskader voor spelersontwikkeling gebruiken we als standaard (bijv. KNVB-leerlijn), en hoe vrij mogen clubs dat aanpassen?
- [ ] Vanaf welke leeftijd mogen spelers zelf inloggen, en wat zien ouders standaard?
- [ ] Welke PWA-beperkingen op iOS (pushmeldingen alleen na installatie op het beginscherm, opslaglimieten) accepteren we, en hoe vangen we ze op?
- [ ] Wie levert support en hoe snel, vooral in het weekend?

**Besluiten.**

| Datum | Besluit |
| --- | --- |
| 13 dec 2026 | Back-end en beheer gaan vóór de front-ends. |
| 13 dec 2026 | Tablet is de primaire werkplek voor beheer en uitgebreide coachfunctionaliteit; de telefoon richt zich op live registratie tijdens wedstrijden. |
| 13 dec 2026 | Geen Sportlink-koppeling in de eerste versie; dit valt buiten scope. |
| 13 dec 2026 | Tablet en telefoon worden gebouwd als Progressive Web App (PWA). |
| 13 dec 2026 | Statistieken worden voor alle leeftijdscategorieën vastgelegd, ook onder JO13. |
| 13 dec 2026 | Beheer gebeurt alleen in de beheermodule op tablet en computer; op de telefoon is geen beheer. |
| 13 dec 2026 | Coaches, trainers, assistenten en teammanagers werken alleen in de coach-app. |
| 13 dec 2026 | Nieuwe rol technisch coördinator, met als bereik de hele club of een of meer lichtingen; mag analyseren en spelers rangschikken. |
| 13 dec 2026 | Spelers zijn te importeren uit CSV of Excel. |
| 13 dec 2026 | Registratie van de VOG valt buiten scope. |
| 13 dec 2026 | Inloggen alleen met e-mail en wachtwoord. |
| 13 dec 2026 | Beheermodule licht en rustig, coach-app donker en game-achtig; maximaal drie clubkleuren, tekstkleur niet instelbaar. |
| 13 dec 2026 | Het platform komt in drie versies per club, later als betaald abonnement per club. Fase 1 richt dit volledig in, maar alle clubs krijgen dan nog alle functies. |
| 22 dec 2026 | Volgorde van de stappen binnen fase 2 en 3 vastgesteld, zie hoofdstuk 10 en de roadmap. |
| 22 dec 2026 | De externe beveiligingstest van het inlogdeel valt buiten scope en komt op zijn vroegst na fase 4. Hij is geen voorwaarde meer voor de pilot of productie; T2 en A8j zijn aangepast. Gevolg: productie start met echte gegevens zonder onafhankelijke toets van het inloggen. In plaats daarvan komt er in fase 2 een eigen controle van het inlogdeel, vóór productie (IC1 in `docs/backlog/fase-2.md`). |
| 23 dec 2026 | Een MCP-koppeling die binnen de club leest en bewerkt, uitgegeven door de clubbeheerder, hoort bij fase 1 en wordt gebouwd na Gate 1. Toegang gaat met één sleutel per club (M1). De uitwerking en de besluiten staan in [10-ai-koppeling.md](10-ai-koppeling.md). |
| 23 dec 2026 | De koppeling heet MCP-koppeling in plaats van AI-koppeling (M10). De jurist is akkoord met één sleutel per club (M1). |
| 23 dec 2026 | Gate 1 is gehaald. Een testgebruiker heeft op de testomgeving een fictieve club ingericht (v.v. Lindewaard, in plaats van De Waterkant; zie `docs/pilot/`). Er kwamen geen punten uit die nu opgelost moeten worden. De tijden en de hulp per opdracht zijn niet doorgegeven. |
| 24 dec 2026 | Gate 2 is een proef met een fictief team op de testomgeving: drie coaches, elk op een eigen tablet, zonder uitleg vooraf (CA3). Een pilot met het eigen team hoort niet bij de gate, tegen het advies in. Gevolg: spoor B (juridisch, privacy, productie) houdt Gate 2 niet op, en of coaches de app week na week blijven gebruiken is dan nog niet getest. Echte spelersgegevens komen pas na spoor B. |
