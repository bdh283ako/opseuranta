ALTER TABLE "course_assessments" ADD COLUMN "canonical_key" text;--> statement-breakpoint
ALTER TABLE "course_assessments" ADD COLUMN "confirmed_sources" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "course_assessments" ADD COLUMN "source_priority" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "course_assessments" ADD CONSTRAINT "course_assessments_canonical_key_unique" UNIQUE("canonical_key");