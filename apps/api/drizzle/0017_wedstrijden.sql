CREATE TABLE "gebeurtenis" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"wedstrijd_id" uuid NOT NULL,
	"volgnummer" bigint GENERATED ALWAYS AS IDENTITY (sequence name "gebeurtenis_volgnummer_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"soort" text NOT NULL,
	"gebeurtenissoort_id" uuid,
	"periode" smallint,
	"seconde" integer,
	"tijdstip" timestamp with time zone NOT NULL,
	"toestel" varchar(64) NOT NULL,
	"speler_id" uuid,
	"tweede_speler_id" uuid,
	"toelichting" varchar(200),
	"verwijst_naar" uuid,
	"ontvangen_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "gebeurtenis_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "gebeurtenis_soort" CHECK ("gebeurtenis"."soort" in ('periode_begonnen', 'periode_beeindigd', 'doelpunt_voor', 'doelpunt_tegen', 'wissel', 'gele_kaart', 'rode_kaart', 'tijdstraf', 'blessure', 'schot', 'kans', 'corner', 'balverovering', 'notitie', 'eigen', 'ingetrokken', 'niet_samenvoegen')),
	CONSTRAINT "gebeurtenis_eigen" CHECK (("gebeurtenis"."soort" = 'eigen') = ("gebeurtenis"."gebeurtenissoort_id" is not null)),
	CONSTRAINT "gebeurtenis_verwijzing" CHECK (("gebeurtenis"."soort" in ('ingetrokken', 'niet_samenvoegen')) = ("gebeurtenis"."verwijst_naar" is not null)),
	CONSTRAINT "gebeurtenis_periode" CHECK (("gebeurtenis"."periode" is null or "gebeurtenis"."periode" between 1 and 4) and ("gebeurtenis"."seconde" is null or "gebeurtenis"."seconde" >= 0)),
	CONSTRAINT "gebeurtenis_periodesoort" CHECK ("gebeurtenis"."soort" not in ('periode_begonnen', 'periode_beeindigd') or ("gebeurtenis"."periode" is not null and "gebeurtenis"."seconde" is not null)),
	CONSTRAINT "gebeurtenis_zonder_toelichting" CHECK ("gebeurtenis"."soort" not in ('blessure') or "gebeurtenis"."toelichting" is null)
);
--> statement-breakpoint
CREATE TABLE "gebeurtenissoort" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"naam" varchar(40) NOT NULL,
	"status" text DEFAULT 'actief' NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "gebeurtenissoort_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "gebeurtenissoort_status" CHECK ("gebeurtenissoort"."status" in ('actief', 'gearchiveerd'))
);
--> statement-breakpoint
CREATE TABLE "wedstrijd" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"team_id" uuid NOT NULL,
	"aanvang" timestamp with time zone NOT NULL,
	"tegenstander" varchar(80) NOT NULL,
	"thuis_uit" text NOT NULL,
	"soort" text NOT NULL,
	"veld_id" uuid,
	"locatie" varchar(120),
	"status" text DEFAULT 'gepland' NOT NULL,
	"formatie" varchar(20),
	"spelvorm" smallint NOT NULL,
	"periodes" smallint NOT NULL,
	"minuten_per_periode" smallint NOT NULL,
	"time_out" boolean NOT NULL,
	"wisselregel" text NOT NULL,
	"max_wissels" smallint,
	"veldafmeting" text NOT NULL,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "wedstrijd_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "wedstrijd_thuis_uit" CHECK ("wedstrijd"."thuis_uit" in ('thuis', 'uit')),
	CONSTRAINT "wedstrijd_soort" CHECK ("wedstrijd"."soort" in ('competitie', 'beker', 'oefen')),
	CONSTRAINT "wedstrijd_status" CHECK ("wedstrijd"."status" in ('gepland', 'bezig', 'gespeeld', 'afgelast')),
	CONSTRAINT "wedstrijd_spelvorm" CHECK ("wedstrijd"."spelvorm" in (4, 6, 8, 9, 11)),
	CONSTRAINT "wedstrijd_periodes" CHECK ("wedstrijd"."periodes" in (1, 2, 4)),
	CONSTRAINT "wedstrijd_minuten" CHECK ("wedstrijd"."minuten_per_periode" between 5 and 45),
	CONSTRAINT "wedstrijd_wisselregel" CHECK ("wedstrijd"."wisselregel" in ('doorlopend', 'maximaal')),
	CONSTRAINT "wedstrijd_max_wissels" CHECK (("wedstrijd"."wisselregel" = 'maximaal') = ("wedstrijd"."max_wissels" is not null)),
	CONSTRAINT "wedstrijd_veldafmeting" CHECK ("wedstrijd"."veldafmeting" in ('kwart', 'half', 'heel'))
);
--> statement-breakpoint
CREATE TABLE "wedstrijdspeler" (
	"id" uuid PRIMARY KEY DEFAULT uuid_v7() NOT NULL,
	"club_id" uuid NOT NULL,
	"wedstrijd_id" uuid NOT NULL,
	"speler_id" uuid NOT NULL,
	"basis" boolean NOT NULL,
	"vak" smallint,
	"rugnummer" smallint,
	"aangemaakt_op" timestamp with time zone DEFAULT now() NOT NULL,
	"aangemaakt_door" uuid,
	"gewijzigd_op" timestamp with time zone DEFAULT now() NOT NULL,
	"gewijzigd_door" uuid,
	CONSTRAINT "wedstrijdspeler_club_id_id_uniek" UNIQUE("club_id","id"),
	CONSTRAINT "wedstrijdspeler_uniek" UNIQUE("wedstrijd_id","speler_id"),
	CONSTRAINT "wedstrijdspeler_vak" CHECK ("wedstrijdspeler"."vak" is null or ("wedstrijdspeler"."basis" and "wedstrijdspeler"."vak" between 1 and 11)),
	CONSTRAINT "wedstrijdspeler_rugnummer" CHECK ("wedstrijdspeler"."rugnummer" between 1 and 99)
);
--> statement-breakpoint
ALTER TABLE "logboek" DROP CONSTRAINT "logboek_objecttype";--> statement-breakpoint
ALTER TABLE "gebeurtenis" ADD CONSTRAINT "gebeurtenis_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gebeurtenis" ADD CONSTRAINT "gebeurtenis_wedstrijd_fk" FOREIGN KEY ("club_id","wedstrijd_id") REFERENCES "public"."wedstrijd"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gebeurtenis" ADD CONSTRAINT "gebeurtenis_gebeurtenissoort_fk" FOREIGN KEY ("club_id","gebeurtenissoort_id") REFERENCES "public"."gebeurtenissoort"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gebeurtenissoort" ADD CONSTRAINT "gebeurtenissoort_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedstrijd" ADD CONSTRAINT "wedstrijd_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedstrijd" ADD CONSTRAINT "wedstrijd_team_fk" FOREIGN KEY ("club_id","team_id") REFERENCES "public"."team"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedstrijd" ADD CONSTRAINT "wedstrijd_veld_fk" FOREIGN KEY ("club_id","veld_id") REFERENCES "public"."veld"("club_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedstrijdspeler" ADD CONSTRAINT "wedstrijdspeler_club_id_club_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."club"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedstrijdspeler" ADD CONSTRAINT "wedstrijdspeler_wedstrijd_fk" FOREIGN KEY ("club_id","wedstrijd_id") REFERENCES "public"."wedstrijd"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wedstrijdspeler" ADD CONSTRAINT "wedstrijdspeler_speler_fk" FOREIGN KEY ("club_id","speler_id") REFERENCES "public"."speler"("club_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gebeurtenis_wedstrijd_volgnummer" ON "gebeurtenis" USING btree ("club_id","wedstrijd_id","volgnummer");--> statement-breakpoint
CREATE INDEX "gebeurtenis_speler" ON "gebeurtenis" USING btree ("club_id","speler_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gebeurtenissoort_naam_uniek" ON "gebeurtenissoort" USING btree ("club_id",lower("naam"));--> statement-breakpoint
CREATE INDEX "wedstrijd_team_aanvang" ON "wedstrijd" USING btree ("club_id","team_id","aanvang");--> statement-breakpoint
CREATE UNIQUE INDEX "wedstrijdspeler_vak_uniek" ON "wedstrijdspeler" USING btree ("wedstrijd_id","vak") WHERE "wedstrijdspeler"."vak" is not null;--> statement-breakpoint
ALTER TABLE "logboek" ADD CONSTRAINT "logboek_objecttype" CHECK ("logboek"."objecttype" in ('club', 'clubinstellingen', 'abonnement', 'seizoen', 'spelvorm', 'veteranencategorie', 'lichting', 'accommodatie', 'veld', 'team', 'vaste_training', 'speler', 'teamlidmaatschap', 'beschikbaarheid', 'contactpersoon', 'staflid', 'stafrol', 'uitnodiging', 'import', 'privacyverzoek', 'wedstrijd', 'wedstrijdselectie', 'gebeurtenis', 'gebeurtenissoort'));