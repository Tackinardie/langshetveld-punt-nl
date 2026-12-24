# Overdracht naar Claude Code

Stand van zaken op 15 december 2026. Tot nu toe is langshetveld.nl uitgewerkt in claude.ai: requirements, design system, schermontwerpen en de technische keuzes. Vanaf hier gaat het bouwen verder in Claude Code, in deze repo.

## Wat er ligt

| Onderdeel | Waar | Status |
|---|---|---|
| Requirements algemeen | `docs/requirements/01-algemeen.md` | Vastgesteld; versies Aftrap, Selectie en Topklasse; wachtlijst (TAB-ANA-06) staat als toekomstige functie in fase 4 |
| Requirements fase 1 (beheermodule) | `docs/requirements/02-fase-1-back-end-en-beheer.md` | Vastgesteld, inclusief de besluiten uit de review van 14 december (bewaartermijn, inlogblokkade, apparaat onthouden, schermbreedtes, signalen, Niet in deze versie, uitnodigingslinks, wachtwoord vergeten, standaardindeling lichtingen) |
| Technische basis (T1–T10) | `docs/requirements/03-technische-basis.md` | Vastgesteld: Scaleway nl-ams, TypeScript, Fastify, Drizzle, PostgreSQL met row-level security, React met Vite, eigen authenticatie |
| Design system | `docs/design-system/` | Tokens, componenten, logo, iconen en lettertypes (Barlow, Barlow Condensed, IBM Plex Mono) |
| Schermontwerpen fase 1 | `docs/ontwerp/` | 121 schermen als afbeelding en HTML, per pagina van het canvas; zie `docs/ontwerp/README.md` |
| Coach-app op tablet (fase 2, spoor A) | `docs/requirements/11-coach-app.md`, `docs/ontwerp/schermen/coach-app` | Stap A1 klaar op 23 december 2026: schermen C01–C16 goedgekeurd (CA1, CA4), backlog in `docs/backlog/fase-2-coach-app.md`. CA2: één app met twee werkplekken. Stap A2 (fundament, C01–C03) gebouwd op 23 december 2026, code in `apps/web/src/coach`; lokaal bekijken met `db:demo-coach`. Stap A3 (programma en selectie, C04–C06) gebouwd op 23 december 2026. Stap A4 (opstelling, C07) gebouwd op 23 december 2026; formaties in `packages/shared/src/formaties.ts`. Stap A5 (trainingen en aanwezigheid, C08–C10) gebouwd op 23 december 2026, met migratie 0031. Stap A6 (wedstrijd achteraf invullen, C11 en C12) gebouwd op 24 december 2026, code in `apps/web/src/coach/verloop`. Stap A7 (speeltijd en spelers, C13–C15) gebouwd op 24 december 2026, code in `apps/web/src/coach/team` en `apps/web/src/coach/statistieken`. Stap A8 (teamdashboard, C16) gebouwd op 24 december 2026; daarmee zijn alle schermen C01–C16 klaar. CA3 besloten op 24 december 2026: Gate 2 is een proef met een fictief team, met drie coaches op een echte tablet. Volgende: die proef voorbereiden en uitvoeren (`docs/pilot/gate-2.md`). Loopt los van de MCP-koppeling; let op de nummering van migraties zodra beide migraties toevoegen |
| Code | `apps/`, `packages/`, `infra/` | Fase 1 gebouwd (stap 1–6); uitrol wordt ingericht, zie hieronder |

De bronnen in claude.ai blijven bestaan en zijn bij twijfel leidend:

- Requirementsdocument: https://claude.ai/artifact/3ho91k5NQNxdHuJ8SZzLJg
- Design-canvas met de schermen: https://claude.ai/artifact/Njtk7xr8FBPWdDPJoxSBXN

Let op: bij het exporteren van de requirements naar markdown zijn ingebedde diagrammen weggevallen (2 in het algemene deel, 7 in fase 1). Ze staan er als tekstplaatshouder; de tekst eromheen is volledig.

## Nog te doen door Martijn

Stand van de uitrol op 20 december 2026 (stappenplan `docs/uitrol.md`):

