import { NextResponse } from "next/server";
import {
  checkRateLimit,
  getClientIp,
  rateLimitResponse,
} from "@/lib/auth/guard";
import {
  HUMAN_COOKIE_NAME,
  createHumanToken,
  verifyTurnstileSiteverify,
} from "@/lib/auth/turnstile";

export async function POST(req: Request) {
  const clientIp = getClientIp(req);
  const rl = checkRateLimit(`turnstile:${clientIp}`, 20, 5 * 60 * 1000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  let token = "";
  try {
    const body = (await req.json()) as { token?: unknown };
    if (typeof body?.token === "string") {
      token = body.token;
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "Virheellinen pyyntö." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const result = await verifyTurnstileSiteverify(token, clientIp);
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: "Inhimillinen vahvistus epäonnistui. Yritä uudelleen." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const humanToken = await createHumanToken();
  const appUrl =
    process.env.APP_URL?.trim().replace(/\/+$/, "") || new URL(req.url).origin;

  const res = NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(HUMAN_COOKIE_NAME, humanToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: appUrl.startsWith("https://"),
    path: "/",
    maxAge: 60 * 60 * 24,
  });

  return res;
}
