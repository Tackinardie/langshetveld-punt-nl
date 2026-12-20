-- Beveiliging van het datamodel: technische velden, regels die Drizzle niet kan uitdrukken,
-- clubscheiding met row-level security (T9, D10c), rechten per rol (D7, D10d) en de vaste
-- databasefuncties voor het logboek (D6) en platformbeheer (D7).

-------------------------------------------------------------------------------
-- 1. Technische velden (D10g) op elke tabel die ze heeft
-------------------------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN
    SELECT c.table_name
    FROM information_schema.columns c
    JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'gewijzigd_door' AND tb.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format(
      'CREATE TRIGGER technische_velden BEFORE INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION zet_technische_velden()',
      t);
  END LOOP;
END
$$;
--> statement-breakpoint

-------------------------------------------------------------------------------
-- 2. Regels die niet in het Drizzle-schema passen
-------------------------------------------------------------------------------

-- S09: seizoenen van één club overlappen niet in datums.
ALTER TABLE seizoen ADD CONSTRAINT seizoen_geen_overlap
  EXCLUDE USING gist (club_id WITH =, daterange(startdatum, einddatum, '[]') WITH &&);
--> statement-breakpoint

-- D4: perioden van onbeschikbaarheid van één speler overlappen niet (open einde = tot nader order).
ALTER TABLE beschikbaarheid ADD CONSTRAINT beschikbaarheid_geen_overlap
  EXCLUDE USING gist (speler_id WITH =, daterange(van, tot, '[]') WITH &&);
--> statement-breakpoint

-- 4.5: maximaal 5 vaste trainingen per team.
CREATE FUNCTION controleer_max_vaste_trainingen() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT count(*) FROM vaste_training WHERE team_id = NEW.team_id AND id <> NEW.id) >= 5 THEN
    RAISE EXCEPTION 'Een team heeft maximaal 5 vaste trainingen'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'vaste_training_maximaal_5';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
CREATE TRIGGER maximaal_5 BEFORE INSERT OR UPDATE OF team_id ON vaste_training
  FOR EACH ROW EXECUTE FUNCTION controleer_max_vaste_trainingen();
--> statement-breakpoint

-------------------------------------------------------------------------------
-- 3. Row-level security
-------------------------------------------------------------------------------

-- Elke tabel met gegevens van een club of een persoon: RLS aan, ook voor de eigenaar (FORCE).
-- Zonder beleid voor een rol ziet die rol niets.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    -- clubtabellen
    'seizoen', 'seizoen_concept', 'veteranencategorie', 'spelvorm', 'lichting', 'lichting_categorie',
    'accommodatie', 'veld', 'team', 'vaste_training', 'speler', 'contactpersoon', 'beschikbaarheid',
    'teamlidmaatschap', 'spelerimport', 'spelerimport_regel', 'staflid', 'staflid_lichting', 'stafrol',
    'uitnodiging', 'privacyverzoek', 'logboek', 'club', 'abonnement', 'abonnement_uitzondering',
    -- accounts en inloggen (regels voor inloggen volgen in stap 2, authenticatie)
    'account', 'sessie', 'vertrouwd_apparaat', 'herstelcode', 'account_token', 'inlogpoging'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
  END LOOP;
END
$$;
--> statement-breakpoint

-- De api-rol ziet en wijzigt in clubtabellen alleen de rijen van de club uit de context.
-- Het logboek staat hier ook bij; daar krijgt de api-rol hieronder alleen lees- en toevoegrecht.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'seizoen', 'seizoen_concept', 'veteranencategorie', 'spelvorm', 'lichting', 'lichting_categorie',
    'accommodatie', 'veld', 'team', 'vaste_training', 'speler', 'contactpersoon', 'beschikbaarheid',
    'teamlidmaatschap', 'spelerimport', 'spelerimport_regel', 'staflid', 'staflid_lichting', 'stafrol',
    'uitnodiging', 'privacyverzoek', 'logboek'
  ]
  LOOP
    EXECUTE format(
      'CREATE POLICY api_eigen_club ON %I TO langshetveld_api USING (club_id = huidige_club()) WITH CHECK (club_id = huidige_club())',
      t);
    IF t = 'logboek' THEN
      EXECUTE format('GRANT SELECT, INSERT ON %I TO langshetveld_api', t);
    ELSE
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO langshetveld_api', t);
    END IF;
  END LOOP;
