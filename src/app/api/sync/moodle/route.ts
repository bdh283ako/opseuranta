import { NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
  requireAuth,
} from "@/lib/auth/guard";
import { syncMoodleRest } from "@/lib/connectors/moodle-rest";
import { redactSecrets } from "@/lib/privacy-guard";

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;

  const rl = checkRateLimit(
    `sync-moodle:${auth.session.email}:${getClientIp(req)}`,
    15,
    5 * 60 * 1000
  );
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);
  if (!process.env.MOODLE_BASE_URL?.trim() || !process.env.MOODLE_WS_TOKEN?.trim()) {
    return NextResponse.json(
      {
        error:
          "MOODLE_BASE_URL tai MOODLE_WS_TOKEN puuttuu. Lisää ne .env.local-tiedostoon ja käynnistä palvelin uudelleen.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await syncMoodleRest();
    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return NextResponse.json(
      {
        error: redactSecrets(
          err instanceof Error ? err.message : "Moodle-synkronointi epäonnistui."
        ),
      },
      { status: 500 }
    );
  }
}
