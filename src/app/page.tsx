import { redirect } from "next/navigation";
import { db, courses, courseAssessments, studySessions } from "@/db";
import { getStudyDashboardData } from "@/lib/analytics/study-metrics";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ skipOnboarding?: string }>;
}) {
  const [data, params, hasCourse, hasAssessment, hasSession] = await Promise.all([
    getStudyDashboardData(),
    searchParams,
    db.select({ id: courses.id }).from(courses).limit(1),
    db.select({ id: courseAssessments.id }).from(courseAssessments).limit(1),
    db.select({ id: studySessions.id }).from(studySessions).limit(1),
  ]);

  const hasAnyData =
    hasCourse.length > 0 || hasAssessment.length > 0 || hasSession.length > 0;

  if (!hasAnyData && params.skipOnboarding !== "1") {
    redirect("/aloitus");
  }

  return (
    <DashboardClient
      degreeName={data.goal.degreeName}
      degreeTargetCredits={Number(data.goal.degreeTargetCredits)}
      gpa={data.gpa}
      gradedCourseCount={data.gradedCourseCount}
      moduleProgress={data.moduleProgress}
      periodStats={data.periodStats}
      upcomingWeeklySchedule={data.upcomingWeeklySchedule}
      paceForecast={data.paceForecast}
      thesisModel={data.goal.thesisModel}
    />
  );
}
