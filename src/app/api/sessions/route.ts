import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, studySessions, courses } from "@/db";
import { requireAuth } from "@/lib/auth/guard";

const createSessionSchema = z.object({
  studyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startedAt: z.string().nullable().optional(),
  endedAt: z.string().nullable().optional(),
  durationMinutes: z.number().int().min(1).max(1440),
  courseId: z.string().uuid().nullable().optional(),
  topic: z.string().max(300).nullable().optional(),
  countsAsStudy: z.boolean().optional().default(true),
  notes: z.string().max(1000).nullable().optional(),
});

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const rows = await db
    .select({
      id: studySessions.id,
      studyDate: studySessions.studyDate,
      startedAt: studySessions.startedAt,
      endedAt: studySessions.endedAt,
      durationMinutes: studySessions.durationMinutes,
      courseId: studySessions.courseId,
      courseName: courses.name,
      topic: studySessions.topic,
      countsAsStudy: studySessions.countsAsStudy,
      exclusionReason: studySessions.exclusionReason,
      notes: studySessions.notes,
    })
    .from(studySessions)
    .leftJoin(courses, eq(studySessions.courseId, courses.id))
    .orderBy(desc(studySessions.studyDate), desc(studySessions.createdAt))
    .limit(200);

  return NextResponse.json({ sessions: rows });
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = createSessionSchema.parse(body);

    const [created] = await db
      .insert(studySessions)
      .values({
        studyDate: parsed.studyDate,
        startedAt: parsed.startedAt ?? null,
        endedAt: parsed.endedAt ?? null,
        durationMinutes: parsed.durationMinutes,
        courseId: parsed.courseId ?? null,
        topic: parsed.topic ?? null,
        countsAsStudy: parsed.countsAsStudy,
        notes: parsed.notes ?? null,
      })
      .returning();

    return NextResponse.json({ session: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Virheellinen syöte" },
      { status: 400 }
    );
  }
}
