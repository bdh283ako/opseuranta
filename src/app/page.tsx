import { redirect } from "next/navigation";
import { getStudyDashboardData } from "@/lib/analytics/study-metrics";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ skipOnboarding?: string }>;
}) {
  const [data, params] = await Promise.all([
    getStudyDashboardData(),
    searchParams,
  ]);

  if (
    data.paceForecast.completedHopsCredits === 0 &&
    data.paceForecast.totalStudyHours === 0 &&
    params.skipOnboarding !== "1"
  ) {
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
      paceForecast={data.paceForecast}
      thesisModel={data.goal.thesisModel}
    />
  );
}
