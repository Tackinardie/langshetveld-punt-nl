# AI-koppeling (MCP)

**Status: concept van 23 december 2026, ter besluit. Er wordt nog niets gebouwd.**

Martijn heeft op 23 december 2026 besloten dat dit bij fase 1 hoort: een MCP-server die binnen de omgeving van één club kan lezen en bewerken, en die de clubbeheerder uitgeeft en beschikbaar stelt. De uitwerking hieronder is een voorstel. De besluiten M1 tot en met M9 zijn nog open; de eisen gaan uit van het voorstel bij elk besluit.

## 1. Wat het is

MCP (Model Context Protocol) is een open standaard waarmee een AI-app, zoals Claude, gegevens uit een ander systeem kan opvragen en daar handelingen kan uitvoeren. langshetveld.nl biedt dan een MCP-server aan; de gebruiker werkt in zijn eigen AI-app. In de beheermodule heet dit **AI-koppeling**, omdat "MCP" jargon is (2.5).

**Doel.** Een clubbeheerder of technisch coördinator kan beheerwerk in gewone taal doen, met dezelfde rechten en controles als in de beheermodule.

Voorbeelden met v.v. De Waterkant:

- "Welke teams hebben nog geen coach?"
- "Welke spelers van O11 zitten nog niet in een team?"
- "Zet de training van JO11-2 op dinsdag om 18:00 uur."
- "Verdeel de spelers zonder team in O9 over JO9-1 en JO9-2." Dit wordt een voorstel dat je in de beheermodule goedkeurt.

**Niet in deze versie.** Een eigen chat in de beheermodule, AI die uit zichzelf of op een schema werkt, toegang voor coaches (volgt met de coach-app), de publieke API voor websites (INT-05) en toegang voor platformbeheer.

## 2. Uitgangspunten

1. **De club beslist.** De koppeling staat standaard uit. Alleen een clubbeheerder zet haar aan en bepaalt wie haar mag gebruiken.
2. **Altijd als persoon.** Iedereen koppelt met het eigen account. Er bestaat geen gedeelde clubsleutel, zodat het logboek altijd laat zien wie iets deed.
3. **Nooit meer dan de rol.** De koppeling kan minder dan de gebruiker in de beheermodule, nooit meer.
4. **Zo min mogelijk persoonsgegevens.** Wat een AI-app ontvangt, verlaat langshetveld.nl. De meeste spelers zijn minderjarig.
5. **Terug te draaien.** Wat niet is terug te draaien of toegang geeft aan anderen, kan niet via de koppeling.

## 3. Hoe het werkt

1. **Aanzetten.** De clubbeheerder opent Club › AI-koppeling (S36), leest wat er wordt gedeeld en zet de koppeling aan.
2. **Uitgeven.** Hij kiest per persoon Geen, Lezen of Lezen en bewerken. Ook zichzelf geeft hij expliciet toegang.
3. **Verbinden.** De gebruiker voegt het adres van S36 toe in zijn AI-app. Die opent langshetveld.nl; de gebruiker logt in met tweestapsverificatie, kiest de club en het niveau en geeft toestemming (S37).
4. **Gebruiken.** De AI-app leest en wijzigt binnen die toestemming. Grotere wijzigingen komen als voorstel in de beheermodule (S38).
5. **Stoppen.** De gebruiker verbreekt zijn eigen koppeling (S21); de clubbeheerder kan elke koppeling intrekken of alles in één keer uitzetten (S36).

Wat een koppeling mag, is de doorsnede van: de rol en het bereik van de gebruiker (hoofdstuk 5), de versie van de club (4.12), het niveau dat de clubbeheerder heeft uitgegeven, het niveau dat de gebruiker bij het verbinden koos en de lijst in hoofdstuk 5 van dit document. Dit wordt bij elk verzoek opnieuw bepaald.

## 4. Te nemen besluiten

