-- AI-koppeling (docs/requirements/10-ai-koppeling.md): functie in de catalogus (M8), row-level security per
-- club, het vinden van de club bij een sleutel en het signaal bij vertrek van een beheerder.

INSERT INTO functie (code, naam, volgorde, aftrap, selectie, topklasse) VALUES
  ('koppeling.ai', 'AI-koppeling: vragen en beheer vanuit een AI-app', 180, false, false, true);
--> statement-breakpoint
ALTER TABLE ai_koppeling ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE ai_koppeling FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE TRIGGER technische_velden BEFORE INSERT OR UPDATE ON ai_koppeling
  FOR EACH ROW EXECUTE FUNCTION zet_technische_velden();
--> statement-breakpoint
CREATE POLICY api_eigen_club ON ai_koppeling TO langshetveld_api
  USING (club_id = huidige_club()) WITH CHECK (club_id = huidige_club());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai_koppeling TO langshetveld_api;
--> statement-breakpoint

-- MCP-SLE-07: de sleutel bepaalt de club. De functie geeft alleen de club; of de sleutel, de koppeling, de
-- club en de functie geldig zijn, controleert de API daarna binnen die club (MCP-SLE-05).
CREATE POLICY functies_lezen ON ai_koppeling FOR SELECT TO langshetveld_functies USING (true);
--> statement-breakpoint
GRANT SELECT (club_id, sleutel_hash) ON ai_koppeling TO langshetveld_functies;
--> statement-breakpoint
CREATE FUNCTION ai_koppeling_club(p_sleutel_hash text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT club_id FROM ai_koppeling WHERE sleutel_hash = p_sleutel_hash
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO langshetveld_functies;
--> statement-breakpoint
ALTER FUNCTION ai_koppeling_club(text) OWNER TO langshetveld_functies;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM langshetveld_functies;
--> statement-breakpoint
REVOKE ALL ON FUNCTION ai_koppeling_club(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION ai_koppeling_club(text) TO langshetveld_api;
--> statement-breakpoint

-- MCP-BEH-07: verliest een clubbeheerder of technisch coördinator zijn rol of toegang terwijl er een sleutel
-- is, dan komt er een signaal. In de database, zodat elke weg telt (rol wijzigen, archiveren, anonimiseren,
-- verwijderen). Een sleutel die na dat moment is gemaakt, zet het signaal weer uit.
CREATE FUNCTION ai_koppeling_beheerder_weg() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'actief' AND OLD.clubrol IN ('clubbeheerder', 'technisch_coordinator') THEN
    IF TG_OP = 'UPDATE' THEN
      IF NEW.status = 'actief'
        AND (NEW.clubrol = OLD.clubrol OR (OLD.clubrol = 'technisch_coordinator' AND NEW.clubrol = 'clubbeheerder')) THEN
        RETURN NULL;
      END IF;
    END IF;
    UPDATE ai_koppeling SET vervang_staflid_id = OLD.id, vervang_rol = OLD.clubrol, vervang_op = now()
    WHERE club_id = OLD.club_id AND sleutel_hash IS NOT NULL;
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
CREATE TRIGGER ai_koppeling_beheerder_weg AFTER UPDATE OF status, clubrol OR DELETE ON staflid
  FOR EACH ROW EXECUTE FUNCTION ai_koppeling_beheerder_weg();
