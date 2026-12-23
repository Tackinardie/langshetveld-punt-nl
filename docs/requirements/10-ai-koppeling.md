# MCP-koppeling

**Status: besluiten M1 tot en met M10 vastgesteld op 23 december 2026. Deel 1 is gebouwd: aanzetten, clubsleutel en lezen (S36). Deel 2, bewerken en voorstellen (S37), moet nog. In productie staat de koppeling uit tot de juridische toets klaar is.**

Martijn heeft op 23 december 2026 besloten dat dit bij fase 1 hoort: een MCP-server die binnen de omgeving van één club kan lezen en bewerken, en die de clubbeheerder uitgeeft en beschikbaar stelt. De bouw volgt na Gate 1 (M9).

## 1. Wat het is

MCP (Model Context Protocol) is een open standaard waarmee een AI-app, zoals Claude, gegevens uit een ander systeem kan opvragen en daar handelingen kan uitvoeren. langshetveld.nl biedt dan een MCP-server aan; de gebruiker werkt in zijn eigen AI-app. In de beheermodule heet dit **MCP-koppeling** (M10). Het programma waarmee de gebruiker werkt, heet **AI-app**.

**Doel.** Een club kan beheerwerk in gewone taal doen, met dezelfde controles als in de beheermodule.

Voorbeelden met v.v. De Waterkant:

- "Welke teams hebben nog geen coach?"
- "Welke spelers van O11 zitten nog niet in een team?"
- "Zet de training van JO11-2 op dinsdag om 18:00 uur."
- "Verdeel de spelers zonder team in O9 over JO9-1 en JO9-2." Dit wordt een voorstel dat je in de beheermodule goedkeurt.

**Niet in deze versie.** Een eigen chat in de beheermodule, AI die uit zichzelf of op een schema werkt, eigen toegang per persoon of rol, de publieke API voor websites (INT-05) en toegang voor platformbeheer.

## 2. Uitgangspunten

1. **De club beslist.** De koppeling staat standaard uit. Alleen een clubbeheerder zet haar aan, maakt de clubsleutel en bepaalt wie hem krijgt.
2. **Eén sleutel per club.** Wie de sleutel heeft, werkt namens de club. Het systeem weet niet welke persoon dat is.
3. **Minder dan een clubbeheerder.** De sleutel geldt voor de hele club, maar alleen voor de handelingen in hoofdstuk 5.
4. **Zo min mogelijk persoonsgegevens.** Wat een AI-app ontvangt, verlaat langshetveld.nl. De meeste spelers zijn minderjarig.
5. **Terug te draaien.** Wat niet is terug te draaien of toegang geeft aan anderen, kan niet via de koppeling.

## 3. Hoe het werkt

1. **Aanzetten.** De clubbeheerder opent Club › MCP-koppeling (S36), leest wat er wordt gedeeld en zet de koppeling aan.
2. **Sleutel maken.** Hij kiest Lezen of Lezen en bewerken en hoe lang de sleutel geldig is, bevestigt met zijn tweestapscode en krijgt de sleutel één keer te zien.
3. **Uitgeven.** Hij vult het adres en de sleutel in zijn eigen AI-app in, of geeft ze aan iemand die hij vertrouwt.
4. **Gebruiken.** De AI-app leest en wijzigt binnen het niveau van de sleutel. Grotere wijzigingen komen als voorstel in de beheermodule (S37), waar een clubbeheerder ze goedkeurt.
5. **Stoppen.** De clubbeheerder vervangt de sleutel of zet de koppeling uit. Dat geldt direct voor iedereen die de sleutel gebruikt.

Wat de sleutel mag, is de doorsnede van: het gekozen niveau, de versie van de club (4.12) en de lijst in hoofdstuk 5 van dit document. Dit wordt bij elk verzoek opnieuw bepaald.

## 4. Besluiten

