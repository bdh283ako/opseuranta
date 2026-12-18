import { asc, desc } from "drizzle-orm";
import {
  db,
  degreeModules,
  academicPeriods,
  courses,
  courseAssessments,
  coursePeriods,
  studySessions,
  studyGoals,
} from "@/db";
import { normalizeCourseCode } from "@/lib/connectors/event-canonicalizer";
import { classifyCourseTrack } from "@/lib/analytics/track-alignment";

export type MedianTier = "low" | "medium" | "high" | "intense";

export interface MonthlyTimePoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. 9/25
  hours: number;
  activeDays: number;
  medianHoursPerDay: number;
  medianTier: MedianTier;
}

export interface WeeklyTimePoint {
  weekStart: string; // YYYY-MM-DD (Monday)
  label: string; // e.g. 22.9.
  monthKey: string;
  hours: number;
  activeDays: number;
  medianHoursPerDay: number;
  medianTier: MedianTier;
}

export interface PeriodCreditPoint {
  code: string;
  name: string;
  completedCredits: number;
  plannedCredits: number;
  splitCredits: number;
  gpa: number | null;
}

export interface UpcomingWeekPoint {
  weekStart: string;
  label: string;
  lukkarikone: number;
  moodle: number;
  other: number;
  total: number;
}

export interface EstimatedMonthlyWorkloadPoint {
  monthKey: string;
  label: string;
  credits: number;
  estimatedHours: number;
  courseCount: number;
}

export interface ModuleProgressItem {
  id: string;
  code: string | null;
  name: string;
  parentId: string | null;
  targetCredits: number | null;
  completedCredits: number;
  plannedCredits: number;
  includeInHops: boolean;
  includeInPace: boolean;
}

