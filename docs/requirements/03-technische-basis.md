# Technische basis

Vastgesteld op 14 december 2026. Het platform draait bij Scaleway, een Europese cloudaanbieder, in de regio Amsterdam (nl-ams); Google Cloud is dezelfde dag als platform vervallen. Verder geldt het domein langshetveld.nl en één GitHub-repo. Deze keuzes gelden voor alle fases; het datamodel en de API-afspraken volgen hierna.

## Besluiten

| Nr | Onderwerp | Besluit | Waarom | Gevolg |
| --- | --- | --- | --- | --- |
| T1 | Platform | API als containers op Scaleway Serverless Containers; PostgreSQL in Scaleway Managed Database; regio Amsterdam (nl-ams) | Het datamodel is sterk relationeel (clubs, seizoenen, teams, rollen per team, logboek, bewaartermijnen); gegevens blijven in Nederland, bij een Europese aanbieder | Vaste databasekosten per omgeving; offline werken in fase 3 lossen we op in de app (lokale opslag en synchronisatie), niet in de database |
| T2 | Inloggen | Eigen authenticatie in de API, met bewezen bibliotheken: argon2id voor wachtwoorden, TOTP voor de tweestapscode | Alle regels uit Fase 1 passen er precies in: uitnodigingslinks, herstelcodes, apparaat 30 dagen onthouden, oplopende wachttijd, overal uitloggen, logboek | Meer bouw- en testwerk; externe beveiligingstest van het inlogdeel buiten scope, op zijn vroegst na fase 4 (besluit van 22 december 2026) |
| T3 | Back-end | TypeScript op Node, met een lichtgewicht framework (Fastify) en een typeveilige databaselaag (Drizzle) | Eén taal voor API, beheermodule en coach-app; gedeelde types en validatie | Analyses in fase 2 ook in TypeScript of SQL |
| T4 | Front-end | React met Vite, als web-app (PWA) | Groot ecosysteem; geschikt voor de beheermodule en voor de offline coach-app | Beheermodule en coach-app in één app met twee werkplekken die apart laden (besluit CA2, 23 december 2026) |
| T5 | Hosting en domein | Front-end als statische bestanden in Scaleway Object Storage, achter Scaleway Edge Services (certificaat en caching). Adressen: www.langshetveld.nl (publieke site), app.langshetveld.nl (beheermodule en later coach-app), api.langshetveld.nl (API) | Alles bij één aanbieder in Amsterdam; statische hosting is goedkoop en snel | DNS-records bij de huidige domeinregistratie; previews van pull requests gaan naar de testomgeving |
| T6 | E-mail | De vijf e-mails gaan via de SMTP van de mailbox op het eigen domein, afzender noreply@langshetveld.nl, met SPF, DKIM en DMARC | Geen extra dienst nodig | Verzendlimieten van het mailpakket gelden; de API verstuurt via een eigen mailmodule, zodat later zonder codewijziging een maildienst (bijv. Scaleway Transactional Email) kan worden ingeschakeld |
| T7 | Omgevingen | Twee Scaleway-projecten: langshetveld-test en langshetveld-prod, elk met een eigen database en eigen opslag | Testgegevens komen nooit bij echte clubs | Kosten voor twee databases; test op de kleinste maat |
| T8 | Repo en uitrol | Eén repo met apps/api, apps/web en packages/shared. GitHub Actions bouwt en test elke pull request; images gaan naar de Scaleway Container Registry. Uitrol met een API-sleutel per omgeving in GitHub Secrets, die alleen rechten heeft op dat project. Merge naar main gaat naar test; een release-tag gaat naar productie | Eenvoudig, veilig en herhaalbaar | Branchbeveiliging op main: alleen via pull request met geslaagde tests; sleutels periodiek vervangen |
| T9 | Clubscheiding | Eén database; club\_id op elke clubtabel; afgedwongen met row-level security in PostgreSQL | Een fout in de code lekt nooit gegevens van een andere club; één migratie voor alle clubs | Elk verzoek zet de club en de gebruiker in de databasesessie; de platformbeheerder gebruikt een aparte rol |
| T10 | Eigenaarschap | Scaleway-organisatie op platformbeheer@langshetveld.nl, met tweestapsverificatie. Andere beheerders krijgen toegang via uitnodiging en rechten per project | Het platform staat los van persoonlijke accounts en is overdraagbaar aan een latere rechtsvorm | Facturen op naam van de organisatie; het beheeraccount is de eigenaar van alles |
| T11 | Koude start van de API | Test houdt `min_scale = 0`: de API-container gaat uit zonder verkeer. Voor productie volgt een apart besluit bij deel D van de uitrol, met als voorstel `min_scale = 1` (besloten 21 december 2026) | Op test is Martijn nu de enige gebruiker; een altijd wakkere container kost ongeveer € 15 tot € 24 per maand | Het eerste bezoek aan test na een stille periode staat ongeveer 30 seconden op "Laden…"; daarna antwoordt de API binnen 0,1 seconde |
| T12 | Tijdslimieten van de API | Elke databasevraag van de API duurt hoogstens 30 seconden, wachten op een slot hoogstens 10 seconden, en een transactie die 5 minuten stilstaat wordt afgebroken; de gebruiker krijgt dan "Dit duurde te lang. Er is niets gewijzigd. Probeer het opnieuw." (21 december 2026) | Eén vastgelopen verzoek mag niet alle volgende blokkeren. (Aanleiding was een melding bij het bewerken van een KNVB-regel op test; de oorzaak bleek later CORS: de API stond vanaf een ander adres alleen GET en POST toe, nu ook PUT, PATCH en DELETE) | Geldt niet voor migraties en de nachtelijke taak |
| T13 | Opslag van de database | Block Storage (`sbs_5k`, 5 GB per omgeving) in plaats van een lokale schijf (Martijn, 24 december 2026) | Alleen dan zijn de dagelijkse back-ups versleuteld (NFR-SEC-02): het worden snapshots van de versleutelde schijf. Logische back-ups, die bij een lokale schijf horen, versleutelt Scaleway niet | Naar schatting hoogstens € 1,50 per maand extra voor test en € 5 voor productie. Terugzetten gaat naar een nieuwe database-instantie; dat hoort in de herstelprocedure (V14). Maak geen logische back-up met de hand van een database met echte gegevens: die is niet versleuteld |

