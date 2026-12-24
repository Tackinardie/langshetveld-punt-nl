# Fase 2, spoor A: coach-app op tablet

Zeven epics, één per bouwstap uit de [roadmap](../roadmap.html), in bouwvolgorde. Specificatie, ontwerpkeuzes en ontbrekende API-onderdelen: [11-coach-app.md](../requirements/11-coach-app.md). Ontwerpen: [overzicht C01–C16](../ontwerp/README.md). Alleen de Must-eisen; Should en Could volgen op basis van de pilot. Spoor B (privacy, juridisch, productie) staat in [fase-2.md](fase-2.md).

Alle epics E12 tot en met E18 zijn gebouwd (✓, 24 december 2026). Volgende: de proef met drie coaches voor [Gate 2](../pilot/gate-2.md). De tekens zijn die van de [backlog van fase 1](README.md).

| Epic | Bouwstap | Schermen | Stories | Hangt af van |
| --- | --- | --- | --- | --- |
| E12 Fundament | A2 | C01–C03 | 4 | – (CA2: één app) |
| E13 Programma en selectie | A3 | C04–C06 | 3 | E12 |
| E14 Opstelling | A4 | C07 | 2 | E13 |
| E15 Trainingen en aanwezigheid | A5 | C08–C10 | 3 | E12 |
| E16 Wedstrijd achteraf | A6 | C11, C12 | 2 | E14 |
| E17 Speeltijd en spelers | A7 | C13–C15 | 3 | E15, E16 |
| E18 Teamdashboard | A8 | C16 | 1 | E15, E16 |

## Klaar als (voor elke story)

- Het scherm volgt het ontwerp in landschap (1180 × 820) en portret (820 × 1180), in de clubkleuren, met de toestanden leeg, laden en fout.
- Rechten volgen `TEAMRECHTEN` (W2): wie niet mag wijzigen, ziet hetzelfde scherm zonder knoppen om te wijzigen. De API controleert altijd zelf.
- Alles is te bedienen met aanraken en met het toetsenbord; aanraakdoelen zijn minstens 48 px; "beperk beweging" wordt gevolgd.
- Validatie en rekenregels komen uit `packages/shared`.
- `pnpm typecheck && pnpm test && pnpm build` slagen; nieuwe API-routes hebben tests tegen PostgreSQL, ook voor de scheiding tussen clubs en teams.
- Beoordeeld met schermafdrukken tegen de echte API en de voorbeelddata van De Waterkant.

## E12 Fundament van de app

Code `apps/web/src/coach/` en `apps/web/src/sessie/`, API `apps/api/src/api/club/teamspelers.ts`; tests `apps/web/src/coach/coach.test.ts` en `apps/api/src/api/wedstrijden.test.ts`. De knoppen op het startscherm wijzen naar schermen uit E13–E18; alle onderdelen zijn inmiddels gebouwd. Nog te doen: installeren proberen op een echte iPad en Android-tablet, in de proef voor Gate 2.

### US-12.01 Werken in de coach-app ✓
Als coach wil ik na het inloggen direct in de coach-app van mijn team komen.
- Coach, trainer, assistent en teammanager starten in de coach-app in plaats van op het wachtscherm S33 (BEH-ID-08).
- Donker thema, bovenbalk en tabbalk met vijf onderdelen; geen beheerband en geen verticale menubalk.
- Browsertitel "[teamnaam] · langshetveld.nl"; adres zonder `/beheer/` (BEH-ID-07).
- Op een telefoon staat een nette melding dat de coach-app voor telefoon volgt (fase 3).

### US-12.02 Startscherm (C01) ✓
Als coach wil ik zien wat ik als eerste moet doen.
- De grootste tegel toont de eerstvolgende wedstrijd en de volgende stap: selectie, opstelling of, na afloop, het verloop invullen.
- Tegels voor trainingen, team, statistieken en de laatste uitslag; een training zonder aanwezigheid valt op.
- Zonder wedstrijden nodigt de tegel uit om er een toe te voegen, als dat mag.

