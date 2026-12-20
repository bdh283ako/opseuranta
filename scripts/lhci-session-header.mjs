import { SignJWT } from "jose";

const secret = process.env.AUTH_SECRET?.trim();
if (!secret) {
  console.error("AUTH_SECRET puuttuu.");
  process.exit(1);
}

const email = process.env.CI_TEST_EMAIL?.trim() || "ci@example.com";
const token = await new SignJWT({ email, name: "Lighthouse CI" })
  .setProtectedHeader({ alg: "HS256" })
  .setIssuedAt()
  .setExpirationTime("1h")
  .sign(new TextEncoder().encode(secret));

process.stdout.write(JSON.stringify({ Cookie: `opseuranta_session=${token}` }));
