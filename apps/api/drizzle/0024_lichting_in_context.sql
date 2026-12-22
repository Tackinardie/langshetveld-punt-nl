-- S05 en de bovenbalk tonen bij een technisch coördinator de lichtingen in plaats van "Hele club". De
-- inlogmodule leest daarvoor de gekoppelde lichtingen, alleen van de eigen stafleden (net als stafrol).
CREATE POLICY auth_eigen_account ON staflid_lichting FOR SELECT TO langshetveld_auth
  USING (staflid_id IN (SELECT s.id FROM staflid s));
--> statement-breakpoint
GRANT SELECT ON staflid_lichting TO langshetveld_auth;
--> statement-breakpoint
CREATE POLICY auth_eigen_account ON lichting FOR SELECT TO langshetveld_auth
  USING (club_id IN (SELECT s.club_id FROM staflid s));
--> statement-breakpoint
GRANT SELECT ON lichting TO langshetveld_auth;