| Nr | Onderwerp | Voorstel | Alternatief | Waarom dit voorstel |
| --- | --- | --- | --- | --- |
| M1 | Hoe de clubbeheerder toegang uitgeeft | Per persoon, gekoppeld aan het eigen account, met niveau Lezen of Lezen en bewerken | Eén sleutel per club die de clubbeheerder deelt | Een gedeelde sleutel is niet aan een persoon te koppelen, omzeilt tweestapsverificatie en blijft werken als iemand vertrekt |
| M2 | Wie toegang kan krijgen | Clubbeheerders en technisch coördinatoren, de laatste binnen het eigen bereik | Alleen clubbeheerders | Dit zijn de rollen van de beheermodule. Coaches volgen met de coach-app |
| M3 | Welke persoonsgegevens de AI-app krijgt | Van spelers: naam, geboortejaar, geslacht, team, rugnummer, positie, voorkeursvoet en alleen "beschikbaar" of "niet beschikbaar". Van staf: naam en rollen. De rest niet (5.3) | Alles wat de rol in de beheermodule ziet; of spelers zonder naam | Zonder namen is bewerken onbruikbaar. Contactgegevens en de reden van afwezigheid (gezondheid) zijn voor deze taken niet nodig |
| M4 | Wat er bewerkt mag worden | Spelers, teams, indeling, vaste trainingen en accommodaties (5.2). Niet: verwijderen, anonimiseren, rollen, uitnodigingen, seizoen activeren, instellingen | Ook staf uitnodigen en rollen toekennen | Alles in de lijst is te herstellen. Een rol of uitnodiging geeft iemand toegang tot gegevens van kinderen |
| M5 | Goedkeuring van wijzigingen | Een wijziging van één speler, team of accommodatie werkt direct. Meer tegelijk, archiveren en vertrokken zetten worden een voorstel dat de gebruiker in de beheermodule goedkeurt (S38) | Alles direct, met alleen de bevestiging in de AI-app; of alles als voorstel | Of een AI-app om bevestiging vraagt, bepaalt de app en de gebruiker; wij kunnen dat niet afdwingen. Een voorstel in de beheermodule wel. Kost een extra scherm |
| M6 | Welke AI-apps | Een lijst die platformbeheer bijhoudt, beginnend met Claude (web, desktop en mobiel) | Elke app die de standaard ondersteunt | Beperkt misleiding met een nagemaakte app en we testen wat we aanbieden. Een app toevoegen is een kleine wijziging |
| M7 | Duur van een koppeling | Verloopt na 30 dagen zonder gebruik en altijd na 90 dagen; daarna opnieuw verbinden | Gelijk aan de beheersessie (30 minuten, uiterlijk 12 uur, A3) | Met de beheersessie moet je bijna elke keer opnieuw verbinden. Dit is wel ruimer dan A3; daar staan direct intrekken, minder gegevens en minder rechten tegenover |
| M8 | In welke versie | Topklasse, zoals de publieke API (INT-05). Tijdens de pilot heeft elke club het | In elke versie | Vraagt support en doorlopend onderhoud; past bij clubs met een technisch kader |
| M9 | Plaats in fase 1 | Onderdeel van fase 1, gebouwd na stap 5 en 6 van de lopende acceptatietest, met een eigen teststap 7 vóór Gate 1 | Gate 1 eerst afronden zonder koppeling, en deze daarna leveren | Volgt de opdracht. Gevolg: Gate 1 schuift op met ontwerp, bouw en test van de koppeling |

## 5. Wat de koppeling kan

### 5.1 Lezen

| Onderdeel | Wat | Clubbeheerder | Technisch coördinator |
| --- | --- | --- | --- |
| Context | Club, eigen rol en niveau, seizoenen | Ja | Ja |
| Overzicht | Kerncijfers en signalen (S06) | Ja | Binnen bereik |
| Spelers | Zoeken, filteren en details volgens 5.3 | Ja | Binnen bereik |
| Teams | Lijst, selectie, staf en vaste trainingen | Ja | Binnen bereik |
| Staf | Namen en rollen | Ja | Binnen bereik (B11) |
| Analyse | Bezetting en doorstroom (S28) | Ja | Binnen bereik |
| Spelvormen en lichtingen | Inzien | Ja | Ja |
| Accommodaties | Velden en bezetting | Ja | Nee |

