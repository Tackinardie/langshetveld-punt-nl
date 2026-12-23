-- MCP-koppeling deel 2 (docs/requirements/10-ai-koppeling.md): row-level security per club voor de voorstellen
-- (MCP-VST) en de wijzigende aanroepen (MCP-GEB-08, MCP-VST-06).
ALTER TABLE ai_voorstel ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE ai_voorstel FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE TRIGGER technische_velden BEFORE INSERT OR UPDATE ON ai_voorstel
  FOR EACH ROW EXECUTE FUNCTION zet_technische_velden();
--> statement-breakpoint
CREATE POLICY api_eigen_club ON ai_voorstel TO langshetveld_api
  USING (club_id = huidige_club()) WITH CHECK (club_id = huidige_club());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON ai_voorstel TO langshetveld_api;
--> statement-breakpoint
ALTER TABLE ai_wijziging ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE ai_wijziging FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY api_eigen_club ON ai_wijziging TO langshetveld_api
  USING (club_id = huidige_club()) WITH CHECK (club_id = huidige_club());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON ai_wijziging TO langshetveld_api;
