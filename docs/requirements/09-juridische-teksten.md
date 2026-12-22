# Juridische teksten

Besluiten bij de concepten voor de gebruiksvoorwaarden, clubovereenkomst, privacyverklaring en verwerkersovereenkomst (NFR-PRV-04), door Martijn genomen op 22 december 2026. De concepten staan in [docs/juridisch](../juridisch/README.md) en worden pas in de app geplaatst na de toets door een jurist.

| Nr | Onderwerp | Besluit | Waarom | Gevolg |
| --- | --- | --- | --- | --- |
| J1 | Verantwoordelijk voor accounts | langshetveld.nl is zelf verwerkingsverantwoordelijke voor account, inloggen en beveiliging. Voor alles binnen een club (spelers, teams, rollen, uitnodigingen, logboek) is de club verantwoordelijk en langshetveld.nl verwerker | Eén account geldt voor meer clubs (D1) en het platform bepaalt de beveiliging (A1–A8) | Aanvulling op NFR-PRV-04. Verzoeken over het account handelt langshetveld.nl zelf af |
| J2 | Einde van het contract | De club kan 90 dagen gegevens opvragen of terugkomen; daarna worden alle gegevens van de club verwijderd, en hoogstens 30 dagen later ook uit de back-ups | Genoeg tijd voor een vrijwillig bestuur, zonder onbeperkt bewaren | Nog te bouwen in fase 2 (J7): export en verwijderen van een hele club |
| J3 | Accounts zonder rol | Een account zonder rol bij een club wordt na 12 maanden verwijderd; bij de club heet de persoon dan "Voormalig staflid" | Een trainer kan een seizoen overslaan; de AVG vraagt een bewaartermijn | Nog te bouwen in fase 2 (J7), in de nachtelijke taak |
| J4 | Melden van een datalek | Aan de club zonder onredelijke vertraging, uiterlijk 48 uur na ontdekking | De club houdt tijd voor haar eigen meldplicht; haalbaar voor een kleine organisatie | Vraagt een vervanger bij afwezigheid en een vaste werkwijze |
| J5 | Opzet van de voorwaarden | Twee losse documenten: gebruiksvoorwaarden voor iedereen met een account, en een clubovereenkomst voor de club als klant | Een vrijwillige trainer sluit geen contract over prijs en aansprakelijkheid | Eén document meer dan open punt 3 noemde. De clubovereenkomst wordt buiten de app gesloten |
| J6 | Minimumleeftijd staf | Een account als staflid is alleen voor personen van 18 jaar of ouder | Staf ziet namen, geboortejaren en blessurestatus van jeugdspelers | De app vraagt geen leeftijd; de club bewaakt dit. Assistenten van 16 en 17 jaar werken zonder account |
| J7 | Open verschillen | V3, V4, V5 en V11 zijn opgelost in fase 1. De andere veertien punten volgen na de pilot, als onderdeel van fase 2 ([lijst](../backlog/fase-2.md)) | Eerst de pilot; besluit van Martijn | Teksten voor de pilot mogen deze punten niet beloven. Tijdens de pilot wijkt de app onder meer af van NFR-SEC-02 (versleuteling van opgeslagen gegevens) en NFR-PRV-03 (toestemming van ouders) |
| J8 | Afronden van de teksten | Bedrijfsgegevens invullen, het gesprek met de jurist en plaatsing in de app schuiven naar fase 2 | Eerst de pilot; besluit van Martijn | Het punt "Verwerkersovereenkomst en privacyverklaring zijn beschikbaar" uit de Definition of Done van fase 1 (NFR-PRV-04) vervalt voor fase 1: er zijn alleen concepten. Zonder gesloten verwerkersovereenkomst mag een club geen echte persoonsgegevens laten verwerken (AVG art. 28); de pilot werkt daarom alleen met fictieve spelersgegevens (bevestigd door Martijn) |

## Keuzes bij het oplossen van de verschillen

- V3: het IP-adres blijft in de technische logs staan, omdat het nodig is om misbruik te onderzoeken. Zoektermen, ingevoerde waarden en e-mailadressen niet.
- V4: het overzicht van een staflid bevat alleen wat onder de club valt. Sessies, inlogpogingen en akkoord horen bij langshetveld.nl (J1), dus een clubbeheerder ziet die niet.
- V5: "geblesseerd" wordt bij anonimiseren "afgemeld" en verdwijnt niet, zodat de aanwezigheidscijfers van het team blijven kloppen.
- V11: biedt de mailserver geen TLS aan, dan blijft de mail in de wachtrij en vervalt hij na 24 uur, zoals bij elke storing.
