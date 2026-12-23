# Backlog en overdrachtsspecificatie fase 1

Fase 1 (back-end en beheermodule) is gebouwd. Deze backlog beschrijft wat er is opgeleverd, als epics en user stories met acceptatiecriteria, en per story waar het staat: ontwerp, adres in de app, code en tests. Er zijn drie doelen:

1. **Overdracht** aan een ander team of een nieuwe sessie: per scherm de eis, wat er is gebouwd en waar.
2. **Acceptatietest** met de pilotclub: de criteria zijn een afvinklijst voor Gate 1.
3. **Restpunten**: wat nog openstaat staat onderaan in één lijst.

Besluit (20 december 2026): de backlog dekt fase 1, als overdracht en als markdown in de repo. De backlog van de coach-app op tablet staat in [fase-2-coach-app.md](fase-2-coach-app.md) (epics E12–E18); die van fase 3 volgt zodra daarvoor schermontwerpen zijn. De punten over privacy en beveiliging die na de pilot volgen, staan al in [fase-2.md](fase-2.md). Zie `docs/requirements/08-beheermodule.md`, Besluiten.

## Leeswijzer

- De bron van de eisen is `docs/requirements/02-fase-1-back-end-en-beheer.md`, hoofdstuk 7 en 8. De stories volgen de schermnummers (S01–S35, P01–P03); de criteria zijn kort samengevat. Bij twijfel geldt de specificatie.
- Wat er bij de bouw is gekozen en waarom staat in `docs/requirements/06-api.md` (API) en `08-beheermodule.md` (schermen), per deel onder Keuzes bij de bouw.
- Ontwerpen staan onder `docs/ontwerp/schermen/`; in de stories staat het pad daarbinnen.
- Paden naar code zijn relatief vanaf de map van het onderdeel (bijvoorbeeld `apps/web/src/beheer/teams/`), tenzij het volledige pad er staat.

**Status per story en per criterium.**

| Teken | Betekenis |
| --- | --- |
| ✓ | Gebouwd volgens de specificatie |
| ◐ | Gebouwd met een afwijking; de afwijking staat erbij en in `08-beheermodule.md` |
| ○ | Open: nog niet gebouwd of nog niet ingericht |
| ⏱ | Prestatie-eis die nog niet (volledig) is gemeten |

✓ betekent: gebouwd, met de API-tests (tegen PostgreSQL 16) en de unit-tests groen, en per deel beoordeeld aan de hand van schermafdrukken tegen de echte API (besluit V2). Een end-to-end-test van de schermen bestaat niet; de acceptatietest met de pilotclub bevestigt het.

## Epics

| Epic | Onderwerp | Schermen | Stories | Stand |
| --- | --- | --- | --- | --- |
| [E01](E01-toegang-en-account.md) | Toegang en account | S01–S05, S21, S33–S35 | 9 | ◐ 1 open (voorwaarden) |
| [E02](E02-overzicht.md) | Overzicht | S06 | 1 | ✓ |
| [E03](E03-club.md) | Club | S07, S30, S31, S08, S26, S27 | 6 | ✓ |
| [E04](E04-seizoenen.md) | Seizoenen | S09, S10 | 2 | ✓ |
| [E05](E05-teams.md) | Teams | S11, S12, S25, S13 | 4 | ✓ |
| [E06](E06-spelers.md) | Spelers | S14, S15, S16, S24, S17 | 5 | ✓ |
| [E07](E07-staf.md) | Staf | S18, S19, S20, S29 | 4 | ✓ |
| [E08](E08-privacy-en-logboek.md) | Privacy en logboek | S22, S23, S32 | 3 | ✓ |
| [E09](E09-analyse.md) | Analyse | S28 | 1 | ✓ fase 1; tabbladen van fase 2 open |
| [E10](E10-platformbeheer.md) | Platformbeheer | P01, P02, P03 | 3 | ✓ |
| [E11](E11-back-end-en-techniek.md) | Back-end, e-mails en techniek | API-01–08, E01–E05 | 8 | ◐ test draait; productie open |

