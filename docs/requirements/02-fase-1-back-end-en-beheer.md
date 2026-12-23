# Fase 1 – Back-end en beheer

Dec 13, 2026 · @Martijn Tack

## 1. Doel en afbakening

Na fase 1 kan een pilotclub zelfstandig haar seizoen, teams, spelers en staf inrichten in de beheermodule op tablet of computer, en staat de back-end klaar voor de coachfunctionaliteit van fase 2. Dit tabblad werkt de eisen uit tot op scherm-, veld- en rechtenniveau, zodat er direct ontwerpen (Claude Design) en bouwtickets van gemaakt kunnen worden.

**Wel in fase 1.**

- Inloggen, account activeren, wachtwoord vergeten en tweestapsverificatie
- Platformbeheer: clubs aanmaken, clubbeheerder uitnodigen, KNVB-standaarden voor spelvormen bijhouden, versie en abonnement per club vastleggen (4.12)
- Clubbeheer: gegevens, huisstijl, accommodaties en velden, spelvormen, lichtingen en instellingen
- Seizoenen, inclusief een nieuw seizoen voorbereiden door teams en spelers door te schuiven
- Teams, spelers en staf beheren, inclusief import van spelers (CSV of Excel) en staf per team in één keer; Analyse van bezetting en doorstroom voor de technisch coördinator
- Rollen, rechten, logboek, privacyverzoeken en bewaartermijnen
- De datalaag en API voor wedstrijden, trainingen en gebeurtenissen (zonder schermen)
- Een MCP-koppeling voor lezen en bewerken binnen de club, uitgegeven door de clubbeheerder (gebouwd na Gate 1: [10-ai-koppeling.md](10-ai-koppeling.md))

**Niet in fase 1** (volgt in fase 2 en 3): opstellingen, wedstrijd- en trainingsregistratie, evaluaties, dashboards in de coach-app en alle telefoonschermen.

**Hoe te lezen.** Hoofdstuk 2 tot en met 6 zijn de basis voor elk ontwerp: principes, navigatie, velden, rechten en flows. Hoofdstuk 7 beschrijft elk scherm met een vaste opbouw, zodat een schermspecificatie als losse ontwerpopdracht aan Claude Design kan worden meegegeven.

## 2. Ontwerpuitgangspunten

Elk ontwerp voor fase 1 volgt deze afspraken; ze gelden als vaste context bij iedere ontwerpopdracht in Claude Design.

### 2.1 Apparaat en layout

| Onderwerp | Afspraak |
| --- | --- |
| Apparaten | De beheermodule is alleen beschikbaar op tablet en computer |
| Tablet | 10 tot 13 inch; ontwerp op 1180 × 820 px (landschap) en controleer op 820 × 1180 px (portret). De indeling hangt af van de breedte van het venster, niet van het apparaat: vanaf 1100 px de landschapsindeling (lijst en detail naast elkaar, alle kolommen); van 700 tot 1100 px de portretindeling (detail en panelen als volledig scherm, tabellen met minder kolommen zoals in de portretschermen van Teams, Staf, Bezetting en Nieuw seizoen); onder 700 px de melding "Beheer werkt op tablet of computer" (S35) |
| Computer | Desktopbrowser vanaf 1280 px breed; ontwerp op 1440 × 900 px; het inhoudsgebied groeit mee tot maximaal 1280 px breed |
| Telefoon | Geen beheerschermen; op een telefoon toont de beheermodule de melding "Beheer werkt op tablet of computer" in de opmaak van S35 (zie TEL-OVR-03) |
| Paginaopbouw | Beheerband bovenaan (2.7), daaronder de bovenbalk; vaste verticale menubalk met de hoofdmenu's aan de linkerkant (hoofdstuk 3); inhoudsgebied rechts daarvan |
| Bovenbalk | Clublogo en clubnaam, contextwisselaar (bij meerdere clubs), seizoenkiezer |
| Submenu's | Als tabbladen bovenaan het inhoudsgebied, onder de paginatitel |
| Lijsten | Lijst-detailpatroon: in landschap lijst links (naast de menubalk) en detail rechts; in portret detail als volledig scherm |
| Primaire actie | Eén primaire knop per scherm, rechtsboven in het inhoudsgebied (bijv. "Team toevoegen") |
| Formulieren | Eén kolom, maximaal 640 px breed; label boven het veld; verplichte velden gemarkeerd met \* |

### 2.2 Visuele stijl

