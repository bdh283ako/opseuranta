import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { eq, sql } from "drizzle-orm";
import {
  db,
  pool,
  degreeModules,
  academicPeriods,
  courses,
  coursePeriods,
  courseAssessments,
  courseGradeThresholds,
  studySessions,
  books,
  studyGoals,
  financialAidRecords,
  journalNotes,
  externalSyncRuns,
  dailyCheckins,
  moodEntries,
} from "@/db";

export interface RawImportResult {
  syncRunId: string;
  counts: {
    modules: number;
    periods: number;
    courses: number;
    coursePeriods: number;
    assessments: number;
    studySessions: number;
    books: number;
    journalNotes: number;
    financialAid: number;
    wellbeingDays: number;
    moodEntries: number;
  };
}

function unwrapCell(val: ExcelJS.CellValue): unknown {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val;
  if (typeof val === "object") {
    if ("result" in val) {
      return unwrapCell((val as ExcelJS.CellFormulaValue).result as ExcelJS.CellValue);
    }
    if ("richText" in val && Array.isArray((val as ExcelJS.CellRichTextValue).richText)) {
      return (val as ExcelJS.CellRichTextValue).richText.map((r) => r.text).join("");
    }
    if ("text" in val) {
      return String((val as ExcelJS.CellHyperlinkValue).text ?? "");
    }
    if ("error" in val) {
      return null;
    }
  }
  return val;
}

function asString(val: ExcelJS.CellValue): string | null {
  const u = unwrapCell(val);
  if (u === null || u === undefined) return null;
  const s = String(u).replace(/\u00a0/g, " ").trim();
  return s.length > 0 ? s : null;
}

function asNumber(val: ExcelJS.CellValue): number | null {
  const u = unwrapCell(val);
  if (u === null || u === undefined) return null;
  if (typeof u === "number" && Number.isFinite(u)) return u;
  const parsed = Number(String(u).replace(",", ".").trim());
  return Number.isFinite(parsed) ? parsed : null;
}

function excelSerialToDate(serial: number): Date {
  // Excel epoch 1899-12-30 UTC
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  return new Date(ms);
}

