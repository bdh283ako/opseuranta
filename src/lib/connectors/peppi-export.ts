import { eq } from "drizzle-orm";
import { db, externalSyncRuns } from "@/db";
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
  status: "COMPLETED" | "RECOGNIZED";
  completedAt: string | null; // YYYY-MM-DD
}

export interface PeppiImportResult {
  syncRunId: string;
  coursesParsed: number;
  coursesInserted: number;
  coursesUpdated: number;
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

export function parsePeppiTranscript(rawInput: string): PeppiTranscriptCourse[] {
  const piiFree = stripFinnishPii(rawInput);
  const lines = piiFree
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !isHeaderLine(l));

  const parsed: PeppiTranscriptCourse[] = [];
  const seenKeys = new Set<string>();

  for (const line of lines) {
    let item: PeppiTranscriptCourse | null = null;
    if (line.includes("\t")) {
      item = parseDelimitedLine(line, "\t");
    } else if (line.includes(";")) {
      item = parseDelimitedLine(line, ";");
    } else if (line.includes(",")) {
      item = parseDelimitedLine(line, ",");
    } else {
      item = parsePlainTextLine(line);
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

export async function importPeppiTranscript(
  rawInput: string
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

    for (const item of items) {
      const extId = item.code
        ? `peppi:${item.code}`
        : `peppi:${item.name.toLowerCase().replace(/[^a-z0-9äöå]+/gi, "-")}`;

      const res = await upsertExternalCourse({
        externalSource: "PEPPI_TRANSCRIPT",
        externalId: extId,
        courseCode: item.code,
        name: item.name,
        institution: "Haaga-Helia",
        credits: item.credits,
        status: item.status,
        gradeNumeric: item.gradeNumeric,
        gradeLabel: item.gradeLabel,
        completedAt: item.completedAt,
        deliveryMode: item.status === "RECOGNIZED" ? "Hyväksiluettu" : "Peppi",
      });

      if (res.action === "inserted") inserted++;
      else updated++;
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
        }),
      })
      .where(eq(externalSyncRuns.id, syncRun.id));

    return {
      syncRunId: syncRun.id,
      coursesParsed: items.length,
      coursesInserted: inserted,
      coursesUpdated: updated,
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