| Nr | Onderwerp | Besluit | Gevolg |
| --- | --- | --- | --- |
| M1 | Hoe de clubbeheerder toegang uitgeeft | Eén sleutel per club, die de clubbeheerder maakt en deelt (Martijn, 23 december 2026). Het voorstel was toegang per persoon | Eenvoudig te delen en zonder aparte inlog of toestemmingsscherm. Het logboek toont "MCP-koppeling" en niet welke persoon iets deed; dit wijkt af van S22 ("wie wat wanneer") en beperkt NFR-SEC-04. Tweestapsverificatie geldt alleen bij het maken van de sleutel. Wie vertrekt, houdt toegang tot de sleutel is vervangen. De jurist is akkoord met één sleutel per club (vraag 25; gemeld door Martijn op 23 december 2026) |
| M2 | Wie toegang heeft (volgt uit M1) | Iedereen aan wie de clubbeheerder de sleutel geeft, met de hele club als bereik | Een technisch coördinator met één lichting ziet via de sleutel ook de andere lichtingen. Dat is niet te beperken; S36 waarschuwt hiervoor |
| M3 | Welke persoonsgegevens de AI-app krijgt | De beperkte set uit 5.3 (Martijn, 23 december 2026). Van spelers: naam, geboortejaar, geslacht, status, team, type, rugnummer, posities, voorkeursvoet en alleen "beschikbaar" of "niet beschikbaar". Van staf: naam en rollen | Vragen over contactpersonen, KNVB-relatienummers of de reden van afwezigheid kan de AI-app niet beantwoorden; daarvoor blijft de beheermodule nodig. Een uitbreiding vraagt een nieuw besluit |
| M4 | Wat er bewerkt mag worden | Alleen herstelbaar beheer: spelers, teams, indeling, vaste trainingen en accommodaties, volgens de lijst in 5.2 (Martijn, 23 december 2026) | Staf uitnodigen en rollen toekennen blijft werk in de beheermodule, zodat niemand met de sleutel zichzelf of een ander toegang kan geven. Een uitbreiding van de lijst vraagt een nieuw besluit |
| M5 | Goedkeuring van wijzigingen | Alleen grotere wijzigingen worden een voorstel dat een clubbeheerder goedkeurt (S37); de indeling staat in 5.2. Lezen vraagt nooit goedkeuring en kent geen andere beperking dan de gegevens uit 5.1 en 5.3 (Martijn, 23 december 2026) | Eén extra scherm. Om veel losse wijzigingen achter elkaar op te vangen, worden na 20 directe wijzigingen binnen een uur ook de volgende een voorstel (MCP-VST-06). Wie de sleutel heeft, kan alle beschikbare gegevens in korte tijd ophalen; het logboek legt dat vast |
| M6 | Welke AI-apps (volgt uit M1) | Elke AI-app die MCP met een eigen sleutel ondersteunt; we testen met Claude | Met een sleutel is niet betrouwbaar vast te stellen welke app verbindt, dus een verplichte lijst vervalt |
| M7 | Geldigheid van de sleutel | De clubbeheerder bepaalt dit zelf met een instelling in de beheermodule (S36). Onbeperkt is geen optie (Martijn, 23 december 2026). Keuzes: 30 dagen, 90 dagen (standaard), 180 dagen of 1 jaar | Een club die 1 jaar kiest, loopt langer risico bij een gelekte sleutel; S36 legt dat uit bij de keuze |
| M8 | In welke versie | Alleen Topklasse, net als de publieke API (Martijn, 23 december 2026). Pilot en Proef hebben alle functies van Topklasse, dus ook deze | Platformbeheer kan een andere club de functie als uitzondering geven (4.12). Bij afwaarderen werkt de sleutel direct niet meer en vervallen open voorstellen |
| M9 | Plaats in fase 1 | Onderdeel van fase 1, maar na Gate 1, met een eigen acceptatietest (Martijn, 23 december 2026). Het ontwerp van de schermen kan eerder | Gate 1 en de start van fase 2 wachten niet op de koppeling. De koppeling staat niet in de Definition of Done voor Gate 1 |
| M10 | Naam | **MCP-koppeling**, in plaats van AI-koppeling (Martijn, 23 december 2026): dat is duidelijker | Een uitzondering op 2.5 (geen jargon); S36 legt in gewone taal uit wat het is. Alles wat gebruikers zien heet zo, ook in het logboek en de e-mail. De ontwerpafbeeldingen, bestandsnamen en interne namen in code en database (`ai_koppeling`, `koppeling.ai`) houden de oude naam |

## 5. Wat de koppeling kan

### 5.1 Lezen

Altijd voor de hele club, zonder goedkeuring en zonder maximum. Ook afgesloten seizoenen, gearchiveerde teams en vertrokken spelers zijn te lezen, zolang ze niet zijn geanonimiseerd.

| Onderdeel | Wat |
| --- | --- |
| Context | Club, niveau van de sleutel, seizoenen |
| Overzicht | Kerncijfers en signalen (S06) |
| Spelers | Zoeken, filteren en details volgens 5.3 |
| Teams | Lijst, selectie, staf en vaste trainingen |
| Staf | Namen en rollen |
| Analyse | Bezetting en doorstroom (S28) |
| Spelvormen en lichtingen | Inzien |
| Accommodaties | Velden en bezetting |

### 5.2 Bewerken

Alleen met het niveau Lezen en bewerken.

