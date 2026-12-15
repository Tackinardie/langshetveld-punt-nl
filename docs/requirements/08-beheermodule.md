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
| Adressen | `/inloggen`, `/activeren/…`, `/wachtwoord/…` (toegang), `/beheer/…` (club), `/platform/…` (platformbeheer), `/wachten` (S33) |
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