function formatDateISO(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function asDateISO(val: ExcelJS.CellValue): string | null {
  const u = unwrapCell(val);
  if (u === null || u === undefined) return null;
  if (u instanceof Date && !Number.isNaN(u.getTime())) {
    return formatDateISO(u);
  }
  if (typeof u === "number" && u > 35000 && u < 60000) {
    return formatDateISO(excelSerialToDate(u));
  }
  if (typeof u === "string") {
    const m = u.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (m) {
      return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    }
    const iso = u.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return u.trim();
  }
  return null;
}

function asTimeAndMinutes(val: ExcelJS.CellValue): { timeStr: string | null; minutes: number | null } {
  const u = unwrapCell(val);
  if (u === null || u === undefined) return { timeStr: null, minutes: null };
  if (u instanceof Date && !Number.isNaN(u.getTime())) {
    const h = u.getUTCHours();
    const m = u.getUTCMinutes();
    const totalMin = h * 60 + m;
    return {
      timeStr: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`,
      minutes: totalMin,
    };
  }
  if (typeof u === "number" && Number.isFinite(u) && u >= 0 && u <= 2) {
    const totalMin = Math.round(u * 24 * 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return {
      timeStr: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`,
      minutes: totalMin,
    };
  }
  return { timeStr: null, minutes: null };
}

function parseInstitutionAndName(rawCode: string | null, rawName: string): {
  institution: string;
  courseCode: string | null;
  cleanName: string;
} {
  const prefixes = [
    "Savonia:",
    "Metropolia:",
    "OAMK:",
    "KAMK:",
    "LAB-ammattikorkeakoulu:",
  ];
  for (const p of prefixes) {
    if (rawName.startsWith(p)) {
      const inst = p.replace(":", "").trim();
      return {
        institution: inst === "LAB-ammattikorkeakoulu" ? "LAB" : inst,
        courseCode: rawCode,
        cleanName: rawName.slice(p.length).trim(),
      };
    }
  }
  if (
    rawCode &&
    ["Turun yliopisto", "Aalto", "Kajaanin AMK"].includes(rawCode)
  ) {
    return {
      institution: rawCode,
      courseCode: null,
      cleanName: rawName,
    };
  }
  return {
    institution: "Haaga-Helia",
    courseCode: rawCode,
    cleanName: rawName,
  };
}

function resolveRawExcelPath(): string {
  if (process.env.RAW_EXCEL_PATH?.trim()) {
    return process.env.RAW_EXCEL_PATH.trim();
  }
  const rawDir = path.join(process.cwd(), "RAW");
  if (fs.existsSync(rawDir)) {
    const files = fs
      .readdirSync(rawDir)
      .filter((f) => !f.startsWith("~$") && f.toLowerCase().endsWith(".xlsx"));
    if (files.length > 0) {
      return path.join(rawDir, files[0]);
    }
  }
  throw new Error("RAW/-kansiosta ei löytynyt .xlsx-tiedostoa (aseta tarvittaessa RAW_EXCEL_PATH).");
}

export async function getRawImportOverwriteSummary(): Promise<{
  coursesCount: number;
  sessionsCount: number;
  assessmentsCount: number;
  hasExistingData: boolean;
}> {
  const [cRows, sRows, aRows] = await Promise.all([
    db.select({ id: courses.id }).from(courses),
    db.select({ id: studySessions.id }).from(studySessions),
    db.select({ id: courseAssessments.id }).from(courseAssessments),
  ]);
  const coursesCount = cRows.length;
  const sessionsCount = sRows.length;
  const assessmentsCount = aRows.length;
  return {
    coursesCount,
    sessionsCount,
    assessmentsCount,
    hasExistingData:
      coursesCount > 0 || sessionsCount > 0 || assessmentsCount > 0,
  };
}

export async function importRawExcelFromBuffer(
  data: Uint8Array | Buffer
): Promise<RawImportResult> {
  const workbook = new ExcelJS.Workbook();
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
  await workbook.xlsx.load(buf as unknown as ExcelJS.Buffer);
  return runWorkbookImport(workbook, "uploaded.xlsx");
}

export async function importRawExcel(
  filePath = resolveRawExcelPath()
): Promise<RawImportResult> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  return runWorkbookImport(workbook, path.basename(filePath));
}

