-- Authenticatie (stap 2; besluiten A1–A8 in docs/requirements/05-authenticatie.md).
--
-- A8e: een aparte rol langshetveld_auth voor de inlogmodule (apps/api/src/auth). Alleen die rol leest
-- wachtwoord-hash en tweestapsgeheim en beheert de inlogtabellen. Ze ziet van clubs alleen wat bij
-- het account uit de context hoort (app.account_id): de eigen stafleden, hun rollen, teams en clubs.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'langshetveld_auth') THEN
    BEGIN
      CREATE ROLE langshetveld_auth NOLOGIN NOBYPASSRLS;
    EXCEPTION WHEN duplicate_object OR unique_violation THEN
      NULL;
    END;
  END IF;
END
$$;
--> statement-breakpoint

ALTER TABLE uitgaande_mail ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE uitgaande_mail FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE mailteller ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE mailteller FORCE ROW LEVEL SECURITY;
--> statement-breakpoint

-------------------------------------------------------------------------------
-- 1. Accounts en inlogtabellen: volledig voor de inlogmodule
-------------------------------------------------------------------------------
CREATE POLICY auth_alles ON account TO langshetveld_auth USING (true) WITH CHECK (true);
--> statement-breakpoint
GRANT SELECT ON account TO langshetveld_auth;
--> statement-breakpoint
GRANT UPDATE (email, voornaam, achternaam, status, wachtwoord_hash, wachtwoord_gewijzigd_op, tweestap_geheim,
  tweestap_nieuw_geheim, tweestap_actief_sinds, tweestap_laatste_tijdvak, laatst_ingelogd_op,
  voorwaarden_akkoord_op, laatste_staflid_id, laatste_keuze_platform)
  ON account TO langshetveld_auth;
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'sessie', 'vertrouwd_apparaat', 'herstelcode', 'account_token', 'inlogpoging', 'uitgaande_mail', 'mailteller'
  ] LOOP
    EXECUTE format('CREATE POLICY auth_alles ON %I TO langshetveld_auth USING (true) WITH CHECK (true)', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO langshetveld_auth', t);
  END LOOP;
END
$$;
--> statement-breakpoint

-------------------------------------------------------------------------------
-- 2. Clubgegevens van het eigen account (contextkeuze S05, plicht tot tweestap A5, activeren S02)
-------------------------------------------------------------------------------
CREATE POLICY auth_eigen_account ON staflid FOR SELECT TO langshetveld_auth
  USING (account_id = huidig_account());
--> statement-breakpoint
GRANT SELECT ON staflid TO langshetveld_auth;
--> statement-breakpoint
-- De subquery op staflid valt zelf onder het beleid hierboven: alleen de eigen stafleden.
CREATE POLICY auth_eigen_account ON stafrol FOR SELECT TO langshetveld_auth
  USING (staflid_id IN (SELECT s.id FROM staflid s));
--> statement-breakpoint
GRANT SELECT ON stafrol TO langshetveld_auth;
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['team', 'seizoen', 'veteranencategorie'] LOOP
    EXECUTE format(
      'CREATE POLICY auth_eigen_account ON %I FOR SELECT TO langshetveld_auth USING (club_id IN (SELECT s.club_id FROM staflid s))',
      t);
    EXECUTE format('GRANT SELECT ON %I TO langshetveld_auth', t);
  END LOOP;
END
$$;
--> statement-breakpoint
CREATE POLICY auth_eigen_account ON club FOR SELECT TO langshetveld_auth
  USING (id IN (SELECT s.club_id FROM staflid s));
--> statement-breakpoint
GRANT SELECT (id, naam, korte_naam, plaats, logo, kleur_1, kleur_2, kleur_3, status, tweestap_verplicht_staf)
  ON club TO langshetveld_auth;
--> statement-breakpoint
CREATE POLICY auth_eigen_account ON uitnodiging TO langshetveld_auth
  USING (staflid_id IN (SELECT s.id FROM staflid s))
  WITH CHECK (staflid_id IN (SELECT s.id FROM staflid s));
--> statement-breakpoint
GRANT SELECT, UPDATE (status, nieuwe_aanvraag_op) ON uitnodiging TO langshetveld_auth;
--> statement-breakpoint
-- Logboek: inloggen van clubbeheerders (S22, D6) en activeren (S02), alleen in de eigen clubs.
CREATE POLICY auth_eigen_account ON logboek FOR INSERT TO langshetveld_auth
  WITH CHECK (club_id IN (SELECT s.club_id FROM staflid s));
--> statement-breakpoint
GRANT INSERT ON logboek TO langshetveld_auth;
--> statement-breakpoint

-- Besluit A7: de api-rol zet uitnodigingsmails (E01, E02) klaar, maar kan de wachtrij niet lezen.
CREATE POLICY api_eigen_club ON uitgaande_mail FOR INSERT TO langshetveld_api
  WITH CHECK (club_id = huidige_club());
--> statement-breakpoint
GRANT INSERT ON uitgaande_mail TO langshetveld_api;
--> statement-breakpoint

-------------------------------------------------------------------------------
-- 3. Uitnodiging openen (S02): bij een uitnodigingssleutel het account vinden. Daarna zet de
--    inlogmodule dat account in de context en gelden de beleidsregels hierboven.
-------------------------------------------------------------------------------
CREATE FUNCTION uitnodiging_account(p_token_hash text) RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.account_id
  FROM uitnodiging u JOIN staflid s ON s.club_id = u.club_id AND s.id = u.staflid_id
  WHERE u.token_hash = p_token_hash
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO langshetveld_functies;
--> statement-breakpoint
ALTER FUNCTION uitnodiging_account(text) OWNER TO langshetveld_functies;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM langshetveld_functies;
--> statement-breakpoint
REVOKE ALL ON FUNCTION uitnodiging_account(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION uitnodiging_account(text) TO langshetveld_auth;