### 5.2 Bewerken

| Handeling | Clubbeheerder | Technisch coördinator | Werking (M5) |
| --- | --- | --- | --- |
| Speler toevoegen of wijzigen (alleen velden uit 5.3, zonder beschikbaarheid) | Ja | Binnen bereik | Direct |
| Eén speler in een team zetten, verplaatsen of eruit halen; type en rugnummer wijzigen | Ja | Binnen bereik | Direct |
| Hetzelfde voor meer spelers | Ja | Binnen bereik | Voorstel |
| Team toevoegen of wijzigen | Ja | Nee | Direct |
| Vaste trainingen van een team wijzigen | Ja | Nee | Direct |
| Accommodatie of veld toevoegen of wijzigen | Ja | Nee | Direct |
| Team archiveren of herstellen | Ja | Nee | Voorstel |
| Speler op vertrokken zetten of terugzetten | Ja | Nee | Voorstel |

**Nooit via de koppeling**, ook niet als voorstel:

- verwijderen, anonimiseren, privacyverzoeken en bewaartermijnen;
- staf uitnodigen, rollen en clubrollen toekennen of intrekken, staf aan een team koppelen;
- een seizoen aanmaken, activeren of verwijderen;
- beschikbaarheid wijzigen (de reden kan een blessure zijn);
- clubgegevens, huisstijl, instellingen, spelvormen, lichtingen en abonnement wijzigen;
- importeren, exporteren en bestanden;
- het logboek inzien;
- accounts, wachtwoorden, tweestapsverificatie en de AI-koppeling zelf.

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
| MCP-BEH-02 | Bij aanzetten bevestigt de clubbeheerder een tekst over welke gegevens naar de AI-app gaan en dat de club verantwoordelijk is voor de keuze van die app. Tijdstip, persoon en versie van de tekst worden bewaard. | M |
| MCP-BEH-03 | De clubbeheerder geeft per persoon Geen (standaard), Lezen of Lezen en bewerken. Alleen actieve clubbeheerders en technisch coördinatoren zijn te kiezen. | M |
| MCP-BEH-04 | De clubbeheerder ziet alle koppelingen: persoon, app, niveau, verbonden op, laatst gebruikt en verloopt op. Hij kan elke koppeling intrekken. | M |
| MCP-BEH-05 | Uitzetten verbreekt na bevestiging alle koppelingen van de club en laat open voorstellen vervallen. Weer aanzetten herstelt ze niet; de uitgegeven niveaus blijven bewaard. | M |
| MCP-BEH-06 | Een lager niveau geldt direct. Een hoger niveau werkt pas nadat de gebruiker opnieuw toestemming geeft. | M |
| MCP-BEH-07 | Verliest iemand zijn clubrol of toegang, dan vervallen het niveau en de koppelingen bij die club direct. | M |
| MCP-BEH-08 | Platformbeheer kan de koppeling voor alle clubs of één AI-app uitzetten bij een beveiligingsprobleem. In deze versie kan dat via configuratie, zonder scherm. | M |

