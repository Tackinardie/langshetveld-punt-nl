-- S28: de onthouden filters van Analyse. Row-level security per club, en alleen de eigen rij van het staflid.
ALTER TABLE analysefilter ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE analysefilter FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE TRIGGER technische_velden BEFORE INSERT OR UPDATE ON analysefilter
  FOR EACH ROW EXECUTE FUNCTION zet_technische_velden();
--> statement-breakpoint
CREATE POLICY api_eigen_filters ON analysefilter TO langshetveld_api
  USING (club_id = huidige_club() AND staflid_id = huidig_staflid())
  WITH CHECK (club_id = huidige_club() AND staflid_id = huidig_staflid());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON analysefilter TO langshetveld_api;
