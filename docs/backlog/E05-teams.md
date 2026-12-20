# E05 Teams

Teams van het gekozen seizoen, het teamdetail en teams toevoegen. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.4 (S11, S12, S25, S13). Gebouwd in stap 3 (API) en stap 5 deel 4.

Gemeenschappelijk: code `apps/web/src/beheer/teams/`, API `apps/api/src/api/club/` en `teamnaam.ts`, `trainingreeks.ts`; tests `apps/api/src/api/teams.test.ts`, `apps/web/src/beheer/deel4.test.ts`, `packages/shared/src/team.test.ts`.

## US-05.01 Teamoverzicht (S11)

Als clubbeheerder of technisch coördinator wil ik alle teams van het seizoen vinden en zien welke niet goed bemand zijn.

- Ontwerp: `teams/Teams-Overzicht.jpg`, `Teams-Overzicht-Portret.jpg`, `Teams-Leeg.jpg`, `Team-Gearchiveerd.jpg`
- Adres: `/beheer/teams`, `/beheer/teams/gearchiveerd` · code `Teams.tsx`
- Status: ◐

Acceptatiecriteria
- ✓ Groepen per categorie, inklapbaar, numeriek gesorteerd (JO8-1 vóór JO10-1).
- ✓ Kolommen spelvorm (met Afwijkend), vast + invallers, coach, staf, trainingen en signalen.
- ✓ Zoeken op teamnaam; filters op categorie en signaal met "Wis filters".
- ✓ Rijmenu Bewerken en Archiveren; tabblad Gearchiveerd.
- ✓ Aantallen kloppen met Overzicht; de technisch coördinator ziet geen Team toevoegen en geen rijmenu.
- ✓ Lege staat met Team toevoegen; afgesloten seizoen alleen-lezen.
- ◐ "Teams overnemen uit vorig seizoen" opent de wizard Nieuw seizoen (S10).

## US-05.02 Teamdetail (S12)

Als clubbeheerder wil ik alles van één team op één plek: spelers, staf en trainingen.

- Ontwerp: `teams/Team-Selectie.jpg`, `Team-Staf-Waterkant.jpg`, `Team-Trainingen.jpg`, `Team-Archiveren.jpg`, `Team-UitTeam.jpg`
- Adres: `/beheer/teams/:id/{selectie|staf|trainingen}` · code `Team.tsx`, `Archiveren.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Kop met spelvorm, speeltijd, veldafmeting, niveau en tellers; signalen als banner met actie.
- ✓ Selectie in Vast en Invallers; rugnummer in de rij wijzigen en uniek binnen het team.
- ✓ Per speler en voor meer spelers: Beschikbaarheid, Vast of invaller, Naar ander team, Uit team halen.
- ✓ Uit team halen verwijdert de speler nooit uit de club.
- ✓ Staf met status; Staf instellen (S29); per rij Rol wijzigen, Rol intrekken en Naar staflid.
- ✓ Maximaal 5 vaste trainingen met veld of deelveld; een conflict is een waarschuwing.
- ✓ Archiveren met de gevolgen; herstellen vanuit Gearchiveerd; gearchiveerd en afgesloten seizoen alleen-lezen.
- ✓ Wijzigingen in de selectie staan direct in Overzicht en Spelers.

## US-05.03 Spelers aan team toevoegen (S25)

Als clubbeheerder of technisch coördinator wil ik bestaande spelers in één keer aan een team koppelen.

- Ontwerp: `teams/Team-SpelersToevoegen.jpg` · code `SpelersKiezen.tsx`
- Status: ◐

Acceptatiecriteria
- ✓ Standaard gefilterd op passend geboortejaar en geslacht; volgorde zonder team, invallers elders, vast elders.
- ✓ Meerdere spelers kiezen met type en rugnummer; teller.
- ✓ Een speler die vast elders speelt, verhuist met bevestiging; nooit twee vaste selecties in één seizoen.
- ✓ 15 spelers toevoegen in één handeling.
- ◐ Het standaardfilter is één chip in plaats van twee.

## US-05.04 Team toevoegen of bewerken (S13)

Als clubbeheerder wil ik een team aanmaken en direct bemensen, of de gegevens van een team wijzigen.

- Ontwerp: `teams/Team-Nieuw-01.jpg` t/m `Team-Nieuw-04.jpg`, `Team-Bewerken.jpg`
- Adres: `/beheer/teams/nieuw`, `/beheer/teams/:id/bewerken` · code `TeamFormulier.tsx`, `formulierregels.ts`
- Status: ✓

Acceptatiecriteria
- ✓ Wizard 01 Team, 02 Staf, 03 Spelers, 04 Controle; stap 02 en 03 over te slaan.
- ✓ Waarden uit Club › Spelvormen, per team aan te passen (Afwijkend, met Terugzetten bij bewerken).
- ✓ Een bezet volgnummer geeft het eerstvolgende vrije nummer.
- ✓ Annuleren maakt niets aan en verstuurt niets; na aanmaken het teamdetail en kloppende aantallen.
- ✓ Nieuwe uitnodigingen in stap 02 gaan direct na het aanmaken via S29 (vastgelegd in `06-api.md`).
