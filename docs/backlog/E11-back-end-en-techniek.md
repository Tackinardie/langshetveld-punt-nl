# E11 Back-end, e-mails en techniek

Eisen zonder eigen scherm: de API, de e-mails, de datalaag voor wedstrijden en trainingen, beveiliging en uitrol. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.9 en 8, `03-technische-basis.md`, `04-datamodel.md`, `05-authenticatie.md`, `06-api.md` en `07-wedstrijden-en-trainingen.md`.

## US-11.01 Rechten, clubscheiding en versie (API-01, API-08)

Als club wil ik dat niemand gegevens ziet of wijzigt waar die persoon geen recht op heeft.

- Code: `packages/shared/src/rechten.ts`, `apps/api/src/api/versie.ts`, row-level security in `apps/api/drizzle/`
- Tests: `apps/api/src/db/clubscheiding.test.ts`, `apps/api/src/auth/rechten.test.ts`, `packages/shared/src/rechten.test.ts` en de rechtentests per onderdeel in `apps/api/src/api/*.test.ts`
- Status: ✓

Acceptatiecriteria
- ✓ Elk verzoek wordt gecontroleerd op club, rol en bereik volgens de rechtenmatrix.
- ✓ Row-level security per club in PostgreSQL (T9), getest tegen PostgreSQL 16.
- ✓ Een functie buiten de versie geeft `functie_niet_in_versie`; de API levert de beschikbare functies per club en gebruiker.

## US-11.02 Logboek en foutstructuur (API-02, API-05)

- Code: `apps/api/src/api/logboek.ts`, `fout.ts` · status ✓

Acceptatiecriteria
- ✓ Elke wijziging van spelergegevens en elke inzage van één speler (detail, één regel per uur; export) staat in het logboek (B4).
- ✓ Fouten met code, Nederlandse melding en veld.

## US-11.03 OpenAPI-specificatie (API-06)

- Adres: `GET /v1/openapi.json`, gemaakt uit de zod-schema's · status ✓

Acceptatiecriteria
- ✓ De specificatie wordt automatisch gemaakt voor de beheerroutes.
- ✓ Ook de inlogroutes (`/v1/auth/…`) staan in de specificatie.

## US-11.04 E-mails E01–E05 (API-03, 7.9)

Als ontvanger wil ik duidelijke e-mails in de stijl van mijn club.

- Ontwerp: `mails/Mail-E01-Uitnodiging.jpg`, `Mail-E01-Donker.jpg`, `Mail-E02-NieuweRol.jpg`, `Mail-E03-Wachtwoord.jpg`, `Mail-E04-Bevestigen.jpg`, `Mail-E05-Beveiliging.jpg`
- Code: `apps/api/src/mail/` · tests `apps/api/src/mail/sjablonen.test.ts`
- Status: ◐

Acceptatiecriteria
- ✓ Vijf sjablonen met platte-tekstversie, link ook als tekst, clubstijl of stijl van langshetveld.nl.
- ✓ Mailwachtrij met verzending vanuit een vast afzenderadres.
- ✓ Het clublogo staat inline in de e-mail (B6e); zonder logo de initialen.
- ✓ Verzenden op test via het mailpakket; SPF, DKIM en DMARC op pass.
- ○ Verzenden in productie: `SMTP_URL` voor productie (actie Martijn, uitrol deel D).

## US-11.05 Bestanden en opslag (API-07)

- Code: `apps/api/src/opslag/` · tests `apps/api/src/opslag/opslag.test.ts`, `apps/api/src/api/bestanden.test.ts` · status ✓

Acceptatiecriteria
- ✓ Logo, profielfoto's van spelers en staf en de achtergrond van de plattegrond uploaden, bijsnijden en verwijderen (S3, lokaal MinIO).
- ✓ Profielfoto van het eigen account (S21); bijsnijden ook bij staf (S19) en spelers (S16).
- ✓ De nachtelijke taak ruimt bestanden zonder verwijzing op, vanaf een dag oud.

## US-11.06 Nachtelijke taak (API-04)

- Code: `apps/api/src/taken/nachtelijk.ts`, Scaleway Serverless Job in `infra/terraform` · status ✓

Acceptatiecriteria
- ✓ Anonimiseert spelers na de bewaartermijn, nooit binnen 30 dagen na vertrek.
- ✓ Ruimt verlopen inloggegevens op (A8h) en logboekregels ouder dan 2 jaar.

## US-11.07 Datalaag wedstrijden en trainingen (stap 4)

Als coach-app (fase 2 en 3) wil ik een complete API voor wedstrijden, trainingen en gebeurtenissen, zodat alleen schermen nodig zijn.

- Specificatie: `07-wedstrijden-en-trainingen.md` (W1–W6)
- Code: `apps/api/src/api/club/`, `idempotentie.ts`, `packages/shared/src/wedstrijdregels.ts`
- Tests: `apps/api/src/api/wedstrijden.test.ts`, `trainingen.test.ts`, `packages/shared/src/wedstrijdregels.test.ts`
- Status: ✓ (zonder schermen, zoals bedoeld)

Acceptatiecriteria
- ✓ Wedstrijden, selectie en opstelling, gebeurtenissen synchroniseren (idempotent via client-ID), verslag en speeltijd.
- ✓ Trainingen uit vaste trainingen en losse trainingen, onderdelen, oefeningenbibliotheek en aanwezigheid.
- ✓ Rechten per teamrol (W2).

## US-11.08 Uitrol en beheer van de omgeving

Als Martijn wil ik dat het platform in Amsterdam draait, met alle infrastructuur als code.

- Code: `infra/terraform`, `.github/workflows` · status ◐ (test draait; productie in uitrol deel D)

Acceptatiecriteria
- ✓ Terraform voor Scaleway nl-ams, met geheimen in Secret Manager; CI controleert code, container en Terraform.
- ✓ Uitrol aan: elke merge op `main` gaat naar test (https://test.langshetveld.nl); productie via een tag `v*`.
- ✓ Aparte databasegebruiker `langshetveld_app` voor API en nachtelijke taak; migraties in de uitrolworkflow met de beheergebruiker.
- ✓ Eigen domeinen met Edge Services en certificaten; `APP_URL` en `SMTP_URL` voor test; DNS voor app, api en e-mail.
- ✓ De KNVB-standaard 2026-2027 gepubliceerd via P03.
- ✓ Beheersessie verloopt na 30 minuten zonder activiteit (A3); tijdslimieten op databaseverzoeken (T12).
- ○ Productieomgeving (uitrol deel D), met besluit over `min_scale` (T11).
- → Externe beveiligingstest van het inlogdeel (T2, A8j): buiten scope, op zijn vroegst na fase 4 (besluit van 22 december 2026).
