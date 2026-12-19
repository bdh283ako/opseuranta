import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  isAnyAuthConfigured,
  isEmailAllowed,
  verifySessionToken,
} from "@/lib/auth/session";

export async function GET(req: NextRequest) {
  const authRequired =
    isAnyAuthConfigured() || process.env.NODE_ENV === "production";
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  return NextResponse.json(
    {
      authenticated: Boolean(session && isEmailAllowed(session.email)),
      authRequired,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
