# E07 Staf

Staf, rollen en uitnodigingen. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.6 (S18, S19, S20, S29), flow 6.2 en de e-mails E01 en E02 (7.9). Gebouwd in stap 3 (API) en stap 5 deel 6.

Gemeenschappelijk: code `apps/web/src/beheer/staf/`, API `apps/api/src/api/stafleden.ts`, `uitnodigingen.ts`; tests `apps/api/src/api/staf.test.ts`, `apps/web/src/beheer/deel6.test.ts`, `packages/shared/src/rechten.test.ts`.

## US-07.01 Stafoverzicht (S18)

Als clubbeheerder wil ik zien wie welke rol heeft en waar staf ontbreekt of een uitnodiging blijft hangen.

- Ontwerp: `staf/Staf-Lijst.jpg`, `Staf-Lijst-Portret.jpg`, `Staf-Uitnodigingen.jpg`, `Staf-Leeg.jpg`
- Adres: `/beheer/staf`, `/beheer/staf/uitnodigingen` · code `Staf.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Alle staf met rollen, clubrol met bereik, laatst ingelogd en accountstatus.
- ✓ Uitnodigingen met verlopen bovenaan; Opnieuw versturen, Rollen wijzigen, Intrekken.
- ✓ Zoeken en filters, ook "Geen rol in dit seizoen".
- ✓ E-mailadressen kopiëren of exporteren als CSV.
- ✓ Aantallen kloppen met Overzicht; de technisch coördinator ziet alleen staf binnen de eigen lichting(en), alleen lezen.

## US-07.02 Staflid detail (S19)

Als clubbeheerder wil ik rollen en gegevens van één staflid beheren.

- Ontwerp: `staf/Staf-Detail.jpg` · adres `/beheer/staf/:id` · code `Staflid.tsx`, `Bereik.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Rollen per team in dit seizoen, clubrol met bereik en eerdere seizoenen.
- ✓ Kwalificaties; profielfoto wijzigen of verwijderen.
- ✓ Rol toevoegen en intrekken, clubrol wijzigen, uitnodiging opnieuw versturen, toegang tot de club intrekken.
- ✓ De laatste clubbeheerder houdt de clubrol; de eigen clubrol is niet zelf in te trekken.
- ✓ Intrekken werkt direct, ook in lopende sessies; het account blijft bestaan.

## US-07.03 Staf uitnodigen (S20)

Als clubbeheerder wil ik een persoon uitnodigen met precies de juiste rollen.

- Ontwerp: `staf/Staf-Uitnodigen.jpg`, `Staf-Uitnodigen-Bestaand.jpg`; e-mails `mails/Mail-E01-Uitnodiging.jpg`, `Mail-E02-NieuweRol.jpg`
- Adres: `/beheer/staf/uitnodigen` · code `Uitnodigen.tsx`, `apps/api/src/mail/`
- Tests: ook `apps/api/src/mail/sjablonen.test.ts`
- Status: ◐

Acceptatiecriteria
- ✓ Vier onderdelen: persoon, rollen in teams, clubrol met bereik, uitnodigingsmail met voorbeeld en persoonlijke boodschap.
- ✓ Minimaal één rol of clubrol; dezelfde rol bij hetzelfde team één keer.
- ✓ Meldingen bij een bestaand account, een openstaande uitnodiging en een bestaand staflid.
- ✓ Bij een seizoen in voorbereiding gaat de uitnodiging pas weg bij activeren.
- ✓ Versturen en nog iemand; de uitnodiging staat direct in Uitnodigingen; annuleren verstuurt niets.
- ◐ Bij een bestaand account blijven voor- en achternaam zichtbaar, met uitleg.

## US-07.04 Staf voor een team (S29)

Als clubbeheerder wil ik in één keer alle staf van een team regelen.

- Ontwerp: `staf/Staf-Team.jpg` · adres `/beheer/staf/team/:teamId` · code `TeamStaf.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Huidige staf met Intrekken; invoertabel met zoeken, nieuw adres, rol en status per rij.
- ✓ Staf overnemen van vorig seizoen of kopiëren van een ander team.
- ✓ Plakken uit een spreadsheet; controles; hint zonder coach.
- ✓ Samenvatting vóór versturen; niets verstuurd of ingetrokken zonder bevestiging.
- ✓ Een staf van 4 personen in één handeling.
