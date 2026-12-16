import {
  pgTable,
  pgSchema,
  uuid,
  text,
  integer,
  smallint,
  numeric,
  boolean,
  date,
  time,
  timestamp,
  jsonb,
  primaryKey,
  index,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/**
 * Isolated PostgreSQL schema for sensitive personal wellbeing & mood data (GDPR Art. 9).
 * Kept strictly separate from `public` study tables and never exposed to study-only exports.
 */
export const wellbeingSchema = pgSchema("wellbeing");

// ============================================================================
// 1. HOPS-RAKENNE JA PERIODIT (public)
// ============================================================================

export const degreeModules = pgTable("degree_modules", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").unique(),
  name: text("name").notNull(),
  parentId: uuid("parent_id").references((): AnyPgColumn => degreeModules.id, {
    onDelete: "set null",
  }),
  targetCredits: numeric("target_credits", { precision: 5, scale: 1 }),
  minCredits: numeric("min_credits", { precision: 5, scale: 1 }),
  maxCredits: numeric("max_credits", { precision: 5, scale: 1 }),
  includeInHops: boolean("include_in_hops").notNull().default(true),
  includeInPace: boolean("include_in_pace").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  notes: text("notes"),
});

export const academicPeriods = pgTable("academic_periods", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: text("code").unique().notNull(),
  name: text("name").notNull(),
  periodType: text("period_type").notNull(), // 'semester' | 'period' | 'summer' | 'transfer_year'
  parentId: uuid("parent_id").references((): AnyPgColumn => academicPeriods.id, {
    onDelete: "set null",
  }),
  startDate: date("start_date"),
  endDate: date("end_date"),
  sortOrder: integer("sort_order").notNull().default(0),
});

// ============================================================================
// 2. KURSSIT, ILMOITTAUTUMISET JA OSASUORITUKSET (public)
// ============================================================================

export const courses = pgTable("courses", {
  id: uuid("id").defaultRandom().primaryKey(),
  courseCode: text("course_code"),
  name: text("name").notNull(),
  institution: text("institution").notNull().default("Haaga-Helia"),
  moduleId: uuid("module_id").references(() => degreeModules.id, {
    onDelete: "set null",
  }),

  status: text("status").notNull().default("planned"), // 'planned' | 'enrolled' | 'in_progress' | 'awaiting_grade' | 'completed' | 'dropped' | 'backlog'
  plannedYear: smallint("planned_year"),
  deliveryMode: text("delivery_mode"),
  isCreditTransfer: boolean("is_credit_transfer").notNull().default(false),
  isOutsideHops: boolean("is_outside_hops").notNull().default(false),

  enrollmentStatus: text("enrollment_status"),
  enrollmentDate: date("enrollment_date"),
  enrollmentNote: text("enrollment_note"),

  credits: numeric("credits", { precision: 4, scale: 1 }).notNull().default("0"),
  gradeNumeric: smallint("grade_numeric"),
  gradeLabel: text("grade_label"),
  endDate: date("end_date"),
  gradedDate: date("graded_date"),

  priorityClass: text("priority_class"),
  difficultyNote: text("difficulty_note"),
  motivationNote: text("motivation_note"),
  teachers: text("teachers"),
  courseUrl: text("course_url"),
  notes: text("notes"),

  externalSource: text("external_source"),
  externalId: text("external_id"),
  rawMetadata: jsonb("raw_metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const coursePeriods = pgTable(
  "course_periods",
  {
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    periodId: uuid("period_id")
      .notNull()
      .references(() => academicPeriods.id, { onDelete: "cascade" }),
    creditShare: numeric("credit_share", { precision: 4, scale: 3 }).notNull().default("1.000"),
  },
  (table) => [primaryKey({ columns: [table.courseId, table.periodId] })]
);

export const courseAssessments = pgTable("course_assessments", {
  id: uuid("id").defaultRandom().primaryKey(),
  courseId: uuid("course_id")
    .notNull()
    .references(() => courses.id, { onDelete: "cascade" }),
  category: text("category"),
  title: text("title").notNull(),
  status: text("status").notNull().default("todo"), // 'todo' | 'submitted_on_time' | 'submitted_late' | 'graded' | 'skipped'
  weight: numeric("weight", { precision: 6, scale: 4 }),
  subWeight: numeric("sub_weight", { precision: 6, scale: 4 }),
  pointsEarned: numeric("points_earned", { precision: 8, scale: 2 }),
  pointsMax: numeric("points_max", { precision: 8, scale: 2 }),
  dueAt: timestamp("due_at", { withTimezone: true }),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  notes: text("notes"),
  externalId: text("external_id"),
  canonicalKey: text("canonical_key").unique(),
  confirmedSources: jsonb("confirmed_sources").$type<string[]>().notNull().default([]),
  sourcePriority: smallint("source_priority").notNull().default(0),
});

export const courseGradeThresholds = pgTable(
  "course_grade_thresholds",
  {
    courseId: uuid("course_id")
      .notNull()
      .references(() => courses.id, { onDelete: "cascade" }),
    gradeNumeric: smallint("grade_numeric").notNull(),
    minPoints: numeric("min_points", { precision: 8, scale: 2 }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.courseId, table.gradeNumeric] })]
);

