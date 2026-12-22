# Backlog en overdrachtsspecificatie fase 1

Fase 1 (back-end en beheermodule) is gebouwd. Deze backlog beschrijft wat er is opgeleverd, als epics en user stories met acceptatiecriteria, en per story waar het staat: ontwerp, adres in de app, code en tests. Er zijn drie doelen:

1. **Overdracht** aan een ander team of een nieuwe sessie: per scherm de eis, wat er is gebouwd en waar.
2. **Acceptatietest** met de pilotclub: de criteria zijn een afvinklijst voor Gate 1.
3. **Restpunten**: wat nog openstaat staat onderaan in één lijst.

Besluit (20 december 2026): de backlog dekt fase 1, als overdracht en als markdown in de repo. Een backlog voor fase 2 en 3 (coach-app) volgt zodra daarvoor schermontwerpen zijn. Zie `docs/requirements/08-beheermodule.md`, Besluiten.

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
| ⏱ | Prestatie-eis die nog niet is gemeten |

✓ betekent: gebouwd, met de API-tests (tegen PostgreSQL 16) en de unit-tests groen, en per deel beoordeeld aan de hand van schermafdrukken tegen de echte API (besluit V2). Een end-to-end-test van de schermen bestaat niet; de acceptatietest met de pilotclub bevestigt het.

## Epics

| Epic | Onderwerp | Schermen | Stories | Stand |
| --- | --- | --- | --- | --- |
| [E01](E01-toegang-en-account.md) | Toegang en account | S01–S05, S21, S33–S35 | 9 | ◐ 1 open (voorwaarden) |
| [E02](E02-overzicht.md) | Overzicht | S06 | 1 | ✓ (prestatie niet gemeten) |
| [E03](E03-club.md) | Club | S07, S30, S31, S08, S26, S27 | 6 | ✓ |
| [E04](E04-seizoenen.md) | Seizoenen | S09, S10 | 2 | ✓ |
| [E05](E05-teams.md) | Teams | S11, S12, S25, S13 | 4 | ✓ |
| [E06](E06-spelers.md) | Spelers | S14, S15, S16, S24, S17 | 5 | ✓ (prestatie niet gemeten) |
| [E07](E07-staf.md) | Staf | S18, S19, S20, S29 | 4 | ✓ |
| [E08](E08-privacy-en-logboek.md) | Privacy en logboek | S22, S23, S32 | 3 | ✓ (prestatie niet gemeten) |
| [E09](E09-analyse.md) | Analyse | S28 | 1 | ✓ fase 1; tabbladen van fase 2 open |
| [E10](E10-platformbeheer.md) | Platformbeheer | P01, P02, P03 | 3 | ✓ |
| [E11](E11-back-end-en-techniek.md) | Back-end, e-mails en techniek | API-01–08, E01–E05 | 8 | ◐ test draait; productie en beveiligingstest open |

Afwijkingen (◐) zijn kleine verschillen met het ontwerp of de specificatie, meestal omdat de API een gegeven niet levert. Ze zijn bij de bouw gemeld en vastgelegd; geen ervan blokkeert de pilot.

## Definition of Done fase 1

Uit `02-fase-1-back-end-en-beheer.md`, hoofdstuk 9, met de stand op 22 december 2026.

| Punt | Stand |
| --- | --- |
| Alle 38 schermen ontworpen in de states uit 2.4 en goedgekeurd | ✓ ontworpen in claude.ai; goedgekeurd per deel via de pull requests |
| Alle schermen gebouwd, op tablet (landschap en portret) en computer | ✓ stap 5, deel 1–9 |
| Alle API-resources gebouwd, gedocumenteerd en getest | ✓ gebouwd en getest; OpenAPI inclusief de inlogroutes |
| Rechtenmatrix per rol automatisch getest op de API | ✓ rechtentests per onderdeel |
| De vier kernflows end-to-end getest met de voorbeeldclub | ○ alleen per scherm en per API-onderdeel getest; zie de acceptatietest hieronder |
| Import van 500 spelers foutloos uit CSV en Excel | ✓ 500 spelers uit CSV in de test; Excel apart getest |
| Verwerkersovereenkomst en privacyverklaring beschikbaar | ◐ concepten in [docs/juridisch](../juridisch/README.md); juridische toets en plaatsing in de app nog te doen |
| De Waterkant zelfstandig ingericht door een testgebruiker (Gate 1) | ◐ bezig op test: stap 1 tot en met 3 van de acceptatietest klaar, 4 bezig |

## Acceptatietest voor Gate 1

Voorstel voor de test met een testgebruiker in de rol van clubbeheerder, op de testomgeving:

