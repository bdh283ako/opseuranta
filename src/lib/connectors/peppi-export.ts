import { and, eq, inArray } from "drizzle-orm";
import { extractText } from "unpdf";
import { db, courses, externalSyncRuns } from "@/db";
import { normalizeCourseCode } from "@/lib/connectors/event-canonicalizer";
import { upsertExternalCourse } from "@/lib/connectors/course-upsert";
import {
  redactSecrets,
  sanitizeExternalText,
  sanitizeLogSummary,
  stripFinnishPii,
} from "@/lib/privacy-guard";

export interface PeppiTranscriptCourse {
  code: string | null;
  name: string;
  credits: number;
  gradeNumeric: number | null;
  gradeLabel: string | null;
  passedWithoutGrade: boolean;
  status: "COMPLETED" | "RECOGNIZED" | "ENROLLED" | "PENDING" | "REJECTED";
  enrollmentStatus?: string | null;
  completedAt: string | null; // YYYY-MM-DD
}

export interface PeppiImportResult {
  syncRunId: string;
  coursesParsed: number;
  coursesInserted: number;
  coursesUpdated: number;
  coursesRemoved: number;
}

export interface SourceImportPreview {
  sourceLabel: string;
  hasExistingData: boolean;
  existingCount: number;
  incomingCount: number;
  unchangedCount: number;
  added: Array<{ code: string | null; name: string; detail: string }>;
  changed: Array<{ code: string | null; name: string; changes: string[] }>;
  removed: Array<{ code: string | null; name: string; detail: string }>;
}

function parseDateISO(text: string): string | null {
  const fiMatch = text.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/);
  if (fiMatch) {
    return `${fiMatch[3]}-${fiMatch[2].padStart(2, "0")}-${fiMatch[1].padStart(2, "0")}`;
  }
  const isoMatch = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  return isoMatch ? isoMatch[0] : null;
}