## Standaardonderdelen

Deze volgen uit de besluiten en vragen geen aparte keuze.

- **Bestanden** (clublogo, profielfoto's, importbestanden): een privé bucket in Scaleway Object Storage (Amsterdam), alleen bereikbaar via tijdelijke links van de API.
- **Geheimen** (databasewachtwoord, SMTP-gegevens, sleutels): Scaleway Secret Manager.
- **Geplande taken** (anonimiseren in de nacht, verlopen uitnodigingen, opschonen van sessies): Scaleway Serverless Jobs op een vast schema.
- **Logging en bewaking**: Scaleway Cockpit, met meldingen bij fouten en hoge belasting. Het logboek voor clubs (S22) staat los hiervan in de database.
- **Back-ups**: automatische dagelijkse back-ups van de database, met een bewaartermijn van 7 dagen voor test en 30 dagen voor productie. Het zijn versleutelde snapshots (T13).
- **Versleuteling van opgeslagen gegevens** (NFR-SEC-02, V1): de schijf van de database (`encryption_at_rest`) en elk nieuw bestand in de buckets (SSE-ONE, AES-256). Scaleway beheert de sleutels; eigen sleutels (SSE-KMS, SSE-C) geven meer beheer en het risico dat gegevens bij verlies van de sleutel weg zijn. Bij de database kan versleuteling niet meer uit. Terraform weigert de database of de bucket met bestanden te verwijderen of te vervangen (`prevent_destroy`).
- **Infrastructuur als code**: alle Scaleway-onderdelen in Terraform (met de officiële Scaleway-provider) in dezelfde repo.

## Nog te regelen

- [x] Scaleway-account op platformbeheer@langshetveld.nl aangemaakt (14 december 2026).
- [ ] Tweestapsverificatie aanzetten op het Scaleway-account.
- [ ] Projecten langshetveld-test en langshetveld-prod aangemaakt, met factuurmelding (14 december 2026).
- [ ] Basisopzet in github.com/Tackinardie/langshetveld-punt-nl (pull request 1). Daarna de uitrol inrichten volgens de README: state-bucket, API-sleutels per project, GitHub-omgevingen test en prod, UITROL\_AAN op true.
- [ ] Mailpakket van het domein: SMTP-gegevens en het maximale aantal e-mails per uur en per dag.
- [ ] Toegang tot het DNS van langshetveld.nl, voor de records van de front-end, de API en de e-mail.
- [ ] Google Cloud: aangemaakte projecten en het factuuraccount opheffen, zodat er geen kosten ontstaan.
