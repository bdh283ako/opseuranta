import { NextResponse } from "next/server";
import {
  generateAuthenticationOptions,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import { db, passkeyChallenges, passkeyCredentials } from "@/db";
import { getWebAuthnConfig } from "@/lib/auth/webauthn";

export async function POST(req: Request) {
  const { rpID } = getWebAuthnConfig(req);
  const creds = await db.select().from(passkeyCredentials);

  if (creds.length === 0) {
    return NextResponse.json(
      {
        error:
          "Yhtään Passkeytä / Windows Hello -avainta ei ole vielä rekisteröity. Kirjaudu ensin Googlella ja rekisteröi laite Tietolähteet-sivulla.",
      },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  const options = await generateAuthenticationOptions({
    rpID,
    userVerification: "preferred",
    allowCredentials: creds.map((c) => ({
      id: c.id,
      transports: c.transports as AuthenticatorTransportFuture[],
    })),
  });

  await db.insert(passkeyChallenges).values({
    challenge: options.challenge,
    purpose: "login",
    expiresAt: new Date(Date.now() + 5 * 60 * 1000),
  });

  return NextResponse.json(options, {
    headers: { "Cache-Control": "no-store" },
  });
}
