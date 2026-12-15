CREATE TABLE "idempotentie" (
	"club_id" uuid NOT NULL,
	"staflid_id" uuid NOT NULL,
	"sleutel" varchar(100) NOT NULL,
	"route" varchar(200) NOT NULL,
	"status" smallint,
	"antwoord" jsonb,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotentie_pk" PRIMARY KEY("club_id","staflid_id","sleutel")
);
--> statement-breakpoint
ALTER TABLE "club" ADD COLUMN "profielfotos_uit_sinds" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "seizoen" ADD COLUMN "knvb_standaard_id" uuid;--> statement-breakpoint
ALTER TABLE "idempotentie" ADD CONSTRAINT "idempotentie_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idempotentie_aangemaakt" ON "idempotentie" USING btree ("aangemaakt_op");--> statement-breakpoint
ALTER TABLE "seizoen" ADD CONSTRAINT "seizoen_knvb_standaard_id_knvb_standaard_id_fk" FOREIGN KEY ("knvb_standaard_id") REFERENCES "public"."knvb_standaard"("id") ON DELETE no action ON UPDATE no action;