### 6.2 Verbinden en beveiliging

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-AUT-01 | Verbinden gaat via OAuth 2.1 met PKCE (S256), met de inlog van langshetveld.nl. De AI-app krijgt nooit het wachtwoord of de tweestapscode. Vaste API-sleutels bestaan niet. | M |
| MCP-AUT-02 | Tweestapsverificatie is verplicht voor iedereen die verbindt, ook voor een technisch coördinator bij een club die dat niet verplicht stelt. | M |
| MCP-AUT-03 | Een koppeling hoort bij één persoon, één club en één AI-app. Wie bij twee clubs werkt, verbindt twee keer. | M |
| MCP-AUT-04 | De gebruiker kiest bij toestemming Lezen (standaard) of Lezen en bewerken, tot hoogstens het uitgegeven niveau. | M |
| MCP-AUT-05 | Een toegangssleutel is maximaal 1 uur geldig en wordt vernieuwd met een sleutel die bij elk gebruik wisselt. Hergebruik van een oude vernieuwingssleutel verbreekt de koppeling. De database bewaart alleen hashes (zoals A2). | M |
| MCP-AUT-06 | Een koppeling verloopt na 30 dagen zonder gebruik en uiterlijk na 90 dagen (M7). | M |
| MCP-AUT-07 | Elk verzoek controleert in de database of de koppeling, het account, de rol, het niveau en de clubinstelling nog geldig zijn. Intrekken werkt dus vanaf het volgende verzoek. | M |
| MCP-AUT-08 | Een nieuw wachtwoord, "overal uitloggen" en een reset van de tweestapsverificatie verbreken alle koppelingen van het account. | M |
| MCP-AUT-09 | De server accepteert alleen sleutels die voor deze MCP-server zijn uitgegeven. Een sessie van de beheermodule werkt niet op de MCP-server, en omgekeerd. | M |
| MCP-AUT-10 | Alleen AI-apps op de lijst (M6) kunnen verbinden, en alleen met hun vastgelegde terugkeeradres. | M |
| MCP-AUT-11 | Bij een nieuwe koppeling krijgt de gebruiker de beveiligingsmelding E05, met app, club en niveau. | M |

### 6.3 Lezen en bewerken

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-GEB-01 | De koppeling gebruikt dezelfde regels, rechtenmatrix en clubscheiding (T9) als de API. Regels worden niet opnieuw gebouwd. | M |
| MCP-GEB-02 | De AI-app ziet alleen de handelingen die voor deze koppeling mogen. Een niet toegestane handeling wordt ook bij een directe aanroep geweigerd. | M |
| MCP-GEB-03 | Elke handeling heeft een Nederlandse naam en beschrijving en is gemarkeerd als lezend of wijzigend. | M |
| MCP-GEB-04 | Zonder opgegeven seizoen geldt het actieve seizoen; het antwoord noemt altijd het seizoen. Een afgesloten seizoen is alleen te lezen. | M |
| MCP-GEB-05 | Een wijziging gebruikt vaste id's, nooit alleen een naam. Zijn er twee spelers met dezelfde naam, dan geeft zoeken beide terug met geboortejaar en team. | M |
| MCP-GEB-06 | Een wijziging stuurt de gelezen versie mee (B5). Heeft iemand anders het object intussen gewijzigd, dan wordt er niets opgeslagen. | M |
| MCP-GEB-07 | Een wijziging antwoordt met de oude en nieuwe waarde en een link naar het object in de beheermodule. | M |
| MCP-GEB-08 | Een herhaalde aanroep met dezelfde sleutel voert een wijziging niet twee keer uit (B5d). | M |
| MCP-GEB-09 | Fouten geven de Nederlandse melding van de API (API-05), zodat de AI-app kan uitleggen wat er mis is. | M |
| MCP-GEB-10 | Lijsten geven hoogstens 100 regels per keer, met het totaal en een manier om verder te lezen. | M |
| MCP-GEB-11 | Kant-en-klare opdrachten, zoals "controleer of het seizoen klaar is om te starten". | C |

### 6.4 Voorstellen

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-VST-01 | Een handeling met werking Voorstel (5.2) wijzigt niets, maar maakt een voorstel met alle wijzigingen en geeft een link naar S38. | M |
| MCP-VST-02 | Alleen de gebruiker die het voorstel liet maken, kan het goedkeuren of afwijzen, ingelogd in de beheermodule. De AI-app kan dat niet. | M |
| MCP-VST-03 | Bij goedkeuren worden rechten en gegevens opnieuw gecontroleerd. Het voorstel wordt helemaal uitgevoerd of helemaal niet. | M |
| MCP-VST-04 | Een voorstel bevat hoogstens 100 wijzigingen en vervalt na 7 dagen. De inhoud wordt 30 dagen na afhandelen of vervallen gewist. | M |
| MCP-VST-05 | De AI-app kan de status van een eigen voorstel opvragen. | S |

