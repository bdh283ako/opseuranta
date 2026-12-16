import { eq } from "drizzle-orm";
import { db, courses, externalSyncRuns } from "@/db";
import {
  extractSafeCourseCode,
  redactSecrets,
  sanitizeExternalText,
  sanitizeLogSummary,
} from "@/lib/privacy-guard";
import {
  canonicalizeEvent,
  mergeDuplicateEvents,
  upsertCanonicalAssessment,
  type CanonicalEvent,
} from "@/lib/connectors/event-canonicalizer";

export interface NormalizedCourse {
  moodleId: number;
  courseCode: string | null;
  name: string;
  completed: boolean;
  endDate: string | null;
}

export interface NormalizedMoodleAssignment {
  moodleId: number;
  moodleCourseId: number;
  title: string;
  dueAt: Date | null;
}

export interface MoodleSyncResult {
  syncRunId: string;
  coursesSynced: number;
  assignmentsSynced: number;
}

async function callMoodleWs<T>(
  baseUrl: string,
  token: string,
  wsfunction: string,
  params: Record<string, string | number> = {}
): Promise<T> {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/webservice/rest/server.php`;
  const body = new URLSearchParams({
    wstoken: token,
    wsfunction,
    moodlewsrestformat: "json",
  });

  for (const [k, v] of Object.entries(params)) {
    body.set(k, String(v));
  }

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Moodle REST API vastasi tilakoodilla ${res.status}.`);
  }

  const data = (await res.json()) as Record<string, unknown>;
  if (data && typeof data === "object" && "exception" in data) {
    const msg =
      typeof data.message === "string"
        ? redactSecrets(data.message)
        : "Moodle REST -virhe";
    throw new Error(msg);
  }

  return data as T;
}

