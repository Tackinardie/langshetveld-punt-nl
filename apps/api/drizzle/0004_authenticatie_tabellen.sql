CREATE TABLE "mailteller" (
	"uur" timestamp with time zone PRIMARY KEY NOT NULL,
	"aantal" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "uitgaande_mail" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"soort" text NOT NULL,
	"club_id" uuid,
	"uitnodiging_id" uuid,
	"afzender_naam" varchar(120) NOT NULL,
	"ontvanger" varchar(254) NOT NULL,
	"onderwerp" varchar(200) NOT NULL,
	"html" text NOT NULL,
	"tekst" text NOT NULL,
	"pogingen" integer DEFAULT 0 NOT NULL,
	"volgende_poging_op" timestamp with time zone DEFAULT now() NOT NULL,
	"laatste_fout" text,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "uitgaande_mail_soort" CHECK ("uitgaande_mail"."soort" in ('E01', 'E02', 'E03', 'E04', 'E05'))
);
--> statement-breakpoint
ALTER TABLE "logboek" DROP CONSTRAINT "logboek_actie";--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "tweestap_nieuw_geheim" text;--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "tweestap_laatste_tijdvak" integer;--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "voorwaarden_akkoord_op" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "laatste_staflid_id" uuid;--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "laatste_keuze_platform" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "inlogpoging" ADD COLUMN "soort" text DEFAULT 'wachtwoord' NOT NULL;--> statement-breakpoint
ALTER TABLE "sessie" ADD COLUMN "fase" text DEFAULT 'actief' NOT NULL;--> statement-breakpoint
ALTER TABLE "uitgaande_mail" ADD CONSTRAINT "uitgaande_mail_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "uitgaande_mail_volgende" ON "uitgaande_mail" USING btree ("volgende_poging_op");--> statement-breakpoint
CREATE INDEX "inlogpoging_ip_tijd" ON "inlogpoging" USING btree ("ip_adres","tijd");--> statement-breakpoint
CREATE INDEX "sessie_account" ON "sessie" USING btree ("account_id");--> statement-breakpoint
ALTER TABLE "inlogpoging" ADD CONSTRAINT "inlogpoging_soort" CHECK ("inlogpoging"."soort" in ('wachtwoord', 'tweestap', 'herstelcode', 'wachtwoord_herstel'));--> statement-breakpoint
ALTER TABLE "sessie" ADD CONSTRAINT "sessie_fase" CHECK ("sessie"."fase" in ('tweestap', 'actief'));--> statement-breakpoint
ALTER TABLE "logboek" ADD CONSTRAINT "logboek_actie" CHECK ("logboek"."actie" in ('aangemaakt', 'gewijzigd', 'gearchiveerd', 'hersteld', 'verwijderd', 'ingezien', 'geimporteerd', 'import_ongedaan_gemaakt', 'geexporteerd', 'rol_toegekend', 'rol_ingetrokken', 'ingelogd', 'inloggen_mislukt', 'privacyverzoek', 'geanonimiseerd', 'persoonsgegevens_gewist', 'mail_niet_bezorgd'));