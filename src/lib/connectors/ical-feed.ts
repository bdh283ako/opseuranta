import ical from "node-ical";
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

export interface NormalizedEvent {
  uid: string;
  title: string;
  startAt: Date | null;
  endAt: Date | null;
  location: string | null;
  courseCode: string | null;
  notes: string | null;
}

export type IcalFeedTarget = "lukkarikone" | "moodle_ical" | "generic";

const FEED_TARGET_CONFIG: Record<
  IcalFeedTarget,
  {
    envVar: string;
    source: string;
    externalPrefix: string;
    defaultCategory: string;
  }
> = {
  lukkarikone: {
    envVar: "LUKKARIKONE_ICAL_URL",
    source: "LUKKARIKONE_ICAL",
    externalPrefix: "lukkarikone:",
    defaultCategory: "ical_event",
  },
  moodle_ical: {
    envVar: "MOODLE_ICAL_URL",
    source: "MOODLE_ICAL",
    externalPrefix: "moodle_ical:",
    defaultCategory: "moodle_assignment",
  },
  generic: {
    envVar: "ICAL_FEED_URL",
    source: "PEPPI_ICAL",
    externalPrefix: "ical:",
    defaultCategory: "ical_event",
  },
};

export interface IcalSyncResult {
  target: IcalFeedTarget;
  syncRunId: string;
  eventsParsed: number;
  eventsUpserted: number;
  matchedToCourses: number;
}

