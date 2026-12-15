CREATE TABLE "aanwezigheid" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"training_id" uuid,
	"wedstrijd_id" uuid,
	"speler_id" uuid NOT NULL,
	"status" text NOT NULL,
	"reden" varchar(120),
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "aanwezigheid_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "aanwezigheid_een_van" CHECK (("aanwezigheid"."training_id" is null) <> ("aanwezigheid"."wedstrijd_id" is null)),
	CONSTRAINT "aanwezigheid_status" CHECK ("aanwezigheid"."status" in ('aanwezig', 'afgemeld', 'afwezig_zonder_bericht', 'geblesseerd')),
	CONSTRAINT "aanwezigheid_reden" CHECK ("aanwezigheid"."reden" is null or "aanwezigheid"."status" = 'afgemeld')
);
--> statement-breakpoint
CREATE TABLE "oefening" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"naam" varchar(80) NOT NULL,
	"thema" varchar(80),
	"duur" smallint,
	"beschrijving" varchar(2000),
	"status" text DEFAULT 'actief' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "oefening_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "oefening_status" CHECK ("oefening"."status" in ('actief', 'gearchiveerd')),
	CONSTRAINT "oefening_duur" CHECK ("oefening"."duur" is null or "oefening"."duur" between 1 and 180)
);
--> statement-breakpoint
CREATE TABLE "training" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"datum" date NOT NULL,
	"begintijd" time NOT NULL,
	"eindtijd" time NOT NULL,
	"veld_id" uuid,
	"deelveld" varchar(1),
	"thema" varchar(80),
	"status" text DEFAULT 'gepland' NOT NULL,
	"uit_reeks" boolean DEFAULT false NOT NULL,
	"aangepast" boolean DEFAULT false NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "training_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "training_tijd" CHECK ("training"."eindtijd" > "training"."begintijd"),
	CONSTRAINT "training_status" CHECK ("training"."status" in ('gepland', 'afgelast')),
	CONSTRAINT "training_deelveld" CHECK ("training"."deelveld" in ('A', 'B', 'C', 'D')),
	CONSTRAINT "training_deelveld_heeft_veld" CHECK ("training"."deelveld" is null or "training"."veld_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "trainingsonderdeel" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"training_id" uuid NOT NULL,
	"volgorde" smallint NOT NULL,
	"oefening_id" uuid,
	"titel" varchar(80),
	"duur" smallint NOT NULL,
	"thema" varchar(80),
	"beschrijving" varchar(2000),
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "trainingsonderdeel_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "trainingsonderdeel_titel" CHECK ("trainingsonderdeel"."oefening_id" is not null or "trainingsonderdeel"."titel" is not null),
	CONSTRAINT "trainingsonderdeel_duur" CHECK ("trainingsonderdeel"."duur" between 1 and 180)
);
--> statement-breakpoint
ALTER TABLE "logboek" DROP CONSTRAINT "logboek_objecttype";--> statement-breakpoint
ALTER TABLE "aanwezigheid" ADD CONSTRAINT "aanwezigheid_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aanwezigheid" ADD CONSTRAINT "aanwezigheid_training_fk" FOREIGN KEY ("club_id","training_id") REFERENCES "public"."training"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aanwezigheid" ADD CONSTRAINT "aanwezigheid_wedstrijd_fk" FOREIGN KEY ("club_id","wedstrijd_id") REFERENCES "public"."wedstrijd"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aanwezigheid" ADD CONSTRAINT "aanwezigheid_speler_fk" FOREIGN KEY ("club_id","speler_id") REFERENCES "public"."speler"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oefening" ADD CONSTRAINT "oefening_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training" ADD CONSTRAINT "training_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training" ADD CONSTRAINT "training_team_fk" FOREIGN KEY ("club_id","team_id") REFERENCES "public"."team"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training" ADD CONSTRAINT "training_veld_fk" FOREIGN KEY ("club_id","veld_id") REFERENCES "public"."veld"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainingsonderdeel" ADD CONSTRAINT "trainingsonderdeel_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainingsonderdeel" ADD CONSTRAINT "trainingsonderdeel_training_fk" FOREIGN KEY ("club_id","training_id") REFERENCES "public"."training"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trainingsonderdeel" ADD CONSTRAINT "trainingsonderdeel_oefening_fk" FOREIGN KEY ("club_id","oefening_id") REFERENCES "public"."oefening"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "aanwezigheid_training_uniek" ON "aanwezigheid" USING btree ("training_id","speler_id") WHERE "aanwezigheid"."training_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "aanwezigheid_wedstrijd_uniek" ON "aanwezigheid" USING btree ("wedstrijd_id","speler_id") WHERE "aanwezigheid"."wedstrijd_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "oefening_naam_uniek" ON "oefening" USING btree ("club_id",lower("naam"));--> statement-breakpoint
CREATE INDEX "training_team_datum" ON "training" USING btree ("club_id","team_id","datum");--> statement-breakpoint
CREATE UNIQUE INDEX "trainingsonderdeel_volgorde_uniek" ON "trainingsonderdeel" USING btree ("training_id","volgorde");--> statement-breakpoint
ALTER TABLE "logboek" ADD CONSTRAINT "logboek_objecttype" CHECK ("logboek"."objecttype" in ('club', 'clubinstellingen', 'abonnement', 'seizoen', 'spelvorm', 'veteranencategorie', 'lichting', 'accommodatie', 'veld', 'team', 'vaste_training', 'speler', 'teamlidmaatschap', 'beschikbaarheid', 'contactpersoon', 'staflid', 'stafrol', 'uitnodiging', 'import', 'privacyverzoek', 'wedstrijd', 'wedstrijdselectie', 'gebeurtenis', 'gebeurtenissoort', 'training', 'trainingsonderdeel', 'oefening', 'aanwezigheid'));