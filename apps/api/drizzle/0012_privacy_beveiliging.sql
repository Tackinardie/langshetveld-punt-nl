-- S32 en API-04: de nachtelijke taak draait zonder verzoek en dus zonder club in de context. Deze
-- functie geeft alleen de ids van de clubs; de taak werkt daarna per club als de api-rol binnen die
-- club (D10d), zodat de clubscheiding blijft gelden.
CREATE FUNCTION nachtelijke_clubs() RETURNS TABLE (club_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT c.id FROM club c ORDER BY c.id
$$;
--> statement-breakpoint

-- S23 en D1: na anonimiseren of verwijderen van een staflid gaat het account weg als het bij geen
-- enkele club meer een staflid heeft (ook geen voormalig) en geen platformbeheerder is. Sessies,
-- apparaten, herstelcodes en tokens gaan mee (cascade). Geeft aan of het account is verwijderd.
CREATE FUNCTION account_verwijder_na_anonimiseren(p_account_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF huidige_club() IS NULL THEN
    RAISE EXCEPTION 'Geen club in de context';
  END IF;
  DELETE FROM account a
  WHERE a.id = p_account_id
    AND NOT a.is_platformbeheerder
    AND NOT EXISTS (SELECT 1 FROM staflid s WHERE s.account_id = a.id);
  RETURN FOUND;
END
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO langshetveld_functies;
--> statement-breakpoint
ALTER FUNCTION nachtelijke_clubs() OWNER TO langshetveld_functies;
--> statement-breakpoint
ALTER FUNCTION account_verwijder_na_anonimiseren(uuid) OWNER TO langshetveld_functies;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM langshetveld_functies;
--> statement-breakpoint
REVOKE ALL ON FUNCTION nachtelijke_clubs(), account_verwijder_na_anonimiseren(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION nachtelijke_clubs(), account_verwijder_na_anonimiseren(uuid) TO langshetveld_api;
--> statement-breakpoint
-- Nachtelijke taak: opruimen met een WHERE leest de rijen eerst; zonder staflid in de context (alleen de
-- taak) mag de api-rol daarom de sleutels van de club lezen. Met een staflid blijft alleen de eigen sleutel zichtbaar.
CREATE POLICY api_opruimen_lezen ON idempotentie FOR SELECT TO langshetveld_api
  USING (club_id = huidige_club() AND huidig_staflid() IS NULL);