- [x] A1 Scaleway-projecten: `langshetveld-test` (Project ID `0b2846d3-c8b7-4223-a472-7651cd06753f`) en `langshetveld-prod` (`984e3577-7ef3-476f-b313-012eaf956cf3`).
- [x] A2 State-bucket `langshetveld-tfstate` in `langshetveld-prod`, met versiebeheer.
- [x] A3 Uitrolsleutels `github-uitrol-test` (rechten op test, plus objecten in de state-bucket) en `github-uitrol-prod`.
- [x] A4 Bestandssleutels `langshetveld-api-test` en `langshetveld-api-prod` (alleen objecten lezen, schrijven en verwijderen).
- [x] A5 GitHub-omgevingen `test` en `prod` met secrets en `SCW_PROJECT_ID`; `prod` met verplichte goedkeuring en alleen tags `v*`.
- [x] A6 voor test: mailbox `noreply@langshetveld.nl` bij mijn.host, `SMTP_URL` (server `mail.langshetveld.nl`, poort 587) in de omgeving `test`. SPF (`include:spf.mijn.host`), DKIM (selector `x`) en DMARC (`p=quarantine`) stonden al goed.
- [ ] A6 verzendlimiet van mijn.host per uur en per dag; tot dan `MAIL_MAX_PER_UUR` = 100.
- [ ] A6 voor prod: `SMTP_URL` in de omgeving `prod` (zelfde waarde), vóór de eerste productie-uitrol.
- [x] Eerste uitrol: geslaagd op 20 december 2026 (run 50676097172), na vier herstellingen (pull requests 29–33): de state-bucket via `<sleutel>@<project-ID>` (voorkeursproject), `public_endpoint` van de database, wachtwoordeisen en het geheugen van de container. Registry, database, buckets, container en nachtelijke taak staan in `langshetveld-test`.
- [x] Variabele `EERSTE_BEHEERDER` (`platformbeheer@langshetveld.nl`) en secret `SMTP_URL` in de omgeving `test`.
- [x] Deel B1, B3, B4 en B5 op test (20 december 2026): database `langshetveld_db` door de uitrol aangemaakt, migraties, API-gebruiker `langshetveld_app`, account van de eerste platformbeheerder; rookproef groen. Activeren via Wachtwoord vergeten kan pas als de front-end bereikbaar is (B2 en A7).
- [x] Deel B2 (Edge Services en eigen domeinen) op test, 21 december 2026. Front-end tijdelijk op `https://2498c786-b747-44b7-87f9-faaaf75226f3.svc.edge.scw.cloud`.
- [x] A7 DNS voor test en `dns_klaar = true`, 21 december 2026: `https://test.langshetveld.nl` en `https://api.test.langshetveld.nl` met certificaten van Let's Encrypt (beheerd door Scaleway).
- [x] Deel C1: `platformbeheer@langshetveld.nl` geactiveerd met tweestapsverificatie (21 december 2026). In de authenticator-app heten nieuwe koppelingen op test `langshetveld.nl (test)`.
- [x] Deel C2–C3 (21 december 2026): KNVB-standaard 2026-2027 gepubliceerd, De Waterkant aangemaakt, uitnodigingsmail in Gmail met SPF, DKIM (domein langshetveld.nl) en DMARC op `pass`. Onderweg hersteld: CORS voor PATCH/PUT/DELETE, menu's in tabellen, uitlijning van uitzonderingen; nieuw: sessie van beheeraccounts 30 minuten (A3), tijdslimieten van de API (T12), adres van een niet-geactiveerde clubbeheerder wijzigen (B13), uitgever van de tweestapscode per omgeving.
- [x] Deel C4: nachtelijke taak op test geslaagd. De eerste run (21 december 2026) faalde op ontbrekende rechten; hersteld in pull request 57.
- [x] Gate 1 gehaald (besluit van Martijn, 23 december 2026): de acceptatietest is op test doorlopen door Martijn en daarna door een testgebruiker met v.v. Lindewaard (`docs/pilot/`). Geen punten die nu opgelost moeten worden. De tijden en de hulp per opdracht zijn niet doorgegeven. De prestatie-eisen zijn gemeten en gehaald (`docs/backlog/prestatiemetingen.md`). Volgende: de MCP-koppeling (punt 7 hieronder), fase 2 en de productieomgeving (`docs/uitrol.md`, deel D).
- [ ] Mogelijke verbetering, niet dringend: de wizard Nieuw seizoen (S10) heeft veel schermen en vraagt keuzes die een club in het voorjaar vaak nog niet weet. Alleen geldige seizoensgegevens en unieke teamnamen zijn verplicht; spelers en staf mogen later, maar dat valt nauwelijks op. Idee: na stap 02 een knop "Nu aanmaken, spelers en staf later".
- [x] Juridische teksten: concepten klaar (22 december 2026) in `docs/juridisch/`, besluiten J1–J8 in `docs/requirements/09-juridische-teksten.md`. Invullen, juridische toets en plaatsing in de app zijn verschoven naar fase 2 (besluit J8, `docs/backlog/fase-2.md`).
- [ ] Tijdens de pilot alleen fictieve gegevens van spelers en contactpersonen: er is nog geen verwerkersovereenkomst (`docs/backlog/fase-2.md`, Tijdens de pilot). Geldt ook voor Gate 2.
- [ ] Gate 2: drie coaches vragen en de proef doen volgens `docs/pilot/gate-2.md`.
- Vervallen als voorwaarde: de externe beveiligingstest van het inlogdeel is buiten scope, op zijn vroegst na fase 4 (besluit van 22 december 2026).
- [x] Tweestapsverificatie aangezet op het Scaleway-account.
- [x] Google Cloud opgeheven.

