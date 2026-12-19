import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/guard";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, moderationTopics, verifiedModerators } from "@/db";
import { sanitizeExternalText, stripFinnishPii } from "@/lib/privacy-guard";

const createTopicSchema = z.object({
  title: z.string().min(3).max(160),
  category: z.enum([
    "HOPS",
    "Opinnäytetyö",
    "Ristiinopiskelu",
    "Aikataulu",
    "Tuki / Jaksaminen",
  ]),
  summary: z.string().max(600).nullable().optional(),
  moderatorId: z.string().uuid().nullable().optional(),
});

export async function GET() {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const [moderators, topics] = await Promise.all([
    db
      .select({
        id: verifiedModerators.id,
        displayName: verifiedModerators.displayName,
        role: verifiedModerators.role,
        specialties: verifiedModerators.specialties,
      })
      .from(verifiedModerators)
      .where(eq(verifiedModerators.isActive, true)),
    db
      .select()
      .from(moderationTopics)
      .orderBy(desc(moderationTopics.createdAt))
      .limit(30),
  ]);

  return NextResponse.json(
    { moderators, topics },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  try {
    const body = await req.json();
    const parsed = createTopicSchema.parse(body);

    const safeTitle = sanitizeExternalText(stripFinnishPii(parsed.title), 160);
    if (!safeTitle) {
      return NextResponse.json(
        { error: "Otsikko ei voi olla tyhjä." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const safeSummary = parsed.summary
      ? sanitizeExternalText(stripFinnishPii(parsed.summary), 500)
      : null;

    const [created] = await db
      .insert(moderationTopics)
      .values({
        title: safeTitle,
        category: parsed.category,
        summary: safeSummary,
        moderatorId: parsed.moderatorId ?? null,
        status: "open",
      })
      .returning();

    return NextResponse.json(
      { topic: created },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Virheellinen syöte." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
