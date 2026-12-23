# E03 Club

Hoofdmenu 07 Club met zes tabbladen. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.3 (S07, S30, S31, S08, S26, S27). Gebouwd in stap 3 (API) en stap 5 deel 2.

Gemeenschappelijk: code `apps/web/src/beheer/club/`, API `apps/api/src/api/club/`; tests `apps/api/src/api/club.test.ts`, `apps/api/src/api/bestanden.test.ts`, `apps/web/src/beheer/deel2.test.ts`, `apps/web/src/componenten/club.test.ts`, `packages/shared/src/kleur.test.ts`, `packages/shared/src/categorie.test.ts`.

Voor alle tabbladen geldt:
- ✓ De technisch coördinator ziet alleen Spelvormen en Lichtingen, zonder te wijzigen.
- ✓ Opslaan is pas actief na een wijziging; weggaan met onopgeslagen wijzigingen geeft een waarschuwing, ook bij wisselen van tabblad.

## US-03.01 Clubgegevens (S07)

Als clubbeheerder wil ik de basisgegevens van de club bijhouden en zien wie de club beheert.

- Ontwerp: `club/Club-Gegevens.jpg` · adres `/beheer/club/gegevens` · code `Gegevens.tsx`
- Status: ◐

Acceptatiecriteria
- ✓ Naam, korte naam, plaats en KNVB-relatiecode; een bestaande naam geeft een melding bij het veld.
- ✓ Blok Clubbeheerders met "Clubbeheerder toevoegen" (S20 met de clubrol gekozen); tip bij één clubbeheerder.
- ✓ Blok Versie alleen-lezen.
- ✓ Wijzigingen staan in het logboek; een nieuwe naam staat direct in de beheerband.
- ◐ Korte naam is niet verplicht (het ontwerp toont een sterretje, API en datamodel niet).

## US-03.02 Huisstijl (S30)

Als clubbeheerder wil ik logo en clubkleuren instellen, zodat beheermodule en e-mails in de stijl van de club verschijnen.

- Ontwerp: `club/Club-Huisstijl-Waterkant.jpg` · adres `/beheer/club/huisstijl` · code `Huisstijl.tsx`, `apps/api/src/opslag/`
- Status: ✓

Acceptatiecriteria
- ✓ Logo uploaden (PNG, JPG of SVG, max. 2 MB), vierkant bijsnijden, voorbeeld licht en donker, verwijderen.
- ✓ Drie kleuren met hex-invoer en contrastlabel; hint "Lijkt op de kleur voor meldingen".
- ✓ Live voorbeeld; Standaardkleuren herstellen.
- ✓ Na opslaan direct zichtbaar voor alle gebruikers van de club; de tekstkleur kiest het systeem.
- ✓ Valt terug op het standaardpalet als de versie geen eigen kleuren heeft.

## US-03.03 Instellingen (S31)

Als clubbeheerder wil ik clubbrede regels instellen voor privacy, toegang en de coach-app.

- Ontwerp: `club/Club-Instellingen.jpg`, `Club-Instellingen-Bevestigen.jpg` · adres `/beheer/club/instellingen` · code `Instellingen.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Bewaartermijn (1, 2 of 3 seizoenen), profielfoto's van spelers, tweestapsverificatie verplicht voor alle staf, evaluaties zichtbaar voor (werkt vanaf fase 2).
- ✓ Bevestiging met de gevolgen bij termijn verkorten, foto's uitzetten en tweestap verplicht maken.
- ✓ Elke wijziging staat in het logboek met oude en nieuwe waarde.

## US-03.04 Accommodaties en velden (S08)

Als clubbeheerder wil ik accommodaties en velden vastleggen, zodat teams op het juiste (deel)veld trainen en de bezetting zichtbaar is.

- Ontwerp: `club/Club-Accommodaties.jpg`, `Club-Accommodaties-Leeg.jpg`, `Club-Bezetting.jpg`, `Club-Bezetting-Portret.jpg` · adres `/beheer/club/accommodaties` · code `Accommodaties.tsx`, `plattegrond.ts`
- Status: ✓

Acceptatiecriteria
- ✓ Plattegrond met velden in verhouding, ondergrond, verlichting, opdeling en eigen achtergrond.
- ✓ Plattegrond bewerken: slepen en een kwartslag draaien, met vinger en muis.
- ✓ Veld toevoegen en bewerken in een paneel; accommodatie toevoegen, wijzigen en archiveren.
- ✓ Bezetting per week per (deel)veld uit de vaste trainingen; overlap oranje; een blok opent het team.
- ✓ Een veld of opdeling met vaste trainingen is niet te verwijderen; de melding noemt de teams.
- ✓ Velden zijn kiesbaar in de vaste trainingen (S12) en conflicten zijn daar dezelfde.

## US-03.05 Spelvormen (S26)

Als clubbeheerder wil ik per categorie vastleggen hoe teams spelen, zodat een nieuw team automatisch goed wordt ingesteld.

- Ontwerp: `club/Club-Spelvormen.jpg`, `Club-Spelvormen-Bewerken.jpg` · adres `/beheer/club/spelvormen` · code `Spelvormen.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Tabel per categorie met label KNVB-standaard of Aangepast en het aantal actieve teams.
- ✓ Regel bewerken met de vraag "Ook toepassen op de bestaande teams?"; teams met Afwijkend worden nooit aangepast.
- ✓ Herstellen naar de KNVB-standaard per regel of voor alles.
- ✓ Banner bij een nieuwe KNVB-standaard met vergelijking en overnemen; clubwaarden worden nooit automatisch overschreven.
- ✓ Veteranencategorieën toevoegen, hernoemen en archiveren.
- ✓ Wijzigingen raken nooit afgesloten seizoenen; een nieuw team krijgt de waarden uit deze tabel.
- ✓ Een nieuwe eigen categorie komt meteen in de gekozen lichtingen; de lijst toont de lichting of "In geen lichting".

## US-03.06 Lichtingen (S27)

Als clubbeheerder wil ik groepen van categorieën vastleggen, zodat technisch coördinatoren een eigen bereik krijgen.

- Ontwerp: `club/Club-Lichtingen.jpg`, `Club-Lichtingen-Bewerken.jpg`, `Club-Lichtingen-Leeg.jpg` · adres `/beheer/club/lichtingen` · code `Lichtingen.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Lijst met categorieën, teams, spelers en gekoppelde technisch coördinatoren.
- ✓ Toevoegen en bewerken met een raster van categorieën; archiveren; "Standaardindeling gebruiken".
- ✓ Een nieuwe club heeft de drie standaardlichtingen met de melding om ze aan te passen.
- ✓ Een wijziging geldt direct voor alle technisch coördinatoren met die lichting.
- ✓ Archiveren kan niet zolang een technisch coördinator geen ander bereik heeft.