### US-12.03 Wisselen van team, club en werkplek (C02) ✓
Als staflid met meer rollen wil ik snel wisselen.
- De teamkeuze toont alleen teams met een lopende rol, met die rol erbij; de keuze blijft per tabblad bewaard.
- "Naar beheer" staat er alleen met een beheerrol, met een overgang van hoogstens 400 ms (BEH-ID-05, 06).
- Niet-opgeslagen wijzigingen geven eerst een vraag.

### US-12.04 Op het beginscherm zetten (C03) ✓
Als coach wil ik de app als icoon op mijn tablet.
- Manifest, iconen en uitleg voor iPadOS; op Android de installatievraag van de browser zelf.
- Geïnstalleerd opent de app zonder adresbalk, op de werkplek van de gebruiker.
- Een nieuwe versie wordt vanzelf opgehaald, nooit midden in een niet-opgeslagen wijziging.

## E13 Programma en selectie

Gebouwd in stap A3. Code `apps/web/src/coach/wedstrijden/`, API `apps/api/src/api/club/wedstrijden.ts` en `apps/api/src/api/spelerskaart.ts`; tests `apps/web/src/coach/wedstrijden/regels.test.ts` en `apps/api/src/api/wedstrijden.test.ts`. Het tabblad Opstelling volgt met E14, het verloop met E15.

### US-13.01 Programma (C04) ✓
Als coach wil ik alle wedstrijden van mijn team zien.
- Komend en gespeeld, met per wedstrijd de volgende stap of de uitslag met gewonnen, gelijk of verloren.
- Afgelaste wedstrijden staan doorgestreept.
- API: per wedstrijd of selectie en opstelling klaar zijn.

### US-13.02 Wedstrijd toevoegen, wijzigen, afgelasten (C05) ✓
Als coach of teammanager wil ik het programma bijhouden.
- Wedstrijdduur en spelvorm komen van het team en zijn per wedstrijd aan te passen.
- Thuis kies je een veld, uit vul je een locatie in.
- Afgelasten vraagt bevestiging en is terug te draaien; verwijderen kan alleen zolang er niets is geregistreerd.

### US-13.03 Selectie kiezen (C06) ✓
Als coach wil ik spelers kiezen op basis van wie er kan.
- Spelerskaarten met rugnummer, positie en kerncijfers, op volgorde van rugnummer (LF-10).
- Niet-beschikbare spelers staan apart met de reden (geblesseerd, geschorst of afwezig) en zijn toch te kiezen.
- Selectie en opstelling worden samen opgeslagen; heeft een ander intussen gewijzigd, dan volgt de melding.
- API: voorkeurspositie en profielfoto; een foto alleen als de club die toestaat.

## E14 Opstelling op het veld

Gebouwd in stap A4. Code `apps/web/src/coach/wedstrijden/Opstelling.tsx` en `plaatsen.ts`, formaties `packages/shared/src/formaties.ts`; tests ernaast en in `apps/api/src/api/wedstrijden.test.ts`.

### US-14.01 Opstelling maken (C07) ✓
Als coach wil ik spelers naar hun plek slepen.
- Slepen én tikken (speler, dan plek); wisselen met een bezette plek ruilt beide spelers.
- Speeltijd en basisplaatsen van het seizoen staan ernaast in landschap; in portret staat de speeltijd bij de wissels.
- Wie uit de selectie gaat, verdwijnt ook uit de opstelling.
- Een onvolledige opstelling is op te slaan en als onvolledig te herkennen.

### US-14.02 Formaties ✓
Als coach wil ik een formatie die past bij de spelvorm.
- Formaties voor 4-, 6-, 8-, 9- en 11-tegen-… in `packages/shared`; een test bewaakt dat het aantal spelers klopt.
- Bij een andere formatie blijven spelers staan, met zo min mogelijk verschuivingen.

## E15 Trainingen en aanwezigheid

Gebouwd in stap A5. Code `apps/web/src/coach/trainingen/`, API `apps/api/src/api/club/trainingen.ts` en `trainingreeks.ts`, gedeeld `packages/shared/src/training.ts`; tests ernaast en in `apps/api/src/api/trainingen.test.ts`.

