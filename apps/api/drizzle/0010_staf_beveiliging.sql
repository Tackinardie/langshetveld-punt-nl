-- S20 en S29: vóór het uitnodigen meldt het scherm of het e-mailadres al een account heeft ("De rollen
-- worden direct toegevoegd") en of dat account al is geactiveerd. De api-rol ziet alleen accounts van
-- stafleden van de eigen club; deze functie geeft voor één e-mailadres alleen de status, geen naam of
-- andere gegevens. Alleen met een club in de context.
CREATE FUNCTION account_status_bij_email(p_email text) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  gevonden text;
BEGIN
  IF huidige_club() IS NULL THEN
    RAISE EXCEPTION 'Geen club in de context';
  END IF;
  SELECT a.status INTO gevonden FROM account a WHERE lower(a.email) = lower(trim(p_email));
  RETURN gevonden;
END
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA public TO langshetveld_functies;
--> statement-breakpoint
ALTER FUNCTION account_status_bij_email(text) OWNER TO langshetveld_functies;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA public FROM langshetveld_functies;
--> statement-breakpoint
REVOKE ALL ON FUNCTION account_status_bij_email(text) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION account_status_bij_email(text) TO langshetveld_api;
