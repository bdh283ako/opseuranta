import { NextResponse } from "next/server";
import {
  OAUTH_STATE_COOKIE_NAME,
  isEntraAuthConfigured,
} from "@/lib/auth/session";

export async function GET(req: Request) {
  if (!isEntraAuthConfigured()) {
    return NextResponse.redirect(new URL("/login?error=not_configured", req.url));
  }

  const appUrl =
    process.env.APP_URL?.trim().replace(/\/+$/, "") || new URL(req.url).origin;
  const tenant = process.env.ENTRA_TENANT_ID?.trim() || "common";
  const redirectUri = `${appUrl}/api/auth/entra/callback`;
  const state = crypto.randomUUID();

  const authUrl = new URL(
    `https://login.microsoftonline.com/${encodeURIComponent(tenant)}/oauth2/v2.0/authorize`
  );
  authUrl.searchParams.set("client_id", process.env.ENTRA_CLIENT_ID!.trim());
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid profile email User.Read");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("prompt", "select_account");

  const res = NextResponse.redirect(authUrl);
  res.cookies.set(OAUTH_STATE_COOKIE_NAME, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: appUrl.startsWith("https://"),
    path: "/",
    maxAge: 600,
  });

  return res;
}
