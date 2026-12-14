# Authenticatie

Besluiten over authenticatie in fase 1 (stap 2 van de bouw), genomen bij de bouw in Claude Code. Ze vullen de technische basis (T2) en de schermen S01–S05, S21, S33–S35 en de e-mails E01–E05 aan. Waar een besluit afwijkt van of iets toevoegt aan de specificatie, staat dat in de kolom Gevolg.

## Besluiten

| Nr | Onderwerp | Besluit | Waarom | Gevolg |
| --- | --- | --- | --- | --- |
| A1 | Omvang van stap 2 | Stap 2 levert de database en de API, zonder schermen: rechten en databasefuncties voor de tabellen sessie, vertrouwd\_apparaat, herstelcode, account\_token en inlogpoging; API-routes voor uitnodiging openen en activeren (S02/S03), inloggen met oplopende wachttijd (S01), tweestapscode en herstelcode (S34/S35), apparaat 30 dagen onthouden, wachtwoord vergeten (S33), contextkeuze (S05), uitloggen en overal uitloggen (S21) en e-mailadres bevestigen (E04), met de bijbehorende logboekregels; de e-mails E01–E05 als sjablonen volgens de ontwerpen; tests tegen de echte database. De schermen S01–S05 en S33–S35 komen in stap 5 (beheermodule) | De schermen hangen af van componenten uit het design system die in stap 5 worden opgezet; zo wordt die basis niet twee keer gebouwd. De hele stroom is in stap 2 via de API te testen | Geen afwijking van de specificatie; alleen de volgorde van bouwen |
| A2 | Sessies | Na inloggen krijgt de browser een willekeurige sessiesleutel (256 bits) in een cookie met `HttpOnly`, `Secure`, `SameSite=Lax` en het voorvoegsel `__Host-`. De database bewaart alleen een hash van de sleutel in `sessie`, met apparaat, IP-adres, laatst gebruikt en verloopt op. Elk verzoek controleert de sessie in de database. De sessie verloopt na een periode zonder gebruik (A3); bij gebruik schuift de vervaldatum op; na inloggen en na de tweestapscode komt er altijd een nieuwe sleutel. Geen JWT | Intrekken werkt direct (uitloggen, overal uitloggen, nieuw wachtwoord, rollen intrekken, S19); geen token dat een script in de browser kan lezen; één mechanisme voor de beheermodule en de PWA, die allebei in de browser draaien | Correctie op fase 1, Sessie en account: "Tokens met korte levensduur en vernieuwing" wordt een sessiesleutel die verloopt bij geen gebruik en bij inloggen wordt vernieuwd; het doel (kort geldig, intrekbaar) blijft gelijk |

Vastgesteld op 14 december 2026.
