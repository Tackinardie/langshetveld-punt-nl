# E10 Platformbeheer

Clubs, abonnementen en KNVB-standaarden voor de platformbeheerder. Specificatie: `02-fase-1-back-end-en-beheer.md` 7.2 (P01, P02, P03) en 4.12. Gebouwd in stap 3 (API) en stap 5 deel 9.

Gemeenschappelijk: code `apps/web/src/platform/`, API `apps/api/src/api/platform/`; tests `apps/api/src/api/platform.test.ts`, `apps/web/src/platform/deel9.test.ts`.

## US-10.01 Clubs en abonnement (P01)

Als platformbeheerder wil ik alle clubs op het platform overzien en hun abonnement beheren, zonder clubgegevens te zien.

- Ontwerp: `platform/Platform-Clubs.jpg`, `Platform-Abonnement.jpg`
- Adres: `/platform`, `/platform/gearchiveerd` · code `Clubs.tsx`
- Status: ◐

Acceptatiecriteria
- ✓ Vier kerncijfers; tabbladen Actief en Gearchiveerd met tellers.
- ✓ Tabel met status (Uitgenodigd, Actief, Gearchiveerd), versie en abonnement, teams en gebruikers, aangemaakt en clubbeheerder.
- ✓ Archiveren en heractiveren met verplichte reden; uitnodiging opnieuw versturen.
- ✓ E-mailadres van een clubbeheerder die nog niet is geactiveerd wijzigen, met reden; nieuwe uitnodiging, de oude link vervalt (B13).
- ✓ Zijpaneel Abonnement: versie, status, einddatum, uitzonderingen per functie (Volgens versie, Aan, Uit), notitie en verplichte reden (in het logboek).
- ✓ De platformbeheerder ziet geen spelersgegevens, alleen aantallen.
- ◐ De ingangsdatum is alleen te zien; de tegel Uitnodigingen toont geen verzenddatum.

## US-10.02 Club aanmaken (P02)

Als platformbeheerder wil ik een nieuwe club op het platform zetten en de eerste clubbeheerder uitnodigen.

- Ontwerp: `platform/Platform-ClubAanmaken.jpg` · code `Clubs.tsx`
- Status: ◐

Acceptatiecriteria
- ✓ Paneel met Club, Eerste clubbeheerder en Abonnement (standaard Topklasse en Pilot).
- ✓ De clubnaam is uniek; een bestaande naam geeft een melding bij het veld.
- ✓ De uitnodiging volgt flow 6.2 met de rol clubbeheerder.
- ✓ Het lopende seizoen wordt aangemaakt, actief, met de spelvormen van de geldende KNVB-standaard.
- ◐ Aparte velden voor voornaam en achternaam; de ingangsdatum is vandaag en niet te kiezen.

## US-10.03 KNVB-standaarden (P03)

Als platformbeheerder wil ik per seizoen de standaardtabel met spelvormen bijhouden die clubs als basis krijgen.

- Ontwerp: `platform/Platform-KNVB.jpg` · adres `/platform/knvb` · code `Knvb.tsx`
- Status: ✓

Acceptatiecriteria
- ✓ Seizoenkeuze met status concept of gepubliceerd; per regel een bronlink.
- ✓ Nieuwe seizoensversie als kopie van de vorige; regels wijzigen, toevoegen en verwijderen; concept verwijderen.
- ✓ Gewijzigde regels gemarkeerd met de oude waarde doorgestreept.
- ✓ Na publiceren krijgen nieuwe clubs deze waarden en zien bestaande clubs de banner in S26; clubwaarden worden nooit overschreven.
