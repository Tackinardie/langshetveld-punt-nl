CREATE TABLE "ai_koppeling" (
	"club_id" uuid PRIMARY KEY NOT NULL,
	"aan" boolean DEFAULT false NOT NULL,
	"akkoord_op" timestamp with time zone,
	"akkoord_door" uuid,
	"akkoord_versie" varchar(20),
	"niveau" text DEFAULT 'lezen' NOT NULL,
	"geldigheid_dagen" smallint DEFAULT 90 NOT NULL,
	"sleutel_hash" text,
	"sleutel_gemaakt_op" timestamp with time zone,
	"sleutel_gemaakt_door" uuid,
	"sleutel_geldig_tot" date,
	"sleutel_gebruikt_op" timestamp with time zone,
	"vervang_staflid_id" uuid,
	"vervang_rol" text,
	"vervang_op" timestamp with time zone,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "ai_koppeling_sleutel_uniek" UNIQUE("sleutel_hash"),
	CONSTRAINT "ai_koppeling_niveau" CHECK ("ai_koppeling"."niveau" in ('lezen', 'bewerken')),
	CONSTRAINT "ai_koppeling_geldigheid" CHECK ("ai_koppeling"."geldigheid_dagen" in (30, 90, 180, 365)),
	CONSTRAINT "ai_koppeling_aan_met_akkoord" CHECK (not "ai_koppeling"."aan" or ("ai_koppeling"."akkoord_op" is not null and "ai_koppeling"."akkoord_versie" is not null)),
	CONSTRAINT "ai_koppeling_sleutel_alleen_aan" CHECK ("ai_koppeling"."sleutel_hash" is null or ("ai_koppeling"."aan" and "ai_koppeling"."sleutel_gemaakt_op" is not null and "ai_koppeling"."sleutel_geldig_tot" is not null)),
	CONSTRAINT "ai_koppeling_vervang" CHECK (("ai_koppeling"."vervang_staflid_id" is null) = ("ai_koppeling"."vervang_rol" is null) and ("ai_koppeling"."vervang_staflid_id" is null) = ("ai_koppeling"."vervang_op" is null))
);
--> statement-breakpoint
ALTER TABLE "logboek" DROP CONSTRAINT "logboek_kanaal";--> statement-breakpoint
ALTER TABLE "logboek" DROP CONSTRAINT "logboek_objecttype";--> statement-breakpoint
ALTER TABLE "ai_koppeling" ADD CONSTRAINT "ai_koppeling_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "logboek" ADD CONSTRAINT "logboek_kanaal" CHECK ("logboek"."kanaal" in ('beheermodule', 'coach_app', 'import', 'systeem', 'support', 'platformbeheer', 'ai_koppeling'));--> statement-breakpoint
ALTER TABLE "logboek" ADD CONSTRAINT "logboek_objecttype" CHECK ("logboek"."objecttype" in ('club', 'clubinstellingen', 'abonnement', 'seizoen', 'spelvorm', 'veteranencategorie', 'lichting', 'accommodatie', 'veld', 'team', 'vaste_training', 'speler', 'teamlidmaatschap', 'beschikbaarheid', 'contactpersoon', 'staflid', 'stafrol', 'uitnodiging', 'import', 'privacyverzoek', 'wedstrijd', 'wedstrijdselectie', 'gebeurtenis', 'gebeurtenissoort', 'training', 'trainingsonderdeel', 'oefening', 'aanwezigheid', 'ai_koppeling'));