Afwijkingen (◐) zijn kleine verschillen met het ontwerp of de specificatie, meestal omdat de API een gegeven niet levert. Ze zijn bij de bouw gemeld en vastgelegd; geen ervan blokkeert de pilot.

## Definition of Done fase 1

Uit `02-fase-1-back-end-en-beheer.md`, hoofdstuk 9, met de stand op 23 december 2026.

| Punt | Stand |
| --- | --- |
| Alle 38 schermen ontworpen in de states uit 2.4 en goedgekeurd | ✓ ontworpen in claude.ai; goedgekeurd per deel via de pull requests |
| Alle schermen gebouwd, op tablet (landschap en portret) en computer | ✓ stap 5, deel 1–9 |
| Alle API-resources gebouwd, gedocumenteerd en getest | ✓ gebouwd en getest; OpenAPI inclusief de inlogroutes |
| Rechtenmatrix per rol automatisch getest op de API | ✓ rechtentests per onderdeel |
| De vier kernflows end-to-end getest met de voorbeeldclub | ✓ met de hand doorlopen op test door Martijn; zie de acceptatietest hieronder. Een geautomatiseerde end-to-end-test is er niet |
| Import van 500 spelers foutloos uit CSV en Excel | ✓ 500 spelers uit CSV in de test; Excel apart getest |
| Verwerkersovereenkomst en privacyverklaring beschikbaar | → verschoven naar [fase 2](fase-2.md) (besluit J8); concepten staan in [docs/juridisch](../juridisch/README.md) |
| De Waterkant zelfstandig ingericht door een testgebruiker (Gate 1) | ✓ Gate 1 gehaald op 23 december 2026 (besluit van Martijn): na de eigen test heeft een testgebruiker v.v. Lindewaard ingericht, met dezelfde soort gegevens (21 teams, 320 spelers, 42 stafleden) |

## Acceptatietest voor Gate 1

Voorstel voor de test met een testgebruiker in de rol van clubbeheerder, op de testomgeving:

1. Platformbeheer: KNVB-standaard 2026-2027 publiceren (P03) en De Waterkant aanmaken (P02).
2. Flow 6.1 Een club starten: activeren (S02, S04), Club inrichten (S07, S30, S31, S08, S26, S27).
3. Flow 6.3 Spelers importeren: 320 spelers uit een bestand (S17), teams maken (S13) en indelen (S25).
4. Flow 6.2 Staf uitnodigen: 45 stafleden via S20 en S29; een uitnodiging activeren als staflid.
5. Flow 6.4 Nieuw seizoen voorbereiden: S10 doorlopen en activeren (S09).
6. Controleren met Overzicht (S06), Analyse (S28) en het logboek (S22); de criteria in E01–E10 afvinken.

Daarbij de prestatie-eisen meten met 1.000 spelers en 2 jaar logboek: gedaan op 23 december 2026, zie [prestatiemetingen](prestatiemetingen.md).

**Stand op 23 december 2026** (testomgeving, door Martijn als clubbeheerder):

| Stap | Stand |
| --- | --- |
| 1 | ✓ KNVB-standaard 2026-2027 gepubliceerd; De Waterkant aangemaakt |
| 2 | ✓ Geactiveerd met tweestapsverificatie; welkomstchecklist afgerond |
| 3 | ✓ Spelers geïmporteerd uit `docs/testdata/spelers-de-waterkant-320.csv`, teams gemaakt en een aantal spelers zonder team ingedeeld (S25) |
| 4 | ✓ Staf uitgenodigd via S29 en S20 en accounts geactiveerd; een extra rol geeft een geactiveerd account een melding (E02) en een open uitnodiging geen tweede mail (D2) |
| 5 | ✓ Seizoen 2027-2028 voorbereid in 5 minuten (S10), met een deel van de spelers in teams; na stap 6 geactiveerd (S09): 2026-2027 is alleen-lezen en de geplande mails zijn verstuurd |
| 6 | ✓ Overzicht, Analyse en logboek nagelopen en goedgekeurd |

