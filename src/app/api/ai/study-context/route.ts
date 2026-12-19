import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { asc } from "drizzle-orm";
import { db, courses, studyGoals } from "@/db";
import { normalizeCourseCode } from "@/lib/connectors/event-canonicalizer";
import { computeTrackAlignment } from "@/lib/analytics/track-alignment";
import { redactSecrets, stripFinnishPii } from "@/lib/privacy-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  try {
    const [rawCourses, goalsList] = await Promise.all([
      db
        .select({
          id: courses.id,
          courseCode: courses.courseCode,
          name: courses.name,
          credits: courses.credits,
          status: courses.status,
          gradeNumeric: courses.gradeNumeric,
          gradeLabel: courses.gradeLabel,
          externalSource: courses.externalSource,
          externalId: courses.externalId,
          isCreditTransfer: courses.isCreditTransfer,
        })
        .from(courses)
        .orderBy(asc(courses.name)),
      db.select().from(studyGoals).limit(1),
    ]);

    const peppiCompletedCodes = new Set(
      rawCourses
        .filter(
          (c) =>
            c.externalSource === "PEPPI_TRANSCRIPT" && c.status === "completed"
        )
        .map((c) => normalizeCourseCode(c.courseCode))
        .filter((c): c is string => Boolean(c))
    );

    const activeCourses = rawCourses.filter((c) => {
      if (c.status === "dropped" || c.externalId === "ical:unassigned") return false;
      const code = normalizeCourseCode(c.courseCode);
      const archivedByPeppi = Boolean(
        c.externalSource === "moodle" &&
          c.status !== "completed" &&
          c.status !== "awaiting_grade" &&
          code &&
          peppiCompletedCodes.has(code)
      );
      return !archivedByPeppi;
    });

    const goal = goalsList[0] ?? {
      degreeName: "Tradenomi (AMK), Tietojenkäsittely",
      degreeTargetCredits: "210.0",
      targetGraduationDate: "2027-09-30",
    };

    let completedCredits = 0;
    const grades: number[] = [];

    for (const c of activeCourses) {
      const isDone = c.status === "completed" || c.status === "awaiting_grade";
      if (!isDone) continue;
      completedCredits += Number(c.credits) || 0;
      if (c.gradeNumeric !== null) grades.push(c.gradeNumeric);
    }

    completedCredits = Math.round(completedCredits * 10) / 10;
    const gpa =
      grades.length > 0
        ? (grades.reduce((a, b) => a + b, 0) / grades.length).toFixed(2)
        : "—";

    const trackReport = computeTrackAlignment(
      activeCourses.map((c) => ({
        id: c.id,
        courseCode: c.courseCode,
        name: c.name,
        credits: Number(c.credits) || 0,
        status: c.status,
        moduleName: null,
        externalSource: c.externalSource,
      }))
    );

    const courseLines = activeCourses.map((c) => {
      const grade =
        c.gradeLabel ?? (c.gradeNumeric !== null ? String(c.gradeNumeric) : "—");
      return `- [${c.status}] ${c.courseCode ? `${c.courseCode} ` : ""}${c.name} (${Number(c.credits) || 0} op, arvosana ${grade})`;
    });

    const rawSummary = [
      `Tutkinto: ${goal.degreeName} (tavoite ${Number(goal.degreeTargetCredits)} op, valmistuminen ${goal.targetGraduationDate})`,
      `Suoritettu: ${completedCredits} op · Keskiarvo: ${gpa}`,
      `Suuntautuminen (suunnitelmalla): Ohjelmistokehitys ${trackReport.software.totalWithPlanned} op (ydin ${trackReport.software.coreCompleted}+${trackReport.software.corePlanned} op) vs. Digitaaliset palvelut ${trackReport.digital.totalWithPlanned} op (ydin ${trackReport.digital.coreCompleted}+${trackReport.digital.corePlanned} op), yhteinen silta ${trackReport.software.sharedCompleted + trackReport.software.sharedPlanned} op.`,
      `Huomiot: ${trackReport.challenges.join(" ")}`,
      "",
      `Kurssit (${activeCourses.length} kpl):`,
      ...courseLines,
    ].join("\n");

    const summary = stripFinnishPii(rawSummary).slice(0, 8000);

    return NextResponse.json(
      {
        ok: true,
        summary,
        courseCount: activeCourses.length,
        completedCredits,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: redactSecrets(
          err instanceof Error
            ? err.message
            : "Opintoyhteenvedon muodostus epäonnistui."
        ),
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
