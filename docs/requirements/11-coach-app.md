# Coach-app op de tablet (fase 2, spoor A)

Ontwerp voor de schermen van de coach-app op tablet, op basis van [01-algemeen.md](01-algemeen.md) (hoofdstuk 6 en 8.1), de herkenbaarheid uit fase 1 (2.7) en de API van [07-wedstrijden-en-trainingen.md](07-wedstrijden-en-trainingen.md). De telefoon (live registreren, offline) volgt in fase 3.

Status: concept van 23 december 2026. Stap A1 (schermen ontwerpen) is begonnen; er is nog niets gebouwd.

## Uitgangspunten

- **Altijd donker** (BEH-ID-01), met kleur 3 van de club als actiekleur. Geen beheerband en geen verticale menubalk.
- **Eén team tegelijk.** De teamnaam linksboven toont en wisselt het team. Alles op het scherm gaat over dat team.
- **Maximaal twee tikken** van het startscherm naar het werk van dat moment. De grootste tegel is steeds de eerstvolgende actie (LF-02).
- **Slepen kan altijd ook met tikken:** eerst op de speler, dan op de plek. Dat werkt ook met een toetsenbord (NFR-GEB-04).
- **Geen ranglijst van jeugdspelers** (LF-10). Spelers staan op rugnummer of positie, nooit standaard op doelpunten of speeltijd.
- **Rechten volgens W2.** Wie iets niet mag wijzigen, ziet hetzelfde scherm zonder knoppen om te wijzigen.
- **Formaten:** 1180 × 820 (landschap) en 820 × 1180 (portret), met dezelfde grens van 1100 px als de beheermodule.

## Navigatie

Bovenbalk met clublogo, teamnaam (teamkeuze) en profielmenu ("Naar beheer" alleen met een beheerrol, BEH-ID-05). Onderin een tabbalk met vijf onderdelen: Start, Wedstrijden, Trainingen, Team en Statistieken.

## Schermen

Alleen de Must-eisen die nodig zijn voor Gate 2. Should en Could volgen op basis van de pilot (hoofdstuk 10 van het algemene document).

| Scherm | Inhoud | Eisen | Bouwstap | Ontwerp |
| --- | --- | --- | --- | --- |
| C01 Start | Tegels met de eerstvolgende actie, selectie, trainingen en statistieken | LF-02 | A2 | Voorstel |
| C02 Teamkeuze en profielmenu | Wisselen van team, naar beheer, uitloggen | BEH-ID-05, 06 | A2 | Te doen |
| C03 Op het beginscherm zetten | Uitleg per apparaat | TECH-05 | A2 | Te doen |
| C04 Programma | Komende en gespeelde wedstrijden | TAB-WVB-01 | A3 | Te doen |
| C05 Wedstrijd toevoegen of wijzigen | Ook afgelasten en verwijderen | TAB-WVB-01 | A3 | Te doen |
| C06 Wedstrijd · Selectie | Spelerskaarten met beschikbaarheid, basis of wissel volgt in C07 | TAB-WVB-02, LF-03 | A3 | Voorstel |
| C07 Wedstrijd · Opstelling | Veld, formatie, wisselspelers en speeltijd tot nu toe | TAB-WVB-03, 05, LF-04 | A4 | Voorstel |
| C08 Trainingskalender | Vaste en losse trainingen, afgelasten | TAB-TRN-01 | A5 | Te doen |
| C09 Training toevoegen of wijzigen | Losse training of één training uit de reeks | TAB-TRN-01 | A5 | Te doen |
| C10 Training · Aanwezigheid | Aanwezig, afgemeld, afwezig of geblesseerd per speler | TAB-TRN-02 | A5 | Te doen |
| C11 Wedstrijd · Verloop invullen | Doelpunten, wissels en kaarten na afloop invoeren en corrigeren | TAB-ANA-03 | A6 | Te doen |
| C12 Wedstrijd · Verslag | Uitslag, tijdlijn, opstelling en speeltijd | TAB-ANA-02 | A6 | Te doen |
| C13 Team | Alle spelers als kaart | LF-03 | A7 | Te doen |
| C14 Spelersprofiel | Speeltijd, opkomst, doelpunten, assists, kaarten en posities | TAB-ONT-01 | A7 | Te doen |
| C15 Speeltijd van het team | Speeltijd en basisplaatsen per speler over het seizoen | TAB-WVB-05 | A7 | Te doen |
| C16 Teamdashboard | Resultaten, doelsaldo, doelpunten per periode en opkomst | TAB-ANA-01 | A8 | Te doen |

Elk scherm krijgt ook de verplichte toestanden: leeg, laden, fout, geen rechten, alleen inzien en Niet in deze versie waar dat past.

## Formaties

De formatie telt de keeper mee en is samen altijd gelijk aan de spelvorm. Vak 1 is de keeper; daarna tellen de vakken van achter naar voren en van links naar rechts.

| Spelvorm | Voorstel voor de keuzes (de eerste is de standaard) |
| --- | --- |
| 8-tegen-8 | 1-3-2-2, 1-3-1-3, 1-2-3-2, 1-3-3-1 |
| 11-tegen-11 | 1-4-3-3, 1-4-4-2, 1-3-4-3, 1-4-2-3-1 |

De andere spelvormen (4, 6 en 9) volgen bij stap A4. Correctie: TAB-WVB-03 en `07-wedstrijden-en-trainingen.md` noemden 1-3-2-3 als voorbeeld bij 8-tegen-8. Dat zijn negen spelers; het voorbeeld is nu 1-3-1-3.

## Keuzes bij het ontwerp

- Selectie en opstelling zijn twee tabbladen van dezelfde wedstrijd en worden met één knop Opslaan bewaard, omdat de API ze in één keer opslaat met een versie.
- Een geblesseerde of afwezige speler staat in een aparte groep onderaan. De coach kan hem toch kiezen, want beschikbaarheid is een voorstel (D4).
- Bij de opstelling staat de speeltijd per speler op volgorde van rugnummer, zodat het geen ranglijst wordt.

## Open besluiten

| Nr. | Besluit | Uiterlijk |
| --- | --- | --- |
| CA1 | Is de stijl van C01, C06 en C07 goed als basis voor de andere schermen? | Vóór de rest van A1 |
| CA2 | Beheer en coach-app in één app met twee werkplekken, of in twee apps (T4)? | Vóór A2 |
| CA3 | Invulling van Gate 2 | Vóór de pilot met coaches |
