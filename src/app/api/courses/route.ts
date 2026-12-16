import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, courses, degreeModules } from "@/db";

const createCourseSchema = z.object({
  courseCode: z.string().nullable().optional(),
  name: z.string().min(1).max(300),
  institution: z.string().min(1).max(100).optional().default("Haaga-Helia"),
  moduleId: z.string().uuid().nullable().optional(),
  status: z
    .enum([
      "planned",
      "enrolled",
      "in_progress",
      "awaiting_grade",
      "completed",
      "dropped",
      "backlog",
    ])
    .optional()
    .default("planned"),
  plannedYear: z.number().int().nullable().optional(),
  deliveryMode: z.string().nullable().optional(),
  credits: z.number().min(0).max(60),
  gradeNumeric: z.number().int().min(1).max(5).nullable().optional(),
  gradeLabel: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

const patchCourseSchema = z.object({
  id: z.string().uuid(),
  status: z
    .enum([
      "planned",
      "enrolled",
      "in_progress",
      "awaiting_grade",
      "completed",
      "dropped",
      "backlog",
    ])
    .optional(),
  gradeNumeric: z.number().int().min(1).max(5).nullable().optional(),
  gradeLabel: z.string().nullable().optional(),
  enrollmentStatus: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export async function GET() {
  const rows = await db
    .select({
      id: courses.id,
      courseCode: courses.courseCode,
      name: courses.name,
      institution: courses.institution,
      moduleId: courses.moduleId,
      moduleName: degreeModules.name,
      status: courses.status,
      plannedYear: courses.plannedYear,
      deliveryMode: courses.deliveryMode,
      isCreditTransfer: courses.isCreditTransfer,
      isOutsideHops: courses.isOutsideHops,
      enrollmentStatus: courses.enrollmentStatus,
      enrollmentDate: courses.enrollmentDate,
      credits: courses.credits,
      gradeNumeric: courses.gradeNumeric,
      gradeLabel: courses.gradeLabel,
      endDate: courses.endDate,
      gradedDate: courses.gradedDate,
      priorityClass: courses.priorityClass,
      notes: courses.notes,
      externalSource: courses.externalSource,
    })
    .from(courses)
    .leftJoin(degreeModules, eq(courses.moduleId, degreeModules.id))
    .orderBy(asc(courses.plannedYear), asc(courses.name));

  return NextResponse.json({ courses: rows });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createCourseSchema.parse(body);

    const [created] = await db
      .insert(courses)
      .values({
        courseCode: parsed.courseCode ?? null,
        name: parsed.name,
        institution: parsed.institution,
        moduleId: parsed.moduleId ?? null,
        status: parsed.status,
        plannedYear: parsed.plannedYear ?? null,
        deliveryMode: parsed.deliveryMode ?? null,
        credits: parsed.credits.toFixed(1),
        gradeNumeric: parsed.gradeNumeric ?? null,
        gradeLabel:
          parsed.gradeLabel ??
          (parsed.gradeNumeric ? String(parsed.gradeNumeric) : null),
        notes: parsed.notes ?? null,
        externalSource: "manual",
      })
      .returning();

    return NextResponse.json({ course: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Virheellinen pyyntö" },
      { status: 400 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const parsed = patchCourseSchema.parse(body);

    const [updated] = await db
      .update(courses)
      .set({
        status: parsed.status,
        gradeNumeric: parsed.gradeNumeric,
        gradeLabel:
          parsed.gradeLabel !== undefined
            ? parsed.gradeLabel
            : parsed.gradeNumeric !== undefined
            ? parsed.gradeNumeric !== null
              ? String(parsed.gradeNumeric)
              : null
            : undefined,
        enrollmentStatus: parsed.enrollmentStatus,
        notes: parsed.notes,
        updatedAt: new Date(),
      })
      .where(eq(courses.id, parsed.id))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Kurssia ei löytynyt" }, { status: 404 });
    }
    return NextResponse.json({ course: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Virheellinen pyyntö" },
      { status: 400 }
    );
  }
}
