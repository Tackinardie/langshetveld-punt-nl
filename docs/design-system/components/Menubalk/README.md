# Menubalk

De menubalk is de vaste verticale navigatie links in de beheermodule, 104 px breed, met de acht hoofdmenu's en onderaan twee vaste items.

## Opbouw
- Hoofdmenu's in vaste volgorde: 01 Overzicht, 02 Spelers, 03 Teams, 04 Analyse, 05 Seizoenen, 06 Staf, 07 Club, 08 Privacy en logboek. Per item een Tabler-icoon van 24 px met het label eronder in IBM Plex Mono.
- Onderaan, na een scheidingslijn: **Naar coach-app** (alleen voor wie ook een teamrol heeft) en **Profiel**.
- Achtergrond kleur-2, tekst op-kleur-2. Actief item: vlak in kleur-1 met op-kleur-1 en het gevulde icoon (of lijndikte 2 als Tabler geen gevulde variant heeft).

## Extra's
- **Teller** (`lhv-menubalk__teller`): aantal openstaande zaken, bijv. 5 uitnodigingen bij Staf. Kleur-3 met op-kleur-3.
- **Signaalstip** (`lhv-stip`): er is iets dat aandacht vraagt (zie Overzicht).
- **Niet in deze versie** (`--slot`): het item is gedimd met een slot-icoon; tikken opent de uitleg (component Niet in deze versie).

## Regels
- Een rol ziet alleen de menu's waarvoor hij rechten heeft; verborgen items laten geen gat.
- Labels nooit afkorten tot alleen een icoon.
- Platformbeheer heeft een eigen menubalk met Clubs, KNVB-standaarden en Profiel (BEH-ID-10).
