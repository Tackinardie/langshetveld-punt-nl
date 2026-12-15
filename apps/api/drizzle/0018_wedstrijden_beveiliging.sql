-- Stap 4: wedstrijden, selectie, gebeurtenissen en eigen soorten. Row-level security per club (D10c).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['wedstrijd', 'wedstrijdspeler', 'gebeurtenis', 'gebeurtenissoort'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE TRIGGER technische_velden BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION zet_technische_velden()', t);
    EXECUTE format(
      'CREATE POLICY api_eigen_club ON %I TO langshetveld_api USING (club_id = huidige_club()) WITH CHECK (club_id = huidige_club())',
      t);
  END LOOP;
END $$;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON wedstrijd, wedstrijdspeler, gebeurtenissoort TO langshetveld_api;
--> statement-breakpoint
-- TECH-03: gebeurtenissen worden alleen toegevoegd, nooit gewijzigd of los verwijderd.
GRANT SELECT, INSERT ON gebeurtenis TO langshetveld_api;
--> statement-breakpoint
-- W4: bij volledig verwijderen van een speler blijft de gebeurtenis bestaan zonder speler, zodat de
-- uitslag klopt. Alleen de spelerkolom wordt leeg; club_id blijft staan.
ALTER TABLE gebeurtenis ADD CONSTRAINT gebeurtenis_speler_fk FOREIGN KEY (club_id, speler_id)
  REFERENCES speler (club_id, id) ON DELETE SET NULL (speler_id);
--> statement-breakpoint
ALTER TABLE gebeurtenis ADD CONSTRAINT gebeurtenis_tweede_speler_fk FOREIGN KEY (club_id, tweede_speler_id)
  REFERENCES speler (club_id, id) ON DELETE SET NULL (tweede_speler_id);
--> statement-breakpoint
ALTER TABLE gebeurtenis ADD CONSTRAINT gebeurtenis_verwijzing_fk FOREIGN KEY (club_id, verwijst_naar)
  REFERENCES gebeurtenis (club_id, id) ON DELETE CASCADE;
