import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, studyGoals } from "@/db";

const updateGoalSchema = z.object({
  targetGraduationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  personalBufferPct: z.number().min(0).max(100).optional(),
  officialHoursPerCredit: z.number().min(1).max(60).optional(),
  weeklyTargetHours: z.number().min(0).max(100).nullable().optional(),
  thesisModel: z.enum(["legacy_15op", "new_10_plus_5op", "undecided"]).optional(),
});

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const rows = await db.select().from(studyGoals);
  return NextResponse.json({ goal: rows[0] ?? null });
}

export async function PATCH(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  try {
    const body = await req.json();
    const parsed = updateGoalSchema.parse(body);

    const existing = await db.select().from(studyGoals);
    if (existing.length === 0) {
      return NextResponse.json({ error: "Tavoitetta ei löytynyt" }, { status: 404 });
    }

    const [updated] = await db
      .update(studyGoals)
      .set({
        targetGraduationDate: parsed.targetGraduationDate,
        personalBufferPct:
          parsed.personalBufferPct !== undefined
            ? parsed.personalBufferPct.toFixed(2)
            : undefined,
        officialHoursPerCredit:
          parsed.officialHoursPerCredit !== undefined
            ? parsed.officialHoursPerCredit.toFixed(2)
            : undefined,
        weeklyTargetHours:
          parsed.weeklyTargetHours !== undefined
            ? parsed.weeklyTargetHours !== null
              ? parsed.weeklyTargetHours.toFixed(2)
              : null
            : undefined,
        thesisModel: parsed.thesisModel,
        updatedAt: new Date(),
      })
      .where(eq(studyGoals.id, existing[0].id))
      .returning();

    return NextResponse.json({ goal: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Virheellinen syöte" },
      { status: 400 }
    );
  }
}
