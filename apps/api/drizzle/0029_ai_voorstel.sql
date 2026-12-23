CREATE TABLE "ai_voorstel" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"handeling" varchar(64) NOT NULL,
	"titel" varchar(200) NOT NULL,
	"invoer" jsonb,
	"inhoud" jsonb,
	"speler_ids" uuid[] DEFAULT '{}' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"vervalreden" text,
	"vervalt_op" timestamp with time zone NOT NULL,
	"afgehandeld_op" timestamp with time zone,
	"afgehandeld_door" uuid,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "ai_voorstel_status" CHECK ("ai_voorstel"."status" in ('open', 'goedgekeurd', 'afgewezen', 'vervallen')),
	CONSTRAINT "ai_voorstel_vervalreden" CHECK ("ai_voorstel"."vervalreden" in ('verlopen', 'sleutel_vervangen', 'uitgezet', 'niveau_lager', 'privacy')),
	CONSTRAINT "ai_voorstel_vervallen" CHECK (("ai_voorstel"."status" = 'vervallen') = ("ai_voorstel"."vervalreden" is not null)),
	CONSTRAINT "ai_voorstel_afgehandeld" CHECK (("ai_voorstel"."status" = 'open') = ("ai_voorstel"."afgehandeld_op" is null)),
	CONSTRAINT "ai_voorstel_beoordeeld" CHECK (("ai_voorstel"."status" in ('goedgekeurd', 'afgewezen')) = ("ai_voorstel"."afgehandeld_door" is not null)),
	CONSTRAINT "ai_voorstel_open_met_inhoud" CHECK ("ai_voorstel"."status" <> 'open' or ("ai_voorstel"."invoer" is not null and "ai_voorstel"."inhoud" is not null))
);
--> statement-breakpoint
CREATE TABLE "ai_wijziging" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"direct" boolean NOT NULL,
	"herhaalkenmerk" varchar(100),
	"aanroep" text NOT NULL,
	"antwoord" jsonb,
	"speler_ids" uuid[] DEFAULT '{}' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_wijziging_herhaalkenmerk_uniek" UNIQUE("club_id","herhaalkenmerk")
);
--> statement-breakpoint
ALTER TABLE "ai_voorstel" ADD CONSTRAINT "ai_voorstel_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_wijziging" ADD CONSTRAINT "ai_wijziging_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_voorstel_club_status" ON "ai_voorstel" USING btree ("club_id","status");--> statement-breakpoint
CREATE INDEX "ai_wijziging_club_tijd" ON "ai_wijziging" USING btree ("club_id","aangemaakt_op");