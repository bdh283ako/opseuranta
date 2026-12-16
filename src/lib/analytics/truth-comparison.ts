import fs from "node:fs";
import path from "node:path";
import { desc } from "drizzle-orm";
import {
  db,
  courses,
  courseAssessments,
  studySessions,
  externalSyncRuns,
} from "@/db";
import { normalizeCourseCode } from "@/lib/connectors/event-canonicalizer";

export type ComparisonStatus =
  | "YHTENEVÄ"
  | "EROAVUUS"
  | "VAIN RAW"
  | "VAIN RAJAPINTA";

export type DiscrepancyType =
  | "credits_mismatch"
  | "grade_or_status_mismatch"
  | "date_mismatch"
  | "only_in_raw"
  | "only_in_connectors";

export interface ConflictSummary {
  hasConflicts: boolean;
  conflictCount: number;
  creditsMismatchCount: number;
  gradeStatusMismatchCount: number;
  onlyInRawCount: number;
  onlyInConnectorsCount: number;
}

export interface CourseSideSnapshot {
  source: string;
  name: string;
  courseCode: string | null;
  institution: string;
  credits: number;
  status: string;
  gradeLabel: string | null;
  endDate: string | null;
  gradedDate: string | null;
  loggedHours: number;
  assessmentCount: number;
}

export interface CourseComparisonRow {
  key: string;
  courseCode: string | null;
  displayName: string;
  raw: CourseSideSnapshot | null;
  external: CourseSideSnapshot | null;
  externalSources: string[];
  comparisonStatus: ComparisonStatus;
  discrepancyTypes: DiscrepancyType[];
  creditsDelta: number | null;
  discrepancyReasons: string[];
  hasHistoricalMoodle: boolean;
  historicalMoodleNote: string | null;
}

export interface ScheduleComparisonSummary {
  totalRawStudyHours: number;
  activeStudyDays: number;
  rawSessionCount: number;
  externalEventCount: number;
  icalEventCount: number;
  moodleAssignmentCount: number;
  upcomingExternalDeadlines: number;
}

export interface SourceStat {
  source: string;
  isRaw: boolean;
  courseCount: number;
  totalCredits: number;
  completedCredits: number;
  eventCount: number;
  lastSyncStatus: string | null;
  lastSyncAt: string | null;
}

export interface RawStatusCheck {
  hasRawDir: boolean;
  xlsxFiles: { name: string; sizeKb: number; modifiedAt: string }[];
  lastExcelImport: {
    status: string;
    finishedAt: string | null;
    recordsImported: number;
  } | null;
  warnings: string[];
}

export interface TruthComparisonReport {
  generatedAt: string;
  conflictSummary: ConflictSummary;
  summary: {
    totalRows: number;
    consistentCount: number;
    conflictCount: number;
    rawOnlyCount: number;
    externalOnlyCount: number;
    totalRawCredits: number;
    totalExternalCredits: number;
    totalCreditsDelta: number;
    historicalMoodleCount: number;
  };
  scheduleSummary: ScheduleComparisonSummary;
  sourceStats: SourceStat[];
  rows: CourseComparisonRow[];
  rawCheck: RawStatusCheck;
}

function isRawSource(source: string | null | undefined): boolean {
  if (!source) return false;
  const s = source.trim().toUpperCase();
  return s === "EXCEL_IMPORT" || s === "EXCEL_RAW";
}

function normalizeMatchKey(courseCode: string | null, name: string): string {
  const baseCode = normalizeCourseCode(courseCode);
  if (baseCode) {
    return `code:${baseCode}`;
  }
  if (courseCode && courseCode.trim().length > 0) {
    return `code:${courseCode.trim().toUpperCase()}`;
  }
  const cleanName = name
    .toLowerCase()
    .replace(/[^a-z0-9äöå]+/gi, " ")
    .trim();
  return `name:${cleanName}`;
}

