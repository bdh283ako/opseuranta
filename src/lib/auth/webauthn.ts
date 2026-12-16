import { NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth/session";

export function getWebAuthnConfig(req: Request): {
  rpName: string;
  rpID: string;
  origin: string;
} {
  const configuredUrl = process.env.APP_URL?.trim().replace(/\/+$/, "");
  const origin = configuredUrl || new URL(req.url).origin;
  const rpID = new URL(origin).hostname;

  return {
    rpName: "Opseuranta",
    rpID,
    origin,
  };
}

export async function getAuthenticatedEmailForPasskey(
  req: NextRequest
): Promise<string | null> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;
  if (session?.email) return session.email;

  // Allow local development registration without OAuth when NODE_ENV !== production
  if (process.env.NODE_ENV !== "production") {
    return "dev@localhost";
  }

  return null;
}
