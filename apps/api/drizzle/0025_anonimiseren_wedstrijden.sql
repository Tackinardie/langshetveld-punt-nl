-- V5 (docs/juridisch/verschillen.md): bij anonimiseren blijven de wedstrijdcijfers staan, maar niet de
-- blessures en de vrije tekst van de speler: daarin kunnen een naam of gezondheidsgegevens staan.
-- Blessures en notities over hem gaan weg; bij zijn andere gebeurtenissen wordt de toelichting leeg.
-- Gebeurtenissen zijn voor de api-rol alleen toe te voegen (TECH-03); daarom via een functie, net als W4.
CREATE FUNCTION gebeurtenissen_anonimiseer_speler(p_speler_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  weg integer;
  leeg integer;
BEGIN
  IF huidige_club() IS NULL THEN
    RAISE EXCEPTION 'Geen club in de context';
  END IF;
  DELETE FROM gebeurtenis g
  WHERE g.club_id = huidige_club()
    AND p_speler_id IN (g.speler_id, g.tweede_speler_id)
    AND g.soort IN ('blessure', 'notitie');
  GET DIAGNOSTICS weg = ROW_COUNT;
  UPDATE gebeurtenis g SET toelichting = NULL
  WHERE g.club_id = huidige_club()
    AND p_speler_id IN (g.speler_id, g.tweede_speler_id)
    AND g.toelichting IS NOT NULL;
  GET DIAGNOSTICS leeg = ROW_COUNT;
  RETURN weg + leeg;
END
$$;
--> statement-breakpoint
GRANT UPDATE (toelichting) ON gebeurtenis TO langshetveld_functies;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO langshetveld_functies;
--> statement-breakpoint
ALTER FUNCTION gebeurtenissen_anonimiseer_speler(uuid) OWNER TO langshetveld_functies;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM langshetveld_functies;
--> statement-breakpoint
REVOKE ALL ON FUNCTION gebeurtenissen_anonimiseer_speler(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION gebeurtenissen_anonimiseer_speler(uuid) TO langshetveld_api;
