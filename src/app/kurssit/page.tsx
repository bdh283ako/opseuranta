import { asc, eq } from "drizzle-orm";
import { db, courses, degreeModules } from "@/db";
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
      })
      .from(courses)
      .leftJoin(degreeModules, eq(courses.moduleId, degreeModules.id))
      .orderBy(asc(courses.plannedYear), asc(courses.name)),
    db
      .select({ id: degreeModules.id, name: degreeModules.name })
      .from(degreeModules)
      .orderBy(asc(degreeModules.sortOrder)),
  ]);

  return <CoursesClient initialCourses={allCourses} modules={allModules} />;
}
