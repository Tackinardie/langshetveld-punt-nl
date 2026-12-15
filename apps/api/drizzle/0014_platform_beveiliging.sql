-- B12: een wijziging door platformbeheer (abonnement, uitzonderingen, archiveren) komt met reden in het
-- logboek van de club, met kanaal platformbeheer en zonder staflid. De platformrol kan het logboek niet
-- lezen of zelf schrijven (D7); deze functie schrijft alleen regels over de club en het abonnement.
CREATE FUNCTION platform_log(p_club_id uuid, p_actie text, p_objecttype text, p_wijzigingen jsonb)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF p_objecttype NOT IN ('club', 'abonnement') THEN
    RAISE EXCEPTION 'Platformbeheer logt alleen club en abonnement';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM club WHERE id = p_club_id) THEN
    RAISE EXCEPTION 'Onbekende club';
  END IF;
  INSERT INTO logboek (club_id, kanaal, actie, objecttype, object_id, wijzigingen)
  VALUES (p_club_id, 'platformbeheer', p_actie, p_objecttype, p_club_id, p_wijzigingen);
END
$$;
--> statement-breakpoint
CREATE POLICY functies_platform_log ON logboek FOR INSERT TO langshetveld_functies
  WITH CHECK (kanaal = 'platformbeheer' AND actor_staflid_id IS NULL);
--> statement-breakpoint
-- P01: openstaande uitnodigingen zonder de verlopen (verlopen volgt uit de datum, zie Staf).
CREATE OR REPLACE FUNCTION platform_kerncijfers()
RETURNS TABLE (club_id uuid, actieve_teams bigint, actieve_gebruikers bigint, open_uitnodigingen bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT
    c.id,
    (SELECT count(*) FROM team t JOIN seizoen z ON z.id = t.seizoen_id
      WHERE t.club_id = c.id AND t.status = 'actief' AND z.status = 'actief'),
    (SELECT count(*) FROM staflid s JOIN account a ON a.id = s.account_id
      WHERE s.club_id = c.id AND s.status = 'actief' AND a.status = 'actief'),
    (SELECT count(*) FROM uitnodiging u
      WHERE u.club_id = c.id AND (u.status = 'gepland' OR (u.status = 'verstuurd' AND u.verloopt_op > now())))
  FROM club c
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO langshetveld_functies;
--> statement-breakpoint
ALTER FUNCTION platform_log(uuid, text, text, jsonb) OWNER TO langshetveld_functies;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM langshetveld_functies;
--> statement-breakpoint
REVOKE ALL ON FUNCTION platform_log(uuid, text, text, jsonb) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION platform_log(uuid, text, text, jsonb) TO langshetveld_platform;
