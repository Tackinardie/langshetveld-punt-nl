-- API per onderdeel, fundament (stap 3; besluiten B1–B7 in docs/requirements/06-api.md).

-- B5d: sleutels tegen dubbele invoer. De api-rol ziet alleen de sleutels van het eigen staflid in de eigen club.
ALTER TABLE idempotentie ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE idempotentie FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY api_eigen_club ON idempotentie TO langshetveld_api
  USING (club_id = huidige_club() AND staflid_id = huidig_staflid())
  WITH CHECK (club_id = huidige_club() AND staflid_id = huidig_staflid());
--> statement-breakpoint
-- De nachtelijke taak (zonder staflid) ruimt sleutels van de hele club op.
CREATE POLICY api_opruimen ON idempotentie FOR DELETE TO langshetveld_api USING (club_id = huidige_club());
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON idempotentie TO langshetveld_api;
--> statement-breakpoint

-- S31: de api-rol houdt bij sinds wanneer profielfoto's van spelers uit staan.
GRANT UPDATE (profielfotos_uit_sinds) ON club TO langshetveld_api;
