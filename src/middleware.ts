import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  isAnyAuthConfigured,
  verifySessionToken,
} from "@/lib/auth/session";
import {
  HUMAN_COOKIE_NAME,
  isTurnstileConfigured,
  verifyHumanToken,
} from "@/lib/auth/turnstile";

const TURNSTILE_PUBLIC_PATHS = new Set([
  "/login",
  "/api/turnstile/verify",
  "/api/auth/google/callback",
  "/api/auth/entra/callback",
  "/api/auth/logout",
]);

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (isTurnstileConfigured() && !TURNSTILE_PUBLIC_PATHS.has(pathname)) {
    const humanCookie = req.cookies.get(HUMAN_COOKIE_NAME)?.value;
    const isHuman = humanCookie ? await verifyHumanToken(humanCookie) : false;

    if (!isHuman) {
      if (
        pathname.startsWith("/api/") &&
        pathname !== "/api/auth/google" &&
        pathname !== "/api/auth/entra"
      ) {
        return NextResponse.json(
          { error: "Inhimillinen vahvistus (Turnstile) vaaditaan." },
          { status: 403 }
        );
      }
      return NextResponse.redirect(
        new URL("/login?error=turnstile_required", req.url)
      );
    }
  }

  if (pathname === "/login" || pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }

  const configured = isAnyAuthConfigured();
  if (!configured) {
    // Local development without OAuth env vars: allow through
    if (process.env.NODE_ENV !== "production") {
      return NextResponse.next();
    }
    // Production fail-closed
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Kirjautuminen ei ole konfiguroitu." },
        { status: 401 }
      );
    }
    return NextResponse.redirect(new URL("/login?error=not_configured", req.url));
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Kirjautuminen vaaditaan." }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