### 6.5 Logboek en privacy

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-LOG-01 | Elke wijziging komt in het logboek met de persoon, het nieuwe kanaal "AI-koppeling" en de naam van de app. Dit geldt ook voor een goedgekeurd voorstel. | M |
| MCP-LOG-02 | Elk antwoord met spelersnamen geeft een logboekregel met het onderdeel, de filters en het aantal spelers. Het openen van één speler geeft een regel bij die speler. Dezelfde vraag binnen een uur geeft geen nieuwe regel. | M |
| MCP-LOG-03 | Aan- en uitzetten, uitgeven, verbinden, intrekken, verlopen en voorstellen goedkeuren of afwijzen staan in het logboek. | M |
| MCP-LOG-04 | langshetveld.nl ontvangt en bewaart het gesprek met de AI niet. In technische logs staan geen invoer, antwoorden of sleutels. | M |
| MCP-PRV-01 | Alleen gegevens uit 5.3 gaan naar de AI-app. Een automatische test bewaakt dit voor elke handeling. | M |
| MCP-PRV-02 | Bij inzage en anonimiseren (S23) tellen ook logboekregels en open voorstellen van de koppeling mee. | M |

MCP-LOG-02 is strenger dan besluit B4, waar lijsten niet worden gelogd. Een lijst die naar een AI-app gaat, verlaat het platform en lijkt daarmee op een export.

### 6.6 Techniek en kwaliteit

| ID | Eis | Prio |
| --- | --- | --- |
| MCP-TEC-01 | De MCP-server is onderdeel van de bestaande API, op `https://api.langshetveld.nl/mcp` (test: `https://api.test.langshetveld.nl/mcp`), met Streamable HTTP. | M |
| MCP-TEC-02 | De server ondersteunt MCP-versie 2026-07-28 en de vorige versie 2025-11-25. | M |
| MCP-TEC-03 | Hoogstens 60 aanroepen per minuut per koppeling en 1.000 per uur per club; daarboven een duidelijke melding. De grenzen zijn instelbaar. | M |
| MCP-TEC-04 | 95% van de aanroepen is binnen 2 seconden klaar, gemeten met 1.000 spelers. | S |
| MCP-TEC-05 | De API reageert op het eerste verzoek binnen 10 seconden, ook na een stille periode. | M |
| MCP-TEC-06 | De rechten zijn per handeling, rol en niveau automatisch getest, inclusief toegang tot een andere club (De Waterkant en SV Oostkade). | M |

## 7. Risico's

| Risico | Maatregel | Wat overblijft |
| --- | --- | --- |
| **Misleiding via gegevens.** In een naam of ander tekstveld kan een opdracht aan de AI staan | Gegevens gaan als aparte velden mee, geen vrije notities; geen gevaarlijke handelingen; voorstellen bij grotere wijzigingen | Een AI-app kan nog een enkele, herstelbare wijziging doen die niet was gevraagd |
| **De AI begrijpt het verkeerd** en wijzigt de verkeerde speler | Vaste id's, oude en nieuwe waarde in het antwoord, logboek, voorstellen | De gebruiker moet het antwoord controleren |
| **Persoonsgegevens van kinderen bij een AI-aanbieder**, mogelijk buiten de EU | Standaard uit, minder gegevens, uitleg bij aanzetten, logboek | Wat eenmaal in de AI-app staat, kunnen wij niet terughalen of anonimiseren |
| **Nagemaakte AI-app** vraagt toestemming | Lijst met toegestane apps, vaste terugkeeradressen, toestemmingsscherm, melding per e-mail | – |
| **Gestolen sleutel** | Korte duur, wisselende sleutels, direct intrekken | Misbruik binnen de rechten van de koppeling, tot iemand intrekt of de koppeling verloopt |

