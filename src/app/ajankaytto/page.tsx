import { desc, asc, eq } from "drizzle-orm";
import { db, studySessions, courses } from "@/db";
import { getStudyDashboardData } from "@/lib/analytics/study-metrics";
import { TimeTrackingClient } from "@/components/TimeTrackingClient";

export const dynamic = "force-dynamic";

export default async function TimeTrackingPage() {
  const [analytics, recentSessions, courseOptions] = await Promise.all([
    getStudyDashboardData(),
    db
      .select({
        id: studySessions.id,
        studyDate: studySessions.studyDate,
        startedAt: studySessions.startedAt,
        endedAt: studySessions.endedAt,
        durationMinutes: studySessions.durationMinutes,
        courseId: studySessions.courseId,
        courseName: courses.name,
        topic: studySessions.topic,
        countsAsStudy: studySessions.countsAsStudy,
        exclusionReason: studySessions.exclusionReason,
      })
      .from(studySessions)
      .leftJoin(courses, eq(studySessions.courseId, courses.id))
      .orderBy(desc(studySessions.studyDate), desc(studySessions.createdAt))
      .limit(100),
    db
      .select({ id: courses.id, name: courses.name })
      .from(courses)
      .orderBy(asc(courses.name)),
  ]);

  return (
    <TimeTrackingClient
      monthlySeries={analytics.monthlySeries}
      weeklySeries={analytics.weeklySeries}
      estimatedMonthlyWorkload={analytics.estimatedMonthlyWorkload}
      upcomingWeeklySchedule={analytics.upcomingWeeklySchedule}
      recentSessions={recentSessions}
      courseOptions={courseOptions}
      totalStudyHours={analytics.paceForecast.totalStudyHours}
      activeStudyDays={analytics.paceForecast.activeStudyDays}
      avgHoursPerActiveDay={analytics.paceForecast.avgHoursPerActiveDay}
    />
  );
}
