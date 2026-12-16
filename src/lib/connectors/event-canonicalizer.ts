import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { db, courseAssessments } from "@/db";
import { sanitizeExternalText } from "@/lib/privacy-guard";

export type CanonicalEventType = "LECTURE" | "ASSIGNMENT" | "EXAM" | "MILESTONE";
export type CanonicalSource =
  | "MOODLE_REST"
  | "MOODLE_ICAL"
  | "PEPPI_ICAL"
  | "LUKKARIKONE_ICAL"
  | "EXCEL_RAW"
  | (string & {});

export interface RawIngestEvent {
  source: CanonicalSource;
  externalId: string;
  courseCode?: string | null;
  title: string;
  startAt: Date | null;
  endAt?: Date | null;
  isAllDay?: boolean;
  category?: string | null;
  notes?: string | null;
}

export interface CanonicalEvent {
  canonicalKey: string;
  courseCode: string | null;
  eventType: CanonicalEventType;
  normalizedTitle: string;
  displayTitle: string;
  timeBucket: string;
  dueAt: Date | null;
  notes: string | null;
  primarySource: CanonicalSource;
  sourcePriority: number;
  primaryExternalId: string;
  confirmedBySources: string[];
}

const SOURCE_PRIORITY: Record<string, number> = {
  MOODLE_REST: 30,
  MOODLE_ICAL: 25,
  PEPPI_ICAL: 20,
  LUKKARIKONE_ICAL: 20,
  EXCEL_RAW: 10,
};

export function getSourcePriority(source: string): number {
  return SOURCE_PRIORITY[source] ?? 5;
}

/**
 * Extracts and uppercases a Finnish AMK course code (e.g. ICB004AS3A),
 * stripping any implementation suffix (-3005) so different sources match.
 */
export function normalizeCourseCode(text?: string | null): string | null {
  if (!text) return null;
  const match = text.match(/\b([A-Z]{2,5}\d{3}[A-Z0-9]{2,6})(?:-\d{4})?\b/i);
  return match ? match[1].toUpperCase() : null;
}

export function classifyEventType(
  title: string,
  category?: string | null
): CanonicalEventType {
  const combined = `${category ?? ""} ${title}`.toLowerCase();
  if (/\b(tentti|exam|koe|uusinta|maturiteetti|kypsyys)\b/.test(combined)) {
    return "EXAM";
  }
  if (
    /\b(palautus|tehtävä|assignment|submit|submission|deadline|dl|essee|raportti|moodle_assignment)\b/.test(
      combined
    )
  ) {
    return "ASSIGNMENT";
  }
  if (/\b(luento|lecture|harjoitus|labra|seminaari|opetus|tunti|ical_event)\b/.test(combined)) {
    return "LECTURE";
  }
  return "MILESTONE";
}

const PREFIX_RE =
  /^(?:luento|lecture|palautus|submission|tehtävä|assignment|due|deadline|tentti|exam)\s*[:\-–]\s*/i;

