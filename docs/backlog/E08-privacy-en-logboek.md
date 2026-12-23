# E08 Privacy en logboek

Verantwoording over gegevens: logboek, AVG-verzoeken en bewaartermijnen. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.7 (S22, S23, S32), API-02 en API-04. Gebouwd in stap 3 (API en nachtelijke taak) en stap 5 deel 7.

Gemeenschappelijk: code `apps/web/src/beheer/privacy/`, API `apps/api/src/api/logboek.ts`, `privacy.ts`, `bewaartermijn.ts`, `gegevensoverzicht.ts`, `apps/api/src/taken/nachtelijk.ts`; tests `apps/api/src/api/privacy.test.ts`, `apps/web/src/beheer/deel7.test.ts`.

## US-08.01 Logboek (S22)

Als clubbeheerder wil ik terugzien wie wat wanneer heeft gewijzigd of ingezien.

- Ontwerp: `privacy/Privacy-Logboek.jpg`, `Privacy-Logboek-Detail.jpg`, `Privacy-Logboek-Leeg.jpg`
- Adres: `/beheer/privacy/logboek` · code `Logboek.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Per dag gegroepeerd met tijd, wie (of Systeem), actie, object en samenvatting.
- ✓ Detail met oude en nieuwe waarden en het kanaal.
- ✓ Filters periode, persoon, soort, actie en kanaal; zoeken op objectnaam.
- ✓ Export als CSV met de actieve filters; import ongedaan maken binnen 24 uur.
- ✓ Na anonimiseren "Geanonimiseerde speler" of "Voormalig staflid" en gewiste persoonsgegevens in de waarden.
- ✓ Bewaren 2 jaar; regels niet te wijzigen of te verwijderen (databaserechten).
- ✓ Elke wijziging staat direct in het logboek (in dezelfde transactie geschreven).
- ✓ Filteren over 2 jaar logboek binnen 2 seconden: [gemeten](prestatiemetingen.md) met 100.000 regels, ongeveer 0,5 seconde.

## US-08.02 Privacyverzoeken (S23)

Als clubbeheerder wil ik AVG-verzoeken aantoonbaar en op tijd afhandelen.

- Ontwerp: `privacy/Privacy-Verzoeken.jpg`, `Privacy-Verzoeken-Leeg.jpg`, `Privacy-Verzoek-Uitvoeren.jpg`
- Adres: `/beheer/privacy/verzoeken`, `…/nieuw`, `…/:id` · code `Verzoeken.tsx`
- Status: ◐

Acceptatiecriteria
- ✓ Lijst met uiterste datum (ontvangst plus één maand) en status, open bovenaan; signaal 7 dagen vooraf.
- ✓ Nieuw verzoek in drie stappen, ook voor vertrokken personen.
- ✓ Inzage als PDF; export als JSON en PDF; correctie via S16 of S19.
- ✓ Anonimiseren en verwijderen met de naam overgetypt.
- ✓ Elk verzoek staat met uitkomst in het logboek; na anonimiseren is de persoon niet meer te vinden.
- ◐ "In plaats daarvan volledig verwijderen" ontbreekt; daarvoor een nieuw verzoek vastleggen.
- ◐ In de lijst staat "speler" of "staflid" zonder team of "vertrokken".

## US-08.03 Bewaartermijnen (S32)

Als clubbeheerder wil ik zien welke vertrokken spelers binnenkort worden geanonimiseerd en dat zo nodig bijsturen.

- Ontwerp: `privacy/Privacy-Bewaartermijnen.jpg`
- Adres: `/beheer/privacy/bewaartermijnen` · code `Bewaartermijnen.tsx`
- Status: ◐

Acceptatiecriteria
- ✓ Ingestelde termijn met link naar S31; blok "Binnen 30 dagen" en alle vertrokken spelers.
- ✓ Datum van anonimiseren = vertrekdatum plus termijn (seizoen = 12 maanden); een nieuwe termijn rekent direct opnieuw.
- ✓ Terugzetten naar actief en Nu anonimiseren met bevestiging.
- ✓ De nachtelijke taak anonimiseert op de datum; signaal 30 dagen vooraf; geen anonimisering zonder 30 dagen in de lijst.
- ✓ Elke anonimisering staat in het logboek.
- ◐ Onder de naam alleen het geboortejaar, zonder laatste team.
