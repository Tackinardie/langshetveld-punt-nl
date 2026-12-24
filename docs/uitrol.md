# Stappenplan uitrol fase 1

Dit stappenplan beschrijft hoe fase 1 voor het eerst op de testomgeving en daarna op productie komt. Het bestaat uit twee sporen:

- **Jouw deel (A):** de handelingen in Scaleway, GitHub, bij de domeinregistratie en het mailpakket. Daarvoor is inloggen met jouw eigen accounts nodig, dus dat kan alleen jij.
- **Bouwdeel (B):** de aanpassingen in de repo die nodig zijn voordat de omgeving echt bruikbaar is. Die doe ik via pull requests.

Volgorde: A1 t/m A6, daarna de eerste uitrol, dan A7 en B, en tot slot de controle in C. Productie (D) volgt na Gate 1.

Geheimen (sleutels, wachtwoorden) zet je alleen in Scaleway of in GitHub. Nooit in de repo of in een chat.

## A. Jouw deel

### A1. Scaleway-projecten

1. Log in op de [Scaleway-console](https://console.scaleway.com) met het account van de organisatie.
2. Maak twee projecten: `langshetveld-test` en `langshetveld-prod`. Dat gaat via het menu linksboven › *Projects* › *Create project*.
3. Noteer van beide projecten het **Project ID**. Dat vind je onder *Project settings*. Het is geen geheim.

### A2. Bucket voor de Terraform-state

Terraform houdt in deze bucket bij wat er in Scaleway staat.

1. Ga in het project `langshetveld-prod` naar *Object Storage* › *Create bucket*.
2. Vul in:
   - naam `langshetveld-tfstate`
   - regio **Amsterdam (nl-ams)**
   - zichtbaarheid **private**
3. Zet onder *Bucket settings* het **versiebeheer** (versioning) aan. Daarmee is een vorige state terug te halen.
4. Zet onder *Settings* › *Bucket encryption* de versleuteling aan en kies **SSE-ONE** (V1). In de state staan wachtwoorden en sleutels. Deze bucket staat niet in Terraform, dus dit is handwerk. Versies van vóór deze stap blijven onversleuteld.

Eén bucket voor beide omgevingen is genoeg. De state staat per omgeving onder een eigen pad (`test/` en `prod/`), zoals vastgelegd in `infra/terraform/omgevingen/*.backend.hcl`.

Een Scaleway-sleutel werkt via de S3-API alleen in zijn *voorkeursproject* (A3 stap 3). De uitrolsleutel van test heeft `langshetveld-test` als voorkeursproject; daarom geeft de workflow in de Terraform-stappen voor de state het project van de bucket mee, in de vorm `<access key>@<project-ID>`. Het voorkeursproject van de sleutel blijft `langshetveld-test`, want de front-end gaat naar een bucket in dat project.

### A3. Uitrolsleutels voor GitHub

GitHub Actions gebruikt deze sleutels om per omgeving alles aan te maken.

1. Ga naar *IAM* › *Applications* › *Create application*. Maak `github-uitrol-test` en `github-uitrol-prod`.
2. Ga naar *IAM* › *Policies* › *Create policy* en maak per applicatie een beleid met twee regels:

   | Regel | Bereik | Rechtensets |
   | --- | --- | --- |
   | 1 | het eigen project (`langshetveld-test` of `-prod`) | `ContainerRegistryFullAccess`, `ContainersFullAccess`, `ServerlessJobsFullAccess`, `RelationalDatabasesFullAccess`, `ObjectStorageFullAccess`, `SecretManagerFullAccess`, `EdgeServicesFullAccess` |
   | 2 | project `langshetveld-prod` (daar staat de state-bucket) | `ObjectStorageObjectsRead`, `ObjectStorageObjectsWrite`, `ObjectStorageBucketsRead` |

   Voor `github-uitrol-prod` vallen beide regels in hetzelfde project, dan is regel 1 genoeg.

   Heten de rechtensets in de console iets anders, kies dan de volledige toegang tot deze producten: Container Registry, Serverless Containers, Serverless Jobs, Managed Database for PostgreSQL, Object Storage, Secret Manager en Edge Services.
3. Open de applicatie, ga naar *API keys* › *Generate API key* en kies het eigen project als standaardproject voor Object Storage.
4. Bewaar de **Access key** en de **Secret key**. De Secret key toont Scaleway maar één keer. Zet ze direct in GitHub (A5).

### A4. Sleutels van de API voor bestanden (besluit B10)

De API krijgt een eigen sleutel met alleen rechten op bestanden. Daarmee kan een gelekte API-sleutel niets anders.

1. Maak de applicaties `langshetveld-api-test` en `langshetveld-api-prod`.
2. Geef elk een beleid op alleen het eigen project, met alleen de rechtensets:
   - `ObjectStorageObjectsRead`
   - `ObjectStorageObjectsWrite`
   - `ObjectStorageObjectsDelete`
3. Maak per applicatie een API-sleutel, met het eigen project als standaardproject. Bewaar de Access key en de Secret key voor A5.

### A5. GitHub-omgevingen en geheimen

Ga in de repo naar *Settings* › *Environments* › *New environment* en maak `test` en `prod`.

Zet per omgeving:

| Soort | Naam | Waarde |
| --- | --- | --- |
| Secret | `SCW_ACCESS_KEY` | Access key van `github-uitrol-<omgeving>` (A3) |
| Secret | `SCW_SECRET_KEY` | Secret key van `github-uitrol-<omgeving>` (A3) |
| Secret | `S3_TOEGANGSSLEUTEL` | Access key van `langshetveld-api-<omgeving>` (A4) |
| Secret | `S3_GEHEIM` | Secret key van `langshetveld-api-<omgeving>` (A4) |
| Secret | `SMTP_URL` | zie A6; voor `test` mag je dit leeg laten, dan blijven mails in de wachtrij |
| Variabele | `SCW_PROJECT_ID` | Project ID uit A1 |

Stel bij `prod` ook in:

- *Required reviewers*: jij zelf. Zonder jouw goedkeuring gaat er dan niets naar productie.
- *Deployment branches and tags*: alleen tags `v*`.

### A6. Domein en mailpakket

1. Controleer of `langshetveld.nl` op jouw naam staat, en bij welke partij het DNS wordt beheerd.
2. Vraag bij het mailpakket van het domein de volgende gegevens op:
   - **SMTP-server en poort** (meestal 587 met STARTTLS);
   - een **gebruiker en wachtwoord** voor `noreply@langshetveld.nl` (maak die mailbox zo nodig aan);
   - de **verzendlimiet** per uur en per dag.
3. Zet in GitHub de secret `SMTP_URL` (A5) in deze vorm:
   `smtp://noreply%40langshetveld.nl:<wachtwoord>@<server>:587`
   - Schrijf de `@` in de gebruikersnaam als `%40`.
   - Komen er tekens als `@ : / ?` in het wachtwoord voor, schrijf die dan ook in deze vorm, of kies een wachtwoord zonder die tekens.
4. Laat mij de verzendlimiet weten. Die is geen geheim; ik zet `MAIL_MAX_PER_UUR` iets eronder.
5. Zet in het DNS de mailrecords die het mailpakket opgeeft: **SPF**, **DKIM** en een **DMARC**-record. Een veilige start voor DMARC is `v=DMARC1; p=none; rua=mailto:<jouw adres>`. Na een paar weken zonder problemen zet je het op `p=quarantine`.

### Eerste uitrol aanzetten

Ga naar *Settings* › *Secrets and variables* › *Actions* › *Variables* en zet de repo-variabele `UITROL_AAN` op `true`.

Start daarna onder *Actions* › *Uitrol* › *Run workflow* de uitrol op `main`. Dat duurt ongeveer 10 tot 15 minuten; de database aanmaken kost de meeste tijd. Laat mij weten wanneer de uitrol klaar is, ook als hij mislukt. Ik lees dan de uitvoer en de adressen die Terraform heeft gemaakt.

### A7. DNS voor app en API

Zet bij de DNS-beheerder (mijn.host) deze records. Let op de punt aan het eind van het doel.

| Record | Type | Doel |
| --- | --- | --- |
| `test.langshetveld.nl` ✓ | CNAME | `2498c786-b747-44b7-87f9-faaaf75226f3.svc.edge.scw.cloud.` |
| `api.test.langshetveld.nl` ✓ | CNAME | `langshetveldtested700487-api.functions.fnc.nl-ams.scw.cloud.` |
| `app.langshetveld.nl` | CNAME | Edge Services van productie (pas bij D) |
| `api.langshetveld.nl` | CNAME | de API-container van productie (pas bij D) |

De doelen staan ook aan het eind van elke uitrol, in de stap *Adressen en DNS*. Een specifiek record gaat vóór het wildcardrecord `*`.

App en API vallen onder hetzelfde domein, zodat de inlogcookie (`SameSite=Lax`) werkt.

Daarna zet je in `infra/terraform/omgevingen/<omgeving>.tfvars` `dns_klaar = true`. De volgende uitrol vraagt het certificaat voor het webdomein aan en koppelt het API-domein aan de container. Scaleway controleert daarbij dat de records bestaan; zet ze dus eerst. Voor test is dit gedaan (21 december 2026).

## B. Bouwdeel

Deze punten pak ik op na A5, in twee pull requests: eerst 1, 3, 4 en 5, daarna 2.

1. **Instellingen van de container aanvullen.** ✓ `APP_URL` (per omgeving in `omgevingen/*.tfvars`), `SMTP_URL`, `MAIL_AFZENDER` en `MAIL_MAX_PER_UUR` gaan vanuit GitHub en Terraform naar de API. `SMTP_URL` staat als geheime omgevingsvariabele op de container, net als de andere geheimen; zonder waarde blijft hij weg. De nachtelijke taak verstuurt geen mail en krijgt ze niet. `MAIL_MAX_PER_UUR` is 100, tenzij de GitHub-variabele `MAIL_MAX_PER_UUR` iets anders zegt.
2. **Eigen domeinen.** ✓ Via Terraform:
   - Edge Services (abonnement Starter, ongeveer € 0,99 per maand per project) met de web-bucket als bucket-website en een cache die na elke upload wordt geleegd. De bestanden worden `public-read` geüpload; de bucket blijft privé. Geen bucketbeleid, want dan geldt alleen wat in het beleid staat en verliest de uitrolsleutel zijn toegang;
   - met `dns_klaar = true` (per omgeving in `omgevingen/*.tfvars`, na A7) een beheerd certificaat voor `web_domein` en het domein `api_domein` op de API-container; tot dan het eigen adres van Edge Services en van de container;
   - `APP_URL` volgt uit `web_domein`; het API-adres (`VITE_API_URL`) komt bij het bouwen uit de Terraform-uitvoer `api_url`.
   - *Aandachtspunt:* een diepe link (bijv. `/wachtwoord/…`) toont de app, maar met HTTP-status 403: de bucket-website stuurt `index.html` als foutpagina. Browsers tonen de pagina gewoon.
3. **Migraties en een aparte databasegebruiker (open punt 4).** ✓ Terraform maakt de database-instantie en de databasegebruiker `langshetveld_app`. De uitrol zet eerst registry en gebruiker klaar en draait dan `db:uitrol` (`apps/api/src/db/uitrol.ts`) met de beheergebruiker: de database `langshetveld_db` aanmaken als die nog niet bestaat, de migraties, en `langshetveld_app` lid maken van `langshetveld_api`, `langshetveld_platform` en `langshetveld_auth`. Pas daarna gaat de nieuwe API-versie live. API en nachtelijke taak draaien met `langshetveld_app`, zonder rechten op tabellen of schema; zo blijft de row-level security ook bij een fout in de API van kracht. De verbinding is versleuteld en controleert het certificaat van de database-instantie (`DATABASE_CA`).

   *Waarom de database niet uit Terraform komt:* bij Scaleway is de beheergebruiker geen superuser. Een door Scaleway beheerde database is van `_rdb_superadmin`; daarin mag de beheergebruiker geen `CONNECT` verlenen aan de API-gebruiker en geen rechten op schema `public` doorgeven, zodat `langshetveld_functies` geen eigenaar van de vaste functies kan worden. Een database die de beheergebruiker zelf met SQL aanmaakt, is van hem; dan kan het wel (Scaleway noemt dat een *non-managed logical database*). Alleen de API-gebruiker en de beheergebruiker mogen verbinden.
4. **Eerste platformbeheerder.** ✓ Staat de GitHub-variabele `EERSTE_BEHEERDER` op een e-mailadres en bestaat dat account nog niet, dan maakt de uitrol een actief account met platformbeheer aan, met een willekeurig wachtwoord dat niemand kent. Een uitnodiging (E01) kan niet: die hoort bij een staflid van een club. Activeren gaat daarom zo: open de app, kies **Wachtwoord vergeten**, vul het adres in en kies via de link in de mail (E03, 1 uur geldig) een wachtwoord. Bij het inloggen volgt het instellen van tweestapsverificatie (A5). Naam en profiel pas je daarna aan in Mijn profiel.
5. **Rookproef na de uitrol.** ✓ De workflow vraagt `/health` op tot de nieuwe versie antwoordt met `"database":"ok"` (maximaal 5 minuten) en controleert dat de front-end laadt (maximaal 10 minuten). Mislukt de rookproef, dan wordt de uitrol rood.

## C. Controle op de testomgeving

1. Open de testomgeving en activeer het platformbeheerdersaccount via Wachtwoord vergeten (zie B4).
2. Publiceer de KNVB-standaard 2026-2027 (P03) en maak De Waterkant aan (P02). Gebruik als beheerder een testadres dat je zelf leest.
3. Controleer dat de uitnodigingsmail aankomt en niet in de spam terechtkomt. Kijk in de mailheaders of SPF, DKIM en DMARC op `pass` staan.
4. De volgende nacht: controleer in Scaleway onder *Serverless Jobs* dat de nachtelijke taak is geslaagd.
5. Daarna volgt de acceptatietest voor Gate 1 (`docs/backlog/README.md`).

## D. Productie

Productie komt pas na:

- de teksten van gebruiksvoorwaarden, privacyverklaring en verwerkersovereenkomst (gepland in fase 2, besluit J8; tot dan geen echte persoonsgegevens);
- de eigen controle van het inlogdeel (IC1 in `docs/backlog/fase-2.md`);
- een geslaagde Gate 1.

Dan:

1. Controleer dat A1 t/m A6 ook voor `prod` gedaan zijn, inclusief `SMTP_URL`. Zonder SMTP start de API in productie niet.
2. Maak een release-tag, bijvoorbeeld `v1.0.0`. Dat kan via *Releases* › *Draft a new release*. De workflow wacht dan op jouw goedkeuring.
3. Zet de DNS-records voor `app` en `api` (A7).
4. Besluit over de koude start (T11): voorstel is `min_scale = 1` voor productie, zodat clubs niet ongeveer 30 seconden wachten na een stille periode.
5. Doe dezelfde controle als in C, maar dan zonder testgegevens.

## Kosten

De testomgeving draait op de kleinste database (`DB-DEV-S`) en containers die naar nul schalen als niemand ze gebruikt. De vaste kosten zitten vooral in de database. Controleer de actuele prijzen op de [prijspagina van Scaleway](https://www.scaleway.com/en/pricing/) en zet onder *Billing* een budgetwaarschuwing.