function checkRawDirectory(
  syncRuns: Array<{
    sourceSystem: string;
    status: string;
    finishedAt: Date | null;
    recordsImported: number;
  }>
): RawStatusCheck {
  const rawDir = path.join(process.cwd(), "RAW");
  const warnings: string[] = [];
  let hasRawDir = false;
  const xlsxFiles: { name: string; sizeKb: number; modifiedAt: string }[] = [];

  try {
    if (fs.existsSync(rawDir) && fs.statSync(rawDir).isDirectory()) {
      hasRawDir = true;
      const entries = fs.readdirSync(rawDir);
      for (const entry of entries) {
        if (entry.startsWith("~$")) continue;
        if (entry.toLowerCase().endsWith(".xlsx")) {
          const full = path.join(rawDir, entry);
          const st = fs.statSync(full);
          xlsxFiles.push({
            name: entry,
            sizeKb: Math.round(st.size / 1024),
            modifiedAt: st.mtime.toISOString(),
          });
        }
      }
    }
  } catch {
    warnings.push("RAW/-kansion lukeminen epäonnistui.");
  }

  const excelRun = syncRuns.find((r) => r.sourceSystem === "excel_initial") ?? null;
  if (hasRawDir && xlsxFiles.length > 0 && !excelRun) {
    warnings.push("RAW/-kansiossa on .xlsx-tiedosto, mutta tuontia ei ole vielä ajettu.");
  }
  if (excelRun && excelRun.status === "failed") {
    warnings.push("Viimeisin RAW Excel -tuonti epäonnistui.");
  }

  return {
    hasRawDir,
    xlsxFiles,
    lastExcelImport: excelRun
      ? {
          status: excelRun.status,
          finishedAt: excelRun.finishedAt ? excelRun.finishedAt.toISOString() : null,
          recordsImported: excelRun.recordsImported,
        }
      : null,
    warnings,
  };
}

