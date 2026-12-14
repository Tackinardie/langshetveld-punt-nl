# langshetveld.nl

Het design system van langshetveld.nl: het platform waarmee coaches en trainers in het amateurvoetbal vastleggen wat er tijdens wedstrijden en trainingen gebeurt. Dit systeem is de basis voor alle schermen van de beheermodule (fase 1) en de coach-app (fase 2 en 3). De bron is het requirementsdocument van langshetveld.nl, tabblad Fase 1, hoofdstuk 2 (Ontwerpuitgangspunten).

## Eén product, twee werkplekken

langshetveld.nl heeft twee werkplekken die je altijd uit elkaar houdt, zonder te lezen:

| | Beheermodule | Coach-app |
|---|---|---|
| Thema | `beheer`: altijd licht, papier `vlak-basis` met inkt | `coach`: altijd donker, inkt als ondergrond |
| Voor | Clubbeheerder en technisch coördinator | Coach, trainer, assistent en teammanager |
| Apparaat | Tablet (1180 × 820) en computer (1440 × 900) | Tablet en telefoon |
| Markering | Beheerband van 32 px in kleur-2, menubalk links | Geen band; tegels, kaarten en het veld |
| Opbouw | Lijsten, tabellen, formulieren; zakelijk en compact | Kaarten, veld en tegels; visueel en ruim (EA FC-achtig, eigen ontwerp) |
| Actiekleur | kleur-1 | kleur-3 |

Lettertypes, iconen, clubkleuren en basiscomponenten zijn gedeeld. Zet `data-theme="coach"` op een element om het donkere thema te gebruiken; zonder thema geldt `beheer`.

## Logo

Het logo is een **woordmerk** met een **beeldmerk**. Het beeldmerk is een veld van bovenaf met een dikke lijn langs de zijkant: de plek waar de coach staat, langs het veld.

- Woordmerk: LANGS en VELD in Barlow Condensed 800, HET in 600 en iets zachter, `.nl` in IBM Plex Mono. Alles als paden, dus onafhankelijk van geïnstalleerde lettertypes.
- `logo-licht` op lichte vlakken (inkt met grasgroene lijn), `logo-donker` op donkere vlakken (papier met limoen lijn).
- App-icoon voor de PWA: grasgroen vlak met het beeldmerk in papier en limoen, maskeerbaar (beeldmerk binnen 60% van het vlak). Ook als donkere variant.
- Waar: inlogscherm, e-mails, beginscherm van tablet en telefoon. In de beheermodule en de coach-app staat het **clublogo** voorop; het logo van langshetveld.nl staat daar niet in de bovenbalk.
- Vrije ruimte rond het logo: minimaal de hoogte van de lijn onder het veld × 2. Nooit vervormen, roteren of in clubkleuren zetten.

## Kleur

Achtergrond, tekst en status zijn vast. Alleen de drie clubkleuren zijn per club in te stellen.

- **Vlakken**: `vlak-basis` (pagina), `vlak-hoog` (velden, kaarten, panelen), `vlak-laag` (banners, avatars, skeleton).
- **Tekst**: `inkt` en `inkt-zacht`. Beide halen minimaal 4,7:1 op alle vlakken van hun thema.
- **Lijnen**: `lijn` voor scheidingen van 1 px (decoratief), `lijn-sterk` voor randen van velden en secundaire knoppen (minimaal 3,4:1).
- **Status** (vast): `succes` #1DB954, `aandacht` #F29D38, `fout` #E5392E. Als vlak of stip met inkt erop. Voor tekst en iconen op papier zijn ze te licht; gebruik dan `succes-tekst`, `aandacht-tekst` en `fout-tekst`. Let op: op het vlak `fout` haalt geen enkele tekstkleur 4,5:1 (inkt 4,3:1), dus zet nooit kleine tekst op een rood vlak.
- **Focus**: `focus`, een rand van 2 px met 2 px afstand.

### Clubkleuren

| Token | Rol | Standaard | De Waterkant |
|---|---|---|---|
| `kleur-1` | Primair: primaire knop (beheer), actief menu-item, geselecteerd tabblad, accentwoord | Inkt #222225 | Blauw #1E4FA0 |
| `kleur-2` | Secundair: menubalk, beheerband, kopblokken, spelerskaarten | Grasgroen #1F6B3A | Donkerblauw #0E2350 |
| `kleur-3` | Accent: badges, tellers, kerncijfers, grafieken; actiekleur in de coach-app | Limoen #C8F03C | Geel #F2C230 |

- Een club overschrijft alleen `kleur-1..3` en `op-kleur-1..3`. De tekstkleur erop (`op-kleur-n`) kiest het systeem: donker #161618 of licht #EDEEF1, welke het meeste contrast geeft. De club kan die niet instellen.
- Haalt tekst op een clubkleur geen 4,5:1, dan gebruikt het systeem die kleur alleen voor lijnen en markeringen.
- In ontwerpen: zet `data-club="waterkant"` op een element om de voorbeeldclub te tonen. **Lever elk scherm in twee varianten: standaardpalet en De Waterkant.**
- In de coach-app is `kleur-1` met het standaardpalet (inkt) onzichtbaar op de donkere ondergrond; daarom is daar `kleur-3` de actiekleur.

