# Werkinstructies voor deze repo

- Taal: code (namen, commentaar) en documentatie in het Nederlands, behalve vaste technische termen.
- De specificatie staat in het requirementsdocument (tabbladen Algemeen, Fase 1 en Technische basis) en de schermontwerpen; zie README. Wijk daar niet van af zonder het te melden.
- Stack: TypeScript (strict), Fastify, Drizzle, PostgreSQL met row-level security per club, React met Vite. Hosting op Scaleway in nl-ams; alle infrastructuur via Terraform in `infra/terraform`.
- Voor elke wijziging: `pnpm typecheck && pnpm test && pnpm build` moeten slagen; Terraform moet `terraform fmt` en `terraform validate` doorstaan.
- Geen geheimen in de repo; die staan in Scaleway Secret Manager of GitHub Secrets.
