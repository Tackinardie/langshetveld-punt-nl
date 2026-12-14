# Datamodel

Besluiten over het datamodel van fase 1, genomen bij de bouw in Claude Code. Ze vullen het gegevenswoordenboek (fase 1, hoofdstuk 4) en de technische basis (T9, clubscheiding) aan. Waar een besluit afwijkt van of iets toevoegt aan de specificatie, staat dat in de kolom Gevolg.

## Besluiten

| Nr | Onderwerp | Besluit | Waarom | Gevolg |
| --- | --- | --- | --- | --- |
| D1 | Account en staflid | Eén **account** per persoon, platformbreed en zonder club: e-mailadres (inlognaam), naam, wachtwoord, tweestapsverificatie, telefoon, diploma's, profielfoto, platformbeheerder ja/nee. Per club een **staflid**: de koppeling van een account aan één club, met clubrol (en bereik), status en de rollen per team. Alle gegevens binnen een club verwijzen naar het staflid, nooit rechtstreeks naar het account | Past bij Mijn profiel (S21): één profiel voor alle clubs. Het staflid heeft een club\_id, zodat row-level security (T9) werkt; een club ziet alleen de accounts van haar eigen stafleden | Naam en foto wijzigen geldt in alle clubs, ook als de clubbeheerder de foto wijzigt (S19). Toegang intrekken of anonimiseren in de ene club raakt een andere club niet: het staflid wordt losgekoppeld en heet daarna "Voormalig staflid"; het account blijft bestaan zolang het bij een andere club hoort. Een staflid dat ook speelt, staat in fase 1 los als speler; koppelen kan in fase 4 |

Vastgesteld op 14 december 2026.