export interface PaceForecast {
  totalStudyHours: number;
  activeStudyDays: number;
  avgHoursPerActiveDay: number;
  completedTotalCredits: number;
  completedHopsCredits: number;
  paceDenominatorCredits: number; // excludes credit transfers & internship
  remainingHopsCredits: number;
  ownHoursPerCredit: number;
  officialHoursPerCredit: number;
  bufferPct: number;
  ownRemainingHoursBase: number;
  ownRemainingHoursWithBuffer: number;
  officialRemainingHours: number;
  weeksRemaining: number;
  ownWeeklyHours: number;
  officialWeeklyHours: number;
  targetGraduationDate: string;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function getMedianTier(h: number): MedianTier {
  if (h < 2) return "low";
  if (h < 4.5) return "medium";
  if (h <= 7) return "high";
  return "intense";
}

function getMondayISO(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return dt.toISOString().slice(0, 10);
}

export async function getStudyDashboardData() {
  const [
    allModules,
    allPeriods,
    rawCourses,
    allAssessments,
    allCoursePeriods,
    allSessions,
    goalsList,
  ] = await Promise.all([
    db.select().from(degreeModules).orderBy(asc(degreeModules.sortOrder)),
    db.select().from(academicPeriods).orderBy(asc(academicPeriods.sortOrder)),
    db.select().from(courses).orderBy(asc(courses.name)),
    db
      .select({
        id: courseAssessments.id,
        title: courseAssessments.title,
        dueAt: courseAssessments.dueAt,
        externalId: courseAssessments.externalId,
        confirmedSources: courseAssessments.confirmedSources,
        status: courseAssessments.status,
      })
      .from(courseAssessments),
    db.select().from(coursePeriods),
    db.select().from(studySessions).orderBy(desc(studySessions.studyDate)),
    db.select().from(studyGoals),
  ]);

  const peppiCompletedCodes = new Set(
    rawCourses
      .filter(
        (c) =>
          c.externalSource === "PEPPI_TRANSCRIPT" && c.status === "completed"
      )
      .map((c) => normalizeCourseCode(c.courseCode))
      .filter((c): c is string => Boolean(c))
  );

  const allCourses = rawCourses.filter((c) => {
    if (c.status === "dropped" || c.externalId === "ical:unassigned") return false;
    const code = normalizeCourseCode(c.courseCode);
    const archivedByPeppi = Boolean(
      c.externalSource === "moodle" &&
        c.status !== "completed" &&
        c.status !== "awaiting_grade" &&
        code &&
        peppiCompletedCodes.has(code)
    );
    return !archivedByPeppi;
  });

  const goal = goalsList[0] ?? {
    degreeName: "Tradenomi (AMK), Tietojenkäsittely",
    degreeTargetCredits: "210.0",
    startDate: "2025-09-22",
    targetGraduationDate: "2027-09-30",
    officialHoursPerCredit: "27.00",
    personalBufferPct: "15.00",
    weeklyTargetHours: "36.00",
    monthlyBookTarget: 2,
    thesisModel: "new_10_plus_5op",
  };

  // 1. GPA (numeric 1-5 only, completed/awaiting_grade excluded if null)
  const gradedCourses = allCourses.filter(
    (c) =>
      (c.status === "completed" || c.status === "awaiting_grade") &&
      c.gradeNumeric !== null
  );
  const gpa =
    gradedCourses.length > 0
      ? Number(
          (
            gradedCourses.reduce((sum, c) => sum + (c.gradeNumeric ?? 0), 0) /
            gradedCourses.length
          ).toFixed(2)
        )
      : null;

  // 2. Module progress
  const moduleMap = new Map(allModules.map((m) => [m.id, m]));
  const moduleStats = new Map<string, { completed: number; planned: number }>();
  for (const m of allModules) {
    moduleStats.set(m.id, { completed: 0, planned: 0 });
  }

  for (const c of allCourses) {
    if (!c.moduleId) continue;
    const cr = Number(c.credits ?? 0);
    const isDone = c.status === "completed" || c.status === "awaiting_grade";
    const isPlanned = c.status === "planned" || c.status === "enrolled" || c.status === "in_progress";

    const direct = moduleStats.get(c.moduleId);
    if (direct) {
      if (isDone) direct.completed += cr;
      else if (isPlanned) direct.planned += cr;
    }

    const mod = moduleMap.get(c.moduleId);
    if (mod?.parentId) {
      const parent = moduleStats.get(mod.parentId);
      if (parent) {
        if (isDone) parent.completed += cr;
        else if (isPlanned) parent.planned += cr;
      }
    }
  }

  let moduleProgress: ModuleProgressItem[] = allModules.map((m) => {
    const st = moduleStats.get(m.id) ?? { completed: 0, planned: 0 };
    return {
      id: m.id,
      code: m.code,
      name: m.name,
      parentId: m.parentId,
      targetCredits: m.targetCredits ? Number(m.targetCredits) : null,
      completedCredits: Number(st.completed.toFixed(1)),
      plannedCredits: Number(st.planned.toFixed(1)),
      includeInHops: m.includeInHops,
      includeInPace: m.includeInPace,
    };
  });

  if (moduleProgress.length === 0 && allCourses.length > 0) {
    const buckets: Record<
      string,
      { name: string; target: number; completed: number; planned: number }
    > = {
      software: { name: "Ohjelmistokehitys (SOF)", target: 30, completed: 0, planned: 0 },
      digital: { name: "Digitaaliset palvelut (DIG)", target: 30, completed: 0, planned: 0 },
      shared: { name: "Yhteinen silta (Front End / Web)", target: 15, completed: 0, planned: 0 },
      transfer: { name: "Hyväksiluvut & Harjoittelu", target: 30, completed: 0, planned: 0 },
      other: { name: "Perus-, kieli- ja muut opinnot", target: 105, completed: 0, planned: 0 },
    };

    for (const c of allCourses) {
      const cr = Number(c.credits ?? 0);
      const isDone = c.status === "completed" || c.status === "awaiting_grade";
      const isPlanned =
        c.status === "planned" || c.status === "enrolled" || c.status === "in_progress";
      if (!isDone && !isPlanned) continue;

      let key = "other";
      if (c.isCreditTransfer) {
        key = "transfer";
      } else {
        const { track } = classifyCourseTrack({
          id: c.id,
          courseCode: c.courseCode,
          name: c.name,
          credits: cr,
          status: c.status,
          moduleName: null,
          externalSource: c.externalSource,
        });
        key = track;
      }

      if (isDone) buckets[key].completed += cr;
      else buckets[key].planned += cr;
    }

    moduleProgress = Object.entries(buckets).map(([key, b]) => ({
      id: `auto-${key}`,
      code: key.toUpperCase(),
      name: b.name,
      parentId: null,
      targetCredits: b.target,
      completedCredits: Number(b.completed.toFixed(1)),
      plannedCredits: Number(b.planned.toFixed(1)),
      includeInHops: true,
      includeInPace: true,
    }));
  }

  // 3. Study Time Series (countsAsStudy = true)
  const validSessions = allSessions.filter((s) => s.countsAsStudy);
  const dailyHoursMap = new Map<string, number>();
  for (const s of validSessions) {
    dailyHoursMap.set(
      s.studyDate,
      (dailyHoursMap.get(s.studyDate) ?? 0) + s.durationMinutes / 60
    );
  }

  const totalStudyHours = Number(
    Array.from(dailyHoursMap.values())
      .reduce((a, b) => a + b, 0)
      .toFixed(1)
  );
  const activeStudyDays = dailyHoursMap.size;
  const avgHoursPerActiveDay =
    activeStudyDays > 0 ? Number((totalStudyHours / activeStudyDays).toFixed(2)) : 0;

  // Monthly aggregation
  const monthDaysMap = new Map<string, number[]>();
  for (const [dateStr, hrs] of dailyHoursMap.entries()) {
    const mk = dateStr.slice(0, 7);
    const list = monthDaysMap.get(mk) ?? [];
    list.push(hrs);
    monthDaysMap.set(mk, list);
  }

  const monthlySeries: MonthlyTimePoint[] = Array.from(monthDaysMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, dayHrs]) => {
      const [y, m] = monthKey.split("-");
      const hours = Number(dayHrs.reduce((a, b) => a + b, 0).toFixed(1));
      const med = Number(median(dayHrs).toFixed(2));
      return {
        monthKey,
        label: `${Number(m)}/${y.slice(2)}`,
        hours,
        activeDays: dayHrs.length,
        medianHoursPerDay: med,
        medianTier: getMedianTier(med),
      };
    });

  // Weekly aggregation
  const weekDaysMap = new Map<string, number[]>();
  for (const [dateStr, hrs] of dailyHoursMap.entries()) {
    const wk = getMondayISO(dateStr);
    const list = weekDaysMap.get(wk) ?? [];
    list.push(hrs);
    weekDaysMap.set(wk, list);
  }

  const weeklySeries: WeeklyTimePoint[] = Array.from(weekDaysMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, dayHrs]) => {
      const [, m, d] = weekStart.split("-");
      const hours = Number(dayHrs.reduce((a, b) => a + b, 0).toFixed(1));
      const med = Number(median(dayHrs).toFixed(2));
      return {
        weekStart,
        label: `${Number(d)}.${Number(m)}.`,
        monthKey: weekStart.slice(0, 7),
        hours,
        activeDays: dayHrs.length,
        medianHoursPerDay: med,
        medianTier: getMedianTier(med),
      };
    });

  // 4. Period Credits & GPA
  const courseById = new Map(allCourses.map((c) => [c.id, c]));
  let periodStats: PeriodCreditPoint[] = allPeriods
    .filter((p) => p.periodType === "period" || p.periodType === "summer")
    .map((p) => {
      const links = allCoursePeriods.filter((cp) => cp.periodId === p.id);
      let completedCredits = 0;
      let plannedCredits = 0;
      let splitCredits = 0;
      const grades: number[] = [];

      for (const l of links) {
        const c = courseById.get(l.courseId);
        if (!c || c.status === "dropped") continue;
        const share = Number(l.creditShare);
        const cr = Number(c.credits) * share;
        const isDone = c.status === "completed" || c.status === "awaiting_grade";

        if (share < 1) {
          splitCredits += cr;
        } else if (isDone) {
          completedCredits += cr;
        } else {
          plannedCredits += cr;
        }

        if (isDone && c.gradeNumeric !== null) {
          grades.push(c.gradeNumeric);
        }
      }

      return {
        code: p.code,
        name: p.name,
        completedCredits: Number(completedCredits.toFixed(1)),
        plannedCredits: Number(plannedCredits.toFixed(1)),
        splitCredits: Number(splitCredits.toFixed(1)),
        gpa:
          grades.length > 0
            ? Number((grades.reduce((a, b) => a + b, 0) / grades.length).toFixed(2))
            : null,
      };
    });

  const hasPeriodCredits = periodStats.some(
    (p) => p.completedCredits + p.plannedCredits + p.splitCredits > 0
  );
  if (!hasPeriodCredits && allCourses.length > 0) {
    const termMap = new Map<
      string,
      { label: string; completed: number; planned: number; grades: number[] }
    >();

    for (const c of allCourses) {
      const cr = Number(c.credits ?? 0);
      const isDone = c.status === "completed" || c.status === "awaiting_grade";
      const isPlanned =
        c.status === "planned" || c.status === "enrolled" || c.status === "in_progress";
      if (!isDone && !isPlanned) continue;

      const dateStr = c.gradedDate ?? c.endDate;
      let termKey = "9999-9";
      let termLabel = "Muu / avoin";
      if (dateStr && /^\d{4}-\d{2}/.test(dateStr)) {
        const year = dateStr.slice(0, 4);
        const month = Number(dateStr.slice(5, 7));
        const isSpring = month >= 1 && month <= 7;
        termKey = `${year}-${isSpring ? "1" : "2"}`;
        termLabel = `${year} ${isSpring ? "Kevät" : "Syksy"}`;
      }

      const entry = termMap.get(termKey) ?? {
        label: termLabel,
        completed: 0,
        planned: 0,
        grades: [],
      };
      if (isDone) entry.completed += cr;
      else entry.planned += cr;
      if (isDone && c.gradeNumeric !== null) entry.grades.push(c.gradeNumeric);
      termMap.set(termKey, entry);
    }

    periodStats = Array.from(termMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([code, t]) => ({
        code,
        name: t.label,
        completedCredits: Number(t.completed.toFixed(1)),
        plannedCredits: Number(t.planned.toFixed(1)),
        splitCredits: 0,
        gpa:
          t.grades.length > 0
            ? Number((t.grades.reduce((a, b) => a + b, 0) / t.grades.length).toFixed(2))
            : null,
      }));
  }

  // 4b. Upcoming Weekly Schedule (next 12 weeks from Lukkarikone + Moodle)
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const horizonEnd = new Date(todayStart.getTime() + 84 * 24 * 60 * 60 * 1000);
  const upcomingMap = new Map<
    string,
    { lukkarikone: number; moodle: number; other: number }
  >();

  for (const a of allAssessments) {
    if (!a.dueAt) continue;
    const dt = new Date(a.dueAt);
    if (dt < todayStart || dt > horizonEnd) continue;
    const wk = getMondayISO(dt.toISOString().slice(0, 10));
    const bucket = upcomingMap.get(wk) ?? { lukkarikone: 0, moodle: 0, other: 0 };

    const isLukkari =
      a.externalId?.startsWith("lukkarikone:") ||
      a.confirmedSources.includes("LUKKARIKONE_ICAL");
    const isMoodle =
      a.externalId?.startsWith("moodle") ||
      a.confirmedSources.includes("MOODLE_ICAL") ||
      a.confirmedSources.includes("MOODLE_REST");

    if (isLukkari) bucket.lukkarikone += 1;
    else if (isMoodle) bucket.moodle += 1;
    else bucket.other += 1;

    upcomingMap.set(wk, bucket);
  }

  const upcomingWeeklySchedule: UpcomingWeekPoint[] = Array.from(upcomingMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStart, b]) => {
      const [, m, d] = weekStart.split("-");
      return {
        weekStart,
        label: `${Number(d)}.${Number(m)}.`,
        lukkarikone: b.lukkarikone,
        moodle: b.moodle,
        other: b.other,
        total: b.lukkarikone + b.moodle + b.other,
      };
    });

  // 5. Pace & Forecast (PPTX slides 11-14)
  let completedTotalCredits = 0;
  let completedHopsCredits = 0;
  let paceDenominatorCredits = 0;

  for (const c of allCourses) {
    const isDone = c.status === "completed" || c.status === "awaiting_grade";
    if (!isDone) continue;
    const cr = Number(c.credits ?? 0);
    completedTotalCredits += cr;
    if (!c.isOutsideHops) {
      completedHopsCredits += cr;
    }
    const mod = c.moduleId ? moduleMap.get(c.moduleId) : null;
    const modIncludesPace = mod ? mod.includeInPace : true;
    if (!c.isCreditTransfer && modIncludesPace) {
      paceDenominatorCredits += cr;
    }
  }

  const targetTotal = Number(goal.degreeTargetCredits);
  const remainingHopsCredits = Math.max(0, Number((targetTotal - completedHopsCredits).toFixed(1)));
  const ownHoursPerCredit =
    paceDenominatorCredits > 0
      ? Number((totalStudyHours / paceDenominatorCredits).toFixed(2))
      : 0;
  const officialHoursPerCredit = Number(goal.officialHoursPerCredit);

  // 4c. Estimated monthly workload from completed courses (Peppi)
  const estMonthMap = new Map<string, { credits: number; courseCount: number }>();
  for (const c of allCourses) {
    const isDone = c.status === "completed" || c.status === "awaiting_grade";
    if (!isDone) continue;
    const dateStr = c.gradedDate ?? c.endDate;
    if (!dateStr || !/^\d{4}-\d{2}/.test(dateStr)) continue;
    const mk = dateStr.slice(0, 7);
    const entry = estMonthMap.get(mk) ?? { credits: 0, courseCount: 0 };
    entry.credits += Number(c.credits ?? 0);
    entry.courseCount += 1;
    estMonthMap.set(mk, entry);
  }

  const estimatedMonthlyWorkload: EstimatedMonthlyWorkloadPoint[] = Array.from(
    estMonthMap.entries()
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, v]) => {
      const [y, m] = monthKey.split("-");
      const credits = Number(v.credits.toFixed(1));
      return {
        monthKey,
        label: `${Number(m)}/${y.slice(2)}`,
        credits,
        estimatedHours: Math.round(credits * officialHoursPerCredit),
        courseCount: v.courseCount,
      };
    });
  const bufferPct = Number(goal.personalBufferPct);

  const ownRemainingHoursBase = Math.round(remainingHopsCredits * ownHoursPerCredit);
  const ownRemainingHoursWithBuffer = Math.round(
    ownRemainingHoursBase * (1 + bufferPct / 100)
  );
  const officialRemainingHours = Math.round(
    remainingHopsCredits * officialHoursPerCredit
  );

  const now = new Date();
  const targetDt = new Date(`${goal.targetGraduationDate}T00:00:00Z`);
  const diffDays = Math.max(
    7,
    Math.ceil((targetDt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  );
  const weeksRemaining = Math.max(1, Math.round(diffDays / 7));

  const paceForecast: PaceForecast = {
    totalStudyHours,
    activeStudyDays,
    avgHoursPerActiveDay,
    completedTotalCredits: Number(completedTotalCredits.toFixed(1)),
    completedHopsCredits: Number(completedHopsCredits.toFixed(1)),
    paceDenominatorCredits: Number(paceDenominatorCredits.toFixed(1)),
    remainingHopsCredits,
    ownHoursPerCredit,
    officialHoursPerCredit,
    bufferPct,
    ownRemainingHoursBase,
    ownRemainingHoursWithBuffer,
    officialRemainingHours,
    weeksRemaining,
    ownWeeklyHours: Number((ownRemainingHoursWithBuffer / weeksRemaining).toFixed(1)),
    officialWeeklyHours: Number((officialRemainingHours / weeksRemaining).toFixed(1)),
    targetGraduationDate: goal.targetGraduationDate,
  };

  return {
    goal,
    gpa,
    gradedCourseCount: gradedCourses.length,
    moduleProgress,
    monthlySeries,
    weeklySeries,
    periodStats,
    upcomingWeeklySchedule,
    estimatedMonthlyWorkload,
    paceForecast,
  };
}
