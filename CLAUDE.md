# Werkinstructies voor deze repo

Lees bij de start van een sessie eerst `docs/overdracht.md`: stand van zaken, openstaande punten en de volgende stappen.

## Bronnen

- Requirements: `docs/requirements/` (01 algemeen, 02 fase 1 beheermodule, 03 technische basis T1–T10). Bron in claude.ai: https://claude.ai/artifact/3ho91k5NQNxdHuJ8SZzLJg
- Schermontwerpen fase 1: `docs/ontwerp/` (afbeeldingen en HTML per scherm, met S-nummers uit fase 1). Bron: https://claude.ai/artifact/Njtk7xr8FBPWdDPJoxSBXN
- Design system: `docs/design-system/` (tokens, componenten, logo, iconen, lettertypes).
- Wijk niet af van de specificatie zonder het te melden.

## Werkwijze

- Taal: code (namen, commentaar), documentatie en communicatie in het Nederlands, behalve vaste technische termen.
- Leg alleen substantiële beslispunten voor (specificatie, privacy of beveiliging, kosten, werking voor gebruikers), één voor één, zodat Martijn per punt kan besluiten; leg het besluit daarna vast in `docs/requirements/`. Technische keuzes met beperkte impact neem je zelf en vermeld je in de requirements of de pull request. Martijn is geen programmeur, wel technisch onderlegd.
- Geef na elke iteratie de link naar de laatste versie (pull request of bestand).
- Werk op een branch en via een pull request; `main` alleen via een pull request met geslaagde CI.

## Techniek

- Stack: TypeScript (strict), Fastify, Drizzle, PostgreSQL met row-level security per club, React met Vite. Hosting op Scaleway in nl-ams; alle infrastructuur via Terraform in `infra/terraform`.
- Gedeelde regels (validatie, types) staan in `packages/shared` en worden niet herhaald in API of front-end.
- Voor elke wijziging: `pnpm typecheck && pnpm test && pnpm build` moeten slagen; Terraform moet `terraform fmt` en `terraform validate` doorstaan.
- Geen geheimen in de repo; die staan in Scaleway Secret Manager of GitHub Secrets.
- Testdata en voorbeelden: de fictieve club v.v. De Waterkant (zie de ontwerpen); nooit echte persoonsgegevens.
