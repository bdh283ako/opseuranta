import { NextResponse } from "next/server";
import {
  HUMAN_COOKIE_NAME,
  createHumanToken,
  verifyTurnstileSiteverify,
} from "@/lib/auth/turnstile";

export async function POST(req: Request) {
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

  const remoteip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

  const result = await verifyTurnstileSiteverify(token, remoteip);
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
    maxAge: 60 * 60 * 12,
  });

  return res;
}