| Handeling | Werking (M5) |
| --- | --- |
| Speler toevoegen of wijzigen (alleen velden uit 5.3, zonder beschikbaarheid) | Direct |
| Eén speler in een team zetten, verplaatsen of eruit halen; type en rugnummer wijzigen | Direct |
| Hetzelfde voor meer spelers | Voorstel |
| Team toevoegen of wijzigen | Direct |
| Vaste trainingen van een team wijzigen | Direct |
| Accommodatie of veld toevoegen of wijzigen | Direct |
| Team archiveren of herstellen | Voorstel |
| Speler op vertrokken zetten of terugzetten | Voorstel |

**Nooit via de koppeling**, ook niet als voorstel:

- verwijderen, anonimiseren, privacyverzoeken en bewaartermijnen;
- staf uitnodigen, rollen en clubrollen toekennen of intrekken, staf aan een team koppelen;
- een seizoen aanmaken, activeren of verwijderen;
- beschikbaarheid wijzigen (de reden kan een blessure zijn);
- clubgegevens, huisstijl, instellingen, spelvormen, lichtingen en abonnement wijzigen;
- importeren, exporteren en bestanden;
- het logboek inzien;
- accounts, wachtwoorden, tweestapsverificatie, de MCP-koppeling en de sleutel zelf.

Wedstrijden en trainingsregistraties komen niet in deze versie: ze hebben in fase 1 geen schermen, dus een fout is daar niet te zien of te herstellen.

### 5.3 Persoonsgegevens

| Gegeven | Naar de AI-app |
| --- | --- |
| Speler: naam, geboortejaar, geslacht, status, team, type, rugnummer, posities, voorkeursvoet | Ja |
| Speler: beschikbaarheid | Alleen "beschikbaar" of "niet beschikbaar", zonder reden of periode |
| Staf: naam, rollen | Ja |
| Contactpersonen en noodcontacten | Nee |
| KNVB-relatienummer, foto en toestemmingen | Nee |
| Staf: e-mailadres, telefoon, diploma's | Nee |
| Evaluaties en notities (fase 2) | Nee; vraagt later een eigen besluit |

De MCP-server krijgt eigen antwoordschema's met alleen de toegestane velden. Een nieuw veld in de API komt dus nooit vanzelf bij de AI-app terecht. Ook signalen en foutmeldingen volgen deze tabel.

## 6. Eisen

Prioriteit volgens MoSCoW (M = must, S = should, C = could).

### 6.1 Beschikbaar stellen door de clubbeheerder

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-BEH-01 | De koppeling staat voor elke club standaard uit. Alleen een clubbeheerder zet haar aan of uit. | M |
| MCP-BEH-02 | Bij aanzetten bevestigt de clubbeheerder een tekst over welke gegevens naar de AI-app gaan, dat iedereen met de sleutel namens de club werkt en dat de club verantwoordelijk is voor de keuze van de app. Tijdstip, persoon en versie van de tekst worden bewaard. | M |
| MCP-BEH-03 | Een club heeft hoogstens één geldige sleutel, met niveau Lezen (standaard) of Lezen en bewerken. | M |
| MCP-BEH-04 | De clubbeheerder ziet het niveau, wie de sleutel maakte en wanneer, wanneer hij verloopt en wanneer hij het laatst is gebruikt. | M |
| MCP-BEH-05 | Sleutel vervangen maakt de oude direct ongeldig. Koppeling uitzetten trekt de sleutel in; weer aanzetten vraagt een nieuwe. Open voorstellen vervallen in beide gevallen. | M |
| MCP-BEH-06 | Een lager niveau instellen kan met dezelfde sleutel en geldt direct. Een hoger niveau vraagt een nieuwe sleutel, zodat bestaande gebruikers niet ongemerkt meer kunnen. | M |
| MCP-BEH-07 | Verliest een clubbeheerder of technisch coördinator zijn rol of toegang terwijl er een sleutel is, dan verschijnt een signaal op Overzicht: "Vervang de sleutel van de MCP-koppeling". Het vervangen gaat niet vanzelf. | M |
| MCP-BEH-08 | Platformbeheer kan de koppeling voor één of alle clubs uitzetten bij een beveiligingsprobleem. In deze versie kan dat via configuratie, zonder scherm. | M |

