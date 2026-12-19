import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { db, courses, courseAssessments } from "@/db";

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const [allCourses, allAssessments] = await Promise.all([
    db.select({ externalSource: courses.externalSource }).from(courses),
    db
      .select({
        externalId: courseAssessments.externalId,
        confirmedSources: courseAssessments.confirmedSources,
        dueAt: courseAssessments.dueAt,
      })
      .from(courseAssessments),
  ]);

  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);

  const hasPeppi = allCourses.some(
    (c) => c.externalSource === "PEPPI_TRANSCRIPT"
  );
  const hasMoodle =
    allCourses.some((c) => c.externalSource === "moodle") ||
    allAssessments.some(
      (a) =>
        a.externalId?.startsWith("moodle") ||
        a.confirmedSources.includes("MOODLE_ICAL") ||
        a.confirmedSources.includes("MOODLE_REST")
    );
  const hasLukkarikone = allAssessments.some(
    (a) =>
      (a.externalId?.startsWith("lukkarikone:") ||
        a.confirmedSources.includes("LUKKARIKONE_ICAL")) &&
      (!a.dueAt || a.dueAt >= startOfToday)
  );

  const missingSources: string[] = [];
  const connectedSources: string[] = [];

  if (hasPeppi) connectedSources.push("Peppi (MyNet): Suoritukset");
  else missingSources.push("Peppi (MyNet): Suoritukset");

  if (hasMoodle) connectedSources.push("Moodle: Nykytilanne");
  else missingSources.push("Moodle: Nykytilanne");

  if (hasLukkarikone) connectedSources.push("Lukkarikone: Tulevat aikataulut");
  else missingSources.push("Lukkarikone: Tulevat aikataulut");

  return NextResponse.json(
    { missingSources, connectedSources },
    { headers: { "Cache-Control": "no-store" } }
  );
}