END
$$;
--> statement-breakpoint

-- Club: de api-rol leest en wijzigt alleen de eigen club; status (archiveren) is voor platformbeheer.
CREATE POLICY api_eigen_club ON club TO langshetveld_api
  USING (id = huidige_club()) WITH CHECK (id = huidige_club());
--> statement-breakpoint
GRANT SELECT ON club TO langshetveld_api;
--> statement-breakpoint
GRANT UPDATE (naam, korte_naam, plaats, logo, kleur_1, kleur_2, kleur_3, knvb_relatiecode,
  bewaartermijn_seizoenen, evaluaties_zichtbaar_voor, profielfotos_spelers, tweestap_verplicht_staf,
  welkomstchecklist_verborgen) ON club TO langshetveld_api;
--> statement-breakpoint

-- Abonnement en uitzonderingen: de club leest ze (S07, API-08), zonder de notitie van platformbeheer.
CREATE POLICY api_eigen_club ON abonnement FOR SELECT TO langshetveld_api USING (club_id = huidige_club());
--> statement-breakpoint
GRANT SELECT (club_id, versie, status, ingangsdatum, einddatum, aangemaakt_op, aangemaakt_door,
  gewijzigd_op, gewijzigd_door) ON abonnement TO langshetveld_api;
--> statement-breakpoint
CREATE POLICY api_eigen_club ON abonnement_uitzondering FOR SELECT TO langshetveld_api
  USING (club_id = huidige_club());
--> statement-breakpoint
GRANT SELECT ON abonnement_uitzondering TO langshetveld_api;
--> statement-breakpoint

-- Account (D1): de api-rol ziet het eigen account en de accounts van stafleden van de eigen club
-- (de subquery op staflid valt zelf onder de clubscheiding). Wachtwoord en tweestapsgeheim zijn
-- niet leesbaar; aanmaken en verwijderen gaat via vaste functies (zie 5).
CREATE POLICY api_eigen_club ON account TO langshetveld_api
  USING (id = huidig_account() OR EXISTS (SELECT 1 FROM staflid s WHERE s.account_id = account.id))
  WITH CHECK (id = huidig_account() OR EXISTS (SELECT 1 FROM staflid s WHERE s.account_id = account.id));
--> statement-breakpoint
GRANT SELECT (id, email, voornaam, achternaam, telefoon, diplomas, diploma_toelichting, profielfoto,
  status, tweestap_actief_sinds, is_platformbeheerder, laatst_ingelogd_op, aangemaakt_op, aangemaakt_door,
  gewijzigd_op, gewijzigd_door) ON account TO langshetveld_api;
--> statement-breakpoint
GRANT UPDATE (voornaam, achternaam, telefoon, diplomas, diploma_toelichting, profielfoto)
  ON account TO langshetveld_api;
--> statement-breakpoint

-- Functiecatalogus en KNVB-standaarden: platformgegevens zonder persoonsgegevens; lezen voor iedereen.
GRANT SELECT ON functie, knvb_standaard, knvb_standaard_regel TO langshetveld_api;
--> statement-breakpoint

-------------------------------------------------------------------------------
-- 4. Platformbeheer (D7): alleen platformgegevens, geen clubgegevens
-------------------------------------------------------------------------------
CREATE POLICY platform_alles ON club TO langshetveld_platform USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY platform_alles ON abonnement TO langshetveld_platform USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY platform_alles ON abonnement_uitzondering TO langshetveld_platform USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY platform_lezen ON account FOR SELECT TO langshetveld_platform USING (true);
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON club, abonnement TO langshetveld_platform;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON abonnement_uitzondering, knvb_standaard, knvb_standaard_regel
  TO langshetveld_platform;
--> statement-breakpoint
GRANT SELECT ON functie TO langshetveld_platform;
--> statement-breakpoint
GRANT SELECT (id, email, voornaam, achternaam, status, is_platformbeheerder, laatst_ingelogd_op, aangemaakt_op)
  ON account TO langshetveld_platform;
--> statement-breakpoint

