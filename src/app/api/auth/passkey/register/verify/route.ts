import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import {
  verifyRegistrationResponse,
  type RegistrationResponseJSON,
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
      { error: "Kirjautuminen vaaditaan." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await req.json()) as {
      response: RegistrationResponseJSON;
      deviceName?: string;
    };

    const [challengeRow] = await db
      .select()
      .from(passkeyChallenges)
      .where(
        and(
          eq(passkeyChallenges.purpose, "register"),
          eq(passkeyChallenges.userEmail, userEmail),
          gt(passkeyChallenges.expiresAt, new Date())
        )
      )
      .orderBy(passkeyChallenges.expiresAt)
      .limit(1);

    if (!challengeRow) {
      return NextResponse.json(
        { error: "Rekisteröintihaaste vanhentui. Yritä uudelleen." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { rpID, origin } = getWebAuthnConfig(req);
    const verification = await verifyRegistrationResponse({
      response: body.response,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
    });

    await db
      .delete(passkeyChallenges)
      .where(eq(passkeyChallenges.id, challengeRow.id));

    if (!verification.verified || !verification.registrationInfo) {
      return NextResponse.json(
        { error: "Passkeyn vahvistus epäonnistui." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { credential } = verification.registrationInfo;
    const publicKeyBase64Url = Buffer.from(credential.publicKey).toString("base64url");

    await db
      .insert(passkeyCredentials)
      .values({
        id: credential.id,
        userEmail,
        publicKey: publicKeyBase64Url,
        counter: credential.counter,
        transports: (body.response.response.transports ?? []) as string[],
        deviceName: body.deviceName?.slice(0, 80) ?? "Windows Hello / Passkey",
      })
      .onConflictDoNothing();

    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "Passkeyn rekisteröinti epäonnistui." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
