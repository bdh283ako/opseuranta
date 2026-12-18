import { asc, eq } from "drizzle-orm";
import { db, courses, degreeModules } from "@/db";
import { normalizeCourseCode } from "@/lib/connectors/event-canonicalizer";
import { CoursesClient } from "@/components/CoursesClient";

export const dynamic = "force-dynamic";

export default async function CoursesPage() {
  const [allCourses, allModules] = await Promise.all([
    db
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
        credits: courses.credits,
        gradeNumeric: courses.gradeNumeric,
        gradeLabel: courses.gradeLabel,
        notes: courses.notes,
        externalSource: courses.externalSource,
        externalId: courses.externalId,
      })
      .from(courses)
      .leftJoin(degreeModules, eq(courses.moduleId, degreeModules.id))
      .orderBy(asc(courses.plannedYear), asc(courses.name)),
    db
      .select({ id: degreeModules.id, name: degreeModules.name })
      .from(degreeModules)
      .orderBy(asc(degreeModules.sortOrder)),
  ]);

  const peppiCompletedCodes = new Set(
    allCourses
      .filter((c) => c.externalSource === "PEPPI_TRANSCRIPT" && c.status === "completed")
      .map((c) => normalizeCourseCode(c.courseCode))
      .filter((c): c is string => Boolean(c))
  );

  const enrichedCourses = allCourses
    .filter((c) => c.externalId !== "ical:unassigned")
    .map((c) => {
    const code = normalizeCourseCode(c.courseCode);
    const archivedByPeppi = Boolean(
      c.externalSource === "moodle" &&
        c.status !== "completed" &&
        c.status !== "awaiting_grade" &&
        code &&
        peppiCompletedCodes.has(code)
    );
    return { ...c, archivedByPeppi };
  });

  return <CoursesClient initialCourses={enrichedCourses} modules={allModules} />;
}
