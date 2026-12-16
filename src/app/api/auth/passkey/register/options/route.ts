import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import {
  generateRegistrationOptions,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import { db, passkeyChallenges, passkeyCredentials } from "@/db";
import {
  getAuthenticatedEmailForPasskey,
  getWebAuthnConfig,
} from "@/lib/auth/webauthn";

export async function POST(req: NextRequest) {
  const userEmail = await getAuthenticatedEmailForPasskey(req);
  if (!userEmail) {
    return NextResponse.json(
      { error: "Kirjautuminen vaaditaan Passkeyn rekisteröintiin." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { rpName, rpID } = getWebAuthnConfig(req);
  const existing = await db
    .select()
    .from(passkeyCredentials)
    .where(eq(passkeyCredentials.userEmail, userEmail));

  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userName: userEmail,
    attestationType: "none",
    excludeCredentials: existing.map((c) => ({
      id: c.id,
      transports: c.transports as AuthenticatorTransportFuture[],
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
  });

  await db.insert(passkeyChallenges).values({
    challenge: options.challenge,
    purpose: "register",
    userEmail,
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });

  return NextResponse.json(options, {
    headers: { "Cache-Control": "no-store" },
  });
}