function parseCredits(text: string): number | null {
  const opMatch = text.match(/(\d+(?:[.,]\d+)?)\s*op\b/i);
  if (opMatch) {
    const n = Number(opMatch[1].replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  const numMatch = text.match(/^(\d+(?:[.,]\d+)?)$/);
  if (numMatch) {
    const n = Number(numMatch[1].replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseGrade(text: string): {
  gradeNumeric: number | null;
  gradeLabel: string | null;
  passedWithoutGrade: boolean;
} {
  const trimmed = text.trim();
  if (/^[1-5]$/.test(trimmed)) {
    return {
      gradeNumeric: Number(trimmed),
      gradeLabel: trimmed,
      passedWithoutGrade: false,
    };
  }
  if (/^(H|HYV|HYVÄKSYTTY|PASS|S)$/i.test(trimmed)) {
    return {
      gradeNumeric: null,
      gradeLabel: "H",
      passedWithoutGrade: true,
    };
  }
  return {
    gradeNumeric: null,
    gradeLabel: null,
    passedWithoutGrade: false,
  };
}

export async function extractTextFromPdfBuffer(
  data: Uint8Array
): Promise<string> {
  const { text } = await extractText(data, { mergePages: false });
  return Array.isArray(text) ? text.join("\n") : String(text ?? "");
}

function isHeaderLine(line: string): boolean {
  const lower = line.toLowerCase();
  return (
    (lower.includes("koodi") || lower.includes("code")) &&
    (lower.includes("nimi") || lower.includes("name") || lower.includes("opintojakso"))
  );
}

function parseDelimitedLine(line: string, delimiter: string): PeppiTranscriptCourse | null {
  const parts = line.split(delimiter).map((p) => p.replace(/^"|"$/g, "").trim());
  if (parts.length < 3) return null;

  const fullJoined = parts.join(" ");
  const isRecognized = /hyväksiluku|hyväksiluettu|recognized|ahot/i.test(fullJoined);

  let code: string | null = null;
  let name: string | null = null;
  let credits: number | null = null;
  let completedAt: string | null = null;
  let gradeInfo = {
    gradeNumeric: null as number | null,
    gradeLabel: null as string | null,
    passedWithoutGrade: false,
  };

  for (const cell of parts) {
    if (!code) {
      const c = normalizeCourseCode(cell);
      if (c) {
        code = c;
        continue;
      }
    }
    if (!completedAt) {
      const d = parseDateISO(cell);
      if (d) {
        completedAt = d;
        continue;
      }
    }
    if (!gradeInfo.gradeLabel) {
      const g = parseGrade(cell);
      if (g.gradeLabel) {
        gradeInfo = g;
        continue;
      }
    }
    if (credits === null) {
      const cr = parseCredits(cell);
      if (cr !== null && cr >= 0 && cr <= 60) {
        credits = cr;
        continue;
      }
    }
    if (!name && cell.length >= 3 && !/^\d+$/.test(cell)) {
      name = sanitizeExternalText(cell, 200);
    }
  }

  if (!name || credits === null) return null;

  return {
    code,
    name,
    credits,
    gradeNumeric: gradeInfo.gradeNumeric,
    gradeLabel: gradeInfo.gradeLabel,
    passedWithoutGrade: gradeInfo.passedWithoutGrade,
    status: isRecognized ? "RECOGNIZED" : "COMPLETED",
    completedAt,
  };
}

function parsePlainTextLine(line: string): PeppiTranscriptCourse | null {
  const isRecognized = /hyväksiluku|hyväksiluettu|recognized|ahot/i.test(line);
  const code = normalizeCourseCode(line);
  const completedAt = parseDateISO(line);
  const opMatch = line.match(/(\d+(?:[.,]\d+)?)\s*op\b/i);
  if (!opMatch) return null;

  const credits = Number(opMatch[1].replace(",", "."));
  if (!Number.isFinite(credits) || credits < 0 || credits > 60) return null;

  let gradeInfo = {
    gradeNumeric: null as number | null,
    gradeLabel: null as string | null,
    passedWithoutGrade: false,
  };

  const gradeTokenMatch = line.match(/\b([1-5]|H|Hyv|Hyväksytty)\b/i);
  if (gradeTokenMatch) {
    gradeInfo = parseGrade(gradeTokenMatch[1]);
  }

  // Strip code, credits, date, grade, and recognition keywords to isolate course name
  let rawName = line;
  if (code) {
    rawName = rawName.replace(new RegExp(`\\b${code}(?:-\\d{4})?\\b`, "gi"), " ");
  }
  rawName = rawName
    .replace(/\b\d{1,2}\.\d{1,2}\.\d{4}\b/g, " ")
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
    .replace(/\b\d+(?:[.,]\d+)?\s*op\b/gi, " ")
    .replace(/\b(Hyväksiluku|Hyväksiluettu|Hyväksytty|Hyv|AHOT)\b/gi, " ");

  if (gradeInfo.gradeLabel && /^[1-5H]$/.test(gradeInfo.gradeLabel)) {
    rawName = rawName.replace(new RegExp(`\\b${gradeInfo.gradeLabel}\\b`, "i"), " ");
  }

  const name = sanitizeExternalText(rawName, 200);
  if (!name || name.length < 3) return null;

  return {
    code,
    name,
    credits,
    gradeNumeric: gradeInfo.gradeNumeric,
    gradeLabel: gradeInfo.gradeLabel,
    passedWithoutGrade: gradeInfo.passedWithoutGrade,
    status: isRecognized ? "RECOGNIZED" : "COMPLETED",
    completedAt,
  };
}

function isPdfStopLine(line: string): boolean {
  const lower = line.toLowerCase();
  return (
    lower.includes("transcript of records (translation)") ||
    lower.includes("studies credits grade date") ||
    lower === "sisältyvyydet" ||
    lower === "inclusions" ||
    /^s\d+\s*=/.test(lower)
  );
}

function isPdfMetadataOrHeaderLine(line: string): boolean {
  const lower = line.toLowerCase();
  if (
    /^(opiskelija|henkilötunnus|opiskelijanumero|koulutus|koulutusluokitus|koulutusmuoto|suuntautuminen|laajuus|suoritettu|opinnot\s+laajuus|haaga-helia|ammattikorkeakoulu|opintosuoritusote|sivu\s+\d+\/\d+|opinnot jatkuvat)\b/i.test(
      line
    )
  ) {
    return true;
  }
  if (/^\d{1,2}\.\d{1,2}\.\d{4}\s*[—-]\s*\d{1,2}\.\d{1,2}\.\d{4}$/.test(line)) {
    return true;
  }
  if (/^5\s*=\s*kiitettävä/i.test(lower)) {
    return true;
  }
  if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(line)) {
    return true;
  }
  const sectionTitles = [
    "avainosaamiset",
    "valmentavat opinnot",
    "yhteiset avainosaamiset",
    "avaimet opiskeluun ja työelämään",
    "yhteinen osuus",
    "valinnainen osuus",
    "tutkinnon avainosaamiset",
    "asiantuntijaosaamiset",
    "it asiantuntijaosaamiset",
    "suuntautuminen",
    "ict ja liiketoiminta",
    "täydentävä it asiantuntijaosaaminen",
  ];
  if (sectionTitles.some((t) => lower === t || lower.startsWith(`${t} `))) {
    // Jos rivillä ei ole päivämäärää, se on osio-otsikko tai moduulisumma
    if (!/\b\d{1,2}\.\d{1,2}\.\d{4}\b/.test(line)) return true;
  }
  // Pelkkä "N op" ilman arvosanaa ja päivämäärää on moduulin summarivi
  if (
    /^\d+(?:[.,]\d+)?\s*op$/i.test(line) ||
    (/\b\d+(?:[.,]\d+)?\s*op\b/i.test(line) &&
      !/\b\d{1,2}\.\d{1,2}\.\d{4}\b/.test(line) &&
      !/\b([1-5]|H|M|Hyv|Hyväksytty)\b/i.test(line))
  ) {
    return true;
  }
  return false;
}

function parseEnrollmentLine(line: string): PeppiTranscriptCourse | null {
  if (/\b\d{1,2}\.\d{1,2}\.\d{4}\b/.test(line) && /\b([1-5]|H|Hyv)\b/i.test(line)) {
    return null;
  }

  let status: "ENROLLED" | "PENDING" | "REJECTED" | null = null;
  let enrollmentStatus: string | null = null;

  if (/\b(hyväksytty|accepted|confirmed)\b/i.test(line)) {
    status = "ENROLLED";
    enrollmentStatus = "Hyväksytty";
  } else if (/\b(odottaa|käsittelyssä|pending|ilmoittautunut)\b/i.test(line)) {
    status = "PENDING";
    enrollmentStatus = "Odottaa";
  } else if (/\b(hylätty|rejected|peruttu|cancelled)\b/i.test(line)) {
    status = "REJECTED";
    enrollmentStatus = "Hylätty";
  }

  if (!status) return null;

  const code = normalizeCourseCode(line);
  const credits = parseCredits(line) ?? 0;
  const cleaned = sanitizeExternalText(
    line
      .replace(code ? new RegExp(`\\b${code}(?:-\\d{4})?\\b`, "gi") : /$^/, " ")
      .replace(/\b(\d+(?:[.,]\d+)?)\s*op\b/gi, " ")
      .replace(
        /\b(hyväksytty|accepted|confirmed|odottaa|käsittelyssä|pending|ilmoittautunut|hylätty|rejected|peruttu|cancelled)\b/gi,
        " "
      ),
    200
  );

  if (!cleaned || cleaned.length < 3) return null;

  return {
    code,
    name: cleaned,
    credits,
    gradeNumeric: null,
    gradeLabel: null,
    passedWithoutGrade: false,
    status,
    enrollmentStatus,
    completedAt: null,
  };
}

function parseHaagaHeliaPdfLine(
  line: string
): PeppiTranscriptCourse | null {
  const m = line.match(
    /^(.*?)(?:\s+(\d+(?:[.,]\d+)?)\s*op)?(?:\s+(s\d+))?\s+([1-5]|H|M|Hyv|Hyväksytty)\s+(\d{1,2}\.\d{1,2}\.\d{4})\s*$/i
  );
  if (!m) return null;

  const rawName = (m[1] ?? "").trim();
  const credits = m[2] ? Number(m[2].replace(",", ".")) : 0;
  const inclusionRef = m[3];
  const gradeToken = m[4];
  const dateStr = m[5];

  if (!Number.isFinite(credits) || credits < 0 || credits > 60) return null;

  const code = normalizeCourseCode(rawName);
  const cleanedName = sanitizeExternalText(
    code
      ? rawName.replace(new RegExp(`\\b${code}(?:-\\d{4})?\\b`, "gi"), " ")
      : rawName,
    200
  );
  if (!cleanedName || cleanedName.length < 3) return null;

  const gradeInfo = parseGrade(gradeToken);
  const completedAt = parseDateISO(dateStr);
  const isRecognized =
    Boolean(inclusionRef) ||
    /hyväksiluku|hyväksiluettu|recognized|ahot/i.test(line);

  return {
    code,
    name: cleanedName,
    credits,
    gradeNumeric: gradeInfo.gradeNumeric,
    gradeLabel: gradeInfo.gradeLabel,
    passedWithoutGrade: gradeInfo.passedWithoutGrade,
    status: isRecognized ? "RECOGNIZED" : "COMPLETED",
    completedAt,
  };
}

export function parsePeppiTranscript(rawInput: string): PeppiTranscriptCourse[] {
  const piiFree = stripFinnishPii(rawInput);
  const lines = piiFree
    .split(/\r?\n/)
    .map((l) => l.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim())
    .filter((l) => l.length > 0 && !isHeaderLine(l));

  const parsed: PeppiTranscriptCourse[] = [];
  const seenKeys = new Set<string>();
  let pendingNameParts: string[] = [];

  for (const line of lines) {
    if (isPdfStopLine(line)) {
      break;
    }

    let item: PeppiTranscriptCourse | null = null;
    if (line.includes("\t")) {
      pendingNameParts = [];
      item = parseDelimitedLine(line, "\t");
    } else if (line.includes(";")) {
      pendingNameParts = [];
      item = parseDelimitedLine(line, ";");
    } else if (line.includes(",")) {
      pendingNameParts = [];
      item = parseDelimitedLine(line, ",");
    } else {
      if (isPdfMetadataOrHeaderLine(line)) {
        pendingNameParts = [];
        continue;
      }

      const candidate =
        pendingNameParts.length > 0
          ? `${pendingNameParts.join(" ")} ${line}`
          : line;

      item = parseHaagaHeliaPdfLine(candidate) ?? parseEnrollmentLine(candidate);
      if (item) {
        pendingNameParts = [];
      } else if (!/\b\d{1,2}\.\d{1,2}\.\d{4}\b/.test(line)) {
        // Todennäköisesti monirivisen kurssinimen alkuosa
        pendingNameParts.push(line);
        if (pendingNameParts.length > 3) pendingNameParts.shift();
        continue;
      } else {
        pendingNameParts = [];
        item = parsePlainTextLine(candidate);
      }
    }

    if (!item) continue;
    const dedupKey = item.code
      ? `code:${item.code}`
      : `name:${item.name.toLowerCase()}`;
    if (seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);
    parsed.push(item);
  }

  return parsed;
}

function buildPeppiExternalId(item: PeppiTranscriptCourse): string {
  return item.code
    ? `peppi:${item.code}`
    : `peppi:${item.name.toLowerCase().replace(/[^a-z0-9äöå]+/gi, "-")}`;
}

export async function previewPeppiTranscriptDiff(
  rawInput: string
): Promise<SourceImportPreview> {
  const items = parsePeppiTranscript(rawInput);
  const existingRows = await db
    .select({
      externalId: courses.externalId,
      courseCode: courses.courseCode,
      name: courses.name,
      credits: courses.credits,
      gradeLabel: courses.gradeLabel,
      gradeNumeric: courses.gradeNumeric,
      isCreditTransfer: courses.isCreditTransfer,
      gradedDate: courses.gradedDate,
    })
    .from(courses)
    .where(eq(courses.externalSource, "PEPPI_TRANSCRIPT"));

  const existingByExtId = new Map(
    existingRows
      .filter((r): r is typeof r & { externalId: string } => Boolean(r.externalId))
      .map((r) => [r.externalId, r])
  );

  const added: SourceImportPreview["added"] = [];
  const changed: SourceImportPreview["changed"] = [];
  const removed: SourceImportPreview["removed"] = [];
  let unchangedCount = 0;

  const incomingIds = new Set<string>();

  for (const item of items) {
    const extId = buildPeppiExternalId(item);
    incomingIds.add(extId);
    const prev = existingByExtId.get(extId);

    if (!prev) {
      added.push({
        code: item.code,
        name: item.name,
        detail: `${item.credits.toFixed(1)} op · ${item.gradeLabel ?? "H"}`,
      });
      continue;
    }

    const diffs: string[] = [];
    const prevCredits = Number(prev.credits ?? 0).toFixed(1);
    const nextCredits = item.credits.toFixed(1);
    if (prevCredits !== nextCredits) {
      diffs.push(`OP: ${prevCredits} → ${nextCredits}`);
    }

    const prevGrade = prev.gradeLabel ?? (prev.gradeNumeric !== null ? String(prev.gradeNumeric) : "—");
    const nextGrade = item.gradeLabel ?? (item.gradeNumeric !== null ? String(item.gradeNumeric) : "—");
    if (prevGrade !== nextGrade) {
      diffs.push(`Arvosana: ${prevGrade} → ${nextGrade}`);
    }

    const prevRecognized = prev.isCreditTransfer ? "Hyväksiluettu" : "Suoritettu";
    const nextRecognized = item.status === "RECOGNIZED" ? "Hyväksiluettu" : "Suoritettu";
    if (prevRecognized !== nextRecognized) {
      diffs.push(`Tila: ${prevRecognized} → ${nextRecognized}`);
    }

    const prevDate = prev.gradedDate ?? "—";
    const nextDate = item.completedAt ?? "—";
    if (prevDate !== nextDate) {
      diffs.push(`Päivä: ${prevDate} → ${nextDate}`);
    }

    if (prev.name !== item.name) {
      diffs.push(`Nimi: "${prev.name}" → "${item.name}"`);
    }

    if (diffs.length > 0) {
      changed.push({ code: item.code, name: item.name, changes: diffs });
    } else {
      unchangedCount++;
    }
  }

  for (const prev of existingRows) {
    if (prev.externalId && !incomingIds.has(prev.externalId)) {
      removed.push({
        code: prev.courseCode,
        name: prev.name,
        detail: `${Number(prev.credits ?? 0).toFixed(1)} op · ${prev.gradeLabel ?? "—"}`,
      });
    }
  }

  return {
    sourceLabel: "Peppi-suoritusote",
    hasExistingData: existingRows.length > 0,
    existingCount: existingRows.length,
    incomingCount: items.length,
    unchangedCount,
    added,
    changed,
    removed,
  };
}

export async function importPeppiTranscript(
  rawInput: string,
  options?: { replaceExisting?: boolean }
): Promise<PeppiImportResult> {
  const [syncRun] = await db
    .insert(externalSyncRuns)
    .values({
      sourceSystem: "peppi_transcript",
      status: "running",
      recordsImported: 0,
      summary: sanitizeLogSummary({ connector: "PEPPI_TRANSCRIPT" }),
    })
    .returning();

  try {
    const items = parsePeppiTranscript(rawInput);
    let inserted = 0;
    let updated = 0;
    let removedCount = 0;
    const incomingIds = new Set<string>();

    for (const item of items) {
      const extId = buildPeppiExternalId(item);
      incomingIds.add(extId);

      const res = await upsertExternalCourse({
        externalSource: "PEPPI_TRANSCRIPT",
        externalId: extId,
        courseCode: item.code,
        name: item.name,
        institution: "Haaga-Helia",
        credits: item.credits,
        status: item.status,
        enrollmentStatus: item.enrollmentStatus ?? null,
        gradeNumeric: item.gradeNumeric,
        gradeLabel: item.gradeLabel,
        completedAt: item.completedAt,
        deliveryMode: item.status === "RECOGNIZED" ? "Hyväksiluettu" : "Peppi",
      });

      if (res.action === "inserted") inserted++;
      else updated++;
    }

    if (options?.replaceExisting) {
      const existingRows = await db
        .select({ id: courses.id, externalId: courses.externalId })
        .from(courses)
        .where(eq(courses.externalSource, "PEPPI_TRANSCRIPT"));

      const toDelete = existingRows
        .filter((r) => r.externalId && !incomingIds.has(r.externalId))
        .map((r) => r.id);

      if (toDelete.length > 0) {
        await db
          .delete(courses)
          .where(
            and(
              eq(courses.externalSource, "PEPPI_TRANSCRIPT"),
              inArray(courses.id, toDelete)
            )
          );
        removedCount = toDelete.length;
      }
    }

    await db
      .update(externalSyncRuns)
      .set({
        status: "success",
        finishedAt: new Date(),
        recordsImported: items.length,
        summary: sanitizeLogSummary({
          coursesParsed: items.length,
          coursesInserted: inserted,
          coursesUpdated: updated,
          coursesRemoved: removedCount,
        }),
      })
      .where(eq(externalSyncRuns.id, syncRun.id));

    return {
      syncRunId: syncRun.id,
      coursesParsed: items.length,
      coursesInserted: inserted,
      coursesUpdated: updated,
      coursesRemoved: removedCount,
    };
  } catch (err) {
    const safeMsg = redactSecrets(
      err instanceof Error ? err.message : "Peppi-tuonti epäonnistui"
    );
    await db
      .update(externalSyncRuns)
      .set({
        status: "failed",
        finishedAt: new Date(),
        summary: sanitizeLogSummary({ error: safeMsg }),
      })
      .where(eq(externalSyncRuns.id, syncRun.id));
    throw new Error(safeMsg);
  }
}
