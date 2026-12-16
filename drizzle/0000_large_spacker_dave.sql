CREATE SCHEMA "wellbeing";
--> statement-breakpoint
CREATE TABLE "academic_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"period_type" text NOT NULL,
	"parent_id" uuid,
	"start_date" date,
	"end_date" date,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "academic_periods_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "books" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"author" text,
	"source" text,
	"period_label" text,
	"read_date" date,
	"progress_note" text,
	"readability_rating" numeric(3, 2),
	"content_rating" numeric(3, 2),
	"course_id" uuid
);
--> statement-breakpoint
CREATE TABLE "course_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_id" uuid NOT NULL,
	"category" text,
	"title" text NOT NULL,
	"status" text DEFAULT 'todo' NOT NULL,
	"weight" numeric(6, 4),
	"sub_weight" numeric(6, 4),
	"points_earned" numeric(8, 2),
	"points_max" numeric(8, 2),
	"due_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"notes" text,
	"external_id" text
);
--> statement-breakpoint
CREATE TABLE "course_grade_thresholds" (
	"course_id" uuid NOT NULL,
	"grade_numeric" smallint NOT NULL,
	"min_points" numeric(8, 2) NOT NULL,
	CONSTRAINT "course_grade_thresholds_course_id_grade_numeric_pk" PRIMARY KEY("course_id","grade_numeric")
);
--> statement-breakpoint
CREATE TABLE "course_periods" (
	"course_id" uuid NOT NULL,
	"period_id" uuid NOT NULL,
	"credit_share" numeric(4, 3) DEFAULT '1.000' NOT NULL,
	CONSTRAINT "course_periods_course_id_period_id_pk" PRIMARY KEY("course_id","period_id")
);
--> statement-breakpoint
CREATE TABLE "courses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"course_code" text,
	"name" text NOT NULL,
	"institution" text DEFAULT 'Haaga-Helia' NOT NULL,
	"module_id" uuid,
	"status" text DEFAULT 'planned' NOT NULL,
	"planned_year" smallint,
	"delivery_mode" text,
	"is_credit_transfer" boolean DEFAULT false NOT NULL,
	"is_outside_hops" boolean DEFAULT false NOT NULL,
	"enrollment_status" text,
	"enrollment_date" date,
	"enrollment_note" text,
	"credits" numeric(4, 1) DEFAULT '0' NOT NULL,
	"grade_numeric" smallint,
	"grade_label" text,
	"end_date" date,
	"graded_date" date,
	"priority_class" text,
	"difficulty_note" text,
	"motivation_note" text,
	"teachers" text,
	"course_url" text,
	"notes" text,
	"external_source" text,
	"external_id" text,
	"raw_metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wellbeing"."daily_checkins" (
	"checkin_date" date PRIMARY KEY NOT NULL,
	"sleep_hours" numeric(4, 2),
	"sleep_note" text,
	"study_note" text,
	"medication" text,
	"alcohol" text,
	"diet_fasting" text,
	"weight_trend" text,
	"exercise_outdoor" text,
	"exercise_gym" text,
	"chores_note" text,
	"tinder_note" text,
	"aa_note" text,
	"events_note" text,
	"extra_metrics" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source_sheet" text
);
--> statement-breakpoint
CREATE TABLE "degree_modules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text,
	"name" text NOT NULL,
	"parent_id" uuid,
	"target_credits" numeric(5, 1),
	"min_credits" numeric(5, 1),
	"max_credits" numeric(5, 1),
	"include_in_hops" boolean DEFAULT true NOT NULL,
	"include_in_pace" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"notes" text,
	CONSTRAINT "degree_modules_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "external_sync_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_system" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"status" text NOT NULL,
	"records_imported" integer DEFAULT 0 NOT NULL,
	"summary" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "financial_aid_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"period_label" text NOT NULL,
	"applied_date" date,
	"credits_completed" numeric(5, 1),
	"credits_required" numeric(5, 1),
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "journal_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"note_date" date,
	"category" text NOT NULL,
	"title" text,
	"content" text NOT NULL,
	"source_sheet" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wellbeing"."mood_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"checkin_date" date NOT NULL,
	"mood_score" smallint NOT NULL,
	"time_of_day" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"degree_name" text DEFAULT 'Tradenomi (AMK), Tietojenkäsittely' NOT NULL,
	"degree_target_credits" numeric(5, 1) DEFAULT '210' NOT NULL,
	"start_date" date DEFAULT '2025-09-22' NOT NULL,
	"target_graduation_date" date DEFAULT '2027-09-30' NOT NULL,
	"official_hours_per_credit" numeric(5, 2) DEFAULT '27.00' NOT NULL,
	"personal_buffer_pct" numeric(5, 2) DEFAULT '15.00' NOT NULL,
	"weekly_target_hours" numeric(5, 2),
	"monthly_book_target" smallint,
	"thesis_model" text DEFAULT 'undecided' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "study_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"study_date" date NOT NULL,
	"started_at" time,
	"ended_at" time,
	"duration_minutes" integer NOT NULL,
	"course_id" uuid,
	"topic" text,
	"counts_as_study" boolean DEFAULT true NOT NULL,
	"exclusion_reason" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "academic_periods" ADD CONSTRAINT "academic_periods_parent_id_academic_periods_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."academic_periods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "books" ADD CONSTRAINT "books_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_assessments" ADD CONSTRAINT "course_assessments_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_grade_thresholds" ADD CONSTRAINT "course_grade_thresholds_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_periods" ADD CONSTRAINT "course_periods_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "course_periods" ADD CONSTRAINT "course_periods_period_id_academic_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."academic_periods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "courses" ADD CONSTRAINT "courses_module_id_degree_modules_id_fk" FOREIGN KEY ("module_id") REFERENCES "public"."degree_modules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "degree_modules" ADD CONSTRAINT "degree_modules_parent_id_degree_modules_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."degree_modules"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wellbeing"."mood_entries" ADD CONSTRAINT "mood_entries_checkin_date_daily_checkins_checkin_date_fk" FOREIGN KEY ("checkin_date") REFERENCES "wellbeing"."daily_checkins"("checkin_date") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "study_sessions" ADD CONSTRAINT "study_sessions_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_mood_entries_date" ON "wellbeing"."mood_entries" USING btree ("checkin_date");--> statement-breakpoint
CREATE INDEX "idx_study_sessions_date" ON "study_sessions" USING btree ("study_date");--> statement-breakpoint
CREATE INDEX "idx_study_sessions_course" ON "study_sessions" USING btree ("course_id");