# Verschillen tussen teksten, eisen en applicatie

Stand van 24 december 2026, op basis van de code en `infra/terraform`. De nummers V1–V18 komen terug in de concepten. Opgeloste punten staan onderaan.

**Besluit J7 (22 december 2026):** de open punten worden na de pilot opgelost, als onderdeel van [fase 2](../backlog/fase-2.md). Het advies was om groep A op te lossen vóór er echte gegevens van een club in staan; die indeling blijft staan als volgorde van belang. Tot die tijd mogen de teksten deze punten niet beloven.

## A. Fase 2, eerst

| Nr | Verschil | Waar | Voorstel |
| --- | --- | --- | --- |
| V1 | **Opgeslagen gegevens zijn nog niet volledig versleuteld.** NFR-SEC-02 vraagt het. De database en de buckets staan nu versleuteld in Terraform, maar dat is nog niet uitgerold. De dagelijkse back-ups zijn bij het huidige opslagtype (lokale schijf) logische back-ups, en [die versleutelt Scaleway niet](https://www.scaleway.com/en/docs/managed-databases-for-postgresql-and-mysql/api-cli/setting-up-encryption-at-rest/). Bij Block Storage zijn het snapshots, en die zijn wel versleuteld | `infra/terraform/main.tf` | Opslagtype kiezen (besluit van Martijn), uitrollen en controleren. State-bucket met de hand versleutelen (`docs/uitrol.md`, A2). Bestanden van vóór de wijziging blijven onversleuteld: op test zijn die fictief, productie begint leeg |
| V2 | **De regio van de back-ups is nog niet bevestigd.** `backup_same_region = true` staat nu in Terraform, maar is nog niet uitgerold. Zonder die instelling mag Scaleway logische back-ups buiten Amsterdam bewaren | `infra/terraform/main.tf` | Uitrollen en in de console controleren |
| V6 | **Een club kan niet worden geëxporteerd of verwijderd.** Alleen archiveren bestaat; gegevens blijven dan onbeperkt staan, al loopt het anonimiseren van vertrokken spelers door (J2) | `api/platform/index.ts` | Export en verwijderen van een club bouwen, met bevestiging en termijn van 90 dagen |
| V8 | **Niet vastgelegd dat een ouder toestemming gaf.** De app bewaart ja of nee, datum en het staflid. NFR-PRV-03 vraagt toestemming van ouders onder 16 jaar | `db/schema/spelers.ts`, S16 | Vastleggen wie toestemming gaf (speler of ouder) en bij jonge spelers een duidelijke tekst tonen |
| V9 | **Akkoord is niet goed aantoonbaar.** Alleen het moment wordt bewaard, niet de versie. De app vraagt akkoord op de privacyverklaring, terwijl die alleen informeert. Er is geen nieuwe vraag bij een nieuwe versie. Accounts die al zijn geactiveerd, accepteerden een lege pagina; de eerste platformbeheerder kreeg geen vraag | `auth/uitnodiging.ts`, `Activeren.tsx` | Versie bewaren, tekst wijzigen in "gelezen", opnieuw vragen bij een nieuwe versie |
| V13 | **Support is alleen een procedure.** Het aparte databaseaccount staat niet in Terraform. Vastleggen in het logboek is handwerk en wordt niet afgedwongen | `README.md`, D7 | Account en een vast script inrichten voordat de eerste club support vraagt |
| V14 | **Herstel is niet uitgewerkt.** Er is geen procedure om na terugzetten van een back-up personen opnieuw te anonimiseren. Van bestanden is geen back-up en een hersteltest (TECH-06) is niet vastgelegd | `infra/terraform`, `docs/uitrol.md` | Herstelprocedure schrijven en testen |
| V18 | **Verwerking bij mijn.host kan buiten de EU vallen.** mijn.host noemt als subverwerkers onder meer een serverleverancier in Londen en AI-diensten voor supportvragen (Anthropic, VS). Logs tot 12 maanden. Waar onze mail staat, is niet bekend. NFR-PRV-07 vraagt verwerking binnen de EU | [mijn.host/trust](https://mijn.host/trust) | Verwerkersovereenkomst sluiten en de locatie schriftelijk laten bevestigen; anders overstappen (T6 maakt dat mogelijk) |

## B. Fase 2, daarna

| Nr | Verschil | Waar | Voorstel |
| --- | --- | --- | --- |
| V7 | Accounts zonder rol en stafgegevens blijven onbeperkt staan (J3) | `taken/nachtelijk.ts` | Opruimen na 12 maanden in de nachtelijke taak, vóór de eerste 12 maanden om zijn |
| V10 | De app vraagt of meldt niets over de minimumleeftijd van 18 jaar (J6) | S02, S20 | Eén zin bij uitnodigen en activeren |
| V12 | De database heeft een openbaar adres zonder beperking op IP-adres. TLS en een sterk wachtwoord beschermen hem wel | `infra/terraform/main.tf` | Privénetwerk of toegangsregels onderzoeken |
| V15 | "Anoniem" is mogelijk te sterk. Geboortejaar, geslacht, posities, team, rugnummer en wedstrijden blijven; in een klein team is iemand daaraan te herkennen. Dan blijft de AVG gelden | `api/privacy.ts` | Voorleggen aan de jurist; eventueel meer velden wissen |
| V16 | De regels na afloop van een abonnement werken niet automatisch. Een club wordt niet alleen-lezen na 30 dagen; na archiveren kan niemand meer inloggen, terwijl BE-CLB-05 alleen-lezen noemt | `api/platform/index.ts` | Bouwen vóór de eerste betaalde club, tot dan met de hand |
| V17 | Privacyverzoeken hebben geen bewaartermijn. De uitkomst is vrije tekst en kan een naam bevatten, ook na anonimiseren | `db/schema/privacy.ts` | Termijn kiezen na advies van de jurist |

## Opgelost

| Nr | Oplossing | Wat nog open is |
| --- | --- | --- |
| V3 | Logs bevatten van een verzoek alleen methode, pad en IP-adres, zonder zoekdeel. Van een databasefout blijven code, tabel en regel over, zonder ingevoerde waarden; e-mailadressen in meldingen worden gemaskeerd (`apps/api/src/logging.ts`) | De bewaartermijn van de logs nakijken in de Scaleway-console en in de privacyverklaring invullen |
| V4 | Het overzicht bij inzage en export bevat nu ook selecties, gebeurtenissen met toelichting, aanwezigheid met reden en eerdere privacyverzoeken. Namen uit gekoppelde velden van andere spelers staan er niet bij | Vrije tekst kan een andere persoon noemen: de club leest het overzicht na vóór het verstrekken. Sessies, inlogpogingen en akkoord vallen onder langshetveld.nl (J1) en komen niet in het overzicht van de club; een verzoek daarover is voorlopig handwerk |
| V5 | Anonimiseren verwijdert blessures en notities over de speler, wist de toelichting bij andere gebeurtenissen en de reden van een afmelding, en maakt van aanwezigheid "geblesseerd" "afgemeld" (`apps/api/drizzle/0025_anonimiseren_wedstrijden.sql`) | Een notitie die niet aan de speler is gekoppeld maar hem wel noemt, wordt niet gevonden. Blessures van actieve spelers bij wedstrijden en trainingen hebben geen termijn; dat hangt af van vraag 3 aan de jurist |
| V11 | Buiten lokaal verstuurt de app alleen e-mail over TLS. De server van mijn.host ondersteunt dat (nagegaan op 22 december 2026) | – |

## Wat wel klopt

Deze beloften zijn in de code teruggevonden: alleen het geboortejaar, geen velden voor BSN of woonadres, clubscheiding in de database, bewaartermijn van 1 tot 3 seizoenen, logboek 2 jaar, inlogpogingen 30 dagen, foto's alleen met vastgelegde toestemming, geen externe diensten in de browser en back-ups van 30 dagen in de productie-instellingen. Productie is nog niet uitgerold; dit gaat dus over de configuratie, niet over een draaiende omgeving.
