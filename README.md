# langshetveld.nl

Platform voor coaches, trainers en clubbeheerders in het amateurvoetbal: teams, spelers, staf, trainingen en wedstrijden registreren en analyseren.

- Stand van zaken en volgende stappen: [docs/overdracht.md](docs/overdracht.md)
- Requirements: [docs/requirements](docs/requirements) (bron: https://claude.ai/artifact/3ho91k5NQNxdHuJ8SZzLJg)
- Schermontwerpen fase 1: [docs/ontwerp](docs/ontwerp) (bron: https://claude.ai/artifact/Njtk7xr8FBPWdDPJoxSBXN)
- Backlog en overdrachtsspecificatie fase 1: [docs/backlog](docs/backlog/README.md)
- Design system: [docs/design-system](docs/design-system)

## Opbouw

| Map | Inhoud |
|---|---|
| `apps/api` | API in TypeScript (Fastify), draait als container op Scaleway Serverless Containers |
| `apps/web` | Beheermodule (en later de coach-app) in React met Vite, als statische site |
| `packages/shared` | Gedeelde types en validatieregels voor API en front-end |
| `infra/terraform` | Alle Scaleway-onderdelen als code (regio Amsterdam, nl-ams) |
| `.github/workflows` | CI op elke pull request en uitrol naar test en productie |
| `docs` | Requirements, schermontwerpen, design system en overdracht |

De keuzes achter deze opbouw staan in het tabblad Technische basis (T1 t/m T10) van het requirementsdocument.

## Lokaal werken

Nodig: Node 22 en pnpm (`corepack enable`).

```bash
pnpm install
pnpm dev:api     # API op http://localhost:8080
pnpm dev:web     # beheermodule op http://localhost:5173 (stuurt /api door naar de API)
pnpm typecheck
pnpm test
pnpm build
```

## Database

PostgreSQL 16 met Drizzle. Het schema staat in `apps/api/src/db/schema`, de migraties in `apps/api/drizzle`. De besluiten achter het datamodel (D1–D10) staan in [docs/requirements/04-datamodel.md](docs/requirements/04-datamodel.md).

```bash
docker compose up -d                                   # lokale PostgreSQL 16
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres
pnpm --filter @langshetveld/api db:migreer             # migraties uitvoeren
pnpm --filter @langshetveld/api db:voorbeeld           # fictieve club v.v. De Waterkant (18 teams, 320 spelers, 45 staf)
pnpm --filter @langshetveld/api db:demo                # alleen lokaal: inlogaccounts voor De Waterkant (zie hieronder)
TEST_DATABASE_URL=$DATABASE_URL pnpm test              # ook de tests op clubscheiding
```

Zonder `TEST_DATABASE_URL` slaan de databasetests zich over; in CI zijn ze verplicht.

**Inloggen op de voorbeeldclub.** `db:demo` activeert vier fictieve accounts met het wachtwoord `langs het veld demo`: kees.bakker@voorbeeld.nl (clubbeheerder), ilse.verbeek@voorbeeld.nl (technisch coördinator en coach MO11-1), daan.visser@voorbeeld.nl (trainer JO10-1) en joris.vandam@voorbeeld.nl (platformbeheerder). Kees en Joris hebben tweestapsverificatie: voeg in je authenticator-app de sleutel `JBSWY3DPEHPK3PXP` toe. Het script weigert buiten lokaal.

**Schermafdrukken.** Met API en `pnpm dev:web` aan: `node apps/web/scripts/schermafdrukken.cjs <map>` maakt de schermafdrukken van de web-app in landschap, portret en op een telefoon, in het standaardpalet en in de kleuren van De Waterkant (besluit V2). Optioneel daarna het palet (`standaard`, `waterkant` of `beide`) en het onderdeel (`alles`, `deel1`, `deel2`, `deel3`, `deel4`, `deel5`, `deel6`, `deel7`, `deel8` of `deel9`). Deel 3 maakt een seizoen aan en verwijdert het weer; deel 4 maakt een leeg team aan en archiveert het; deel 5 controleert een import zonder die uit te voeren; deel 6 controleert Staf voor een team zonder te versturen; deel 7 zet eerst spelers op vertrokken en legt privacyverzoeken vast, dus draai het op een verse database; deel 8 zet de aanmaakdatum van spelers terug (voor Doorstroom) en zet de versie van de club even op Selectie; deel 9 (platformbeheer) maakt een KNVB-concept aan en verwijdert het weer.

**Schema wijzigen.** Pas het schema aan en maak een migratie met `pnpm --filter @langshetveld/api db:genereer`. Rechten, row-level security en databasefuncties staan in handgeschreven migraties (`drizzle-kit generate --custom`). CI controleert dat schema en migraties gelijk zijn en dat elke tabel met `club_id` row-level security heeft.

**Rollen (D10d).**

| Rol | Gebruik |
|---|---|
| eigenaar (de gebruiker die de migraties uitvoert) | alleen migraties |
| `langshetveld_api` | elk verzoek binnen een club; ziet alleen de club uit de context |
| `langshetveld_platform` | platformbeheer: clubs, abonnementen, KNVB-standaarden; geen clubgegevens (D7) |
| `langshetveld_auth` | alleen de inlogmodule (`apps/api/src/auth`): leest wachtwoord-hash en tweestapsgeheim, beheert sessies, inlogpogingen en de mailwachtrij; ziet van clubs alleen wat bij het eigen account hoort (A8e) |
| `langshetveld_functies` | eigenaar van de vaste databasefuncties; logt nooit in |

De API logt in met een gebruiker die lid is van `langshetveld_api`, `langshetveld_platform` en `langshetveld_auth`, en kiest per transactie de rol en de club (`apps/api/src/db/verbinding.ts`).

**Support (D7).** Platformbeheer kan geen clubgegevens inzien. Vraagt een club om hulp waarvoor dat wel nodig is (logboek inzien, een afgesloten seizoen heropenen), dan:

1. Vraagt de clubbeheerder het schriftelijk aan, per e-mail, met wat er moet gebeuren.
2. Voert een aangewezen beheerder de handeling uit met een apart databaseaccount, alleen voor die club en alleen voor die handeling.
3. Komt de handeling in het logboek van de club met kanaal `support` en in `referentie` een verwijzing naar het verzoek.
4. Krijgt de clubbeheerder per e-mail bericht wat er is gedaan.

## Inloggen en e-mail

Eigen authenticatie in de API (T2), volgens de besluiten A1–A8 in [docs/requirements/05-authenticatie.md](docs/requirements/05-authenticatie.md). De code staat in `apps/api/src/auth` en `apps/api/src/mail`; de schermen volgen in stap 5.

- **Sessie** in een cookie (`HttpOnly`, `Secure`, `SameSite=Lax`, `__Host-`); de database bewaart alleen de hash. Verloopt na 14 dagen zonder gebruik, uiterlijk na 30 dagen.
- **Wijzigende verzoeken** moeten een `Origin` van `APP_URL` hebben en JSON zijn. Eenmalige sleutels (uitnodiging, herstellink, bevestigingslink) gaan in de body, niet in de URL.
- **Club** in het pad: `/v1/clubs/{clubId}/…` controleert het staflid en zet de context; zonder toegang 404.

| Route | Scherm | Wat |
|---|---|---|
| `POST /v1/auth/inloggen` | S01 | e-mailadres en wachtwoord; antwoord `stap: klaar` of `stap: tweestap`; 401 onjuist (vanaf de derde fout met `resterend`), 429 geblokkeerd met `Retry-After` |
| `POST /v1/auth/tweestap` | S34 | `code` of `herstelcode`, `onthouden` (30 dagen) |
| `POST /v1/auth/uitloggen`, `/overal-uitloggen` | S21 | |
| `GET /v1/auth/ik` | S05, S21 | account, tweestap, contexten per club met rollen, laatste keuze; `tweestapInstellenVereist` |
| `PUT /v1/auth/keuze` | S05 | `{ staflidId }` of `{ platform: true }` onthouden |
| `GET /v1/auth/sessies` | S21 | actieve sessies met apparaat en browser |
| `POST /v1/auth/uitnodiging`, `/uitnodiging/activeren`, `/uitnodiging/aanvragen` | S02 | bekijken, activeren, nieuwe uitnodiging aanvragen bij een verlopen link |
| `POST /v1/auth/wachtwoord-vergeten`, `/wachtwoord-herstel`, `/wachtwoord-herstel/instellen` | S03 | E03; link 1 uur geldig, hoogstens 3 per uur |
| `POST /v1/auth/wachtwoord` | S21 | wachtwoord wijzigen; andere sessies uitgelogd |
| `POST /v1/auth/tweestap/instellen`, `/tweestap/bevestigen`, `/tweestap/uitzetten`, `/herstelcodes` | S04, S21 | QR-adres, 10 herstelcodes |
| `POST /v1/auth/email`, `DELETE /v1/auth/email`, `POST /v1/auth/email/bevestigen` | S21 | E04 naar het nieuwe adres, E05 naar het oude |
| `GET /v1/clubs/{clubId}/context` | | staflid en clubrol in die club |

**Zolang tweestapsverificatie verplicht is maar nog niet ingesteld** (A5) antwoorden alle routes behalve `ik`, `uitloggen` en het instellen met 403 `tweestap_instellen_vereist`.

**E-mail (A7).** Mails gaan via een wachtrij in de database (`uitgaande_mail`) en worden na versturen verwijderd. De API verstuurt elke 10 seconden en direct na het klaarzetten, met hoogstens `MAIL_MAX_PER_UUR` per uur. Lokaal vangt [Mailpit](http://localhost:8025) alles op (`docker compose up -d`). Sjablonen E01–E05: `apps/api/src/mail/sjablonen.ts`.

**Instellingen.** Lokaal is niets nodig. Buiten lokaal (geheime omgevingsvariabelen van de container, aangemaakt door Terraform):

| Variabele | Inhoud |
|---|---|
| `TWEESTAP_SLEUTELS` | `nummer:sleutel` (32 bytes, base64), meerdere gescheiden door komma's; de eerste versleutelt. Vervangen: nieuwe sleutel vooraan, oude laten staan |
| `HERSTELCODE_SLEUTEL` | 32 bytes, base64; geheime sleutel voor de hash van herstelcodes |
| `SMTP_URL` | `smtp://gebruiker:wachtwoord@host:587`; verplicht in productie, in de testomgeving blijven mails zonder SMTP in de wachtrij |
| `APP_URL` | adres van de front-end, voor links in mails en de `Origin`-controle |
| `MAIL_AFZENDER`, `MAIL_MAX_PER_UUR` | standaard `langshetveld.nl <noreply@langshetveld.nl>` en 100 |

**Support: tweestapsverificatie resetten (A5).** Toestel kwijt en geen herstelcodes meer: alleen via de supportprocedure hierboven. Na controle van de identiteit zet de beheerder `tweestap_geheim` op leeg en verwijdert de herstelcodes en onthouden apparaten van het account; daarna volgt bij inloggen S04, de gebruiker krijgt E05 en de handeling komt in het logboek met kanaal `support`.

## API-afspraken

Besluiten B1–B7 in [docs/requirements/06-api.md](docs/requirements/06-api.md). De code staat in `apps/api/src/api`, de schema's en de rechtenmatrix in `packages/shared`.

- **Documentatie:** de OpenAPI-specificatie staat op `GET /v1/openapi.json` en ontstaat uit de zod-schema's.
- **Rechten:** elke route noemt in `config.actie` een actie uit `RECHTEN` (`packages/shared/src/rechten.ts`). Geen recht geeft 403 `geen_recht`, een functie buiten het abonnement 403 `functie_niet_in_versie`, buiten het bereik van een technisch coördinator 404. Een nieuwe route zonder actie laat de matrixtest in `apps/api/src/api/club.test.ts` falen.
- **Fouten:** altijd `{ fout, melding, velden: [{ veld, code, melding }] }`; 400 ongeldige invoer, 403, 404, 409 conflict met de toestand, 422 bedrijfsregel.
- **Versie:** elk object heeft een `versie`; een PATCH stuurt die mee. Is het object intussen gewijzigd, dan volgt 409 `gewijzigd_door_ander` met de actuele gegevens in `actueel`.
- **Dubbel aanmaken voorkomen:** een POST mag `Idempotency-Key` meesturen (8–100 tekens); hetzelfde verzoek met dezelfde sleutel geeft binnen 24 uur het eerste antwoord terug.
- **Seizoen:** `?seizoen={id}`, standaard het actieve seizoen; wijzigen in een afgesloten seizoen geeft 409 `seizoen_afgesloten`.

## Omgevingen en uitrol

| Omgeving | Scaleway-project | Wanneer |
|---|---|---|
| test | `langshetveld-test` | elke merge naar `main` |
| prod | `langshetveld-prod` | elke release-tag (`v1.2.3`) |

De workflow `Uitrol` doet niets zolang de repo-variabele `UITROL_AAN` niet op `true` staat. Eerst eenmalig inrichten:

1. **State-bucket.** Maak in Scaleway (regio Amsterdam) een bucket `langshetveld-tfstate` voor de Terraform-state, met versiebeheer aan. Eén bucket voor beide omgevingen is genoeg; de state staat per omgeving onder een eigen pad.
2. **API-sleutels.** Maak in Scaleway IAM per project een applicatie (`github-uitrol-test`, `github-uitrol-prod`) met een beleid dat alleen rechten geeft op dat project, plus lees- en schrijfrechten op de state-bucket. Maak voor elke applicatie een API-sleutel. Gebruik je per product rechtensets in plaats van alle producten, neem dan ook de volledige rechten op Serverless Jobs en Secret Manager op: de nachtelijke taak draait als Serverless Job met de geheimen in Secret Manager.
3. **Sleutel voor de bestanden (besluit B10).** De API heeft een eigen sleutel voor de privé bucket met logo's, foto's en importbestanden. Maak in Scaleway IAM per project een applicatie (`langshetveld-api-test`, `langshetveld-api-prod`) met een beleid op alleen dat project en alleen de rechtensets `ObjectStorageObjectsRead`, `ObjectStorageObjectsWrite` en `ObjectStorageObjectsDelete`. Maak voor elke applicatie een API-sleutel, met dat project als standaardproject.
4. **GitHub-omgevingen.** Maak onder Settings › Environments de omgevingen `test` en `prod`. Zet per omgeving de secrets `SCW_ACCESS_KEY` en `SCW_SECRET_KEY` (stap 2), `S3_TOEGANGSSLEUTEL` en `S3_GEHEIM` (stap 3) en de variabele `SCW_PROJECT_ID`. Geef `prod` een verplichte goedkeuring.
5. **Aanzetten.** Zet onder Settings › Variables de repo-variabele `UITROL_AAN` op `true`.

Handmatig plannen of uitrollen kan ook:

```bash
cd infra/terraform
terraform init -backend-config=omgevingen/test.backend.hcl
TF_VAR_s3_toegangssleutel=<…> TF_VAR_s3_geheim=<…> \
  terraform plan -var-file=omgevingen/test.tfvars -var project_id=<id van langshetveld-test>
```

## Werkafspraken

- `main` is beschermd: alleen via een pull request met geslaagde CI.
- Gedeelde regels (zoals de minimale wachtwoordlengte) staan in `packages/shared` en worden niet in API of front-end herhaald.
- Gegevens van clubs worden in de database gescheiden met row-level security (T9). Een query zonder clubcontext is een fout.