export function normalizeEventTitle(
  rawTitle: string,
  courseCode?: string | null
): string {
  const safe = sanitizeExternalText(rawTitle, 200) ?? "";
  let t = safe.trim();

  if (courseCode) {
    const codeRe = new RegExp(`\\b${courseCode}(?:-\\d{4})?\\b`, "gi");
    t = t.replace(codeRe, " ");
  }

  // Strip common prefixes repeatedly if stacked
  for (let i = 0; i < 2; i++) {
    t = t.replace(PREFIX_RE, "").trim();
  }

  return t
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Rounds timestamps to 15-minute UTC buckets, or YYYY-MM-DD for all-day / midnight-boundary events.
 */
export function computeTimeBucket(
  date: Date | null,
  isAllDay?: boolean
): string {
  if (!date || Number.isNaN(date.getTime())) {
    return "NO_DATE";
  }

  if (isAllDay) {
    return date.toISOString().slice(0, 10);
  }

  const utcH = date.getUTCHours();
  const utcM = date.getUTCMinutes();
  // Day-boundary submissions (00:00 UTC, 23:55-23:59 UTC, or 20:55-21:59 UTC for EET/EEST midnight)
  if (
    (utcH === 0 && utcM <= 5) ||
    (utcH === 23 && utcM >= 55) ||
    (utcH === 21 && utcM >= 55) ||
    (utcH === 20 && utcM >= 55)
  ) {
    return date.toISOString().slice(0, 10);
  }

  const bucketMs = 15 * 60 * 1000;
  const rounded = new Date(Math.round(date.getTime() / bucketMs) * bucketMs);
  return rounded.toISOString().slice(0, 16) + "Z";
}

export function canonicalizeEvent(input: RawIngestEvent): CanonicalEvent | null {
  const safeTitle = sanitizeExternalText(input.title, 200);
  if (!safeTitle) return null;

  const safeNotes = sanitizeExternalText(input.notes, 240);
  const courseCode =
    normalizeCourseCode(input.courseCode) ?? normalizeCourseCode(safeTitle);
  const eventType = classifyEventType(safeTitle, input.category);
  const normalizedTitle = normalizeEventTitle(safeTitle, courseCode);
  const timeBucket = computeTimeBucket(input.startAt, input.isAllDay);

  const keyMaterial = [
    courseCode ?? "NO_COURSE",
    eventType,
    normalizedTitle || "untitled",
    timeBucket,
  ].join("|");

  const hash = createHash("sha256").update(keyMaterial).digest("hex");
  const canonicalKey = `ev_${hash.slice(0, 24)}`;

  return {
    canonicalKey,
    courseCode,
    eventType,
    normalizedTitle,
    displayTitle: safeTitle,
    timeBucket,
    dueAt: input.startAt,
    notes: safeNotes,
    primarySource: input.source,
    sourcePriority: getSourcePriority(input.source),
    primaryExternalId: input.externalId,
    confirmedBySources: [input.source],
  };
}

/**
 * Deduplicates canonical events in memory before DB write,
 * keeping the highest-priority source's metadata and merging confirmedBySources.
 */
export function mergeDuplicateEvents(events: CanonicalEvent[]): CanonicalEvent[] {
  const byKey = new Map<string, CanonicalEvent>();

  for (const ev of events) {
    const existing = byKey.get(ev.canonicalKey);
    if (!existing) {
      byKey.set(ev.canonicalKey, {
        ...ev,
        confirmedBySources: Array.from(new Set(ev.confirmedBySources)).sort(),
      });
      continue;
    }

    const mergedSources = Array.from(
      new Set([...existing.confirmedBySources, ...ev.confirmedBySources])
    ).sort();

    if (ev.sourcePriority > existing.sourcePriority) {
      byKey.set(ev.canonicalKey, {
        ...ev,
        confirmedBySources: mergedSources,
      });
    } else {
      existing.confirmedBySources = mergedSources;
    }
  }

  return Array.from(byKey.values());
}

/**
 * Idempotent PostgreSQL upsert into `public.course_assessments` on `canonical_key`.
 * Higher-priority sources win display fields; `confirmed_sources` is always merged.
 */
export async function upsertCanonicalAssessment(
  courseId: string,
  ev: CanonicalEvent
): Promise<void> {
  await db
    .insert(courseAssessments)
    .values({
      courseId,
      category: ev.eventType,
      title: ev.displayTitle,
      status: "todo",
      dueAt: ev.dueAt,
      notes: ev.notes,
      externalId: ev.primaryExternalId,
      canonicalKey: ev.canonicalKey,
      confirmedSources: ev.confirmedBySources,
      sourcePriority: ev.sourcePriority,
    })
    .onConflictDoUpdate({
      target: courseAssessments.canonicalKey,
      set: {
        courseId: sql`CASE WHEN excluded.source_priority >= ${courseAssessments.sourcePriority} THEN excluded.course_id ELSE ${courseAssessments.courseId} END`,
        category: sql`CASE WHEN excluded.source_priority >= ${courseAssessments.sourcePriority} THEN excluded.category ELSE ${courseAssessments.category} END`,
        title: sql`CASE WHEN excluded.source_priority >= ${courseAssessments.sourcePriority} THEN excluded.title ELSE ${courseAssessments.title} END`,
        dueAt: sql`CASE WHEN excluded.source_priority >= ${courseAssessments.sourcePriority} THEN excluded.due_at ELSE ${courseAssessments.dueAt} END`,
        notes: sql`CASE WHEN excluded.source_priority >= ${courseAssessments.sourcePriority} THEN COALESCE(excluded.notes, ${courseAssessments.notes}) ELSE ${courseAssessments.notes} END`,
        externalId: sql`CASE WHEN excluded.source_priority >= ${courseAssessments.sourcePriority} THEN excluded.external_id ELSE ${courseAssessments.externalId} END`,
        sourcePriority: sql`GREATEST(${courseAssessments.sourcePriority}, excluded.source_priority)`,
        confirmedSources: sql`(
          SELECT jsonb_agg(DISTINCT s ORDER BY s)
          FROM jsonb_array_elements_text(${courseAssessments.confirmedSources} || excluded.confirmed_sources) AS t(s)
        )`,
      },
    });
}
