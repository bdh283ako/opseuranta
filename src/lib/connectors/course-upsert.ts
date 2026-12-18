import { and, eq } from "drizzle-orm";
import { db, courses } from "@/db";
import { sanitizeExternalText } from "@/lib/privacy-guard";

export interface ExternalCourseInput {
  externalSource: string;
  externalId: string;
  courseCode: string | null;
  name: string;
  institution?: string;
  credits: number;
  status:
    | "COMPLETED"
    | "RECOGNIZED"
    | "IN_PROGRESS"
    | "PLANNED"
    | "ENROLLED"
    | "PENDING"
    | "REJECTED";
  enrollmentStatus?: string | null;
  gradeNumeric: number | null;
  gradeLabel: string | null;
  completedAt: string | null; // YYYY-MM-DD
  deliveryMode?: string | null;
}

export interface UpsertCourseResult {
  id: string;
  action: "inserted" | "updated";
}

function mapStatus(
  status: ExternalCourseInput["status"]
): { dbStatus: string; isCreditTransfer: boolean } {
  switch (status) {
    case "RECOGNIZED":
      return { dbStatus: "completed", isCreditTransfer: true };
    case "COMPLETED":
      return { dbStatus: "completed", isCreditTransfer: false };
    case "IN_PROGRESS":
      return { dbStatus: "in_progress", isCreditTransfer: false };
    case "PLANNED":
      return { dbStatus: "planned", isCreditTransfer: false };
    case "ENROLLED":
      return { dbStatus: "enrolled", isCreditTransfer: false };
    case "PENDING":
      return { dbStatus: "planned", isCreditTransfer: false };
    case "REJECTED":
      return { dbStatus: "dropped", isCreditTransfer: false };
  }
}

/**
 * Idempotently upserts an external course into `public.courses` keyed by
 * `(externalSource, externalId)` so `excel_import` / `EXCEL_RAW` rows are never overwritten.
 */
export async function upsertExternalCourse(
  input: ExternalCourseInput
): Promise<UpsertCourseResult> {
  const safeName = sanitizeExternalText(input.name, 200) ?? "Nimetön opintojakso";
  const { dbStatus, isCreditTransfer } = mapStatus(input.status);

  const existing = await db
    .select({ id: courses.id })
    .from(courses)
    .where(
      and(
        eq(courses.externalSource, input.externalSource),
        eq(courses.externalId, input.externalId)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(courses)
      .set({
        courseCode: input.courseCode,
        name: safeName,
        institution: input.institution ?? "Haaga-Helia",
        status: dbStatus,
        enrollmentStatus: input.enrollmentStatus ?? undefined,
        isCreditTransfer,
        credits: input.credits.toFixed(1),
        gradeNumeric: input.gradeNumeric,
        gradeLabel: input.gradeLabel,
        gradedDate: input.completedAt,
        deliveryMode: input.deliveryMode ?? undefined,
        updatedAt: new Date(),
      })
      .where(eq(courses.id, existing[0].id));

    return { id: existing[0].id, action: "updated" };
  }

  const [inserted] = await db
    .insert(courses)
    .values({
      courseCode: input.courseCode,
      name: safeName,
      institution: input.institution ?? "Haaga-Helia",
      status: dbStatus,
      enrollmentStatus: input.enrollmentStatus ?? null,
      isCreditTransfer,
      credits: input.credits.toFixed(1),
      gradeNumeric: input.gradeNumeric,
      gradeLabel: input.gradeLabel,
      gradedDate: input.completedAt,
      deliveryMode: input.deliveryMode ?? null,
      externalSource: input.externalSource,
      externalId: input.externalId,
    })
    .returning({ id: courses.id });

  return { id: inserted.id, action: "inserted" };
}
