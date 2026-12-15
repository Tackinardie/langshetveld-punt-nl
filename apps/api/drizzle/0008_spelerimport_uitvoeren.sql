ALTER TABLE "spelerimport" DROP CONSTRAINT "spelerimport_status";--> statement-breakpoint
ALTER TABLE "spelerimport" ALTER COLUMN "status" SET DEFAULT 'concept';--> statement-breakpoint
ALTER TABLE "spelerimport" ADD COLUMN "bestand" text;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD COLUMN "seizoen_id" uuid;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD COLUMN "door_staflid_id" uuid;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD COLUMN "aantal_regels" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD COLUMN "keuzes" jsonb;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD COLUMN "verwerkt" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD COLUMN "geclaimd_tot" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD COLUMN "aantal_ongewijzigd" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD COLUMN "fouten" jsonb;--> statement-breakpoint
ALTER TABLE "spelerimport" ADD CONSTRAINT "spelerimport_status" CHECK ("spelerimport"."status" in ('concept', 'bezig', 'afgerond', 'mislukt', 'ongedaan_gemaakt'));