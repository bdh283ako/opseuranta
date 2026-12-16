import { NextResponse } from "next/server";
import { db, courses, courseAssessments } from "@/db";

export async function GET() {
  const [allCourses, allAssessments] = await Promise.all([
    db.select({ externalSource: courses.externalSource }).from(courses),
    db
      .select({
        externalId: courseAssessments.externalId,
        confirmedSources: courseAssessments.confirmedSources,
      })
      .from(courseAssessments),
  ]);

  const hasLukkarikone = allAssessments.some(
    (a) =>
      a.externalId?.startsWith("lukkarikone:") ||
      a.confirmedSources.includes("LUKKARIKONE_ICAL")
  );
  const hasMoodle =
    allCourses.some((c) => c.externalSource === "moodle") ||
    allAssessments.some(
      (a) =>
        a.externalId?.startsWith("moodle") ||
        a.confirmedSources.includes("MOODLE_ICAL") ||
        a.confirmedSources.includes("MOODLE_REST")
    );
  const hasPeppi = allCourses.some(
    (c) => c.externalSource === "PEPPI_TRANSCRIPT"
  );

  const missingSources: string[] = [];
  const connectedSources: string[] = [];

  if (hasLukkarikone) connectedSources.push("Lukkarikone (iCal)");
  else missingSources.push("Lukkarikone (iCal)");

  if (hasMoodle) connectedSources.push("Moodle (iCal / REST)");
  else missingSources.push("Moodle (iCal / REST)");

  if (hasPeppi) connectedSources.push("Peppi (MyNet)");
  else missingSources.push("Peppi (MyNet)");

  return NextResponse.json(
    { missingSources, connectedSources },
    { headers: { "Cache-Control": "no-store" } }
  );
}
