-- D8: de functiecatalogus, volgens de tabel Versies van het platform (algemeen, hoofdstuk 2).
-- Wijzigen gaat met een nieuwe migratie. Privacy- en beveiligingsfuncties staan hier bewust niet in:
-- die zijn in elke versie aan en nooit uit te zetten.
INSERT INTO functie (code, naam, volgorde, aftrap, selectie, topklasse) VALUES
  ('beheer', 'Beheermodule: seizoenen, teams, spelers, staf en import', 10, true, true, true),
  ('huisstijl.logo', 'Clublogo', 20, true, true, true),
  ('huisstijl.kleuren', 'Eigen clubkleuren', 30, false, true, true),
  ('live.registratie', 'Live registratie op de telefoon', 40, true, true, true),
  ('seizoen.speeltijd', 'Selectie, opstelling, aanwezigheid en speeltijd over het seizoen', 50, true, true, true),
  ('wedstrijd.verslag', 'Wedstrijdverslag en teamdashboard', 60, true, true, true),
  ('live.samen-registreren', 'Samen registreren met meerdere toestellen', 70, false, true, true),
  ('wedstrijd.wisselschema', 'Wisselschema vooraf plannen', 80, false, true, true),
  ('live.eigen-gebeurtenissen', 'Extra gebeurtenissen, snelknoppen en eigen gebeurtenistypes', 90, false, true, true),
  ('trainingen', 'Trainingen plannen, oefeningen en clubbibliotheek', 100, false, true, true),
  ('ontwikkeling', 'Spelersontwikkeling: beoordelingen en notities', 110, false, true, true),
  ('export', 'Export (PDF, CSV) en agenda-feed', 120, false, true, true),
  ('rol.technisch-coordinator', 'Technisch coördinator', 130, false, false, true),
  ('analyse', 'Analyse: bezetting, doorstroom en ranglijsten', 140, false, false, true),
  ('ontwikkeling.meerdere-seizoenen', 'Ontwikkeling over meerdere seizoenen', 150, false, false, true),
  ('portaal', 'Spelers- en ouderportaal', 160, false, false, true),
  ('api.publiek', 'Publieke API', 170, false, false, true);
