import { asc, eq } from "drizzle-orm";
import { db, courses, degreeModules } from "@/db";
import { normalizeCourseCode } from "@/lib/connectors/event-canonicalizer";
import type {
  StudyTrack,
  TrackCourseInput,
} from "@/lib/analytics/track-alignment";
import { StudyPlannerClient } from "@/components/StudyPlannerClient";

export const dynamic = "force-dynamic";

const VALID_TRACKS = new Set<StudyTrack>([
  "software",
  "digital",
  "shared",
  "other",
]);

export default async function StudyPlannerPage() {
  const rows = await db
    .select({
      id: courses.id,
      courseCode: courses.courseCode,
      name: courses.name,
      credits: courses.credits,
      status: courses.status,
      moduleName: degreeModules.name,
      externalSource: courses.externalSource,
      externalId: courses.externalId,
      gradeNumeric: courses.gradeNumeric,
      gradeLabel: courses.gradeLabel,
      rawMetadata: courses.rawMetadata,
    })
    .from(courses)
    .leftJoin(degreeModules, eq(courses.moduleId, degreeModules.id))
    .orderBy(asc(courses.plannedYear), asc(courses.name));

  const peppiCompletedCodes = new Set(
    rows
      .filter(
        (c) =>
          c.externalSource === "PEPPI_TRANSCRIPT" && c.status === "completed"
      )
      .map((c) => normalizeCourseCode(c.courseCode))
      .filter((c): c is string => Boolean(c))
  );

  const initialCourses: TrackCourseInput[] = rows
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
    const rawOverride =
      c.rawMetadata && typeof c.rawMetadata.trackOverride === "string"
        ? c.rawMetadata.trackOverride
        : null;
    const trackOverride =
      rawOverride && VALID_TRACKS.has(rawOverride as StudyTrack)
        ? (rawOverride as StudyTrack)
        : null;

    return {
      id: c.id,
      courseCode: c.courseCode,
      name: c.name,
      credits: Number(c.credits) || 0,
      status: c.status,
      moduleName: c.moduleName,
      externalSource: c.externalSource,
      archivedByPeppi,
      trackOverride,
      gradeNumeric: c.gradeNumeric,
      gradeLabel: c.gradeLabel,
    };
  });

  return <StudyPlannerClient initialCourses={initialCourses} />;
}