## Typografie

Drie lettertypes, alle drie met open licentie (SIL OFL), als bestanden in `fonts/`:

- **Barlow Condensed** (600, 800): koppen, paginatitels, kerncijfers, teamnamen, rugnummers. Altijd HOOFDLETTERS. Nooit voor lopende tekst of formulieren.
- **Barlow** (400, 500, 600): alle lopende tekst, velden, knoppen. 16–17 px.
- **IBM Plex Mono** (400, 500): labels en metadata in HOOFDLETTERS met letterafstand 0,08 em: navigatie, kolomkoppen, statuslabels, tabbladen, schermcodes, stapnummers en rugnummers in tabellen.

Waarom deze drie: Barlow Condensed geeft de smalle, sportieve koppen van een stadionbord en een voetbalgame en blijft leesbaar op 24 px; Barlow is dezelfde familie, dus koppen en tekst passen zonder botsing bij elkaar; IBM Plex Mono geeft het redactionele, technische randje van de inspiratiebron (miguelrecio.es) en houdt cijfers netjes onder elkaar.

Stijlen: `titel-xl` 64/60 (paginatitel), `titel-l` 48/46 (portret, teamnaam), `titel-m` 32 (paneel, venster), `titel-s` 24 (sectie), `kerncijfer` 56, `koplabel` 18; `tekst-l` 17/26, `tekst` 16/24, `tekst-sterk`, `knoptekst`, `tekst-klein` 14/20 (nooit kleiner), `veldlabel`; `label` 12, `label-l` 13, `nummer` 13.

## Vorm, lijn en ruimte

- Hoeken 0–4 px: `hoek-0` vlakken en banden, `hoek-1` knoppen, velden en kaarten, `hoek-2` vensters en toasts. Rond (`hoek-rond`) alleen voor avatars en de signaalstip.
- Scheiding met lijnen van 1 px, **nooit schaduwen of kleurverlopen**. Uitzondering: de schuine snijlijn in kopblokken van de coach-app (LF-06).
- Raster van 4 px: `ruimte-1` 4 tot `ruimte-8` 64. Marge van het inhoudsgebied: `ruimte-6` op tablet, `ruimte-7` op computer.
- Vaste maten: beheerband 32, bovenbalk 64, menubalk 104, aanraakdoel 48, formulier 640, inhoud 1280.
- Beweging: 200–300 ms, wissel tussen werkplekken maximaal 400 ms; volg altijd "beperk beweging".

## Iconen

[Tabler Icons](https://tabler.io/icons) (MIT), lijniconen met lijndikte 1,5. 24 px in de menubalk, 20 px in knoppen en lijsten, 16 px in labels. Het actieve menu-item krijgt de gevulde variant of lijndikte 2. Iconen staan nooit zonder tekst, behalve sluiten, meer en zoeken (met tooltip en toegankelijke naam). Menu: home, users, shirt-sport, chart-bar, calendar, user-star, shield, lock, ball-football, user-circle.

## Beeld

Foto's van spelers alleen met toestemming en van staf altijd in zwart-wit. Zonder foto: initialen op `vlak-laag`. Illustraties zijn lijntekeningen van het veld in `lijn-sterk` met de lijn langs het veld in `kleur-3`. Nooit foto's van echte personen in ontwerpen.

## Tekst en toon

Nederlands, informeel ("je"), kort, zonder jargon. Vaste termen: club, seizoen, team, speler, staf, coach, clubbeheerder, archiveren (niet verwijderen), beheermodule, coach-app, Overzicht, logboek, leeftijdscategorie (JO11), leeftijdsklasse (O11), lichting. Knoppen zijn werkwoorden ("Team toevoegen"). Lege staten zeggen in één zin wat je nu kunt doen.

## Componenten

Klaar in deze versie: Knop, Beheerband, Menubalk, Bovenbalk, Paginakop (met tabbladen), Statuslabel (met signaalstip), Formulierveld (tekst, keuzelijst, datum, schakelaar), Tabel (met lijstitem en avatar), Melding (toast en banner), Lege staat, Stappenwizard, Spelerskaart (coach-app) en Niet in deze versie. Alle stijlen staan in `components/bundle.css` met de prefix `lhv-`; zet `class="lhv"` op de wortel van een scherm.

Nog te maken (fase 1, 2.3): zoekveld met filterknoppen, detailpaneel en paneel van rechts, bevestigingsvenster, invoertabel (S24, S29), uitnodigingsstatus, kleur- en bestandsveld, staafdiagram (Analyse) en skeleton.

## Voor elk ontwerp

1. Begin met de beheerband, bovenbalk en menubalk (beheer) of de donkere tegelopbouw (coach-app).
2. Gebruik voorbeelddata van v.v. De Waterkant uit Riverdam: seizoen 2026-2027, 18 teams, ongeveer 320 spelers, 45 stafleden, clubbeheerder Kees Bakker. Verzonnen namen.
3. Ontwerp alle verplichte toestanden: gevuld, leeg, laden, fout, geen rechten (en Niet in deze versie waar het past), bevestiging, onopgeslagen wijzigingen.
4. Lever het standaardpalet en De Waterkant.
