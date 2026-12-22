# Juridische teksten (concept)

**Status: concept van 22 december 2026, niet juridisch getoetst.** Deze teksten zijn geen juridisch advies, staan niet in de app en mogen nog niet met een club worden gesloten. Invullen, de toets door een jurist en plaatsing volgen in [fase 2](../backlog/fase-2.md) (besluit J8).

| Document | Voor wie | Wat |
| --- | --- | --- |
| [Gebruiksvoorwaarden](gebruiksvoorwaarden.md) | iedereen met een account | regels voor het gebruik; hiermee gaat een staflid akkoord bij activeren (S02) |
| [Clubovereenkomst](clubovereenkomst.md) | de club als klant | versie, looptijd, prijs, opzeggen, aansprakelijkheid |
| [Verwerkersovereenkomst](verwerkersovereenkomst.md) | de club als klant | bijlage bij de clubovereenkomst (AVG art. 28, NFR-PRV-04) |
| [Privacyverklaring](privacyverklaring.md) | gebruikers, contactpersonen van clubs, spelers en ouders | wat langshetveld.nl zelf verwerkt, en wat namens de club |
| [Verschillen met de applicatie](verschillen.md) | Martijn en de bouw | waar tekst, eisen en werking uiteenlopen |
| [Vragen voor de jurist](vragen-jurist.md) | de jurist | wat getoetst of besloten moet worden |

De besluiten J1–J8 achter de teksten staan in [09-juridische-teksten.md](../requirements/09-juridische-teksten.md).

## Hoe je de teksten leest

- `[IN TE VULLEN: …]` is een gegeven dat ontbreekt. Er is niets verzonnen.
- `[JURIST: …]` is een keuze of formulering die de jurist moet bevestigen.
- `[NOG NIET WAAR: V…]` markeert een zin die de applicatie nu nog niet waarmaakt. Het nummer verwijst naar [verschillen.md](verschillen.md). Zo'n zin mag pas worden gepubliceerd als het punt is opgelost, of moet worden aangepast.

## Bronnen

De teksten zijn gecontroleerd tegen het databaseschema, de API, de nachtelijke taak en `infra/terraform` in de repo op 22 december 2026. De instellingen in de Scaleway-console zelf zijn niet bekeken. Over leveranciers:

- mijn.host: [Trust-pagina](https://mijn.host/trust) (subverwerkers bijgewerkt oktober 2026), [privacyverklaring](https://mijn.host/privacy-policy) en [algemene voorwaarden](https://mijn.host/algemene-voorwaarden).
- Scaleway: de site weigert automatisch lezen. Wat hierover in de documenten staat, komt uit zoekresultaten op de documentatie van Scaleway en de [Terraform-provider](https://github.com/scaleway/terraform-provider-scaleway). Controleer het bij de [lijst van subverwerkers](https://www.scaleway.com/en/subprocessorlist/) en in de console.
