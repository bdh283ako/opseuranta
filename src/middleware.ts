import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  isAnyAuthConfigured,
  isEmailAllowed,
  verifySessionToken,
} from "@/lib/auth/session";
import {
  HUMAN_COOKIE_NAME,
  isTurnstileConfigured,
  verifyHumanToken,
} from "@/lib/auth/turnstile";

const TURNSTILE_PUBLIC_PATHS = new Set([
  "/login",
  "/tooling",
  "/robots.txt",
  "/api/turnstile/verify",
  "/api/auth/google/callback",
  "/api/auth/entra/callback",
  "/api/auth/logout",
]);

const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function isAllowedOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;

  try {
    const originHost = new URL(origin).origin;
    const allowedOrigins = new Set<string>([req.nextUrl.origin]);
    const appUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
    if (appUrl) {
      allowedOrigins.add(new URL(appUrl).origin);
    }
    if (process.env.NODE_ENV !== "production") {
      if (originHost.startsWith("http://localhost:") || originHost.startsWith("http://127.0.0.1:")) {
        return true;
      }
    }
    return allowedOrigins.has(originHost);
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname === "/robots.txt") {
    return NextResponse.next();
  }

  // Kerros 1C: estä suora *.scalingo.io-pääsy kun BLOCK_SCALINGO_HOST=true
  if (process.env.BLOCK_SCALINGO_HOST?.trim().toLowerCase() === "true") {
    const host = (req.headers.get("host") ?? req.nextUrl.hostname)
      .toLowerCase()
      .split(":")[0];
    if (host.endsWith(".scalingo.io")) {
      return new NextResponse("Suora pääsy estetty. Käytä ensisijaista osoitetta.", {
        status: 403,
      });
    }
  }

  // Kerros 2: Origin / CSRF-suoja mutatoiville API-pyynnöille
  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(req.method)) {
    if (!isAllowedOrigin(req)) {
      return NextResponse.json(
        { error: "Virheellinen pyynnön alkuperä (CSRF-suoja)." },
        { status: 403 }
      );
    }
  }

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

  if (pathname === "/login" || pathname === "/tooling" || pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }

  const configured = isAnyAuthConfigured();
  if (!configured) {
    if (process.env.NODE_ENV !== "production") {
      return NextResponse.next();
    }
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

  if (!session || !isEmailAllowed(session.email)) {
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
