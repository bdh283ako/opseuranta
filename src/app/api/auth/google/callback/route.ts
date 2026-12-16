import { NextRequest, NextResponse } from "next/server";
import { db, courses } from "@/db";
import {
  OAUTH_STATE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  createSessionToken,
  isEmailAllowed,
  isGoogleAuthConfigured,
} from "@/lib/auth/session";

export async function GET(req: NextRequest) {
  const appUrl =
    process.env.APP_URL?.trim().replace(/\/+$/, "") || req.nextUrl.origin;

  if (!isGoogleAuthConfigured()) {
    return NextResponse.redirect(`${appUrl}/login?error=not_configured`);
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const storedState = req.cookies.get(OAUTH_STATE_COOKIE_NAME)?.value;

  if (!code || !state || !storedState || state !== storedState) {
    return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`);
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
        redirect_uri: `${appUrl}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }).toString(),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`);
    }

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`);
    }

    const userRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      cache: "no-store",
    });

    if (!userRes.ok) {
      return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`);
    }

    const userInfo = (await userRes.json()) as {
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    if (!userInfo.email || !userInfo.email_verified || !isEmailAllowed(userInfo.email)) {
      const forbiddenRes = NextResponse.redirect(`${appUrl}/login?error=forbidden`);
      forbiddenRes.cookies.delete(OAUTH_STATE_COOKIE_NAME);
      return forbiddenRes;
    }

    const sessionJwt = await createSessionToken({
      email: userInfo.email,
      name: userInfo.name,
    });

    let targetPath = "/";
    try {
      const existing = await db.select({ id: courses.id }).from(courses).limit(1);
      if (existing.length === 0) {
        targetPath = "/aloitus";
      }
    } catch {
      targetPath = "/aloitus";
    }

    const res = NextResponse.redirect(`${appUrl}${targetPath}`);
    res.cookies.delete(OAUTH_STATE_COOKIE_NAME);
    res.cookies.set(SESSION_COOKIE_NAME, sessionJwt, {
      httpOnly: true,
      sameSite: "lax",
      secure: appUrl.startsWith("https://"),
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.redirect(`${appUrl}/login?error=oauth_failed`);
  }
}