async function runWorkbookImport(
  workbook: ExcelJS.Workbook,
  fileLabel: string
): Promise<RawImportResult> {
  // Ensure wellbeing schema exists
  await pool.query("CREATE SCHEMA IF NOT EXISTS wellbeing;");

  const [syncRun] = await db
    .insert(externalSyncRuns)
    .values({
      sourceSystem: "excel_initial",
      status: "running",
      recordsImported: 0,
      summary: { file: fileLabel },
    })
    .returning();

  try {

    // Clear existing imported data for clean idempotent re-import
    await db.delete(moodEntries);
    await db.delete(dailyCheckins);
    await db.delete(courseGradeThresholds);
    await db.delete(courseAssessments);
    await db.delete(coursePeriods);
    await db.delete(studySessions);
    await db.delete(books);
    await db.delete(financialAidRecords);
    await db.delete(journalNotes);
    await db.delete(courses);
    await db.delete(academicPeriods);
    await db.delete(degreeModules);

    // ------------------------------------------------------------------------
    // 1. Seed HOPS Degree Modules
    // ------------------------------------------------------------------------
    const [modAvain] = await db
      .insert(degreeModules)
      .values({
        code: "AVAIN",
        name: "Avainosaamiset",
        targetCredits: "75.0",
        includeInHops: true,
        includeInPace: true,
        sortOrder: 1,
      })
      .returning();

    const [modAsiantuntija] = await db
      .insert(degreeModules)
      .values({
        code: "ASIANTUNTIJA",
        name: "Asiantuntijaosaamiset",
        targetCredits: "90.0",
        includeInHops: true,
        includeInPace: true,
        sortOrder: 2,
      })
      .returning();

    const subModules = await db
      .insert(degreeModules)
      .values([
        {
          code: "VALMENTAVAT",
          name: "Valmentavat opinnot",
          parentId: modAvain.id,
          targetCredits: "3.0",
          includeInHops: true,
          includeInPace: true,
          sortOrder: 10,
        },
        {
          code: "YHTEISET_AVAIN",
          name: "Yhteiset avainosaamiset",
          parentId: modAvain.id,
          targetCredits: "50.0",
          includeInHops: true,
          includeInPace: true,
          sortOrder: 11,
        },
        {
          code: "AVAIMET_OPISKELUUN",
          name: "Avaimet opiskeluun ja työelämään",
          parentId: modAvain.id,
          targetCredits: "5.0",
          includeInHops: true,
          includeInPace: true,
          sortOrder: 12,
        },
        {
          code: "TUTKINNON_AVAIN",
          name: "Tutkinnon avainosaamiset",
          parentId: modAvain.id,
          targetCredits: "20.0",
          includeInHops: true,
          includeInPace: true,
          sortOrder: 13,
        },
        {
          code: "SUUNTAUTUMINEN",
          name: "Suuntautuminen: ICT ja liiketoiminta",
          parentId: modAsiantuntija.id,
          targetCredits: "62.0",
          minCredits: "30.0",
          maxCredits: "90.0",
          includeInHops: true,
          includeInPace: true,
          sortOrder: 20,
        },
        {
          code: "TAYDENTAVA_IT",
          name: "Täydentävä IT asiantuntijaosaaminen",
          parentId: modAsiantuntija.id,
          targetCredits: "28.0",
          minCredits: "0.0",
          maxCredits: "60.0",
          includeInHops: true,
          includeInPace: true,
          sortOrder: 21,
        },
        {
          code: "TYOHARJOITTELU",
          name: "Työharjoittelu",
          targetCredits: "30.0",
          includeInHops: true,
          includeInPace: false, // Excluded from h/op pace denominator
          sortOrder: 30,
        },
        {
          code: "OPINNAYTETYO",
          name: "Opinnäytetyö",
          targetCredits: "15.0",
          includeInHops: true,
          includeInPace: true,
          sortOrder: 40,
        },
        {
          code: "HOPS_ULKOPUOLISET",
          name: "HOPS:n ulkopuoliset opinnot",
          targetCredits: null,
          includeInHops: false,
          includeInPace: true,
          sortOrder: 50,
        },
      ])
      .returning();

    const moduleByCode = new Map<string, string>();
    moduleByCode.set("AVAIN", modAvain.id);
    moduleByCode.set("ASIANTUNTIJA", modAsiantuntija.id);
    for (const m of subModules) {
      if (m.code) moduleByCode.set(m.code, m.id);
    }

    function resolveModuleId(label: string | null): string | null {
      if (!label) return null;
      const l = label.toLowerCase();
      if (l.includes("valmentavat")) return moduleByCode.get("VALMENTAVAT") ?? null;
      if (l.includes("yhteiset avain")) return moduleByCode.get("YHTEISET_AVAIN") ?? null;
      if (l.includes("avaimet opiskeluun")) return moduleByCode.get("AVAIMET_OPISKELUUN") ?? null;
      if (l.includes("tutkinnon avain")) return moduleByCode.get("TUTKINNON_AVAIN") ?? null;
      if (l.includes("suuntautuminen")) return moduleByCode.get("SUUNTAUTUMINEN") ?? null;
      if (l.includes("täydentävä it")) return moduleByCode.get("TAYDENTAVA_IT") ?? null;
      if (l.includes("opinnäytetyö")) return moduleByCode.get("OPINNAYTETYO") ?? null;
      if (l.includes("ulkopuoliset")) return moduleByCode.get("HOPS_ULKOPUOLISET") ?? null;
      return null;
    }

    // ------------------------------------------------------------------------
    // 2. Seed Academic Periods (from OUTDATED Ajankäyttö graafit + Kurssien tilanne)
    // ------------------------------------------------------------------------
    const semesters = await db
      .insert(academicPeriods)
      .values([
        {
          code: "2025-S",
          name: "Syksy 2025",
          periodType: "semester",
          startDate: "2025-09-22",
          endDate: "2025-12-31",
          sortOrder: 1,
        },
        {
          code: "2026-K",
          name: "Kevät 2026",
          periodType: "semester",
          startDate: "2026-01-01",
          endDate: "2026-05-18",
          sortOrder: 2,
        },
        {
          code: "2026-KESA",
          name: "Kesä 2026",
          periodType: "summer",
          startDate: "2026-05-19",
          endDate: "2026-08-16",
          sortOrder: 3,
        },
        {
          code: "2026-S",
          name: "Syksy 2026",
          periodType: "semester",
          startDate: "2026-08-17",
          endDate: "2026-12-31",
          sortOrder: 4,
        },
        {
          code: "2027-K",
          name: "Kevät 2027",
          periodType: "semester",
          startDate: "2027-01-01",
          endDate: "2027-05-31",
          sortOrder: 5,
        },
        {
          code: "2027-KESA",
          name: "Kesä 2027",
          periodType: "summer",
          startDate: "2027-06-01",
          endDate: "2027-08-31",
          sortOrder: 6,
        },
      ])
      .returning();

    const semMap = new Map(semesters.map((s) => [s.code, s.id]));

    const periodsList = await db
      .insert(academicPeriods)
      .values([
        { code: "P1", name: "Periodi 1", periodType: "period", parentId: semMap.get("2025-S"), sortOrder: 11 },
        { code: "P2", name: "Periodi 2", periodType: "period", parentId: semMap.get("2025-S"), sortOrder: 12 },
        { code: "P3", name: "Periodi 3", periodType: "period", parentId: semMap.get("2026-K"), sortOrder: 21 },
        { code: "P4", name: "Periodi 4", periodType: "period", parentId: semMap.get("2026-K"), sortOrder: 22 },
        { code: "P5", name: "Periodi 5", periodType: "period", parentId: semMap.get("2026-S"), sortOrder: 41 },
        { code: "P6", name: "Periodi 6", periodType: "period", parentId: semMap.get("2026-S"), sortOrder: 42 },
        { code: "P7", name: "Periodi 7", periodType: "period", parentId: semMap.get("2027-K"), sortOrder: 51 },
        { code: "P8", name: "Periodi 8", periodType: "period", parentId: semMap.get("2027-K"), sortOrder: 52 },
        { code: "HL-2022", name: "Hyväksiluku 2022", periodType: "transfer_year", sortOrder: 100 },
        { code: "HL-2023", name: "Hyväksiluku 2023", periodType: "transfer_year", sortOrder: 101 },
        { code: "HL-2024", name: "Hyväksiluku 2024", periodType: "transfer_year", sortOrder: 102 },
      ])
      .returning();

    const periodByCode = new Map<string, string>();
    for (const s of semesters) periodByCode.set(s.code, s.id);
    for (const p of periodsList) periodByCode.set(p.code, p.id);

    // ------------------------------------------------------------------------
    // 3. Import Courses ('Kurssien tilanne')
    // ------------------------------------------------------------------------
    const wsCourses = workbook.getWorksheet("Kurssien tilanne");
    const subtotalMarkers = new Set([
      "Syksy 2025",
      "2026->",
      "Kevät 2026",
      "Kesä 2026",
      "Syksy 2026",
      "Kevät 2027",
      "Kesä 2027->",
    ]);

    const importedCoursesByName = new Map<string, string>();
    let coursePeriodCount = 0;

    if (wsCourses) {
      for (let r = 27; r <= 96; r++) {
        const row = wsCourses.getRow(r);
        const colA = asString(row.getCell(1).value);
        const colB = asString(row.getCell(2).value);
        if (colA && subtotalMarkers.has(colA)) continue;
        if (!colB) continue;

        const colC = row.getCell(3).value; // Ilmo (status or date)
        const colD = asString(row.getCell(4).value); // Tila
        const colE = asString(row.getCell(5).value); // Periodi
        const colF = asDateISO(row.getCell(6).value); // Loppuu
        const colG = asDateISO(row.getCell(7).value); // Arv.pvm
        const colH = asString(row.getCell(8).value); // Kurssimuoto
        const colI = asNumber(row.getCell(9).value) ?? 0; // Laajuus op
        const colJ = asString(row.getCell(10).value); // Arvostelu
        const colK = asString(row.getCell(11).value); // Opintokokonaisuus
        const colL = asString(row.getCell(12).value); // Muistiinpanot

        const { institution, courseCode, cleanName } = parseInstitutionAndName(colA, colB);
        const isCreditTransfer =
          colH === "Hyväksiluettu" || asString(colC) === "Hyväksiluku";
        const isOutsideHops = colK?.toLowerCase().includes("ulkopuoliset") ?? false;

        let status: string = "backlog";
        let plannedYear: number | null = null;
        if (colD === "Suoritettu") {
          status = colL?.toLowerCase().includes("odottaa arviointia")
            ? "awaiting_grade"
            : "completed";
        } else if (colD === "2026" || colD === "2027") {
          plannedYear = Number(colD);
          status = colC ? "enrolled" : "planned";
        }

        const ilmoDate = asDateISO(colC);
        const ilmoStr = ilmoDate ? "Ilmoitettu" : asString(colC);
        const gradeNum = colJ && /^[1-5]$/.test(colJ) ? Number(colJ) : null;

        const [insertedCourse] = await db
          .insert(courses)
          .values({
            courseCode,
            name: cleanName,
            institution,
            moduleId: resolveModuleId(colK),
            status,
            plannedYear,
            deliveryMode: colH,
            isCreditTransfer,
            isOutsideHops,
            enrollmentStatus: ilmoStr,
            enrollmentDate: ilmoDate,
            credits: colI.toFixed(1),
            gradeNumeric: gradeNum,
            gradeLabel: colJ,
            endDate: colF,
            gradedDate: colG,
            notes: colL,
            externalSource: "excel_import",
            externalId: `row-${r}`,
          })
          .returning();

        importedCoursesByName.set(cleanName.toLowerCase(), insertedCourse.id);
        if (colB.toLowerCase() !== cleanName.toLowerCase()) {
          importedCoursesByName.set(colB.toLowerCase(), insertedCourse.id);
        }

        // Link periods (with 0.5 + 0.5 split for Periodit 5-6 and Periodit 7-8)
        if (colE) {
          const pLinks: { periodId: string; share: string }[] = [];
          const pMatch = colE.match(/^Periodi\s+(\d)$/);
          if (pMatch) {
            const pid = periodByCode.get(`P${pMatch[1]}`);
            if (pid) pLinks.push({ periodId: pid, share: "1.000" });
          } else if (colE === "Periodit 5-6") {
            const p5 = periodByCode.get("P5");
            const p6 = periodByCode.get("P6");
            if (p5) pLinks.push({ periodId: p5, share: "0.500" });
            if (p6) pLinks.push({ periodId: p6, share: "0.500" });
          } else if (colE === "Periodit 7-8") {
            const p7 = periodByCode.get("P7");
            const p8 = periodByCode.get("P8");
            if (p7) pLinks.push({ periodId: p7, share: "0.500" });
            if (p8) pLinks.push({ periodId: p8, share: "0.500" });
          } else if (colE === "2026 Kesä") {
            const k26 = periodByCode.get("2026-KESA");
            if (k26) pLinks.push({ periodId: k26, share: "1.000" });
          } else if (colE.startsWith("Hyväksiluku ")) {
            const yr = colE.replace("Hyväksiluku ", "").trim();
            const hl = periodByCode.get(`HL-${yr}`);
            if (hl) pLinks.push({ periodId: hl, share: "1.000" });
          }

          for (const pl of pLinks) {
            await db.insert(coursePeriods).values({
              courseId: insertedCourse.id,
              periodId: pl.periodId,
              creditShare: pl.share,
            });
            coursePeriodCount++;
          }
        }
      }

      // Also insert completed Työharjoittelu (30 op) from the HOPS summary block (Slide 7/17: 30/30 op valmis)
      await db.insert(courses).values({
        courseCode: "HARJOITTELU",
        name: "Työharjoittelu",
        institution: "Haaga-Helia",
        moduleId: moduleByCode.get("TYOHARJOITTELU") ?? null,
        status: "completed",
        deliveryMode: "Työharjoittelu",
        isCreditTransfer: false,
        isOutsideHops: false,
        credits: "30.0",
        gradeLabel: "H",
        externalSource: "excel_import",
        externalId: "hops-internship-30",
        notes: "Tuotu HOPS-yhteenvetoalueelta (30/30 op valmis).",
      });
    }

    // ------------------------------------------------------------------------
    // 4. Enrich with 'Catch up prio' & 'Arvosanoi'
    // ------------------------------------------------------------------------
    let assessmentCount = 0;
    const wsCatchup = workbook.getWorksheet("Catch up prio");
    if (wsCatchup) {
      for (let r = 2; r <= 10; r++) {
        const row = wsCatchup.getRow(r);
        const cName = asString(row.getCell(1).value);
        if (!cName) continue;
        const diff = asString(row.getCell(2).value);
        const moti = asString(row.getCell(3).value);
        const prio = asString(row.getCell(4).value);
        const note = asString(row.getCell(5).value);

        const match = Array.from(importedCoursesByName.entries()).find(([k]) =>
          k.includes(cName.toLowerCase().slice(0, 12))
        );
        if (match) {
          await db
            .update(courses)
            .set({
              difficultyNote: diff,
              motivationNote: moti,
              priorityClass: prio,
              notes: note ? sql`COALESCE(${courses.notes} || E'\n', '') || ${note}` : undefined,
            })
            .where(eq(courses.id, match[1]));
        }
      }

      // Arvosanarajat (ICT-arkkitehtuurit)
      const ictArchId = importedCoursesByName.get("ict-arkkitehtuurit");
      if (ictArchId) {
        const thresholds = [
          { gradeNumeric: 1, minPoints: "40" },
          { gradeNumeric: 2, minPoints: "60" },
          { gradeNumeric: 3, minPoints: "70" },
          { gradeNumeric: 4, minPoints: "80" },
          { gradeNumeric: 5, minPoints: "90" },
        ];
        for (const t of thresholds) {
          await db.insert(courseGradeThresholds).values({
            courseId: ictArchId,
            gradeNumeric: t.gradeNumeric,
            minPoints: t.minPoints,
          });
        }
      }
    }

    // ------------------------------------------------------------------------
    // 5. Import 'opiskelun ajankäyttö'
    // ------------------------------------------------------------------------
    const wsTime = workbook.getWorksheet("opiskelun ajankäyttö");
    let sessionCount = 0;
    if (wsTime) {
      let currentDate: string | null = null;
      const maxRow = wsTime.rowCount;
      const batch: (typeof studySessions.$inferInsert)[] = [];

      for (let r = 2; r <= maxRow; r++) {
        const row = wsTime.getRow(r);
        const dateVal = asDateISO(row.getCell(1).value);
        if (dateVal) currentDate = dateVal;

        const dur = asTimeAndMinutes(row.getCell(2).value);
        const start = asTimeAndMinutes(row.getCell(3).value);
        const end = asTimeAndMinutes(row.getCell(4).value);
        const topic = asString(row.getCell(5).value);
        const colG = asString(row.getCell(7).value);

        // Skip summary rows or empty rows without duration
        if (!currentDate || dur.minutes === null || dur.minutes === 0) continue;
        // Sanity check: single session shouldn't exceed 24h (1440 min)
        if (dur.minutes > 1440) continue;

        const excluded = colG?.toLowerCase().includes("ei lasketa opiskeluksi") ?? false;

        batch.push({
          studyDate: currentDate,
          startedAt: start.timeStr,
          endedAt: end.timeStr,
          durationMinutes: dur.minutes,
          topic,
          countsAsStudy: !excluded,
          exclusionReason: excluded ? colG : null,
        });
      }

      if (batch.length > 0) {
        await db.insert(studySessions).values(batch);
        sessionCount = batch.length;
      }
    }

    // ------------------------------------------------------------------------
    // 6. Import Wellbeing Sheets into isolated `wellbeing` schema
    // ------------------------------------------------------------------------
    const moodSheets = ["Sheet1 (2)", "mpk", "mpk 526", "Sheet1 (3)"];
    let wellbeingDaysCount = 0;
    let moodEntriesCount = 0;

    for (const sheetName of moodSheets) {
      const ws = workbook.getWorksheet(sheetName);
      if (!ws) continue;

      // Row 3 contains dates across columns B..maxCol
      const dateRow = ws.getRow(3);
      const colDateMap = new Map<number, string>();
      dateRow.eachCell((cell, colNumber) => {
        if (colNumber <= 1) return;
        const d = asDateISO(cell.value);
        if (d) {
          colDateMap.set(colNumber, d);
        }
      });

      // Map row labels from column A
      const rowLabels = new Map<number, string>();
      ws.eachRow((row, rowNumber) => {
        if (rowNumber <= 3) return;
        const lbl = asString(row.getCell(1).value);
        if (lbl) rowLabels.set(rowNumber, lbl.toLowerCase());
      });

      for (const [colIdx, dateISO] of colDateMap.entries()) {
        const checkinData: Partial<typeof dailyCheckins.$inferInsert> = {
          checkinDate: dateISO,
          sourceSheet: sheetName,
        };
        const dayMoods: { score: number; note: string | null }[] = [];
        const extra: Record<string, string> = {};
        let hasAnyData = false;

        for (const [rowIdx, label] of rowLabels.entries()) {
          const rawVal = ws.getRow(rowIdx).getCell(colIdx).value;
          const strVal = asString(rawVal);
          if (!strVal) continue;
          hasAnyData = true;

          // Mood score rows: +5 .. -5
          if (/^[+-]?[0-5]$/.test(label)) {
            const score = Number(label);
            dayMoods.push({ score, note: strVal });
            continue;
          }

          if (label.startsWith("uni")) {
            const num = asNumber(rawVal);
            if (num !== null && num > 0 && num < 1) {
              checkinData.sleepHours = (num * 24).toFixed(2);
            } else if (num !== null && num >= 1 && num <= 24) {
              checkinData.sleepHours = num.toFixed(2);
            } else {
              checkinData.sleepNote = strVal;
            }
          } else if (label === "opiskelu") {
            checkinData.studyNote = strVal;
          } else if (label.includes("lääkitys")) {
            checkinData.medication = strVal;
          } else if (label.includes("alkoholi")) {
            checkinData.alcohol = strVal;
          } else if (label.includes("ruoka") || label.includes("pätkäpaasto")) {
            checkinData.dietFasting = strVal;
          } else if (label.includes("paino") || label.includes("paiinon")) {
            checkinData.weightTrend = strVal;
          } else if (label.includes("juoksu") || label.includes("ulkoilutreeni")) {
            checkinData.exerciseOutdoor = strVal;
          } else if (label.includes("sali")) {
            checkinData.exerciseGym = strVal;
          } else if (label.includes("kotiaskareet")) {
            checkinData.choresNote = strVal;
          } else if (label.includes("tinder")) {
            checkinData.tinderNote = strVal;
          } else if (label === "aa") {
            checkinData.aaNote = strVal;
          } else if (label.includes("tapahtumat")) {
            checkinData.eventsNote = strVal;
          } else {
            extra[label] = strVal;
          }
        }

        if (hasAnyData) {
          await db
            .insert(dailyCheckins)
            .values({
              ...checkinData,
              checkinDate: dateISO,
              extraMetrics: extra,
            })
            .onConflictDoUpdate({
              target: dailyCheckins.checkinDate,
              set: {
                sleepHours: checkinData.sleepHours ?? undefined,
                sleepNote: checkinData.sleepNote ?? undefined,
                studyNote: checkinData.studyNote ?? undefined,
                medication: checkinData.medication ?? undefined,
                alcohol: checkinData.alcohol ?? undefined,
                dietFasting: checkinData.dietFasting ?? undefined,
                weightTrend: checkinData.weightTrend ?? undefined,
                exerciseOutdoor: checkinData.exerciseOutdoor ?? undefined,
                exerciseGym: checkinData.exerciseGym ?? undefined,
                choresNote: checkinData.choresNote ?? undefined,
                tinderNote: checkinData.tinderNote ?? undefined,
                aaNote: checkinData.aaNote ?? undefined,
                eventsNote: checkinData.eventsNote ?? undefined,
                sourceSheet: sheetName,
              },
            });
          wellbeingDaysCount++;

          for (const m of dayMoods) {
            await db.insert(moodEntries).values({
              checkinDate: dateISO,
              moodScore: m.score,
              note: m.note,
            });
            moodEntriesCount++;
          }
        }
      }
    }

    // ------------------------------------------------------------------------
    // 7. Import 'Luetut kirjat', 'Ajankäytön pläni', 'Sheet1' & Goals
    // ------------------------------------------------------------------------
    let bookCount = 0;
    const wsBooks = workbook.getWorksheet("Luetut kirjat");
    if (wsBooks) {
      for (let r = 3; r <= wsBooks.rowCount; r++) {
        const row = wsBooks.getRow(r);
        const title = asString(row.getCell(3).value);
        if (!title) continue;
        const colA = row.getCell(1).value;
        const readDate = asDateISO(colA);
        const periodLabel = readDate ? null : asString(colA);
        const source = asString(row.getCell(2).value);
        const author = asString(row.getCell(5).value);
        const progressNote = asString(row.getCell(7).value);
        const readability = asNumber(row.getCell(8).value);
        const content = asNumber(row.getCell(9).value);

        await db.insert(books).values({
          title,
          author,
          source,
          periodLabel,
          readDate,
          progressNote,
          readabilityRating: readability !== null ? readability.toFixed(2) : null,
          contentRating: content !== null ? content.toFixed(2) : null,
        });
        bookCount++;
      }
    }

    let noteCount = 0;
    const wsPlan = workbook.getWorksheet("Ajankäytön pläni");
    if (wsPlan) {
      const notesToInsert: (typeof journalNotes.$inferInsert)[] = [];
      wsPlan.eachRow((row, r) => {
        if (r === 1) return;
        const text = asString(row.getCell(1).value);
        if (!text) return;
        const cat = r >= 19 ? "search_keyword" : "plan";
        notesToInsert.push({
          category: cat,
          content: text,
          sourceSheet: "Ajankäytön pläni",
        });
      });
      if (notesToInsert.length > 0) {
        await db.insert(journalNotes).values(notesToInsert);
        noteCount = notesToInsert.length;
      }
    }

    let aidCount = 0;
    const wsSheet1 = workbook.getWorksheet("Sheet1");
    if (wsSheet1) {
      const aidDate = asDateISO(wsSheet1.getRow(6).getCell(7).value);
      const aidCompleted = asNumber(wsSheet1.getRow(6).getCell(8).value);
      const aidRequired = asNumber(wsSheet1.getRow(6).getCell(9).value);
      if (aidCompleted !== null && aidRequired !== null) {
        await db.insert(financialAidRecords).values({
          periodLabel: "Kesä-elokuu 2026",
          appliedDate: aidDate,
          creditsCompleted: aidCompleted.toFixed(1),
          creditsRequired: aidRequired.toFixed(1),
          notes: asString(wsSheet1.getRow(6).getCell(6).value),
        });
        aidCount++;
      }
    }

    // Seed default study goal if none exists
    const existingGoals = await db.select().from(studyGoals);
    if (existingGoals.length === 0) {
      await db.insert(studyGoals).values({
        degreeName: "Tradenomi (AMK), Tietojenkäsittely",
        degreeTargetCredits: "210.0",
        startDate: "2025-09-22",
        targetGraduationDate: "2027-09-30",
        officialHoursPerCredit: "27.00",
        personalBufferPct: "15.00",
        weeklyTargetHours: "36.00",
        monthlyBookTarget: 2,
        thesisModel: "new_10_plus_5op",
      });
    }

    const counts = {
      modules: subModules.length + 2,
      periods: semesters.length + periodsList.length,
      courses: importedCoursesByName.size,
      coursePeriods: coursePeriodCount,
      assessments: assessmentCount,
      studySessions: sessionCount,
      books: bookCount,
      journalNotes: noteCount,
      financialAid: aidCount,
      wellbeingDays: wellbeingDaysCount,
      moodEntries: moodEntriesCount,
    };

    await db
      .update(externalSyncRuns)
      .set({
        status: "success",
        finishedAt: new Date(),
        recordsImported: sessionCount + importedCoursesByName.size + bookCount,
        // Privacy invariant: only aggregate counts logged, never personal text
        summary: { counts },
      })
      .where(eq(externalSyncRuns.id, syncRun.id));

    return { syncRunId: syncRun.id, counts };
  } catch (err) {
    await db
      .update(externalSyncRuns)
      .set({
        status: "failed",
        finishedAt: new Date(),
        summary: { error: err instanceof Error ? err.message : "Unknown error" },
      })
      .where(eq(externalSyncRuns.id, syncRun.id));
    throw err;
  }
}