export async function syncMoodleRest(): Promise<MoodleSyncResult> {
  const baseUrl = process.env.MOODLE_BASE_URL?.trim();
  const token = process.env.MOODLE_WS_TOKEN?.trim();

  if (!baseUrl || !token) {
    throw new Error(
      "MOODLE_BASE_URL tai MOODLE_WS_TOKEN puuttuu. Lisää ne .env.local-tiedostoon."
    );
  }

  const [syncRun] = await db
    .insert(externalSyncRuns)
    .values({
      sourceSystem: "moodle_rest",
      status: "running",
      recordsImported: 0,
      summary: sanitizeLogSummary({ connector: "moodle_rest" }),
    })
    .returning();

  try {
    // 1. Get numeric userid only (never store or log username/fullname/email)
    const siteInfo = await callMoodleWs<{ userid?: number }>(
      baseUrl,
      token,
      "core_webservice_get_site_info"
    );
    const userid = siteInfo.userid;
    if (!userid) {
      throw new Error("Moodle-käyttäjätunnusta (userid) ei saatu haettua.");
    }

    // 2. Fetch enrolled courses
    const rawCourses = await callMoodleWs<
      Array<{
        id: number;
        shortname?: string;
        fullname?: string;
        enddate?: number;
        completed?: boolean;
      }>
    >(baseUrl, token, "core_enrol_get_users_courses", { userid });

    const normalizedCourses: NormalizedCourse[] = [];
    for (const rc of rawCourses) {
      const cleanName = sanitizeExternalText(rc.fullname ?? rc.shortname, 200);
      if (!cleanName) continue;
      const code =
        extractSafeCourseCode(rc.shortname) ?? extractSafeCourseCode(cleanName);
      const endDate =
        rc.enddate && rc.enddate > 0
          ? new Date(rc.enddate * 1000).toISOString().slice(0, 10)
          : null;

      normalizedCourses.push({
        moodleId: rc.id,
        courseCode: code,
        name: cleanName,
        completed: Boolean(rc.completed),
        endDate,
      });
    }

    // Upsert courses into `public.courses`
    const existingCourses = await db.select().from(courses);
    const moodleCourseIdToDbId = new Map<number, string>();
    let coursesSynced = 0;

    for (const nc of normalizedCourses) {
      const extId = `moodle:course:${nc.moodleId}`;
      const match = existingCourses.find(
        (c) =>
          (c.externalSource === "moodle" && c.externalId === extId) ||
          (nc.courseCode &&
            c.courseCode?.toLowerCase() === nc.courseCode.toLowerCase())
      );

      if (match) {
        await db
          .update(courses)
          .set({
            endDate: nc.endDate ?? match.endDate,
            updatedAt: new Date(),
          })
          .where(eq(courses.id, match.id));
        moodleCourseIdToDbId.set(nc.moodleId, match.id);
      } else {
        const [inserted] = await db
          .insert(courses)
          .values({
            courseCode: nc.courseCode,
            name: nc.name,
            institution: "Haaga-Helia",
            status: nc.completed ? "completed" : "in_progress",
            deliveryMode: "Moodle",
            credits: "0.0",
            endDate: nc.endDate,
            externalSource: "moodle",
            externalId: extId,
          })
          .returning();
        moodleCourseIdToDbId.set(nc.moodleId, inserted.id);
      }
      coursesSynced++;
    }

    // 3. Fetch assignments (graceful fallback if mod_assign_get_assignments is restricted)
    let assignmentsSynced = 0;
    if (normalizedCourses.length > 0) {
      try {
        const courseParams: Record<string, string | number> = {};
        normalizedCourses.forEach((c, idx) => {
          courseParams[`courseids[${idx}]`] = c.moodleId;
        });

        const assignRes = await callMoodleWs<{
          courses?: Array<{
            id: number;
            assignments?: Array<{
              id: number;
              name?: string;
              duedate?: number;
            }>;
          }>;
        }>(baseUrl, token, "mod_assign_get_assignments", courseParams);

        const assignItems: Array<{ dbCourseId: string; ev: CanonicalEvent }> = [];

        for (const mc of assignRes.courses ?? []) {
          const dbCourseId = moodleCourseIdToDbId.get(mc.id);
          if (!dbCourseId) continue;

          const matchedCourse = normalizedCourses.find((c) => c.moodleId === mc.id);

          for (const a of mc.assignments ?? []) {
            const title = sanitizeExternalText(a.name, 200);
            if (!title) continue;
            const dueAt =
              a.duedate && a.duedate > 0 ? new Date(a.duedate * 1000) : null;
            const ce = canonicalizeEvent({
              source: "MOODLE_REST",
              externalId: `moodle:assign:${a.id}`,
              courseCode: matchedCourse?.courseCode ?? null,
              title,
              startAt: dueAt,
              category: "moodle_assignment",
            });
            if (ce) {
              assignItems.push({ dbCourseId, ev: ce });
            }
          }
        }

        const dedupedAssigns = mergeDuplicateEvents(assignItems.map((i) => i.ev));
        const courseIdByKey = new Map(
          assignItems.map((i) => [i.ev.canonicalKey, i.dbCourseId])
        );

        for (const ev of dedupedAssigns) {
          const dbCourseId = courseIdByKey.get(ev.canonicalKey);
          if (!dbCourseId) continue;
          await upsertCanonicalAssessment(dbCourseId, ev);
          assignmentsSynced++;
        }
      } catch {
        // Assignment endpoint may be disabled for student tokens; course sync still succeeds
      }
    }

    await db
      .update(externalSyncRuns)
      .set({
        status: "success",
        finishedAt: new Date(),
        recordsImported: coursesSynced + assignmentsSynced,
        summary: sanitizeLogSummary({
          coursesSynced,
          assignmentsSynced,
        }),
      })
      .where(eq(externalSyncRuns.id, syncRun.id));

    return {
      syncRunId: syncRun.id,
      coursesSynced,
      assignmentsSynced,
    };
  } catch (err) {
    const safeMsg = redactSecrets(
      err instanceof Error ? err.message : "Tuntematon virhe Moodle-synkronoinnissa"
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
