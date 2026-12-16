import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "opseuranta_session";
export const OAUTH_STATE_COOKIE_NAME = "opseuranta_oauth_state";

export interface SessionPayload {
  email: string;
  name?: string;
}

export function isGoogleAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() &&
      process.env.GOOGLE_CLIENT_SECRET?.trim() &&
      process.env.AUTH_SECRET?.trim()
  );
}

export function isEntraAuthConfigured(): boolean {
  return Boolean(
    process.env.ENTRA_CLIENT_ID?.trim() &&
      process.env.ENTRA_CLIENT_SECRET?.trim() &&
      process.env.AUTH_SECRET?.trim()
  );
}

export function isAnyAuthConfigured(): boolean {
  return isGoogleAuthConfigured() || isEntraAuthConfigured();
}

export function isEmailAllowed(email: string): boolean {
  const raw = process.env.AUTH_ALLOWED_EMAILS?.trim();
  if (!raw) {
    // Fail closed in production if allowlist is empty
    return process.env.NODE_ENV !== "production";
  }
  const allowed = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(email.trim().toLowerCase());
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error("AUTH_SECRET puuttuu.");
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(
  payload: SessionPayload
): Promise<string> {
  return new SignJWT({ email: payload.email, name: payload.name ?? null })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.email !== "string") return null;
    return {
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : undefined,
    };
  } catch {
    return null;
  }
}