## 8. Privacy en juridisch

Het uitgangspunt, te bevestigen door de jurist: de club kiest de AI-app en geeft de opdracht om gegevens daarheen te sturen. De AI-aanbieder werkt dan voor de club en is geen subverwerker van langshetveld.nl. Onze eigen opslag en verwerking blijven binnen de EU (NFR-PRV-07); het gebruik in de AI-app valt daar mogelijk buiten.

Voor de jurist (ook opgenomen in `docs/juridisch/vragen-jurist.md`):

1. Klopt deze rolverdeling, en wat moet de clubbeheerder daarvoor bevestigen?
2. Mag een club dit doen als een vrijwilliger een persoonlijk AI-abonnement gebruikt, zonder verwerkersovereenkomst tussen club en AI-aanbieder?
3. Is een gegevensbeschermingseffectbeoordeling (DPIA) nodig, omdat het om kinderen gaat?
4. Wat moet de club aan spelers, ouders en staf vertellen?

De clubovereenkomst, verwerkersovereenkomst en privacyverklaring noemen de koppeling nog niet. **Tot de juridische toets klaar is, mag de koppeling alleen met fictieve gegevens werken**, net als de rest van de pilot (J8). In productie blijft zij uit tot de teksten zijn aangepast.

## 9. Schermen

Deze drie schermen en één uitbreiding moeten nog worden ontworpen, in de toestanden uit 2.4.

### S36 AI-koppeling

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Clubbeheerder |
| Doel | De koppeling beschikbaar stellen, toegang uitgeven en toezicht houden |
| Bereikbaar | Club › nieuw tabblad AI-koppeling |
| Uit | Uitleg in gewone taal, lijst van gegevens die wel en niet worden gedeeld, knop "AI-koppeling aanzetten" met bevestiging |
| Aan | Het adres met kopieerknop en een korte uitleg per AI-app; tabel Toegang (persoon, rol, niveau); tabel Koppelingen (persoon, app, niveau, laatst gebruikt, verloopt op, intrekken); link naar het logboek met filter op dit kanaal; knop Uitzetten |
| Leeg | "Nog niemand heeft toegang. Kies wie de AI-koppeling mag gebruiken." |
| Niet in deze versie | Slotkaart volgens 2.4 |
| Acceptatie | Na uitzetten of intrekken wordt het eerstvolgende verzoek van de AI-app geweigerd |

### S37 Toestemming geven

| Onderdeel | Specificatie |
| --- | --- |
| Rol | Wie toegang heeft gekregen; geopend door de AI-app, na inloggen en tweestapscode |
| Doel | Bewust toestemming geven aan één app voor één club |
| Inhoud | Naam van de app; het account; keuze van de club (alleen clubs waar toegang is); niveau, met Lezen als standaard; wat de app wel en niet kan; duur; knoppen Toestaan en Weigeren |
| Geen toegang | "Je clubbeheerder heeft de AI-koppeling nog niet voor je aangezet." |
| Apparaat | Werkt ook op de telefoon, omdat de AI-app daar kan draaien. Uitzondering op "geen beheer op de telefoon" (TEL-OVR-03): alleen dit scherm en het inloggen ervoor |
| Acceptatie | Zonder Toestaan ontstaat er geen koppeling. Weigeren brengt de gebruiker terug naar de app |

### S38 Voorstel beoordelen

| Onderdeel | Specificatie |
| --- | --- |
| Rol | De gebruiker die het voorstel liet maken |
| Doel | Zien wat er precies verandert en dat goedkeuren of afwijzen |
| Bereikbaar | Link uit de AI-app; melding op Overzicht zolang er een voorstel openstaat |
| Inhoud | Samenvatting ("14 spelers naar JO9-1 en JO9-2"), app en tijdstip, tabel met per regel oude en nieuwe waarde, waarschuwingen zoals bij gewoon beheer (bijv. speler past niet bij het team), knoppen Goedkeuren en Afwijzen |
| Verouderd | Is er intussen iets gewijzigd, dan is goedkeuren niet mogelijk: "De gegevens zijn intussen gewijzigd. Laat een nieuw voorstel maken." |
| Acceptatie | Voor goedkeuren verandert er niets; na goedkeuren staat elke wijziging in het logboek |

