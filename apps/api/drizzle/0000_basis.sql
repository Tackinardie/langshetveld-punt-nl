-- Basis voor het datamodel (besluiten D1–D10 in docs/requirements/04-datamodel.md):
-- extensies, databaserollen en de hulpfuncties waar de tabellen op leunen.

-- Uitsluitingsregels (seizoenen en beschikbaarheid mogen niet overlappen) gebruiken btree_gist.
CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint

-- D10d: rollen zonder inlogrecht. De API logt in met een eigen gebruiker die lid is van
-- langshetveld_api en langshetveld_platform, en kiest per transactie de rol met SET LOCAL ROLE.
-- langshetveld_functies is eigenaar van de vaste databasefuncties (D6, D7) en logt nooit in.
-- Rollen gelden voor de hele server. Gelijktijdige migraties (bijvoorbeeld parallelle tests)
-- kunnen dezelfde rol tegelijk aanmaken; die fout wordt hier opgevangen.
DO $$
DECLARE
  rol text;
BEGIN
  FOREACH rol IN ARRAY ARRAY['langshetveld_api', 'langshetveld_platform', 'langshetveld_functies'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = rol) THEN
      BEGIN
        EXECUTE format('CREATE ROLE %I NOLOGIN NOBYPASSRLS', rol);
      EXCEPTION WHEN duplicate_object OR unique_violation THEN
        NULL;
      END;
    END IF;
  END LOOP;
  -- De eigenaar van het schema moet functies aan langshetveld_functies kunnen overdragen.
  IF NOT pg_has_role(current_user, 'langshetveld_functies', 'MEMBER') THEN
    EXECUTE format('GRANT langshetveld_functies TO %I', current_user);
  END IF;
END
$$;
--> statement-breakpoint

-- D10a: UUID versie 7 (tijdgeordend). PostgreSQL 16 heeft hier nog geen eigen functie voor.
CREATE OR REPLACE FUNCTION uuid_v7() RETURNS uuid
LANGUAGE sql VOLATILE PARALLEL SAFE AS $$
  SELECT encode(
    set_bit(
      set_bit(
        overlay(uuid_send(gen_random_uuid())
          PLACING substring(int8send((extract(epoch FROM clock_timestamp()) * 1000)::bigint) FROM 3)
          FROM 1 FOR 6),
        52, 1),
      53, 1),
    'hex')::uuid
$$;
--> statement-breakpoint

-- D10e: de context van het verzoek, per transactie gezet met set_config(..., true).
-- Zonder club is huidige_club() leeg en ziet de api-rol niets.
CREATE OR REPLACE FUNCTION huidige_club() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT nullif(current_setting('app.club_id', true), '')::uuid
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION huidig_account() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT nullif(current_setting('app.account_id', true), '')::uuid
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION huidig_staflid() RETURNS uuid
LANGUAGE sql STABLE PARALLEL SAFE AS $$
  SELECT nullif(current_setting('app.staflid_id', true), '')::uuid
$$;
--> statement-breakpoint

-- D10g: technische velden. "Door" is het staflid uit de context, anders het account
-- (platformbeheer), anders leeg (systeem). Aangemaakt op/door kunnen niet worden gewijzigd.
CREATE OR REPLACE FUNCTION zet_technische_velden() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  door uuid := coalesce(huidig_staflid(), huidig_account());
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.aangemaakt_op := coalesce(NEW.aangemaakt_op, now());
    NEW.aangemaakt_door := coalesce(NEW.aangemaakt_door, door);
    NEW.gewijzigd_op := NEW.aangemaakt_op;
    NEW.gewijzigd_door := NEW.aangemaakt_door;
  ELSE
    NEW.aangemaakt_op := OLD.aangemaakt_op;
    NEW.aangemaakt_door := OLD.aangemaakt_door;
    NEW.gewijzigd_op := now();
    NEW.gewijzigd_door := door;
  END IF;
  RETURN NEW;
END
$$;