De stijl is geïnspireerd op [miguelrecio.es](https://miguelrecio.es): redactioneel en strak, met grote typografie, veel witruimte en dunne lijnen. We nemen het karakter over en vertalen het naar een werkapp; het ontwerp hoeft er niet exact op te lijken. Deze stijl geldt voor de beheerschermen. De coach- en telefoonschermen uit fase 2 en 3 krijgen een donkere, game-achtige uitstraling (algemeen tabblad, 8.1) met dezelfde lettertypes, clubkleuren en basiscomponenten; ontwerp de componenten daarom zo dat ze in een lichte én een donkere variant werken. De lettertypes, het logo, de kleuren en de eerste vaste componenten staan in het design system langshetveld.nl (https://claude.ai/artifact/6peTUuxRqF8tpn11chCVD3); dat is de bron voor alle schermen, de e-mails en de coach-app. Het standaardpalet (inkt, grasgroen, limoen) is vastgesteld. Het logo van langshetveld.nl is een woordmerk met een beeldmerk (een veld van bovenaf met een dikke lijn langs de zijkant), in een lichte en een donkere variant, met een app-icoon voor de PWA. Het logo staat op het inlogscherm, in de e-mails en op het beginscherm van tablet en telefoon; in de beheermodule en de coach-app staat het clublogo voorop.

| Onderdeel | Afspraak |
| --- | --- |
| Karakter | Redactioneel en sportief: grote, smalle koppen in hoofdletters, rustige basis, veel witruimte, lijnen in plaats van schaduwen |
| Achtergrond | Lichtgrijs "papier" (#EDEEF1); vlakken iets lichter (#F4F5F7) of donkerder (#DFE1E6). Vast, niet instelbaar |
| Tekstkleur | Bijna-zwart (#161618) op lichte vlakken, gebroken wit (#EDEEF1) op donkere of gekleurde vlakken; secundaire tekst #5B6074. Niet instelbaar door de club |
| Koppen | Barlow Condensed 800 (open licentie), in hoofdletters voor paginatitels, kerncijfers en teamnamen; paginatitel 48–64 px op tablet; nooit voor lopende tekst of formulieren |
| Broodtekst | Barlow 400, 500 en 600 (open licentie), 16–17 px, gewicht 400 en 500 |
| Labels en metadata | Monospace in hoofdletters, 12–13 px, lichte letterafstand (IBM Plex Mono 400 en 500, open licentie): navigatie-items, kolomkoppen, statuslabels, schermcodes en rugnummers |
| Vormen | Rechte of nauwelijks afgeronde hoeken (0–4 px); scheiding met lijnen van 1 px; geen schaduwen of kleurverlopen |
| Nummering | Genummerde stappen en secties (01, 02, 03) in monospace, onder meer in wizards |
| Beeld | Clublogo prominent in de bovenbalk; foto's van spelers (alleen met toestemming) en van staf in zwart-wit voor een rustig beeld |
| Beweging | Subtiele overgangen van 200–300 ms; de instelling "beperk beweging" van het apparaat wordt gevolgd |
| Donkere modus | Niet voor de beheermodule: beheer is altijd licht, zodat het verschil met de donkere coach-app direct zichtbaar is (zie 2.7) |

#### Clubkleuren

Elke club stelt maximaal drie eigen kleuren in; achtergrond, tekstkleur en statuskleuren blijven vast.

| Kleur | Gebruik in de interface | Standaard langshetveld.nl | Voorbeeldclub De Waterkant |
| --- | --- | --- | --- |
| Kleur 1 – primair | Primaire knoppen, actief menu-item, geselecteerd tabblad, accentwoord in een paginatitel | Inkt #222225 | Blauw #1E4FA0 |
| Kleur 2 – secundair | Menubalk links en beheerband, kopblok van team- en spelerpagina's, grote vlakken | Grasgroen #1F6B3A | Donkerblauw #0E2350 |
| Kleur 3 – accent | Markeringen, badges, kerncijfers op het dashboard, later grafieken | Limoen #C8F03C | Geel #F2C230 |

**Regels voor clubkleuren.**

- De tekstkleur op een clubkleur kiest het systeem automatisch: donker (#161618) of licht (#EDEEF1), welke het meeste contrast geeft. De club kan de tekstkleur niet instellen.
- Bij opslaan controleert het systeem of de tekst op elke clubkleur een contrast van minimaal 4,5:1 haalt (WCAG AA). Zo niet, dan krijgt de clubbeheerder een waarschuwing en wordt die kleur alleen voor lijnen en markeringen gebruikt.
- Statuskleuren zijn vast: groen (#1DB954, gelukt), oranje (#F29D38, aandacht), rood (#E5392E, fout). Een status wordt altijd met icoon én tekst getoond, zodat hij herkenbaar blijft als een clubkleur erop lijkt.
- Zonder ingestelde clubkleuren gebruikt de app het standaardpalet.
- Ontwerpen in Claude Design gebruiken de kleuren als variabelen (kleur-1, kleur-2, kleur-3). Lever elk scherm in minimaal twee varianten: het standaardpalet en De Waterkant.

### 2.3 Vaste componenten

Ontwerp deze componenten één keer en hergebruik ze op alle schermen: verticale menubalk links, beheerband, tabbladen voor submenu's, bovenbalk met seizoenkiezer, paginatitel met primaire knop, zoekveld met filters, tabel of lijst met sorteren, lijstitem met avatar en statuslabel, detailpaneel, formulierveld (tekst, keuzelijst, datum, schakelaar, kleur, bestand), statuslabel, lege staat met illustratie en actie, foutmelding in het veld, melding bovenin (toast), bevestigingsvenster, stappenwizard, uitnodigingsstatus, invoertabel (S24, S29), knop met keuzemenu ("Speler toevoegen ▾"), banner (seizoen, alleen-lezen, gearchiveerd), signaalstip, teller op een menu-item, avatar met initialen, filterknoppen, paneel van rechts, staafdiagram (Analyse).

**Iconen.** Beheermodule en coach-app gebruiken [Tabler Icons](https://tabler.io/icons) (open source, MIT-licentie): lijniconen met een lijndikte van 1,5 px, 24 px in de menubalk en 20 px in knoppen en lijsten. Het actieve menu-item krijgt de gevulde variant; heeft Tabler voor dat icoon geen gevulde variant, dan een lijndikte van 2 px. Iconen staan nooit zonder tekst, behalve in knoppen met een vaste betekenis (sluiten, meer, zoeken) die dan een tooltip en toegankelijke naam hebben.

| Menu-item | Icoon (voorstel, naam te controleren in Tabler) |
| --- | --- |
| Overzicht | home |
| Spelers | users |
| Teams | shirt-sport |
| Analyse | chart-bar |
| Seizoenen | calendar |
| Staf | user-star |
| Club | shield |
| Privacy en logboek | lock |
| Naar coach-app | ball-football |
| Profiel | user-circle |

### 2.4 Verplichte states per scherm

Elk scherm wordt ontworpen in deze toestanden, voor zover van toepassing:

1. **Gevuld**: met realistische voorbeelddata (zie het voorbeeld in 2.6).
2. **Leeg**: uitleg in één zin en de primaire actie (bijv. "Nog geen teams in dit seizoen. Voeg je eerste team toe.").
3. **Laden**: skeleton-weergave, geen draaiend icoon over het hele scherm.
4. **Fout**: melding wat er misging en wat de gebruiker kan doen; ingevulde gegevens blijven staan.
5. **Geen rechten**: het scherm of de knop is niet zichtbaar; bij een directe link verschijnt Geen toegang (S35). Variant Niet in deze versie: de functie zit niet in de versie van de club (4.12). In fase 1 komt dit niet voor, omdat alle clubs Topklasse hebben, maar ontwerp het wel één keer als component: een vergrendeld menu-item of een kaart met een slot-icoon, de naam van de versie waarin de functie wel zit en de tekst "Vraag je clubbeheerder" (voor de clubbeheerder: "Neem contact op met langshetveld.nl"). Het vergrendelde menu-item blijft zichtbaar; een tik opent het scherm met de slotkaart en de knop "Neem contact op met langshetveld.nl", nooit Geen toegang (S35).
6. **Bevestiging**: toast na opslaan ("Team opgeslagen"), verdwijnt na 4 seconden.
7. **Onopgeslagen wijzigingen**: waarschuwing bij weggaan uit een gewijzigd formulier.
8. **Gewijzigd door een ander**: bij opslaan blijkt dat iemand anders het object intussen heeft gewijzigd; melding "Iemand anders heeft dit intussen gewijzigd" met de actuele gegevens, de eigen invoer blijft staan en kan opnieuw worden opgeslagen (besluit B5, API).

### 2.5 Tekst en terminologie

Alle teksten zijn Nederlands, informeel ("je"), kort en zonder jargon. Gebruik overal dezelfde termen:

| Term in de app | Betekenis | Niet gebruiken |
| --- | --- | --- |
| Club | De vereniging die het platform gebruikt | Vereniging, organisatie |
| Seizoen | Periode van 1 juli tot 30 juni | Jaar, competitiejaar |
| Team | Een elftal of jeugdteam in één seizoen | Elftal, ploeg |
| Speler | Iemand die in een team speelt | Lid, sporter |
| Staf | Coaches, trainers, assistenten en teammanagers | Begeleiding, kader |
| Coach | Hoofdverantwoordelijke van een team | Hoofdtrainer |
| Clubbeheerder | Beheert de club in langshetveld.nl | Admin |
| Archiveren | Verbergen, gegevens blijven bewaard | Verwijderen (alleen gebruiken als gegevens echt weg zijn) |
| Beheermodule | Het deel voor clubbeheer op tablet en computer | Back-end, admin |
| Coach-app | Het deel voor coaches en trainers (fase 2 en 3) | Front-end, app |
| Overzicht | Startscherm van de beheermodule | Dashboard, clubdashboard |
| Logboek | Lijst van alle wijzigingen en inzage (technisch: audit-log) | Audit-log, log |
| Leeftijdscategorie | Categorie plus leeftijdsklasse, bijv. JO11; de leeftijdsklasse alleen heet O11 | Leeftijdsgroep |
| Lichting | Een groep categorieën die de club zelf samenstelt (4.11) | Jaargang (voor een geboortejaar) |

### 2.6 Voorbeelddata voor ontwerpen

Gebruik een fictieve club, zodat ontwerpen herkenbaar zijn: **v.v. De Waterkant** uit Riverdam, clubkleuren blauw (#1E4FA0), donkerblauw (#0E2350) en geel (#F2C230), seizoen 2026-2027, 18 teams (o.a. JO8-1, JO11-2, MO13-1, JO17-1, Heren 1, Vrouwen 1, Heren 35+ 1), 320 spelers (306 vast in een team en 14 zonder team) en 45 stafleden. Gebruik verzonnen namen en geen foto's van echte personen. Alle getallen van De Waterkant zijn voorbeeldgetallen: ze zijn alleen onderling kloppend gemaakt, zodat de schermen geloofwaardig zijn. Er mogen geen conclusies uit worden getrokken over echte clubs, teamgroottes, doorstroom of opkomst. De Waterkant is ook de (fictieve) pilotclub van fase 1, met Kees Bakker als eerste clubbeheerder en contactpersoon.

### 2.7 Herkenbaarheid van de beheermodule

Een gebruiker ziet op elk moment, zonder te lezen, dat hij in de beheermodule zit en niet in de coach-app. Het verschil zit in kleur, opbouw en een vaste markering, en wordt in elk ontwerp toegepast.

| ID | Kenmerk | Beheermodule | Coach-app (fase 2 en 3) | Prio |
| --- | --- | --- | --- | --- |
| BEH-ID-01 | Basiskleur | Altijd licht: papier (#EDEEF1) met donkere tekst; geen donkere modus | Altijd donker: inkt (#161618) met lichte tekst; lichte modus alleen voor live registratie in fel zonlicht | M |
| BEH-ID-02 | Beheerband | Vaste band van 32 px bovenaan elk scherm in kleur 2 met de tekst "BEHEER · \[clubnaam\]" in monospace hoofdletters | Geen band | M |
| BEH-ID-03 | Navigatie | Vaste verticale menubalk aan de linkerkant met de hoofdmenu's (hoofdstuk 3) | Tegelmenu en tabbalk; nooit een verticale menubalk | M |
| BEH-ID-04 | Opbouw | Lijsten, tabellen en formulieren; zakelijk en compact | Kaarten, veld en tegels; visueel en ruim | M |
| BEH-ID-05 | Wisselen | Knop "Naar coach-app" onderaan de menubalk, alleen voor wie ook een teamrol heeft | Knop "Naar beheer" in het profielmenu, alleen voor wie een beheerrol heeft | M |
| BEH-ID-06 | Overgang | Bij wisselen een korte overgang van licht naar donker (of omgekeerd), maximaal 400 ms; de instelling "beperk beweging" geeft een directe wissel |  | S |
| BEH-ID-07 | Adres en titel | Adres begint met /beheer/; browsertitel "Beheer · \[clubnaam\] · langshetveld.nl" | Adres zonder /beheer/; titel "\[teamnaam\] · langshetveld.nl" | M |
| BEH-ID-08 | Startpunt | Clubbeheerder en technisch coördinator starten in de beheermodule | Coaches, trainers en teammanagers starten in de coach-app | M |

**Platformbeheer.** De platformbeheerder werkt in de beheermodule, maar in een eigen, afgeschermde omgeving en niet in die van een club.

- **BEH-ID-09** (M) De beheerband toont "PLATFORMBEHEER" in een vaste, neutrale kleur (inkt #161618 met lichte tekst), nooit in een clubkleur. Zo is direct zichtbaar dat de gebruiker niet in een club werkt.
- **BEH-ID-10** (M) De platformbeheerder heeft een eigen menubalk met alleen Clubs (P01, P02), KNVB-standaarden (P03) en Profiel, en ziet geen teams, spelers of staf van clubs (hoofdstuk 5).
- **BEH-ID-11** (M) Wie zowel platformbeheerder als clubbeheerder is, wisselt via de contextkeuze (S05) tussen platformbeheer en de club, zoals tussen clubs; beide omgevingen zijn nooit tegelijk open in hetzelfde tabblad.

**Staf zonder clubrol.** Coaches, trainers en teammanagers werken alleen in de coach-app, nooit in de beheermodule.

- **BEH-ID-12** (M) Wie geen clubrol heeft (clubbeheerder of technisch coördinator), heeft geen toegang tot de beheermodule en ziet de knop "Naar beheer" niet. Een directe link naar /beheer/ toont Geen toegang tot de beheermodule (S35).
- **BEH-ID-13** (M) De rechten van coaches, trainers en teammanagers uit hoofdstuk 5 gelden in de coach-app (vanaf fase 2), via dezelfde API.
- **BEH-ID-14** (M) Zolang de coach-app er niet is (fase 1), kan uitgenodigde staf het account wel activeren. Na inloggen verschijnt dan het wachtscherm staf (S33).

Gedeeld blijven: lettertypes, clubkleuren, iconen en basiscomponenten (knoppen, velden, meldingen), elk in een lichte en een donkere variant. Zo voelt het als één product met twee duidelijk verschillende werkplekken.

**Voor Claude Design.** Toon op elk beheerscherm de beheerband (BEH-ID-02). Ontwerp daarnaast één keer het wisselmoment: de knop "Naar coach-app" in de beheermodule en de knop "Naar beheer" in de coach-app, met een voor- en na-scherm.

## 3. Navigatie en hoofdmenu's

De beheermodule heeft een vaste verticale menubalk aan de linkerkant met acht hoofdmenu's; submenu's staan als tabbladen bovenaan het inhoudsgebied.

*Diagram: Hoofdmenu staat in een vaste balk links; submenu als tabbladen (schets beheerscherm · menubalk links met 8 hoofdmenu's)*

### 3.1 Hoofdmenu's

| Nr. | Hoofdmenu | Submenu's (tabbladen) | Schermen | Zichtbaar voor |
| --- | --- | --- | --- | --- |
| 01 | Overzicht | Geen | S06 | Clubbeheerder, technisch coördinator |
| 02 | Spelers | Alle spelers · Zonder team · Vertrokken · Importeren | S14, S15, S16, S17, S24 | Clubbeheerder, technisch coördinator |
| 03 | Teams | Alle teams · Gearchiveerd | S11, S12, S13, S25 | Clubbeheerder, technisch coördinator |
| 04 | Analyse | Bezetting · Doorstroom · Ranglijst · Speeltijd · Aanwezigheid · Resultaten · Ontwikkeling | S28 | Clubbeheerder, technisch coördinator |
| 05 | Seizoenen | Geen | S09, S10 | Clubbeheerder |
| 06 | Staf | Alle staf · Uitnodigingen | S18, S19, S20, S29 | Clubbeheerder, technisch coördinator |
| 07 | Club | Clubgegevens · Huisstijl · Accommodaties · Spelvormen · Lichtingen · Instellingen · MCP-koppeling | S07, S30, S08, S26, S27, S31, S36 | Clubbeheerder; technisch coördinator alleen Spelvormen en Lichtingen (inzien) |
| 08 | Privacy en logboek | Logboek · Privacyverzoeken · Bewaartermijnen | S22, S23, S32 | Clubbeheerder |

Onderaan de menubalk staan, gescheiden door een lijn, twee vaste items: **Naar coach-app** (alleen voor wie ook een teamrol heeft) en **Profiel** (S21, met uitloggen).

### 3.2 Gedrag van de menubalk

- Vaste breedte van 104 px op tablet en computer; per item een icoon van 24 px met het label eronder in monospace hoofdletters (12 px).
- Aanraakvlak per item minimaal 64 × 56 px.
- Het actieve hoofdmenu is gemarkeerd met een vlak in kleur 1 en een streep van 4 px aan de linkerrand van het item.
- Een rol ziet alleen de hoofdmenu's waar hij rechten voor heeft (hoofdstuk 5); coaches, trainers en teammanagers zien de beheermodule niet (BEH-ID-12).
- Een teller op het icoon toont openstaande punten: aantal signalen bij Overzicht, aantal verlopen uitnodigingen bij Staf (Could).
- Een platformbeheerder ziet een eigen menubalk met alleen Clubs (P01), KNVB-standaarden (P03) en Profiel, onder de beheerband "PLATFORMBEHEER" (BEH-ID-09 tot en met 11).

## 4. Gegevenswoordenboek

Deze velden bepalen de formulieren en lijsten in de ontwerpen en het datamodel van de back-end. Alle objecten krijgen daarnaast technische velden (ID, aangemaakt op/door, gewijzigd op/door) die niet in de interface staan.

### 4.1 Club

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Naam | Tekst, max. 80 | Ja | Uniek op het platform | v.v. De Waterkant |
| Korte naam | Tekst, max. 20 | Nee | Voor smalle weergaven | Waterkant |
| Plaats | Tekst, max. 60 | Ja |  | Riverdam |
| Logo | Afbeelding (PNG, JPG, SVG) | Nee | Max. 2 MB, vierkant bijgesneden |  |
| Clubkleuren | Maximaal 3 kleuren (hex): kleur 1, 2 en 3 | Nee | Kleurkiezer per kleur met contrastcontrole (zie 2.2); tekstkleur niet instelbaar | #1E4FA0, #0E2350, #F2C230 |
| KNVB-relatiecode | Tekst | Nee | Alleen opslag, geen koppeling | BBKV12X |
| Status | Keuze: actief, gearchiveerd | Ja | Standaard actief | Actief |

### 4.2 Clubinstellingen

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Spelvormen per categorie | Tabel per seizoen, zie 4.10 | Ja | Voorgevuld met de KNVB-standaard; per regel aan te passen via Club › Spelvormen (S26) | O11: 8-tegen-8, 2 × 30 min |
| Bewaartermijn na vertrek speler | Keuze: 1, 2 of 3 seizoenen | Ja | Standaard 2 | 2 seizoenen |
| Evaluaties zichtbaar voor | Meerkeuze uit rollen | Ja | Standaard coach en technisch coördinator | Coach, technisch coördinator |
| Profielfoto's van spelers toestaan | Schakelaar | Ja | Standaard uit | Uit |
| Tweestapsverificatie verplicht voor staf | Schakelaar | Ja | Voor clubbeheerders altijd verplicht | Uit |

### 4.3 Accommodatie en veld

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Accommodatienaam | Tekst, max. 60 | Ja |  | Sportpark De Kade |
| Veldnaam | Tekst, max. 30 | Ja | Uniek binnen accommodatie | Veld 2 |
| Ondergrond | Keuze: kunstgras, natuurgras | Ja |  | Kunstgras |
| Afmeting | Keuze: heel veld, half veld, kwart veld | Ja |  | Heel veld |
| Adres | Straat, huisnummer, postcode, plaats | Nee | Per accommodatie; later ook voor de routebeschrijving in de coach-app | Kadeweg 12, Riverdam |
| Verlichting | Ja of nee | Ja | Per veld | Ja |
| Opdeling | Keuze: niet, 2 helften, 4 kwarten | Ja | Per veld; deelvelden krijgen automatisch een letter (2A, 2B, …) en zijn apart te kiezen bij trainingen | 2 helften |
| Plek op plattegrond | Positie en draaiing | Nee | Ingesteld door slepen op de plattegrond (S08) |  |
| Achtergrond plattegrond | Afbeelding (PNG of JPG), max. 5 MB | Nee | Per accommodatie, bijv. een luchtfoto of tekening van het sportpark |  |

### 4.4 Seizoen

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Naam | Tekst | Ja | Automatisch uit datums, aanpasbaar | 2026-2027 |
| Startdatum | Datum | Ja | Standaard 1 juli | 1-7-2026 |
| Einddatum | Datum | Ja | Na startdatum, standaard 30 juni | 30-6-2027 |
| Status | Keuze: in voorbereiding, actief, afgesloten | Ja | Per club maximaal één actief seizoen | Actief |

### 4.5 Team

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Naam | Automatisch | n.v.t. | Samengesteld uit categorie, leeftijdsklasse en volgnummer (zie de naamgeving hieronder); niet vrij te wijzigen; uniek binnen club en seizoen | JO11-2 |
| Categorie | Keuze: JO, MO, Heren, Vrouwen, G, plus de veteranencategorieën die de club zelf heeft toegevoegd (4.10) | Ja |  | JO |
| Leeftijdsklasse | Keuze: 7 t/m 19 | Bij JO en MO |  | 11 |
| Volgnummer | Getal 1–20 | Ja | Standaard het eerstvolgende vrije nummer binnen categorie en leeftijdsklasse in het seizoen; aanpasbaar zolang uniek | 2 |
| Spelvorm | Keuze: 4-, 6-, 8-, 9- of 11-tegen-… | Ja | Automatisch overgenomen uit de spelvorm van de categorie (4.10); per team aan te passen, het team krijgt dan het label Afwijkend | 8-tegen-8 |
| Wedstrijdduur | Minuten en periodes | Ja | Automatisch overgenomen uit 4.10 (periodes, minuten, time-out, wisselen, veldafmeting); per team aan te passen | 2 × 30 min |
| Niveau | Tekst, max. 30 | Nee | Vrij in te vullen | 3e klasse |
| Vaste trainingen | Lijst van dag, begintijd, eindtijd, veld | Nee | Max. 5; in te stellen na aanmaken, in het teamdetail | Di en do 17:30–18:45, Veld 2 |
| Status | Keuze: actief, gearchiveerd | Ja |  | Actief |

**Naamgeving van teams.**

| Categorie | Opbouw | Voorbeeld |
| --- | --- | --- |
| JO en MO | Categorie, leeftijdsklasse, streepje, volgnummer | JO11-2, MO13-1 |
| Heren en Vrouwen | Categorie, spatie, volgnummer | Heren 1, Vrouwen 2 |
| Veteranen | Eigen categorienaam van de club, spatie, volgnummer | Heren 35+ 1 |
| G-team | G, volgnummer | G1 |

Bij het doorschuiven naar een nieuw seizoen (flow 6.4) verandert de naam automatisch mee met de leeftijdsklasse: JO11-2 wordt JO12-2. De leeftijdsklasse van een speler volgt uit zijn geboortejaar, met het begin van het seizoen als peildatum: leeftijdsklasse = startjaar van het seizoen − geboortejaar + 1. Voorbeeld: geboren in 2016, seizoen 2026-2027 geeft O11 (JO11 of MO11).

### 4.6 Speler

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Voornaam | Tekst, max. 40 | Ja |  | Daan |
| Tussenvoegsel | Tekst, max. 15 | Nee |  | van der |
| Achternaam | Tekst, max. 60 | Ja |  | Berg |
| Geboortejaar | Jaartal | Ja | Tussen 1940 en huidig jaar | 2016 |
| Geslacht | Keuze: jongen/man, meisje/vrouw, anders | Nee | Alleen nodig voor teamindeling | Jongen/man |
| KNVB-relatienummer | Tekst | Nee | Uniek binnen club; sleutel bij CSV-import | ABC1234 |
| Rugnummer | Getal 1–99 | Nee | Per teamlidmaatschap, uniek binnen team | 7 |
| Voorkeursvoet | Keuze: links, rechts, beide | Nee |  | Rechts |
| Voorkeursposities | Meerkeuze: keeper, verdediger, middenvelder, aanvaller | Nee |  | Middenvelder |
| Beschikbaarheid | Keuze: beschikbaar, geblesseerd, geschorst, afwezig + periode | Ja | Standaard beschikbaar; geen toelichting op medische gronden | Geblesseerd t/m 20-12 |
| Contactpersoon of noodcontact | Naam, e-mail, telefoon, relatie. Bij een minderjarige speler een contactpersoon (ouder of verzorger); bij een volwassen speler een noodcontact, die alleen bij nood wordt gebeld (bijv. partner). Volwassen = 18 of ouder op de peildatum: startjaar van het seizoen − geboortejaar ≥ 18 | Nee | Max. 2, voor alle leeftijden; het label volgt de leeftijd (besluit D5, datamodel) |  |
| Toestemming foto | Ja/nee + datum + vastgelegd door | Nee | Alleen tonen als profielfoto's zijn toegestaan | Ja, 1-9-2026 |
| Status | Keuze: actief, vertrokken | Ja | Vertrokken start de bewaartermijn | Actief |
| Profielfoto | Afbeelding (PNG of JPG), max. 2 MB, vierkant bijgesneden | Nee | Alleen als de club profielfoto's van spelers toestaat én er toestemming is vastgelegd; getoond in zwart-wit |  |

### 4.7 Teamlidmaatschap

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Speler | Verwijzing | Ja |  | Daan van der Berg |
| Team | Verwijzing | Ja | Binnen hetzelfde seizoen | JO11-2 |
| Type | Keuze: vaste selectie, invaller | Ja | Een speler heeft per seizoen maximaal één vaste selectie | Vaste selectie |
| Rugnummer | Getal 1–99 | Nee | Uniek binnen het team | 7 |

### 4.8 Staflid en stafrol

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Voornaam, achternaam | Tekst | Ja |  | Sanne de Vries |
| E-mailadres | E-mail | Ja | Uniek op het platform; inlognaam | sanne@voorbeeld.nl |
| Telefoon | Telefoonnummer | Nee | Alleen zichtbaar voor staf van dezelfde club | 06-12345678 |
| Diploma's | Meerkeuze + vrije tekst | Nee | Bijv. Pupillentrainer, UEFA C | UEFA C |
| Rol per team | Keuze: coach, trainer, assistent, teammanager | Ja | Meerdere rollen bij meerdere teams mogelijk | Coach JO11-2 |
| Clubrol | Keuze: clubbeheerder, technisch coördinator, geen; bij technisch coördinator ook het bereik: hele club of één of meer lichtingen (4.11) | Ja | Standaard geen | Geen |
| Profielfoto | Afbeelding (PNG of JPG), max. 2 MB, vierkant bijgesneden | Nee | Te uploaden door het staflid zelf (S02, S21) of door de clubbeheerder (S19); zichtbaar voor de staf van de club; zonder foto worden initialen getoond. Staat los van de clubinstelling voor spelersfoto's | Foto of SV |

### 4.9 Uitnodiging

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| E-mailadres | E-mail | Ja |  | sanne@voorbeeld.nl |
| Rollen | Clubrol en/of rollen per team | Ja | Minimaal één rol | Coach JO11-2 |
| Status | Keuze: gepland, verstuurd, geaccepteerd, verlopen, ingetrokken | Ja | Verloopt na 14 dagen; gepland = wacht op activeren van een seizoen in voorbereiding (besluit D2, datamodel) | Verstuurd |
| Verstuurd op, door | Datum, staflid | Ja |  | 13-12-2026, Martijn Tack |

### 4.10 Spelvorm per categorie

De spelvorm per categorie bepaalt automatisch hoe een nieuw team wordt ingesteld. Elke club heeft per seizoen een eigen set, gebaseerd op de KNVB-standaard die de platformbeheerder bijhoudt (P03).

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Seizoen | Verwijzing | Ja | Bij een nieuw seizoen gekopieerd uit het vorige | 2026-2027 |
| Categorie | O7 t/m O19 (geldt voor JO en MO), Heren, Vrouwen, G, of een eigen veteranencategorie | Ja | Veteranencategorieën voegt de club zelf toe met een eigen naam (max. 20 tekens, uniek); archiveren kan niet zolang er actieve teams in zitten | O11 |
| Spelvorm | Keuze: 4-, 6-, 8-, 9- of 11-tegen-… | Ja |  | 8-tegen-8 |
| Spelers op het veld | Getal, inclusief keeper | Ja | Afgeleid van de spelvorm | 8 |
| Periodes | Keuze: 1, 2 of 4 | Ja |  | 2 |
| Minuten per periode | Getal 5–45 | Ja |  | 30 |
| Time-out halverwege een periode | Ja of nee | Ja |  | Ja |
| Wisselen | Keuze: doorlopend onbeperkt, of maximaal aantal wissels | Ja |  | Doorlopend |
| Veldafmeting | Keuze: kwart, half of heel veld | Ja |  | Half veld |
| Bron | KNVB-standaard of Aangepast door club | Automatisch | Regels die de club wijzigt, krijgen het label Aangepast | KNVB-standaard |

**Standaardwaarden (voorstel, op basis van KNVB-infographics).** De platformbeheerder controleert deze waarden elk seizoen; regels met "nog te controleren" moeten vóór de livegang worden aangevuld.

| Categorie | Spelvorm | Speeltijd | Veld | Bron |
| --- | --- | --- | --- | --- |
| O8, O9 | 6-tegen-6 | 2 × 20 min, time-out halverwege elke helft | Kwart veld | [KNVB 6 tegen 6](https://redactie-4.knvb.nl/downloads/sites/bestand/knvb/12343/infographic-6-tegen-6) |
| O10 | 6-tegen-6 | 2 × 25 min, time-out halverwege elke helft | Kwart veld | [KNVB 6 tegen 6](https://redactie-4.knvb.nl/downloads/sites/bestand/knvb/12343/infographic-6-tegen-6) |
| O11, O12 | 8-tegen-8 | 2 × 30 min, time-out halverwege elke helft | Half veld | [KNVB 8 tegen 8](https://www.knvb.nl/downloads/bestand/14647/infographic-8-tegen-8) |
| O13 | 11-tegen-11 (9-tegen-9 in de pilot bekercompetitie divisie 1 en 2) | Nog te controleren | Heel veld | [KNVB pilot O13](https://www.knvb.nl/node/70713) |
| O14 | 11-tegen-11 | 2 × 35 min (categorie A) | Heel veld | [KNVB O14 11 tegen 11](https://www.knvb.nl/downloads/sites/bestand/knvb/30091/infographic-wedstrijdvorm-o14-cata-11x11) |
| G (senioren) | Nog te controleren | 2 × 30 min, time-out halverwege elke helft | Nog te controleren | [KNVB G-voetbal senioren](https://www.knvb.nl/downloads/sites/bestand/knvb/28873/infographic-passend-voetbal-senioren) |
| O7, O15 t/m O19, Heren, Vrouwen | Nog te controleren | Nog te controleren | Nog te controleren |  |

### 4.11 Lichting

Een lichting is een groep categorieën die de club zelf samenstelt, bijvoorbeeld Onderbouw of Senioren. Een technisch coördinator krijgt een of meer lichtingen als bereik en ziet dan alle teams en spelers daarbinnen. Omdat een lichting uit categorieën bestaat, schuiven spelers bij een nieuw seizoen vanzelf mee.

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Naam | Tekst, max. 30 | Ja | Uniek binnen de club | Onderbouw |
| Categorieën | Meerkeuze: JO en MO per leeftijdsklasse, Heren, Vrouwen, G, eigen veteranencategorieën | Ja | Minimaal één; een categorie mag in meer lichtingen zitten (bijv. Onderbouw en Hele jeugd) | JO8 t/m JO12, MO8 t/m MO12 |
| Status | Keuze: actief, gearchiveerd | Ja | Archiveren kan niet zolang een technisch coördinator alleen deze lichting als bereik heeft | Actief |

Bij een nieuwe club staan drie lichtingen klaar, die de clubbeheerder kan aanpassen: Onderbouw (O7 t/m O12), Bovenbouw (O13 t/m O19) en Senioren (Heren, Vrouwen, G en veteranen).

### 4.12 Abonnement

Elke club heeft één abonnement met een versie (Aftrap, Selectie of Topklasse, zie algemeen tabblad, hoofdstuk 2). Betaalde abonnementen worden pas later ingevoerd, maar het datamodel, de controles en de schermvelden worden in fase 1 al gebouwd. In fase 1 krijgen alle clubs Topklasse met status Pilot, zodat er nog niets vergrendeld is.

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Versie | Keuze: Aftrap, Selectie, Topklasse | Ja | In fase 1 standaard Topklasse | Topklasse |
| Status | Keuze: Pilot, Proef, Actief, Opgezegd, Verlopen | Ja | Pilot en Proef geven alle functies van Topklasse; bij Verlopen wordt de club na 30 dagen alleen-lezen | Pilot |
| Ingangsdatum | Datum | Ja | Standaard de datum van aanmaken van de club | 01-09-2026 |
| Einddatum | Datum | Nee | Verplicht bij Proef en Opgezegd; leeg bij Pilot | 30-06-2027 |
| Uitzonderingen | Lijst van functies, per functie Volgens versie (standaard), Aan of Uit | Nee | Alleen door de platformbeheerder, met reden; gaan voor op de versie | Analyse aan |
| Notitie | Tekst, max. 500 | Nee | Alleen zichtbaar voor platformbeheer | Pilot tot einde seizoen |
| Aantal actieve teams | Getal, berekend | – | Grondslag voor de prijs; niet in te voeren | 18 |

**Functiecatalogus.** Welke functies bij een versie horen, staat niet in de code maar in een centrale functiecatalogus. Elke functie heeft een vaste code (bijv. huisstijl.kleuren, rol.technisch-coordinator, analyse, live.samen-registreren) en staat per versie aan of uit, volgens de tabel Versies van het platform in het algemene tabblad. De catalogus kan ook limieten per versie bevatten (bijv. opslag voor foto's); in het voorstel zijn er geen. In fase 1 wordt de catalogus beheerd als configuratie, zonder scherm.

Elke wijziging van versie, status of uitzondering komt met datum, wie en reden in het logboek. Privacy- en beveiligingsfuncties (toestemmingen, logboek, bewaartermijnen, inzage- en verwijderverzoeken, tweestapsverificatie) zitten in elke versie en zijn nooit uit te zetten.

### 4.13 MCP-koppeling en voorstellen

Alleen in de versie Topklasse (functie `koppeling.ai`). De volledige uitwerking staat in [10-ai-koppeling.md](10-ai-koppeling.md).

| Veld | Type | Verplicht | Regels | Voorbeeld |
| --- | --- | --- | --- | --- |
| Niveau | Keuze: Lezen, Lezen en bewerken | Ja | Standaard Lezen; een hoger niveau vraagt een nieuwe sleutel | Lezen |
| Geldigheid | Keuze: 30, 90, 180 dagen of 1 jaar | Ja | Standaard 90 dagen | 90 dagen |
| Clubsleutel | Tekst | – | Eén per club; alleen direct na het maken te zien en niet leesbaar opgeslagen | – |
| Voorstel: status | Keuze: Open, Goedgekeurd, Afgewezen, Vervallen | Ja | Vervalt na 7 dagen | Open |
| Voorstel: inhoud | Lijst van wijzigingen | Ja | Hoogstens 100; gewist 30 dagen na afhandelen of vervallen | 8 spelers in een team zetten |

## 5. Rechtenmatrix

De matrix bepaalt welke menu-items, knoppen en velden per rol zichtbaar zijn; wat een rol niet mag, ziet die rol niet. "Eigen team" betekent: teams waaraan het staflid in het geselecteerde seizoen een rol heeft. "Binnen bereik" betekent: de lichting(en) van de technisch coördinator, of de hele club (4.11).

| Actie | Platform­beheerder | Club­beheerder | Technisch coördinator | Coach | Trainer / assistent | Team­manager |
| --- | --- | --- | --- | --- | --- | --- |
| Club aanmaken, archiveren | Ja | Nee | Nee | Nee | Nee | Nee |
| Eerste clubbeheerder uitnodigen | Ja | Nee | Nee | Nee | Nee | Nee |
| KNVB-standaarden beheren (P03) | Ja | Nee | Nee | Nee | Nee | Nee |
| Clubgegevens, huisstijl en instellingen wijzigen | Nee | Ja | Nee | Nee | Nee | Nee |
| Accommodaties en velden beheren | Nee | Ja | Nee | Nee | Nee | Nee |
| Spelvormen en lichtingen | Nee | Beheren | Inzien | Nee | Nee | Nee |
| Seizoenen voorbereiden en activeren | Nee | Ja | Nee | Nee | Nee | Nee |
| Teams aanmaken, wijzigen, archiveren | Nee | Ja | Nee | Nee | Nee | Nee |
| Teams en selecties bekijken | Nee | Alle | Binnen bereik | Eigen team | Eigen team | Eigen team |
| Speler aanmaken | Nee | Ja | Binnen bereik | Eigen team | Nee | Nee |
| Spelergegevens wijzigen | Nee | Ja | Binnen bereik | Eigen team | Nee | Nee |
| Spelers aan teams koppelen of verplaatsen | Nee | Ja | Binnen bereik | Nee | Nee | Nee |
| Beschikbaarheid speler wijzigen | Nee | Ja | Binnen bereik | Eigen team | Eigen team | Eigen team |
| Contactpersonen en noodcontacten inzien | Nee | Ja | Binnen bereik | Eigen team | Eigen team | Eigen team |
| Spelers importeren (CSV of Excel) | Nee | Ja | Nee | Nee | Nee | Nee |
| Speler op vertrokken zetten | Nee | Ja | Nee | Nee | Nee | Nee |
| Staf uitnodigen en rollen toekennen | Nee | Ja | Nee | Nee | Nee | Nee |
| Staflijst bekijken | Nee | Ja | Binnen bereik | Eigen team | Eigen team | Eigen team |
| Analyse en ranglijsten | Nee | Hele club | Binnen bereik | Nee | Nee | Nee |
| Logboek inzien | Op supportverzoek | Ja | Nee | Nee | Nee | Nee |
| Privacyverzoeken en bewaartermijnen | Nee | Ja | Nee | Nee | Nee | Nee |
| MCP-koppeling beheren en voorstellen beoordelen (S36, S37) | Nee | Ja | Nee | Nee | Nee | Nee |
| Eigen profiel en wachtwoord wijzigen | Ja | Ja | Ja | Ja | Ja | Ja |

De rechten gelden per club: wie in club A clubbeheerder is en in club B coach, heeft in club B alleen coachrechten. De back-end controleert elk verzoek op deze matrix; verbergen in de interface is nooit de enige beveiliging.

De kolommen Coach, Trainer / assistent en Teammanager gelden in de coach-app (vanaf fase 2). In de beheermodule werken alleen de clubbeheerder en de technisch coördinator (BEH-ID-12).

Een technisch coördinator heeft geen eigen team. Zijn rechten gelden voor zijn bereik: de hele club, of alleen de teams en spelers in zijn lichting(en) (4.11). Dat bereik geldt overal in de beheermodule, ook in zoekresultaten, filters, exports en Analyse.

De clubsleutel van de MCP-koppeling is geen rol. Hij heeft een eigen, vaste lijst van handelingen, die kleiner is dan wat een clubbeheerder mag ([10-ai-koppeling.md](10-ai-koppeling.md), hoofdstuk 5).

**Versie van de club.** Bovenop deze matrix geldt de versie van de club (4.12): een functie die niet in de versie zit, is voor geen enkele rol beschikbaar en toont de state Niet in deze versie (2.4). Alleen de platformbeheerder wijzigt versie, status en uitzonderingen; de clubbeheerder ziet ze alleen (S07).

## 6. Kernflows

Vier flows bepalen of een pilotclub zelfstandig kan starten. De schermcodes (S01, P01, …) verwijzen naar hoofdstuk 7.

### 6.1 Een club starten

1. Platformbeheerder maakt de club aan met naam en plaats (P02) en vult het e-mailadres van de eerste clubbeheerder in. Het systeem maakt direct het lopende seizoen aan, met status Actief.
2. De clubbeheerder ontvangt een uitnodigingsmail en activeert het account: wachtwoord kiezen en tweestapsverificatie instellen (S02, S04).
3. Bij de eerste keer inloggen opent een welkomstchecklist op Overzicht (S06) met vier stappen: clubgegevens en huisstijl aanvullen, teams toevoegen (team voor team via S13), spelers toevoegen, staf uitnodigen.
4. Elke afgeronde stap krijgt een vinkje; de checklist verdwijnt als alle stappen klaar zijn of de clubbeheerder hem sluit.

### 6.2 Staf uitnodigen

1. Clubbeheerder kiest "Staf uitnodigen" (S20), vult e-mailadres en naam in en kiest één of meer rollen (bijv. coach JO11-2, trainer JO11-2).
2. Het systeem controleert of het e-mailadres al een account heeft:
   - Nieuw account: uitnodigingsmail met activatielink, geldig 14 dagen.
   - Bestaand account: de rollen worden toegevoegd en de persoon krijgt een e-mail met een melding; activeren is niet nodig.
3. In het stafoverzicht (S18) staat de uitnodiging met status Verstuurd. De clubbeheerder kan hem opnieuw versturen of intrekken.
4. Na activatie wordt de status Geaccepteerd en komt het staflid bij inloggen in de coach-app (in fase 1 een melding, zie BEH-ID-14); een staflid met een clubrol komt in de beheermodule.
5. Na 14 dagen zonder activatie wordt de status Verlopen; opnieuw versturen maakt een nieuwe link.

### 6.3 Spelers importeren

1. Clubbeheerder opent "Spelers importeren" (S17) en downloadt eventueel het CSV-sjabloon.
2. Stap 1 – Bestand: CSV- of Excel-bestand (.xlsx) uploaden (max. 2.000 regels); scheidingsteken en tekenset worden automatisch herkend.
3. Stap 2 – Kolommen koppelen: het systeem stelt per kolom een veld voor (bijv. "Roepnaam" → Voornaam); de gebruiker kan dat aanpassen.
4. Stap 3 – Controle: overzicht met aantallen nieuw, bijgewerkt (herkend op KNVB-relatienummer, anders op naam + geboortejaar) en fout. Fouten staan per regel met reden en kunnen worden overgeslagen.
5. Stap 4 – Teams (optioneel): als de CSV een teamkolom bevat, worden spelers aan bestaande teams in het geselecteerde seizoen gekoppeld; onbekende teamnamen worden getoond.
6. Bevestigen: import wordt uitgevoerd; resultaat in een samenvatting en in het logboek. Een import kan binnen 24 uur volledig ongedaan worden gemaakt.

### 6.4 Nieuw seizoen voorbereiden

1. Clubbeheerder kiest Seizoenen › Nieuw seizoen (S10); een wizard in vijf stappen opent.
2. Stap 01 – Seizoen: naam en datums worden voorgesteld (2027-2028, 1-7-2027 t/m 30-6-2028). De spelvormen worden overgenomen uit het huidige seizoen; als er een nieuwere KNVB-standaard is, kan de clubbeheerder die hier overnemen.
3. Stap 02 – Teams: per huidig team de keuze doorschuiven (JO11-2 wordt JO12-2), behouden (zelfde naam) of niet meenemen; nieuwe teams kunnen worden toegevoegd.
4. Stap 03 – Spelers: vaste spelers gaan standaard mee met hun team; spelers die te oud zijn voor de nieuwe leeftijdsklasse en spelers zonder nieuw team worden apart getoond om in te delen.
5. Stap 04 – Staf: staftoewijzingen gaan standaard niet mee; de clubbeheerder vinkt per team aan welke staf blijft.
6. Stap 05 – Controle en aanmaken: het nieuwe seizoen krijgt status In voorbereiding. Het huidige seizoen blijft actief tot de clubbeheerder het nieuwe seizoen activeert (S09); daarna wordt het oude seizoen Afgesloten en alleen-lezen.

## 7. Schermspecificaties

Fase 1 telt 38 schermen. Elk scherm heeft dezelfde opbouw: rol, doel, inhoud, acties, schermspecifieke states en acceptatiecriteria. De algemene states uit 2.4 gelden altijd en worden niet per scherm herhaald.

**Ontwerpopdracht in Claude Design.** Geef per opdracht hoofdstuk 2 (ontwerpuitgangspunten) mee als vaste context, plus de specificatie van één scherm of één flow uit hoofdstuk 6. Vraag het gevulde scherm in landschap en daarna de lege staat en het portretformaat. Begin met de vaste componenten (2.3) en het clubdashboard (S06), zodat de rest daarop voortbouwt.

### 7.1 Toegang en account

#### S01 Inloggen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Iedereen |
| Doel | Snel en veilig inloggen |
| Inhoud | Logo langshetveld.nl; velden e-mailadres en wachtwoord; link "Wachtwoord vergeten?"; knop "Inloggen" |
| Acties | Inloggen; naar S03 |
| States | Onjuiste gegevens (geen onderscheid tussen onbekend e-mailadres en fout wachtwoord); na 5 mislukte pogingen 15 minuten geblokkeerd |
| Acceptatie | Na inloggen met tweestapsverificatie volgt het codescherm (S34); bij één club en één rol direct naar het startscherm van die rol; anders naar S05. Na 5 mislukte pogingen voor hetzelfde e-mailadres binnen 15 minuten is inloggen met dat adres tijdelijk geblokkeerd, met een oplopende wachttijd: 1 minuut, bij een volgende reeks van 5 fouten 5 minuten, daarna 15 en ten slotte 60 minuten; een geslaagde inlog zet de teller terug; vanaf de derde mislukte poging noemt de foutmelding het aantal resterende pogingen. De melding zegt nooit of het e-mailadres bestaat. Een mislukte poging op het account van een clubbeheerder komt in het logboek van zijn club(s) (S22); alle pogingen tellen mee voor de blokkade (besluit D6, datamodel). Foute tweestapscodes en herstelcodes tellen mee; daarnaast geldt een limiet per IP-adres (besluit A4, authenticatie) |

#### S02 Account activeren

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Uitgenodigd staflid of clubbeheerder |
| Doel | Account aanmaken vanuit een uitnodiging |
| Inhoud | Welkomsttekst met clubnaam en rol(len); e-mailadres (vast); voornaam en achternaam (voorgevuld, wijzigbaar); wachtwoord met sterkte-indicator; profielfoto (optioneel, kan ook later via Mijn profiel); akkoord met gebruiksvoorwaarden en privacyverklaring |
| Acties | Account activeren |
| States | Link verlopen (met knop "Vraag een nieuwe uitnodiging aan" die bij de clubbeheerder het signaal "Uitnodiging verlopen" op Overzicht zet); link al gebruikt (naar S01), met bovenaan de melding "Deze uitnodiging is al gebruikt". Na "Vraag een nieuwe uitnodiging aan" volgt de bevestiging "Aanvraag verstuurd"; een tweede aanvraag binnen 24 uur geeft geen nieuw signaal |
| Acceptatie | Wachtwoord minimaal 10 tekens, geen veelgebruikt wachtwoord en niet het eigen e-mailadres (besluit A8, authenticatie); clubbeheerders gaan na activeren verplicht naar S04 |

#### S03 Wachtwoord vergeten

Drie staten: mail verstuurd ("Als dit adres bij ons bekend is, ontvang je een e-mail"; de link is 1 uur geldig), nieuw wachtwoord kiezen (minimaal 10 tekens, geen veelgebruikt wachtwoord en niet het eigen e-mailadres (besluit A8, authenticatie), met sterktemeter; na opslaan direct ingelogd en op alle andere apparaten uitgelogd; met tweestapsverificatie volgt S34) en link verlopen of al gebruikt (met "Nieuwe link sturen").

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Iedereen |
| Doel | Nieuw wachtwoord instellen |
| Inhoud | Stap 1: e-mailadres; stap 2 (via link in e-mail): nieuw wachtwoord twee keer |
| States | Altijd de melding "Als dit adres bij ons bekend is, ontvang je een e-mail"; link verlopen na 1 uur |
| Acceptatie | Na wijzigen worden alle andere sessies uitgelogd |

#### S04 Tweestapsverificatie instellen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder en platformbeheerder (verplicht), overige staf (optioneel of verplicht via clubinstelling); verplicht voor het account zodra één club het vereist (besluit A5, authenticatie) |
| Doel | Account extra beveiligen met een authenticator-app |
| Inhoud | Uitleg in twee zinnen; QR-code en handmatige sleutel; invoerveld voor de 6-cijferige code; na bevestigen 10 herstelcodes met knop kopiëren/downloaden |
| Acceptatie | Zonder geldige code kan de stap niet worden afgerond; herstelcodes worden maar één keer getoond |

#### S34 Tweestapscode bij inloggen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Iedereen met tweestapsverificatie |
| Doel | Inloggen afronden met een code uit de authenticator-app |
| Weergave | Zelfde opmaak als Inloggen (S01). Keuze "Dit apparaat 30 dagen onthouden" (standaard aan): op dat apparaat vragen we 30 dagen geen code; wachtwoord wijzigen, uitloggen op alle apparaten (S21) of tweestapsverificatie opnieuw instellen maakt dat ongedaan. Na 5 foute codes terug naar Inloggen |
| Inhoud | Uitleg "Voer de code uit je authenticator-app in"; zes losse invoervakjes die automatisch doorspringen (plakken van de hele code werkt ook); vinkje "Dit apparaat 30 dagen onthouden"; link "Gebruik een herstelcode", die wisselt naar één invoerveld voor een herstelcode |
| Acties | Bevestigen (gebeurt automatisch na het zesde cijfer); Terug naar inloggen |
| States | Onjuiste code: vakjes worden leeggemaakt met de melding "Deze code klopt niet"; na 5 onjuiste codes geblokkeerd met de oplopende wachttijd van S01, omdat foute codes in dezelfde teller tellen (besluit A4, authenticatie); na gebruik van een herstelcode: "Je hebt nog \[aantal\] herstelcodes. Maak nieuwe aan in Mijn profiel." |
| Acceptatie | Een herstelcode werkt één keer; "Dit apparaat onthouden" vervalt na 30 dagen of na wijzigen van het wachtwoord |

#### S05 Contextkeuze

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Gebruiker met rollen bij meerdere clubs of meerdere teams |
| Doel | Kiezen in welke club en rol je werkt |
| Inhoud | Kaarten per club (logo, naam) met daaronder de rollen en per rol de werkplek: "Beheer" (licht label) of "Coach-app" (donker label), bijv. "Clubbeheerder – Beheer", "Coach JO11-2 – Coach-app"; een platformbeheerder ziet bovenaan een aparte kaart "Platformbeheer" (BEH-ID-11) |
| Acties | Club en rol kiezen; keuze onthouden voor de volgende keer |
| Acceptatie | Altijd bereikbaar via de contextwisselaar in de bovenbalk; wisselen kan zonder opnieuw in te loggen |

#### S21 Mijn profiel

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Iedereen |
| Doel | Eigen gegevens en beveiliging beheren |
| Inhoud | Profielfoto (uploaden, bijsnijden, verwijderen), naam, e-mailadres, telefoon, diploma's; overzicht van eigen rollen per club en team (alleen-lezen), per rol met het label van de werkplek: Beheer of Coach-app (zoals bij de clubkeuze na inloggen); wachtwoord wijzigen (paneel: huidig, nieuw met sterktemeter, herhalen; minimaal 10 tekens, geen veelgebruikt wachtwoord en niet het eigen e-mailadres (besluit A8, authenticatie), net als bij S02); tweestapsverificatie aan/uit, met het aantal resterende herstelcodes en de knop "Nieuwe herstelcodes maken" (voor clubbeheerders vast aan, met slot); actieve sessies met "overal uitloggen" |
| Acceptatie | E-mailadres wijzigen vereist bevestiging via het nieuwe adres; tot die bevestiging logt de gebruiker in met het oude adres en toont het profiel de melding "Bevestig je nieuwe e-mailadres" met "Opnieuw versturen" en "Wijziging annuleren". Na een nieuw wachtwoord blijft de huidige sessie actief en worden alle andere sessies uitgelogd. Rollen kan alleen de clubbeheerder wijzigen |

#### S33 Wachtscherm staf

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Staf zonder clubrol (coach, trainer, assistent, teammanager), alleen in fase 1 |
| Doel | Laten zien dat het account klaar is, zolang de coach-app er nog niet is (BEH-ID-14) |
| Weergave | Licht, in de clubkleuren, zoals Mijn profiel (S21) en de e-mails; zonder menubalk en zonder beheerband; clublogo en clubnaam bovenaan. Besluit 22 december 2026: het ontwerp was donker (BEH-ID-01), maar zonder coach-app was de sprong van een lichte e-mail naar een donker scherm en terug naar een licht profiel verwarrend. Het donkere thema begint bij de coach-app in fase 2 |
| Inhoud | Titel "Je account is klaar"; tekst "De coach-app voor \[clubnaam\] komt binnenkort beschikbaar."; blok "Jouw rollen" met teams en rollen (bijv. "Coach JO11-2"); bij rollen in meerdere clubs per club een blok |
| Acties | Mijn profiel (S21); Uitloggen |
| Acceptatie | Staf zonder clubrol komt na activeren en bij elke keer inloggen op dit scherm; een link naar /beheer/ toont S35 |

#### S35 Geen toegang en niet gevonden

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Iedereen |
| Doel | Duidelijk maken waarom een pagina niet te zien is en waar je wel heen kunt |
| Varianten | Geen toegang: "Je hebt geen toegang tot deze pagina. Vraag je clubbeheerder om toegang." · Geen toegang tot de beheermodule (BEH-ID-12): "De beheermodule is voor clubbeheerders en technisch coördinatoren." · Niet gevonden: "Deze pagina bestaat niet (meer)." · Op een telefoon: "Beheer werkt op tablet of computer." |
| Weergave | Ingelogd in de beheermodule: met beheerband en menubalk, de melding in het inhoudsgebied. Niet ingelogd of op een telefoon: in de opmaak van Inloggen (S01) |
| Acties | Naar Overzicht, of Naar inloggen als je niet bent ingelogd; bij geen toegang tot de beheermodule: Naar de coach-app (in fase 1 S33) |
| Acceptatie | Voor teams, spelers of staf van een andere club of buiten het eigen bereik ziet "geen toegang" er hetzelfde uit als "niet gevonden", zodat niet te zien is of iets bestaat |

### 7.2 Platformbeheer

#### P01 Clubs

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Platformbeheerder |
| Doel | Overzicht van alle clubs op het platform |
| Inhoud | Bovenaan vier kerncijfers: clubs, actieve teams (grondslag voor de prijs), actieve gebruikers en openstaande uitnodigingen. Tabbladen Actief en Gearchiveerd. Tabel: clubnaam, plaats, status (Uitgenodigd zolang de eerste clubbeheerder zijn account niet heeft geactiveerd, daarna Actief; Gearchiveerd), versie en abonnementsstatus, aantal actieve teams en gebruikers, datum aangemaakt, clubbeheerder(s) |
| Acties | Club toevoegen (P02); club archiveren of heractiveren; uitnodiging clubbeheerder opnieuw versturen; e-mailadres van een clubbeheerder die nog niet is geactiveerd wijzigen, met een nieuwe uitnodiging (toevoeging 21 december 2026, besluit B13 in 06-api.md); versie, abonnementsstatus, einddatum en uitzonderingen wijzigen in een zijpaneel, met verplichte reden (komt in het logboek). Per functie heeft een uitzondering drie standen: Volgens versie (standaard), Aan of Uit |
| Acceptatie | De platformbeheerder ziet geen spelersgegevens; alleen aantallen |

#### P02 Club aanmaken

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Platformbeheerder |
| Doel | Nieuwe club op het platform zetten |
| Inhoud | Clubnaam, plaats, KNVB-relatiecode (optioneel); naam en e-mailadres van de eerste clubbeheerder; versie en abonnementsstatus (in fase 1 standaard Topklasse en Pilot) |
| Acties | Paneel van rechts over P01 met drie secties (Club, Eerste clubbeheerder, Abonnement) en een hint dat het lopende seizoen met de spelvormen van de geldende KNVB-standaard klaarstaat; knop "Club aanmaken en uitnodigen" |
| Acceptatie | Clubnaam moet uniek zijn; de uitnodiging volgt flow 6.2 met de rol clubbeheerder; bij aanmaken maakt het systeem automatisch het lopende seizoen aan (de periode 1 juli t/m 30 juni waarin de datum van vandaag valt), met status Actief en de spelvormen van de geldende KNVB-standaard (P03) |

#### P03 KNVB-standaarden

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Platformbeheerder |
| Doel | Per seizoen de standaardtabel met spelvormen bijhouden die clubs als basis krijgen |
| Inhoud | Seizoenkeuze; tabel met dezelfde velden als 4.10 en per regel een link naar het KNVB-document als bron; status concept of gepubliceerd |
| Acties | Nieuwe seizoensversie maken (kopie van de vorige); regels wijzigen; publiceren |
| Acceptatie | Na publiceren krijgen nieuwe clubs deze waarden en zien bestaande clubs de banner in S26; waarden van clubs worden nooit automatisch overschreven |

### 7.3 Club en seizoen

#### S06 Overzicht (hoofdmenu 01)

Overzicht is het startscherm van de beheermodule: in één oogopslag ziet de clubbeheerder of het geselecteerde seizoen goed is ingericht, en met één tik is hij bij wat aandacht nodig heeft.

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder (volledig); technisch coördinator (alleen lezen, geen snel-toevoegen, geen privacysignalen; alleen gegevens binnen zijn lichting(en)) |
| Startscherm voor | Clubbeheerder en technisch coördinator na inloggen (BEH-ID-08) |
| Doel | Status van de inrichting tonen en direct doorverwijzen naar wat moet gebeuren |
| Seizoen | Toont altijd het seizoen uit de seizoenkiezer in de bovenbalk |

*Diagram: Overzicht toont kerncijfers, wat aandacht nodig heeft en recente activiteit (schets Overzicht · vier zones onder de paginakop)*

**Indeling (van boven naar beneden).**

1. **Paginakop**: titel "OVERZICHT", daarnaast seizoen en status in monospace ("SEIZOEN 2026-2027 · ACTIEF"). Rechts de primaire knop "Snel toevoegen" met een keuzemenu: Speler toevoegen (S16), Team toevoegen (S13), Staf uitnodigen (S20), Spelers importeren (S17).
2. **Welkomstchecklist**: alleen bij een nieuwe club (flow 6.1). Vier stappen met vinkjes en voortgang ("2 van 4 stappen klaar"); elke stap opent het bijbehorende scherm. Inklapbaar; verdwijnt als alle stappen klaar zijn of na "Checklist verbergen".
3. **Kerncijfers**: vier tegels naast elkaar, elk met een groot getal, een label in monospace en een subregel. Een tik opent de lijst, gefilterd op de subregel.
4. **Aandacht nodig** (links, circa twee derde breed) en **Recente activiteit** (rechts, circa een derde). In portret staan ze onder elkaar.

**Kerncijfers.**

| Tegel | Getal | Subregel | Tik opent |
| --- | --- | --- | --- |
| Spelers | Actieve spelers met een team in dit seizoen | Aantal actieve spelers zonder team | Spelers › Zonder team |
| Teams | Actieve teams in dit seizoen | Aantal teams zonder coach | Teams, gefilterd op "Geen coach" |
| Staf | Stafleden met minimaal één rol in dit seizoen | Aantal zonder rol in een team | Staf, gefilterd |
| Uitnodigingen | Openstaande en verlopen uitnodigingen | Aantal verlopen | Staf › Uitnodigingen |

**Aandacht nodig.** Het blok toont signalen gegroepeerd per soort met het aantal ("2 teams zonder coach"). Een tik klapt de groep uit tot de afzonderlijke teams, spelers of stafleden, elk met een directe link. Volgorde: eerst Aandacht (oranje stip), dan Info (grijze stip); binnen een ernst op aantal, hoogste eerst. Maximaal acht groepen zichtbaar, daarna "Toon alle signalen".

| Signaal | Regel | Ernst | Gaat naar | Zichtbaar voor |
| --- | --- | --- | --- | --- |
| Team zonder coach | Actief team zonder staflid met rol coach | Aandacht | Teamdetail, tabblad Staf | Beide |
| Team zonder spelers | Actief team zonder vaste spelers | Aandacht | Teamdetail, tabblad Selectie | Beide |
| Team met te weinig spelers | Minder vaste spelers dan het aantal spelers op het veld bij de spelvorm | Aandacht | Teamdetail, tabblad Selectie | Beide |
| Speler zonder team | Actieve speler zonder vast teamlidmaatschap in dit seizoen | Aandacht | Spelers › Zonder team | Beide |
| Speler past niet in leeftijdsklasse | Geboortejaar te oud voor de leeftijdsklasse van zijn team | Aandacht | Spelerdetail | Beide |
| Uitnodiging verlopen | Uitnodiging met status Verlopen | Aandacht | Staf › Uitnodigingen | Beide |
| Mogelijke dubbele speler | Twee spelers met dezelfde naam en hetzelfde geboortejaar | Info | Spelers, gefilterd | Beide |
| Uitnodiging verloopt binnenkort | Nog 3 dagen of minder geldig | Info | Staf › Uitnodigingen | Beide |
| Bewaartermijn verloopt | Speler wordt binnen 30 dagen geanonimiseerd | Info | Privacy en logboek › Bewaartermijnen | Clubbeheerder |
| Volgend seizoen nog niet voorbereid | Seizoen eindigt binnen 60 dagen en er is geen seizoen in voorbereiding | Info | Seizoenen › Nieuw seizoen | Clubbeheerder |
| Clubprofiel onvolledig | Geen logo of geen clubkleuren ingesteld | Info | Club › Huisstijl | Clubbeheerder |
| Privacyverzoek verloopt binnenkort | Open privacyverzoek met nog 7 dagen of minder tot de uiterste datum | Aandacht | Privacy en logboek › Privacyverzoeken | Clubbeheerder |
| Open voorstel van de MCP-koppeling | Voorstel wacht op goedkeuren of afwijzen | Aandacht | Voorstel beoordelen (S37) | Clubbeheerder |
| Clubsleutel verloopt binnenkort | Sleutel van de MCP-koppeling nog 14 dagen of minder geldig | Info | Club › MCP-koppeling (S36) | Clubbeheerder |
| Clubsleutel vervangen | Een clubbeheerder of technisch coördinator verloor zijn rol of toegang terwijl er een sleutel is | Aandacht | Club › MCP-koppeling (S36) | Clubbeheerder |

**Recente activiteit.** De laatste 10 wijzigingen in de club uit het logboek: wie, wanneer (relatief: "10 min", "gisteren") en wat in één regel. Onderaan "Alles in het logboek" naar Privacy en logboek › Logboek. Inzage-acties worden hier niet getoond.

**Toestanden.**

| Toestand | Weergave |
| --- | --- |
| Nieuwe club | Welkomstchecklist bovenaan; kerncijfers op 0; Aandacht nodig toont "Begin met de checklist hierboven" |
| Alles op orde | Aandacht nodig toont een vinkje en "Alles is op orde voor seizoen 2026-2027" |
| Seizoen in voorbereiding | Banner "Je bekijkt seizoen 2027-2028 (in voorbereiding)" met knop "Seizoen activeren" (S09) |
| Afgesloten seizoen | Banner "Dit seizoen is afgesloten en alleen-lezen"; geen snel-toevoegen en geen signalen |
| Laden | Skeleton per blok; blokken laden los van elkaar |
| Fout | Alleen het blok dat faalt toont "Kon niet laden" met "Opnieuw proberen"; de rest blijft werken |

**Gegevens.** De back-end levert kerncijfers en signalen samen in één verzoek per club en seizoen, berekend op het moment van opvragen. Het scherm ververst bij openen, bij terugkeren naar het scherm en elke 60 seconden zolang het open is.

**Acceptatiecriteria.**

- [ ] Na inloggen landt een clubbeheerder op Overzicht van het actieve seizoen.
- [ ] Elk kerncijfer en elk signaal opent de juiste, gefilterde lijst met hetzelfde aantal als op Overzicht.
- [ ] Een signaal verdwijnt binnen 60 seconden nadat het probleem is opgelost, of direct bij terugkeren naar Overzicht.
- [ ] Een technisch coördinator ziet geen knop Snel toevoegen en geen bewaartermijn- of clubprofielsignalen.
- [ ] Overzicht laadt binnen 2 seconden bij een club met 1.000 spelers.

**Voor Claude Design.** Ontwerp Overzicht in vijf varianten: gevuld met De Waterkant (320 spelers, 18 teams, 45 staf, 5 uitnodigingen, de vijf signalen uit de schets), nieuwe club met checklist, alles op orde, seizoen in voorbereiding, en portret. Lever de gevulde variant zowel in het standaardpalet als in de kleuren van De Waterkant.

**Hoofdmenu 07 Club.** Voor de clubbeheerder; de technisch coördinator ziet alleen de tabbladen Spelvormen en Lichtingen, zonder te kunnen wijzigen. Zeven tabbladen: Clubgegevens (S07), Huisstijl (S30), Accommodaties (S08), Spelvormen (S26), Lichtingen (S27), Instellingen (S31) en MCP-koppeling (S36, zie [10-ai-koppeling.md](10-ai-koppeling.md)). Elk tabblad heeft een eigen knop Opslaan, die pas actief wordt na een wijziging; wie een tabblad met onopgeslagen wijzigingen verlaat, krijgt een waarschuwing.

#### S07 Clubgegevens

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | De basisgegevens van de club bijhouden en zien wie de club beheert |
| Bereikbaar | Club › tabblad Clubgegevens |
| Inhoud | Naam, korte naam, plaats en KNVB-relatiecode (4.1). Daaronder het blok Clubbeheerders: naam, e-mailadres en laatst ingelogd. Onderaan het blok Versie, alleen te lezen: versie, status en einddatum (in fase 1 "Topklasse · Pilot"), met de tekst "Vragen over jullie versie? Neem contact op met langshetveld.nl" |
| Acties | Opslaan; "Clubbeheerder toevoegen" (S20 met de clubrol al gekozen); clubbeheerder openen (S19) om de rol in te trekken |
| Regels | De clubnaam is uniek op het platform; een nieuwe naam verschijnt direct in de beheerband en in nieuwe e-mails |
| States | Eén clubbeheerder: tip "Voeg een tweede clubbeheerder toe, zodat de club bereikbaar blijft bij afwezigheid"; de laatste clubbeheerder kan zijn rol niet kwijtraken |
| Acceptatie | Wijzigingen staan in het logboek; een naam die al bestaat geeft een melding bij het veld |

#### S30 Huisstijl

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Logo en clubkleuren instellen, zodat de beheermodule, de e-mails en later de coach-app in de stijl van de club verschijnen |
| Bereikbaar | Club › tabblad Huisstijl |
| Logo | Uploaden (PNG, JPG of SVG, max. 2 MB), vierkant bijsnijden, voorbeeld op een lichte en een donkere achtergrond; verwijderen |
| Clubkleuren | Drie kleurkiezers met hex-invoer: Kleur 1 (primair), Kleur 2 (secundair), Kleur 3 (accent), elk met een korte uitleg waar de kleur wordt gebruikt (2.2) |
| Contrastcontrole | Per kleur een label "Goed leesbaar" of "Onvoldoende contrast" (WCAG AA). Lijkt een kleur sterk op een statuskleur (rood, oranje, groen), dan de hint "Lijkt op de kleur voor meldingen" |
| Live voorbeeld | Een klein beheerscherm (licht, met beheerband, menubalk, actief menu-item, primaire knop en een badge), direct bijgewerkt bij elke wijziging. Een voorbeeld van de coach-app volgt in fase 2 |
| Acties | Opslaan; Standaardkleuren herstellen |
| Acceptatie | Na opslaan zijn logo en kleuren direct zichtbaar voor alle gebruikers van de club; de tekstkleur is niet in te stellen (2.2) |

#### S31 Instellingen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Clubbrede regels instellen voor privacy, toegang en de coach-app |
| Bereikbaar | Club › tabblad Instellingen |
| Groep Privacy | Bewaartermijn na vertrek van een speler (1, 2 of 3 seizoenen); profielfoto's van spelers toestaan (aan of uit; foto's van staf zijn altijd toegestaan) |
| Groep Toegang | Tweestapsverificatie verplicht voor alle staf (aan of uit; voor clubbeheerders altijd verplicht) |
| Groep Coach-app | Evaluaties zichtbaar voor (rollen); werkt vanaf fase 2 |
| Uitleg | Elke instelling heeft een korte zin over wat hij doet |
| Gevolgen | Bewaartermijn verkorten: bevestiging met het aantal spelers dat daardoor eerder wordt geanonimiseerd, met een link naar die spelers; het anonimiseren gebeurt in de nacht na opslaan en is daarna niet terug te draaien (statistieken blijven anoniem bestaan). Profielfoto's uitzetten: bestaande foto's worden direct verborgen en na 30 dagen verwijderd. Tweestapsverificatie verplicht aanzetten: staf zonder tweestapsverificatie stelt die direct in, ook in een lopende sessie (S04; besluit A5, authenticatie) |
| Acceptatie | Elke wijziging staat in het logboek met oude en nieuwe waarde |

#### S08 Accommodaties en velden

*Diagram: Accommodaties als plattegrond: velden, deelvelden en verlichting in één beeld (schets Accommodaties · plattegrond met velden)*

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Accommodaties en velden vastleggen, zodat teams op het juiste (deel)veld trainen en de bezetting per week zichtbaar is |
| Bereikbaar | Club › tabblad Accommodaties |
| Weergave | Bovenaan de keuze van de accommodatie (bij meer dan één) met het adres, en de schakelaar Plattegrond / Bezetting. Daaronder links de plattegrond, rechts de lijst met velden. In portret staat de lijst onder de plattegrond |
| Plattegrond | Velden als rechthoeken in de juiste verhouding (heel, half of kwart veld), met naam; natuurgras en kunstgras elk met een eigen kleur en een legenda; een stip bij verlichting; opdeling als stippellijn met de namen van de deelvelden (2A, 2B). Optioneel een eigen achtergrond (luchtfoto of tekening uploaden) |
| Plattegrond bewerken | Knop "Plattegrond bewerken": velden verslepen en een kwartslag draaien, met de vinger of de muis; Opslaan en Annuleren |
| Veld toevoegen of bewerken | Paneel van rechts met naam, ondergrond, afmeting, verlichting en opdeling (niet, 2 helften, 4 kwarten); een nieuw veld verschijnt linksboven op de plattegrond |
| Accommodatie | Naam en adres; toevoegen, wijzigen en archiveren via het keuzemenu bovenaan |
| Bezetting | Weekrooster per (deel)veld, maandag tot en met zondag van 08:00 tot 23:00, met een blok per team uit de vaste trainingen van het gekozen seizoen. Overlappende blokken worden oranje gemarkeerd; tik op een blok opent het teamdetail (S12). In fase 2 komen hier ook wedstrijden bij |
| States | Geen accommodaties: lege staat "Voeg je sportpark toe" met "Accommodatie toevoegen"; een veld of opdeling met vaste trainingen kan niet worden verwijderd, de melding noemt de teams |
| Acceptatie | Velden en deelvelden zijn kiesbaar in de vaste trainingen (S12, tabblad Trainingen); conflicten in Bezetting en in S12 zijn dezelfde; de plattegrond werkt met de vinger op tablet en met de muis op computer |

#### S26 Spelvormen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder (wijzigen); technisch coördinator (alleen inzien) |
| Doel | Per categorie vastleggen hoe teams spelen, zodat een nieuw team automatisch goed wordt ingesteld |
| Bereikbaar | Club › tabblad Spelvormen |
| Inhoud | Seizoen bovenaan; tabel met per categorie (O7 t/m O19, Heren, Vrouwen, G, eigen veteranencategorieën) de velden uit 4.10, plus het aantal actieve teams en het label KNVB-standaard of Aangepast. Daaronder het blok Veteranencategorieën |
| Acties | Regel bewerken (paneel van rechts); per regel of voor alles "Herstel naar KNVB-standaard"; veteranencategorie toevoegen, hernoemen of archiveren. Bij toevoegen kiest de clubbeheerder een of meer lichtingen; de lichtingen met Heren staan voorgeselecteerd. De lijst toont per categorie de lichting, of het signaal "In geen lichting" (besluit 23 december 2026) |
| Bij wijzigen | Vraag: "Ook toepassen op de \[aantal\] bestaande teams in deze categorie?" met de keuzes "Alleen nieuwe teams" en "Ook bestaande teams". Teams met het label Afwijkend worden nooit automatisch aangepast |
| States | Nieuwe KNVB-standaard beschikbaar: banner "KNVB-standaard \[seizoen\] is beschikbaar" met een vergelijking per regel en de keuze om over te nemen |
| Acceptatie | Een nieuw team krijgt spelvorm, speeltijd, wisselregel en veldafmeting uit deze tabel; wijzigingen raken nooit afgesloten seizoenen; clubwaarden worden nooit automatisch overschreven door een nieuwe KNVB-standaard |

#### S27 Lichtingen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder (wijzigen); technisch coördinator (alleen inzien) |
| Doel | Groepen van categorieën vastleggen, zodat technisch coördinatoren een eigen bereik krijgen en analyses per lichting mogelijk zijn |
| Bereikbaar | Club › tabblad Lichtingen |
| Inhoud | Lijst van lichtingen met naam, categorieën, aantal teams en spelers in het gekozen seizoen en de gekoppelde technisch coördinatoren |
| Acties | Lichting toevoegen of bewerken (paneel: naam en categorieën als raster van JO, MO en overige categorieën om aan te vinken); archiveren; technisch coördinator koppelen (naar S19). Lege staat "Nog geen lichtingen" met "Lichting toevoegen" en "Standaardindeling gebruiken": die maakt Onderbouw (JO en MO 7 t/m 12), Bovenbouw (JO en MO 13 t/m 19) en Senioren (Heren, Vrouwen, G, Heren 35+) aan, daarna aan te passen |
| States | Nieuwe club: de drie standaardlichtingen uit 4.11 staan klaar met de melding "Pas de lichtingen aan op de indeling van jullie club" |
| Acceptatie | Een wijziging van de categorieën geldt direct voor alle technisch coördinatoren met die lichting; een lichting kan niet worden gearchiveerd zolang een technisch coördinator geen ander bereik heeft |

#### S09 Seizoenen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder. De technisch coördinator ziet dit hoofdmenu niet, maar kan met de seizoenkiezer eerdere seizoenen bekijken |
| Doel | In één overzicht zien welk seizoen actief is, welk wordt voorbereid en welke zijn afgesloten, en het volgende seizoen activeren |
| Paginakop | Titel "SEIZOENEN"; primaire knop "Nieuw seizoen" (S10), of "Verder met voorbereiden" als er al een seizoen in voorbereiding is |
| Tabbladen | Geen; alleen de lijst met seizoenen en de knop rechtsboven |
| Weergave | Lijst, nieuwste seizoen bovenaan. Per seizoen: naam, periode, statuslabel (In voorbereiding, Actief, Afgesloten), aantal teams, spelers en staf |
| Acties per seizoen | Bekijken (zet de seizoenkiezer op dat seizoen); Einddatum wijzigen (alleen bij In voorbereiding en Actief); Activeren (alleen bij In voorbereiding); Verwijderen (alleen bij In voorbereiding) |
| Activeren | Bevestigingsvenster "\[seizoen\] activeren?" met de gevolgen, gevuld met de aantallen van het nieuwe seizoen: "Seizoen 2026-2027 wordt afgesloten en alleen-lezen. Er verandert niets aan de gegevens." · "2027-2028 wordt het actieve seizoen, met 19 teams, 320 spelers en 41 stafleden." · "Staf ziet vanaf nu de nieuwe teams. 2 uitnodigingen worden nu verstuurd." Daaronder de nog openstaande signalen, met de opmerking dat die ook na activeren kunnen worden opgelost. Activeren vóór de startdatum vraagt een extra bevestiging: een vinkje "Ik wil \[seizoen\] toch nu activeren" bij de melding "De startdatum is \[datum\], over \[n\] dagen"; pas daarna is "Seizoen activeren" te kiezen |
| Regels | Per club maximaal één seizoen Actief en maximaal één In voorbereiding; seizoenen overlappen niet in datums; een afgesloten seizoen kan alleen via support worden heropend |
| Seizoenkiezer | De keuze in de bovenbalk geldt voor alle schermen. Bij een ander seizoen dan het actieve staat een banner: "Je bekijkt seizoen 2027-2028 (in voorbereiding)" of "Je bekijkt een afgesloten seizoen" |
| States | Alleen één seizoen: lijst met één regel en de hint "Bereid het volgende seizoen voor vanaf het voorjaar"; seizoen in voorbereiding en startdatum bereikt: melding op Overzicht "Seizoen 2027-2028 kan worden geactiveerd" |
| Acceptatie | Activeren verandert niets aan de gegevens van het oude seizoen; na activeren tonen alle schermen standaard het nieuwe seizoen; er is nooit meer dan één actief seizoen |

#### S10 Nieuw seizoen voorbereiden

*Diagram: Nieuw seizoen, stap Teams: per team doorschuiven, behouden of niet meenemen (schets Nieuw seizoen · stap 02 Teams)*

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Het volgende seizoen klaarzetten zonder alles opnieuw in te voeren |
| Weergave | Stappenwizard als volledig scherm zonder menubalk (de beheerband blijft staan), met genummerde stappen 01 tot en met 05 en een voortgangslijn. Onderaan "Vorige" en "Volgende: \[stap\]" |
| 01 Seizoen | Naam en start- en einddatum (voorgesteld); spelvormen: "Overnemen uit 2026-2027" of "KNVB-standaard 2027-2028" (als beschikbaar), met de verschillen per categorie |
| 02 Teams | Tabel met per actief team: huidige naam, nieuwe naam, keuze (Doorschuiven, Behouden, Niet meenemen), aantal spelers en een kolom Let op. Standaard: JO doorschuiven, MO en senioren behouden, O19-teams niet meenemen. Doorschuiven verhoogt de leeftijdsklasse met 1 en neemt de spelvorm van de nieuwe categorie over. Bij een naamconflict (twee teams worden JO12-2) past de gebruiker het volgnummer in de rij aan. Onder de tabel "Nieuw team toevoegen" |
| 03 Spelers | Per nieuw team de spelers die meegaan: vaste spelers standaard mee, invallers niet. Apart blok "Nog in te delen": spelers van niet meegenomen teams, spelers die te oud zijn voor de nieuwe leeftijdsklasse en huidige spelers zonder team. Indelen met dezelfde lijst als S25; vertrokken spelers worden nooit meegenomen |
| 04 Staf | Per nieuw team de huidige staf met een vinkje "Blijft" (standaard uit) en de mogelijkheid om een ander staflid te kiezen of uit te nodigen. De knop "Iedereen blijft" zet Blijft in één keer aan voor alle teams; daarna kan de clubbeheerder per staflid uitzonderingen uitzetten. Teams zonder coach krijgen het signaal "Geen coach", met het filter "Zonder coach" bovenaan. Uitnodigingen worden pas verstuurd bij activeren van het seizoen |
| 05 Controle | Samenvatting: teams (doorgeschoven, behouden, nieuw, niet meegenomen), spelers (meegenomen, nog in te delen) en staf; vooruitblik op de signalen van het nieuwe seizoen (bijv. "4 teams zonder coach"). Knop "Seizoen aanmaken" |
| Concept | De wizard bewaart automatisch na elke stap; tussentijds afsluiten en later verdergaan kan via "Verder met voorbereiden" (S09). Er is altijd maximaal één concept |
| Na aanmaken | Status In voorbereiding. Verder bijwerken gebeurt in de gewone schermen met de seizoenkiezer op 2027-2028 |
| Wijzigingen daarna | Spelers die na het voorbereiden nog in het huidige seizoen worden toegevoegd, gaan niet automatisch mee; Overzicht van 2027-2028 toont ze als "Spelers zonder team". Een speler telt in één signaal tegelijk: "Spelers zonder team" = geen team in dat seizoen (ook wie nog in "Nog in te delen" staat); "Spelers passen niet in leeftijdsklasse" = wel in een team, maar ouder dan de leeftijdsklasse van dat team toelaat (jonger mag). Het signaal verdwijnt zodra de speler in een passend team staat |
| Acceptatie | De wizard verandert niets aan het actieve seizoen; een O19-team kan niet worden doorgeschoven; teamnamen zijn uniek in het nieuwe seizoen; een seizoen met 20 teams en 350 spelers is in minder dan 15 minuten voor te bereiden |

#### S36 MCP-koppeling en S37 Voorstel beoordelen

Voor de clubbeheerder, in het hoofdmenu Club. De specificatie staat in [10-ai-koppeling.md](10-ai-koppeling.md), hoofdstuk 9; de ontwerpen in `docs/ontwerp/schermen/ai-koppeling`.

### 7.4 Teams (hoofdmenu 03)

Teams toont alle teams van het gekozen seizoen en per team de bezetting met spelers en staf. Het hoofdmenu heeft twee tabbladen: Alle teams en Gearchiveerd. Een team openen gebeurt altijd op een volledig scherm (S12), omdat een team te veel inhoud heeft voor een zijpaneel.

#### S11 Teamoverzicht

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder (alles); technisch coördinator (alleen lezen, geen toevoegen of archiveren) |
| Doel | Alle teams van het gekozen seizoen vinden en in één oogopslag zien welke teams niet goed bemand zijn |
| Paginakop | Titel "TEAMS" met het aantal actieve teams; primaire knop "Team toevoegen" (S13) |
| Tabbladen | Alle teams · Gearchiveerd |
| Weergave | Tabel gegroepeerd per categorie: JO, MO, Heren, Vrouwen, G en de eigen veteranencategorieën. Elke groepskop toont het aantal teams en spelers en is inklapbaar. Binnen een groep gesorteerd op leeftijdsklasse en volgnummer, numeriek (JO8-1 vóór JO10-1) |
| Kolommen | Teamnaam; spelvorm (met label Afwijkend als het team afwijkt van Club › Spelvormen); spelers als vast + invallers ("11 + 2"); coach(es); overige staf (aantal); vaste trainingen kort ("di, do"); signalen |
| Signalen | Oranje stip met tekst in de rij: Geen coach, Geen spelers, Te weinig spelers (minder vaste spelers dan spelers op het veld) |
| Zoeken en filters | Zoeken op teamnaam; filters op categorie en signaal; actieve filters zichtbaar met "Wis filters" |
| Acties | Tik op een rij opent het teamdetail (S12). Rijmenu: Bewerken (S13), Archiveren |
| States | Geen teams in het seizoen: lege staat "Nog geen teams in seizoen 2026-2027" met "Team toevoegen" (S13); alleen als er een vorig seizoen met teams is ook "Teams overnemen uit vorig seizoen" (naar S10). Afgesloten seizoen: alleen lezen, geen knoppen |
| Acceptatie | Aantallen kloppen met Overzicht; een technisch coördinator ziet alle teams maar geen knop "Team toevoegen" en geen rijmenu; sorteren is numeriek op leeftijdsklasse |

#### S12 Teamdetail

*Diagram: Teamdetail: kop met spelvorm en aantallen, daaronder Selectie, Staf, Trainingen (schets Teamdetail · tabblad Selectie)*

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder (alles); technisch coördinator (lezen en spelers toevoegen, verplaatsen en beschikbaarheid wijzigen; geen staf en geen archiveren) |
| Doel | Alles van één team op één plek: wie er spelen, wie de staf is en wanneer er wordt getraind |
| Weergave | Volledig scherm met bovenaan "‹ Teams" om terug te gaan |
| Kop | Teamnaam groot; daaronder categorie, leeftijdsklasse, spelvorm (met label Afwijkend), speeltijd, veldafmeting en niveau; tellers vast, invallers en staf in monospace. Knop "Bewerken" (S13 in bewerkmodus) en menu "Meer" met Archiveren |
| Signalen | Als banner onder de kop: "Dit team heeft nog geen coach" met "Staf instellen" (S29); "Te weinig spelers voor 8-tegen-8 (6 van 8)" met "Spelers toevoegen" |
| Tabblad Selectie | Tabel met rugnummer, naam, geboortejaar, posities, voorkeursvoet en beschikbaarheid, in twee groepen: Vast en Invallers (bij invallers het team waar ze vast in spelen). Standaard gesorteerd op rugnummer. Knop "Spelers toevoegen" (S25) |
| Acties in Selectie | Rugnummer direct in de rij wijzigen; per rij: Beschikbaarheid, Vast of invaller, Naar ander team, Uit team halen. Meerdere spelers selecteren: Uit team halen, Naar ander team |
| Tabblad Staf | Rij per persoon: profielfoto, naam, rol, status (actief, uitnodiging verstuurd, verlopen), e-mail en telefoon. Knop "Staf instellen" opent Staf voor een team (S29) met dit team voorgevuld. Per rij: Rol wijzigen, Rol intrekken, Uitnodiging opnieuw versturen |
| Tabblad Trainingen | Maximaal 5 vaste trainingsmomenten met dag, begintijd, eindtijd en veld of deelveld (bijv. Veld 2A). Als een veld op dat moment al door een ander team wordt gebruikt, verschijnt een waarschuwing met dat team (niet blokkerend). In fase 2 komen hier ook de geplande trainingen |
| Uit team halen | Bevestiging "Daan van der Berg uit JO11-2 halen? Hij blijft speler van de club."; een speler zonder andere vaste selectie wordt "Zonder team" |
| Archiveren | Bevestiging met gevolgen: "\[aantal\] spelers worden Zonder team en de staf verliest de rol bij dit team"; ook vaste trainingen komen vrij op hun veld en openstaande of verlopen uitnodigingen voor dit team vervallen. Alle historie blijft bewaard; herstellen kan via het tabblad Gearchiveerd |
| States | Gearchiveerd: grijze banner, alleen lezen, knop "Herstellen"; afgesloten seizoen: alleen lezen; selectie leeg: lege staat met "Spelers toevoegen" |
| Acceptatie | Uit team halen verwijdert de speler nooit uit de club; rugnummers zijn uniek binnen het team; wijzigingen in de selectie zijn direct zichtbaar in Overzicht en Spelers |

#### S25 Spelers aan team toevoegen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder, technisch coördinator |
| Doel | Bestaande spelers van de club in één keer aan een team koppelen |
| Bereikbaar | Teamdetail (S12) › tabblad Selectie › "Spelers toevoegen"; dezelfde lijst wordt gebruikt in stap 03 van Team toevoegen (S13) |
| Weergave | Paneel van rechts met zoekveld, filters en een lijst |
| Lijst | Actieve spelers die nog niet in dit team zitten. Standaard gefilterd op het geboortejaar en geslacht dat bij het team past (filter uit te zetten). Volgorde: spelers zonder team, invallers elders, spelers met een vaste selectie elders. Per speler naam, geboortejaar en huidig team |
| Selecteren | Meerdere spelers aanvinken; per gekozen speler type (standaard vast) en optioneel rugnummer; teller "7 spelers gekozen" |
| Verhuizen | Een speler met een vaste selectie in een ander team die als vast wordt toegevoegd, verhuist. Bevestiging: "Mert Aksoy verhuist van JO12-1 naar JO11-2" |
| Nieuwe speler | Spelers worden hier niet aangemaakt. Onder de lijst staat "Speler staat er niet bij? Voeg hem eerst toe via Spelers" |
| Acceptatie | 15 spelers toevoegen kan in één handeling; een speler heeft nooit twee vaste selecties in hetzelfde seizoen |

#### S13 Team toevoegen of bewerken

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Een nieuw team aanmaken en direct bemensen met staf en spelers; of de gegevens van een bestaand team wijzigen |
| Bereikbaar | Teams › knop "Team toevoegen"; Overzicht › Snel toevoegen › Team toevoegen |
| Weergave | Stappenwizard als volledig scherm met genummerde stappen: 01 Team, 02 Staf, 03 Spelers, 04 Controle. Stap 02 en 03 kunnen worden overgeslagen |
| 01 Team | Categorie, leeftijdsklasse (bij JO en MO) en volgnummer (voorgevuld). De teamnaam verschijnt direct groot als voorbeeld ("JO11-2"). Spelvorm, speeltijd, wisselregel en veldafmeting worden automatisch ingevuld uit Club › Spelvormen (4.10) en zijn per team aan te passen (label Afwijkend); niveau optioneel |
| 02 Staf | Per regel één persoon: een bestaand staflid van de club zoeken op naam, of een e-mailadres en naam invullen voor een nieuwe uitnodiging; per persoon een rol (coach, trainer, assistent, teammanager). Zonder coach verschijnt de hint "Zonder coach krijgt dit team een signaal op Overzicht" |
| 03 Spelers | Dezelfde lijst als bij Spelers aan team toevoegen (S25): actieve clubspelers, voorgefilterd op het geboortejaar en geslacht dat bij de categorie past, spelers zonder team bovenaan. Per gekozen speler type (vast of invaller) en optioneel rugnummer |
| 04 Controle | Samenvatting: teamnaam, spelvorm en wedstrijdduur; staf met nieuwe uitnodigingen gemarkeerd; aantal spelers vast en invaller; spelers die uit een ander team verhuizen, met hun huidige team. Knop "Team aanmaken" |
| Na aanmaken | Het teamdetail (S12) opent; uitnodigingen worden verstuurd; vaste trainingen stel je daar in via het tabblad Trainingen |
| Bewerken | Bij een bestaand team de velden van stap 01 op één pagina; de naam verandert mee met het volgnummer. Een waarde die afwijkt van Club › Spelvormen krijgt het label Afwijkend, met de clubwaarde eronder en de link "Terugzetten". Staf en spelers beheer je in het teamdetail |
| Controles | Combinatie al in gebruik: melding bij het volgnummer met het eerstvolgende vrije nummer; rugnummer dubbel binnen het team: melding in de rij |
| Acceptatie | Een team kan worden aangemaakt met alleen stap 01; annuleren maakt niets aan en verstuurt geen uitnodigingen; na aanmaken kloppen de aantallen op Overzicht direct |

### 7.5 Spelers (hoofdmenu 02)

Spelers is de plek waar de club al haar spelers vindt, toevoegt en bijhoudt, los van teams en seizoenen. Het hoofdmenu heeft vier tabbladen: Alle spelers, Zonder team, Vertrokken en Importeren. Coaches werken met hun spelers in de coach-app (BEH-ID-13).

*Diagram: Spelers: lijst links, detail van de gekozen speler rechts (schets Spelers · lijst met detailpaneel)*

#### S14 Spelersoverzicht

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder en technisch coördinator |
| Doel | Spelers van de club vinden, beoordelen en in één keer bewerken |
| Paginakop | Titel "SPELERS" met het aantal actieve spelers; primaire knop "Speler toevoegen" met keuzemenu: Eén speler (S16), Meerdere spelers (S24), Importeren (S17) |
| Tabbladen | Alle spelers (actief) · Zonder team (actief, zonder vaste selectie in het gekozen seizoen; met teller) · Vertrokken · Importeren (S17) |
| Zoeken | Op naam of KNVB-relatienummer; resultaten tijdens het typen, vanaf 2 tekens |
| Filters | Als knoppen onder het zoekveld: team, leeftijdscategorie, geboortejaar, geslacht, beschikbaarheid, positie, signaal (past niet in leeftijdsklasse, mogelijk dubbel); actieve filters zichtbaar met "Wis filters" |
| Kolommen | Naam (achternaam, voornaam), geboortejaar, leeftijdscategorie, team(s) met label vast of invaller, posities, beschikbaarheid; KNVB-relatienummer en rugnummer via "Kolommen" aan te zetten |
| Sorteren | Op elke kolom; standaard op achternaam |
| Selecteren | Selectievakje per rij en "Alles selecteren"; bij een selectie verschijnt een actiebalk: Aan team koppelen, Beschikbaarheid wijzigen, Exporteren (CSV), Op vertrokken zetten (alleen clubbeheerder) |
| Lijst en detail | In landschap opent een tik het detail (S15) rechts naast de lijst; de lijst versmalt tot naam, jaar en team. In portret opent het detail als volledig scherm |
| Signalen | Een oranje stip in de rij bij "Geen team", "Past niet in leeftijdsklasse" en "Mogelijk dubbel" |
| States | Geen resultaten bij zoeken: "Geen spelers gevonden voor '\[zoekterm\]'" met "Wis filters"; club zonder spelers: lege staat met "Speler toevoegen" en "Spelers importeren" |
| Acceptatie | Zoeken en filteren geven resultaat binnen 300 ms bij 1.000 spelers; aantallen in tabbladen en filters kloppen met Overzicht |

#### S15 Spelerdetail

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder (alles), technisch coördinator (alles behalve op vertrokken zetten) |
| Doel | Alle gegevens van één speler op één plek |
| Kop | Initialen of foto (alleen met toestemming, zwart-wit), naam, geboortejaar, leeftijdscategorie, rugnummer, voorkeursvoet; beschikbaarheidslabel |
| Blok Teams | Per seizoen het team met type (vast of invaller) en rugnummer; nieuwste seizoen bovenaan |
| Blok Spelerkenmerken | Voorkeursvoet en voorkeursposities |
| Blok Contactpersonen of Noodcontacten | Minderjarige speler: blok Contactpersonen (ouders of verzorgers). Volwassen speler: blok Noodcontacten, met de hint "Alleen bellen bij nood". Per persoon naam, relatie, e-mail en telefoon met tik-om-te-bellen of te mailen; zonder gegevens de lege regel "Nog geen contactpersoon" of "Nog geen noodcontact" |
| Blok Toestemmingen | Foto ja of nee, met datum en wie het vastlegde (alleen als de club profielfoto's toestaat) |
| Blok Historie | Laatste 5 wijzigingen aan deze speler uit het logboek, met link naar het volledige logboek (alleen clubbeheerder) |
| In fase 2 | Speeltijd, aanwezigheid en statistieken worden hier als extra blokken toegevoegd |
| Acties | Bewerken (S16); Beschikbaarheid wijzigen; via "Meer": Naar ander team, Op vertrokken zetten, Gegevens exporteren (S23) |
| Beschikbaarheid wijzigen | Paneel met keuze beschikbaar, geblesseerd, geschorst of afwezig, en een periode (van en optioneel tot); geen toelichtingsveld, zodat er geen medische gegevens worden vastgelegd. Na de einddatum wordt de speler automatisch weer beschikbaar |
| Naar ander team | Kies team in het gekozen seizoen, type (vast of invaller) en rugnummer; een nieuwe vaste selectie vervangt de oude, invallers komen erbij |
| Op vertrokken zetten | Vertrekdatum kiezen; alle teamlidmaatschappen in het actieve seizoen vervallen; bevestigingsvenster noemt het einde van de bewaartermijn. Terugzetten naar actief kan zolang de speler niet is geanonimiseerd |
| States | Vertrokken: grijze banner met vertrekdatum en einde bewaartermijn; geanonimiseerd: alleen "Geanonimiseerde speler" met teamhistorie zonder naam |
| Acceptatie | Een technisch coördinator ziet geen historie uit het logboek; elke wijziging staat binnen 1 seconde in het logboek |

#### S16 Speler toevoegen of bewerken

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder, technisch coördinator |
| Doel | Speler aanmaken of gegevens wijzigen |
| Weergave | Paneel van rechts over het detail (landschap) of volledig scherm (portret); titel "Speler toevoegen" of "\[naam\] bewerken". Het formulier staat in vijf tabbladen: 01 Basis (verplicht) en 02 Team, 03 Kenmerken, 04 Contact en 05 Toestemming (optioneel); elk tabblad toont "Verplicht" of "Optioneel". Toevoegen opent op Basis, met onderaan "Later aanvullen kan ook": snelkoppelingen naar de optionele tabbladen. Opslaan kan zodra Basis compleet is; een ingevuld tabblad krijgt een vinkje, een tabblad met een fout een rode teller |
| Tabblad 01 Basis (verplicht) | Voornaam\*, tussenvoegsel, achternaam\*, geboortejaar\* (met de leeftijdsklasse eronder); hier verschijnt ook de controle op dubbele spelers |
| Tabblad 02 Team (optioneel) | Team in het gekozen seizoen, type (vast of invaller), rugnummer; voorgevuld als het formulier vanuit een team is geopend |
| Tabblad 03 Kenmerken (optioneel) | Geslacht, KNVB-relatienummer, voorkeursvoet, voorkeursposities (meerkeuze) |
| Tabblad 04 Contact (optioneel): contactpersonen of noodcontacten, de titel volgt de leeftijd | Altijd zichtbaar; titel Contactpersonen bij een speler jonger dan 18, Noodcontacten bij 18 of ouder (wisselt mee zodra het geboortejaar is ingevuld); maximaal 2 met naam, relatie, e-mail, telefoon |
| Tabblad 05 Toestemming (optioneel) | Alleen als de club profielfoto's toestaat: foto ja of nee; bij ja verschijnt foto uploaden |
| Controles | Direct bij het veld: verplichte velden, geboortejaar tussen 1940 en huidig jaar, rugnummer vrij binnen het team, geldig e-mailadres; na invullen van naam en geboortejaar de controle op dubbele spelers |
| Dubbele speler | Melding "Er is al een speler \[naam\] uit \[jaar\]" met link naar die speler en de keuze "Toch toevoegen" |
| Acties | Opslaan; Opslaan en nog een speler toevoegen (houdt het gekozen team vast); Annuleren |
| Acceptatie | Een speler kan worden opgeslagen met alleen voornaam, achternaam en geboortejaar; na opslaan sluit het paneel en is de speler direct geselecteerd in de lijst |

#### S24 Meerdere spelers toevoegen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder, technisch coördinator |
| Doel | Snel een reeks spelers invoeren, bijvoorbeeld na een aanmelddag voor de jeugd |
| Bereikbaar | Spelers › "Speler toevoegen" › Meerdere spelers |
| Weergave | Volledig scherm met een invoertabel; bovenaan optioneel één team voor alle rijen (als vaste selectie) |
| Kolommen | Voornaam\*, tussenvoegsel, achternaam\*, geboortejaar\*, geslacht, KNVB-relatienummer, team (overschrijft de keuze bovenaan) |
| Invoer | Start met 5 lege rijen; Tab en Enter gaan naar het volgende veld; na de laatste rij verschijnt automatisch een nieuwe. Plakken uit een spreadsheet vult meerdere rijen en kolommen tegelijk. Maximaal 50 rijen per keer |
| Controles | Per rij direct: verplichte velden, geldig geboortejaar, mogelijke dubbele speler (oranje markering met link naar de bestaande speler). Onvolledige rijen worden niet opgeslagen en blijven staan |
| Niet in deze invoer | Kenmerken, contactpersonen of noodcontacten en toestemmingen; die vul je later aan via Speler bewerken (S16) |
| Acties | "\[aantal\] spelers opslaan"; rij verwijderen; annuleren met een waarschuwing als er ingevulde rijen zijn |
| Na opslaan | Melding "12 spelers toegevoegd"; opgeslagen rijen verdwijnen, rijen met fouten blijven staan |
| Acceptatie | 20 spelers invoeren lukt zonder de tabel te verlaten; 20 geplakte regels uit Excel komen in de juiste kolommen |

#### S17 Spelers importeren

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Veel spelers in één keer toevoegen of bijwerken |
| Plek | Tabblad Importeren binnen Spelers; stappenwizard met genummerde stappen 01 tot en met 04 volgens flow 6.3; link naar het CSV-sjabloon |
| 01 Bestand | CSV of Excel (.xlsx) slepen of kiezen; maximaal 2.000 regels; scheidingsteken en tekenset automatisch herkend |
| 02 Kolommen | Per kolom een voorgesteld veld; gangbare kolomnamen uit een ledenadministratie worden herkend (bijv. Roepnaam, Relatienummer, Geboortedatum); niet gebruikte kolommen op "Overslaan". Er is geen voorbeeldbestand uit een ledenadministratie; daarom herkent de import kolomnamen ruim (hoofdletters, spaties, gangbare varianten) en kan de gebruiker elke kolom altijd zelf koppelen. Verplicht: voornaam, achternaam en geboortejaar of geboortedatum |
| Privacy bij import | Van een geboortedatum wordt alleen het jaar bewaard; kolommen die niet in het gegevenswoordenboek staan (zoals adres of BSN) worden nooit ingelezen |
| 03 Controle | Drie tellers: nieuw, bijgewerkt (herkend op KNVB-relatienummer, anders op naam en geboortejaar), fout. Foutregels met regelnummer en reden; per regel overslaan of het bestand aanpassen en opnieuw uploaden |
| 04 Teams | Alleen als er een teamkolom is: herkende teams in het gekozen seizoen; onbekende teamnamen koppelen aan een bestaand team of overslaan |
| Uitvoeren | Knop "\[aantal\] spelers importeren"; voortgangsbalk; daarna een samenvatting met "Bekijk geïmporteerde spelers" |
| Ongedaan maken | Binnen 24 uur vanuit de samenvatting of het logboek; verwijdert nieuwe spelers en zet bijgewerkte velden terug, tenzij ze daarna handmatig zijn gewijzigd |
| States | Bestand onleesbaar of te groot (met uitleg wat te doen en de melding dat er niets is ingelezen); alle regels fout (met de waarschijnlijke oorzaak en "Terug naar kolommen"); import bezig (voortgangsbalk; het scherm mag worden gesloten, de import loopt door; zolang hij loopt kan niemand van de club een tweede import starten); import ongedaan gemaakt (verwijderd, teruggezet en blijven staan omdat ze daarna met de hand zijn gewijzigd) |
| Acceptatie | Er wordt niets opgeslagen vóór de knop "\[aantal\] spelers importeren" na de laatste stap; een herhaalde import van hetzelfde bestand maakt geen dubbele spelers; een import van 500 spelers duurt minder dan 30 seconden |

### 7.6 Staf (hoofdmenu 06)

Staf laat zien wie welke rol heeft bij welk team, wie een clubrol heeft en welke uitnodigingen nog openstaan. Het hoofdmenu heeft twee tabbladen: Alle staf en Uitnodigingen.

#### S18 Stafoverzicht

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder (alles); technisch coördinator (alleen lezen, alleen staf van teams binnen zijn lichting(en)) |
| Doel | Zien wie welke rol heeft en waar staf ontbreekt of een uitnodiging blijft hangen |
| Paginakop | Titel "STAF" met het aantal actieve stafleden; primaire knop "Staf uitnodigen" met keuzemenu: Eén persoon (S20), Staf voor een heel team (S29) |
| Tabbladen | Alle staf · Uitnodigingen (met teller van openstaande en verlopen uitnodigingen) |
| Alle staf | Tabel met profielfoto en naam; rollen als labels ("Coach JO11-2", "Trainer JO11-1"); clubrol met bereik ("Technisch coördinator · Onderbouw"); laatst ingelogd; accountstatus als label: "Actief" of "Niet geactiveerd" (uitgenodigd, account nog niet geactiveerd) |
| Uitnodigingen | Tabel met e-mailadres, naam, rollen, verstuurd op en door, verloopt op, status (verstuurd, verlopen). Verlopen uitnodigingen staan bovenaan. Per rij: Opnieuw versturen, Rollen wijzigen, Intrekken |
| Zoeken en filters | Zoeken op naam of e-mailadres; filters op rol, team, lichting, clubrol en "Geen rol in dit seizoen" |
| Selecteren | Meerdere stafleden selecteren: e-mailadressen kopiëren of exporteren (CSV), bijvoorbeeld voor een mailing |
| Lijst en detail | Een tik op een rij opent het staflid-detail (S19) rechts naast de lijst |
| States | Na een seizoenswissel: stafleden zonder rol in het nieuwe seizoen krijgen het label "Geen rol in 2027-2028"; geen staf: lege staat met "Staf uitnodigen" |
| Acceptatie | Aantallen kloppen met Overzicht; een technisch coördinator ziet geen staf buiten zijn lichting(en) |

#### S19 Staflid detail

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder (alles); technisch coördinator (alleen lezen) |
| Doel | Rollen en gegevens van één staflid beheren |
| Weergave | Paneel rechts naast de lijst (landschap) of volledig scherm (portret) |
| Kop | Profielfoto (of initialen), naam, e-mailadres, telefoon, accountstatus en laatst ingelogd |
| Blok Rollen | Rollen per team in het gekozen seizoen; clubrol met bereik (hele club of lichtingen); daaronder de rollen uit eerdere seizoenen (alleen lezen) |
| Blok Kwalificaties | Diploma's (meerkeuze, bijv. Pupillentrainer, UEFA C) en vrije tekst |
| Acties | Profielfoto wijzigen of verwijderen; Rol toevoegen (team en rol); Rol intrekken; Clubrol wijzigen (met bereik); Uitnodiging opnieuw versturen (als het account nog niet is geactiveerd); via "Meer": Toegang tot de club intrekken (alle rollen tegelijk) |
| Beperkingen | De laatste clubbeheerder kan zijn clubrol niet kwijtraken; een clubbeheerder kan zijn eigen clubrol niet zelf intrekken |
| Acceptatie | Intrekken werkt direct, ook in lopende sessies; vastgelegde registraties blijven bewaard met de naam van de auteur; een staflid zonder rollen behoudt zijn account en kan later opnieuw rollen krijgen |

#### S20 Staf uitnodigen

*Diagram: Staf uitnodigen: persoon, rollen per team en clubrol in één paneel (schets Staf uitnodigen · paneel over het stafoverzicht)*

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Een persoon uitnodigen met precies de juiste rollen |
| Bereikbaar | Staf › "Staf uitnodigen"; Overzicht › Snel toevoegen; Club › Clubgegevens › Clubbeheerder toevoegen. Alle staf van één team tegelijk gaat via S29 |
| Weergave | Paneel van rechts met vier genummerde secties: 01 tot en met 03 zoals hieronder, 04 Uitnodigingsmail (optioneel) |
| 01 Persoon | E-mailadres\*, voornaam\*, achternaam\*, telefoon |
| 02 Rollen in teams | Per regel een team (in het gekozen seizoen) en een rol (coach, trainer, assistent, teammanager); regels toevoegen met "Nog een rol" en verwijderen met ✕ |
| 03 Clubrol | Geen, technisch coördinator of clubbeheerder. Bij technisch coördinator verschijnt het bereik: hele club of één of meer lichtingen |
| 04 Uitnodigingsmail | Link "Voorbeeld van de uitnodigingsmail" toont onderwerp en tekst met clubnaam, rollen, knop "Account activeren" en de geldigheid van 14 dagen; optioneel een persoonlijke boodschap (max. 500 tekens) |
| Controles | Minimaal één rol in een team of een clubrol; geldig e-mailadres; dezelfde rol bij hetzelfde team maar één keer |
| Bestaand account | Melding "Deze persoon heeft al een account. De rollen worden direct toegevoegd." Er gaat dan een e-mail met alleen een melding, geen activatielink |
| Openstaande uitnodiging | Melding "Er staat al een uitnodiging open voor dit adres. De rollen worden aan die uitnodiging toegevoegd." |
| Seizoen in voorbereiding | Rollen bij een team in een seizoen in voorbereiding worden vastgelegd; de uitnodiging wordt pas verstuurd bij activeren van dat seizoen |
| Acties | Versturen; Versturen en nog iemand uitnodigen (paneel blijft open, velden leeg) |
| Acceptatie | Volgt flow 6.2; de uitnodiging staat direct in het tabblad Uitnodigingen; een geannuleerd paneel verstuurt niets |

#### S29 Staf voor een team

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | In één keer alle staf en rechten voor een team regelen: bestaande stafleden een rol geven, nieuwe mensen uitnodigen en rollen intrekken |
| Bereikbaar | Teamdetail › tabblad Staf › "Staf instellen"; Staf › "Staf uitnodigen" › Staf voor een heel team. Stap 02 van Team toevoegen (S13) en stap 04 van Nieuw seizoen (S10) gebruiken dezelfde invoer |
| Weergave | Volledig scherm met bovenaan het team (keuzelijst) en daaronder een invoertabel |
| Huidige staf | Bovenaan de rollen die al bij dit team horen, met per rij "Intrekken" |
| Kolommen | Persoon (zoeken op naam of e-mailadres in de bestaande staf, of een nieuw e-mailadres), voornaam en achternaam (alleen bij een nieuw adres), rol (coach, trainer, assistent, teammanager), status (bestaand staflid, nieuwe uitnodiging, heeft deze rol al) |
| Snel vullen | "Staf overnemen van \[zelfde team vorig seizoen\]" en "Staf kopiëren van ander team" vullen de tabel; daarna aan te passen |
| Invoer | Start met 4 lege rijen; Tab en Enter gaan naar het volgende veld; plakken uit een spreadsheet (e-mailadres, voornaam, achternaam, rol) vult meerdere rijen |
| Controles | Geldig e-mailadres, rol verplicht, dezelfde persoon met dezelfde rol maar één keer; zonder coach de hint "Dit team heeft nog geen coach" (niet blokkerend) |
| Bevestigen | Samenvatting vóór versturen: "2 stafleden krijgen een rol, 2 nieuwe uitnodigingen, 1 rol wordt ingetrokken". Knop "Toekennen en versturen" |
| Na versturen | Terug naar het teamdetail, tabblad Staf, met de melding "Staf van JO11-2 bijgewerkt" |
| Seizoen in voorbereiding | Rollen worden vastgelegd; uitnodigingen gaan pas weg bij activeren van het seizoen |
| Acceptatie | Een staf van 4 personen is in één handeling ingesteld; er wordt niets verstuurd of ingetrokken zonder de bevestiging; uitnodigingen volgen verder flow 6.2 |

### 7.7 Privacy en logboek (hoofdmenu 08)

Privacy en logboek is alleen voor de clubbeheerder. Hier legt de club verantwoording af over wat er met gegevens gebeurt: wie wat heeft gedaan (Logboek), welke AVG-verzoeken zijn afgehandeld (Privacyverzoeken) en welke gegevens binnenkort worden geanonimiseerd (Bewaartermijnen).

#### S22 Logboek

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Terugzien wie wat wanneer heeft gewijzigd of ingezien, om te controleren en fouten te herstellen |
| Bereikbaar | Privacy en logboek › Logboek; ook via "Alles in het logboek" op Overzicht en het blok Historie in het spelerdetail |
| Weergave | Chronologische lijst, nieuwste bovenaan, gegroepeerd per dag. Per regel: tijd, wie (profielfoto en naam, of "Systeem" bij automatische acties), actie, object als link en een korte samenvatting ("Rugnummer 7 → 9") |
| Detail | Tik op een regel: paneel met alle gewijzigde velden (oude en nieuwe waarde) en het kanaal (beheermodule, coach-app, import, systeem, support, platformbeheer, MCP-koppeling; besluit D7, datamodel, en B12, API) |
| Wat wordt vastgelegd | Aanmaken, wijzigen, archiveren en verwijderen; inzien van spelergegevens (spelerdetail en export; besluit B4, API); importeren en exporteren; rollen toekennen en intrekken; inloggen en mislukte inlogpogingen van clubbeheerders; privacyverzoeken; anonimiseren |
| Zoeken en filters | Periode, persoon, soort object (speler, team, staf, seizoen, club), actie en kanaal; zoeken op naam van het object |
| Acties | Exporteren als CSV (met de actieve filters); import ongedaan maken vanaf de importregel (binnen 24 uur) |
| Privacy | Na anonimiseren van een speler of staflid toont het logboek "Geanonimiseerde speler" of "Voormalig staflid" in plaats van de naam; persoonsgegevens in de oude en nieuwe waarden worden dan gewist (besluit D6, datamodel) |
| Bewaren | 2 jaar, daarna automatisch verwijderd; niemand kan regels wijzigen of verwijderen |
| Acceptatie | Elke wijziging staat binnen 1 seconde in het logboek; filteren over 2 jaar logboek geeft resultaat binnen 2 seconden |

#### S23 Privacyverzoeken

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | AVG-verzoeken van spelers, ouders of staf aantoonbaar en op tijd afhandelen: inzage, export, correctie, verwijderen of anonimiseren |
| Bereikbaar | Privacy en logboek › Privacyverzoeken; "Gegevens exporteren" in het spelerdetail (S15) start hier een verzoek |
| Weergave | Knop "Nieuw verzoek" en een lijst van verzoeken met datum van ontvangst, persoon, soort, ingediend door, uiterste datum, status (open, afgehandeld) en uitgevoerd door. Open verzoeken staan bovenaan |
| Nieuw verzoek | Wizard in drie stappen: 01 Persoon (speler of staflid zoeken, ook vertrokken), 02 Verzoek (soort; ingediend door de persoon zelf, een ouder of verzorger, of anders; datum van ontvangst), 03 Uitvoeren |
| Termijn | De uiterste datum is de ontvangstdatum plus één maand (AVG). Open verzoeken tonen "Afhandelen vóór \[datum\]"; vanaf 7 dagen voor die datum komt er een signaal op Overzicht |
| Inzage | Leesbaar overzicht van alle gegevens over de persoon, als PDF te downloaden |
| Export | Alle gegevens als JSON en als PDF |
| Correctie | Opent Speler bewerken (S16) of het staflid-detail (S19) |
| Anonimiseren | Naam, contactpersonen, noodcontacten, foto en KNVB-relatienummer worden gewist; de speler heet daarna "Geanonimiseerde speler". Wedstrijd- en teamcijfers blijven kloppen. Bij staf blijven registraties bewaard met "Voormalig staflid" als auteur |
| Volledig verwijderen | Alle gegevens van de persoon gaan weg, ook diens bijdrage aan team- en wedstrijdcijfers; het systeem raadt anonimiseren aan |
| Bevestigen | Anonimiseren en verwijderen vragen om het overtypen van de naam van de persoon |
| Acceptatie | Elk verzoek staat met uitkomst in het logboek; na anonimiseren is de persoon niet meer te vinden via zoeken, filters of export |

#### S32 Bewaartermijnen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Zien welke vertrokken spelers binnenkort worden geanonimiseerd en dat zo nodig bijsturen |
| Bereikbaar | Privacy en logboek › Bewaartermijnen; signaal "Bewaartermijn verloopt" op Overzicht |
| Inhoud | Bovenaan de ingestelde bewaartermijn met een link naar Instellingen (S31). Daaronder het blok "Binnen 30 dagen" en de volledige lijst van vertrokken spelers met vertrekdatum en datum van anonimiseren, eerstvolgende bovenaan. Rekenregel: datum van anonimiseren = vertrekdatum plus de ingestelde termijn, waarbij één seizoen telt als 12 maanden (vertrokken op 1 oktober 2026 bij een termijn van 2 seizoenen: anonimiseren op 1 oktober 2028). Het anonimiseren gebeurt in de nacht na die datum. Een gewijzigde termijn rekent alle datums direct opnieuw uit |
| Acties | Per speler: Terugzetten naar actief (de termijn stopt); Nu anonimiseren (met bevestiging) |
| Automatisch | Een dagelijkse taak anonimiseert spelers op hun datum (API-04); de clubbeheerder krijgt 30 dagen vooraf een signaal op Overzicht |
| Acceptatie | Geen speler wordt geanonimiseerd zonder dat hij minimaal 30 dagen in deze lijst heeft gestaan; elke anonimisering staat in het logboek |

### 7.8 Analyse (hoofdmenu 04)

#### S28 Analyse

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Technisch coördinator (eigen lichting(en) of hele club); clubbeheerder (hele club) |
| Doel | Een hele lichting overzien en analyseren zonder zelf een team te hebben: bezetting en doorstroom vanaf fase 1; ranglijst, speeltijd, aanwezigheid, resultaten en ontwikkeling vanaf fase 2 |
| Weergave | Paginakop "ANALYSE" met rechts de knop "Exporteren"; daaronder de filterbalk en de tabbladen |
| Filterbalk | Lichting (technisch coördinator: alleen eigen lichtingen), seizoen (ook eerdere seizoenen), categorie en team. De laatst gekozen filters worden per gebruiker onthouden |
| Tabbladen | Bezetting · Doorstroom · Ranglijst · Speeltijd · Aanwezigheid · Resultaten · Ontwikkeling. De laatste vijf vullen zich vanaf fase 2; in fase 1 tonen ze "Beschikbaar zodra de coach-app in gebruik is" |
| Bezetting: kerncijfers | Vier tegels bovenaan, binnen de filters: teams, spelers, spelers zonder team, teams zonder coach |
| Bezetting: tabel per team | Per team: teamnaam, spelvorm, vaste spelers, invallers, spelers op het veld, verschil (bijv. "+3" of "−2", met oranje stip bij een tekort), coach (ja of nee), overige staf. Sorteerbaar op elke kolom; tik op een team opent S12 |
| Bezetting: leeftijdsopbouw | Staafdiagram met het aantal spelers per geboortejaar binnen de filters, per staaf verdeeld in jongens, meisjes en onbekend; tik op een staaf toont de spelers van dat jaar |
| Doorstroom (fase 1) | Tabel per geboortejaar met de kolommen: vorig seizoen, behouden, nieuw, vertrokken, naar andere lichting en dit seizoen, plus een totaalregel en het percentage behouden. Wie tijdens of per eind van het vorige seizoen is gestopt, telt mee bij vorig seizoen en bij vertrokken (besluit 23 december 2026). Tik op een getal toont de spelers. Zonder vorig seizoen: "Doorstroom is beschikbaar vanaf het tweede seizoen" |
| Ranglijst (fase 2) | Keuze van de maatstaf (speeltijd, opkomst bij trainingen, doelpunten, assists, beoordeling gemiddeld of per onderdeel) en de groep (lichting, categorie of team). Genummerde lijst met rangnummer, profielfoto of initialen, naam, team, waarde en verschil met het groepsgemiddelde. Schakelaar Top of Onderkant en het aantal (10, 25 of alle) |
| Speeltijd (fase 2) | Speeltijdverdeling per team (gemiddelde, laagste en hoogste); spelers die structureel minder spelen dan een instelbare grens, standaard 50% van het teamgemiddelde |
| Aanwezigheid (fase 2) | Trainingsopkomst per team en per speler, met verloop per maand |
| Resultaten (fase 2) | Per team aantal wedstrijden, gewonnen, gelijk, verloren en doelsaldo |
| Ontwikkeling (fase 2) | Gemiddelde beoordeling per onderdeel van het beoordelingskader, per team en per geboortejaar; ontwikkeling van een speler over meerdere seizoenen |
| Seizoen in voorbereiding | Bezetting en Doorstroom tonen boven de cijfers een kader "In voorbereiding · Voorlopige cijfers" met wat nog niet vaststaat; de seizoenkeuze noemt de status achter de naam en een export vermeldt hem in de filterregel (besluit 23 december 2026) |
| Uitleg bij kolommen | Elke kolomkop die uitleg nodig heeft, toont die bij stilstaan met de muis, bij focus met het toetsenbord en bij een tik op een tablet; een stippellijn onder de kop laat zien dat er uitleg is (besluit 23 december 2026) |
| Doorklikken | Elke grafiek en tabel opent de onderliggende teams of spelers (S12, S15) |
| Exporteren | Het actieve tabblad als PDF-rapport of als CSV; altijd binnen het bereik van de gebruiker |
| Privacy | Ranglijsten, ook van jeugdspelers, zijn alleen zichtbaar voor de technisch coördinator en de clubbeheerder binnen hun bereik, nooit voor spelers, ouders of in de coach-app (LF-10) |
| States | Te weinig gegevens voor een betrouwbaar beeld (bijv. minder dan 3 wedstrijden): melding bij het betreffende blok; geen lichting als bereik ingesteld: melding met verwijzing naar de clubbeheerder |
| Acceptatie | Een technisch coördinator ziet nooit gegevens buiten zijn lichting(en), ook niet via filters, doorklikken of export; aantallen per team kloppen met het teamdetail (S12) en met Overzicht |

**Voor Claude Design.** Ontwerp het tabblad Bezetting gevuld (lichting Onderbouw van De Waterkant: 9 teams, 117 spelers) en het tabblad Doorstroom; ontwerp Ranglijst alvast met voorbeeldwaarden, zodat het in fase 2 klaarligt.

### 7.9 E-mails

Het platform verstuurt in fase 1 vijf e-mails, allemaal over uitnodigingen, inloggen en beveiliging. Meldingen voor de clubbeheerder (zoals verlopen uitnodigingen, bewaartermijnen en privacyverzoeken) zijn geen e-mail maar signalen op Overzicht.

**Opmaak.**

- Clubstijl: clublogo bovenaan, knop in kleur 1 van de club (met automatische tekstkleur, 2.2), tekst donker op wit; maximaal 600 px breed; werkt ook in donkere modus van e-mailprogramma's.
- Afzender "\[clubnaam\] via langshetveld.nl" vanaf een vast adres zonder antwoordmogelijkheid; voettekst "Verstuurd via langshetveld.nl namens \[clubnaam\]" met de reden waarom de ontvanger deze e-mail krijgt.
- E-mails over het account zelf (E03 t/m E05) gebruiken de clubstijl als de gebruiker bij één club hoort; bij meerdere clubs de stijl van langshetveld.nl.
- Elke e-mail heeft ook een platte-tekstversie; de link onder de knop staat ook als tekst in de e-mail.

| ID | E-mail | Wanneer | Onderwerp | Inhoud | Knop | Geldig |
| --- | --- | --- | --- | --- | --- | --- |
| E01 | Uitnodiging | Nieuw account via S20, S29 of P02 | \[Naam uitnodiger\] nodigt je uit voor \[clubnaam\] | Begroeting met voornaam; wie uitnodigt; de rollen als lijst; optioneel de persoonlijke boodschap; twee zinnen over wat langshetveld.nl is | Account activeren | 14 dagen |
| E02 | Nieuwe rol | Bestaand account krijgt een of meer rollen | Je hebt een nieuwe rol bij \[clubnaam\] | De nieuwe rollen en wie ze heeft toegekend; de rollen die de persoon al had blijven genoemd | Naar langshetveld.nl | n.v.t. |
| E03 | Wachtwoord herstellen | Aangevraagd via S03 | Stel een nieuw wachtwoord in | Uitleg en de zin "Heb je dit niet aangevraagd? Dan kun je deze e-mail negeren." | Nieuw wachtwoord instellen | 1 uur |
| E04 | E-mailadres bevestigen | Nieuw e-mailadres in S21; naar het nieuwe adres | Bevestig je nieuwe e-mailadres | Uitleg dat het adres pas na bevestigen wordt gebruikt | E-mailadres bevestigen | 24 uur |
| E05 | Beveiligingsmelding | Wachtwoord gewijzigd, e-mailadres gewijzigd (naar het oude adres), tweestapsverificatie aan- of uitgezet; nieuwe clubsleutel voor de MCP-koppeling (aan alle clubbeheerders) | Er is iets gewijzigd aan je account | Wat er is gewijzigd en wanneer, met apparaat en browser (geen plaats; besluit A6, authenticatie); "Was jij dit niet? Neem direct contact op met je clubbeheerder." | Geen | n.v.t. |

**Voor Claude Design.** Ontwerp E01 volledig in de kleuren van De Waterkant en in de stijl van langshetveld.nl; de andere e-mails volgen hetzelfde sjabloon.

## 8. Back-end en API

De API is in fase 1 compleet voor alle beheerobjecten en bevat al de opslag voor wedstrijden, trainingen en gebeurtenissen, zodat fase 2 en 3 alleen schermen hoeven toe te voegen. Alle paden vallen onder een club: `/clubs/{clubId}/…`.

| Resource | Bewerkingen | Opmerkingen |
| --- | --- | --- |
| Sessie en account | Inloggen (alleen met wachtwoord), uitloggen, wachtwoord herstellen, tweestapsverificatie, profiel | Sessiesleutel in een beveiligde cookie, alleen in hash bewaard; verloopt bij geen gebruik en wordt vernieuwd bij inloggen; sessies direct intrekbaar (besluit A2, authenticatie) |
| Clubs | Lijst (platformbeheer), ophalen, wijzigen, archiveren | Aanmaken alleen door platformbeheerder |
| Clubinstellingen | Ophalen, wijzigen |  |
| Accommodaties en velden | CRUD | Verwijderen geblokkeerd bij gebruik |
| Seizoenen | CRUD, activeren, doorschuiven (concept en uitvoeren) | Doorschuiven is één transactie |
| Teams | CRUD, archiveren | Filter op seizoen en categorie |
| Spelers | CRUD, zoeken, verplaatsen, status vertrokken | Zoeken op naam en KNVB-relatienummer |
| Teamlidmaatschappen | Toevoegen, wijzigen, verwijderen, bulk toevoegen |  |
| Staf en rollen | Lijst, ophalen, rollen toekennen en intrekken |  |
| Uitnodigingen | Versturen, opnieuw versturen, intrekken, accepteren | Link bevat eenmalig token, geldig 14 dagen |
| Imports | Uploaden, voorbeeld en controle, uitvoeren, ongedaan maken | Asynchroon met statusopvraag |
| Logboek (audit-log) | Lijst met filters, export | Alleen lezen |
| Privacyverzoeken | Inzage, export, anonimiseren, verwijderen | Export als JSON en PDF |
| Wedstrijden, trainingen, gebeurtenissen | CRUD; gebeurtenissen alleen toevoegen en corrigeren | Geen schermen in fase 1; idempotent via client-ID |

**Overige back-end-eisen.**

- **API-01** Elk verzoek wordt gecontroleerd op club en rol volgens de rechtenmatrix (hoofdstuk 5).
- **API-02** Elke wijziging van spelergegevens wordt in het logboek geschreven, en elke inzage van de gegevens van één speler: het openen van het spelerdetail (S15, één regel per persoon per speler per uur) en elke export. Lijsten, zoekresultaten, Overzicht en Analyse worden niet gelogd (besluit B4, API).
- **API-03** E-mails (E01 t/m E05, zie 7.9) worden in het Nederlands verstuurd vanuit een vast afzenderadres, in de stijl van de club.
- **API-04** Een dagelijkse taak anonimiseert spelers na afloop van de bewaartermijn en toont 30 dagen vooraf een signaal op Overzicht (geen e-mail).
- **API-05** Fouten geven een vaste structuur terug (code, melding in het Nederlands, veld), zodat de interface ze bij het juiste veld kan tonen.
- **API-06** De API-specificatie wordt automatisch gepubliceerd (OpenAPI) en bijgewerkt bij elke release.
- **API-07** Ook deze resources horen bij fase 1: Lichtingen (CRUD); Spelvormen per club en seizoen (lezen, wijzigen, herstellen naar standaard); KNVB-standaarden (platformbeheer: versies, publiceren); Overzicht (kerncijfers en signalen in één verzoek); Analyse (bezetting, doorstroom, ranglijsten, export); Bewaartermijnen (lijst, terugzetten, nu anonimiseren); Bestanden (logo en profielfoto's uploaden, bijsnijden, verwijderen).
- **API-08** Elk verzoek wordt naast club en rol ook gecontroleerd op de versie van de club en de uitzonderingen (4.12). Een functie buiten de versie geeft de foutcode functie\_niet\_in\_versie (API-05). De API levert per club en gebruiker de lijst met beschikbare functies, zodat beheermodule en coach-app vergrendelde onderdelen kunnen tonen of verbergen. Resource Abonnement: lezen voor de clubbeheerder, lezen en wijzigen voor de platformbeheerder.

## 9. Definition of Done en open vragen

Fase 1 is af als de fictieve pilotclub v.v. De Waterkant (2.6) zonder hulp van ons volledig is ingericht door een testgebruiker in de rol van clubbeheerder (Gate 1 uit het algemene tabblad).

**Gate 1 is gehaald** (besluit van Martijn, 23 december 2026), met v.v. Lindewaard als fictieve club in plaats van De Waterkant. De stand per punt staat in `docs/backlog/README.md`.

**Definition of Done fase 1.**

- [ ] Alle 38 schermen zijn ontworpen in de states uit 2.4 en door de product owner goedgekeurd
- [ ] Alle schermen zijn gebouwd en werken op tablet (landschap en portret) en op computer (vanaf 1280 px)
- [ ] Alle API-resources uit hoofdstuk 8 zijn gebouwd, gedocumenteerd en getest
- [ ] De rechtenmatrix is per rol automatisch getest op de API
- [ ] De vier kernflows uit hoofdstuk 6 zijn end-to-end getest met de voorbeeldclub
- [ ] Een import van 500 spelers verloopt foutloos, zowel uit CSV als uit Excel
- [ ] Verwerkersovereenkomst en privacyverklaring zijn beschikbaar (verschoven naar fase 2, besluit J8 in `09-juridische-teksten.md`)
- [ ] De pilotclub De Waterkant is met de voorbeelddata uit 2.6 (18 teams, 320 spelers, 45 stafleden) zelfstandig ingericht

**Open vragen fase 1.**

Er zijn geen open vragen meer: alle beslispunten van fase 1 zijn verwerkt.