### US-15.01 Trainingskalender (C08) ✓
Als trainer wil ik zien wanneer we trainen.
- Maandkalender met trainingen en wedstrijden; een dag toont de details.
- Afgelasten en terugzetten kan in elke versie; toevoegen en wijzigen vanaf Selectie, anders "Niet in deze versie".

### US-15.02 Training toevoegen of wijzigen (C09) ✓
Als trainer wil ik een extra training plannen.
- Eenmalig, of elke week tot een einddatum binnen het seizoen; dat worden losse trainingen.
- Een wijziging van één training uit de vaste reeks raakt de andere niet (W6).

### US-15.03 Aanwezigheid (C10) ✓
Als trainer wil ik de aanwezigheid binnen een minuut invullen.
- De lijst begint leeg; "Iedereen aanwezig" vult alles in, daarna zet je uitzonderingen.
- Bij afgemeld is een korte reden mogelijk; bij geblesseerd nooit een toelichting (W3).

## E16 Wedstrijd achteraf invullen

Gebouwd in stap A6. Code `apps/web/src/coach/verloop/`, API `apps/api/src/api/club/wedstrijden.ts`, gedeeld `packages/shared/src/wedstrijdregels.ts`; tests ernaast en in `apps/api/src/api/wedstrijden.test.ts`.

### US-16.01 Verloop invullen en corrigeren (C11) ✓
Als coach wil ik na afloop doelpunten, wissels, kaarten en blessures invoeren.
- Elke gebeurtenis wordt direct bewaard; de stand rekent meteen mee.
- Wijzigen en verwijderen gaan via intrekken; het logboek toont correcties na afloop.
- Een wissel kan alleen met wie op dat moment op het veld staat en wie op de bank zit.
- Een doelpunt kan zonder scorer; een blessure heeft geen toelichting (W3).
- Zonder opstelling vraagt de app eerst om de basisspelers.

### US-16.02 Verslag (C12) ✓
Als staflid wil ik de wedstrijd terugzien.
- Uitslag, tijdlijn, opstelling en minuten per speler; de minuten tellen op tot de gespeelde tijd.

## E17 Speeltijd en spelers

Gebouwd in stap A7. Code `apps/web/src/coach/team/` en `apps/web/src/coach/statistieken/`, API `apps/api/src/api/club/spelerseizoen.ts`; tests ernaast en in `apps/api/src/api/wedstrijden.test.ts`.

### US-17.01 Team (C13) ✓
Als coach wil ik mijn spelers als kaarten zien.
- Vaste spelers en invallers op rugnummer, met beschikbaarheid; geen cijfer of ranglijst bij jeugd (LF-10).

### US-17.02 Spelersprofiel (C14) ✓
Als coach wil ik het seizoen van één speler zien.
- Speeltijd, basisplaatsen, doelpunten, assists, kaarten, opkomst en posities, met een regel per wedstrijd.
- Een coach ziet alleen cijfers uit teams waarvoor hij een rol heeft; clubbeheerder en technisch coördinator zien alle teams binnen hun bereik.
- API: nieuwe route per speler per seizoen.

### US-17.03 Speeltijd van het team (C15) ✓
Als coach wil ik zien of de speeltijd eerlijk is verdeeld.
- Minuten, basisplaatsen en opkomst per speler op rugnummer, met het gemiddelde als streep.

## E18 Teamdashboard

Gebouwd in stap A8. Code `apps/web/src/coach/statistieken/`, API `apps/api/src/api/club/teamdashboard.ts`, gedeeld `seizoensresultaat` in `packages/shared/src/wedstrijdregels.ts`; tests ernaast en in `apps/api/src/api/wedstrijden.test.ts`.

### US-18.01 Teamdashboard (C16) ✓
Als coach wil ik zien hoe het seizoen loopt.
- Gewonnen, gelijk, verloren, doelpunten, doelsaldo, doelpunten per periode en opkomst per training.
- Bij te weinig gegevens een uitleg in plaats van lege grafieken.
- API: nieuwe route met resultaten over het seizoen, berekend met de regels uit `packages/shared`.
