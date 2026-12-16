import { SignJWT, jwtVerify } from "jose";

export const HUMAN_COOKIE_NAME = "opseuranta_human";
export const TURNSTILE_ACTION = "service_gate";

export function getTurnstileSiteKey(): string {
  return (
    process.env.TURNSTILE_SITE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() ||
    ""
  );
}

export function isTurnstileConfigured(): boolean {
  return Boolean(
    getTurnstileSiteKey() &&
      process.env.TURNSTILE_SECRET?.trim() &&
      process.env.TURNSTILE_HOSTNAMES?.trim() &&
      process.env.AUTH_SECRET?.trim()
  );
}

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) {
    throw new Error("AUTH_SECRET puuttuu.");
  }
  return new TextEncoder().encode(secret);
}

export async function createHumanToken(): Promise<string> {
  return new SignJWT({ purpose: "turnstile_human" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .sign(getSecretKey());
}

export async function verifyHumanToken(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    return payload.purpose === "turnstile_human";
  } catch {
    return false;
  }
}

export async function verifyTurnstileSiteverify(
  token: string,
  remoteip?: string
): Promise<{ ok: boolean; error?: string }> {
  if (typeof token !== "string" || token.length === 0 || token.length > 2048) {
    return { ok: false, error: "invalid_token" };
  }

  const secret = process.env.TURNSTILE_SECRET?.trim();
  const expectedHostnames = new Set(
    (process.env.TURNSTILE_HOSTNAMES ?? "")
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean)
  );

  if (!secret || expectedHostnames.size === 0) {
    return { ok: false, error: "not_configured" };
  }

  try {
    const params = new URLSearchParams({
      secret,
      response: token,
    });
    if (remoteip) {
      params.set("remoteip", remoteip);
    }

    const r = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        signal: AbortSignal.timeout(10_000),
        body: params,
      }
    );

    if (!r.ok) {
      return { ok: false, error: "siteverify_http_error" };
    }

    const result = (await r.json()) as {
      success?: boolean;
      action?: string;
      hostname?: string;
    };

    if (
      result.success !== true ||
      result.action !== TURNSTILE_ACTION ||
      typeof result.hostname !== "string" ||
      !expectedHostnames.has(result.hostname)
    ) {
      return { ok: false, error: "verification_failed" };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: "network_error" };
  }
}