export async function syncIcalFeed(options?: {
  target?: IcalFeedTarget;
  feedUrl?: string;
  sourceLabel?: string;
}): Promise<IcalSyncResult> {
  const target: IcalFeedTarget = options?.target ?? "generic";
  const cfg = FEED_TARGET_CONFIG[target];
  const feedUrl = options?.feedUrl ?? process.env[cfg.envVar];
  if (!feedUrl || !feedUrl.trim()) {
    throw new Error(
      `${cfg.envVar} puuttuu. Lisää kalenterisyötteen osoite .env.local-tiedostoon.`
    );
  }

  const [syncRun] = await db
    .insert(externalSyncRuns)
    .values({
      sourceSystem: `ical_${target}`,
      status: "running",
      recordsImported: 0,
      summary: sanitizeLogSummary({
        sourceLabel: options?.sourceLabel ?? cfg.source,
      }),
    })
    .returning();

  try {
    const response = await fetch(feedUrl, {
      headers: { Accept: "text/calendar, text/plain" },
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`iCal-syötteen haku epäonnistui (HTTP ${response.status}).`);
    }

    const icsText = await response.text();
    const parsed = ical.sync.parseICS(icsText);

    const normalizedEvents: NormalizedEvent[] = [];
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);
    let skippedPastEvents = 0;

    for (const entry of Object.values(parsed)) {
      if (!entry || entry.type !== "VEVENT") continue;

      const startAt = entry.start ? new Date(entry.start) : null;
      if (target === "lukkarikone" && startAt && startAt < startOfToday) {
        skippedPastEvents++;
        continue;
      }

      // Privacy: explicitly ignore attendee, organizer, contact fields
      const rawTitle = sanitizeExternalText(
        typeof entry.summary === "string" ? entry.summary : null,
        200
      );
      if (!rawTitle) continue;

      const uid =
        typeof entry.uid === "string" && entry.uid.trim()
          ? entry.uid.trim()
          : `${rawTitle}-${entry.start ? new Date(entry.start).toISOString() : "nodate"}`;

      const location = sanitizeExternalText(
        typeof entry.location === "string" ? entry.location : null,
        120
      );
      const description = sanitizeExternalText(
        typeof entry.description === "string" ? entry.description : null,
        240
      );
      const courseCode =
        extractSafeCourseCode(rawTitle) ?? extractSafeCourseCode(description);

      normalizedEvents.push({
        uid,
        title: rawTitle,
        startAt: entry.start ? new Date(entry.start) : null,
        endAt: entry.end ? new Date(entry.end) : null,
        location,
        courseCode,
        notes: [location ? `Paikka: ${location}` : null, description]
          .filter(Boolean)
          .join(" · ") || null,
      });
    }

    // Load existing courses for matching
    const existingCourses = await db.select().from(courses);
    const courseByCode = new Map<string, string>();
    for (const c of existingCourses) {
      if (c.courseCode) {
        courseByCode.set(c.courseCode.toLowerCase(), c.id);
      }
    }

    // Ensure fallback container course exists for unmatched calendar events
    let fallbackCourseId = existingCourses.find(
      (c) => c.externalSource === "ical" && c.externalId === "ical:unassigned"
    )?.id;

    if (!fallbackCourseId) {
      const [createdFallback] = await db
        .insert(courses)
        .values({
          name: "Kalenteritapahtumat (iCal)",
          institution: "Ulkoinen kalenteri",
          status: "in_progress",
          credits: "0.0",
          isOutsideHops: true,
          externalSource: "ical",
          externalId: "ical:unassigned",
          notes: "Automaattinen koontikurssi iCal-tapahtumille ilman kurssikoodia.",
        })
        .returning();
      fallbackCourseId = createdFallback.id;
    }

    // Canonicalize & deduplicate in memory before DB write
    const canonicalEvents: CanonicalEvent[] = [];
    for (const ev of normalizedEvents) {
      const ce = canonicalizeEvent({
        source: cfg.source,
        externalId: `${cfg.externalPrefix}${ev.uid}`,
        courseCode: ev.courseCode,
        title: ev.title,
        startAt: ev.startAt,
        endAt: ev.endAt,
        category: cfg.defaultCategory,
        notes: ev.notes,
      });
      if (ce) canonicalEvents.push(ce);
    }

    const dedupedEvents = mergeDuplicateEvents(canonicalEvents);
    let upserted = 0;
    let matchedToCourses = 0;

    for (const ev of dedupedEvents) {
      const matchedCourseId = ev.courseCode
        ? courseByCode.get(ev.courseCode.toLowerCase())
        : undefined;

      if (matchedCourseId) {
        matchedToCourses++;
      }

      const targetCourseId = matchedCourseId ?? fallbackCourseId;
      await upsertCanonicalAssessment(targetCourseId, ev);
      upserted++;
    }

    await db
      .update(externalSyncRuns)
      .set({
        status: "success",
        finishedAt: new Date(),
        recordsImported: upserted,
        summary: sanitizeLogSummary({
          eventsParsed: normalizedEvents.length,
          skippedPastEvents,
          eventsUpserted: upserted,
          matchedToCourses,
        }),
      })
      .where(eq(externalSyncRuns.id, syncRun.id));

    return {
      target,
      syncRunId: syncRun.id,
      eventsParsed: normalizedEvents.length,
      eventsUpserted: upserted,
      matchedToCourses,
    };
  } catch (err) {
    const safeMsg = redactSecrets(
      err instanceof Error ? err.message : "Tuntematon virhe iCal-synkronoinnissa"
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

export async function syncAllConfiguredIcalFeeds(): Promise<{
  results: IcalSyncResult[];
  eventsUpserted: number;
  matchedToCourses: number;
}> {
  const targets: IcalFeedTarget[] = ["lukkarikone", "moodle_ical", "generic"];
  const configured = targets.filter((t) => {
    const envName = FEED_TARGET_CONFIG[t].envVar;
    return Boolean(process.env[envName]?.trim());
  });

  if (configured.length === 0) {
    throw new Error(
      "Yhtään iCal-syötettä ei ole asetettu. Lisää LUKKARIKONE_ICAL_URL, MOODLE_ICAL_URL tai ICAL_FEED_URL .env.local-tiedostoon."
    );
  }

  const results: IcalSyncResult[] = [];
  for (const t of configured) {
    results.push(await syncIcalFeed({ target: t }));
  }

  return {
    results,
    eventsUpserted: results.reduce((s, r) => s + r.eventsUpserted, 0),
    matchedToCourses: results.reduce((s, r) => s + r.matchedToCourses, 0),
  };
}