### 6.2 Sleutel en beveiliging

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-SLE-01 | De sleutel is willekeurig (256 bits) en heeft een herkenbaar begin, zodat een gelekte sleutel te vinden is. De database bewaart alleen een hash (zoals A2). | M |
| MCP-SLE-02 | De sleutel is alleen direct na het maken te zien, met een kopieerknop. Kwijt betekent vervangen. | M |
| MCP-SLE-03 | Aanzetten, een sleutel maken en vervangen vragen een geldige tweestapscode, ook in een lopende sessie. | M |
| MCP-SLE-04 | De clubbeheerder stelt de geldigheid in: 30 dagen, 90 dagen (standaard), 180 dagen of 1 jaar, gerekend vanaf het maken van de sleutel. Onbeperkt bestaat niet; de API weigert een langere duur. Vanaf 14 dagen voor het verlopen staat er een signaal op Overzicht. | M |
| MCP-SLE-10 | Een kortere geldigheid geldt direct voor de huidige sleutel; is die daardoor al verlopen, dan vraagt S36 eerst om bevestiging. Een langere geldigheid geldt pas voor een nieuwe sleutel. | M |
| MCP-SLE-05 | Elk verzoek controleert in de database of de sleutel, de koppeling en de club geldig zijn en of de functie in de versie van de club zit. Vervangen of uitzetten werkt dus vanaf het volgende verzoek. | M |
| MCP-SLE-06 | De AI-app stuurt de sleutel alleen in de header `Authorization`. Een sleutel in het webadres wordt geweigerd. | M |
| MCP-SLE-07 | De sleutel bepaalt de club; een andere club is ermee niet te bereiken. Hij werkt alleen op de MCP-server, niet op de gewone API of de beheermodule. | M |
| MCP-SLE-08 | Bij een nieuwe of vervangen sleutel krijgen alle clubbeheerders een beveiligingsmelding per e-mail, zonder de sleutel zelf. | M |
| MCP-SLE-09 | Mislukte pogingen worden per IP-adres begrensd. | M |

### 6.3 Lezen en bewerken

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-GEB-01 | De koppeling gebruikt dezelfde bedrijfsregels en clubscheiding (T9) als de API. Regels worden niet opnieuw gebouwd. | M |
| MCP-GEB-02 | De AI-app ziet alleen de handelingen die bij het niveau van de sleutel mogen. Een niet toegestane handeling wordt ook bij een directe aanroep geweigerd. | M |
| MCP-GEB-03 | Elke handeling heeft een Nederlandse naam en beschrijving en is gemarkeerd als lezend of wijzigend. | M |
| MCP-GEB-04 | Zonder opgegeven seizoen geldt het actieve seizoen; het antwoord noemt altijd het seizoen. Een afgesloten seizoen is alleen te lezen. | M |
| MCP-GEB-05 | Een wijziging gebruikt vaste id's, nooit alleen een naam. Zijn er twee spelers met dezelfde naam, dan geeft zoeken beide terug met geboortejaar en team. | M |
| MCP-GEB-06 | Een wijziging stuurt de gelezen versie mee (B5). Heeft iemand anders het object intussen gewijzigd, dan wordt er niets opgeslagen. | M |
| MCP-GEB-07 | Een wijziging antwoordt met de oude en nieuwe waarde en een link naar het object in de beheermodule. | M |
| MCP-GEB-08 | Een herhaalde aanroep met hetzelfde herhaalkenmerk (`Idempotency-Key`, B5d) voert een wijziging niet twee keer uit. | M |
| MCP-GEB-09 | Fouten geven de Nederlandse melding van de API (API-05), zodat de AI-app kan uitleggen wat er mis is. | M |
| MCP-GEB-10 | Lezen kent geen maximum aantal regels of vragen: elke lijst is volledig op te vragen. Is een antwoord te groot voor de AI-app, dan komt het in delen, met het totaal en een manier om de rest op te halen. | M |
| MCP-GEB-11 | Kant-en-klare opdrachten, zoals "controleer of het seizoen klaar is om te starten". | C |

### 6.4 Voorstellen

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-VST-01 | Een handeling met werking Voorstel (5.2) wijzigt niets, maar maakt een voorstel met alle wijzigingen en geeft een link naar S37. | M |
| MCP-VST-02 | Elke clubbeheerder kan het voorstel goedkeuren of afwijzen, ingelogd in de beheermodule. Met de sleutel kan dat niet. | M |
| MCP-VST-03 | Bij goedkeuren worden de rechten van de clubbeheerder en de gegevens opnieuw gecontroleerd. Het voorstel wordt helemaal uitgevoerd of helemaal niet. | M |
| MCP-VST-04 | Een voorstel bevat hoogstens 100 wijzigingen en vervalt na 7 dagen. De inhoud wordt 30 dagen na afhandelen of vervallen gewist. | M |
| MCP-VST-05 | De AI-app kan de status van een voorstel van de club opvragen. | S |
| MCP-VST-06 | Na 20 directe wijzigingen binnen een uur wordt elke volgende wijziging in dat uur een voorstel. De AI-app krijgt daarover een duidelijke melding. De grens is instelbaar door platformbeheer via configuratie. | M |