**Werkplek.** Vanaf de uitrol werkt Martijn ook lokaal met Claude Code (desktopapp), omdat de cloudsessie de logboeken van GitHub Actions, de Scaleway-API en het DNS niet kan bereiken. Lokaal nodig: Node 22 met pnpm (`corepack enable`), Docker, `gh`, `scw` en Terraform. Groter bouwwerk mag in de cloud blijven; beide werken via branches en pull requests.

## Volgende stappen in Claude Code

Stap 1 uit het plan (technische basis) is af tot en met de basisopzet. Daarna, in deze volgorde:

1. **Datamodel.** ✓ Klaar (14 december 2026): besluiten D1–D10 in `docs/requirements/04-datamodel.md`; schema in `apps/api/src/db/schema`, migraties in `apps/api/drizzle`, row-level security per club (T9) met tests tegen PostgreSQL 16, voorbeelddata van De Waterkant. Wat nog openstaat en bij een volgende stap hoort:
   - *API (stap 3):* de regels die de database niet afdwingt: rechtenmatrix per rol en bereik, minimaal één clubbeheerder (BE-CLB-04), een deelveld dat past bij de opdeling van het veld (A–B bij helften, A–D bij kwarten), het geboortejaar niet na het huidige jaar, de KNVB-standaard 2026-2027 als eerste gepubliceerde versie (P03), club aanmaken door platformbeheer inclusief eerste clubbeheerder (P02). ✓ P02 en P03 gebouwd in de stap Platformbeheer.
   - *Nachtelijke taken:* ✓ gebouwd in de stap Privacy en logboek (`apps/api/src/taken/nachtelijk.ts`).
   - *Uitrol:* een aparte databasegebruiker voor de API (lid van `langshetveld_api`, `langshetveld_platform` en `langshetveld_auth`) in Terraform, in plaats van de beheerder in `DATABASE_URL`; migraties uitvoeren in de uitrolworkflow met de eigenaarsrol.
2. **Authenticatie.** ✓ Klaar (15 december 2026): besluiten A1–A8 in `docs/requirements/05-authenticatie.md`; inlogmodule in `apps/api/src/auth` (activeren, inloggen met blokkade, tweestap met herstelcodes, apparaat onthouden, contextkeuze, wachtwoord vergeten en wijzigen, e-mailadres wijzigen, overal uitloggen, logboek), mailwachtrij en sjablonen E01–E05 in `apps/api/src/mail`, rol `langshetveld_auth`, tests tegen PostgreSQL 16. Wat nog openstaat:
   - *API (stap 3):* E01 en E02 klaarzetten bij uitnodigen (S20, S29, P02) met de sjablonen; ✓ routes voor platformbeheer achter `is_platformbeheerder`; de werkplek bij een rol (Beheer of coach-app) en S33 bepaalt de front-end met `GET /v1/auth/ik`.
   - *Nachtelijke taken:* ✓ `ruimInloggegevensOp` (A8h) zit in de nachtelijke taak.
   - *Uitrol:* `APP_URL` en `SMTP_URL` in Terraform zodra domein en mailpakket bekend zijn; de API-databasegebruiker ook lid maken van `langshetveld_auth`.
   - *Buiten scope:* externe beveiligingstest van het inlogdeel (T2, A8j), op zijn vroegst na fase 4.