**S21 Mijn profiel** krijgt het blok "Gekoppelde AI-apps": app, club, niveau, laatst gebruikt en Verbreken. **S22 Logboek** krijgt het kanaal AI-koppeling in filter en detail.

## 10. Gevolgen voor bestaande onderdelen

| Onderdeel | Gevolg bij de bouw |
| --- | --- |
| Rechtenmatrix (hoofdstuk 5) | Nieuwe acties: koppeling beheren (clubbeheerder) en koppeling gebruiken (clubbeheerder, technisch coördinator) |
| Functiecatalogus (D8) | Nieuwe functie `koppeling.ai` (M8) |
| Datamodel | Nieuwe tabellen voor clubinstelling en toegang, koppelingen en sleutels, en voorstellen; per club gescheiden (T9) |
| Logboek (D7) | Kanaal `ai_koppeling` en de naam van de app |
| Authenticatie | De API geeft voor het eerst sleutels uit aan een andere partij; dit hoort bij de eigen controle van het inlogdeel (IC1) |
| Koude start (T11) | Op test duurt het eerste verzoek ongeveer 30 seconden, terwijl Claude bij het verbinden 10 seconden wacht. Voor MCP-TEC-05 moet de container op test wakker zijn tijdens testen en in productie altijd (`min_scale = 1`, ongeveer € 15 tot € 24 per maand) |
| Nachtelijke taak | Verlopen koppelingen, sleutels en voorstellen opruimen |

## 11. Technische uitgangspunten

Keuzes met beperkte impact, gecontroleerd op 23 december 2026 in de [MCP-specificatie 2026-07-28](https://modelcontextprotocol.io/specification/latest) en de [documentatie van Claude](https://claude.com/docs/connectors/building/authentication).

- Autorisatie volgt de MCP-specificatie: vindbare metadata van de server (RFC 9728) en van de inlogdienst (RFC 8414), en sleutels die aan deze server zijn gebonden (RFC 8707).
- AI-apps maken zich bekend met een Client ID Metadata Document. Dynamische registratie bouwen we niet: die is in de specificatie van 2026-07-28 verouderd verklaard en past niet bij een vaste lijst (M6). Claude ondersteunt de gekozen methode.
- De documentatie van Claude noemt versies tot en met 2025-11-25; daarom ondersteunen we ook die (MCP-TEC-02).
- De specificatie vraagt AI-apps om wijzigingen te laten bevestigen, maar verplicht dat niet. Markeringen als "alleen lezen" zijn een hint. Daarom liggen alle grenzen op onze server (M5).
- Verzoeken van Claude komen van de servers van Anthropic, niet van het apparaat van de gebruiker. Het IP-adres in een koppeling zegt dus niets over de gebruiker.
- Bij de bouw eerst nalopen: de beveiligingspagina van de MCP-specificatie en de bekendmaking per Claude-app, die nu niet zijn gecontroleerd.

## 12. Klaar als

- [ ] M1 tot en met M9 zijn besloten en verwerkt in de requirements van fase 1.
- [ ] S36, S37, S38 en de uitbreiding van S21 zijn ontworpen en goedgekeurd.
- [ ] Alle Must-eisen zijn gebouwd en automatisch getest.
- [ ] Acceptatietest op de testomgeving met De Waterkant: aanzetten, toegang geven, verbinden vanuit Claude, een vraag stellen, één speler wijzigen, een voorstel goedkeuren, het logboek controleren en intrekken.
- [ ] Een technisch coördinator met één lichting krijgt aantoonbaar niets van buiten die lichting.

**Volgorde.** Eerst de besluiten, daarna de schermontwerpen, dan pas de bouw.
