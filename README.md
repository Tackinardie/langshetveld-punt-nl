# langshetveld.nl

Platform voor coaches, trainers en clubbeheerders in het amateurvoetbal: teams, spelers, staf, trainingen en wedstrijden registreren en analyseren.

- Stand van zaken en volgende stappen: [docs/overdracht.md](docs/overdracht.md)
- Requirements: [docs/requirements](docs/requirements) (bron: https://claude.ai/artifact/3ho91k5NQNxdHuJ8SZzLJg)
- Schermontwerpen fase 1: [docs/ontwerp](docs/ontwerp) (bron: https://claude.ai/artifact/Njtk7xr8FBPWdDPJoxSBXN)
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

## Omgevingen en uitrol

| Omgeving | Scaleway-project | Wanneer |
|---|---|---|
| test | `langshetveld-test` | elke merge naar `main` |
| prod | `langshetveld-prod` | elke release-tag (`v1.2.3`) |

De workflow `Uitrol` doet niets zolang de repo-variabele `UITROL_AAN` niet op `true` staat. Eerst eenmalig inrichten:

1. **State-bucket.** Maak in Scaleway (regio Amsterdam) een bucket `langshetveld-tfstate` voor de Terraform-state, met versiebeheer aan. Eén bucket voor beide omgevingen is genoeg; de state staat per omgeving onder een eigen pad.
2. **API-sleutels.** Maak in Scaleway IAM per project een applicatie (`github-uitrol-test`, `github-uitrol-prod`) met een beleid dat alleen rechten geeft op dat project, plus lees- en schrijfrechten op de state-bucket. Maak voor elke applicatie een API-sleutel.
3. **GitHub-omgevingen.** Maak onder Settings › Environments de omgevingen `test` en `prod`. Zet per omgeving de secrets `SCW_ACCESS_KEY` en `SCW_SECRET_KEY` en de variabele `SCW_PROJECT_ID`. Geef `prod` een verplichte goedkeuring.
4. **Aanzetten.** Zet onder Settings › Variables de repo-variabele `UITROL_AAN` op `true`.

Handmatig plannen of uitrollen kan ook:

```bash
cd infra/terraform
terraform init -backend-config=omgevingen/test.backend.hcl
terraform plan -var-file=omgevingen/test.tfvars -var project_id=<id van langshetveld-test>
```

## Werkafspraken

- `main` is beschermd: alleen via een pull request met geslaagde CI.
- Gedeelde regels (zoals de minimale wachtwoordlengte) staan in `packages/shared` en worden niet in API of front-end herhaald.
- Gegevens van clubs worden in de database gescheiden met row-level security (T9). Een query zonder clubcontext is een fout.
