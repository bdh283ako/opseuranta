import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  isGoogleAuthConfigured,
  verifySessionToken,
} from "@/lib/auth/session";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname === "/login" || pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }

  const configured = isGoogleAuthConfigured();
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