Gevonden en opgelost tijdens de test (pull requests 43–71): CORS voor wijzigen en verwijderen, menu's in tabellen, standaardwaarden bij een nieuwe KNVB-regel, uitlijning van uitzonderingen, beheersessie verloopt na 30 minuten (A3), e-mailadres van een niet-geactiveerde clubbeheerder wijzigen (B13), melding clubkleuren, Mijn profiel in de clubkleuren, profielfoto van het eigen account en bijsnijden bij staf en spelers, foto uploaden bij staf, dubbele focusrand bij keuzelijsten, rechten van de nachtelijke taak, wachtscherm staf licht in plaats van donker (S33), voorlopige cijfers en uitleg bij kolomkoppen in Analyse (S28), vertrekkers tijdens het vorige seizoen in Doorstroom (S28), een eigen categorie meteen in een lichting (S26).

Aandachtspunt voor de pilot: de wizard Nieuw seizoen vraagt veel keuzes op een moment dat een club ze vaak nog niet weet; zie [overdracht](../overdracht.md).

## Open punten

| # | Punt | Epic | Wie |
| --- | --- | --- | --- |
| 1 | ✓ Uitrol inrichten (state-bucket, API-sleutels, GitHub-omgevingen, `UITROL_AAN`); zie [stappenplan](../uitrol.md), deel A | E11 | Martijn |
| 2 | ◐ Mailpakket en DNS: klaar voor test (SPF, DKIM en DMARC op pass); `SMTP_URL` voor productie en de verzendlimiet van mijn.host nog open | E11 | Martijn |
| 3 | → Teksten van gebruiksvoorwaarden, clubovereenkomst, privacyverklaring en verwerkersovereenkomst: [concepten](../juridisch/README.md) klaar. Invullen, juridische toets en plaatsen in de app: verschoven naar [fase 2](fase-2.md) (besluit J8) | E01 | Martijn, jurist |
| 4 | ✓ Aparte databasegebruiker voor de API en migraties in de uitrolworkflow | E11 | bouw |
| 5 | ✓ Profielfoto van het eigen account (API en S21; bij S02 via Mijn profiel) | E01, E11 | bouw |
| 6 | ✓ Clublogo inline in e-mails (B6e) | E11 | bouw |
| 7 | ✓ OpenAPI-schema's voor de inlogroutes | E11 | bouw |
| 8 | ✓ Bestanden zonder verwijzing opruimen in de bucket | E11 | bouw |
| 9 | ✓ Bereik van de technisch coördinator als lichting in de context (S05, bovenbalk) | E01 | bouw |
| 10 | → Externe beveiligingstest van het inlogdeel (T2, A8j): buiten scope, op zijn vroegst na fase 4 (besluit van 22 december 2026) | E11 | – |
| 11 | ✓ Prestatie-eisen gemeten (S06, S14, S22, S10) en gehaald, zie [prestatiemetingen](prestatiemetingen.md); de tijd voor een nieuw seizoen bij de pilottest is niet doorgegeven | E02, E06, E08, E04 | bouw |
| 12 | ✓ Acceptatietest Gate 1: door Martijn met De Waterkant en door een testgebruiker met v.v. Lindewaard ([draaiboek](../pilot/README.md)). Geen punten die nu opgelost moeten worden | alle | Martijn met een testgebruiker |
| 13 | ✓ Uitrol afmaken voor test: container, eigen domeinen met Edge Services, eerste platformbeheerder, rookproef; productie volgt in [stappenplan](../uitrol.md), deel D | E11 | bouw |
| 14 | ✓ [Verschillen](../juridisch/verschillen.md) V3, V4, V5 en V11 tussen de juridische teksten en de applicatie. De andere veertien vallen niet meer onder fase 1 (besluit J7) en staan in [fase 2](fase-2.md) | E08, E11 | bouw |
