# E09 Analyse

Analyse voor de technisch coördinator en de clubbeheerder. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.8 (S28). Gebouwd in stap 3 (API) en stap 5 deel 8. Ranglijst, Speeltijd, Aanwezigheid, Resultaten en Ontwikkeling vullen zich vanaf fase 2.

## US-09.01 Analyse: Bezetting en Doorstroom (S28)

Als technisch coördinator wil ik een hele lichting overzien zonder zelf een team te hebben.

- Ontwerp: `analyse/Analyse-Bezetting.jpg`, `Analyse-Doorstroom.jpg`, `Analyse-Fase2-Leeg.jpg`, `Analyse-Ranglijst.jpg` (fase 2), `Versie-NietInDezeVersie.jpg`
- Adres: `/beheer/analyse`, `/beheer/analyse/:tab` · code `apps/web/src/beheer/analyse/`, API `apps/api/src/api/club/` en `analyserapport.ts`
- Tests: `apps/api/src/api/analyse.test.ts`, `apps/web/src/beheer/deel8.test.ts`
- Status: ◐

Acceptatiecriteria
- ✓ Filterbalk met lichting, seizoen, categorie en team; filters worden per gebruiker onthouden.
- ✓ Bezetting: vier tegels, sorteerbare teamtabel (opent S12) en leeftijdsopbouw met jongens, meisjes en onbekend; een staaf toont de spelers.
- ✓ Doorstroom per geboortejaar met totaal en percentage behouden; een getal toont de spelers; zonder vorig seizoen de melding.
- ✓ De vijf tabbladen van fase 2 tonen "Beschikbaar zodra de coach-app in gebruik is".
- ✓ Exporteren van het actieve tabblad als PDF of CSV, binnen het bereik.
- ✓ Een technisch coördinator ziet nooit gegevens buiten de eigen lichting(en), ook niet via filters, doorklikken of export.
- ✓ Buiten de versie de pagina "Niet in deze versie" (nooit Geen toegang).
- ✓ Bij een seizoen in voorbereiding een kader "Voorlopige cijfers"; uitleg bij de kolomkoppen.
- ◐ Exporteren is één knop met een menu; de slotpagina heeft geen contactknop en geen versievergelijking.
- ◐ In Doorstroom heet de derde tegel "Naar andere lichting" (de API geeft niet mee welke).
- ○ Fase 2: Ranglijst, Speeltijd, Aanwezigheid, Resultaten, Ontwikkeling en de melding "Te weinig gegevens".
