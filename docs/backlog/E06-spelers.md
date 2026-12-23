# E06 Spelers

Spelers vinden, toevoegen, bijhouden en importeren. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.5 (S14, S15, S16, S24, S17) en flow 6.3. Gebouwd in stap 3 (API) en stap 5 deel 5.

Gemeenschappelijk: code `apps/web/src/beheer/spelers/`, API `apps/api/src/api/club/` en `apps/api/src/import/`; tests `apps/api/src/api/spelers.test.ts`, `apps/api/src/api/importen.test.ts`, `apps/web/src/beheer/deel5.test.ts`, `packages/shared/src/importregels.test.ts`.

## US-06.01 Spelersoverzicht (S14)

Als clubbeheerder of technisch coördinator wil ik spelers vinden, beoordelen en in één keer bewerken.

- Ontwerp: `s14/Spelers-Lijst.jpg`, `Spelers-Leeg.jpg`, `Spelers-GeenResultaten.jpg`, `Spelers-Vertrokken.jpg`
- Adres: `/beheer/spelers`, `…/zonder-team`, `…/vertrokken` · code `Spelers.tsx`, `acties.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Tabbladen Alle spelers, Zonder team, Vertrokken en Importeren met tellers.
- ✓ Zoeken op naam of KNVB-relatienummer vanaf 2 tekens; filters met "Wis filters"; sorteren op elke kolom.
- ✓ Extra kolommen KNVB-relatienummer en rugnummer.
- ✓ Actiebalk bij een selectie: Aan team koppelen, Beschikbaarheid, Exporteren (CSV), Op vertrokken zetten (alleen clubbeheerder).
- ✓ Landschap: detail naast de lijst; portret: volledig scherm.
- ✓ Signalen in de rij; lege staat en "Geen spelers gevonden".
- ✓ Aantallen kloppen met Overzicht.
- ✓ Zoeken en filteren binnen 300 ms bij 1.000 spelers: zoeken is [gemeten](prestatiemetingen.md), hoogstens 62 ms en op een trage tablet 231 ms (lijst filtert in de browser).

## US-06.02 Spelerdetail (S15)

Als clubbeheerder of technisch coördinator wil ik alle gegevens van één speler op één plek.

- Ontwerp: `s14/Spelers-Detail.jpg`, `Spelers-Detail-Waterkant.jpg`, `Spelers-Detail-Portret.jpg`, `Spelers-Beschikbaarheid.jpg`, `Spelers-Volwassen.jpg`
- Adres: `/beheer/spelers/:id` · code `Speler.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Kop met beschikbaarheid; blokken Teams, Kenmerken, Contactpersonen of Noodcontacten, Toestemmingen en Historie.
- ✓ Beschikbaarheid met periode en zonder toelichting; daarna automatisch weer beschikbaar.
- ✓ Naar ander team; Op vertrokken zetten met de bewaartermijn; terugzetten zolang niet geanonimiseerd.
- ✓ Gegevens exporteren start een privacyverzoek (S23).
- ✓ Vertrokken en geanonimiseerd als eigen toestand.
- ✓ De technisch coördinator ziet geen historie en kan niet op vertrokken zetten.
- ✓ Het openen van het detail staat in het logboek (één regel per persoon per speler per uur, B4).

## US-06.03 Speler toevoegen of bewerken (S16)

Als clubbeheerder of technisch coördinator wil ik een speler aanmaken of gegevens wijzigen.

- Ontwerp: `s16/Speler-Toevoegen.jpg`, `Speler-Toevoegen-Team.jpg`, `Speler-Toevoegen-Waterkant.jpg`, `Speler-Bewerken-Portret.jpg`
- Adres: `/beheer/spelers/nieuw`, `/beheer/spelers/:id/bewerken` · code `SpelerFormulier.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Vijf tabbladen; opslaan zodra Basis compleet is; vinkje of rode teller per tabblad.
- ✓ Controles bij het veld; mogelijke dubbele speler met "Toch toevoegen".
- ✓ Contactpersonen onder 18, Noodcontacten vanaf 18, maximaal 2.
- ✓ Toestemming alleen als de club profielfoto's toestaat.
- ✓ Opslaan en nog een (houdt het team vast); na opslaan is de speler geselecteerd in de lijst.

## US-06.04 Meerdere spelers toevoegen (S24)

Als clubbeheerder of technisch coördinator wil ik snel een reeks spelers invoeren.

- Ontwerp: `s24s17/Spelers-Meerdere.jpg`, `Spelers-Meerdere-Opgeslagen.jpg`
- Adres: `/beheer/spelers/meerdere` · code `Meerdere.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Invoertabel met optioneel één team voor alle rijen; maximaal 50 rijen.
- ✓ Enter naar het volgende veld; vanzelf een nieuwe rij; plakken uit een spreadsheet vult rijen en kolommen.
- ✓ Controles per rij met mogelijke dubbele speler; opgeslagen rijen verdwijnen, foutrijen blijven.

## US-06.05 Spelers importeren (S17)

Als clubbeheerder wil ik veel spelers in één keer toevoegen of bijwerken.

- Ontwerp: `s24s17/Import-01-Bestand.jpg` t/m `Import-04-Teams.jpg`, `Import-Bezig.jpg`, `Import-Klaar.jpg`, `Import-OngedaanGemaakt.jpg`, `Import-Fout-*.jpg`, `Import-03-AllesFout.jpg`
- Adres: `/beheer/spelers/importeren` · code `Import.tsx`, `apps/api/src/import/`
- Status: ✓

Acceptatiecriteria
- ✓ CSV of Excel tot 2.000 regels; scheidingsteken en tekenset herkend.
- ✓ Kolommen ruim herkend en zelf te koppelen; alleen het geboortejaar wordt bewaard; onbekende kolommen nooit ingelezen.
- ✓ Controle met nieuw, bijgewerkt en fout; teams koppelen of overslaan.
- ✓ Niets opgeslagen vóór de laatste knop; een herhaalde import maakt geen dubbele spelers.
- ✓ Eén import tegelijk per club; het scherm mag dicht.
- ✓ Ongedaan maken binnen 24 uur, met handmatig gewijzigde velden ongemoeid.
- ✓ 500 spelers in minder dan 30 seconden (test in `importen.test.ts`).
