# Verschillen tussen teksten, eisen en applicatie

Stand van 22 december 2026, op basis van de code en `infra/terraform`. De nummers V1–V18 komen terug in de concepten. De applicatie is hiervoor niet aangepast.

**Advies:** los groep A op vóór er echte gegevens van een club in staan. Groep B kan daarna, als de tekst intussen klopt.

## A. Oplossen vóór echte gegevens

| Nr | Verschil | Waar | Voorstel |
| --- | --- | --- | --- |
| V1 | **Opgeslagen gegevens zijn niet aantoonbaar versleuteld.** NFR-SEC-02 vraagt het. Terraform zet `encryption_at_rest` niet aan bij de database en geen versleuteling bij de buckets. Volgens de documentatie van Scaleway staan beide standaard uit. Een versleutelde database omvat volgens diezelfde documentatie mogelijk niet de logische back-ups | `infra/terraform/main.tf` | Beide aanzetten vóór productie en back-ups navragen. Aanzetten bij de database is niet terug te draaien; bestaande bestanden worden niet alsnog versleuteld |
| V2 | **De regio van de back-ups staat niet vast.** `backup_same_region` ontbreekt, dus geldt de instelling van Scaleway | `infra/terraform/main.tf` | Instelling in de console controleren en `backup_same_region = true` vastleggen |
| V3 | **Technische logs kunnen persoonsgegevens bevatten.** De API logt van elk verzoek IP-adres en volledig adres, dus ook zoektermen zoals een naam bij privacyverzoeken en het logboek. Bij een onverwachte databasefout komen ook de ingevoerde waarden mee, en een mailfout kan een e-mailadres bevatten. De bewaartermijn staat niet in Terraform (volgens Scaleway standaard 7 dagen) | `apps/api/src/app.ts`, `api/fout.ts`, `mail/wachtrij.ts` | Zoekdeel van het adres en waarden uit fouten weglaten; bewaartermijn vastleggen |
| V4 | **Inzage en export zijn niet volledig.** Bij een speler ontbreken selecties, aanwezigheid met reden, gebeurtenissen en notities. Bij een staflid ontbreken onder meer sessies, inlogpogingen en het moment van akkoord | `api/gegevensoverzicht.ts` | Wedstrijden en trainingen toevoegen; accountgegevens apart leveren (J1) |
| V5 | **Vrije tekst en blessures blijven na anonimiseren.** De reden van een afmelding, notities, de status geblesseerd en de gebeurtenis blessure blijven aan de geanonimiseerde speler hangen. Vrije tekst kan een naam of medische informatie bevatten. Beschikbaarheid wordt wel per seizoen opgeruimd, juist om geen blessurehistorie te bewaren (D4) | `api/privacy.ts`, W3 en W4 | Reden, notities en blessurestatus wissen bij anonimiseren; termijn voor blessures bij aanwezigheid |
| V6 | **Een club kan niet worden geëxporteerd of verwijderd.** Alleen archiveren bestaat; gegevens blijven dan onbeperkt staan, al loopt het anonimiseren van vertrokken spelers door (J2) | `api/platform/index.ts` | Export en verwijderen van een club bouwen, met bevestiging en termijn van 90 dagen |
| V8 | **Niet vastgelegd dat een ouder toestemming gaf.** De app bewaart ja of nee, datum en het staflid. NFR-PRV-03 vraagt toestemming van ouders onder 16 jaar | `db/schema/spelers.ts`, S16 | Vastleggen wie toestemming gaf (speler of ouder) en bij jonge spelers een duidelijke tekst tonen |
| V9 | **Akkoord is niet goed aantoonbaar.** Alleen het moment wordt bewaard, niet de versie. De app vraagt akkoord op de privacyverklaring, terwijl die alleen informeert. Er is geen nieuwe vraag bij een nieuwe versie. Accounts die al zijn geactiveerd, accepteerden een lege pagina; de eerste platformbeheerder kreeg geen vraag | `auth/uitnodiging.ts`, `Activeren.tsx` | Versie bewaren, tekst wijzigen in "gelezen", opnieuw vragen bij een nieuwe versie |
| V11 | **Versleuteling naar de mailserver is niet afgedwongen.** De verbinding op poort 587 schakelt over op TLS als de server dat aanbiedt, maar gaat anders door zonder | `mail/verzender.ts` | `requireTLS` aanzetten |
| V13 | **Support is alleen een procedure.** Het aparte databaseaccount staat niet in Terraform. Vastleggen in het logboek is handwerk en wordt niet afgedwongen | `README.md`, D7 | Account en een vast script inrichten voordat de eerste club support vraagt |
| V14 | **Herstel is niet uitgewerkt.** Er is geen procedure om na terugzetten van een back-up personen opnieuw te anonimiseren. Van bestanden is geen back-up en een hersteltest (TECH-06) is niet vastgelegd | `infra/terraform`, `docs/uitrol.md` | Herstelprocedure schrijven en testen |
| V18 | **Verwerking bij mijn.host kan buiten de EU vallen.** mijn.host noemt als subverwerkers onder meer een serverleverancier in Londen en AI-diensten voor supportvragen (Anthropic, VS). Logs tot 12 maanden. Waar onze mail staat, is niet bekend. NFR-PRV-07 vraagt verwerking binnen de EU | [mijn.host/trust](https://mijn.host/trust) | Verwerkersovereenkomst sluiten en de locatie schriftelijk laten bevestigen; anders overstappen (T6 maakt dat mogelijk) |

## B. Daarna

| Nr | Verschil | Waar | Voorstel |
| --- | --- | --- | --- |
| V7 | Accounts zonder rol en stafgegevens blijven onbeperkt staan (J3) | `taken/nachtelijk.ts` | Opruimen na 12 maanden in de nachtelijke taak, vóór de eerste 12 maanden om zijn |
| V10 | De app vraagt of meldt niets over de minimumleeftijd van 18 jaar (J6) | S02, S20 | Eén zin bij uitnodigen en activeren |
| V12 | De database heeft een openbaar adres zonder beperking op IP-adres. TLS en een sterk wachtwoord beschermen hem wel | `infra/terraform/main.tf` | Privénetwerk of toegangsregels onderzoeken; meenemen in de beveiligingstest |
| V15 | "Anoniem" is mogelijk te sterk. Geboortejaar, geslacht, posities, team, rugnummer en wedstrijden blijven; in een klein team is iemand daaraan te herkennen. Dan blijft de AVG gelden | `api/privacy.ts` | Voorleggen aan de jurist; eventueel meer velden wissen |
| V16 | De regels na afloop van een abonnement werken niet automatisch. Een club wordt niet alleen-lezen na 30 dagen; na archiveren kan niemand meer inloggen, terwijl BE-CLB-05 alleen-lezen noemt | `api/platform/index.ts` | Bouwen vóór de eerste betaalde club, tot dan met de hand |
| V17 | Privacyverzoeken hebben geen bewaartermijn. De uitkomst is vrije tekst en kan een naam bevatten, ook na anonimiseren | `db/schema/privacy.ts` | Termijn kiezen na advies van de jurist |

## Wat wel klopt

Deze beloften zijn in de code teruggevonden: alleen het geboortejaar, geen velden voor BSN of woonadres, clubscheiding in de database, bewaartermijn van 1 tot 3 seizoenen, logboek 2 jaar, inlogpogingen 30 dagen, foto's alleen met vastgelegde toestemming, geen externe diensten in de browser en back-ups van 30 dagen in de productie-instellingen. Productie is nog niet uitgerold; dit gaat dus over de configuratie, niet over een draaiende omgeving.