1. Platformbeheer: KNVB-standaard 2026-2027 publiceren (P03) en De Waterkant aanmaken (P02).
2. Flow 6.1 Een club starten: activeren (S02, S04), Club inrichten (S07, S30, S31, S08, S26, S27).
3. Flow 6.3 Spelers importeren: 320 spelers uit een bestand (S17), teams maken (S13) en indelen (S25).
4. Flow 6.2 Staf uitnodigen: 45 stafleden via S20 en S29; een uitnodiging activeren als staflid.
5. Flow 6.4 Nieuw seizoen voorbereiden: S10 doorlopen en activeren (S09).
6. Controleren met Overzicht (S06), Analyse (S28) en het logboek (S22); de criteria in E01–E10 afvinken.

Daarbij de vier prestatie-eisen (⏱) meten met 1.000 spelers en 2 jaar logboek.

**Stand op 22 december 2026** (testomgeving, door Martijn als clubbeheerder):

| Stap | Stand |
| --- | --- |
| 1 | ✓ KNVB-standaard 2026-2027 gepubliceerd; De Waterkant aangemaakt |
| 2 | ✓ Geactiveerd met tweestapsverificatie; welkomstchecklist afgerond |
| 3 | ✓ Spelers geïmporteerd uit `docs/testdata/spelers-de-waterkant-320.csv`, teams gemaakt en een aantal spelers zonder team ingedeeld (S25) |
| 4 | ◐ Eén coach uitgenodigd en geactiveerd; de overige staf nog te doen |
| 5 | ○ Als laatste doen: na activeren is 2026-2027 afgesloten en alleen-lezen |
| 6 | ○ |

Gevonden en opgelost tijdens de test (pull requests 43–57): CORS voor wijzigen en verwijderen, menu's in tabellen, standaardwaarden bij een nieuwe KNVB-regel, uitlijning van uitzonderingen, beheersessie verloopt na 30 minuten (A3), e-mailadres van een niet-geactiveerde clubbeheerder wijzigen (B13), melding clubkleuren, Mijn profiel in de clubkleuren, profielfoto van het eigen account en bijsnijden bij staf en spelers, foto uploaden bij staf, dubbele focusrand bij keuzelijsten, rechten van de nachtelijke taak.

## Open punten

| # | Punt | Epic | Wie |
| --- | --- | --- | --- |
| 1 | ✓ Uitrol inrichten (state-bucket, API-sleutels, GitHub-omgevingen, `UITROL_AAN`); zie [stappenplan](../uitrol.md), deel A | E11 | Martijn |
| 2 | ◐ Mailpakket en DNS: klaar voor test (SPF, DKIM en DMARC op pass); `SMTP_URL` voor productie en de verzendlimiet van mijn.host nog open | E11 | Martijn |
| 3 | ◐ Teksten van gebruiksvoorwaarden, clubovereenkomst, privacyverklaring en verwerkersovereenkomst: [concepten](../juridisch/README.md) klaar; invulplekken en [juridische toets](../juridisch/vragen-jurist.md) nog open, daarna plaatsen in de app | E01 | Martijn, jurist |
| 4 | ✓ Aparte databasegebruiker voor de API en migraties in de uitrolworkflow | E11 | bouw |
| 5 | ✓ Profielfoto van het eigen account (API en S21; bij S02 via Mijn profiel) | E01, E11 | bouw |
| 6 | ✓ Clublogo inline in e-mails (B6e) | E11 | bouw |
| 7 | ✓ OpenAPI-schema's voor de inlogroutes | E11 | bouw |
| 8 | ✓ Bestanden zonder verwijzing opruimen in de bucket | E11 | bouw |
| 9 | ✓ Bereik van de technisch coördinator als lichting in de context (S05, bovenbalk) | E01 | bouw |
| 10 | Beveiligingstest van het inlogdeel (T2, A8j) | E11 | extern, vóór de pilot |
| 11 | Prestatie-eisen meten (S06, S14, S22, S10) | E02, E06, E08, E04 | bouw, op de testomgeving |
| 12 | ◐ Acceptatietest Gate 1 met De Waterkant: bezig, zie de stand hierboven | alle | Martijn met een testgebruiker |
| 13 | ✓ Uitrol afmaken voor test: container, eigen domeinen met Edge Services, eerste platformbeheerder, rookproef; productie volgt in [stappenplan](../uitrol.md), deel D | E11 | bouw |
| 14 | ◐ [Verschillen](../juridisch/verschillen.md) tussen de juridische teksten en de applicatie, groep A: V3, V4, V5 en V11 opgelost; V1, V2, V6, V8, V9, V13, V14 en V18 nog open. Vóór er echte gegevens van een club in staan | E01, E06, E08, E10, E11 | bouw; V18 Martijn |
| 15 | Verschillen groep B (V7, V10, V12, V15–V17) | E01, E07, E08, E10, E11 | bouw, deels na advies van de jurist |
