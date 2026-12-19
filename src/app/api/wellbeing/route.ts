import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { db, dailyCheckins, moodEntries } from "@/db";
import { requireAuth } from "@/lib/auth/guard";

const WELLBEING_HEADERS = {
  "Cache-Control": "no-store, private, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
};

function isUnlocked(req: Request): boolean {
  return req.headers.get("x-wellbeing-access") === "unlocked";
}

const createWellbeingSchema = z.object({
  checkinDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  moodScore: z.number().int().min(-5).max(5).optional(),
  timeOfDay: z.string().max(40).nullable().optional(),
  moodNote: z.string().max(500).nullable().optional(),
  sleepHours: z.number().min(0).max(24).nullable().optional(),
  sleepNote: z.string().max(300).nullable().optional(),
  exerciseOutdoor: z.string().max(200).nullable().optional(),
  exerciseGym: z.string().max(200).nullable().optional(),
  eventsNote: z.string().max(1000).nullable().optional(),
});

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!isUnlocked(req)) {
    return NextResponse.json(
      { error: "Yksityisyystila lukittu. Avaa lukitus nähdäksesi hyvinvointidatan." },
      { status: 403, headers: WELLBEING_HEADERS }
    );
  }

  const [checkins, moods] = await Promise.all([
    db.select().from(dailyCheckins).orderBy(desc(dailyCheckins.checkinDate)).limit(120),
    db.select().from(moodEntries).orderBy(desc(moodEntries.checkinDate), desc(moodEntries.createdAt)).limit(250),
  ]);

  return NextResponse.json(
    { checkins, moods },
    { headers: WELLBEING_HEADERS }
  );
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  if (!isUnlocked(req)) {
    return NextResponse.json(
      { error: "Yksityisyystila lukittu." },
      { status: 403, headers: WELLBEING_HEADERS }
    );
  }

  try {
    const body = await req.json();
    const parsed = createWellbeingSchema.parse(body);

    await db
      .insert(dailyCheckins)
      .values({
        checkinDate: parsed.checkinDate,
        sleepHours:
          parsed.sleepHours !== undefined && parsed.sleepHours !== null
            ? parsed.sleepHours.toFixed(2)
            : null,
        sleepNote: parsed.sleepNote ?? null,
        exerciseOutdoor: parsed.exerciseOutdoor ?? null,
        exerciseGym: parsed.exerciseGym ?? null,
        eventsNote: parsed.eventsNote ?? null,
        sourceSheet: "manual_ui",
      })
      .onConflictDoUpdate({
        target: dailyCheckins.checkinDate,
        set: {
          sleepHours:
            parsed.sleepHours !== undefined && parsed.sleepHours !== null
              ? parsed.sleepHours.toFixed(2)
              : undefined,
          sleepNote: parsed.sleepNote ?? undefined,
          exerciseOutdoor: parsed.exerciseOutdoor ?? undefined,
          exerciseGym: parsed.exerciseGym ?? undefined,
          eventsNote: parsed.eventsNote ?? undefined,
        },
      });

    if (parsed.moodScore !== undefined) {
      await db.insert(moodEntries).values({
        checkinDate: parsed.checkinDate,
        moodScore: parsed.moodScore,
        timeOfDay: parsed.timeOfDay ?? null,
        note: parsed.moodNote ?? null,
      });
    }

    return NextResponse.json({ ok: true }, { status: 201, headers: WELLBEING_HEADERS });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Virheellinen syöte" },
      { status: 400, headers: WELLBEING_HEADERS }
    );
  }
}
