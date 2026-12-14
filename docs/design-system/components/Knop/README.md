# Knop

Knoppen starten één handeling; per scherm is er precies één primaire knop, rechtsboven in het inhoudsgebied.

## Soorten
- **Primair** (`lhv-knop lhv-knop--primair`): de hoofdactie van het scherm, bijv. "Team toevoegen". Beheer: kleur-1 met op-kleur-1. Coach-app: kleur-3 met op-kleur-3.
- **Primair met keuzemenu** (`lhv-knop__splits` met chevron): als één hoofdactie meerdere routes heeft, bijv. "Speler toevoegen ▾" (formulier, snelle rijen, bestaande speler zoeken).
- **Secundair** (`--secundair`): alternatieven naast de primaire knop, zoals Annuleren. Rand lijn-sterk.
- **Tekst** (`--tekst`): kleine acties in een balk, zoals "Wis filters".
- **Gevaar** (`--gevaar`): archiveren, intrekken, anonimiseren. Altijd gevolgd door een bevestigingsvenster.
- **Klein** (`--klein`, 36 px): alleen in tabelrijen en tellers, nooit als enige doel op een tablet.

## Regels
- Minimaal 48 px hoog (token aanraakdoel). Knoptekst in Barlow 600, 16 px, gewone hoofd- en kleine letters, als werkwoord: "Opslaan", "Team aanmaken".
- Icoon links van de tekst (Tabler, 20 px, lijndikte 1,5). Alleen-icoonknoppen alleen voor sluiten, meer en zoeken, met tooltip en toegankelijke naam.
- Uitgeschakeld: vlak-laag met inkt-zacht; zeg in de hulptekst waarom.
- De consument levert de tekst, het icoon en de handeling; de kleur komt uit de club.
