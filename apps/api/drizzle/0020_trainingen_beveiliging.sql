-- Stap 4, deel 2: trainingen, onderdelen, oefeningen en aanwezigheid. Row-level security per club (D10c).
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['training', 'trainingsonderdeel', 'oefening', 'aanwezigheid'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE TRIGGER technische_velden BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION zet_technische_velden()', t);
    EXECUTE format(
      'CREATE POLICY api_eigen_club ON %I TO langshetveld_api USING (club_id = huidige_club()) WITH CHECK (club_id = huidige_club())',
      t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO langshetveld_api', t);
  END LOOP;
END $$;
--> statement-breakpoint
-- W4: bij volledig verwijderen van een speler gaan zijn kaarten, blessures, notities en andere
-- registraties weg. Doelpunten en wissels blijven (de uitslag en de speeltijd van anderen kloppen dan),
-- zonder zijn naam (ON DELETE SET NULL). Gebeurtenissen zijn voor de api-rol alleen toe te voegen
-- (TECH-03); daarom gaat dit via deze functie.
CREATE FUNCTION gebeurtenissen_wis_speler(p_speler_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  aantal integer;
BEGIN
  IF huidige_club() IS NULL THEN
    RAISE EXCEPTION 'Geen club in de context';
  END IF;
  DELETE FROM gebeurtenis g
  WHERE g.club_id = huidige_club()
    AND g.speler_id = p_speler_id
    AND g.soort NOT IN ('doelpunt_voor', 'doelpunt_tegen', 'wissel', 'periode_begonnen', 'periode_beeindigd');
  GET DIAGNOSTICS aantal = ROW_COUNT;
  RETURN aantal;
END
$$;
--> statement-breakpoint
CREATE POLICY functies_eigen_club ON gebeurtenis TO langshetveld_functies
  USING (club_id = huidige_club());
--> statement-breakpoint
GRANT SELECT, DELETE ON gebeurtenis TO langshetveld_functies;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO langshetveld_functies;
--> statement-breakpoint
ALTER FUNCTION gebeurtenissen_wis_speler(uuid) OWNER TO langshetveld_functies;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM langshetveld_functies;
--> statement-breakpoint
REVOKE ALL ON FUNCTION gebeurtenissen_wis_speler(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION gebeurtenissen_wis_speler(uuid) TO langshetveld_api;
