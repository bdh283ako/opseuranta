import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import {
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import {
  db,
  courses,
  passkeyChallenges,
  passkeyCredentials,
} from "@/db";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  isEmailAllowed,
} from "@/lib/auth/session";
import { getWebAuthnConfig } from "@/lib/auth/webauthn";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { response: AuthenticationResponseJSON };
    const credId = body.response?.id;
    if (!credId) {
      return NextResponse.json(
        { error: "Virheellinen Passkey-vastaus." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [cred] = await db
      .select()
      .from(passkeyCredentials)
      .where(eq(passkeyCredentials.id, credId))
      .limit(1);

    if (!cred) {
      return NextResponse.json(
        { error: "Tuntematon Passkey-avain." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    const [challengeRow] = await db
      .select()
      .from(passkeyChallenges)
      .where(
        and(
          eq(passkeyChallenges.purpose, "login"),
          gt(passkeyChallenges.expiresAt, new Date())
        )
      )
      .orderBy(passkeyChallenges.expiresAt)
      .limit(1);

    if (!challengeRow) {
      return NextResponse.json(
        { error: "Kirjautumishaaste vanhentui. Yritä uudelleen." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const { rpID, origin } = getWebAuthnConfig(req);
    const verification = await verifyAuthenticationResponse({
      response: body.response,
      expectedChallenge: challengeRow.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential: {
        id: cred.id,
        publicKey: new Uint8Array(Buffer.from(cred.publicKey, "base64url")),
        counter: cred.counter,
        transports: cred.transports as AuthenticatorTransportFuture[],
      },
    });

    await db
      .delete(passkeyChallenges)
      .where(eq(passkeyChallenges.id, challengeRow.id));

    if (!verification.verified) {
      return NextResponse.json(
        { error: "Passkey-vahvistus epäonnistui." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (
      process.env.NODE_ENV === "production" &&
      !isEmailAllowed(cred.userEmail)
    ) {
      return NextResponse.json(
        { error: "Tällä tilillä ei ole pääsyoikeutta." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    await db
      .update(passkeyCredentials)
      .set({
        counter: verification.authenticationInfo.newCounter,
        lastUsedAt: new Date(),
      })
      .where(eq(passkeyCredentials.id, cred.id));

    const sessionJwt = await createSessionToken({ email: cred.userEmail });

    let redirectTo = "/";
    try {
      const existingCourses = await db
        .select({ id: courses.id })
        .from(courses)
        .limit(1);
      if (existingCourses.length === 0) {
        redirectTo = "/aloitus";
      }
    } catch {
      redirectTo = "/aloitus";
    }

    const res = NextResponse.json(
      { ok: true, redirectTo },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(SESSION_COOKIE_NAME, sessionJwt, {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: "Passkey-kirjautuminen epäonnistui." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
}