3. **API per onderdeel.** ✓ Klaar (15 december 2026). Besluiten B1–B12 in `docs/requirements/06-api.md`; volgorde volgens B1: fundament en Club, Seizoenen, Teams, Spelers, Staf, Privacy en logboek, Analyse, Overzicht, Platformbeheer. Platformbeheer is op verzoek van Martijn vóór Analyse en Overzicht gebouwd; Analyse blijft in fase 1.
   - *Fundament en Club:* ✓ gebouwd (pull request van 15 december 2026): rechtenmatrix in `packages/shared/src/rechten.ts`, foutstructuur, versiecontrole, `Idempotency-Key`, logboek, seizoenkeuze, OpenAPI op `GET /v1/openapi.json`; routes in `apps/api/src/api/club` voor S07, S08, S26, S27, S30 (zonder logo), S31.
   - *Seizoenen:* ✓ gebouwd: S09 (lijst met aantallen, einddatum, activeren met E01/E02 voor geplande uitnodigingen, verwijderen) en S10 (wizard met concept, voorstellen per stap en aanmaken).
   - *Teams:* ✓ gebouwd: S11 (lijst per groep met signalen), S12 (detail met selectie, staf en trainingen met conflictwaarschuwing; archiveren en herstellen), S13 (voorstel, aanmaken met staf en spelers, bewerken met Afwijkend) en S25 (kandidaten met standaardfilter, toevoegen, vast/invaller, rugnummer, verplaatsen, uit team halen). Bereik voor spelers volgens besluit B8.
   - *Spelers:* ✓ gebouwd (deel 1): S14 (tabbladen, tellers, signalen), S15 (detail met teamhistorie, contacten, beschikbaarheid, historie; naar ander team, vertrekken, terugzetten), S16, S24, beschikbaarheid voor meer spelers en CSV-export. Deel 2 gebouwd: bestandsmodule (profielfoto's, clublogo, plattegrond; opslag S3/MinIO, sharp) en Spelers importeren (S17) met achtergrondtaak en ongedaan maken.
   - *Staf:* ✓ gebouwd: S18 (lijst met rollen, clubrol en uitnodiging; tabblad Uitnodigingen; CSV-export), S19 (detail met kwalificaties en eerdere rollen; rol toevoegen en intrekken, clubrol met bereik, toegang intrekken, profielfoto), S20 (controle, voorbeeld van E01, uitnodigen met E01/E02 of gepland) en S29 (controle met samenvatting, in één keer instellen). Bereik van de technisch coördinator volgens besluit B11. Uitnodigen vanuit S13 stap 02 en S10 stap 04 gaat via S29 (`PUT /teams/{teamId}/staf`).
   - *Privacy en logboek:* ✓ gebouwd: S22 (logboek met filters, cursor en CSV-export), S23 (privacyverzoeken: persoon zoeken, vastleggen, gegevensoverzicht als JSON en PDF, afhandelen, anonimiseren en verwijderen van spelers en stafleden met bevestiging) en S32 (bewaartermijnen, Nu anonimiseren). Nachtelijke taak (`apps/api/src/taken/nachtelijk.ts`) als Scaleway Serverless Job in Terraform, met de geheimen in Secret Manager. Uitleg S31/S32: nooit anonimiseren binnen 30 dagen na op vertrokken zetten.
   - *Platformbeheer:* ✓ gebouwd: P01 (clubs met kerncijfers en tellers, detail, abonnement met uitzonderingen en reden, archiveren en heractiveren, uitnodiging opnieuw versturen), P02 (club aanmaken met abonnement, eerste seizoen, spelvormen uit de KNVB-standaard en uitnodiging van de clubbeheerder) en P03 (KNVB-standaarden als concept, regels, publiceren). Besluit B12: alleen P02 en opnieuw versturen werken in de context van de club; wijzigingen komen in het logboek van de club met kanaal `platformbeheer`. Let op: de KNVB-standaard 2026-2027 moet via P03 worden gepubliceerd vóór de eerste club.
   - *Analyse:* ✓ gebouwd: S28 Bezetting (kerncijfers, teams, leeftijdsopbouw) en Doorstroom (per geboortejaar ten opzichte van het vorige seizoen), doorklikken naar spelers, filters per gebruiker onthouden, export als CSV en PDF. De tabbladen van fase 2 hebben nog geen API.
   - *Overzicht:* ✓ gebouwd: S06 (kerncijfers, signalen met toelichting, recente activiteit, welkomstchecklist, bereik van de technisch coördinator) en de signalen in het bevestigingsvenster van activeren (S09). Daarmee is stap 3 klaar.
   - *Nagekomen:* ✓ (22 december 2026) bestanden zonder verwijzing opruimen, het logo inline in e-mails (B6e) en de inlogroutes in de OpenAPI-specificatie. Volgende stap: 4.
4. **Wedstrijden, trainingen en gebeurtenissen** (datalaag en API zonder schermen, BE-EVT-01 t/m 06): eerst een kort ontwerp ter besluit, op basis van de eisen uit fase 2 en 3 (besluit D9 in `docs/requirements/04-datamodel.md`). Ontwerp en besluiten W1–W6 vastgesteld in `docs/requirements/07-wedstrijden-en-trainingen.md`.
   - *Deel 1:* ✓ gebouwd: rechten per teamrol (W2), datamodel met row-level security, rekenregels in `packages/shared` (stand, speeltijd, samenvoegen W5), wedstrijden, selectie en opstelling, synchroniseren van gebeurtenissen, verslag, speeltijd over het seizoen en eigen soorten gebeurtenis.
   - *Deel 2:* ✓ gebouwd: trainingen uit de vaste trainingen (W6) en losse trainingen, afgelasten, onderdelen en oefeningenbibliotheek, aanwezigheid bij trainingen en wedstrijden (W3), speeltijd met trainingen, en W4 bij volledig verwijderen. Daarmee is stap 4 klaar. Volgende stap: 5.
5. **Beheermodule** in React, scherm voor scherm volgens `docs/ontwerp/`, met de componenten uit `docs/design-system/`. Ontwerp en besluiten V1–V5 vastgesteld in `docs/requirements/08-beheermodule.md`.
   - *Deel 1:* ✓ gebouwd: app-opbouw (beheerband, menubalk per recht, bovenbalk met contextwisselaar en seizoenkiezer, seizoenbanner), vaste componenten, S01–S05, S33–S35 en S21 Mijn profiel; platformbeheer heeft al een eigen band en menubalk. Lokaal bekijken: `db:voorbeeld` en daarna `db:demo` (inlogaccounts, zie README). Afwijkingen staan in `08-beheermodule.md` onder Keuzes bij de bouw.
   - *Deel 2:* ✓ gebouwd: S06 Overzicht met stippen in de menubalk, en Club met S07, S30, S31, S08, S26 en S27.
   - *Deel 3:* ✓ gebouwd: S09 Seizoenen (tijdlijn, einddatum wijzigen, activeren, verwijderen) en S10 de wizard Nieuw seizoen in vijf stappen.
   - *Deel 4:* ✓ gebouwd: S11 Teams (met archief), S12 Teamdetail (selectie, staf, trainingen, archiveren en herstellen), S13 Team toevoegen en bewerken, en S25 Spelers aan team toevoegen.
   - *Deel 5:* ✓ gebouwd: S14 Spelers (zoeken, filters, sorteren, actiebalk), S15 Spelerdetail, S16 Speler toevoegen en bewerken, S24 Meerdere spelers en S17 Importeren.
   - *Deel 6:* ✓ gebouwd: S18 Staf en Uitnodigingen (zoeken, filters, sorteren, e-mailadressen kopiëren, export), S19 Staflid, S20 Staf uitnodigen en S29 Staf voor een team; acties per stafrij in het teamdetail.
   - *Deel 7:* ✓ gebouwd: S22 Logboek (filters, detail, export, import ongedaan maken), S23 Privacyverzoeken (nieuw verzoek, inzage en export, afhandelen, anonimiseren of verwijderen met de naam overgetypt) en S32 Bewaartermijnen.
   - *Deel 8:* ✓ gebouwd: S28 Analyse (filterbalk die onthouden wordt, Bezetting met tegels, teamtabel en leeftijdsopbouw, Doorstroom met doorklikken naar spelers, export, de tabbladen van fase 2 en de slotpagina buiten de versie).
   - *Deel 9:* ✓ gebouwd: P01 Clubs (kerncijfers, actief en gearchiveerd, abonnement met uitzonderingen, archiveren en heractiveren, uitnodiging opnieuw versturen), P02 Club toevoegen en P03 KNVB-standaarden (concept voorbereiden, regels bewerken, publiceren). Daarmee is stap 5 klaar. Volgende stap: 6.
   - *Nog open:* gebruiksvoorwaarden en privacyverklaring in de app plaatsen, in fase 2 na de juridische toets (besluit J8). De verschillen tussen de teksten en de applicatie staan in `docs/juridisch/verschillen.md`; V3, V4, V5 en V11 zijn opgelost, de rest volgt na de pilot in fase 2 (besluit J7, `docs/backlog/fase-2.md`). (De eigen profielfoto staat sinds 21 december 2026 op Mijn profiel, S21; bij activeren (S02) verwijst de tekst daarnaar.)
   - *Website:* verwijderd op besluit van Martijn (23 december 2026). Het startadres `/` stuurt weer direct naar inloggen of de werkplek. De verwijderde website staat nog in de geschiedenis van de repo (pull request 64).
6. **Backlog en overdrachtsspecificatie**: epics en user stories met acceptatiecriteria, per story een verwijzing naar het scherm.
   - ✓ Klaar (20 december 2026), besluit V6: `docs/backlog/` met elf epics en 46 user stories voor fase 1, per story de status en verwijzingen naar ontwerp, code en tests, de Definition of Done, een voorstel voor de acceptatietest van Gate 1 en de lijst met open punten.
   - *Volgende:* de uitrol inrichten volgens `docs/uitrol.md` (deel A klaar; deel B: punten 1, 3, 4 en 5 gebouwd, punt 2 eigen domeinen volgt) en daarna de acceptatietest met De Waterkant. Een backlog voor fase 2 en 3 zodra de schermen van de coach-app zijn ontworpen.
7. **MCP-koppeling**, toegevoegd aan fase 1 op 23 december 2026: requirements en besluiten M1–M10 in `docs/requirements/10-ai-koppeling.md`; ontwerpen van S36 en S37 in `docs/ontwerp/schermen/ai-koppeling`.
   - *Deel 1:* ✓ gebouwd (23 december 2026): S36 met de clubsleutel, de MCP-server op `/mcp` met 13 leeshandelingen, logboek, signalen, e-mail en noodknop. Aan op test, uit in productie. Keuzes staan in hoofdstuk 11 van de requirements.
   - *Deel 2:* ✓ gebouwd (23 december 2026): niveau Lezen en bewerken, 17 wijzigende handelingen, voorstellen en S37. Migraties 0029 en 0030; grens voor directe wijzigingen in Terraform (`ai_direct_per_uur`, standaard 20).
   - *Acceptatietest:* ✓ op test uitgevoerd en akkoord (Martijn, 23 december 2026). Open blijft MCP-TEC-05, het antwoord na een stille periode: dat hangt aan `min_scale = 1` in productie (T11).
   - *Vooraf nodig voor echte gegevens:* de antwoorden van de jurist op vraag 22–24. Vraag 25 is beantwoord: één sleutel per club is akkoord. Tot dan alleen fictieve gegevens.

## Werkafspraken

- Schrijf in het Nederlands, direct en zonder omhaal.
- Leg alleen substantiële beslispunten voor, één voor één; technische keuzes met beperkte impact worden zelf genomen en vastgelegd (zie `docs/requirements/06-api.md`).
- Wijk niet af van de specificatie zonder het te melden; nieuwe keuzes eerst voorleggen en daarna vastleggen in de requirements.
- Geef na elke iteratie de link naar de laatste versie (pull request, document of scherm).
- Voorbeeldgetallen in ontwerpen en testdata komen van de fictieve club v.v. De Waterkant (320 spelers, 18 teams, 45 staf).
