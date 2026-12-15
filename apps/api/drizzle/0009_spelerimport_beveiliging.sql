-- S17 en besluit B7: de achtergrondtaak die imports uitvoert, draait zonder verzoek en dus zonder club
-- in de context. Deze functie geeft alleen welke imports wachten (id, club en wie hem startte); de
-- taak verwerkt elke import daarna als de api-rol binnen die club, zodat de clubscheiding blijft gelden.
CREATE POLICY functies_lezen ON spelerimport FOR SELECT TO langshetveld_functies USING (true);
--> statement-breakpoint
GRANT SELECT ON spelerimport TO langshetveld_functies;
--> statement-breakpoint
CREATE FUNCTION te_verwerken_importen()
RETURNS TABLE (import_id uuid, club_id uuid, door_staflid_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT i.id, i.club_id, i.door_staflid_id
  FROM spelerimport i
  WHERE i.status = 'bezig' AND (i.geclaimd_tot IS NULL OR i.geclaimd_tot < now())
  ORDER BY i.gewijzigd_op
  LIMIT 10
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO langshetveld_functies;
--> statement-breakpoint
ALTER FUNCTION te_verwerken_importen() OWNER TO langshetveld_functies;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM langshetveld_functies;
--> statement-breakpoint
REVOKE ALL ON FUNCTION te_verwerken_importen() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION te_verwerken_importen() TO langshetveld_api;
