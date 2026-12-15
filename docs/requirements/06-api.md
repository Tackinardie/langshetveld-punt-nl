# API per onderdeel

Besluiten over de API van fase 1 (stap 3 van het bouwplan), genomen bij de bouw in Claude Code. Ze vullen hoofdstuk 5 (rechtenmatrix) en hoofdstuk 8 (back-end en API) van fase 1 aan. Waar een besluit afwijkt van of iets toevoegt aan de specificatie, staat dat in de kolom Gevolg.

## Besluiten

| Nr | Onderwerp | Besluit | Waarom | Gevolg |
| --- | --- | --- | --- | --- |
| B1 | Volgorde en opdeling | Eén pull request per onderdeel, in de volgorde waarin ze op elkaar steunen: (1) fundament (rechtencontrole API-01, versiecontrole en functielijst API-08, foutstructuur API-05, OpenAPI API-06, logboek API-02, seizoenkeuze) met Club (S07, S30 zonder logo-upload, S31, S08, S26, S27); (2) Seizoenen (S09, S10); (3) Teams (S11, S12, S13, S25); (4) Spelers (S14, S15, S16, S24, daarna S17); (5) Staf (S18, S19, S20, S29, met E01 en E02); (6) Privacy en logboek (S22, S23, S32); (7) Analyse (S28); (8) Overzicht (S06); (9) Platformbeheer (P01, P02, P03) | Overzicht bestaat uit kerncijfers, signalen en de checklist van alle andere onderdelen; elk onderdeel bouwt en test op wat er al ligt; een pull request blijft te beoordelen | Wijkt af van de menuvolgorde in de overdracht: Overzicht komt na Analyse |