-------------------------------------------------------------------------------
-- 5. Vaste databasefuncties
--    Eigenaar is langshetveld_functies; die rol heeft alleen de rechten die deze functies nodig
--    hebben. Niemand anders dan de genoemde rol mag een functie uitvoeren.
-------------------------------------------------------------------------------
CREATE POLICY functies_eigen_club ON logboek TO langshetveld_functies
  USING (club_id = huidige_club()) WITH CHECK (club_id = huidige_club());
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE, UPDATE (wijzigingen) ON logboek TO langshetveld_functies;
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['seizoen', 'team', 'staflid', 'stafrol', 'uitnodiging', 'account'] LOOP
    EXECUTE format('CREATE POLICY functies_lezen ON %I FOR SELECT TO langshetveld_functies USING (true)', t);
    EXECUTE format('GRANT SELECT ON %I TO langshetveld_functies', t);
  END LOOP;
END
$$;
--> statement-breakpoint
CREATE POLICY functies_toevoegen ON account FOR INSERT TO langshetveld_functies WITH CHECK (true);
--> statement-breakpoint
CREATE POLICY functies_verwijderen ON account FOR DELETE TO langshetveld_functies USING (true);
--> statement-breakpoint
GRANT INSERT, DELETE ON account TO langshetveld_functies;
--> statement-breakpoint

-- D6: wis de persoonsgegevens van een speler of staflid uit de oude en nieuwe waarden in het
-- logboek van de eigen club, en leg het wissen zelf vast. Geeft het aantal gewiste regels terug.
CREATE FUNCTION logboek_wis_persoon(p_persoonsoort text, p_persoon_id uuid) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  aantal integer;
BEGIN
  IF huidige_club() IS NULL THEN
    RAISE EXCEPTION 'Geen club in de context';
  END IF;
  IF p_persoonsoort NOT IN ('speler', 'staflid') THEN
    RAISE EXCEPTION 'Onbekende persoonsoort: %', p_persoonsoort;
  END IF;

  UPDATE logboek l
  SET wijzigingen = (
    SELECT jsonb_agg(
      CASE WHEN jsonb_typeof(e) = 'object'
        THEN e || jsonb_build_object('oud', 'gewist', 'nieuw', 'gewist')
        ELSE to_jsonb('gewist'::text) END)
    FROM jsonb_array_elements(l.wijzigingen) e)
  WHERE l.club_id = huidige_club()
    AND l.wijzigingen IS NOT NULL
    AND jsonb_array_length(l.wijzigingen) > 0
    AND CASE p_persoonsoort WHEN 'speler' THEN l.speler_id = p_persoon_id ELSE l.staflid_id = p_persoon_id END;
  GET DIAGNOSTICS aantal = ROW_COUNT;

  INSERT INTO logboek (club_id, actor_staflid_id, kanaal, actie, objecttype, object_id, speler_id, staflid_id)
  VALUES (
    huidige_club(), huidig_staflid(), 'systeem', 'persoonsgegevens_gewist', p_persoonsoort, p_persoon_id,
    CASE WHEN p_persoonsoort = 'speler' THEN p_persoon_id END,
    CASE WHEN p_persoonsoort = 'staflid' THEN p_persoon_id END);

  RETURN aantal;
END
$$;
--> statement-breakpoint

-- S22: logboekregels ouder dan 2 jaar verwijderen, voor de club uit de context (nachtelijke taak).
CREATE FUNCTION logboek_opschonen() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  aantal integer;
BEGIN
  IF huidige_club() IS NULL THEN
    RAISE EXCEPTION 'Geen club in de context';
  END IF;
  DELETE FROM logboek WHERE club_id = huidige_club() AND tijd < now() - interval '2 years';
  GET DIAGNOSTICS aantal = ROW_COUNT;
  RETURN aantal;
END
$$;
--> statement-breakpoint

