import { db, courses, courseAssessments } from "@/db";
import { HaagaHeliaConnectWizard } from "@/components/HaagaHeliaConnectWizard";

export const dynamic = "force-dynamic";

export default async function AloitusPage() {
  const [allCourses, allAssessments] = await Promise.all([
    db.select({ id: courses.id, externalSource: courses.externalSource }).from(courses),
    db
      .select({
        externalId: courseAssessments.externalId,
        confirmedSources: courseAssessments.confirmedSources,
      })
      .from(courseAssessments),
  ]);

  const lukkarikoneEventsCount = allAssessments.filter(
    (a) =>
      a.externalId?.startsWith("lukkarikone:") ||
      a.confirmedSources.includes("LUKKARIKONE_ICAL")
  ).length;

  const moodleEventsCount = allAssessments.filter(
    (a) =>
      a.externalId?.startsWith("moodle") ||
      a.confirmedSources.includes("MOODLE_ICAL") ||
      a.confirmedSources.includes("MOODLE_REST")
  ).length;

  const peppiCoursesCount = allCourses.filter(
    (c) => c.externalSource === "PEPPI_TRANSCRIPT"
  ).length;

  return (
    <HaagaHeliaConnectWizard
      sourceStatus={{
        lukkarikoneEventsCount,
        moodleEventsCount,
        peppiCoursesCount,
        totalCoursesCount: allCourses.length,
      }}
    />
  );
}
