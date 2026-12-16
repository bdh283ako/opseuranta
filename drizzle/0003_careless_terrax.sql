CREATE TABLE "moderation_topics" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"summary" text,
	"status" text DEFAULT 'open' NOT NULL,
	"moderator_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verified_moderators" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"specialties" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verified_moderators_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "moderation_topics" ADD CONSTRAINT "moderation_topics_moderator_id_verified_moderators_id_fk" FOREIGN KEY ("moderator_id") REFERENCES "public"."verified_moderators"("id") ON DELETE set null ON UPDATE no action;