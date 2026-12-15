CREATE TABLE "analysefilter" (
	"club_id" uuid NOT NULL,
	"staflid_id" uuid NOT NULL,
	"filters" jsonb NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "analysefilter_pk" PRIMARY KEY("club_id","staflid_id")
);
--> statement-breakpoint
ALTER TABLE "analysefilter" ADD CONSTRAINT "analysefilter_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analysefilter" ADD CONSTRAINT "analysefilter_staflid_fk" FOREIGN KEY ("club_id","staflid_id") REFERENCES "public"."staflid"("club_id","id") ON DELETE cascade ON UPDATE no action;