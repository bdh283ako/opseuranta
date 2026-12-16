import { getStudyDashboardData } from "@/lib/analytics/study-metrics";
import { DashboardClient } from "@/components/DashboardClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const data = await getStudyDashboardData();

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