### 6.5 Logboek en privacy

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-LOG-01 | Elke wijziging komt in het logboek met het nieuwe kanaal "MCP-koppeling" en bij Wie "MCP-koppeling (clubsleutel)". Bij een goedgekeurd voorstel staat de clubbeheerder die goedkeurde erbij. | M |
| MCP-LOG-02 | Elk antwoord met spelersnamen geeft een logboekregel met het onderdeel, de filters en het aantal spelers. Het openen van één speler geeft een regel bij die speler. Dezelfde vraag binnen een uur geeft geen nieuwe regel. | M |
| MCP-LOG-03 | Aan- en uitzetten, sleutel maken, vervangen en verlopen, het niveau en de geldigheid wijzigen en voorstellen goedkeuren of afwijzen staan in het logboek, met de clubbeheerder die het deed. | M |
| MCP-LOG-04 | langshetveld.nl ontvangt en bewaart het gesprek met de AI niet. In technische logs staan geen invoer, antwoorden of sleutels. | M |
| MCP-PRV-01 | Alleen gegevens uit 5.3 gaan naar de AI-app. Een automatische test bewaakt dit voor elke handeling. | M |
| MCP-PRV-02 | Bij inzage en anonimiseren (S23) tellen ook logboekregels en open voorstellen van de koppeling mee. | M |

MCP-LOG-02 is strenger dan besluit B4, waar lijsten niet worden gelogd. Een lijst die naar een AI-app gaat, verlaat het platform en lijkt daarmee op een export.

### 6.6 Techniek en kwaliteit

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-TEC-01 | De MCP-server is onderdeel van de bestaande API, op `https://api.langshetveld.nl/mcp` (test: `https://api.test.langshetveld.nl/mcp`), met Streamable HTTP. | M |
| MCP-TEC-02 | De server ondersteunt MCP-versie 2026-07-28 en de vorige versie 2025-11-25. | M |
| MCP-TEC-03 | Er is geen limiet op het aantal leesverzoeken. De algemene tijdslimiet per databasevraag (T12) blijft gelden, zodat één zware vraag de API niet blokkeert. | M |
| MCP-TEC-04 | 95% van de aanroepen is binnen 2 seconden klaar, gemeten met 1.000 spelers. | S |
| MCP-TEC-05 | De API reageert op het eerste verzoek binnen 10 seconden, ook na een stille periode. | M |
| MCP-TEC-06 | De rechten zijn per handeling en niveau automatisch getest, inclusief toegang tot een andere club (De Waterkant en SV Oostkade). | M |

## 7. Risico's

| Risico | Maatregel | Wat overblijft |
| --- | --- | --- |
| **Misleiding via gegevens.** In een naam of ander tekstveld kan een opdracht aan de AI staan | Gegevens gaan als aparte velden mee, geen vrije notities; geen gevaarlijke handelingen; voorstellen bij grotere wijzigingen | Een AI-app kan nog een enkele, herstelbare wijziging doen die niet was gevraagd |
| **De AI begrijpt het verkeerd** en wijzigt de verkeerde speler | Vaste id's, oude en nieuwe waarde in het antwoord, logboek, voorstellen | De gebruiker moet het antwoord controleren |
| **Persoonsgegevens van kinderen bij een AI-aanbieder**, mogelijk buiten de EU | Standaard uit, minder gegevens, uitleg bij aanzetten, logboek | Wat eenmaal in de AI-app staat, kunnen wij niet terughalen of anonimiseren |
| **De sleutel komt bij de verkeerde persoon**, bijvoorbeeld in een groepsapp | Eén keer tonen, beperkte geldigheid, minder gegevens en handelingen, direct vervangen, waarschuwing op S36 | Tot de sleutel is vervangen of verloopt, kan die persoon alles wat de sleutel mag |
| **Niet te achterhalen wie iets deed** | Clubbeheerder keurt grotere wijzigingen goed; logboek toont kanaal en tijdstip | Bij een directe wijziging of inzage is de persoon onbekend |
| **Vertrokken beheerder houdt de sleutel** | Signaal op Overzicht, sleutel verloopt | De clubbeheerder moet de sleutel zelf vervangen |

## 8. Privacy en juridisch

Het uitgangspunt, te bevestigen door de jurist: de club kiest de AI-app en geeft de opdracht om gegevens daarheen te sturen. De AI-aanbieder werkt dan voor de club en is geen subverwerker van langshetveld.nl. Onze eigen opslag en verwerking blijven binnen de EU (NFR-PRV-07); het gebruik in de AI-app valt daar mogelijk buiten.

Voor de jurist (ook opgenomen in `docs/juridisch/vragen-jurist.md`):