// ============================================================================
// 3. OPISKELUN AJANKÄYTTÖ (public)
// ============================================================================

export const studySessions = pgTable(
  "study_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    studyDate: date("study_date").notNull(),
    startedAt: time("started_at"),
    endedAt: time("ended_at"),
    durationMinutes: integer("duration_minutes").notNull(),
    courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
    topic: text("topic"),
    countsAsStudy: boolean("counts_as_study").notNull().default(true),
    exclusionReason: text("exclusion_reason"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("idx_study_sessions_date").on(table.studyDate),
    index("idx_study_sessions_course").on(table.courseId),
  ]
);

// ============================================================================
// 4. KIRJAT, TAVOITTEET, OPINTOTUKI JA MUISTIINPANOT (public)
// ============================================================================

export const books = pgTable("books", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  author: text("author"),
  source: text("source"),
  periodLabel: text("period_label"),
  readDate: date("read_date"),
  progressNote: text("progress_note"),
  readabilityRating: numeric("readability_rating", { precision: 3, scale: 2 }),
  contentRating: numeric("content_rating", { precision: 3, scale: 2 }),
  courseId: uuid("course_id").references(() => courses.id, { onDelete: "set null" }),
});

export const studyGoals = pgTable("study_goals", {
  id: uuid("id").defaultRandom().primaryKey(),
  degreeName: text("degree_name").notNull().default("Tradenomi (AMK), Tietojenkäsittely"),
  degreeTargetCredits: numeric("degree_target_credits", { precision: 5, scale: 1 }).notNull().default("210"),
  startDate: date("start_date").notNull().default("2025-09-22"),
  targetGraduationDate: date("target_graduation_date").notNull().default("2027-09-30"),
  officialHoursPerCredit: numeric("official_hours_per_credit", { precision: 5, scale: 2 }).notNull().default("27.00"),
  personalBufferPct: numeric("personal_buffer_pct", { precision: 5, scale: 2 }).notNull().default("15.00"),
  weeklyTargetHours: numeric("weekly_target_hours", { precision: 5, scale: 2 }),
  monthlyBookTarget: smallint("monthly_book_target"),
  thesisModel: text("thesis_model").notNull().default("undecided"), // 'legacy_15op' | 'new_10_plus_5op' | 'undecided'
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const financialAidRecords = pgTable("financial_aid_records", {
  id: uuid("id").defaultRandom().primaryKey(),
  periodLabel: text("period_label").notNull(),
  appliedDate: date("applied_date"),
  creditsCompleted: numeric("credits_completed", { precision: 5, scale: 1 }),
  creditsRequired: numeric("credits_required", { precision: 5, scale: 1 }),
  notes: text("notes"),
});

export const journalNotes = pgTable("journal_notes", {
  id: uuid("id").defaultRandom().primaryKey(),
  noteDate: date("note_date"),
  category: text("category").notNull(), // 'plan' | 'reflection' | 'career' | 'thesis_idea' | 'search_keyword' | 'misc'
  title: text("title"),
  content: text("content").notNull(),
  sourceSheet: text("source_sheet"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const externalSyncRuns = pgTable("external_sync_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  sourceSystem: text("source_system").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  status: text("status").notNull(), // 'running' | 'success' | 'failed'
  recordsImported: integer("records_imported").notNull().default(0),
  summary: jsonb("summary").$type<Record<string, unknown>>().notNull().default({}),
});

// ============================================================================
// 5. MIELIALA- JA HYVINVOINTIPÄIVÄKIRJA (wellbeing schema — GDPR Art. 9)
// ============================================================================

export const dailyCheckins = wellbeingSchema.table("daily_checkins", {
  checkinDate: date("checkin_date").primaryKey(),
  sleepHours: numeric("sleep_hours", { precision: 4, scale: 2 }),
  sleepNote: text("sleep_note"),
  studyNote: text("study_note"),
  medication: text("medication"),
  alcohol: text("alcohol"),
  dietFasting: text("diet_fasting"),
  weightTrend: text("weight_trend"),
  exerciseOutdoor: text("exercise_outdoor"),
  exerciseGym: text("exercise_gym"),
  choresNote: text("chores_note"),
  tinderNote: text("tinder_note"),
  aaNote: text("aa_note"),
  eventsNote: text("events_note"),
  extraMetrics: jsonb("extra_metrics").$type<Record<string, unknown>>().notNull().default({}),
  sourceSheet: text("source_sheet"),
});

export const moodEntries = wellbeingSchema.table(
  "mood_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    checkinDate: date("checkin_date")
      .notNull()
      .references(() => dailyCheckins.checkinDate, { onDelete: "cascade" }),
    moodScore: smallint("mood_score").notNull(), // -5..+5
    timeOfDay: text("time_of_day"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("idx_mood_entries_date").on(table.checkinDate)]
);

// ============================================================================
// 6. PASSKEY / WINDOWS HELLO (WEBAUTHN, public schema)
// ============================================================================

export const passkeyCredentials = pgTable("passkey_credentials", {
  id: text("id").primaryKey(),
  userEmail: text("user_email").notNull(),
  publicKey: text("public_key").notNull(), // base64url
  counter: integer("counter").notNull().default(0),
  transports: jsonb("transports").$type<string[]>().notNull().default([]),
  deviceName: text("device_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

export const passkeyChallenges = pgTable("passkey_challenges", {
  id: uuid("id").defaultRandom().primaryKey(),
  challenge: text("challenge").notNull().unique(),
  purpose: text("purpose").notNull(), // 'register' | 'login'
  userEmail: text("user_email"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

// ============================================================================
// 7. VARMISTETUT MODEROIJAT JA OTSIKKOTASON ESKALOINTI (public schema)
// ============================================================================

export const verifiedModerators = pgTable("verified_moderators", {
  id: uuid("id").defaultRandom().primaryKey(),
  displayName: text("display_name").notNull(),
  email: text("email").notNull().unique(),
  role: text("role").notNull(), // esim. 'Opinto-ohjaaja', 'Opinnäytetyöohjaaja', 'Tukihenkilö'
  specialties: jsonb("specialties").$type<string[]>().notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  verifiedAt: timestamp("verified_at", { withTimezone: true }).notNull().defaultNow(),
});

export const moderationTopics = pgTable("moderation_topics", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  category: text("category").notNull(), // 'HOPS' | 'Opinnäytetyö' | 'Ristiinopiskelu' | 'Aikataulu' | 'Tuki / Jaksaminen'
  summary: text("summary"),
  status: text("status").notNull().default("open"), // 'open' | 'assigned' | 'resolved'
  moderatorId: uuid("moderator_id").references(() => verifiedModerators.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