-- D2 en S20: zoek het account bij een e-mailadres, of maak een niet-geactiveerd account aan.
-- Alleen met een club in de context (een uitnodiging hoort altijd bij een club).
CREATE FUNCTION account_voor_uitnodiging(p_email text, p_voornaam text, p_achternaam text)
RETURNS TABLE (account_id uuid, bestond boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  gevonden uuid;
BEGIN
  IF huidige_club() IS NULL THEN
    RAISE EXCEPTION 'Geen club in de context';
  END IF;
  SELECT a.id INTO gevonden FROM account a WHERE lower(a.email) = lower(trim(p_email));
  IF gevonden IS NOT NULL THEN
    RETURN QUERY SELECT gevonden, true;
    RETURN;
  END IF;
  INSERT INTO account (email, voornaam, achternaam)
  VALUES (lower(trim(p_email)), p_voornaam, p_achternaam)
  RETURNING id INTO gevonden;
  RETURN QUERY SELECT gevonden, false;
END
$$;
--> statement-breakpoint

-- D2: na intrekken van een uitnodiging het account verwijderen als het nooit is geactiveerd
-- en bij geen enkele club meer een staflid heeft. Geeft aan of het account is verwijderd.
CREATE FUNCTION account_verwijder_indien_ongebruikt(p_account_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF huidige_club() IS NULL THEN
    RAISE EXCEPTION 'Geen club in de context';
  END IF;
  DELETE FROM account a
  WHERE a.id = p_account_id
    AND a.status = 'niet_geactiveerd'
    AND NOT EXISTS (SELECT 1 FROM staflid s WHERE s.account_id = a.id);
  RETURN FOUND;
END
$$;
--> statement-breakpoint

-- D7 en P01: kerncijfers per club, alleen aantallen.
CREATE FUNCTION platform_kerncijfers()
RETURNS TABLE (club_id uuid, actieve_teams bigint, actieve_gebruikers bigint, open_uitnodigingen bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT
    c.id,
    (SELECT count(*) FROM team t JOIN seizoen z ON z.id = t.seizoen_id
      WHERE t.club_id = c.id AND t.status = 'actief' AND z.status = 'actief'),
    (SELECT count(*) FROM staflid s JOIN account a ON a.id = s.account_id
      WHERE s.club_id = c.id AND s.status = 'actief' AND a.status = 'actief'),
    (SELECT count(*) FROM uitnodiging u WHERE u.club_id = c.id AND u.status IN ('gepland', 'verstuurd'))
  FROM club c
$$;
--> statement-breakpoint

-- D7 en P01: de clubbeheerders per club (naam, e-mailadres, laatst ingelogd); geen spelersgegevens.
CREATE FUNCTION platform_clubbeheerders()
RETURNS TABLE (club_id uuid, account_id uuid, voornaam text, achternaam text, email text,
  status text, laatst_ingelogd_op timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT s.club_id, a.id, a.voornaam, a.achternaam, a.email, a.status, a.laatst_ingelogd_op
  FROM staflid s JOIN account a ON a.id = s.account_id
  WHERE s.clubrol = 'clubbeheerder' AND s.status = 'actief'
$$;
--> statement-breakpoint

-- De platformfuncties lezen club; geef de functierol daar leesrecht op.
CREATE POLICY functies_lezen ON club FOR SELECT TO langshetveld_functies USING (true);
--> statement-breakpoint
GRANT SELECT ON club TO langshetveld_functies;
--> statement-breakpoint

-- Voor het overdragen van functies moet de nieuwe eigenaar tijdelijk CREATE op het schema hebben.
GRANT CREATE ON SCHEMA public TO langshetveld_functies;
--> statement-breakpoint
-- Eigenaar van een vaste functie wordt langshetveld_functies, als dat kan. Bij Scaleway is de beheergebruiker
-- geen superuser en mag hij CREATE op schema public niet doorgeven; een nieuwe eigenaar heeft dat nodig.
-- Daar blijft de beheergebruiker eigenaar (besluit D10m in docs/requirements/04-datamodel.md). Hij erft de
-- rechten en het beleid van langshetveld_functies, dus de row-level security blijft gelijk.
CREATE OR REPLACE FUNCTION zet_functie_eigenaar(p_functie text) RETURNS void
LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT rolsuper FROM pg_roles WHERE rolname = current_user)
     OR has_schema_privilege('langshetveld_functies', 'public', 'CREATE') THEN
    EXECUTE format('ALTER FUNCTION %s OWNER TO langshetveld_functies', p_functie);
  END IF;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION zet_functie_eigenaar(text) FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE
  f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'logboek_wis_persoon(text, uuid)', 'logboek_opschonen()',
    'account_voor_uitnodiging(text, text, text)', 'account_verwijder_indien_ongebruikt(uuid)',
    'platform_kerncijfers()', 'platform_clubbeheerders()'
  ]
  LOOP
    PERFORM zet_functie_eigenaar(f);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
  END LOOP;
END
$$;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM langshetveld_functies;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION logboek_wis_persoon(text, uuid), logboek_opschonen(),
  account_voor_uitnodiging(text, text, text), account_verwijder_indien_ongebruikt(uuid)
  TO langshetveld_api;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION platform_kerncijfers(), platform_clubbeheerders() TO langshetveld_platform;