export async function getTruthComparisonReport(): Promise<TruthComparisonReport> {
  // Privacy invariant: query ONLY `public` study tables, NEVER `wellbeing` or `journal_notes`
  const [allCourses, allAssessments, allSessions, syncRuns] = await Promise.all([
    db.select().from(courses),
    db.select().from(courseAssessments),
    db.select().from(studySessions),
    db.select().from(externalSyncRuns).orderBy(desc(externalSyncRuns.startedAt)).limit(50),
  ]);

  const assessmentsByCourse = new Map<string, typeof allAssessments>();
  for (const a of allAssessments) {
    const list = assessmentsByCourse.get(a.courseId) ?? [];
    list.push(a);
    assessmentsByCourse.set(a.courseId, list);
  }

  const hoursByCourse = new Map<string, number>();
  for (const s of allSessions) {
    if (!s.countsAsStudy || !s.courseId) continue;
    hoursByCourse.set(
      s.courseId,
      (hoursByCourse.get(s.courseId) ?? 0) + s.durationMinutes / 60
    );
  }

  // Group courses by normalized key into RAW vs External
  const grouped = new Map<
    string,
    {
      courseCode: string | null;
      displayName: string;
      rawRows: typeof allCourses;
      extRows: typeof allCourses;
    }
  >();

  for (const c of allCourses) {
    const key = normalizeMatchKey(c.courseCode, c.name);
    const entry = grouped.get(key) ?? {
      courseCode: c.courseCode,
      displayName: c.name,
      rawRows: [],
      extRows: [],
    };
    if (isRawSource(c.externalSource)) {
      entry.rawRows.push(c);
    } else {
      entry.extRows.push(c);
    }
    if (!entry.courseCode && c.courseCode) {
      entry.courseCode = c.courseCode;
    }
    grouped.set(key, entry);
  }

  const rows: CourseComparisonRow[] = [];
  let consistentCount = 0;
  let conflictCount = 0;
  let creditsMismatchCount = 0;
  let gradeStatusMismatchCount = 0;
  let rawOnlyCount = 0;
  let externalOnlyCount = 0;
  let totalRawCredits = 0;
  let totalExternalCredits = 0;
  let historicalMoodleCount = 0;

  for (const [key, entry] of grouped.entries()) {
    const rawPrimary = entry.rawRows[0] ?? null;
    // Prefer PEPPI_TRANSCRIPT over open Moodle when both exist for the same course
    const peppiRow = entry.extRows.find(
      (r) => r.externalSource === "PEPPI_TRANSCRIPT"
    );
    const openMoodleRow = entry.extRows.find(
      (r) =>
        r.externalSource === "moodle" &&
        r.status !== "completed" &&
        r.status !== "awaiting_grade"
    );
    const hasHistoricalMoodle = Boolean(
      peppiRow && peppiRow.status === "completed" && openMoodleRow
    );
    if (hasHistoricalMoodle) {
      historicalMoodleCount++;
    }
    const extPrimary = peppiRow ?? entry.extRows[0] ?? null;

    const rawSnap: CourseSideSnapshot | null = rawPrimary
      ? {
          source: rawPrimary.externalSource ?? "excel_import",
          name: rawPrimary.name,
          courseCode: rawPrimary.courseCode,
          institution: rawPrimary.institution,
          credits: Number(rawPrimary.credits ?? 0),
          status: rawPrimary.status,
          gradeLabel: rawPrimary.gradeLabel,
          endDate: rawPrimary.endDate,
          gradedDate: rawPrimary.gradedDate,
          loggedHours: Number((hoursByCourse.get(rawPrimary.id) ?? 0).toFixed(1)),
          assessmentCount: (assessmentsByCourse.get(rawPrimary.id) ?? []).length,
        }
      : null;

    const extSnap: CourseSideSnapshot | null = extPrimary
      ? {
          source: extPrimary.externalSource ?? "manual",
          name: extPrimary.name,
          courseCode: extPrimary.courseCode,
          institution: extPrimary.institution,
          credits: Number(extPrimary.credits ?? 0),
          status: extPrimary.status,
          gradeLabel: extPrimary.gradeLabel,
          endDate: extPrimary.endDate,
          gradedDate: extPrimary.gradedDate,
          loggedHours: Number((hoursByCourse.get(extPrimary.id) ?? 0).toFixed(1)),
          assessmentCount: (assessmentsByCourse.get(extPrimary.id) ?? []).length,
        }
      : null;

    if (rawSnap) totalRawCredits += rawSnap.credits;
    if (extSnap) totalExternalCredits += extSnap.credits;

    const externalSources = Array.from(
      new Set(entry.extRows.map((r) => r.externalSource ?? "manual"))
    );

    const discrepancyReasons: string[] = [];
    const discrepancyTypes: DiscrepancyType[] = [];
    let comparisonStatus: ComparisonStatus;
    let creditsDelta: number | null = null;

    if (rawSnap && !extSnap) {
      comparisonStatus = "VAIN RAW";
      discrepancyTypes.push("only_in_raw");
      rawOnlyCount++;
      discrepancyReasons.push("Löytyy vain RAW Excel -aineistosta.");
    } else if (!rawSnap && extSnap) {
      comparisonStatus = "VAIN RAJAPINTA";
      discrepancyTypes.push("only_in_connectors");
      externalOnlyCount++;
      discrepancyReasons.push(
        `Löytyy vain rajapinnasta/lähteestä (${externalSources.join(", ")}).`
      );
    } else if (rawSnap && extSnap) {
      creditsDelta = Number((extSnap.credits - rawSnap.credits).toFixed(3));
      if (Math.abs(creditsDelta) > 0.001) {
        discrepancyTypes.push("credits_mismatch");
        creditsMismatchCount++;
        discrepancyReasons.push(
          `OP-ero: RAW ${rawSnap.credits} op vs. rajapinta ${extSnap.credits} op.`
        );
      }
      const statusDiff = rawSnap.status !== extSnap.status;
      const gradeDiff = (rawSnap.gradeLabel ?? "") !== (extSnap.gradeLabel ?? "");
      if (statusDiff || gradeDiff) {
        discrepancyTypes.push("grade_or_status_mismatch");
        gradeStatusMismatchCount++;
        if (statusDiff) {
          discrepancyReasons.push(
            `Tilaero: RAW "${rawSnap.status}" vs. rajapinta "${extSnap.status}".`
          );
        }
        if (gradeDiff) {
          discrepancyReasons.push(
            `Arvosanaero: RAW "${rawSnap.gradeLabel ?? "–"}" vs. rajapinta "${
              extSnap.gradeLabel ?? "–"
            }".`
          );
        }
      }
      if (
        rawSnap.endDate &&
        extSnap.endDate &&
        rawSnap.endDate !== extSnap.endDate
      ) {
        discrepancyReasons.push(
          `Päättymispäiväero: RAW ${rawSnap.endDate} vs. rajapinta ${extSnap.endDate}.`
        );
      }

      if (
        rawSnap.gradedDate &&
        extSnap.gradedDate &&
        rawSnap.gradedDate !== extSnap.gradedDate
      ) {
        discrepancyReasons.push(
          `Suorituspäiväero: RAW ${rawSnap.gradedDate} vs. rajapinta ${extSnap.gradedDate}.`
        );
      }

      if (discrepancyReasons.length > 0) {
        comparisonStatus = "EROAVUUS";
        conflictCount++;
      } else {
        comparisonStatus = "YHTENEVÄ";
        consistentCount++;
      }
    } else {
      comparisonStatus = "YHTENEVÄ";
    }

    rows.push({
      key,
      courseCode: entry.courseCode,
      displayName: entry.displayName,
      raw: rawSnap,
      external: extSnap,
      externalSources,
      comparisonStatus,
      discrepancyTypes,
      creditsDelta,
      discrepancyReasons,
      hasHistoricalMoodle,
      historicalMoodleNote: hasHistoricalMoodle
        ? `Avoin Moodle-toteutus (${openMoodleRow?.name ?? "Moodle"}) ohitettu, koska kurssi on suoritettu Pepissä.`
        : null,
    });
  }

  // Sort: conflicts first, then external-only, raw-only, consistent
  const statusOrder: Record<ComparisonStatus, number> = {
    EROAVUUS: 0,
    "VAIN RAJAPINTA": 1,
    "VAIN RAW": 2,
    YHTENEVÄ: 3,
  };
  rows.sort((a, b) => {
    const d = statusOrder[a.comparisonStatus] - statusOrder[b.comparisonStatus];
    return d !== 0 ? d : a.displayName.localeCompare(b.displayName, "fi");
  });

  // Schedule & time summary
  const validSessions = allSessions.filter((s) => s.countsAsStudy);
  const totalRawStudyHours = Number(
    (validSessions.reduce((sum, s) => sum + s.durationMinutes, 0) / 60).toFixed(1)
  );
  const activeStudyDays = new Set(validSessions.map((s) => s.studyDate)).size;

  const icalEvents = allAssessments.filter((a) => a.category === "ical_event");
  const moodleAssigns = allAssessments.filter(
    (a) => a.category === "moodle_assignment"
  );
  const now = new Date();
  const upcomingExternalDeadlines = [...icalEvents, ...moodleAssigns].filter(
    (a) => a.dueAt && a.dueAt > now
  ).length;

  // Source stats
  const sourceMap = new Map<string, SourceStat>();
  for (const c of allCourses) {
    const src = c.externalSource ?? "manual";
    const st = sourceMap.get(src) ?? {
      source: src,
      isRaw: isRawSource(src),
      courseCount: 0,
      totalCredits: 0,
      completedCredits: 0,
      eventCount: 0,
      lastSyncStatus: null,
      lastSyncAt: null,
    };
    st.courseCount++;
    const cr = Number(c.credits ?? 0);
    st.totalCredits = Number((st.totalCredits + cr).toFixed(1));
    if (c.status === "completed" || c.status === "awaiting_grade") {
      st.completedCredits = Number((st.completedCredits + cr).toFixed(1));
    }
    st.eventCount += (assessmentsByCourse.get(c.id) ?? []).length;
    sourceMap.set(src, st);
  }

  for (const st of sourceMap.values()) {
    const matchingRun = syncRuns.find(
      (r) =>
        (st.isRaw && r.sourceSystem === "excel_initial") ||
        (st.source === "moodle" && r.sourceSystem === "moodle_rest") ||
        (st.source === "ical" && r.sourceSystem === "ical_feed")
    );
    if (matchingRun) {
      st.lastSyncStatus = matchingRun.status;
      st.lastSyncAt = matchingRun.finishedAt
        ? matchingRun.finishedAt.toISOString()
        : matchingRun.startedAt.toISOString();
    }
  }

  const rawCheck = checkRawDirectory(syncRuns);
  if (externalOnlyCount === 0 && conflictCount === 0 && sourceMap.size <= 1) {
    rawCheck.warnings.push(
      "Tietokannassa on toistaiseksi vain RAW-lähteen kursseja. Synkronoi iCal tai Moodle /integraatiot-sivulta nähdäksesi rajapintavertailun."
    );
  }

  return {
    generatedAt: new Date().toISOString(),
    conflictSummary: {
      hasConflicts: conflictCount > 0,
      conflictCount,
      creditsMismatchCount,
      gradeStatusMismatchCount,
      onlyInRawCount: rawOnlyCount,
      onlyInConnectorsCount: externalOnlyCount,
    },
    summary: {
      totalRows: rows.length,
      consistentCount,
      conflictCount,
      rawOnlyCount,
      externalOnlyCount,
      totalRawCredits: Number(totalRawCredits.toFixed(1)),
      totalExternalCredits: Number(totalExternalCredits.toFixed(1)),
      totalCreditsDelta: Number((totalExternalCredits - totalRawCredits).toFixed(1)),
      historicalMoodleCount,
    },
    scheduleSummary: {
      totalRawStudyHours,
      activeStudyDays,
      rawSessionCount: validSessions.length,
      externalEventCount: icalEvents.length + moodleAssigns.length,
      icalEventCount: icalEvents.length,
      moodleAssignmentCount: moodleAssigns.length,
      upcomingExternalDeadlines,
    },
    sourceStats: Array.from(sourceMap.values()),
    rows,
    rawCheck,
  };
}

/**
 * Lightweight read-only conflict summary for `/integraatiot` warning banner.
 */
export async function getConflictSummary(): Promise<ConflictSummary> {
  const report = await getTruthComparisonReport();
  return report.conflictSummary;
}