1. Klopt deze rolverdeling, en wat moet de clubbeheerder daarvoor bevestigen?
2. Mag een club dit doen als een vrijwilliger een persoonlijk AI-abonnement gebruikt, zonder verwerkersovereenkomst tussen club en AI-aanbieder?
3. Is een gegevensbeschermingseffectbeoordeling (DPIA) nodig, omdat het om kinderen gaat?
4. Wat moet de club aan spelers, ouders en staf vertellen?
5. Is één gedeelde sleutel, waarbij niet is vast te leggen welke persoon gegevens inzag, verdedigbaar als beveiliging van gegevens van kinderen (AVG art. 32)? **Beantwoord:** akkoord (gemeld door Martijn, 23 december 2026).

De clubovereenkomst, verwerkersovereenkomst en privacyverklaring noemen de koppeling nog niet. **Tot de juridische toets klaar is, mag de koppeling alleen met fictieve gegevens werken**, net als de rest van de pilot (J8). In productie blijft zij uit tot de teksten zijn aangepast.

## 9. Schermen

Ontworpen op 23 december 2026, in dertien toestanden: [docs/ontwerp](../ontwerp/README.md#s36s37-mcp-koppeling). Laden, fout en onopgeslagen wijzigingen volgen de vaste componenten uit 2.4.

### S36 MCP-koppeling

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | De koppeling beschikbaar stellen en de clubsleutel beheren |
| Bereikbaar | Club › nieuw tabblad MCP-koppeling |
| Uit | Uitleg in gewone taal, lijst van gegevens die wel en niet worden gedeeld, knop "MCP-koppeling aanzetten" met bevestiging |
| Sleutel maken | Keuze Lezen of Lezen en bewerken; keuze van de geldigheid; tweestapscode; daarna de sleutel met kopieerknop en de tekst "Je ziet deze sleutel maar één keer" |
| Aan | Het adres met kopieerknop en een korte uitleg voor Claude; niveau; gemaakt door en op; verloopt op; laatst gebruikt; open voorstellen met tijdstip en vervaldatum; link naar het logboek met filter op dit kanaal; knoppen Vervangen en Uitzetten |
| Verlopen | Status Verlopen, de datum en de knop "Nieuwe sleutel maken" |
| Instelling Geldigheid | 30 dagen, 90 dagen (standaard), 180 dagen of 1 jaar, met de uitleg "Hoe korter, hoe kleiner het risico als de sleutel in verkeerde handen komt" |
| Waarschuwing | "Wie deze sleutel heeft, ziet de spelers van de hele club. Deel hem alleen met wie dat mag, en vervang hem als iemand vertrekt." |
| Niet in deze versie | Slotkaart volgens 2.4 |
| Acceptatie | Na vervangen of uitzetten wordt het eerstvolgende verzoek met de oude sleutel geweigerd |

### S37 Voorstel beoordelen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | Zien wat er precies verandert en dat goedkeuren of afwijzen |
| Bereikbaar | Link uit de AI-app; Club › MCP-koppeling, Open voorstellen; signaal op Overzicht zolang er een voorstel openstaat |
| Inhoud | Samenvatting ("8 spelers in een team zetten"), tijdstip, tabel met per regel oude en nieuwe waarde, waarschuwingen zoals bij gewoon beheer (bijv. speler past niet bij het team), knoppen Goedkeuren en Afwijzen |
| Verouderd | Is er intussen iets gewijzigd, dan is goedkeuren niet mogelijk: "De gegevens zijn intussen gewijzigd. Laat een nieuw voorstel maken." |
| Acceptatie | Voor goedkeuren verandert er niets; na goedkeuren staat elke wijziging in het logboek |

**S22 Logboek** krijgt het kanaal MCP-koppeling in filter en detail. **S06 Overzicht** krijgt de signalen uit MCP-BEH-07 en MCP-SLE-04 en open voorstellen.

## 10. Gevolgen voor bestaande onderdelen

| Onderdeel | Gevolg bij de bouw |
| --- | --- |
| Rechtenmatrix (hoofdstuk 5) | Nieuwe actie: MCP-koppeling beheren en voorstellen beoordelen (clubbeheerder). De sleutel krijgt een eigen, vaste lijst van handelingen |
| Functiecatalogus (D8) | Nieuwe functie `koppeling.ai` (M8) |
| Datamodel | Nieuwe tabellen voor de koppeling met sleutel en voor voorstellen; per club gescheiden (T9). Wijzigingen zonder staflid als maker |
| Logboek (D7) | Kanaal `ai_koppeling` |
| Authenticatie | Nieuwe manier van toegang naast de sessie (A2); hoort bij de eigen controle van het inlogdeel (IC1) |
| E-mails (7.9) | Nieuwe variant van de beveiligingsmelding, aan alle clubbeheerders |
| Koude start (T11) | Op test duurt het eerste verzoek na een stille periode ongeveer 30 seconden. Voor MCP-TEC-05 moet de container op test wakker zijn tijdens testen en in productie altijd (`min_scale = 1`, ongeveer € 15 tot € 24 per maand) |
| Nachtelijke taak | Verlopen sleutels en voorstellen opruimen |

## 11. Technische uitgangspunten

Keuzes met beperkte impact, gecontroleerd op 23 december 2026 in de [MCP-specificatie 2026-07-28](https://modelcontextprotocol.io/specification/latest) en de [documentatie van Claude](https://claude.com/docs/connectors/building/authentication).

- De MCP-specificatie beveelt OAuth aan voor servers op internet, maar verplicht het niet. Met een clubsleutel (M1) wijken we van die aanbeveling af.
- Claude ondersteunt volgens de eigen documentatie een vaste sleutel in de header `Authorization` bij zelf toegevoegde koppelingen, in alle abonnementen. Andere AI-apps zijn niet gecontroleerd; een app die alleen OAuth ondersteunt, werkt niet.
- Toegang per persoon kan later naast of in plaats van de clubsleutel komen; de handelingen in hoofdstuk 5 blijven dan gelijk.
- De documentatie van Claude noemt versies tot en met 2025-11-25; daarom ondersteunen we ook die (MCP-TEC-02).
- De specificatie vraagt AI-apps om wijzigingen te laten bevestigen, maar verplicht dat niet. Markeringen als "alleen lezen" zijn een hint. Daarom liggen alle grenzen op onze server (M5).
- Verzoeken van Claude komen van de servers van Anthropic, niet van het apparaat van de gebruiker. Het IP-adres zegt dus niets over de gebruiker, en een grens per IP-adres (MCP-SLE-09) mag geldige sleutels niet blokkeren.
- De beveiligingspagina van de MCP-specificatie is bij de bouw van deel 1 nagelopen. Het verbinden met een sleutel vanuit Claude is op 23 december 2026 door Martijn getest op de testomgeving.

### Keuzes bij de bouw van deel 1

**Gebouwd.** S36, de clubsleutel, 13 leeshandelingen op `/mcp`, het logboek, signalen, e-mail en nachtelijke opruiming. Code: `apps/api/src/mcp` (server, sleutelcontrole en handelingen), `apps/api/src/api/aikoppeling.ts` (beheer van de sleutel) en `apps/web/src/beheer/club/AiKoppeling.tsx`.

**Toegang**

- **Sleutelcontrole apart.** `toegang.ts` bepaalt club en niveau; de handelingen kennen de sleutel niet. Zo kan toegang per persoon later zonder de handelingen te wijzigen.
- **Geldigheid.** Een sleutel werkt tot en met de laatste dag, in Nederlandse tijd. De nachtelijke taak wist daarna de hash en schrijft het verlopen in het logboek.
- **Pogingen (MCP-SLE-09).** Na 50 mislukte pogingen per uur vanaf één IP-adres volgt een weigering. Dit telt per container en raakt verzoeken met een geldige sleutel niet.
- **Webadressen (Origin).** Toegestaan zijn de eigen front-end, claude.ai, claude.com en apps zonder Origin.
- **Noodknop (MCP-BEH-08).** `ai_koppeling` en `ai_koppeling_uit_voor` in Terraform, van kracht na een uitrol. S36 toont dan dat de koppeling niet beschikbaar is; uitzetten blijft mogelijk.

**Gegevens en logboek**

- **Signalen.** Signalen over gegevens buiten 5.3, zoals uitnodigingen en privacyverzoeken, gaan alleen als aantal mee.
- **Teamhistorie.** Zonder begin- en einddatum, want die staan niet in 5.3.
- **Zelfde vraag binnen een uur (MCP-LOG-02).** Herkend aan een versleuteld kenmerk. Zoektekst staat niet in het logboek; daar staat alleen "zoekterm".
- **Technische logs.** De sleutel wordt overal gemaskeerd. Een onbekend webadres komt niet meer met zijn volledige inhoud in het log; dat geldt voor de hele API.

**Schermen**

- **Afwijkingen van het ontwerp.** Het slotscherm volgt de tekst van Analyse, zonder contactknop en link om versies te vergelijken: een contactadres en vergelijkingspagina bestaan nog niet. Bij het vervangen staat erbij dat je de connector in Claude verwijdert en opnieuw toevoegt, omdat Claude een bestaande connector niet laat wijzigen.
- **Toegevoegd.** Een bevestiging als een kortere geldigheid de sleutel direct laat verlopen (MCP-SLE-10), en de melding dat de koppeling niet beschikbaar is.

**Gemeten (MCP-TEC-04).** Lokaal met 1.000 spelers, 20 aanroepen per handeling: 95% van de aanroepen binnen 0,12 seconde. Op test komt daar de verbinding bij, en na een stille periode ongeveer 30 seconden opstarten. MCP-TEC-05 is dus nog niet gehaald; dat hangt aan `min_scale = 1` in productie (T11).

### Keuzes bij de bouw van deel 2

**Gebouwd.** Het niveau Lezen en bewerken, 17 wijzigende handelingen, `voorstel_status`, S37, Open voorstellen op S36, het signaal op Overzicht en de nachtelijke opruiming. Code: `apps/api/src/mcp/wijziging.ts` (direct of voorstel), `mcp/voorstellen.ts` (maken, beoordelen en uitvoeren), `mcp/handelingen/wijzigen.ts` en `indeling.ts`, `api/aivoorstel.ts` (opslag en opruiming) en `apps/web/src/beheer/club/Voorstel.tsx`.

**Wijzigen**

- **Eén set regels (MCP-GEB-01).** Schermen en koppeling roepen dezelfde functies aan voor spelers, selectie, teams en accommodaties. Er zijn geen eigen regels voor de koppeling.
- **Gelezen versie (MCP-GEB-06).** Leesantwoorden geven `versie` mee, en `spelvormen_lijst` het id van de veteranencategorie. Dat zijn geen persoonsgegevens. Bij de indeling telt het huidige vaste team als gelezen versie.
- **Herhaalkenmerk (MCP-GEB-08).** Wordt 24 uur bewaard, net als bij de API.
- **Grens van 20 per uur (MCP-VST-06).** `ai_direct_per_uur` in Terraform, van kracht na een uitrol.
- **Markering.** Handelingen die direct wijzigen, zijn voor de AI-app gemarkeerd als wijzigend en ingrijpend, zodat de app om bevestiging kan vragen. Handelingen die alleen een voorstel maken, zijn alleen als wijzigend gemarkeerd.

**Voorstellen**

- **Proef zonder opslaan.** Een voorstel wordt bij het maken en bij het openen van S37 echt uitgevoerd en meteen teruggedraaid. Zo komen fouten en waarschuwingen uit dezelfde regels, en is bij het openen al te zien of het voorstel verouderd is.
- **Hoogstens 50 open voorstellen per club**, zodat een AI-app de lijst niet kan laten vollopen.
- **Titel zonder namen van spelers.** Afwijking van het ontwerp: "1 speler op vertrokken zetten" in plaats van "Ruben Smit op vertrokken zetten". De titel blijft staan als de inhoud na 30 dagen is gewist. De naam staat wel in de tabel.
- **Verlopen sleutel.** Open voorstellen vervallen dan niet; ze blijven 7 dagen te beoordelen. Bij vervangen, uitzetten en een lager niveau vervallen ze wel, en S36 vraagt dan eerst om bevestiging.
- **Noodknop.** Houdt ook goedkeuren tegen. Afwijzen kan wel.
- **Privacy (MCP-PRV-02).** Een voorstel telt mee bij een inzageverzoek. Wordt een speler geanonimiseerd of verwijderd, dan wordt de inhoud van elk voorstel met die speler gewist; een open voorstel vervalt.

**Gemeten.** Een voorstel met 100 spelers is lokaal binnen een seconde gemaakt en goedgekeurd.

## 12. Klaar als

- [x] M1 tot en met M10 zijn besloten.
- [x] De nieuwe schermen, velden en rechten zijn bij de bouw verwerkt in de requirements van fase 1.
- [x] S36 en S37 zijn ontworpen en goedgekeurd (23 december 2026).
- [ ] Alle Must-eisen zijn gebouwd en automatisch getest. Deel 1 en 2 zijn klaar; alleen MCP-TEC-05 staat open (hangt aan `min_scale = 1` in productie, T11).
- [x] Acceptatietest op de testomgeving met De Waterkant: aanzetten, sleutel maken, verbinden vanuit Claude, een vraag stellen, één speler wijzigen, een voorstel goedkeuren, het logboek controleren en de sleutel vervangen. Uitgevoerd en akkoord door Martijn, 23 december 2026.
- [x] De oude sleutel werkt aantoonbaar niet meer, en de sleutel van De Waterkant geeft niets van een andere club. Automatisch getest en door Martijn gecontroleerd op de testomgeving (23 december 2026).

**Volgorde.** Eerst Gate 1, daarna de bouw en de eigen acceptatietest.
