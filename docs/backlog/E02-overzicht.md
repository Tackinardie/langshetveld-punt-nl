# E02 Overzicht

Het startscherm van de beheermodule. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.3 (S06). Gebouwd in stap 3 (API `GET …/overzicht`) en stap 5 deel 2.

## US-02.01 Overzicht (S06)

Als clubbeheerder wil ik in één oogopslag zien of het seizoen goed is ingericht en met één tik bij wat aandacht nodig heeft. Als technisch coördinator wil ik hetzelfde voor mijn lichting(en), alleen lezen.

- Ontwerp: `s06/Overzicht-Waterkant.jpg`, `Overzicht-NieuweClub.jpg`, `Overzicht-AllesOpOrde.jpg`, `Overzicht-Voorbereiding.jpg`, `Overzicht-TC.jpg`, `Overzicht-Portret.jpg`
- Adres: `/beheer` · code `apps/web/src/beheer/overzicht/Overzicht.tsx`, API `apps/api/src/api/beheer.ts`
- Tests: `apps/api/src/api/overzicht.test.ts`, `apps/web/src/beheer/deel2.test.ts`
- Status: ✓

Acceptatiecriteria
- ✓ Na inloggen landt een clubbeheerder op Overzicht van het actieve seizoen.
- ✓ Welkomstchecklist bij een nieuwe club, inklapbaar en te verbergen.
- ✓ Vier kerncijfers; elke tegel en elk signaal opent de juiste gefilterde lijst met hetzelfde aantal.
- ✓ De twaalf signalen uit de specificatie, gegroepeerd, gesorteerd op ernst en aantal, maximaal acht groepen met "Toon alle signalen".
- ✓ Een signaal verdwijnt binnen 60 seconden nadat het is opgelost, of direct bij terugkeren (verversen elke minuut).
- ✓ Recente activiteit: de laatste 10 wijzigingen zonder inzage-acties, met "Alles in het logboek".
- ✓ Snel toevoegen met Speler, Team, Staf uitnodigen en Importeren.
- ✓ Een technisch coördinator ziet geen Snel toevoegen en geen bewaartermijn- of clubprofielsignalen.
- ✓ Toestanden nieuwe club, alles op orde, seizoen in voorbereiding (met Seizoen activeren), afgesloten seizoen, laden per blok en fout per blok.
- ✓ Stippen in de menubalk bij signalen met ernst Aandacht.
- ✓ Overzicht laadt binnen 2 seconden bij een club met 1.000 spelers: [gemeten](prestatiemetingen.md), 0,3 seconde en op een trage tablet 0,9 seconde.
