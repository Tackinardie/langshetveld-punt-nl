CREATE TABLE "abonnement" (
	"club_id" uuid PRIMARY KEY NOT NULL,
	"versie" text DEFAULT 'topklasse' NOT NULL,
	"status" text DEFAULT 'pilot' NOT NULL,
	"ingangsdatum" date DEFAULT current_date NOT NULL,
	"einddatum" date,
	"notitie" varchar(500),
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "abonnement_versie" CHECK ("abonnement"."versie" in ('aftrap', 'selectie', 'topklasse')),
	CONSTRAINT "abonnement_status" CHECK ("abonnement"."status" in ('pilot', 'proef', 'actief', 'opgezegd', 'verlopen')),
	CONSTRAINT "abonnement_einddatum_verplicht" CHECK ("abonnement"."status" not in ('proef', 'opgezegd') or "abonnement"."einddatum" is not null),
	CONSTRAINT "abonnement_einddatum_na_ingang" CHECK ("abonnement"."einddatum" is null or "abonnement"."einddatum" >= "abonnement"."ingangsdatum")
);
--> statement-breakpoint
CREATE TABLE "abonnement_uitzondering" (
	"club_id" uuid NOT NULL,
	"functie_code" varchar(60) NOT NULL,
	"stand" text NOT NULL,
	"reden" varchar(500) NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "abonnement_uitzondering_pk" PRIMARY KEY("club_id","functie_code"),
	CONSTRAINT "abonnement_uitzondering_stand" CHECK ("abonnement_uitzondering"."stand" in ('aan', 'uit'))
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"email" varchar(254) NOT NULL,
	"voornaam" varchar(40) NOT NULL,
	"achternaam" varchar(60) NOT NULL,
	"telefoon" varchar(20),
	"diplomas" text[] DEFAULT '{}'::text[] NOT NULL,
	"diploma_toelichting" varchar(200),
	"profielfoto" text,
	"status" text DEFAULT 'niet_geactiveerd' NOT NULL,
	"wachtwoord_hash" text,
	"wachtwoord_gewijzigd_op" timestamp with time zone,
	"tweestap_geheim" text,
	"tweestap_actief_sinds" timestamp with time zone,
	"is_platformbeheerder" boolean DEFAULT false NOT NULL,
	"laatst_ingelogd_op" timestamp with time zone,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "account_status" CHECK ("account"."status" in ('niet_geactiveerd', 'actief')),
	CONSTRAINT "account_actief_heeft_wachtwoord" CHECK ("account"."status" <> 'actief' or "account"."wachtwoord_hash" is not null)
);
--> statement-breakpoint
CREATE TABLE "account_token" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"account_id" uuid NOT NULL,
	"soort" text NOT NULL,
	"token_hash" text NOT NULL,
	"nieuw_email" varchar(254),
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"verloopt_op" timestamp with time zone NOT NULL,
	"gebruikt_op" timestamp with time zone,
	CONSTRAINT "account_token_uniek" UNIQUE("token_hash"),
	CONSTRAINT "account_token_soort" CHECK ("account_token"."soort" in ('wachtwoord_herstel', 'email_bevestigen')),
	CONSTRAINT "account_token_nieuw_email" CHECK (("account_token"."soort" = 'email_bevestigen') = ("account_token"."nieuw_email" is not null))
);
--> statement-breakpoint
CREATE TABLE "club" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"naam" varchar(80) NOT NULL,
	"korte_naam" varchar(20),
	"plaats" varchar(60) NOT NULL,
	"logo" text,
	"kleur_1" varchar(7),
	"kleur_2" varchar(7),
	"kleur_3" varchar(7),
	"knvb_relatiecode" varchar(20),
	"status" text DEFAULT 'actief' NOT NULL,
	"bewaartermijn_seizoenen" smallint DEFAULT 2 NOT NULL,
	"evaluaties_zichtbaar_voor" text[] DEFAULT array['coach', 'technisch_coordinator']::text[] NOT NULL,
	"profielfotos_spelers" boolean DEFAULT false NOT NULL,
	"tweestap_verplicht_staf" boolean DEFAULT false NOT NULL,
	"welkomstchecklist_verborgen" boolean DEFAULT false NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "club_status" CHECK ("club"."status" in ('actief', 'gearchiveerd')),
	CONSTRAINT "club_kleur_1" CHECK ("club"."kleur_1" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "club_kleur_2" CHECK ("club"."kleur_2" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "club_kleur_3" CHECK ("club"."kleur_3" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "club_bewaartermijn" CHECK ("club"."bewaartermijn_seizoenen" in (1, 2, 3)),
	CONSTRAINT "club_evaluaties_zichtbaar_voor" CHECK ("club"."evaluaties_zichtbaar_voor" <@ array['coach', 'trainer', 'assistent', 'teammanager', 'technisch_coordinator', 'clubbeheerder']::text[])
);
--> statement-breakpoint
CREATE TABLE "functie" (
	"code" varchar(60) PRIMARY KEY NOT NULL,
	"naam" varchar(120) NOT NULL,
	"volgorde" smallint NOT NULL,
	"aftrap" boolean NOT NULL,
	"selectie" boolean NOT NULL,
	"topklasse" boolean NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid
);
--> statement-breakpoint
CREATE TABLE "herstelcode" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"account_id" uuid NOT NULL,
	"code_hash" text NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gebruikt_op" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "inlogpoging" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"email" varchar(254) NOT NULL,
	"gelukt" boolean NOT NULL,
	"ip_adres" "inet",
	"tijd" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "knvb_standaard" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"seizoen" varchar(9) NOT NULL,
	"status" text DEFAULT 'concept' NOT NULL,
	"gepubliceerd_op" timestamp with time zone,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "knvb_standaard_seizoen_uniek" UNIQUE("seizoen"),
	CONSTRAINT "knvb_standaard_seizoen" CHECK ("knvb_standaard"."seizoen" ~ '^[0-9]{4}-[0-9]{4}$'),
	CONSTRAINT "knvb_standaard_status" CHECK ("knvb_standaard"."status" in ('concept', 'gepubliceerd'))
);
--> statement-breakpoint
CREATE TABLE "knvb_standaard_regel" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"knvb_standaard_id" uuid NOT NULL,
	"categorie" text NOT NULL,
	"spelvorm" smallint NOT NULL,
	"periodes" smallint NOT NULL,
	"minuten_per_periode" smallint NOT NULL,
	"time_out" boolean NOT NULL,
	"wisselregel" text NOT NULL,
	"max_wissels" smallint,
	"veldafmeting" text NOT NULL,
	"bron_url" text,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "knvb_standaard_regel_categorie_uniek" UNIQUE("knvb_standaard_id","categorie"),
	CONSTRAINT "knvb_standaard_regel_categorie" CHECK ("knvb_standaard_regel"."categorie" in ('O7', 'O8', 'O9', 'O10', 'O11', 'O12', 'O13', 'O14', 'O15', 'O16', 'O17', 'O18', 'O19', 'heren', 'vrouwen', 'G')),
	CONSTRAINT "knvb_standaard_regel_spelvorm" CHECK ("knvb_standaard_regel"."spelvorm" in (4, 6, 8, 9, 11)),
	CONSTRAINT "knvb_standaard_regel_periodes" CHECK ("knvb_standaard_regel"."periodes" in (1, 2, 4)),
	CONSTRAINT "knvb_standaard_regel_minuten" CHECK ("knvb_standaard_regel"."minuten_per_periode" between 5 and 45),
	CONSTRAINT "knvb_standaard_regel_wisselregel" CHECK ("knvb_standaard_regel"."wisselregel" in ('doorlopend', 'maximaal')),
	CONSTRAINT "knvb_standaard_regel_max_wissels" CHECK (("knvb_standaard_regel"."wisselregel" = 'maximaal') = ("knvb_standaard_regel"."max_wissels" is not null)),
	CONSTRAINT "knvb_standaard_regel_veldafmeting" CHECK ("knvb_standaard_regel"."veldafmeting" in ('kwart', 'half', 'heel'))
);
--> statement-breakpoint
CREATE TABLE "sessie" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"account_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"apparaat" varchar(200),
	"ip_adres" "inet",
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"laatst_gebruikt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"verloopt_op" timestamp with time zone NOT NULL,
	"ingetrokken_op" timestamp with time zone,
	CONSTRAINT "sessie_token_uniek" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "vertrouwd_apparaat" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"account_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"verloopt_op" timestamp with time zone NOT NULL,
	"ingetrokken_op" timestamp with time zone,
	CONSTRAINT "vertrouwd_apparaat_token_uniek" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "accommodatie" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"naam" varchar(60) NOT NULL,
	"straat" varchar(80),
	"huisnummer" varchar(10),
	"postcode" varchar(7),
	"plaats" varchar(60),
	"plattegrond_achtergrond" text,
	"status" text DEFAULT 'actief' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "accommodatie_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "accommodatie_status" CHECK ("accommodatie"."status" in ('actief', 'gearchiveerd'))
);
--> statement-breakpoint
CREATE TABLE "lichting" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"naam" varchar(30) NOT NULL,
	"status" text DEFAULT 'actief' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "lichting_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "lichting_status" CHECK ("lichting"."status" in ('actief', 'gearchiveerd'))
);
--> statement-breakpoint
CREATE TABLE "lichting_categorie" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"lichting_id" uuid NOT NULL,
	"categorie" text NOT NULL,
	"leeftijdsklasse" smallint,
	"veteranencategorie_id" uuid,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "lichting_categorie_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "lichting_categorie_uniek" UNIQUE NULLS NOT DISTINCT("lichting_id","categorie","leeftijdsklasse","veteranencategorie_id"),
	CONSTRAINT "lichting_categorie_categorie" CHECK ("lichting_categorie"."categorie" in ('JO', 'MO', 'heren', 'vrouwen', 'G', 'veteranen')),
	CONSTRAINT "lichting_categorie_leeftijdsklasse" CHECK (("lichting_categorie"."categorie" in ('JO', 'MO')) = ("lichting_categorie"."leeftijdsklasse" is not null)),
	CONSTRAINT "lichting_categorie_leeftijdsklasse_bereik" CHECK ("lichting_categorie"."leeftijdsklasse" between 7 and 19),
	CONSTRAINT "lichting_categorie_veteranencategorie" CHECK (("lichting_categorie"."categorie" = 'veteranen') = ("lichting_categorie"."veteranencategorie_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "seizoen" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"naam" varchar(9) NOT NULL,
	"startdatum" date NOT NULL,
	"einddatum" date NOT NULL,
	"status" text DEFAULT 'in_voorbereiding' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "seizoen_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "seizoen_naam_uniek" UNIQUE("club_id","naam"),
	CONSTRAINT "seizoen_naam" CHECK ("seizoen"."naam" ~ '^[0-9]{4}-[0-9]{4}$'),
	CONSTRAINT "seizoen_status" CHECK ("seizoen"."status" in ('in_voorbereiding', 'actief', 'afgesloten')),
	CONSTRAINT "seizoen_einde_na_start" CHECK ("seizoen"."einddatum" > "seizoen"."startdatum")
);
--> statement-breakpoint
CREATE TABLE "seizoen_concept" (
	"club_id" uuid PRIMARY KEY NOT NULL,
	"stap" smallint DEFAULT 1 NOT NULL,
	"gegevens" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid
);
--> statement-breakpoint
CREATE TABLE "spelvorm" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"seizoen_id" uuid NOT NULL,
	"categorie" text,
	"veteranencategorie_id" uuid,
	"spelvorm" smallint NOT NULL,
	"periodes" smallint NOT NULL,
	"minuten_per_periode" smallint NOT NULL,
	"time_out" boolean NOT NULL,
	"wisselregel" text NOT NULL,
	"max_wissels" smallint,
	"veldafmeting" text NOT NULL,
	"bron" text DEFAULT 'knvb' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "spelvorm_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "spelvorm_categorie_uniek" UNIQUE("seizoen_id","categorie"),
	CONSTRAINT "spelvorm_veteranencategorie_uniek" UNIQUE("seizoen_id","veteranencategorie_id"),
	CONSTRAINT "spelvorm_categorie" CHECK ("spelvorm"."categorie" in ('O7', 'O8', 'O9', 'O10', 'O11', 'O12', 'O13', 'O14', 'O15', 'O16', 'O17', 'O18', 'O19', 'heren', 'vrouwen', 'G')),
	CONSTRAINT "spelvorm_een_categorie" CHECK (("spelvorm"."categorie" is null) <> ("spelvorm"."veteranencategorie_id" is null)),
	CONSTRAINT "spelvorm_bron" CHECK ("spelvorm"."bron" in ('knvb', 'aangepast')),
	CONSTRAINT "spelvorm_spelvorm" CHECK ("spelvorm"."spelvorm" in (4, 6, 8, 9, 11)),
	CONSTRAINT "spelvorm_periodes" CHECK ("spelvorm"."periodes" in (1, 2, 4)),
	CONSTRAINT "spelvorm_minuten" CHECK ("spelvorm"."minuten_per_periode" between 5 and 45),
	CONSTRAINT "spelvorm_wisselregel" CHECK ("spelvorm"."wisselregel" in ('doorlopend', 'maximaal')),
	CONSTRAINT "spelvorm_max_wissels" CHECK (("spelvorm"."wisselregel" = 'maximaal') = ("spelvorm"."max_wissels" is not null)),
	CONSTRAINT "spelvorm_veldafmeting" CHECK ("spelvorm"."veldafmeting" in ('kwart', 'half', 'heel'))
);
--> statement-breakpoint
CREATE TABLE "team" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"seizoen_id" uuid NOT NULL,
	"categorie" text NOT NULL,
	"leeftijdsklasse" smallint,
	"veteranencategorie_id" uuid,
	"volgnummer" smallint NOT NULL,
	"spelvorm" smallint NOT NULL,
	"periodes" smallint NOT NULL,
	"minuten_per_periode" smallint NOT NULL,
	"time_out" boolean NOT NULL,
	"wisselregel" text NOT NULL,
	"max_wissels" smallint,
	"veldafmeting" text NOT NULL,
	"spelvorm_afwijkend" boolean DEFAULT false NOT NULL,
	"niveau" varchar(30),
	"status" text DEFAULT 'actief' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "team_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "team_club_id_id_seizoen_uniek" UNIQUE("club_id","id","seizoen_id"),
	CONSTRAINT "team_naam_uniek" UNIQUE NULLS NOT DISTINCT("seizoen_id","categorie","leeftijdsklasse","veteranencategorie_id","volgnummer"),
	CONSTRAINT "team_volgnummer" CHECK ("team"."volgnummer" between 1 and 20),
	CONSTRAINT "team_status" CHECK ("team"."status" in ('actief', 'gearchiveerd')),
	CONSTRAINT "team_categorie" CHECK ("team"."categorie" in ('JO', 'MO', 'heren', 'vrouwen', 'G', 'veteranen')),
	CONSTRAINT "team_leeftijdsklasse" CHECK (("team"."categorie" in ('JO', 'MO')) = ("team"."leeftijdsklasse" is not null)),
	CONSTRAINT "team_leeftijdsklasse_bereik" CHECK ("team"."leeftijdsklasse" between 7 and 19),
	CONSTRAINT "team_veteranencategorie" CHECK (("team"."categorie" = 'veteranen') = ("team"."veteranencategorie_id" is not null)),
	CONSTRAINT "team_spelvorm" CHECK ("team"."spelvorm" in (4, 6, 8, 9, 11)),
	CONSTRAINT "team_periodes" CHECK ("team"."periodes" in (1, 2, 4)),
	CONSTRAINT "team_minuten" CHECK ("team"."minuten_per_periode" between 5 and 45),
	CONSTRAINT "team_wisselregel" CHECK ("team"."wisselregel" in ('doorlopend', 'maximaal')),
	CONSTRAINT "team_max_wissels" CHECK (("team"."wisselregel" = 'maximaal') = ("team"."max_wissels" is not null)),
	CONSTRAINT "team_veldafmeting" CHECK ("team"."veldafmeting" in ('kwart', 'half', 'heel'))
);
--> statement-breakpoint
CREATE TABLE "vaste_training" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"dag" smallint NOT NULL,
	"begintijd" time NOT NULL,
	"eindtijd" time NOT NULL,
	"veld_id" uuid,
	"deelveld" varchar(1),
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "vaste_training_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "vaste_training_dag" CHECK ("vaste_training"."dag" between 1 and 7),
	CONSTRAINT "vaste_training_tijd" CHECK ("vaste_training"."eindtijd" > "vaste_training"."begintijd"),
	CONSTRAINT "vaste_training_deelveld" CHECK ("vaste_training"."deelveld" in ('A', 'B', 'C', 'D')),
	CONSTRAINT "vaste_training_deelveld_heeft_veld" CHECK ("vaste_training"."deelveld" is null or "vaste_training"."veld_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "veld" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"accommodatie_id" uuid NOT NULL,
	"naam" varchar(30) NOT NULL,
	"ondergrond" text NOT NULL,
	"afmeting" text NOT NULL,
	"verlichting" boolean NOT NULL,
	"opdeling" text DEFAULT 'niet' NOT NULL,
	"positie_x" real,
	"positie_y" real,
	"draaiing" smallint,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "veld_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "veld_ondergrond" CHECK ("veld"."ondergrond" in ('kunstgras', 'natuurgras')),
	CONSTRAINT "veld_afmeting" CHECK ("veld"."afmeting" in ('kwart', 'half', 'heel')),
	CONSTRAINT "veld_opdeling" CHECK ("veld"."opdeling" in ('niet', 'helften', 'kwarten')),
	CONSTRAINT "veld_draaiing" CHECK ("veld"."draaiing" in (0, 90, 180, 270))
);
--> statement-breakpoint
CREATE TABLE "veteranencategorie" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"naam" varchar(20) NOT NULL,
	"status" text DEFAULT 'actief' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "veteranencategorie_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "veteranencategorie_status" CHECK ("veteranencategorie"."status" in ('actief', 'gearchiveerd'))
);
--> statement-breakpoint
CREATE TABLE "beschikbaarheid" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"speler_id" uuid NOT NULL,
	"soort" text NOT NULL,
	"van" date NOT NULL,
	"tot" date,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "beschikbaarheid_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "beschikbaarheid_soort" CHECK ("beschikbaarheid"."soort" in ('geblesseerd', 'geschorst', 'afwezig')),
	CONSTRAINT "beschikbaarheid_periode" CHECK ("beschikbaarheid"."tot" is null or "beschikbaarheid"."tot" >= "beschikbaarheid"."van")
);
--> statement-breakpoint
CREATE TABLE "contactpersoon" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"speler_id" uuid NOT NULL,
	"volgorde" smallint NOT NULL,
	"naam" varchar(80) NOT NULL,
	"relatie" varchar(30),
	"email" varchar(254),
	"telefoon" varchar(20),
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "contactpersoon_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "contactpersoon_volgorde_uniek" UNIQUE("speler_id","volgorde"),
	CONSTRAINT "contactpersoon_volgorde" CHECK ("contactpersoon"."volgorde" between 1 and 2)
);
--> statement-breakpoint
CREATE TABLE "speler" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"voornaam" varchar(40),
	"tussenvoegsel" varchar(15),
	"achternaam" varchar(60),
	"geboortejaar" smallint NOT NULL,
	"geslacht" text,
	"knvb_relatienummer" varchar(20),
	"voorkeursvoet" text,
	"voorkeursposities" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" text DEFAULT 'actief' NOT NULL,
	"vertrekdatum" date,
	"geanonimiseerd_op" timestamp with time zone,
	"profielfoto" text,
	"foto_toestemming" boolean,
	"foto_toestemming_datum" date,
	"foto_toestemming_door" uuid,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "speler_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "speler_geboortejaar" CHECK ("speler"."geboortejaar" >= 1940),
	CONSTRAINT "speler_geslacht" CHECK ("speler"."geslacht" in ('jongen_man', 'meisje_vrouw', 'anders')),
	CONSTRAINT "speler_voorkeursvoet" CHECK ("speler"."voorkeursvoet" in ('links', 'rechts', 'beide')),
	CONSTRAINT "speler_voorkeursposities" CHECK ("speler"."voorkeursposities" <@ array['keeper', 'verdediger', 'middenvelder', 'aanvaller']::text[]),
	CONSTRAINT "speler_status" CHECK ("speler"."status" in ('actief', 'vertrokken', 'geanonimiseerd')),
	CONSTRAINT "speler_naam_verplicht" CHECK ("speler"."status" = 'geanonimiseerd' or ("speler"."voornaam" is not null and "speler"."achternaam" is not null)),
	CONSTRAINT "speler_geanonimiseerd_zonder_gegevens" CHECK ("speler"."status" <> 'geanonimiseerd' or ("speler"."voornaam" is null and "speler"."tussenvoegsel" is null and "speler"."achternaam" is null and "speler"."knvb_relatienummer" is null and "speler"."profielfoto" is null and "speler"."geanonimiseerd_op" is not null)),
	CONSTRAINT "speler_vertrekdatum" CHECK ("speler"."status" = 'actief' or "speler"."vertrekdatum" is not null),
	CONSTRAINT "speler_foto_alleen_met_toestemming" CHECK ("speler"."profielfoto" is null or "speler"."foto_toestemming" = true)
);
--> statement-breakpoint
CREATE TABLE "spelerimport" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"bestandsnaam" varchar(200) NOT NULL,
	"status" text DEFAULT 'bezig' NOT NULL,
	"aantal_nieuw" integer DEFAULT 0 NOT NULL,
	"aantal_bijgewerkt" integer DEFAULT 0 NOT NULL,
	"aantal_fout" integer DEFAULT 0 NOT NULL,
	"afgerond_op" timestamp with time zone,
	"ongedaan_gemaakt_op" timestamp with time zone,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "spelerimport_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "spelerimport_status" CHECK ("spelerimport"."status" in ('bezig', 'afgerond', 'mislukt', 'ongedaan_gemaakt'))
);
--> statement-breakpoint
CREATE TABLE "spelerimport_regel" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"import_id" uuid NOT NULL,
	"speler_id" uuid NOT NULL,
	"soort" text NOT NULL,
	"oude_waarden" jsonb,
	"nieuwe_waarden" jsonb NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "spelerimport_regel_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "spelerimport_regel_soort" CHECK ("spelerimport_regel"."soort" in ('nieuw', 'bijgewerkt'))
);
--> statement-breakpoint
CREATE TABLE "teamlidmaatschap" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"seizoen_id" uuid NOT NULL,
	"speler_id" uuid NOT NULL,
	"type" text DEFAULT 'vast' NOT NULL,
	"rugnummer" smallint,
	"begonnen_op" date DEFAULT current_date NOT NULL,
	"beeindigd_op" date,
	"einde_reden" text,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "teamlidmaatschap_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "teamlidmaatschap_type" CHECK ("teamlidmaatschap"."type" in ('vast', 'invaller')),
	CONSTRAINT "teamlidmaatschap_rugnummer" CHECK ("teamlidmaatschap"."rugnummer" between 1 and 99),
	CONSTRAINT "teamlidmaatschap_einde_reden" CHECK ("teamlidmaatschap"."einde_reden" in ('uit_team_gehaald', 'verplaatst', 'team_gearchiveerd', 'vertrokken', 'ingetrokken')),
	CONSTRAINT "teamlidmaatschap_einde_compleet" CHECK (("teamlidmaatschap"."beeindigd_op" is null) = ("teamlidmaatschap"."einde_reden" is null)),
	CONSTRAINT "teamlidmaatschap_einde_na_begin" CHECK ("teamlidmaatschap"."beeindigd_op" is null or "teamlidmaatschap"."beeindigd_op" >= "teamlidmaatschap"."begonnen_op")
);
--> statement-breakpoint
CREATE TABLE "staflid" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"account_id" uuid,
	"clubrol" text DEFAULT 'geen' NOT NULL,
	"tc_hele_club" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'actief' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "staflid_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "staflid_account_uniek" UNIQUE("club_id","account_id"),
	CONSTRAINT "staflid_clubrol" CHECK ("staflid"."clubrol" in ('geen', 'clubbeheerder', 'technisch_coordinator')),
	CONSTRAINT "staflid_status" CHECK ("staflid"."status" in ('actief', 'voormalig')),
	CONSTRAINT "staflid_actief_heeft_account" CHECK (("staflid"."status" = 'actief') = ("staflid"."account_id" is not null)),
	CONSTRAINT "staflid_bereik_alleen_tc" CHECK (not "staflid"."tc_hele_club" or "staflid"."clubrol" = 'technisch_coordinator')
);
--> statement-breakpoint
CREATE TABLE "staflid_lichting" (
	"club_id" uuid NOT NULL,
	"staflid_id" uuid NOT NULL,
	"lichting_id" uuid NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "staflid_lichting_pk" PRIMARY KEY("staflid_id","lichting_id")
);
--> statement-breakpoint
CREATE TABLE "stafrol" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"staflid_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"rol" text NOT NULL,
	"begonnen_op" date DEFAULT current_date NOT NULL,
	"beeindigd_op" date,
	"einde_reden" text,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "stafrol_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "stafrol_rol" CHECK ("stafrol"."rol" in ('coach', 'trainer', 'assistent', 'teammanager')),
	CONSTRAINT "stafrol_einde_reden" CHECK ("stafrol"."einde_reden" in ('uit_team_gehaald', 'verplaatst', 'team_gearchiveerd', 'vertrokken', 'ingetrokken')),
	CONSTRAINT "stafrol_einde_compleet" CHECK (("stafrol"."beeindigd_op" is null) = ("stafrol"."einde_reden" is null)),
	CONSTRAINT "stafrol_einde_na_begin" CHECK ("stafrol"."beeindigd_op" is null or "stafrol"."beeindigd_op" >= "stafrol"."begonnen_op")
);
--> statement-breakpoint
CREATE TABLE "uitnodiging" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"staflid_id" uuid NOT NULL,
	"soort" text DEFAULT 'activatie' NOT NULL,
	"email" varchar(254) NOT NULL,
	"token_hash" text,
	"status" text NOT NULL,
	"seizoen_id" uuid,
	"verstuurd_op" timestamp with time zone,
	"verstuurd_door" uuid,
	"verloopt_op" timestamp with time zone,
	"persoonlijke_boodschap" varchar(500),
	"nieuwe_aanvraag_op" timestamp with time zone,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "uitnodiging_token_uniek" UNIQUE("token_hash"),
	CONSTRAINT "uitnodiging_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "uitnodiging_soort" CHECK ("uitnodiging"."soort" in ('activatie', 'melding')),
	CONSTRAINT "uitnodiging_status" CHECK ("uitnodiging"."status" in ('gepland', 'verstuurd', 'geaccepteerd', 'verlopen', 'ingetrokken')),
	CONSTRAINT "uitnodiging_gepland_heeft_seizoen" CHECK ("uitnodiging"."status" <> 'gepland' or "uitnodiging"."seizoen_id" is not null),
	CONSTRAINT "uitnodiging_verstuurd_compleet" CHECK ("uitnodiging"."status" = 'gepland' or "uitnodiging"."verstuurd_op" is not null),
	CONSTRAINT "uitnodiging_activatie_heeft_token" CHECK ("uitnodiging"."soort" <> 'activatie' or "uitnodiging"."status" = 'gepland' or ("uitnodiging"."token_hash" is not null and "uitnodiging"."verloopt_op" is not null))
);
--> statement-breakpoint
CREATE TABLE "logboek" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"tijd" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_staflid_id" uuid,
	"kanaal" text NOT NULL,
	"actie" text NOT NULL,
	"objecttype" text NOT NULL,
	"object_id" uuid,
	"objectnaam" varchar(120),
	"speler_id" uuid,
	"staflid_id" uuid,
	"wijzigingen" jsonb,
	"referentie" varchar(120),
	"import_id" uuid,
	CONSTRAINT "logboek_kanaal" CHECK ("logboek"."kanaal" in ('beheermodule', 'coach_app', 'import', 'systeem', 'support')),
	CONSTRAINT "logboek_actie" CHECK ("logboek"."actie" in ('aangemaakt', 'gewijzigd', 'gearchiveerd', 'hersteld', 'verwijderd', 'ingezien', 'geimporteerd', 'import_ongedaan_gemaakt', 'geexporteerd', 'rol_toegekend', 'rol_ingetrokken', 'ingelogd', 'inloggen_mislukt', 'privacyverzoek', 'geanonimiseerd', 'persoonsgegevens_gewist')),
	CONSTRAINT "logboek_objecttype" CHECK ("logboek"."objecttype" in ('club', 'clubinstellingen', 'abonnement', 'seizoen', 'spelvorm', 'veteranencategorie', 'lichting', 'accommodatie', 'veld', 'team', 'vaste_training', 'speler', 'teamlidmaatschap', 'beschikbaarheid', 'contactpersoon', 'staflid', 'stafrol', 'uitnodiging', 'import', 'privacyverzoek')),
	CONSTRAINT "logboek_wijzigingen_lijst" CHECK ("logboek"."wijzigingen" is null or jsonb_typeof("logboek"."wijzigingen") = 'array')
);
--> statement-breakpoint
CREATE TABLE "privacyverzoek" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"persoonsoort" text NOT NULL,
	"persoon_id" uuid NOT NULL,
	"soort" text NOT NULL,
	"ingediend_door" text NOT NULL,
	"ontvangen_op" date NOT NULL,
	"uiterste_datum" date GENERATED ALWAYS AS ((ontvangen_op + interval '1 month')::date) STORED NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"afgehandeld_op" timestamp with time zone,
	"uitgevoerd_door" uuid,
	"uitkomst" varchar(500),
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "privacyverzoek_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "privacyverzoek_persoonsoort" CHECK ("privacyverzoek"."persoonsoort" in ('speler', 'staflid')),
	CONSTRAINT "privacyverzoek_soort" CHECK ("privacyverzoek"."soort" in ('inzage', 'export', 'correctie', 'anonimiseren', 'verwijderen')),
	CONSTRAINT "privacyverzoek_ingediend_door" CHECK ("privacyverzoek"."ingediend_door" in ('persoon', 'ouder_verzorger', 'anders')),
	CONSTRAINT "privacyverzoek_status" CHECK ("privacyverzoek"."status" in ('open', 'afgehandeld')),
	CONSTRAINT "privacyverzoek_afgehandeld_compleet" CHECK (("privacyverzoek"."status" = 'afgehandeld') = ("privacyverzoek"."afgehandeld_op" is not null))
);
--> statement-breakpoint
ALTER TABLE "abonnement" ADD CONSTRAINT "abonnement_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abonnement_uitzondering" ADD CONSTRAINT "abonnement_uitzondering_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "abonnement_uitzondering" ADD CONSTRAINT "abonnement_uitzondering_functie_code_functie_code_fk" FOREIGN KEY ("functie_code") REFERENCES "public"."functie"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account_token" ADD CONSTRAINT "account_token_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "herstelcode" ADD CONSTRAINT "herstelcode_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "knvb_standaard_regel" ADD CONSTRAINT "knvb_standaard_regel_knvb_standaard_id_knvb_standaard_id_fk" FOREIGN KEY ("knvb_standaard_id") REFERENCES "public"."knvb_standaard"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessie" ADD CONSTRAINT "sessie_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vertrouwd_apparaat" ADD CONSTRAINT "vertrouwd_apparaat_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accommodatie" ADD CONSTRAINT "accommodatie_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lichting" ADD CONSTRAINT "lichting_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lichting_categorie" ADD CONSTRAINT "lichting_categorie_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lichting_categorie" ADD CONSTRAINT "lichting_categorie_lichting_fk" FOREIGN KEY ("club_id","lichting_id") REFERENCES "public"."lichting"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lichting_categorie" ADD CONSTRAINT "lichting_categorie_veteranencategorie_fk" FOREIGN KEY ("club_id","veteranencategorie_id") REFERENCES "public"."veteranencategorie"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seizoen" ADD CONSTRAINT "seizoen_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "seizoen_concept" ADD CONSTRAINT "seizoen_concept_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spelvorm" ADD CONSTRAINT "spelvorm_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spelvorm" ADD CONSTRAINT "spelvorm_seizoen_fk" FOREIGN KEY ("club_id","seizoen_id") REFERENCES "public"."seizoen"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spelvorm" ADD CONSTRAINT "spelvorm_veteranencategorie_fk" FOREIGN KEY ("club_id","veteranencategorie_id") REFERENCES "public"."veteranencategorie"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_seizoen_fk" FOREIGN KEY ("club_id","seizoen_id") REFERENCES "public"."seizoen"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_veteranencategorie_fk" FOREIGN KEY ("club_id","veteranencategorie_id") REFERENCES "public"."veteranencategorie"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vaste_training" ADD CONSTRAINT "vaste_training_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vaste_training" ADD CONSTRAINT "vaste_training_team_fk" FOREIGN KEY ("club_id","team_id") REFERENCES "public"."team"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vaste_training" ADD CONSTRAINT "vaste_training_veld_fk" FOREIGN KEY ("club_id","veld_id") REFERENCES "public"."veld"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veld" ADD CONSTRAINT "veld_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veld" ADD CONSTRAINT "veld_accommodatie_fk" FOREIGN KEY ("club_id","accommodatie_id") REFERENCES "public"."accommodatie"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "veteranencategorie" ADD CONSTRAINT "veteranencategorie_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beschikbaarheid" ADD CONSTRAINT "beschikbaarheid_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beschikbaarheid" ADD CONSTRAINT "beschikbaarheid_speler_fk" FOREIGN KEY ("club_id","speler_id") REFERENCES "public"."speler"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contactpersoon" ADD CONSTRAINT "contactpersoon_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contactpersoon" ADD CONSTRAINT "contactpersoon_speler_fk" FOREIGN KEY ("club_id","speler_id") REFERENCES "public"."speler"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "speler" ADD CONSTRAINT "speler_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD CONSTRAINT "spelerimport_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spelerimport_regel" ADD CONSTRAINT "spelerimport_regel_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spelerimport_regel" ADD CONSTRAINT "spelerimport_regel_import_fk" FOREIGN KEY ("club_id","import_id") REFERENCES "public"."spelerimport"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teamlidmaatschap" ADD CONSTRAINT "teamlidmaatschap_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teamlidmaatschap" ADD CONSTRAINT "teamlidmaatschap_team_fk" FOREIGN KEY ("club_id","team_id","seizoen_id") REFERENCES "public"."team"("club_id","id","seizoen_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teamlidmaatschap" ADD CONSTRAINT "teamlidmaatschap_speler_fk" FOREIGN KEY ("club_id","speler_id") REFERENCES "public"."speler"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staflid" ADD CONSTRAINT "staflid_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staflid" ADD CONSTRAINT "staflid_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staflid_lichting" ADD CONSTRAINT "staflid_lichting_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staflid_lichting" ADD CONSTRAINT "staflid_lichting_staflid_fk" FOREIGN KEY ("club_id","staflid_id") REFERENCES "public"."staflid"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staflid_lichting" ADD CONSTRAINT "staflid_lichting_lichting_fk" FOREIGN KEY ("club_id","lichting_id") REFERENCES "public"."lichting"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stafrol" ADD CONSTRAINT "stafrol_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stafrol" ADD CONSTRAINT "stafrol_staflid_fk" FOREIGN KEY ("club_id","staflid_id") REFERENCES "public"."staflid"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stafrol" ADD CONSTRAINT "stafrol_team_fk" FOREIGN KEY ("club_id","team_id") REFERENCES "public"."team"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uitnodiging" ADD CONSTRAINT "uitnodiging_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uitnodiging" ADD CONSTRAINT "uitnodiging_staflid_fk" FOREIGN KEY ("club_id","staflid_id") REFERENCES "public"."staflid"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "uitnodiging" ADD CONSTRAINT "uitnodiging_seizoen_fk" FOREIGN KEY ("club_id","seizoen_id") REFERENCES "public"."seizoen"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logboek" ADD CONSTRAINT "logboek_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "privacyverzoek" ADD CONSTRAINT "privacyverzoek_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_email_uniek" ON "account" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "club_naam_uniek" ON "club" USING btree (lower("naam"));--> statement-breakpoint
CREATE INDEX "inlogpoging_email_tijd" ON "inlogpoging" USING btree (lower("email"),"tijd");--> statement-breakpoint
CREATE UNIQUE INDEX "lichting_naam_uniek" ON "lichting" USING btree ("club_id",lower("naam"));--> statement-breakpoint
CREATE UNIQUE INDEX "seizoen_een_actief" ON "seizoen" USING btree ("club_id") WHERE "seizoen"."status" = 'actief';--> statement-breakpoint
CREATE UNIQUE INDEX "seizoen_een_in_voorbereiding" ON "seizoen" USING btree ("club_id") WHERE "seizoen"."status" = 'in_voorbereiding';--> statement-breakpoint
CREATE INDEX "team_seizoen" ON "team" USING btree ("club_id","seizoen_id");--> statement-breakpoint
CREATE UNIQUE INDEX "veld_naam_uniek" ON "veld" USING btree ("accommodatie_id",lower("naam"));--> statement-breakpoint
CREATE UNIQUE INDEX "veteranencategorie_naam_uniek" ON "veteranencategorie" USING btree ("club_id",lower("naam"));--> statement-breakpoint
CREATE UNIQUE INDEX "speler_knvb_relatienummer_uniek" ON "speler" USING btree ("club_id","knvb_relatienummer") WHERE "speler"."knvb_relatienummer" is not null;--> statement-breakpoint
CREATE INDEX "speler_naam" ON "speler" USING btree ("club_id","achternaam","voornaam");--> statement-breakpoint
CREATE UNIQUE INDEX "spelerimport_een_tegelijk" ON "spelerimport" USING btree ("club_id") WHERE "spelerimport"."status" = 'bezig';--> statement-breakpoint
CREATE UNIQUE INDEX "teamlidmaatschap_een_vaste_selectie" ON "teamlidmaatschap" USING btree ("speler_id","seizoen_id") WHERE "teamlidmaatschap"."type" = 'vast' and "teamlidmaatschap"."beeindigd_op" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "teamlidmaatschap_een_keer_in_team" ON "teamlidmaatschap" USING btree ("team_id","speler_id") WHERE "teamlidmaatschap"."beeindigd_op" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "teamlidmaatschap_rugnummer_uniek" ON "teamlidmaatschap" USING btree ("team_id","rugnummer") WHERE "teamlidmaatschap"."beeindigd_op" is null and "teamlidmaatschap"."rugnummer" is not null;--> statement-breakpoint
CREATE INDEX "teamlidmaatschap_speler" ON "teamlidmaatschap" USING btree ("club_id","speler_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stafrol_uniek" ON "stafrol" USING btree ("team_id","staflid_id","rol") WHERE "stafrol"."beeindigd_op" is null;--> statement-breakpoint
CREATE INDEX "logboek_tijd" ON "logboek" USING btree ("club_id","tijd" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "logboek_speler" ON "logboek" USING btree ("club_id","speler_id");--> statement-breakpoint
CREATE INDEX "logboek_staflid" ON "logboek" USING btree ("club_id","staflid_id");--> statement-breakpoint
CREATE INDEX "logboek_object" ON "logboek" USING btree ("club_id","objecttype","object_id");--> statement-breakpoint
CREATE INDEX "privacyverzoek_status" ON "privacyverzoek" USING btree ("club_id","status","ontvangen_op");