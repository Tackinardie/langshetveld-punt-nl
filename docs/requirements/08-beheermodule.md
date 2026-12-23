# Beheermodule in React (stap 5)

Ontwerp voor het bouwen van de schermen van fase 1 (`02-fase-1-back-end-en-beheer.md`, hoofdstuk 2, 3 en 7) op de API van stap 3. De ontwerpen in `docs/ontwerp/` en het design system in `docs/design-system/` zijn de bron voor opmaak en teksten. Besluiten V1–V5 staan onderaan.

## Uitgangspunten

- **De ontwerpen zijn het doel.** Elk scherm volgt het ontwerp met dezelfde opmaak en teksten, met de toestanden uit 2.4 (gevuld, leeg, laden, fout, geen rechten, bevestiging, onopgeslagen wijzigingen, gewijzigd door een ander).
- **Eén bron voor regels.** Validatie en types komen uit `packages/shared` (dezelfde zod-schema's als de API). De front-end herhaalt geen regels en toont de fouten van de API per veld.
- **De API beslist over rechten.** Menu's en knoppen volgen de rechtenmatrix uit `packages/shared/src/rechten.ts`, zodat een gebruiker niets ziet wat hij niet mag. De API controleert altijd zelf; bij een directe link volgt Geen toegang (S35) of Niet in deze versie.
- **Indeling naar vensterbreedte** (2.1): vanaf 1100 px landschap, van 700 tot 1100 px portret, daaronder de melding "Beheer werkt op tablet of computer" (S35).
- **Toegankelijk** (WCAG 2.1 AA): toetsenbord, focusrand, labels bij velden, status met icoon én tekst, "beperk beweging".

## Opbouw van de app

| Onderdeel | Keuze |
| --- | --- |
| Adressen | `/inloggen`, `/uitnodiging/…`, `/wachtwoord/…`, `/bevestigen/…` (toegang, zoals de links in de e-mails), `/tweestap-instellen`, `/kiezen` (S05), `/wachten` (S33), `/profiel` (S21), `/beheer/…` (club), `/platform/…` (platformbeheer) |
| Opmaak | De CSS van de ontwerpen (`docs/ontwerp/css/`, klassen `lhv-…`) wordt de stylesheet van de app; React-componenten gebruiken dezelfde klassen |
| Iconen | Tabler Icons (MIT) als React-componenten, lijndikte 1,5 |
| Lettertypes | Barlow, Barlow Condensed en IBM Plex Mono als bestanden in de app (`docs/design-system/fonts`) |
| Clubkleuren | Uit S30, bij het openen van de club gezet als `--kleur-1..3` en `--op-kleur-1..3` |
| Gegevens ophalen | TanStack Query: laden, opnieuw proberen, verversen na opslaan |
| Formulieren | Eigen kleine formulierlaag met de zod-schema's uit `packages/shared`, versie (B5) en waarschuwing bij weggaan |
| Tests | Vitest met Testing Library voor componenten; Playwright voor de schermen tegen de echte API met voorbeelddata van De Waterkant |

## Besluiten

| # | Onderwerp | Voorstel | Waarom |
| --- | --- | --- | --- |
| V1 | Volgorde en opdeling | Eén pull request per deel: (1) fundament en toegang: app-opbouw, vaste componenten, beheerband, menubalk, bovenbalk met contextwisselaar en seizoenkiezer, S01–S05, S33–S35 en S21 Mijn profiel; (2) Overzicht en Club: S06, S07, S30, S31, S08, S26, S27; (3) Seizoenen: S09, S10; (4) Teams: S11–S13, S25; (5) Spelers: S14–S17, S24; (6) Staf: S18–S20, S29; (7) Privacy en logboek: S22, S23, S32; (8) Analyse: S28 met Niet in deze versie; (9) Platformbeheer: P01–P03 | Zonder inloggen en de vaste componenten is geen enkel scherm te gebruiken; daarna de volgorde waarin een nieuwe club start (6.1): club inrichten, seizoen, teams, spelers, staf |
| V2 | Hoe je de schermen beoordeelt | Bij elk deel schermafdrukken van de schermen in landschap en portret, in het standaardpalet en in De Waterkant, gemaakt met Playwright tegen de echte API en de voorbeelddata. Ik stuur ze mee bij de pull request, naast het ontwerp. Een testomgeving om zelf door te klikken komt er zodra de uitrol is ingericht (jouw openstaande punt) | Je kunt elk deel beoordelen zonder iets te installeren; de schermafdrukken tonen ook de lege toestand, fouten en de rechten per rol |
| V3 | Geen externe diensten in de browser | Lettertypes, iconen en scripts komen allemaal van app.langshetveld.nl: geen Google Fonts, geen CDN, geen analytics of foutmeldingsdienst van derden. Fouten in de browser gaan naar het eigen logboek van de API zonder persoonsgegevens | Geen IP-adressen of gebruik naar derden (AVG); past bij T5 (alles bij één aanbieder in Amsterdam) |
| V4 | Club in het adres | Het adres bevat geen club: `/beheer/spelers`. De gekozen club geldt per tabblad (bewaard in het tabblad, bij openen de laatste keuze van het account, A8g). Wie meer clubs heeft, kan in twee tabbladen twee clubs openen; een directe link opent in de club van dat tabblad. Platformbeheer heeft eigen adressen onder `/platform/` | Korte, leesbare adressen (BEH-ID-07); platformbeheer en een club zijn nooit tegelijk open in hetzelfde tabblad (BEH-ID-11). Een link naar een speler van een andere club geeft Niet gevonden (S35) |
| V5 | Seizoen in het adres | Het gekozen seizoen staat in het adres (`?seizoen=2025-2026`) zodra het niet het actieve seizoen is; zonder parameter het actieve seizoen. Een afgesloten seizoen toont de banner alleen-lezen | Een link naar een afgesloten seizoen opent dat seizoen; standaard altijd het actieve, zoals in de ontwerpen van de seizoenkiezer |

Vastgesteld op 15 december 2026.

| # | Onderwerp | Besluit | Waarom |
| --- | --- | --- | --- |
| V6 | Backlog en overdrachtsspecificatie (stap 6) | De backlog dekt fase 1 als overdracht: epics en user stories per scherm met acceptatiecriteria, status (gebouwd, afwijking, open, niet gemeten) en verwijzingen naar ontwerp, code en tests. Markdown in `docs/backlog/`, niet als GitHub Issues. Een backlog voor fase 2 en 3 volgt zodra er schermontwerpen voor de coach-app zijn | Fase 1 is gebouwd; de backlog dient als overdracht en als afvinklijst voor de acceptatietest van Gate 1. In de repo blijft hij bij de requirements en is hij via een pull request te reviewen |

Vastgesteld op 20 december 2026.

## Keuzes bij de bouw

### Deel 1: fundament en toegang

**Gebouwd.** App-opbouw met router, verbinding met de API, meldingen (toast), laden (skelet), formuliervelden, paneel van rechts en keuzemenu; beheerband, menubalk per recht (met slotje bij een functie buiten de versie), bovenbalk met clublogo, contextwisselaar en seizoenkiezer, banner bij een ander seizoen dan het actieve; S01 Inloggen, S34 Tweestapscode, S03 Wachtwoord vergeten en nieuw wachtwoord, S02 Account activeren (met verlopen link en nieuwe uitnodiging aanvragen), S04 Tweestap instellen met herstelcodes, S05 Contextkeuze, S33 Wachtscherm, S35 Geen toegang, Niet gevonden en Telefoon, S21 Mijn profiel en het bevestigen van een nieuw e-mailadres. De overige hoofdmenu's tonen "Volgt in deel N".

**Technische keuzes.**

- De gekozen club, met de werkplek van de gekozen rol (Beheer of Coach-app), staat per tabblad in `sessionStorage` (V4). "Onthoud mijn keuze" bewaart de club bij het account (`PUT /v1/auth/keuze`); de werkplek niet, die is bij een volgende keer Beheer als je daar een rol hebt.
- Een clubkleur met te weinig contrast (geen 4,5:1 met donkere of lichte tekst) valt in de app terug op de standaardkleur van die plek. De tekstkleur op een clubkleur kiest het systeem (`packages/shared/src/kleur.ts`).
- Het clublogo zonder afbeelding toont twee letters uit de naam ("WK" voor v.v. De Waterkant).
- De QR-code voor tweestapsverificatie wordt in de browser gemaakt (pakket `qrcode`); het geheim gaat nergens anders heen (V3).
- De zes codevakken versturen de code zodra het zesde cijfer er staat; plakken werkt ook. Daarom geen aparte knop "Bevestigen" in S04.
- Mijn profiel staat in de omgeving waar je werkt: in beheer met menubalk, in platformbeheer met die van het platform, en anders (staf zonder beheerrol, telefoon) als losse pagina met een terugknop.
- Nieuw in de API voor S21: `PATCH /v1/auth/ik` (naam, telefoon, diploma's) en `DELETE /v1/auth/sessies/:id` (één andere sessie uitloggen); migratie 0021 geeft de inlogmodule schrijfrecht op die kolommen.
- `pnpm --filter @langshetveld/api db:demo` maakt na de voorbeelddata inlogaccounts voor De Waterkant (clubbeheerder, technisch coördinator die ook coach is, trainer, platformbeheerder) en een afgesloten seizoen 2025-2026; alleen lokaal. `apps/web/scripts/schermafdrukken.cjs` maakt daarmee de schermafdrukken (V2).

**Afwijkingen van ontwerp of specificatie.**

- S02 verlopen link: zonder datum van verlopen en naam van de clubbeheerder, want de API geeft alleen de toestand van de link. De tekst noemt "de clubbeheerder".
- S02 en S21: een profielfoto uploaden kan nog niet; daar is nog geen API voor. S02 zegt dat het later via Mijn profiel kan; S21 toont de initialen.
- S05, de bovenbalk, de beheerband, Mijn profiel en het wachtscherm tonen bij een technisch coördinator het bereik: "Hele club" of de namen van de lichtingen (zoals "Onderbouw").
- S33 toont het seizoen alleen bij de eerst gekozen club.
- S33 is licht en in de clubkleuren; het ontwerp was donker (besluit 22 december 2026, zie fase 1, S33).
- S35 Telefoon: zonder de knop "Link naar mijn e-mail sturen" (daar is geen API voor).
- Gebruiksvoorwaarden en privacyverklaring zijn nog lege pagina's met "volgt vóór de livegang".
- Tellers in de menubalk (Could) komen met Overzicht en Staf in deel 2 en 6.

### Deel 2: Overzicht en Club

**Gebouwd.** S06 Overzicht (welkomstchecklist, kerncijfers, Aandacht nodig met openklapbare groepen, recente activiteit, Snel toevoegen; voor de technisch coördinator de eigen lichting en Jouw bereik), stippen in de menubalk, en Club met de tabbladen S07 Clubgegevens, S30 Huisstijl (kleuren met contrastcontrole, logo uploaden met bijsnijden, live voorbeeld), S31 Instellingen (met bevestiging bij gevolgen), S08 Accommodaties (plattegrond met slepen en draaien, achtergrond, velden, bezetting per week), S26 Spelvormen (bewerken, herstellen naar de KNVB-standaard, nieuwere KNVB-standaard overnemen, veteranencategorieën) en S27 Lichtingen. Gedeelde onderdelen: venster ter bevestiging, waarschuwing bij niet-opgeslagen wijzigingen (ook bij wisselen van tabblad), lege staat, laadfout met Opnieuw proberen, schakelaar, segmentknop en keuzekaarten.

**Technische keuzes.**

- Plattegrond: de positie van een veld is het midden van het veld, als fractie (0–1) van het vlak; de schaal is vast (105 m ≈ 270 px op een vlak van 620 × 440). Velden zonder positie komen linksboven in een rij. De voorbeelddata zet de velden van Sportpark De Kade zo neer.
- Bezetting: het rooster toont minstens 17:00–22:00 en groeit mee met eerdere of latere trainingen (binnen 08:00–23:00). Bij overlap staan de blokken naast elkaar en wordt het rooster breder, met horizontaal scrollen. Zonder eigen keuze staat het eerste (deel)veld met trainingen open.
- Logo: een SVG of vierkante afbeelding gaat direct naar de API; een rechthoekige afbeelding eerst door het bijsnijdvenster (vierkant vak, slepen en grootte). De API snijdt bij met de gekozen uitsnede.
- Een clubkleur die lijkt op een statuskleur (rood, oranje, groen) krijgt de hint "Lijkt op de kleur voor meldingen" (`lijktOpStatuskleur` in `packages/shared/src/kleur.ts`); opslaan blijft mogelijk.
- Stippen in de menubalk alleen bij signalen met ernst Aandacht; het Overzicht ververst elke minuut.
- Lokaal zonder MinIO geeft de geheugenopslag van de API een `data:`-link met de afbeelding zelf, zodat de browser niets van een andere host laadt (V3). Tests houden de nep-link waar de sleutel in staat.
- `schermafdrukken.cjs` heeft een derde argument (`alles`, `deel1` of `deel2`); deel 2 opent panelen en vensters zonder op te slaan.

**Afwijkingen van ontwerp of specificatie.**

- Snel toevoegen, Seizoen activeren en links naar Teams, Spelers, Staf en Privacy wijzen naar schermen die in een later deel komen; tot dan toont de app daar "Volgt in deel N".
- Korte naam in S07 is niet verplicht (het ontwerp toont een sterretje, de API en het datamodel niet).
- Een technisch coördinator met de hele club als bereik ziet bij Jouw bereik "Hele club".

### Deel 3: Seizoenen

**Gebouwd.** S09 Seizoenen (tijdlijn met Vandaag, kaart per seizoen met tellers, acties Bekijken, Einddatum wijzigen, Activeren en Verwijderen, het venster Activeren met de gevolgen en een vinkje vóór de startdatum, uitleg "Zo werkt het" bij één seizoen) en S10 Nieuw seizoen: de wizard in vijf stappen (seizoen en spelvormen, teams, spelers, staf, controle) als volledig scherm zonder menubalk.

**Technische keuzes.**

- Het concept wordt bewaard in de API. In stap 02 tot en met 04 slaat elke wijziging direct op ("Concept bewaard · 12:09"); de velden van stap 01 bij Volgende, bij een klik op een andere stap of bij Sluiten. Wie de wizard later opent, komt terug bij de laatst bereikte stap. Een stap verder dan de bereikte stap kan alleen via Volgende.
- "Concept weggooien" staat in het menu (···) van de wizard, met een bevestiging.
- De wizard is een eigen route (`/beheer/seizoenen/nieuw`) en toont alleen de beheerband; de rest van de app-opbouw valt weg.
- De tijdlijn in S09 toont hoogstens de drie nieuwste seizoenen, elk even breed; oudere seizoenen staan alleen in de lijst.
- Bij een naamconflict in stap 02 verschijnt het invoervak voor het volgnummer met het eerste vrije nummer als hint; Seizoen aanmaken blijft uit tot alle conflicten zijn opgelost.
- `schermafdrukken.cjs` kent nu ook `deel3`: dat doorloopt de wizard, maakt het seizoen aan en verwijdert het weer, zodat de voorbeelddata gelijk blijft (op het bewaarde concept na).

**Afwijkingen van ontwerp of specificatie.**

- Stap 04 kiest alleen uit bestaande stafleden (zoals al vastgelegd in `06-api.md`). Iemand nieuw uitnodigen doet de clubbeheerder na het aanmaken via Staf instellen (S29). In de samenvatting heet de regel daarom "Nieuw in een team" in plaats van "Nieuwe uitnodigingen".
- Bekijken van een seizoen in voorbereiding of een afgesloten seizoen opent het Overzicht met de seizoenkiezer op dat seizoen (V5); de eigen schermen voor teams en spelers komen in deel 4 en 5.

### Deel 4: Teams

**Gebouwd.** S11 Teams (groepen per categorie, zoeken, filters Categorie en Signaal, rijmenu met Bewerken en Archiveren, tabblad Gearchiveerd, lege staat met "Teams overnemen"), S12 Teamdetail (kop met spelvorm en tellers, signalen als banner, tabbladen Selectie, Staf en Trainingen, archiveren en herstellen, alleen-lezen bij een gearchiveerd team), S13 Team toevoegen (wizard in vier stappen) en Team bewerken, en S25 Spelers aan team toevoegen.

**Technische keuzes.**

- Teams staan binnen de gewone app-opbouw met menubalk (zoals in de ontwerpen), ook de wizard Team toevoegen. Routes: `/beheer/teams`, `/beheer/teams/gearchiveerd`, `/beheer/teams/nieuw`, `/beheer/teams/:id/{selectie|staf|trainingen}` en `/beheer/teams/:id/bewerken`.
- Rugnummer wijzigen gebeurt direct in de rij (tik op het nummer, Enter of wegtikken slaat op, Escape annuleert); een nummer dat al bezet is, wordt meteen gemeld en niet opgeslagen.
- In Selectie kun je meerdere spelers tegelijk kiezen voor Naar ander team of Uit team halen. De vensters noemen geen voornaamwoorden.
- Trainingen: maximaal vijf vaste momenten, met dag, begin, einde en veld of deelveld uit Accommodaties. Een conflict met een ander team is alleen een melding en verschijnt bij een opgeslagen moment. De technisch coördinator ziet de trainingen alleen.
- Speeltijd is in S13 één keuzelijst (periodes × minuten) met gangbare combinaties, aangevuld met de huidige waarde en die van de club. Alleen waarden die afwijken van Club › Spelvormen gaan naar de API; die zet dan het label Afwijkend. Bij bewerken staat onder een afwijkende waarde "Club: … · Terugzetten".
- Stap 02 van S13 zoekt in bestaande stafleden; een volledig e-mailadres dat nog niet bestaat geeft "Uitnodigen", met velden voor voor- en achternaam. Bestaande stafleden gaan mee in het aanmaken; nieuwe uitnodigingen gaan direct daarna via Staf voor een team (S29), omdat het team dan pas bestaat (zoals vastgelegd in `06-api.md`). Mislukt dat, dan staat het team er wel en meldt de app dat de uitnodigingen opnieuw moeten via Staf.
- Een volgnummer dat al bestaat, meldt de app al tijdens het invullen; geeft de API toch `bestaat_al`, dan biedt het formulier het eerste vrije nummer aan.
- `schermafdrukken.cjs` kent nu ook `deel4`: dat opent vensters en panelen zonder op te slaan en maakt alleen een leeg team aan dat daarna wordt gearchiveerd.

**Afwijkingen van ontwerp of specificatie (tijdelijk, tot het deel dat ze bouwt).**

- Op het tabblad Staf zijn Staf instellen (S29), rol wijzigen, intrekken en opnieuw uitnodigen er nog niet; Staf instellen opent het scherm Staf, dat in deel 6 komt. Het tabblad toont de staf met status, e-mail en telefoon.
- Beschikbaarheid (geblesseerd, geschorst, afwezig) wordt getoond maar nog niet gewijzigd; dat komt met deel 5 (Spelers). Ook de links naar een speler en naar Zonder team openen pas in deel 5 een eigen scherm.
- Het standaardfilter in S25 staat als één chip ("Geboren 2016 · jongens en meisjes") in plaats van twee losse chips; uitzetten toont alle actieve spelers.
- "Teams overnemen uit vorig seizoen" in de lege staat opent de wizard Nieuw seizoen (S10).

### Deel 5: Spelers

**Gebouwd.** S14 Spelers (tabbladen Alle spelers, Zonder team, Vertrokken en Importeren met tellers; zoeken vanaf twee tekens op naam of KNVB-relatienummer; filters Team, Categorie, Geboortejaar, Geslacht, Beschikbaarheid, Positie en Signaal; sorteerbare kolommen; extra kolommen KNVB-relatienummer en rugnummer; meerdere spelers kiezen met een actiebalk), S15 Spelerdetail, S16 Speler toevoegen en bewerken, S24 Meerdere spelers toevoegen en S17 Spelers importeren. Beschikbaarheid wijzigen, naar ander team, op vertrokken zetten en terugzetten werken voor één speler en (behalve terugzetten) voor meer spelers tegelijk.

**Technische keuzes.**

- Routes: `/beheer/spelers`, `/beheer/spelers/zonder-team`, `/beheer/spelers/vertrokken`, `/beheer/spelers/importeren`, `/beheer/spelers/nieuw` (optioneel `?team=`), `/beheer/spelers/meerdere`, `/beheer/spelers/:id` en `/beheer/spelers/:id/bewerken`. Op het detail onthoudt `?lijst=zonder_team` of `?lijst=vertrokken` uit welk tabblad je kwam.
- Liggend (vanaf 1100 px) staat het detail naast een smalle lijst met zoeken, zoals in het ontwerp; staand toont het detail alleen, met een terugknop naar de lijst.
- De lijst laadt alle spelers van het tabblad en filtert, zoekt en sorteert in de browser; bij een paar honderd spelers per club is dat direct en zonder extra verzoeken. De filters uit het Overzicht komen binnen via `?filter=zonder_team`, `?filter=past_niet` of `?filter=mogelijk_dubbel`.
- Het formulier (S16) staat in een paneel van 600 px met tabbladen Basis, Team, Kenmerken, Contact (bij een volwassene "Noodcontact") en Toestemming (alleen als de club profielfoto's toestaat). Een tabblad met een fout toont een rode teller. Bij bewerken gaan alleen de gewijzigde velden naar de API. "Opslaan en nog een" houdt het gekozen team vast.
- Mogelijk dubbel wordt tijdens het invullen gecontroleerd (S16 en S24) en is een melding: in S16 kies je "Toch toevoegen", in S24 wordt de rij toch opgeslagen met de melding erbij.
- S24: Enter springt naar het volgende veld, er komt vanzelf een nieuwe rij bij en plakken uit een spreadsheet vult meerdere rijen en kolommen (geslacht als M, V, X of voluit; team op naam). Geslacht uit tekst herkennen staat als `geslachtUitTekst` in `packages/shared`, zodat de import en S24 dezelfde regel gebruiken. Opgeslagen rijen verdwijnen; rijen met een fout blijven staan.
- S17: de import loopt in vier stappen (Bestand, Kolommen, Controle, Teams) en daarna een voortgangsscherm. De app onthoudt de lopende import per club in de sessie van de browser, omdat de API geen lijst van lopende importen heeft; na herladen ga je verder waar je was.
- In Bewerken is het team niet te wijzigen; dat gaat via "Naar ander team". Met één gekozen speler doet "Aan team koppelen" in de actiebalk hetzelfde als Naar ander team (met rugnummer).
- De technisch coördinator ziet geen Importeren, Historie en Op vertrokken zetten (rechtenmatrix).
- `schermafdrukken.cjs` kent nu ook `deel5`: dat opent panelen en vensters zonder op te slaan en controleert een import zonder die uit te voeren.
- Kleine correcties in gedeelde stijlen: het brede paneel is nu echt 600 px, velden in een rij lopen niet meer over, en een gekozen tag houdt leesbare tekst in de clubkleur.

**Afwijkingen van ontwerp of specificatie (tijdelijk, tot het deel dat ze bouwt).**

- "Gegevens exporteren" in het menu Meer en de link Logboek in het blok Historie openen schermen van Privacy (deel 7).

### Deel 6: Staf

**Gebouwd.** S18 Staf (tabbladen Alle staf en Uitnodigingen met tellers en een stip bij verlopen uitnodigingen; zoeken op naam of e-mailadres; filters Rol, Team, Lichting, Clubrol en "Geen rol in dit seizoen"; sorteerbare kolommen; meerdere stafleden kiezen om e-mailadressen te kopiëren of te exporteren als CSV), S19 Staflid (rollen in dit seizoen toevoegen en intrekken, clubrol wijzigen met het bereik van de technisch coördinator, eerdere seizoenen, kwalificaties, profielfoto, uitnodiging opnieuw versturen of intrekken, toegang tot de club intrekken), S20 Staf uitnodigen en S29 Staf voor een team. In het teamdetail (S12) heeft elke stafrij nu een menu met Rol wijzigen, Rol intrekken en Naar staflid.

**Technische keuzes.**

- Routes: `/beheer/staf` (optioneel `?filter=zonder_rol` vanuit het Overzicht), `/beheer/staf/uitnodigingen`, `/beheer/staf/uitnodigen` (optioneel `?clubrol=clubbeheerder` vanuit Clubgegevens), `/beheer/staf/team` en `/beheer/staf/team/:teamId`, en `/beheer/staf/:id`.
- Liggend staat het staflid naast een smalle lijst met zoeken, zoals bij Spelers; staand toont het detail alleen. De lijst laadt alle staf van het seizoen en filtert, zoekt en sorteert in de browser (45 staf bij De Waterkant).
- S20 staat in een paneel van rechts met vier genummerde onderdelen. Bij het e-mailadres vraagt de app na een korte pauze aan de API wat er gaat gebeuren (nieuw account, bestaand account, openstaande uitnodiging of bestaand staflid) en toont dat als melding. Bij een bestaand staflid worden rollen die de persoon al heeft gemarkeerd en overgeslagen. "Voorbeeld" toont de uitnodigingsmail zoals de API die opstelt, in een afgeschermd kader zonder scripts.
- S29 staat in het gewone app-kader (met menubalk) en niet als los volledig scherm, net als S24 Meerdere spelers. De tabel start met vier lege rijen, krijgt vanzelf een nieuwe rij, Enter springt naar het volgende veld en plakken uit een spreadsheet (e-mailadres, voornaam, achternaam, rol) vult meerdere rijen; een bekend e-mailadres wordt meteen het bestaande staflid. De status per rij en de samenvatting komen van `…/staf/controle` (zonder iets vast te leggen); pas "Toekennen en versturen" voert het uit.
- "Staf overnemen van [team] ([vorig seizoen])" verschijnt als het vorige seizoen een team met dezelfde naam heeft; "Kopiëren van ander team" kiest uit de teams van dit seizoen. Beide vullen de tabel met de lopende rollen van dat team; daarna is alles aan te passen.
- In Uitnodigingen gaat "Rollen wijzigen" naar het staflid (S19), waar de rollen van een openstaande uitnodiging ook te wijzigen zijn.
- De technisch coördinator ziet de staf en kan exporteren, maar ziet geen knoppen om uit te nodigen of te wijzigen (rechtenmatrix). Je eigen clubrol en toegang zijn niet te wijzigen.
- `schermafdrukken.cjs` kent nu ook `deel6`: dat opent panelen en vensters zonder op te slaan en controleert Staf voor een team zonder te versturen.

**Afwijkingen van ontwerp of specificatie.**

- S20: bij een bestaand account blijven voornaam en achternaam zichtbaar (in het ontwerp verdwijnen ze), met de uitleg dat een bestaand account de eigen naam en het eigen telefoonnummer houdt. De API vraagt de naam altijd, ook als die daarna niet wordt gebruikt.
- S12: "Uitnodiging opnieuw versturen" in het menu van een stafrij gaat naar het staflid (S19), omdat het teamdetail de uitnodiging zelf niet kent.

### Deel 7: Privacy en logboek

**Gebouwd.** S22 Logboek (regels per dag met wie, actie, object en kanaal; zoeken op de naam van het object; filters Periode, Persoon, Soort, Actie en Kanaal; per 50 regels met "Meer laden"; een paneel met de gewijzigde velden; export als CSV met de actieve filters; "Import ongedaan maken" binnen 24 uur), S23 Privacyverzoeken (lijst met uiterste datum en status, nieuw verzoek in drie stappen, inzage en export downloaden als PDF of JSON, correctie via het detail van de persoon, afhandelen met een uitkomst, anonimiseren of verwijderen met de naam overgetypt) en S32 Bewaartermijnen (de ingestelde termijn, spelers die binnen 30 dagen worden geanonimiseerd, alle vertrokken spelers, terugzetten naar actief en nu anonimiseren).

**Technische keuzes.**

- Routes: `/beheer/privacy` (gaat naar het logboek), `/beheer/privacy/logboek` (optioneel `?speler=` of `?staflid=` vanuit een detail), `/beheer/privacy/verzoeken`, `/beheer/privacy/verzoeken/nieuw` (optioneel `?speler=`) en `/beheer/privacy/verzoeken/:id`, en `/beheer/privacy/bewaartermijnen`. Het menu-item Privacy is daarmee gebouwd; alleen Analyse (deel 8) en Platform (deel 9) volgen nog.
- De controle "naam overgetypt" (hoofdletters en extra spaties tellen niet) staat nu als `naamKomtOvereen` in `packages/shared`, zodat de app en de API dezelfde regel gebruiken; de knop wordt pas actief als de naam overeenkomt.
- Stap 01 en 02 van een nieuw verzoek leggen het verzoek vast; stap 03 is de pagina van het verzoek, waar ook een open verzoek vanuit de lijst ("Afhandelen") terechtkomt. "Later afhandelen" laat het verzoek open staan. Een afgehandeld verzoek is daar alleen te bekijken.
- Het logboek begint met "Laatste 7 dagen"; vanuit een speler of staflid met "Alles (2 jaar)" en een filterknop met de naam. Het filter Persoon is wie de actie deed.
- Na anonimiseren, verwijderen of terugzetten haalt de app alle gegevens opnieuw op, omdat de persoon in lijsten, teams en signalen kan voorkomen.
- `schermafdrukken.cjs` kent nu ook `deel7`. Dat zet eerst via de API spelers op vertrokken en legt vier privacyverzoeken vast; draai het daarom op een verse database.

**Afwijkingen van ontwerp of specificatie.**

- S23 Uitvoeren: "In plaats daarvan volledig verwijderen" ontbreekt. De API voert alleen de soort van het verzoek uit; wie volledig verwijderen wil, legt daarvoor een nieuw verzoek vast. "Vorige" in stap 03 is "Later afhandelen", omdat het verzoek na stap 02 al is vastgelegd.
- S23 lijst: onder de naam staat "speler" of "staflid", zonder team of "vertrokken"; die gegevens geeft de API bij een verzoek niet mee.
- S32: onder de naam staat alleen het geboortejaar, zonder het laatste team; ook dat geeft de API niet mee. Na de spelers binnen 30 dagen volgen "Overige vertrokken spelers" (de eerste vijf, daarna "+ n spelers").
- De voettekst van Bewaartermijnen is zonder "hij" geschreven.

### Deel 8: Analyse

**Gebouwd.** S28 Analyse: paginakop met de gekozen lichting en de knop Exporteren (PDF-rapport of CSV van het actieve tabblad), de filterbalk (lichting, seizoen, categorie, team; "Filters worden onthouden") en zeven tabbladen. Bezetting met vier tegels, de sorteerbare teamtabel (tik op een team opent S12) en de leeftijdsopbouw als gestapeld staafdiagram met tooltip, "Als tabel" en de spelers van een geboortejaar in een paneel. Doorstroom met de rekensom van vorig naar dit seizoen, de tabel per geboortejaar met totaalregel en % behouden, en de spelers achter elk getal. Ranglijst, Speeltijd, Aanwezigheid, Resultaten en Ontwikkeling tonen tot fase 2 "Beschikbaar zodra de coach-app in gebruik is" met een eigen uitleg. Een club zonder Analyse in de versie ziet de slotpagina "Analyse zit in Topklasse" (nooit Geen toegang).

**Technische keuzes.**

- Routes: `/beheer/analyse` (Bezetting) en `/beheer/analyse/:tab` (doorstroom, ranglijst, speeltijd, aanwezigheid, resultaten, ontwikkeling). Het scherm controleert zelf `analyse.inzien`, zodat "niet in versie" de slotpagina toont. Daarmee zijn alle menu-items van de clubbeheermodule gebouwd; alleen Platform (deel 9) volgde nog.
- Het seizoen in de filterbalk is het seizoen van de hele beheeromgeving (de seizoenkiezer, besluit V5): kiezen in de filterbalk zet ook de seizoenkiezer om. Lichting, categorie en team worden per gebruiker onthouden (`PUT /analyse/filters`) en bij het openen teruggezet; het onthouden seizoen wordt wel opgeslagen maar niet teruggezet, zodat Analyse hetzelfde seizoen toont als de andere schermen. Een onthouden filter dat niet meer bestaat (opgeheven lichting, team uit een ander seizoen) valt terug op "Alle".
- Een technisch coördinator met één lichting ziet die lichting vast, met een slotje; met meer lichtingen is de eerste keuze "Alle eigen lichtingen", bij de hele club "Hele club". Een andere lichting kiezen zet categorie en team terug op "Alle".
- Het teamfilter telt niet bij Doorstroom (zoals de API); dan staat er een korte uitleg boven de rekensom.
- De tegel "Spelers zonder team" linkt naar Spelers, tabblad Zonder team. Bij veel geboortejaren (hele club) toont de grafiek hooguit zestien jaartallen en geen getallen boven smalle staven; de tooltip en "Als tabel" tonen alles.
- Het gedeelde Paneel zet de focus op de sluitknop als er geen veld of andere knop in staat, zodat Escape ook dan werkt.
- Uitleg bij kolomkoppen staat in het gedeelde onderdeel `Kolomkop` (`componenten/kolomuitleg.tsx`), zodat andere tabellen het ook kunnen gebruiken; de teksten staan in `analyse/regels.ts`. Jongens en Meisjes hebben geen uitleg.
- Bij een seizoen in voorbereiding is Doorstroom een tussenstand: Vertrokken telt wie tijdens het lopende seizoen al is gestopt of van wie het vertrek vóór de start al vastligt (`06-api.md`). Het kader "Voorlopige cijfers" legt dat uit.
- `schermafdrukken.cjs` kent nu ook `deel8`. Dat zet eerst (eenmalig) de aanmaakdatum van de meeste spelers in het vorige seizoen en laat er vijf vertrekken, zodat Doorstroom gevuld is; voor de slotpagina zet het de versie van de club even op Selectie.

**Afwijkingen van ontwerp of specificatie.**

- Exporteren is één knop met een menu (PDF-rapport, CSV) in plaats van een gesplitste knop; op de tabbladen van fase 2 is de knop uitgeschakeld.
- De slotpagina heeft geen knop "Neem contact op" en geen link "Vergelijk de versies": er is nog geen contactadres of versievergelijking om naar te verwijzen. Er staat een regel "Vragen over de versie? Neem contact op met langshetveld.nl." en de verwijzing naar Club, Gegevens.
- In de rekensom van Doorstroom heet de derde tegel altijd "Naar andere lichting" (het ontwerp toont "Naar Bovenbouw"); de API geeft niet mee naar welke lichting spelers gaan.
- "Te weinig gegevens voor een betrouwbaar beeld" komt pas in fase 2 voor; Bezetting en Doorstroom tellen alleen en hebben die melding niet nodig.

### Deel 9: Platformbeheer

**Gebouwd.** P01 Clubs: paginakop met "Club toevoegen", vier kerncijfers (clubs, actieve teams, actieve gebruikers, open uitnodigingen), de tabbladen Actief en Gearchiveerd met tellers en de clubtabel met status, versie en abonnement, teams en gebruikers, aanmaakdatum en clubbeheerder. Per club een menu met Abonnement wijzigen en Archiveren of Heractiveren (met verplichte reden); "Opnieuw versturen" staat bij elke club met een clubbeheerder die nog niet actief is. Het zijpaneel Abonnement heeft versie, status, einddatum, actieve teams (berekend), uitzonderingen per functie (Volgens versie, Aan, Uit), notitie en de verplichte reden. P02 Club toevoegen met club, eerste clubbeheerder en abonnement. P03 KNVB-standaarden: seizoenkeuze, status, een nieuwe seizoensversie voorbereiden (kopie van de laatste), regels bewerken, toevoegen en verwijderen in een concept, het concept verwijderen en publiceren. Gewijzigde regels krijgen het label Gewijzigd met de oude waarde doorgestreept; een weggehaalde categorie staat onderaan als Verwijderd. Platformbeheer ziet per club alleen aantallen (D7).

**Technische keuzes.**

- Routes: `/platform` (Clubs, Actief), `/platform/gearchiveerd` en `/platform/knvb`. Het menu-item Clubs is actief op beide clubroutes.
- Het abonnement stuurt alleen gewijzigde velden mee, met de objectversie; bij "gewijzigd door een ander" worden de gegevens opnieuw opgehaald.
- Een concept wordt vergeleken met de laatste eerdere standaard, net als de API die kopieert. Bij een gepubliceerde standaard staat er "Vergeleken met …".
- De bronlink van een KNVB-regel opent in een nieuw tabblad; de app laadt niets van buiten (besluit V3).
- In portret verdwijnt de kolom Aangemaakt en scrollen de tabellen binnen hun eigen vak.
- `schermafdrukken.cjs` kent nu ook `deel9`, altijd in het standaardpalet. Het maakt geen club aan (de naam bestaat al) en verwijdert het KNVB-concept aan het eind weer.

**Afwijkingen van ontwerp of specificatie.**

- De eerste clubbeheerder heeft aparte velden Voornaam en Achternaam in plaats van één veld Naam: de API en het datamodel bewaren ze apart.
- De ingangsdatum is niet te kiezen: de API zet die bij het aanmaken op vandaag en kent geen wijziging. Club toevoegen noemt dit bij de einddatum; het abonnementspaneel toont de ingangsdatum alleen.
- De tegel Uitnodigingen toont "Nog niet geaccepteerd" in plaats van de verzenddatum; de API geeft geen datum mee.
- De hint bij Club toevoegen noemt het lopende seizoen en "de geldende KNVB-standaard", zonder het seizoen van de standaard: welke standaard geldt, bepaalt de API bij het aanmaken.
- De knop Publiceren staat alleen bij een concept; bij een gepubliceerde standaard staat daar "Seizoen … voorbereiden".
